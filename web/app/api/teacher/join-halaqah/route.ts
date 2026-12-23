import { currentTeacher, unauthorized } from "@/lib/auth";
import { guardImpersonation } from "@/lib/dev-impersonation";
import { errorResponse } from "@/lib/error-response";
import { checkRateLimit, rateLimited } from "@/lib/rate-limit";
import { cleanTeacherJoinCode } from "@/lib/teacher-invite";
import { MOVE_BLOCK_MESSAGE, findHalaqahByTeacherInvite, moveTeacherToHalaqah, previewMove, type MoveState } from "@/lib/teacher-move-db";

/*
  صاحب حساب قائم يفتح رابط دعوة معلّم: معاينة (GET) ثم انضمام بتأكيده (POST).
  المعلّم من الجلسة حصراً. الحدّ مشترك بين الطريقتين لأن الرمز ٤٠ بت بلا سرّ آخر.
*/

const MAX_PER_HOUR = 30;
const INVALID = { error: "رابط الدعوة غير صحيح أو تغيّر. اطلب من المشرف رابطاً جديداً." };

const blockMessage = (state: MoveState) => (state === "ready" || state === "already" ? null : MOVE_BLOCK_MESSAGE[state]);
const underLimit = (teacherId: number) => checkRateLimit(`teacher-join-halaqah:${teacherId}`, MAX_PER_HOUR, 3600);

export async function GET(request: Request) {
  const teacher = await currentTeacher();
  if (!teacher) return unauthorized();
  if (!(await underLimit(teacher.id))) return rateLimited();
  const code = cleanTeacherJoinCode(new URL(request.url).searchParams.get("code"));
  if (!code) return Response.json(INVALID, { status: 400 });
  try {
    const target = await findHalaqahByTeacherInvite(code);
    if (!target) return Response.json(INVALID, { status: 404 });
    const state = await previewMove(teacher.id, target.id);
    return Response.json({ state, message: blockMessage(state), halaqahName: target.name, currentHalaqahName: teacher.halaqahName });
  } catch (error) {
    return errorResponse("teacher:join-halaqah.get", error);
  }
}

export async function POST(request: Request) {
  const teacher = await currentTeacher();
  if (!teacher) return unauthorized();
  const blocked = await guardImpersonation();
  if (blocked) return blocked;
  if (!(await underLimit(teacher.id))) return rateLimited();
  const body = (await request.json().catch(() => ({}))) as { code?: unknown };
  const code = cleanTeacherJoinCode(body.code);
  if (!code) return Response.json(INVALID, { status: 400 });
  try {
    const result = await moveTeacherToHalaqah(teacher.id, code);
    if (result.state === "invalid") return Response.json(INVALID, { status: 404 });
    const message = blockMessage(result.state);
    if (message) return Response.json({ error: message, state: result.state }, { status: 409 });
    return Response.json({ ok: true, halaqahName: result.halaqahName });
  } catch (error) {
    return errorResponse("teacher:join-halaqah.post", error);
  }
}
