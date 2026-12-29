import "server-only";

import { logSecurityEvent } from "./audit-log";
import {
  checkInviteRateLimit,
  createGoogleStudentAccount,
  findHalaqahByInviteCode,
  joinHalaqahByInviteCode,
  recordFailedInviteAttempt,
} from "./db";
import { HalaqahFullError } from "./halaqah-capacity";
import { isInviteMatchEnabled, matchImportedStudent, planContactSave, type ContactPlan, type MatchCandidate } from "./invite-match";
import { parseUsername, type MatchInput } from "./invite-match-input";
import {
  claimImportedStudent,
  halaqahMatchAllowed,
  loadMatchCandidates,
  recordHalaqahMatchAttempt,
  saveNewStudentContacts,
  setNewStudentUsername,
  usernameInUse,
  type ClaimAttach,
} from "./invite-match-db";
import { recordLoginSource } from "./login-source-db";

/*
  007 — منسِّق ربط الطالب المسجِّل بسجله المستورد (plan §تدفّق القرار، الخطوات 1–8).
  مسار واحد للطريقين (Google وكلمة المرور): لا يُرجِع أي بيان لطالب آخر، ولا يرمي لـ«لا تطابق»
  ولا لفشل حفظ الجوال أو تسجيل المصدر؛ يرمي فقط للأخطاء غير المتوقعة (يعالجها المسار كما اليوم).
  لا تُمرَّر قيم الجوال/السنة/الاسم إلى سجل الأمان ولا إلى العدّادات (FR-016، FR-018).
*/

/** مفتاح الاستعمال في invite_attempts.endpoint لمحاولات «شبه التطابق» */
const MATCH_ENDPOINT = "invite-match";

export type RegisterParams = {
  inviteCode: string;
  studentName: string;
  match: MatchInput | null;
  path: "google" | "link";
  /** عنوان الطالب الحقيقي (إن عُرف) — مفتاح حدّ المحاولات فقط */
  ip: string | null;
  attach: ClaimAttach;
};

export type RegisterResult =
  | { status: "bad_code" }
  | { status: "invalid_username" }
  | { status: "username_taken" }
  | { status: "rate_limited" }
  | { status: "halaqah_full" }
  | {
      status: "ok";
      halaqahId: number;
      studentId: string;
      outcome: "created" | "linked";
      ambiguous: boolean;
      /** اسم السجل المربوط (للإشعار الداخلي فقط — لا يُرجَع للعميل) */
      recordName?: string;
    };

/** اسم المستخدم المطلوب بحسب المسار: tasjeel يرسله في attach، وGoogle في match.username */
function requestedUsername(params: RegisterParams): string {
  return params.attach.kind === "link" ? params.attach.linkUsername : (params.match?.username ?? "");
}

/** دالة «طالب جديد» القائمة (دون تعديلها) — null إن كان الرمز غير صحيح */
async function createNewStudent(params: RegisterParams): Promise<{ halaqahId: number; studentId: string } | null> {
  if (params.attach.kind === "google") {
    return createGoogleStudentAccount({
      inviteCode: params.inviteCode,
      studentName: params.studentName,
      providerSubject: params.attach.providerSubject,
      providerEmail: params.attach.providerEmail,
    });
  }
  const joined = await joinHalaqahByInviteCode(params.inviteCode, params.studentName, params.attach.linkUsername);
  return joined ? { halaqahId: joined.teacherId, studentId: joined.studentId } : null;
}

/** أثر جانبي متسامح: فشله لا يُفشل التسجيل (الحساب أُنشئ/رُبط فعلاً) */
async function tolerate(action: () => Promise<unknown>): Promise<void> {
  try {
    await action();
  } catch {
    // لا أثر على التسجيل
  }
}

const NO_RECORD: MatchCandidate = { studentId: "", displayName: "", nameTokens: [], phoneKeys: [], birthYear: null };

