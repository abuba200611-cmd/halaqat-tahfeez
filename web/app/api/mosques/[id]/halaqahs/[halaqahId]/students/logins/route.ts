import { paramNotFound, parsePositiveIntParam } from "@/lib/mosque/api-gate";
import { unauthorized } from "@/lib/mosque/admin-auth";
import { canAccessMosque } from "@/lib/mosque/access";
import { getHalaqah, getMosque } from "@/lib/mosque/db";
import { readLoginSources, type LoginSource } from "@/lib/login-source-db";
import { listStudentLogins } from "@/lib/student-login-unlink-db";

/**
 * 008 — طلاب الحلقة الذين لهم دخول (معرّف، اسم، أنواع، مصدر) لقسم «حسابات الطلاب» عند مدير الجامع.
 * بلا اسم مستخدم ولا بريد. الحلقة تتبع الجامع وإلا 404 موحّدة. فشل قراءة المصدر ⇒ source: null.
 */
export async function GET(_request: Request, { params }: { params: Promise<{ id: string; halaqahId: string }> }) {
  const { id, halaqahId: rawHalaqahId } = await params;
  const mosqueId = parsePositiveIntParam(id);
  const halaqahId = parsePositiveIntParam(rawHalaqahId);
  if (mosqueId === null || halaqahId === null) return paramNotFound();
  if (!(await canAccessMosque(mosqueId))) return unauthorized();
  if (!(await getMosque(mosqueId))) return Response.json({ error: "الجامع غير موجود" }, { status: 404 });
  const halaqah = await getHalaqah(halaqahId);
  if (!halaqah || halaqah.mosqueId !== mosqueId) return Response.json({ error: "الحلقة غير موجودة" }, { status: 404 });

  const students = await listStudentLogins(halaqahId);
  let sources = new Map<string, LoginSource>();
  try {
    sources = await readLoginSources(halaqahId);
  } catch {
    // الجدول غير موجود بعد
  }
  return Response.json(
    { students: students.map((s) => ({ id: s.id, name: s.name, kinds: s.kinds, source: sources.get(s.id) ?? null })) },
    { headers: { "Cache-Control": "no-store" } },
  );
}
