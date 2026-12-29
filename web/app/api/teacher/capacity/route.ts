import { currentTeacher, unauthorized } from "@/lib/auth";
import { MAX_CAPACITY } from "@/lib/enrollment";
import { getHalaqahCapacity, setStandaloneCapacity } from "@/lib/halaqah-capacity-db";
import { checkRateLimit, rateLimited } from "@/lib/rate-limit";
import { requireSupervisorAction } from "@/lib/team/authz";

/** الحد الأعلى لطلاب حلقة المعلّم (من الجلسة) وعددهم الآن */
export async function GET() {
  const teacher = await currentTeacher();
  if (!teacher) return unauthorized();
  const current = await getHalaqahCapacity(teacher.halaqahId);
  if (!current) return Response.json({ error: "الحلقة غير موجودة" }, { status: 404 });
  return Response.json({ ...current, role: teacher.role });
}

/** يحدد الحد أو يزيله (null) — مشرف الحلقة المستقلة فقط؛ حلقة الجامع سعتها عند إدارة الجامع */
export async function PATCH(request: Request) {
  const teacher = await currentTeacher();
  if (!teacher) return unauthorized();
  const denied = await requireSupervisorAction(teacher, "halaqah.settings", "تغيير إعدادات الحلقة متاح لمشرف الحلقة فقط");
  if (denied) return denied;
  if (!(await checkRateLimit(`capacity-setting:${teacher.halaqahId}`, 30, 3600))) return rateLimited();

  const { capacity } = (await request.json().catch(() => ({}))) as { capacity?: unknown };
  const valid = capacity === null || (typeof capacity === "number" && Number.isInteger(capacity) && capacity >= 1 && capacity <= MAX_CAPACITY);
  if (!valid) return Response.json({ error: `اكتب عدداً من 1 إلى ${MAX_CAPACITY}` }, { status: 400 });

  if (!(await setStandaloneCapacity(teacher.halaqahId, capacity as number | null))) {
    return Response.json({ error: "عدد طلاب حلقات الجامع تحدده إدارة الجامع" }, { status: 403 });
  }
  return Response.json({ ok: true });
}
