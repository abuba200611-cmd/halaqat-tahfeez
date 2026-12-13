import { logServerError } from "@/lib/dev-error-log";
import { UserError } from "@/lib/user-error";

export const GENERIC_ERROR_MESSAGE = "حدث خطأ غير متوقع، حاول مرة أخرى";
export const BAD_REQUEST_MESSAGE = "طلب غير صحيح";

/**
 * ردّ catch موحّد للمسارات: UserError → رسالته نفسها بـ400؛ جسم JSON تالف → 400 عام؛
 * غير ذلك → تسجيل في dev_error_log ورسالة عامة بـ500 (لا تسريب لرسائل القاعدة/القيود).
 */
export async function errorResponse(scope: string, error: unknown): Promise<Response> {
  if (error instanceof UserError) return Response.json({ error: error.message }, { status: 400 });
  if (error instanceof SyntaxError) return Response.json({ error: BAD_REQUEST_MESSAGE }, { status: 400 });
  await logServerError(scope, error);
  return Response.json({ error: GENERIC_ERROR_MESSAGE }, { status: 500 });
}
