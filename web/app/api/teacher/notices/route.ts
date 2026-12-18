import { currentTeacher, unauthorized } from "@/lib/auth";
import { guardImpersonation } from "@/lib/dev-impersonation";
import { errorResponse } from "@/lib/error-response";
import { checkRateLimit, rateLimited } from "@/lib/rate-limit";
import { dismissNotice, isNoticeKey, listTeacherNotices } from "@/lib/team/notices";

/*
  إشعارات «مرة واحدة» للمعلّم الحالي (009 FR-108، SC-029). تخص صاحب الجلسة وحده؛ للمشرف فقط تخرج إشعارات فعلاً.
  GET: { notices: [{ key }] }. POST { key }: إغلاق الإشعار فلا يتكرر.
*/

export async function GET() {
  const teacher = await currentTeacher();
  if (!teacher) return unauthorized();
  try {
    const keys = await listTeacherNotices(teacher);
    return Response.json({ notices: keys.map((key) => ({ key })) });
  } catch (error) {
    return errorResponse("teacher.notices.get", error);
  }
}

export async function POST(request: Request) {
  const teacher = await currentTeacher();
  if (!teacher) return unauthorized();
  const blocked = await guardImpersonation();
  if (blocked) return blocked;
  try {
    if (!(await checkRateLimit(`teacher-notices:${teacher.id}`, 60, 3600))) return rateLimited();
    const body = (await request.json().catch(() => ({}))) as { key?: unknown };
    if (!isNoticeKey(body.key)) return Response.json({ error: "إشعار غير معروف" }, { status: 400 });
    await dismissNotice(teacher.id, body.key);
    return Response.json({ ok: true });
  } catch (error) {
    return errorResponse("teacher.notices.post", error);
  }
}
