import "server-only";

import { getRegistrationRequest } from "@/lib/mosque-registration-db";
import { sendMail } from "@/lib/mail";
import { logServerError } from "@/lib/dev-error-log";

/*
  إشعار مقدّم طلب تسجيل الجامع بقرار المطوّر (موافقة/رفض) بالبريد.
  لا يُفشل القرار أبداً: أي فشل (جلب الطلب، البريد) يُسجَّل فقط.
  لا كلمة مرور في أي رسالة، ولا رابط (النطاق العام غير معروف من مستضيف اللوحة).
*/

const SIGNATURE = "فريق منصة السلام";

function esc(value: string): string {
  return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

function shell(body: string): string {
  return `<div dir="rtl" style="background:#f3ede6;padding:24px 12px;font-family:Tahoma,Arial,sans-serif;color:#000">
<div style="max-width:460px;margin:0 auto;background:#fff;border:1px solid #e2d6c3;border-radius:16px;padding:24px">
${body}
<p style="margin:16px 0 0;font-size:14px">مع التحية،<br>${SIGNATURE}</p>
</div></div>`;
}

export const APPROVED_SUBJECT = "تمت الموافقة على طلب تسجيل جامعكم — السلام";
export const REJECTED_SUBJECT = "بخصوص طلب تسجيل جامعكم — السلام";

export function approvedEmailHtml(input: { applicantName: string; mosqueName: string; username: string }): string {
  return shell(`<p style="margin:0 0 12px;font-size:16px;font-weight:bold">السلام عليكم ${esc(input.applicantName)}</p>
<p style="margin:0 0 12px;font-size:14px;line-height:1.8">يسرّنا إبلاغكم بالموافقة على طلب تسجيل جامع «${esc(input.mosqueName)}» في منصة السلام.</p>
<p style="margin:0 0 12px;font-size:14px;line-height:1.8">يمكنكم الآن تسجيل الدخول من صفحة الدخول (/login) باسم المستخدم:</p>
<p dir="ltr" style="margin:0 0 12px;font-size:18px;font-weight:bold;text-align:center;color:#7f5636;background:#f0e4d2;border-radius:12px;padding:10px">${esc(input.username)}</p>
<p style="margin:0;font-size:13px;color:#5f5344">وكلمة المرور هي التي اخترتموها عند التقديم.</p>`);
}

export function rejectedEmailHtml(input: { applicantName: string; mosqueName: string; reason: string }): string {
  return shell(`<p style="margin:0 0 12px;font-size:16px;font-weight:bold">السلام عليكم ${esc(input.applicantName)}</p>
<p style="margin:0 0 12px;font-size:14px;line-height:1.8">نشكركم على اهتمامكم. تعذّرت الموافقة على طلب تسجيل جامع «${esc(input.mosqueName)}» في الوقت الحالي، والسبب:</p>
<p style="margin:0 0 12px;font-size:14px;line-height:1.8;background:#f0e4d2;border-radius:12px;padding:10px">${esc(input.reason)}</p>
<p style="margin:0;font-size:13px;color:#5f5344">يمكنكم تعديل البيانات وتقديم طلب جديد متى شئتم.</p>`);
}

type Decision = { kind: "approved" } | { kind: "rejected"; reason: string };

/** يرسل إشعار القرار لبريد الطلب إن وُجد. لا يرمي أبداً. */
export async function notifyRegistrationDecision(requestId: number, decision: Decision): Promise<void> {
  const scope = `dev:mosque-requests:${decision.kind}:mail`;
  try {
    const req = await getRegistrationRequest(requestId);
    if (!req?.email) return;
    const subject = decision.kind === "approved" ? APPROVED_SUBJECT : REJECTED_SUBJECT;
    const html =
      decision.kind === "approved"
        ? approvedEmailHtml({ applicantName: req.applicantName, mosqueName: req.mosqueName, username: req.username })
        : rejectedEmailHtml({ applicantName: req.applicantName, mosqueName: req.mosqueName, reason: decision.reason });
    const sent = await sendMail(req.email, subject, html);
    if (!sent) await logServerError(scope, new Error(`فشل إرسال إشعار القرار للطلب ${requestId}`));
  } catch (error) {
    await logServerError(scope, error);
  }
}
