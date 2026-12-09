import { currentTeacher, unauthorized } from "@/lib/auth";
import { getOnboardingFacts } from "@/lib/onboarding-db";
import { checkRateLimit, rateLimited } from "@/lib/rate-limit";

/**
 * حقائق البداية الموجّهة (003 US3) — قراءة فقط. الحلقة من الجلسة حصراً؛
 * أي معامل `halaqah` في الاستعلام يُهمل. الاستجابة أعداد وعلامات فقط:
 * بلا أسماء ولا معرّفات. القرار «هل تظهر البداية» يُحسب بالعميل من
 * lib/onboarding.ts (مع تفضيل «لاحقاً» المحلي).
 */
export async function GET() {
  const teacher = await currentTeacher();
  if (!teacher) return unauthorized();

  // سقف سخي: الصفحة الرئيسية تطلبها مرة لكل زيارة
  if (!(await checkRateLimit(`onboarding:${teacher.id}`, 300, 3600))) return rateLimited();

  const facts = await getOnboardingFacts(teacher.halaqahId, teacher.id, teacher.role);
  return Response.json({
    stage: facts.stage,
    students: facts.students,
    hasAttendance: facts.hasAttendance,
    hasWard: facts.hasWard,
    createdAt: facts.createdAt,
    role: facts.role,
  });
}
