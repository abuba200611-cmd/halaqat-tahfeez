import { parsePositiveIntParam, paramNotFound } from "@/lib/mosque/api-gate";
import { unauthorized } from "@/lib/mosque/admin-auth";
import { canAccessMosque } from "@/lib/mosque/access";
import { listHalaqahs } from "@/lib/mosque/db";

const ADMIN_LINK_DISABLED_MESSAGE =
  "لا يمكن إضافة حلقة برمز دعوة الطلاب. أرسل للمعلّم (مشرف الحلقة) رابط انضمام المعلّمين الخاص بالجامع ليضيف حلقته بنفسه.";

/**
 * تعطيل إضافة حلقة للجامع من طرف المدير: رمز دعوة الطلاب يتداوله الطلاب
 * وأولياء أمورهم، فاستخدامه لربط حلقة بجامع دون موافقة معلّمها يُعد استيلاءً
 * عليها. الحلقة تنضم للجامع فقط بفعل مشرفها نفسه عبر رابط /join-mosque
 * (POST /api/teacher/join-mosque) بعد فتح رابط انضمام المعلّمين.
 */
export async function POST(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const mosqueId = parsePositiveIntParam((await params).id);
  if (mosqueId === null) return paramNotFound();
  if (!(await canAccessMosque(mosqueId))) return unauthorized();

  return Response.json({ error: ADMIN_LINK_DISABLED_MESSAGE }, { status: 403 });
}

/** حلقات هذا الجامع فقط (halaqahs.mosque_id) — تستخدمها صفحات الإدارة كالانضباط */
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const mosqueId = parsePositiveIntParam((await params).id);
  if (mosqueId === null) return paramNotFound();
  if (!(await canAccessMosque(mosqueId))) return unauthorized();

  return Response.json({ halaqahs: await listHalaqahs(mosqueId) });
}
