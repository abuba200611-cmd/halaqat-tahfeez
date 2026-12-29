import * as Sentry from "@sentry/nextjs";
import { emitHalaqahEvent } from "@/lib/webhooks-db";
import { studentCreatedPayload } from "@/lib/webhooks";
import { checkInviteRateLimit, recordFailedInviteAttempt } from "@/lib/db";
import { isInviteMatchEnabled } from "@/lib/invite-match";
import { parseMatchInput, parseUsername, type MatchInput } from "@/lib/invite-match-input";
import { registerWithInviteMatch } from "@/lib/invite-match-register";
import { notifyInviteAmbiguous, notifyInviteLinked } from "@/lib/invite-match-notify";
import { setStudentSessionCookie } from "@/lib/auth";
import { recordLogin } from "@/lib/activity";
import { clientIp } from "@/lib/client-ip";
import { errorResponse } from "@/lib/error-response";
import { halaqahFullResponse } from "@/lib/halaqah-capacity";
import { hasPrivacyConsent, privacyConsentRequired } from "@/lib/privacy-consent-shared";
import { recordPrivacyConsent } from "@/lib/privacy-consent";
import {
  clearStudentGooglePendingCookie,
  readStudentGooglePendingCookie,
} from "@/lib/student-google-auth";

const ENDPOINT = "student-auth/google/complete-invite";
const RETRY_AFTER_SECONDS = 60 * 60;
const USERNAME_ERROR = "اسم المستخدم بالأحرف الإنجليزية الصغيرة والأرقام و . _ - فقط (3–40)";

/**
 * فحص حدّ تخمين رمز الدعوة (STEP 33 — F-05) + تسجيل هذي المحاولة
 * الفاشلة إن لم يتجاوز — يُستدعى من فرعي الفشل فقط (٤٠٤ وcatch/٥٠٠)،
 * أبداً من مسار النجاح. يرجع Response جاهزاً (٤٢٩) لو تجاوز الحدّ، أو
 * null ليكمل الفرع المستدعي رده الأصلي بعد تسجيل المحاولة.
 */
async function checkInviteAttempt(ip: string): Promise<Response | null> {
  try {
    if (!(await checkInviteRateLimit(ip))) {
      return Response.json(
        { error: "محاولات كثيرة، حاول لاحقاً" },
        { status: 429, headers: { "Retry-After": String(RETRY_AFTER_SECONDS) } },
      );
    }
    await recordFailedInviteAttempt(ip, ENDPOINT);
  } catch (error) {
    Sentry.captureException(error);
  }
  return null;
}

/**
 * يكمل إنشاء "طالب جديد" بعد نجاح Google: يتحقق من رمز الدعوة، ينشئ
 * السجل الأكاديمي وحساب جوجل معاً بعملية واحدة، ثم يفتح جلسة الطالب
 * العادية (halaqa_student) — بلا أي كوكي جديد يتعارض معها.
 */
