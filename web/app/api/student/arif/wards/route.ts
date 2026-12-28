import { currentStudent, studentUnauthorized } from "@/lib/auth";
import { errorResponse } from "@/lib/error-response";
import { checkRateLimit, rateLimited } from "@/lib/rate-limit";
import { riyadhTodayISO } from "@/lib/riyadh-date";
import { requireStudentPermission } from "@/lib/team/authz";
import { UserError } from "@/lib/user-error";
import { buildLog, parseWardOnBehalf } from "@/lib/ward-log-body";
import { emitApprovedWardEvents, notifyWardDecision } from "@/lib/ward-notify";
import { listStudentsForWardDuty, recordWardAsOfficer } from "@/lib/ward-officer-db";
import { wardDateError } from "@/lib/ward-policy";

/*
  009 — «مسؤول الأوراد» يسجّل ورد زميل نسيه (قرار المالك 2026-12-28): يُحفظ معتمداً ثم يراجعه المعلّم.
  الصلاحية wards.record تُفحص عند كل طلب؛ الحلقة والمسؤول من الجلسة فقط. لا يسجّل لنفسه، ولا نص حر
  (الملاحظة قد تصل لولي الأمر)، ولا يرى محتوى أوراد زملائه.
*/

const PERMISSION = "wards.record";

function readDate(raw: unknown): string {
  const today = riyadhTodayISO();
  const date = raw == null || raw === "" ? today : String(raw).trim();
  const error = wardDateError(date, today);
  if (error) throw new UserError(error);
  return date;
}

export async function GET(request: Request) {
  const student = await currentStudent();
  if (!student) return studentUnauthorized();
  const denied = await requireStudentPermission(student, PERMISSION);
  if (denied) return denied;
  try {
    const date = readDate(new URL(request.url).searchParams.get("date"));
    return Response.json({ today: riyadhTodayISO(), date, students: await listStudentsForWardDuty(student.teacherId, student.id, date) });
  } catch (error) {
    return errorResponse("arif-wards:get", error);
  }
}

export async function POST(request: Request) {
  const student = await currentStudent();
  if (!student) return studentUnauthorized();
  const denied = await requireStudentPermission(student, PERMISSION);
  if (denied) return denied;
  if (!(await checkRateLimit(`arif-ward:${student.teacherId}:${student.id}`, 100, 3600))) return rateLimited();

  try {
    const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
    const studentId = typeof body.studentId === "string" ? body.studentId.trim() : "";
    if (!studentId) throw new UserError("الطالب مفقود");
    if (studentId === student.id) {
      return Response.json({ error: "سجّل وردك من صفحة «وردي» ليعتمده المعلّم", code: "SELF" }, { status: 403 });
    }
    const date = readDate(body.date);
    const { hifz, review } = parseWardOnBehalf(body);
    if (!hifz && !review) throw new UserError("سجّل حفظاً أو مراجعة قبل الإرسال");

    const log = buildLog(date, hifz, review, null, "", null);
    const result = await recordWardAsOfficer(student.teacherId, { id: student.id, name: student.name }, studentId, log);
    if (!result.ok) {
      if (result.reason === "not_found") return Response.json({ error: "طالب غير موجود" }, { status: 404 });
      return result.reason === "duplicate"
        ? Response.json({ error: "له ورد مسجّل في هذا اليوم", code: "DUPLICATE" }, { status: 409 })
        : Response.json({ error: "طلب المعلّم إعادة ورد هذا اليوم، فيرسله الطالب بنفسه", code: "REDO" }, { status: 409 });
    }

    await emitApprovedWardEvents({ halaqahId: student.teacherId, studentId, wardId: result.wardId, log });
    notifyWardDecision({ halaqahId: student.teacherId, studentId, wardId: result.wardId, status: "approved", byOfficer: true });
    return Response.json({ ok: true, id: result.wardId });
  } catch (error) {
    return errorResponse("arif-wards:post", error);
  }
}
