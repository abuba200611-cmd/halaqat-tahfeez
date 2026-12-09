import { clientIp } from "@/lib/client-ip";
import { peekRateLimit, rateLimited, recordRateLimitHit } from "@/lib/rate-limit";
import { loginFailureKey } from "@/lib/login-key";
import { findMosqueAdminByUsername } from "@/lib/mosque/db";
import { verifyPassword } from "@/lib/mosque/password";
import { setMosqueAdminSessionCookie } from "@/lib/mosque-auth";
import { recordLogin } from "@/lib/activity";
import { logSecurityEvent } from "@/lib/audit-log";
import { loginRequestStatus } from "@/lib/mosque-registration-db";
import { loginStatusMessage } from "@/lib/mosque-registration";
import { toLatinDigits } from "@/lib/latin-input";

const MAX_FAILURES = 8;
const WINDOW_SECONDS = 60 * 60;

/**
 * دخول مدير الجامع. حدّ للمحاولات الفاشلة فقط (لكل IP ولكل اسم مستخدم) على
 * عدّاد rate_limits بمفاتيح خاصة به — لا يشارك جدول login_attempts مع دخول
 * المعلّمين حتى لا يحجب فشلُ مدير جامع معلّمين على الشبكة نفسها.
 */
export async function POST(request: Request) {
  const body = (await request.json().catch(() => ({}))) as { username?: unknown; password?: unknown };
  const username = toLatinDigits(String(body.username ?? "")).trim().toLowerCase();
  const password = String(body.password ?? "");

  const ip = clientIp(request);
  const ipKey = `mosque-admin-login:ip:${ip}`;
  const userKey = loginFailureKey("mosque-admin-login:user", ip, username);
  if (!(await peekRateLimit(ipKey, MAX_FAILURES, WINDOW_SECONDS)) || !(await peekRateLimit(userKey, MAX_FAILURES, WINDOW_SECONDS))) {
    return rateLimited();
  }

  const admin = await findMosqueAdminByUsername(username);
  if (!admin || !verifyPassword(password, admin.passwordHash)) {
    // بيانات طلب تسجيل معلّق/مرفوض صحيحة؟ رسالة حالته بدل الخطأ العام (لا تُحتسب فشلاً)
    if (!admin) {
      const request = await loginRequestStatus(username, password);
      if (request) {
        return Response.json(
          { error: loginStatusMessage(request.status, request.reason), code: `registration_${request.status}` },
          { status: 403 },
        );
      }
    }
    await recordRateLimitHit(ipKey, WINDOW_SECONDS);
    await recordRateLimitHit(userKey, WINDOW_SECONDS);
    await logSecurityEvent({ event: "login.failure", actorKind: "mosque_admin", actorId: admin?.id, ip, identifier: username });
    return Response.json({ error: "بيانات الدخول غير صحيحة" }, { status: 401 });
  }

  await setMosqueAdminSessionCookie(admin.id);
  await recordLogin({ role: "mosque_admin", adminId: admin.id });
  await logSecurityEvent({ event: "login.success", actorKind: "mosque_admin", actorId: admin.id, ip });
  return Response.json({ ok: true });
}
