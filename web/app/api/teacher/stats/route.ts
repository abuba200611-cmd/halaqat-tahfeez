import { errorResponse } from "@/lib/error-response";
import { getHalaqahStats } from "@/lib/mosque/halaqat";
import { guardStandaloneFeature } from "@/lib/standalone-feature-guard";

/*
  إحصائيات حلقتي (009، FR-044): أرقام حلقة الجلسة وحدها (الحلقة من الجلسة لا من الطلب)، ميزة `stats` مفعّلة.
  الورد الشخصي للمعلّم لا يدخل الأرقام (getHalaqahStats تقرأ طلاب الحلقة فقط).
*/
export async function GET() {
  const guard = await guardStandaloneFeature("stats");
  if ("denied" in guard) return guard.denied;

  try {
    const stats = await getHalaqahStats(guard.teacher.halaqahId);
    return Response.json(
      { halaqahName: guard.teacher.halaqahName, stats },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    return errorResponse("teacher.stats.get", error);
  }
}
