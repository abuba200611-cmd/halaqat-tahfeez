import { currentTeacher, unauthorized } from "@/lib/auth";
import { requireSupervisorAction } from "@/lib/team/authz";
import { rotateHalaqahTeacherInviteCode } from "@/lib/db";

/**
 * يدوّر رمز دعوة المعلّم الزميل لحلقة المعلّم الحالي — يُبطل القديم فوراً
 * (STEP 6E — M2). halaqahId يُشتَق حصراً من الجلسة (currentTeacher())،
 * لا من أي مدخل عميل — لا يوجد ما يمكن للمعلّم إرساله ليدوّر حلقة غيره.
 */
export async function POST() {
  const teacher = await currentTeacher();
  if (!teacher) return unauthorized();
  const denied = await requireSupervisorAction(teacher, "halaqah.invites", "تجديد رابط دعوة المعلّمين متاح لمشرف الحلقة فقط");
  if (denied) return denied;

  const inviteCode = await rotateHalaqahTeacherInviteCode(teacher.halaqahId);
  return Response.json({ inviteCode });
}
