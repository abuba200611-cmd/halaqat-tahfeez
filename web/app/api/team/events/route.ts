import { errorResponse } from "@/lib/error-response";
import { listTeamEvents } from "@/lib/team/events-db";
import { teamGuard } from "../_guard";

/** سجل الفريق (FR-027): أسماء المنفّذ/الهدف للمعلّمين فقط، والطالب بمعرّف مختصر بلا اسم */
export async function GET(request: Request) {
  const guard = await teamGuard("team.permissions", false);
  if (guard.denied) return guard.denied;

  try {
    const raw = Number(new URL(request.url).searchParams.get("limit"));
    const limit = Number.isFinite(raw) && raw > 0 ? Math.trunc(raw) : 100;
    return Response.json({ events: await listTeamEvents(guard.teacher.halaqahId, limit) });
  } catch (error) {
    return errorResponse("team:events", error);
  }
}
