import { currentStudent, studentUnauthorized } from "@/lib/auth";
import { halaqahClassmatesVisible } from "@/lib/db";
import { getHalaqahStage } from "@/lib/halaqah-stage-db";

/** سياق تنقّل الطالب (004): فئة الحلقة وهل ميزة الزملاء مفعّلة — يبني منها الهيكل قائمته */
export async function GET() {
  const student = await currentStudent();
  if (!student) return studentUnauthorized();
  const [stage, classmatesEnabled] = await Promise.all([
    getHalaqahStage(student.teacherId),
    halaqahClassmatesVisible(student.teacherId),
  ]);
  return Response.json({ stage, classmatesEnabled });
}
