import { currentStudent, studentUnauthorized } from "@/lib/auth";
import { resolveHalaqahFeature } from "@/lib/halaqah-access-db";
import { HALAQAH_EXAMS_FEATURE, listPublishedHalaqahResultsForStudent } from "@/lib/halaqah-exams-db";
import { listPublishedResultsForStudent } from "@/lib/mosque/exams-db";
import { isFeatureEnabled } from "@/lib/mosque/db";
import { getMosqueIdForHalaqah } from "@/lib/fees-db";

/**
 * نتائج اختبارات الطالب المنشورة فقط — halaqahId وstudentId من الجلسة
 * حصراً، والمسوّدات لا تظهر أبداً. حلقة بلا جامع (009 US5): من halaqah_exam_results
 * خلف ميزة «exams» الخاصة بالحلقة، بلا ملاحظات الممتحن.
 */
export async function GET() {
  const student = await currentStudent();
  if (!student) return studentUnauthorized();
  const mosqueId = await getMosqueIdForHalaqah(student.teacherId);
  if (mosqueId === null) {
    if (!(await resolveHalaqahFeature(student.teacherId, HALAQAH_EXAMS_FEATURE))) {
      return Response.json({ error: "غير موجود" }, { status: 404 });
    }
    return Response.json({ results: await listPublishedHalaqahResultsForStudent(student.teacherId, student.id) });
  }
  if (!(await isFeatureEnabled(mosqueId, "exams"))) {
    return Response.json({ error: "غير موجود" }, { status: 404 });
  }
  return Response.json({ results: await listPublishedResultsForStudent(student.teacherId, student.id) });
}
