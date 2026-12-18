import { errorResponse } from "@/lib/error-response";
import { UserError } from "@/lib/user-error";
import { currentTeacher, unauthorized } from "@/lib/auth";
import { requirePermission, requireSupervisorAction } from "@/lib/team/authz";
import { emitHalaqahEvent } from "@/lib/webhooks-db";
import { studentCreatedPayload } from "@/lib/webhooks";
import { deleteStudent, listStudents, replaceStudents, upsertStudent } from "@/lib/db";
import { guardImpersonation } from "@/lib/dev-impersonation";
import { logServerError } from "@/lib/dev-error-log";
import { onSeatFreed } from "@/lib/mosque/enrollment-db";
import { TOTAL_JUZ, TOTAL_PAGES } from "@/lib/quran";
import type { MemorizedRange, Student } from "@/lib/types";

/** يتحقق من طالب قادم من العميل ويرجع نسخة نظيفة، أو يرمي خطأ برسالة عربية */
function parseStudent(input: unknown): Student {
  if (typeof input !== "object" || input === null) throw new UserError("بيانات الطالب غير صحيحة");
  const raw = input as Record<string, unknown>;

  const id = String(raw.id ?? "").trim();
  const name = String(raw.name ?? "").trim();
  if (!id) throw new UserError("معرّف الطالب مفقود");
  if (!name) throw new UserError("اسم الطالب مطلوب");

  const ranges: MemorizedRange[] = (Array.isArray(raw.ranges) ? raw.ranges : []).map((entry) => {
    const range = entry as Record<string, unknown>;
    const from = Number(range.from);
    const to = Number(range.to);
    if (!Number.isInteger(from) || !Number.isInteger(to)) {
      throw new UserError(`نطاق حفظ غير صحيح للطالب ${name}`);
    }
    if (from < 1 || to > TOTAL_PAGES || from > to) {
      throw new UserError(`نطاق حفظ خارج حدود المصحف للطالب ${name}`);
    }
    const monthsAgo = Number(range.monthsAgo);
    return { from, to, monthsAgo: Number.isFinite(monthsAgo) ? monthsAgo : 0 };
  });

  const mastery: Record<number, number> = {};
  const rawMastery = (raw.mastery ?? {}) as Record<string, unknown>;
  for (const [key, value] of Object.entries(rawMastery)) {
    const juz = Number(key);
    const score = Number(value);
    if (!Number.isInteger(juz) || juz < 1 || juz > TOTAL_JUZ) continue;
    if (!Number.isFinite(score)) continue;
    mastery[juz] = Math.min(100, Math.max(0, score));
  }

  const ratingNum = Number(raw.rating);
  const rating = Number.isInteger(ratingNum) ? Math.min(5, Math.max(0, ratingNum)) : 0;

  return {
    id,
    name,
    group: String(raw.group ?? "").trim(),
    ranges,
    mastery,
    active: raw.active !== false,
    rating,
  };
}

/** يرقّي أول منتظر مطابق بعد شغور مقعد؛ أفضل جهد: أي خطأ يُسجَّل ولا يكسر الطلب الأصلي */
async function promoteAfterSeatFreed(halaqahId: number): Promise<void> {
  try {
    await onSeatFreed(halaqahId);
  } catch (error) {
    await logServerError("students:seat-freed", error);
  }
}

export async function GET() {
  const teacher = await currentTeacher();
  if (!teacher) return unauthorized();

  return Response.json({ students: await listStudents(teacher.halaqahId) });
}

/** إضافة طالب أو تعديله */
export async function POST(request: Request) {
  const teacher = await currentTeacher();
  if (!teacher) return unauthorized();
  const denied = await requirePermission(teacher, "students.manage");
  if (denied) return denied;

  try {
    const body = (await request.json()) as { student?: unknown };
    const student = parseStudent(body.student);
    const created = await upsertStudent(teacher.halaqahId, student);
    if (created) {
      await emitHalaqahEvent(
        teacher.halaqahId,
        "student.created",
        studentCreatedPayload(teacher.halaqahId, student.id, student.name),
      );
    }
    // إيقاف طالب يُفرِّغ مقعده (التوزيع الآلي) — فشل الترقية لا يُفشل الحفظ
    if (!student.active) await promoteAfterSeatFreed(teacher.halaqahId);
    return Response.json({ ok: true });
  } catch (error) {
    return errorResponse("students:post", error);
  }
}

/** استبدال القائمة كاملة — للحلقة التجريبية ولمسح البيانات */
export async function PUT(request: Request) {
  const teacher = await currentTeacher();
  if (!teacher) return unauthorized();

  // «عرض كـ» ممنوع. المسح (قائمة فارغة) للمشرف فقط وهو حذف ناعم؛ والإدراج
  // (ترحيل قديم/تجريبي) لا يمرّ إلا على حلقة بلا أي صف طالب ولو محذوف (409 وإلا)
  const impBlocked = await guardImpersonation();
  if (impBlocked) return impBlocked;

  try {
    const body = (await request.json()) as { students?: unknown };
    if (!Array.isArray(body.students)) throw new UserError("قائمة الطلاب مفقودة");
    const students = body.students.map(parseStudent);

    if (students.length === 0) {
      const deniedClear = await requireSupervisorAction(teacher, "students.clear", "مسح قائمة الطلاب متاح لمشرف الحلقة فقط");
      if (deniedClear) return deniedClear;
    } else {
      // الإدراج (قائمة غير فارغة) يتطلب إدارة الطلاب؛ المسح الفارغ للمشرف فقط (أعلاه)
      const denied = await requirePermission(teacher, "students.manage");
      if (denied) return denied;
    }

    await replaceStudents(teacher.halaqahId, students);
    return Response.json({ ok: true, count: students.length });
  } catch (error) {
    if ((error as { code?: string } | null)?.code === "STUDENTS_NOT_EMPTY") {
      return Response.json(
        { error: "لا يمكن استبدال القائمة: الحلقة فيها طلاب سابقون (بما فيهم المحذوفون). أضف الطلاب فرادى." },
        { status: 409 },
      );
    }
    return errorResponse("students:put", error);
  }
}

export async function DELETE(request: Request) {
  const teacher = await currentTeacher();
  if (!teacher) return unauthorized();
  const denied = await requireSupervisorAction(teacher, "students.delete", "حذف الطالب متاح لمشرف الحلقة فقط");
  if (denied) return denied;

  // حذف بيانات هدّام — ممنوع أثناء «عرض كـ» (المسار نفسه يظل متاحاً للجلسات الحقيقية)
  const impBlocked = await guardImpersonation();
  if (impBlocked) return impBlocked;

  const body = (await request.json().catch(() => ({}))) as { id?: unknown };
  const id = String(body.id ?? "").trim();
  if (!id) return Response.json({ error: "معرّف الطالب مفقود" }, { status: 400 });

  if (!(await deleteStudent(teacher.halaqahId, id))) {
    return Response.json({ error: "الطالب غير موجود" }, { status: 404 });
  }
  await promoteAfterSeatFreed(teacher.halaqahId);
  return Response.json({ ok: true });
}
