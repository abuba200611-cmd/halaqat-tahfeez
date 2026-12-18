import { toLatinDigits } from "./latin-input";

/*
  009 (US9) — قواعد نقية لحسابات أولياء الأمور التي ينشئها المشرف: اسم الدخول،
  البريد الوهمي لمن لا بريد له، قواعد كلمة المرور، وتمييز معرّف الدخول. بلا قاعدة بيانات.
  اسم الدخول لاتيني فريد لا يحوي «@» فلا يلتبس بالبريد.
*/

export const PARENT_PASSWORD_MIN = 8;
export const PARENT_PASSWORD_MAX = 200;
export const PARENT_PLACEHOLDER_DOMAIN = "parent.invalid";

const USERNAME_RE = /^[a-z0-9._-]{3,40}$/;

/** أرقام لاتينية + حروف صغيرة + بلا مسافات طرفية */
export function normalizeParentUsername(raw: string): string {
  return toLatinDigits(raw).trim().toLowerCase();
}

/** رسالة عربية إن كان الاسم (الموحَّد) غير صالح، وإلا null */
export function validateParentUsername(username: string): string | null {
  if (USERNAME_RE.test(username)) return null;
  return "اسم الدخول بالأحرف الإنجليزية والأرقام و . _ - فقط، من ٣ إلى ٤٠ حرفاً";
}

export function validateParentPassword(password: string): string | null {
  if (password.length < PARENT_PASSWORD_MIN) return "كلمة المرور ٨ أحرف على الأقل";
  if (password.length > PARENT_PASSWORD_MAX) return "كلمة المرور طويلة جداً";
  return null;
}

/** بريد داخلي للحساب بلا بريد (يحفظ قيد NOT NULL/UNIQUE) — لا يُرسَل إليه شيء ولا يُعرَض */
export function placeholderParentEmail(username: string): string {
  return `${username}@${PARENT_PLACEHOLDER_DOMAIN}`;
}

export function isPlaceholderParentEmail(email: string): boolean {
  return email.trim().toLowerCase().endsWith(`@${PARENT_PLACEHOLDER_DOMAIN}`);
}

/** البريد المسموح عرضه للعميل: الوهمي يُخفى */
export function publicParentEmail(email: string): string {
  return isPlaceholderParentEmail(email) ? "" : email;
}

/** ما يُعرض كاسم دخول للولي: الوهمي ⇒ اسم الدخول، وإلا البريد */
export function displayParentLogin(parent: { username: string | null; email: string }): string {
  if (isPlaceholderParentEmail(parent.email) && parent.username) return parent.username;
  return parent.email;
}

export type LoginIdentifier = { kind: "email" | "username"; value: string };

/** معرّف الدخول: فيه «@» = بريد (قاعدة D11)، وإلا اسم دخول. فارغ ⇒ null */
export function parseLoginIdentifier(raw: string): LoginIdentifier | null {
  const value = toLatinDigits(raw).trim().toLowerCase();
  if (value === "") return null;
  if (value.includes("@")) {
    if (isPlaceholderParentEmail(value)) return null;
    return { kind: "email", value };
  }
  return { kind: "username", value };
}
