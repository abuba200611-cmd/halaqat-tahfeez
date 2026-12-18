import { currentTeacher, unauthorized } from "@/lib/auth";
import { halaqahTeacherInviteCode, listHalaqahTeachers } from "@/lib/db";

/** قائمة الفريق للمساعد — بلا اسم الدخول (username) */
function teamForAssistant(team: Awaited<ReturnType<typeof listHalaqahTeachers>>) {
  return team.map((member) => {
    const { username, ...rest } = member;
    void username;
    return rest;
  });
}

/** رابط دعوة معلّم زميل (مساعد مشرف) لنفس الحلقة، وقائمة فريقها الحالي */
export async function GET(request: Request) {
  const teacher = await currentTeacher();
  if (!teacher) return unauthorized();

  // رمز دعوة المعلّمين للمشرف فقط؛ المساعد يرى قائمة الفريق دون الرمز
  if (teacher.role !== "supervisor") {
    const team = teamForAssistant(await listHalaqahTeachers(teacher.halaqahId));
    return Response.json({ code: null, link: null, team });
  }

  const [code, team] = await Promise.all([
    halaqahTeacherInviteCode(teacher.halaqahId),
    listHalaqahTeachers(teacher.halaqahId),
  ]);
  const origin = new URL(request.url).origin;
  return Response.json({ code, link: `${origin}/?join=${code}`, team });
}
