import { errorResponse } from "@/lib/error-response";
import { getMetricsForHalaqah } from "@/lib/mosque/halaqat";
import { isPeriodChoice, resolvePeriod } from "@/lib/mosque/report-periods";
import { riyadhTodayISO } from "@/lib/riyadh-date";
import { guardStandaloneFeature } from "@/lib/standalone-feature-guard";
import { buildStandaloneHonor } from "@/lib/standalone-honor";

const PERIOD_ERROR = "period يجب أن يكون this_week أو last_week أو hijri_month";

/*
  لوحة الشرف لحلقتي (009، US5): ترتيب طلاب هذه الحلقة فقط، ميزة `honor_board` مفعّلة، الحلقة من الجلسة.
  بلا معلّمين ولا أوسمة ولا فارس (انظر lib/standalone-honor.ts).
*/
export async function GET(request: Request) {
  const guard = await guardStandaloneFeature("honor_board");
  if ("denied" in guard) return guard.denied;

  const periodParam = new URL(request.url).searchParams.get("period") ?? "this_week";
  if (!isPeriodChoice(periodParam) || periodParam === "custom") {
    return Response.json({ error: PERIOD_ERROR }, { status: 400 });
  }
  const resolved = resolvePeriod(periodParam);
  if (!resolved) return Response.json({ error: PERIOD_ERROR }, { status: 400 });
  // لا نحسب أياماً لم تأتِ بعد
  const today = riyadhTodayISO();
  const period = { from: resolved.from > today ? today : resolved.from, to: resolved.to > today ? today : resolved.to };

  try {
    const { teacher } = guard;
    const metrics = await getMetricsForHalaqah(
      { id: teacher.halaqahId, halaqahName: teacher.halaqahName, teacherName: teacher.teacherName },
      period.from,
      period.to,
    );
    if (!metrics) return Response.json({ error: "تعذّر حساب الفترة" }, { status: 400 });
    return Response.json(buildStandaloneHonor(metrics, period), { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return errorResponse("teacher.honor.get", error);
  }
}
