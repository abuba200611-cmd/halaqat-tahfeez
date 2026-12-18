import { errorResponse } from "@/lib/error-response";
import { getKnightsOverview } from "@/lib/knights/knights-db";
import { guardKnights } from "@/lib/knights/guard";
import { riyadhTodayISO } from "@/lib/riyadh-date";

/*
  فارس الأسبوع/الشهر (contracts/knights-api.md): للمشرف والمعلّم فقط، ميزة `knights` مفعّلة، الحلقة من الجلسة.
  الاستدعاء يثبّت (كسولاً وحتمياً) آخر أسبوع وآخر شهر مغلقَين ثم يقرأ الحالي والسجل. بلا تصدير (FR-127).
*/
export async function GET() {
  const guard = await guardKnights();
  if ("denied" in guard) return guard.denied;

  try {
    const overview = await getKnightsOverview(guard.teacher.halaqahId, riyadhTodayISO());
    return Response.json(overview, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return errorResponse("halaqah.knights.get", error);
  }
}
