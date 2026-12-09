/** أدوات إدخال لاتيني: تحويل الأرقام العربية/الفارسية وكشف الحروف العربية. */

const ARABIC_LETTERS = /[؀-ۿݐ-ݿﭐ-﷿ﹰ-﻿]/;
const ARABIC_LETTERS_G = /[؀-ۿݐ-ݿﭐ-﷿ﹰ-﻿]/g;

/** يحوّل ٠-٩ و۰-۹ إلى 0-9. */
export function toLatinDigits(value: string): string {
  return value.replace(/[٠-٩۰-۹]/g, (ch) => {
    const code = ch.charCodeAt(0);
    return String(code >= 0x06f0 ? code - 0x06f0 : code - 0x0660);
  });
}

export function hasArabicLetters(value: string): boolean {
  return ARABIC_LETTERS.test(value);
}

/** اسم مستخدم: تحويل الأرقام ثم إزالة الحروف العربية والمسافات. */
export function sanitizeUsername(value: string): string {
  return toLatinDigits(value).replace(ARABIC_LETTERS_G, "").replace(/\s+/g, "");
}

/** معرّف دخول (اسم مستخدم أو بريد): نفس التنظيف. */
export const sanitizeIdentifier = sanitizeUsername;

export const USERNAME_ARABIC_HINT =
  "اسم المستخدم بالأحرف الإنجليزية فقط — غيّر لوحة المفاتيح إلى الإنجليزية";
export const PASSWORD_ARABIC_HINT =
  "تنبيه: لوحة المفاتيح عربية — تأكد أن كلمة المرور مكتوبة كما سجّلتها";
