import { clientIp } from "@/lib/client-ip";
import { checkLoginRateLimit, recordFailedLoginAttempt } from "@/lib/db";
import { LOGIN_DUMMY_PASSWORD_HASH, verifyPassword } from "@/lib/auth";
import { findParentByIdentifier } from "@/lib/parent-db";
import { establishParentSessionAfterLogin } from "@/lib/parent-login-session";
import { parseLoginIdentifier, publicParentEmail } from "@/lib/parent-accounts";
import { peekRateLimit, rateLimited, recordRateLimitHit } from "@/lib/rate-limit";
import { loginFailureKey } from "@/lib/login-key";
import { logSecurityEvent } from "@/lib/audit-log";

/**
 * دخول ولي الأمر بـ`identifier` (بريد أو اسم دخول؛ فيه «@» = بريد)، ويبقى الحقل القديم `email` يعمل.
 * - البريد: سلوك اليوم كما هو (404 no_account لبريد غير مسجّل، قرار المالك).
 * - اسم الدخول: لا كشف لوجود الاسم — اسم غير موجود وكلمة خاطئة يردّان 401 بالرسالة نفسها.
 * - حساب أنشأه مشرف ولا إقرار له: 409 consent_required بلا كوكي حتى يُعاد الطلب بـ privacyConsent:true (FR-089).
 */
export async function POST(request: Request) {
  const ip = clientIp(request);
  if (!(await checkLoginRateLimit(ip))) {
    return Response.json({ error: "محاولات كثيرة، حاول بعد شوي" }, { status: 429 });
  }

  const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
  const identifier = parseLoginIdentifier(String(body.identifier ?? body.email ?? ""));
  const password = String(body.password ?? "");
  const kind = identifier?.kind ?? "email";
  const value = identifier?.value ?? "";
  const badCredentials = kind === "email" ? "البريد الإلكتروني أو كلمة المرور غير صحيحة" : "اسم الدخول أو كلمة المرور غير صحيحة";

  // سقف لكل معرّف على المحاولات الفاشلة فقط (نفس نمط المعلّم): فحص قبل التحقّق
  // واحتساب عند فشله حصراً، فلا يقفل أحد حساب ولي الأمر برشّ محاولات ناجحة
  const limitKey = loginFailureKey(`parent-login:${kind}`, ip, value);
  if (!(await peekRateLimit(limitKey, 10, 900))) {
    return rateLimited();
  }

  const parent = identifier ? await findParentByIdentifier(identifier) : null;
  if (!parent) {
    await recordRateLimitHit(limitKey, 900);
    await recordFailedLoginAttempt(ip);
    await logSecurityEvent({ event: "login.failure", actorKind: "parent", ip, identifier: value, details: { reason: "no_account" } });
    if (kind === "email" && identifier) {
      // لا حساب بهذا البريد: رسالة صريحة (قرار المالك) تحوّل لإنشاء حساب،
      // ويُحتسب فاشلاً على الحدّين فلا يصلح مسحاً للبريد
      return Response.json({ error: "ما عندك حساب بهذا البريد", code: "no_account", email: value }, { status: 404 });
    }
    verifyPassword(password, LOGIN_DUMMY_PASSWORD_HASH);
    return Response.json({ error: badCredentials }, { status: 401 });
  }
  if (!verifyPassword(password, parent.passwordHash)) {
    await recordRateLimitHit(limitKey, 900);
    await recordFailedLoginAttempt(ip);
    await logSecurityEvent({ event: "login.failure", actorKind: "parent", actorId: parent.id, ip, details: { reason: "bad_password" } });
    return Response.json({ error: badCredentials }, { status: 401 });
  }

  const blocked = await establishParentSessionAfterLogin({ parentId: parent.id, ip, body });
  if (blocked) return blocked;

  return Response.json({ parent: { id: parent.id, name: parent.name, email: publicParentEmail(parent.email) } });
}
