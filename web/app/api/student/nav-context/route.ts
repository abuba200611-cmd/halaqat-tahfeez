import { currentStudent, studentUnauthorized } from "@/lib/auth";
import { halaqahClassmatesVisible } from "@/lib/db";
import { resolveHalaqahFeature } from "@/lib/halaqah-access-db";
import { getHalaqahStage } from "@/lib/halaqah-stage-db";
import { requireStudentPermission } from "@/lib/team/authz";

/**
 * سياق تنقّل الطالب (004): فئة الحلقة وهل ميزة الزملاء مفعّلة — يبني منها الهيكل قائمته.
 * 009 US8: arifAttendance = الطالب ممنوح attendance.record الآن (فحص حيّ عند كل طلب، فيسقط القسم فور السحب/الإيقاف).
 * arifWards = مسؤول الأوراد (wards.record) بالمبدأ نفسه.
 * هو إخفاء للواجهة فقط؛ الحارس الحقيقي في /api/student/arif/attendance و/api/student/arif/wards.
 */
export async function GET() {
  const student = await currentStudent();
  if (!student) return studentUnauthorized();
  const [stage, classmatesEnabled, juzProgress, arifDenied, arifWardsDenied] = await Promise.all([
    getHalaqahStage(student.teacherId),
    halaqahClassmatesVisible(student.teacherId),
    // 009 (R18): حلقة الجامع الأصلية ترجع true دائماً؛ المستقلة بحسب «مميزات حلقتي»
    resolveHalaqahFeature(student.teacherId, "juz_progress"),
    // فشل فحص الصلاحية لا يكسر تنقّل كل الطلاب: يُخفى القسم فقط
    requireStudentPermission(student, "attendance.record").catch(() => new Response(null, { status: 403 })),
    requireStudentPermission(student, "wards.record").catch(() => new Response(null, { status: 403 })),
  ]);
  return Response.json({
    stage,
    classmatesEnabled,
    features: { juz_progress: juzProgress },
    arifAttendance: arifDenied === null,
    arifWards: arifWardsDenied === null,
  });
}
