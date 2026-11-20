import { unauthorized } from "@/lib/mosque/admin-auth";
import { emitHalaqahEvent } from "@/lib/webhooks-db";
import { studentCreatedPayload } from "@/lib/webhooks";
import { canAccessMosque } from "@/lib/mosque/access";
import {
  claimRegistration,
  getHalaqah,
  getMosqueRegistration,
  isFeatureEnabled,
  releaseRegistration,
  setRegistrationStudent,
} from "@/lib/mosque/db";
import { addStudentToHalaqah } from "@/lib/mosque/halaqat";
import { withMosqueTx } from "@/lib/mosque/enrollment-db";
import { logServerError } from "@/lib/dev-error-log";

/**
 * يوزّع تسجيلاً بانتظار التوزيع على حلقة من حلقات الجامع: يُحجز التسجيل
 * ذرّياً، ثم يُنشأ الطالب فعلياً بحلقته (استدعاء مباشر لقاعدة الحلقات)،
 * ثم يُربط التسجيل بمعرّف الطالب الحقيقي. فشل الإنشاء يُرجع الحجز.
 */
export async function POST(request: Request) {
  const body = (await request.json().catch(() => ({}))) as { registrationId?: unknown; pendingId?: unknown; halaqahId?: unknown };
  // pendingId: اسم الحقل القديم بواجهة نظام الجامع — يبقى مقبولاً للتوافق
  const registrationId = Number(body.registrationId ?? body.pendingId);
  const halaqahId = Number(body.halaqahId);

  if (!Number.isSafeInteger(registrationId) || !Number.isSafeInteger(halaqahId)) {
    return Response.json({ error: "بيانات ناقصة" }, { status: 400 });
  }

  const registration = await getMosqueRegistration(registrationId);
  if (!registration) return Response.json({ error: "الطالب غير موجود" }, { status: 404 });
  if (!(await canAccessMosque(registration.mosqueId))) return unauthorized();
  if (!(await isFeatureEnabled(registration.mosqueId, "halaqat"))) {
    return Response.json({ error: "الحلقات غير مفعّلة لهذا الجامع" }, { status: 404 });
  }
  if (registration.status === "assigned") return Response.json({ error: "هذا الطالب موزَّع أصلاً" }, { status: 409 });

  const halaqah = await getHalaqah(halaqahId);
  if (!halaqah || halaqah.mosqueId !== registration.mosqueId) {
    return Response.json({ error: "الحلقة غير موجودة" }, { status: 404 });
  }

  // نفس قفل الجامع الذي يستخدمه التوزيع الآلي والترقية: لا يتزاحم توزيع يدوي معهما على المقاعد
  const outcome = await withMosqueTx(registration.mosqueId, async () => {
    // الحالة السابقة تُقرأ بعد أخذ القفل لتُستعاد بدقة عند الفشل (منتظر يبقى منتظراً)
    const current = await getMosqueRegistration(registration.id);
    if (!current || current.status === "assigned") return { status: 409 as const };
    const previousStatus = current.status === "waitlisted" ? "waitlisted" : "pending";
    if (!(await claimRegistration(registration.id, halaqah.id))) return { status: 409 as const };
    let studentId: string;
    try {
      studentId = await addStudentToHalaqah(halaqah.id, registration.name);
    } catch (error) {
      await logServerError("assign:post", error);
      await releaseRegistration(registration.id, previousStatus);
      return { status: 500 as const };
    }
    await setRegistrationStudent(registration.id, studentId);
    return { status: 200 as const, studentId };
  });
  if (outcome.status === 409) return Response.json({ error: "هذا الطالب موزَّع أصلاً" }, { status: 409 });
  if (outcome.status === 500) {
    return Response.json({ error: "تعذّر إضافة الطالب للحلقة — حاول مرة ثانية" }, { status: 500 });
  }
  await emitHalaqahEvent(halaqah.id, "student.created", studentCreatedPayload(halaqah.id, outcome.studentId, registration.name));
  return Response.json({ ok: true });
}
