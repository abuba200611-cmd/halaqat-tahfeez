import { currentTeacher, unauthorized } from "@/lib/auth";
import { errorResponse } from "@/lib/error-response";
import { loadWardStats } from "@/lib/knights/knights-db";
import { isKnightKind } from "@/lib/knights/periods";
import { buildProductivity, isBrowsableDate, productivityPeriod } from "@/lib/productivity";
import { riyadhTodayISO } from "@/lib/riyadh-date";
import { requireSupervisorAction } from "@/lib/team/authz";

/** إنتاجية الحلقة للمشرف: ?period=week|month&date=YYYY-MM-DD (الافتراضي الشهر الهجري الحالي). الحلقة من الجلسة. */
export async function GET(request: Request) {
  const teacher = await currentTeacher();
  if (!teacher) return unauthorized();
  const denied = await requireSupervisorAction(teacher, "halaqah.productivity", "صفحة الإنتاجية لمشرف الحلقة فقط");
  if (denied) return denied;

  const today = riyadhTodayISO();
  const params = new URL(request.url).searchParams;
  const kind = params.get("period") ?? "month";
  const date = params.get("date") ?? today;
  if (!isKnightKind(kind)) return Response.json({ error: "الفترة غير صحيحة" }, { status: 400 });
  if (!isBrowsableDate(date, today)) return Response.json({ error: "التاريخ غير صحيح" }, { status: 400 });

  try {
    const period = productivityPeriod(kind, date, today);
    const stats = await loadWardStats(teacher.halaqahId, period);
    return Response.json(buildProductivity(period, stats), { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return errorResponse("halaqah.productivity", error);
  }
}
