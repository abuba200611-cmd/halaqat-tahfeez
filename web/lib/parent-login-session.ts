import "server-only";

import { setParentSessionCookie } from "@/lib/parent-auth";
import { recordLogin } from "@/lib/activity";
import { logSecurityEvent } from "@/lib/audit-log";
import { needsConsent } from "@/lib/parent-db";
import { hasPrivacyConsent } from "@/lib/privacy-consent-shared";
import { recordPrivacyConsent } from "@/lib/privacy-consent";

const CONSENT_REQUIRED_MESSAGE = "للمتابعة وافق على سياسة الخصوصية";

/** بعد التحقق من كلمة مرور ولي الأمر: إقرار الخصوصية (إن لزم) ثم الجلسة والتدقيق. null ⇒ نجاح */
export async function establishParentSessionAfterLogin(opts: {
  parentId: number;
  ip: string;
  body: Record<string, unknown>;
  via?: string;
}): Promise<Response | null> {
  if (await needsConsent(opts.parentId)) {
    if (!hasPrivacyConsent(opts.body)) {
      return Response.json({ error: CONSENT_REQUIRED_MESSAGE, code: "consent_required" }, { status: 409 });
    }
    await recordPrivacyConsent("parent", opts.parentId, opts.ip);
  }

  await setParentSessionCookie(opts.parentId);
  await recordLogin({ role: "parent", parentId: opts.parentId });
  const details = opts.via ? { via: opts.via } : undefined;
  await logSecurityEvent({
    event: "login.success",
    actorKind: "parent",
    actorId: opts.parentId,
    ip: opts.ip,
    ...(details ? { details } : {}),
  });
  return null;
}