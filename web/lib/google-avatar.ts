/*
  صورة حساب جوجل: نقبل فقط رابط https لاسمه ينتهي بـ .googleusercontent.com
  (سياسة CSP تسمح بهذا النطاق وحده). غير ذلك → null. دالة نقية بلا اعتماديات.
*/

const MAX_LENGTH = 1000;

export function safeGoogleAvatar(url: unknown): string | null {
  if (typeof url !== "string" || url.length === 0 || url.length > MAX_LENGTH) return null;
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return null;
  }
  if (parsed.protocol !== "https:") return null;
  if (parsed.username || parsed.password) return null;
  const host = parsed.hostname.toLowerCase();
  if (!host.endsWith(".googleusercontent.com")) return null;
  return parsed.toString();
}
