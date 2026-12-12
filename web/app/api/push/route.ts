import { errorResponse } from "@/lib/error-response";
import { UserError } from "@/lib/user-error";
import { currentTeacher, unauthorized } from "@/lib/auth";
import { deletePushSubscription, savePushSubscription } from "@/lib/db";
import { getVapidPublicKey } from "@/lib/push";
import { isAllowedPushEndpoint } from "@/lib/push-endpoint";

/** المفتاح العام لـ VAPID — يحتاجه المتصفّح ليُنشئ الاشتراك */
export async function GET() {
  const teacher = await currentTeacher();
  if (!teacher) return unauthorized();

  const publicKey = await getVapidPublicKey();
  if (!publicKey) return Response.json({ error: "الإشعارات غير متاحة" }, { status: 503 });
  return Response.json({ publicKey });
}

/** حفظ اشتراك جهاز المعلّم في الإشعارات */
export async function POST(request: Request) {
  const teacher = await currentTeacher();
  if (!teacher) return unauthorized();

  try {
    const body = (await request.json()) as { subscription?: unknown };
    const sub = body.subscription as
      | { endpoint?: unknown; keys?: { p256dh?: unknown; auth?: unknown } }
      | undefined;

    const endpoint = String(sub?.endpoint ?? "").trim();
    const p256dh = String(sub?.keys?.p256dh ?? "").trim();
    const auth = String(sub?.keys?.auth ?? "").trim();
    if (!endpoint || !p256dh || !auth) throw new UserError("بيانات الاشتراك ناقصة");
    if (!isAllowedPushEndpoint(endpoint)) throw new UserError("عنوان خدمة الإشعارات غير مدعوم");

    await savePushSubscription(teacher.id, { endpoint, p256dh, auth });
    return Response.json({ ok: true });
  } catch (error) {
    return errorResponse("push:subscribe", error);
  }
}

/** إلغاء اشتراك جهاز — عند إيقاف الإشعارات */
export async function DELETE(request: Request) {
  const teacher = await currentTeacher();
  if (!teacher) return unauthorized();

  const body = (await request.json().catch(() => ({}))) as { endpoint?: unknown };
  const endpoint = String(body.endpoint ?? "").trim();
  if (endpoint) await deletePushSubscription(teacher.id, endpoint);
  return Response.json({ ok: true });
}
