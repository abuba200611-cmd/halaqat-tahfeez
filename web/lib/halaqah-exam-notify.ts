import { after } from "next/server";
import { sendPushToParentsOfExam, sendPushToStudent, sendPushToTeacher } from "@/lib/push";
import { juzRangeLabel } from "@/lib/mosque/exams";
import type { HalaqahResultView } from "@/lib/halaqah-exams-db";

/*
  إشعارات نشر نتيجة اختبار في الحلقة المستقلة — الطالب وولي أمره (نفس صياغة مسار الجامع) والمعلّم المرشِّح.
  كلٌّ بعد إرجاع الرد وبسقف ٣ ثوانٍ: فشل الإشعار أو بطؤه لا يؤخّر النشر ولا يُفشله. لا واتساب هنا (خدمة جامع).
*/

const withTimeout = (task: Promise<unknown>) =>
  Promise.race([task, new Promise((resolve) => setTimeout(resolve, 3000))]).catch(() => undefined);

/** يشعِر بنشر نتيجة إن كانت أول نشر فقط */
export function notifyHalaqahExamPublished(firstPublish: boolean, result: HalaqahResultView): void {
  if (!firstPublish) return;
  const examName = `${result.typeName} (${juzRangeLabel(result.juzFrom, result.juzTo)})`;
  const studentText = `نتيجة ${examName}: ${result.score} من ${result.maxScore} — ${result.passed ? "ناجح 🎉" : "لم يُجتز"}`;
  after(async () => {
    await withTimeout(
      sendPushToStudent(result.halaqahId, result.studentId, {
        title: "نتيجة اختبارك",
        body: studentText,
        url: "/student/exams",
        tag: `halaqah-exam-result-${result.id}`,
      }),
    );
    await withTimeout(sendPushToParentsOfExam(result.halaqahId, result.studentId, examName, result.passed));
    await withTimeout(
      sendPushToTeacher(result.nominatedBy, {
        title: "نُشرت نتيجة اختبار",
        body: `${result.studentName} — ${examName}: ${result.passed ? "ناجح" : "لم يُجتز"}.`,
        url: "/exams",
        tag: `halaqah-exam-published-${result.id}`,
      }),
    );
  });
}
