/*
  009 (US9/US10) — اقتراح بيانات دخول في المتصفح لبطاقة المشرف. نقية ولا تخزّن شيئاً:
  القيمة تعيش في ذاكرة الصفحة فقط ويضعها المشرف أو يعدّلها بنفسه (قرار المالك: المشرف يحدد اسم الدخول والكلمة).
  الأحرف الملتبسة (0 O 1 l I) مستبعدة ليسهل تسليمها شفهياً أو كتابتها من الجوال.
*/

export const SUGGEST_PASSWORD_LENGTH = 10;
const PASSWORD_ALPHABET = "abcdefghijkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789";

export type RandomFill = (buffer: Uint32Array) => Uint32Array;

const browserFill: RandomFill = (buffer) => crypto.getRandomValues(buffer);

/** رقم عشوائي منتظم في [0, max) بلا انحياز (رفض العيّنات الزائدة) */
function randomBelow(max: number, fill: RandomFill): number {
  const limit = Math.floor(0x100000000 / max) * max;
  const buffer = new Uint32Array(1);
  for (;;) {
    fill(buffer);
    if (buffer[0] < limit) return buffer[0] % max;
  }
}

export function suggestPassword(length: number = SUGGEST_PASSWORD_LENGTH, fill: RandomFill = browserFill): string {
  let out = "";
  for (let i = 0; i < length; i++) out += PASSWORD_ALPHABET[randomBelow(PASSWORD_ALPHABET.length, fill)];
  return out;
}

/** اقتراح اسم دخول لاتيني: بادئة + أربعة أرقام (يطابق ^[a-z0-9._-]{3,40}$) */
export function suggestUsername(prefix: "parent" | "student", fill: RandomFill = browserFill): string {
  return `${prefix}${String(randomBelow(10000, fill)).padStart(4, "0")}`;
}
