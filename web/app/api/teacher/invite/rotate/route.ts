import { currentTeacher, unauthorized } from "@/lib/auth";
import { requireSupervisorAction } from "@/lib/team/authz";
import { rotateHalaqahInviteCode } from "@/lib/db";

/**
 * يدوّر رمز دعوة الطلاب — مشرف الحلقة (المالك) فقط؛ الرمز القديم يبطل
 * فوراً لأن العمود نفسه مصدر الحقيقة الوحيد. halaqahId من الجلسة حصراً.
 */
export async function POST(request: Request) {
  const teacher = await currentTeacher();
  if (!teacher) return unauthorized();
  const denied = await requireSupervisorAction(teacher, "halaqah.invites", "تجديد رابط الدعوة متاح لمشرف الحلقة فقط");
  if (denied) return denied;

  const code = await rotateHalaqahInviteCode(teacher.halaqahId);
  const origin = new URL(request.url).origin;
  return Response.json({ code, link: `${origin}/student-join?invite=${encodeURIComponent(code)}` });
}
