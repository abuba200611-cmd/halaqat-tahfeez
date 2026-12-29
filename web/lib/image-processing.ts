import "server-only";

import sharp from "sharp";
import { UserError } from "./user-error";

/*
  معالجة صور مرفقات البلاغات (STEP 55ب) — يقبل JPEG/PNG/WebP فقط
  (تحقّق بالـmagic bytes الفعلية، لا بامتداد الملف ولا mimetype الذي
  يرسله المتصفّح — كلاهما غير موثوق)، ويعيد ترميزها WebP على الخادم:
  تصغير لأقصى ١٦٠٠ بكسل لأطول ضلع، جودة ٨٠، وبلا أي metadata (sharp لا
  يحتفظ بها إلا عند استدعاء withMetadata() صراحة — لم نستدعها هنا).
*/

const MAX_DIMENSION = 1600;
const WEBP_QUALITY = 80;

export const MAX_ATTACHMENTS_PER_SUGGESTION = 3;
/** حجم الملف الخام قبل المعالجة — حد أولي رخيص لمنع رفع ملفات ضخمة قبل حتى قراءتها. المتصفح يصغّر الصور فعلياً قبل الوصول هنا (lib/client-image-resize.ts)، فهذا حارس دفاعي إضافي لا الحد الفعلي المتوقَّع */
export const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;
/** حجم الناتج بعد إعادة الترميز — يطابق قيد size_bytes بقاعدة البيانات */
export const MAX_PROCESSED_BYTES = 1024 * 1024;
/** حد Vercel لجسم الطلب كاملاً هو 4.5MB — نتحقق منه صراحة قبل حتى قراءة FormData، برسالة عربية واضحة بدل خطأ منصة مبهم */
export const MAX_REQUEST_BYTES = 4 * 1024 * 1024;

/** فحص رخيص عبر ترويسة Content-Length — لا يقرأ الجسم إطلاقاً. يرجع false لو الترويسة غائبة (لا نحجب طلباً بلا دليل على حجمه) */
export function isRequestTooLarge(request: Request): boolean {
  const len = Number(request.headers.get("content-length"));
  return Number.isFinite(len) && len > 0 && len > MAX_REQUEST_BYTES;
}

export type DetectedImageType = "image/jpeg" | "image/png" | "image/webp";

/**
 * يتحقّق من نوع الصورة الفعلي عبر البايتات الأولى (magic bytes) — يرفض
 * أي شيء آخر عمداً حتى لو كان امتداده أو mimetype المُرسَل صورة صحيحة
 * (SVG، GIF، HEIC، أو ملف نصي بامتداد .png). SVG بالذات خطر حقيقي (قد
 * يحمل سكربتاً)، لذا الرفض هنا صريح لا مجرد "لم يُتعرَّف عليه".
 */
export function detectImageType(buffer: Buffer): DetectedImageType | null {
  if (buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return "image/jpeg";
  }
  if (
    buffer.length >= 8 &&
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a
  ) {
    return "image/png";
  }
  if (buffer.length >= 12 && buffer.toString("ascii", 0, 4) === "RIFF" && buffer.toString("ascii", 8, 12) === "WEBP") {
    return "image/webp";
  }
  return null;
}

export type ProcessedImage = {
  bytes: Buffer;
  mime: "image/webp";
  sizeBytes: number;
  width: number;
  height: number;
};

/**
 * يستخرج ملفات صور من FormData (مفتاح fieldName، متكرر) ويعيد ترميزها
 * كلها — يرمي فوراً لو تجاوز عددها MAX_ATTACHMENTS_PER_SUGGESTION، أو
 * لو فشلت أي صورة (لا نُدرج البلاغ بمرفقات جزئية أبداً؛ الترانزاكشن
 * بـlib/db.ts يعتمد على هذا: كل الصور تصل جاهزة قبل أي INSERT).
 */