async function registerNewStudent(params: RegisterParams, ambiguous: boolean): Promise<RegisterResult> {
  let created: Awaited<ReturnType<typeof createNewStudent>>;
  try {
    created = await createNewStudent(params);
  } catch (error) {
    // الحد لطالب جديد فقط؛ من رُبط بسجله المستورد مقعده محسوب أصلاً
    if (error instanceof HalaqahFullError) return { status: "halaqah_full" };
    throw error;
  }
  if (!created) return { status: "bad_code" };

  const { match } = params;
  if (match) {
    // ملف الطالب الجديد بالجوال والسنة (FR-025) ثم اسم مستخدم Google (مقبض هوية بلا كلمة مرور)
    const plan: ContactPlan = planContactSave(match, NO_RECORD);
    await tolerate(() => saveNewStudentContacts(created.halaqahId, created.studentId, plan));
    if (params.attach.kind === "google") {
      await tolerate(() => setNewStudentUsername(created.halaqahId, created.studentId, match.username));
    }
  }
  await tolerate(() => recordLoginSource(created.halaqahId, created.studentId, "self"));
  return { status: "ok", halaqahId: created.halaqahId, studentId: created.studentId, outcome: "created", ambiguous };
}

export async function registerWithInviteMatch(params: RegisterParams): Promise<RegisterResult> {
  const { match } = params;

  // 3) بلا مطابقة أو علم التعطيل: السلوك الحالي حرفياً (بلا جوال ولا اسم مستخدم ولا حدود)
  if (!match || !isInviteMatchEnabled({ INVITE_MATCH_DISABLED: process.env.INVITE_MATCH_DISABLED })) return registerNewStudent({ ...params, match: null }, false);

  // 1) الرمز
  const halaqah = await findHalaqahByInviteCode(params.inviteCode);
  if (!halaqah) return { status: "bad_code" };

  // 2) اسم المستخدم (لاتيني فريد) — قبل أي مطابقة أو عدّ، ولا يُحتسب محاولة تخمين
  const parsedUsername = parseUsername(requestedUsername(params), { strictCase: true });
  if (!parsedUsername.ok) return { status: "invalid_username" };
  if (await usernameInUse(parsedUsername.username)) return { status: "username_taken" };

  // 4) الحدود: IP (إن عُرف) ثم الحلقة — قبل أي ربط أو إنشاء
  if (params.ip !== null && !(await checkInviteRateLimit(params.ip))) return { status: "rate_limited" };
  if (!(await halaqahMatchAllowed(halaqah.id))) return { status: "rate_limited" };

  // 5–6) المرشّحون ثم القرار (نقي)
  const candidates = await loadMatchCandidates(halaqah.id);
  const outcome = matchImportedStudent(match, candidates);

  if (outcome.kind === "linked") {
    const claim = await claimImportedStudent(
      halaqah.id,
      outcome.studentId,
      params.attach,
      outcome.contactPlan,
      params.attach.kind === "google" ? match.username : null,
    );
    if (claim.status === "claimed") {
      await tolerate(() => recordLoginSource(halaqah.id, outcome.studentId, "linked"));
      await logSecurityEvent({
        event: "invite_match.linked",
        actorKind: "student",
        ip: params.ip,
        details: { halaqahId: halaqah.id, path: params.path },
      });
      return {
        status: "ok",
        halaqahId: halaqah.id,
        studentId: outcome.studentId,
        outcome: "linked",
        ambiguous: false,
        recordName: outcome.displayName,
      };
    }
    if (claim.status === "username_taken") return { status: "username_taken" };
    // lost: سبقه طلب آخر على السجل ⇒ طالب جديد (لا يُحتسب فشلاً ولا يُسجَّل ربط)
    return registerNewStudent(params, false);
  }

  if (outcome.kind === "ambiguous") {
    await logSecurityEvent({
      event: "invite_match.ambiguous",
      actorKind: "student",
      ip: params.ip,
      details: { halaqahId: halaqah.id, path: params.path, candidates: outcome.count },
    });
    return registerNewStudent(params, true);
  }

  // none: «شبه التطابق» وحده يُحتسب محاولة (على الـIP والحلقة)؛ «لا سجل له أصلاً» لا يُحتسب
  if (outcome.nearMiss) {
    if (params.ip !== null) await recordFailedInviteAttempt(params.ip, MATCH_ENDPOINT);
    await recordHalaqahMatchAttempt(halaqah.id);
    await logSecurityEvent({
      event: "invite_match.failed",
      actorKind: "student",
      ip: params.ip,
      details: { halaqahId: halaqah.id, path: params.path, reason: "near_miss" },
    });
  }
  return registerNewStudent(params, false);
}
