/*
  قواعد شعار الجامع على العميل — منطق نقي مشترك بين بطاقة الإعدادات ومعالج التسجيل.
  مرآة لتحقق الخادم (lib/image-processing.ts) لرسالة فورية فقط؛ الخادم هو الحَكَم دائماً.
*/

export const LOGO_ACCEPT = "image/png,image/jpeg,image/webp";
export const LOGO_MAX_BYTES = 5 * 1024 * 1024;
/** أقصى ضلع بعد التصغير بالمتصفح (يطابق LOGO_MAX_DIMENSION بالخادم) */
export const LOGO_CLIENT_DIMENSION = 512;
export const LOGO_HELPER_TEXT = "PNG أو JPG أو WebP، حتى ٥ ميغابايت.";

const ALLOWED_TYPES = ["image/png", "image/jpeg", "image/webp"];

/** رسالة خطأ عربية، أو null إن كان الملف مقبولاً */
export function checkLogoFile(file: { type: string; size: number }): string | null {
  if (!ALLOWED_TYPES.includes(file.type)) return "صيغة الصورة غير مدعومة — PNG أو JPG أو WebP فقط";
  if (file.size > LOGO_MAX_BYTES) return "حجم الصورة أكبر من ٥ ميغابايت";
  return null;
}
