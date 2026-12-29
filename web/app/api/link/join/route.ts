import { joinHalaqahByInviteCode } from "@/lib/db";
import { emitHalaqahEvent } from "@/lib/webhooks-db";
import { studentCreatedPayload } from "@/lib/webhooks";
import { HalaqahFullError, halaqahFullResponse } from "@/lib/halaqah-capacity";
import { requireLinkSecret } from "@/lib/link-auth";
import { isInviteMatchEnabled } from "@/lib/invite-match";
import { parseMatchInput, parseUsername, type MatchInput } from "@/lib/invite-match-input";
import { registerWithInviteMatch } from "@/lib/invite-match-register";
import { notifyInviteAmbiguous, notifyInviteLinked } from "@/lib/invite-match-notify";
import { recordLoginSource } from "@/lib/login-source-db";

const RETRY_AFTER_SECONDS = 60 * 60;
const MAX_CLIENT_IP = 64;
const USERNAME_ERROR = "اسم المستخدم بالأحرف الإنجليزية الصغيرة والأرقام و . _ - فقط (3–40)";

/**
 * نداء خادم لخادم من tasjeel-tullab بعد أن يسجّل طالب حسابه عبر رابط
 * دعوة حلقة: ينشئ سجل الطالب بحلقة المعلّم فوراً ويربطه، بلا أي إدخال
 * يدوي من المعلّم. محمي بنفس السرّ المشترك (x-link-secret).
 *
 * 007: عند وجود `match` يُبحث أولاً عن سجل مستورد يطابق الطالب (انظر
 * lib/invite-match-register.ts) فيُربط به بدل إنشاء مكرر؛ وبلا `match`
 * يبقى السلوك القديم حرفياً (لا ينكسر tasjeel القديم). الرد `{ok:true}`
 * متطابق في كل الحالات فلا يكشف ربطاً من إنشاء.
 */
export async function POST(request: Request) {
  const denied = await requireLinkSecret(request, "link/join");
  if (denied) return denied;

  const body = (await request.json().catch(() => ({}))) as {
    inviteCode?: unknown;
    studentName?: unknown;
    linkUsername?: unknown;
    match?: unknown;
    clientIp?: unknown;
  };
  const inviteCode = String(body.inviteCode ?? "").trim();
  const studentName = String(body.studentName ?? "").trim();
  const linkUsername = String(body.linkUsername ?? "").trim();
  if (!inviteCode || !studentName || !linkUsername) {
    return Response.json({ error: "بيانات ناقصة" }, { status: 400 });
  }

  const hasMatch = body.match !== undefined && body.match !== null && isInviteMatchEnabled({ INVITE_MATCH_DISABLED: process.env.INVITE_MATCH_DISABLED });

  if (!hasMatch) {
    let result: Awaited<ReturnType<typeof joinHalaqahByInviteCode>>;
    try {
      result = await joinHalaqahByInviteCode(inviteCode, studentName, linkUsername);
    } catch (error) {
      if (error instanceof HalaqahFullError) return halaqahFullResponse();
      throw error;
    }
    if (!result) return Response.json({ error: "رمز الدعوة غير صحيح" }, { status: 404 });
    try {
      await recordLoginSource(result.teacherId, result.studentId, "self");
    } catch {
      // مصدر الدخول متسامح: لا أثر على الرد
    }
    await emitHalaqahEvent(
      result.teacherId,
      "student.created",
      studentCreatedPayload(result.teacherId, result.studentId, studentName),
    );
    return Response.json({ ok: true });
  }

  // اسم المستخدم بلا أي تحويل (مفتاح مطابقة ملخّصات tasjeel): حرف كبير/عربي/مسافة ⇒ 400
  const rawUsername = typeof body.linkUsername === "string" ? body.linkUsername : "";
  if (!parseUsername(rawUsername, { strictCase: true }).ok) {
    return Response.json({ error: USERNAME_ERROR }, { status: 400 });
  }

  const raw = body.match;
  let match: MatchInput | null = null;
  if (typeof raw === "object" && !Array.isArray(raw)) {
    const m = raw as Record<string, unknown>;
    const parsed = parseMatchInput(
      { studentName, phone: m.phone, phoneOwner: m.phoneOwner, secondPhone: m.secondPhone, birthYear: m.birthYear },
      new Date().getFullYear(),
    );
    if (parsed.ok) match = parsed.input;
  }
  if (!match) return Response.json({ error: "بيانات المطابقة غير صحيحة" }, { status: 400 });

  const ipText = typeof body.clientIp === "string" ? body.clientIp.trim().slice(0, MAX_CLIENT_IP) : "";

  const result = await registerWithInviteMatch({
    inviteCode,
    studentName,
    match,
    path: "link",
    ip: ipText === "" ? null : ipText,
    attach: { kind: "link", linkUsername: rawUsername },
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
  if (result.status === "invalid_username") return Response.json({ error: USERNAME_ERROR }, { status: 400 });
  if (result.status === "bad_code") return Response.json({ error: "رمز الدعوة غير صحيح" }, { status: 404 });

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
  return Response.json({ ok: true });
}
