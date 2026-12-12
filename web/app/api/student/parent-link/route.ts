import { currentStudent, studentUnauthorized } from "@/lib/auth";
import { isStudentActive, STUDENT_INACTIVE_MESSAGE } from "@/lib/db";
import { createParentLinkToken } from "@/lib/parent-db";
import { checkRateLimit, rateLimited } from "@/lib/rate-limit";

/**
 * الطالب يصدر رابط دعوة لولي أمره (STEP 61). الحلقة والطالب من جلسته حصراً —
 * أي قيمة بجسم الطلب تُتجاهَل تماماً.
 */
export async function POST() {
  const student = await currentStudent();
  if (!student) return studentUnauthorized();
  if (!(await isStudentActive(student.teacherId, student.id))) {
    return Response.json({ error: STUDENT_INACTIVE_MESSAGE }, { status: 403 });
  }

  if (!(await checkRateLimit(`parent-invite:student:${student.teacherId}:${student.id}`, 10, 3600))) {
    return rateLimited();
  }

  const issued = await createParentLinkToken({
    halaqahId: student.teacherId,
    studentId: student.id,
    createdBy: "student",
  });
  if (!issued) return Response.json({ error: "تعذّر إنشاء الرابط" }, { status: 404 });

  return Response.json({ token: issued.token, expiresAt: issued.expiresAt });
}
