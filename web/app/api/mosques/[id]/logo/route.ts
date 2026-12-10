import { parsePositiveIntParam, paramNotFound } from "@/lib/mosque/api-gate";
import { unauthorized } from "@/lib/mosque/admin-auth";
import { canAccessMosque } from "@/lib/mosque/access";
import { getMosque } from "@/lib/mosque/db";
import { isRequestTooLarge, readAndProcessLogo } from "@/lib/image-processing";
import { readMosqueLogo, readMosqueLogoVersion, removeMosqueLogo, saveMosqueLogo } from "@/lib/mosque-logo-db";
import { checkRateLimit, rateLimited } from "@/lib/rate-limit";
import { logDevAction } from "@/lib/dev-audit";

/** حقل الملف في طلب الرفع (multipart) */
const LOGO_FIELD = "logo";

/**
 * صورة شعار الجامع — لمدير هذا الجامع أو المشرف العام فقط. الصورة WebP مُعاد
 * ترميزها بالخادم، لذا النوع ثابت. الكاش خاص (بعد المصادقة) ويُبطَل بمعامل ?v=
 * الذي تضعه الواجهة من رقم نسخة الشعار.
 */
export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const mosqueId = parsePositiveIntParam((await params).id);
  if (mosqueId === null) return paramNotFound();
  if (!(await canAccessMosque(mosqueId))) return unauthorized();

  // تحقق شرطي رخيص: إن لم تتغيّر النسخة نردّ 304 بلا قراءة البايتات
  const version = await readMosqueLogoVersion(mosqueId);
  if (version === null) return new Response(null, { status: 404 });
  const etag = `"logo-${version}"`;
  const versioned = new URL(request.url).searchParams.has("v");
  // مع ?v= (نسخة معروفة) كاش طويل؛ بدونه يُعاد التحقق كل مرة كي لا يبقى شعار قديم بعد التغيير
  const cacheControl = versioned ? "private, max-age=31536000, immutable" : "private, no-cache";
  if (request.headers.get("if-none-match") === etag) {
    return new Response(null, { status: 304, headers: { ETag: etag, "Cache-Control": cacheControl } });
  }

  const logo = await readMosqueLogo(mosqueId);
  if (!logo) return new Response(null, { status: 404 });

  return new Response(new Uint8Array(logo.bytes), {
    status: 200,
    headers: {
      "Content-Type": logo.mime,
      "X-Content-Type-Options": "nosniff",
      "Content-Disposition": "inline",
      "Cache-Control": cacheControl,
      ETag: etag,
      "Content-Security-Policy": "default-src 'none'",
    },
  });
}

/** رفع شعار جديد أو استبدال الحالي (multipart، حقل `logo`) */
export async function PUT(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const mosqueId = parsePositiveIntParam((await params).id);
  if (mosqueId === null) return paramNotFound();
  if (!(await canAccessMosque(mosqueId))) return unauthorized();
  if (!(await checkRateLimit(`mosque-logo:${mosqueId}`, 20, 3600))) return rateLimited();
  if (!(await getMosque(mosqueId))) return Response.json({ error: "الجامع غير موجود" }, { status: 404 });

  if (isRequestTooLarge(request)) {
    return Response.json({ error: "حجم الطلب أكبر من 4 ميغابايت" }, { status: 413 });
  }
  const formData = await request.formData().catch(() => null);
  if (!formData) return Response.json({ error: "طلب غير صحيح" }, { status: 400 });

  let image;
  try {
    image = await readAndProcessLogo(formData, LOGO_FIELD);
  } catch (error) {
    return Response.json({ error: error instanceof Error ? error.message : "تعذّرت معالجة الصورة" }, { status: 400 });
  }
  if (!image) return Response.json({ error: "اختر صورة الشعار أولاً" }, { status: 400 });

  if (!(await saveMosqueLogo(mosqueId, image))) {
    return Response.json({ error: "تعذّر حفظ الشعار، حاول لاحقاً" }, { status: 500 });
  }
  await logDevAction("mosque_logo_set", "mosque", mosqueId, { sizeBytes: image.sizeBytes });
  return Response.json({ ok: true, version: Date.now() });
}

/** إزالة الشعار (الرجوع للحرف الأول من الاسم) */
export async function DELETE(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const mosqueId = parsePositiveIntParam((await params).id);
  if (mosqueId === null) return paramNotFound();
  if (!(await canAccessMosque(mosqueId))) return unauthorized();
  if (!(await getMosque(mosqueId))) return Response.json({ error: "الجامع غير موجود" }, { status: 404 });

  if (!(await removeMosqueLogo(mosqueId))) {
    return Response.json({ error: "تعذّرت إزالة الشعار، حاول لاحقاً" }, { status: 500 });
  }
  await logDevAction("mosque_logo_remove", "mosque", mosqueId, {});
  return Response.json({ ok: true });
}
