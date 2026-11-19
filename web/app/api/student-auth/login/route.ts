import { checkLoginRateLimit, findStudentByUsername, recordFailedLoginAttempt } from "@/lib/db";
import { setStudentSessionCookie, verifyPassword } from "@/lib/auth";
import { recordLogin } from "@/lib/activity";
import { peekRateLimit, rateLimited, recordRateLimitHit } from "@/lib/rate-limit";
import { loginFailureKey } from "@/lib/login-key";
import { logSecurityEvent } from "@/lib/audit-log";
import { toLatinDigits } from "@/lib/latin-input";

/** أول عنوان بترويسة x-forwarded-for، أو "unknown" محلياً بلا بروكسي — نفس نمط /api/auth/register */
function clientIp(request: Request): string {
  return request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
}

export async function POST(request: Request) {
  const ip = clientIp(request);
  if (!(await checkLoginRateLimit(ip))) {
    return Response.json({ error: "محاولات كثيرة، حاول بعد شوي" }, { status: 429 });
  }

  const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
  const username = toLatinDigits(String(body.username ?? "")).trim().toLowerCase();
  const password = String(body.password ?? "");

  const student = await findStudentByUsername(username);
  // سقف إضافي لكل (اسم مستخدم + حلقة) على المحاولات الفاشلة فقط —
  // نفس نمط حدّ البريد بدخول المعلّم: فحص قبل التحقّق واحتساب عند فشله
  // حصراً، حتى لا يُقفل حساب الطالب برشّ محاولات من أحد
  const usernameLimitKey = student ? loginFailureKey(`student-login:${student.teacherId}`, ip, username) : null;
  if (usernameLimitKey && !(await peekRateLimit(usernameLimitKey, 10, 900))) {
    return rateLimited();
  }
  // رسالة واحدة للحالتين حتى لا تكشف أي أسماء المستخدمين موجودة
  if (!student || !verifyPassword(password, student.passwordHash)) {
    if (usernameLimitKey) await recordRateLimitHit(usernameLimitKey, 900);
    await recordFailedLoginAttempt(ip);
    await logSecurityEvent({ event: "login.failure", actorKind: "student", actorId: student ? `${student.teacherId}:${student.id}` : null, ip, identifier: username });
    return Response.json({ error: "اسم المستخدم أو كلمة المرور غير صحيحة" }, { status: 401 });
  }

  await setStudentSessionCookie(student.teacherId, student.id);
  await recordLogin({ role: "student", halaqahId: student.teacherId, studentId: student.id });
  await logSecurityEvent({ event: "login.success", actorKind: "student", actorId: `${student.teacherId}:${student.id}`, ip });
  return Response.json({ student: { id: student.id, name: student.name } });
}