export async function readAndProcessAttachments(formData: FormData, fieldName: string): Promise<ProcessedImage[]> {
  const files = formData.getAll(fieldName).filter((v): v is File => v instanceof File && v.size > 0);
  if (files.length > MAX_ATTACHMENTS_PER_SUGGESTION) {
    throw new UserError(`أقصى عدد صور هو ${MAX_ATTACHMENTS_PER_SUGGESTION}`);
  }
  const results: ProcessedImage[] = [];
  for (const file of files) {
    const buffer = Buffer.from(await file.arrayBuffer());
    results.push(await processSuggestionImage(buffer));
  }
  return results;
}

/** يرمي برسالة عربية واضحة عند رفض الصيغة أو تجاوز الحجم بعد المعالجة */
export async function processSuggestionImage(buffer: Buffer): Promise<ProcessedImage> {
  return processImage(buffer, MAX_DIMENSION, WEBP_QUALITY);
}

/** أقصى ضلع لشعار الجامع بعد إعادة الترميز — يكفي للعرض الصغير والطباعة الخفيفة */
export const LOGO_MAX_DIMENSION = 512;

/** شعار الجامع: نفس قواعد الصور (بصمة فعلية، ٥ ميغابايت خاماً، WebP بلا metadata) بأبعاد أصغر؛ يحتفظ بالشفافية */
export async function processLogoImage(buffer: Buffer): Promise<ProcessedImage> {
  return processImage(buffer, LOGO_MAX_DIMENSION, 85);
}

/**
 * يستخرج ملف الشعار (حقل واحد) من FormData: null عند الغياب أو الفراغ،
 * ويرمي برسالة عربية عند الرفض. مشترك بين رفع الإعدادات وتسجيل الجامع.
 */
export async function readAndProcessLogo(formData: FormData, fieldName: string): Promise<ProcessedImage | null> {
  const file = formData.get(fieldName);
  if (!(file instanceof File) || file.size === 0) return null;
  return processLogoImage(Buffer.from(await file.arrayBuffer()));
}

async function processImage(buffer: Buffer, maxDimension: number, quality: number): Promise<ProcessedImage> {
  if (buffer.length > MAX_UPLOAD_BYTES) {
    throw new UserError("حجم الصورة أكبر من 5 ميغابايت");
  }
  if (!detectImageType(buffer)) {
    throw new UserError("صيغة الصورة غير مدعومة — JPEG أو PNG أو WebP فقط");
  }

  let data: Buffer;
  let info: { width: number; height: number };
  try {
    const result = await sharp(buffer, { limitInputPixels: 50_000_000 })
      // .rotate() بلا معاملات: يطبّق دوران EXIF Orientation فعلياً على
      // البكسلات نفسها قبل أي تصغير، ثم لا حاجة لحفظ الوسم لاحقاً —
      // حذف الـmetadata بعدها (السلوك الافتراضي، لم نستدعِ withMetadata)
      // يحذف وسم الاتجاه بأمان لأن الصورة صارت بالاتجاه الصحيح فعلياً.
      // بدونها: حذف الـmetadata كان يحذف الوسم بلا تطبيقه أولاً، فتطلع
      // الصورة مقلوبة/مُدارة لأي هاتف يصوّر بغير الوضع الافتراضي.
      .rotate()
      .resize({ width: maxDimension, height: maxDimension, fit: "inside", withoutEnlargement: true })
      .webp({ quality })
      .toBuffer({ resolveWithObject: true });
    data = result.data;
    info = result.info;
  } catch {
    throw new UserError("تعذّرت معالجة الصورة — جرّب ملفاً آخر");
  }

  if (data.length > MAX_PROCESSED_BYTES) {
    throw new UserError("الصورة كبيرة حتى بعد الضغط — جرّب صورة أخرى");
  }

  return { bytes: data, mime: "image/webp", sizeBytes: data.length, width: info.width, height: info.height };
}