export async function POST(request: Request) {
  const pending = await readStudentGooglePendingCookie();

  // الكوكي المعلَّقة أحادية الاستخدام بنيوياً: تُمسَح فور قراءتها هنا،
  // قبل أي تفرّع لاحق — لا بإضافتها يدوياً بكل فرع خروج على حدة. sub
  // وemail محفوظان بالمتغيّر بالذاكرة أعلاه، فلا شيء لاحقاً يحتاج الكوكي
  // نفسها. بدون هذا، تبقى الكوكي (صالحة ١٠ دقائق) قابلة لإعادة الاستخدام
  // بعد أي فشل — رمز دعوة خاطئ (٤٠٤) أو حتى استثناء بعد نجاح الرمز
  // (٥٠٠، وهو أخطر لأنه oracle على رمز صحيح فعلاً) — فيتحوّل دخول Google
  // واحد لعدد محاولات غير محدود على مساحة الرمز.
  try {
    await clearStudentGooglePendingCookie();
  } catch {
    // فشل المسح لا يجوز أن يُسقط الطلب — يكمل بنفس السلوك المقصود أدناه
  }

  if (!pending) {
    // هذا الفرع لا يعني بالضرورة أن ١٠ دقائق مرّت فعلاً: الكوكي أحادية
    // الاستخدام (انظر التعليق أعلاه) فتُمسَح أيضاً بعد أي محاولة سابقة
    // فاشلة (رمز دعوة غلط) بنفس التحقق — حتى لو بعدها بثوانٍ. لا نملك
    // إشارة تميّز "انتهت فعلاً" عن "استُهلكت بمحاولة سابقة"، فالرسالة
    // تذكر الاحتمالين بدل الجزم بأحدهما (كان يُجزم بـ"انتهت" فقط، وهو
    // تصنيف غير دقيق في حالة الاستهلاك بمحاولة سابقة).
    return Response.json(
      {
        error:
          "لم يعد تحقق جوجل صالحاً (إمّا انتهت مهلته أو استُهلك بمحاولة سابقة برمز غير صحيح) — سجّل الدخول بحساب جوجل من جديد",
      },
      { status: 401 },
    );
  }

  const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
  if (!hasPrivacyConsent(body)) return privacyConsentRequired();
  const inviteCode = String(body.inviteCode ?? "").trim();
  const studentName = String(body.studentName ?? "").trim();
  if (!inviteCode || !studentName) {
    return Response.json({ error: "أدخل الاسم ورمز الدعوة" }, { status: 400 });
  }

  // 007: بيانات المطابقة (اسم المستخدم والجوال وصاحبه إلزامية؛ الثاني والسنة اختياريان)
  const ip = clientIp(request);
  let match: MatchInput | null = null;
  if (isInviteMatchEnabled({ INVITE_MATCH_DISABLED: process.env.INVITE_MATCH_DISABLED })) {
    const username = parseUsername(body.username);
    if (!username.ok) return Response.json({ error: USERNAME_ERROR }, { status: 400 });
    const parsed = parseMatchInput(
      {
        studentName,
        phone: body.phone,
        phoneOwner: body.phoneOwner,
        secondPhone: body.secondPhone,
        birthYear: body.birthYear,
        username: username.username,
      },
      new Date().getFullYear(),
    );
    if (!parsed.ok) return Response.json({ error: parsed.error }, { status: 400 });
    match = parsed.input;
  }

  try {
    const result = await registerWithInviteMatch({
      inviteCode,
      studentName,
      match,
      path: "google",
      ip: ip === "unknown" ? null : ip,
      attach: { kind: "google", providerSubject: pending.sub, providerEmail: pending.email },
    });
    if (result.status === "rate_limited") {
      return Response.json(
        { error: "محاولات كثيرة، حاول لاحقاً" },
        { status: 429, headers: { "Retry-After": String(RETRY_AFTER_SECONDS) } },
      );
    }
    if (result.status === "halaqah_full") return halaqahFullResponse();
    if (result.status === "username_taken") {
      return Response.json({ error: "اسم المستخدم مستخدم من قبل" }, { status: 409 });
    }
    if (result.status === "invalid_username") {
      return Response.json({ error: USERNAME_ERROR }, { status: 400 });
    }
    if (result.status === "bad_code") {
      const limited = await checkInviteAttempt(ip);
      if (limited) return limited;
      return Response.json(
        { error: "رمز الدعوة غير صحيح — سجّل الدخول بحساب جوجل مرة أخرى ثم أعد المحاولة بالرمز الصحيح" },
        { status: 404 },
      );
    }

    // student.created للإنشاء فقط؛ عند الربط لا طالب جديد (FR-022)
    if (result.outcome === "created") {
      await emitHalaqahEvent(
        result.halaqahId,
        "student.created",
        studentCreatedPayload(result.halaqahId, result.studentId, studentName),
      );
    }
    // إشعار المعلّم (after() — لا يؤخّر الرد ولا يُفشله): ربط باسم السجل، أو التباس بلا أسماء
    if (result.outcome === "linked") notifyInviteLinked(result.halaqahId, result.recordName ?? "");
    else if (result.ambiguous) notifyInviteAmbiguous(result.halaqahId);
    await recordPrivacyConsent("student", `${result.halaqahId}:${result.studentId}`, ip);
    await setStudentSessionCookie(result.halaqahId, result.studentId);
    await recordLogin({ role: "student", halaqahId: result.halaqahId, studentId: result.studentId });
    return Response.json({ ok: true });
  } catch (error) {
    // بلوغ هذا الفرع يعني أن رمز الدعوة كان صحيحاً فعلاً (تجاوز فرع
    // !result أعلاه) وأن الفشل جاء بعده — أخطر من ٤٠٤ لا أقل، فيُحسب
    // على نفس حدّ التخمين (STEP 33)، وإلا كان الفرع الأكثر كشفاً هو
    // الوحيد بلا سقف. تبسيط مقصود: لو كان الرمي تحديداً من
    // setStudentSessionCookie بعد أن نجح إنشاء الحساب فعلاً، فهذا انضمام
    // ناجح لا محاولة تخمين، ونحسبه هنا خطأً — حالة نادرة (خانة واحدة من
    // الحدّ)، أثرها ضئيل (الطالب يتعافى بمحاولة دخول عادية لاحقاً)،
    // تُركت بلا تمييز عمداً تفادياً لتعقيد لا يستحقه احتمال هامشي.
    const limited = await checkInviteAttempt(ip);
    if (limited) return limited;
    return errorResponse("student-auth:google-complete-invite", error);
  }
}
