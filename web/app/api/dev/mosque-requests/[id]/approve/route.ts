import { devConsoleGate } from "@/lib/dev-gate";
import { approveRegistrationRequest } from "@/lib/mosque-registration-db";
import { copyRequestLogoToMosque } from "@/lib/mosque-logo-db";
import { logServerError } from "@/lib/dev-error-log";
import { notifyRegistrationDecision } from "@/lib/mosque-request-mail";

const MESSAGES = {
  not_found: ["الطلب غير موجود", 404],
  already_decided: ["تم البتّ في هذا الطلب من قبل", 409],
  username_taken: ["اسم المستخدم صار محجوزاً لمدير جامع آخر", 409],
} as const;

/**
 * الموافقة: ينشئ الجامع ومديره بترانزاكشن واحدة (الأدوات في
 * lib/mosque-registration-db.ts). مكررة الاستدعاء = 409 بلا إنشاء ثانٍ.
 */
export async function POST(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const gate = await devConsoleGate();
  if (gate) return gate;

  const id = Number((await params).id);
  if (!Number.isSafeInteger(id) || id <= 0) return Response.json({ error: "معرّف غير صالح" }, { status: 400 });

  try {
    const result = await approveRegistrationRequest(id);
    if (!result.ok) {
      const [error, status] = MESSAGES[result.code];
      return Response.json({ error, code: result.code }, { status });
    }
    // شعار الطلب ينتقل إلى الجامع الجديد (بعد الالتزام؛ فشله لا يُبطل الموافقة)
    await copyRequestLogoToMosque(id, result.mosqueId);
    // إشعار المقدّم: فشله لا يُفشل الموافقة (يُسجَّل فقط)
    await notifyRegistrationDecision(id, { kind: "approved" });
    return Response.json({ ok: true, mosqueId: result.mosqueId });
  } catch (error) {
    await logServerError("dev:mosque-requests:approve", error);
    return Response.json({ error: "تعذّرت الموافقة" }, { status: 500 });
  }
}
