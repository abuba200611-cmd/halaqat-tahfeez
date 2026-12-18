import { errorResponse } from "@/lib/error-response";
import { guardKnights } from "@/lib/knights/guard";
import { loadBoard } from "@/lib/knights/knights-db";
import { isIsoDate, isKnightKind, periodContaining } from "@/lib/knights/periods";
import { riyadhTodayISO } from "@/lib/riyadh-date";

/*
  لوحة المتميزين (contracts/knights-api.md): ?period=week|month&start=YYYY-MM-DD (الافتراضي الفترة الحالية).
  `start` بتنسيق صارم وإلا 400؛ أي تاريخ صالح يُحمَل على الفترة التي تحويه. الفرز في العميل.
  نسبة الحضور وانتظام التسميع نسب مئوية صحيحة (٠–١٠٠) أو null (لا بيانات)، والحضور لا يؤثر على الدرجة.
*/
export async function GET(request: Request) {
  const guard = await guardKnights();
  if ("denied" in guard) return guard.denied;

  const params = new URL(request.url).searchParams;
  const kind = params.get("period") ?? "week";
  if (!isKnightKind(kind)) return Response.json({ error: "الفترة غير صحيحة" }, { status: 400 });
  const startParam = params.get("start");
  if (startParam !== null && !isIsoDate(startParam)) return Response.json({ error: "تاريخ البداية غير صحيح" }, { status: 400 });

  try {
    const period = periodContaining(kind, startParam ?? riyadhTodayISO());
    const board = await loadBoard(guard.teacher.halaqahId, period);
    return Response.json(board, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return errorResponse("halaqah.knights.board", error);
  }
}
