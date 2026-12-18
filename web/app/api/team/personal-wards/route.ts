import { currentTeacher, unauthorized } from "@/lib/auth";
import { guardImpersonation } from "@/lib/dev-impersonation";
import { errorResponse } from "@/lib/error-response";
import { checkRateLimit, rateLimited } from "@/lib/rate-limit";
import { loadTeacherAccess, requireSupervisorAction } from "@/lib/team/authz";
import type { Teacher } from "@/lib/db";
import { listFollowPersonalWards, reviewPersonalWard } from "@/lib/personal-ward-db";
import { isPersonalWardStatus, parseReviewDecision, reviewConflictMessage, SELF_REVIEW_MESSAGE } from "@/lib/personal-ward";

/*
  متابعة أوراد المعلّمين الشخصية (009 US4، FR-037/038/053، contracts/personal-wards-api.md): للمشرف وحده
  (إجراء «wards.personal_review» غير قابل للتفويض). الحلقة من الجلسة؛ ورد حلقة أخرى ⇒ 404 موحّد.
  لا إشعار ولا webhook (FR-041). المشرف لا يعتمد وردَه هو (FR-038).
*/

const DENIED_MESSAGE = "متابعة أوراد الفريق لمشرف الحلقة فقط";

async function guard(write: boolean): Promise<{ teacher: Teacher; denied: null } | { teacher: null; denied: Response }> {
  const teacher = await currentTeacher();
  if (!teacher) return { teacher: null, denied: unauthorized() };
  const refused = await requireSupervisorAction(teacher, "wards.personal_review", DENIED_MESSAGE);
  if (refused) return { teacher: null, denied: refused };
  const access = await loadTeacherAccess(teacher);
  if (!access.scoped) return { teacher: null, denied: Response.json({ error: "غير موجود" }, { status: 404 }) };
  if (write) {
    const blocked = await guardImpersonation();
    if (blocked) return { teacher: null, denied: blocked };
    if (!(await checkRateLimit(`team:${teacher.id}`, 120, 3600))) return { teacher: null, denied: rateLimited() };
  }
  return { teacher, denied: null };
}

export async function GET(request: Request) {
  const { teacher, denied } = await guard(false);
  if (denied) return denied;
  try {
    const raw = new URL(request.url).searchParams.get("status");
    if (raw !== null && !isPersonalWardStatus(raw)) return Response.json({ error: "حالة غير صحيحة" }, { status: 400 });
    const wards = await listFollowPersonalWards(teacher.halaqahId, raw ?? undefined);
    return Response.json({ wards });
  } catch (error) {
    return errorResponse("team-personal-wards:get", error);
  }
}

export async function PATCH(request: Request) {
  const { teacher, denied } = await guard(true);
  if (denied) return denied;
  try {
    const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
    const id = Number(body.id);
    if (!Number.isInteger(id) || id <= 0) return Response.json({ error: "معرّف الورد غير صحيح" }, { status: 400 });
    const decision = parseReviewDecision(body);
    const outcome = await reviewPersonalWard(teacher.halaqahId, teacher.id, id, decision);
    switch (outcome.kind) {
      case "ok":
        return Response.json({ ok: true, id, status: decision.status });
      case "not_found":
        return Response.json({ error: "الورد غير موجود" }, { status: 404 });
      case "self":
        return Response.json({ error: SELF_REVIEW_MESSAGE, code: "SELF_REVIEW" }, { status: 403 });
      case "conflict":
        return Response.json({ error: reviewConflictMessage(outcome.current), code: "CONFLICT", current: outcome.current }, { status: 409 });
    }
  } catch (error) {
    return errorResponse("team-personal-wards:patch", error);
  }
}
