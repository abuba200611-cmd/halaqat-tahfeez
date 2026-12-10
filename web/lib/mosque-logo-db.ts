import "server-only";

import { db } from "./db";
import type { ProcessedImage } from "./image-processing";

/*
  شعار الجامع (logo_bytes/logo_mime/logo_updated_at) بعيد عن استعلامات الجامع الأساسية
  عمداً — على نمط lib/teacher-avatar-db.ts: قد يُنشر الكود قبل تشغيل الترحيل، فكل قراءة/كتابة
  هنا استعلام صغير منفصل بـtry/catch؛ غياب الأعمدة يعني «لا شعار» ولا يعطّل الجامع ولا التسجيل.
  الفرق عن الصورة الشخصية: الشعار ملف مرفوع (بايتات WebP مُعاد ترميزها) لا رابط خارجي.
*/

export type MosqueLogo = { bytes: Buffer; mime: "image/webp"; version: number };

/** شعار الجامع، أو null (لا شعار أو الأعمدة غير موجودة بعد) */
export async function readMosqueLogo(mosqueId: number): Promise<MosqueLogo | null> {
  try {
    const rows = await db().sql`
      SELECT logo_bytes, logo_updated_at FROM mosques WHERE id = ${mosqueId} AND logo_bytes IS NOT NULL
    `;
    const row = rows[0];
    if (!row?.logo_bytes) return null;
    return {
      bytes: Buffer.from(row.logo_bytes as Uint8Array),
      mime: "image/webp",
      version: row.logo_updated_at ? new Date(row.logo_updated_at as string).getTime() : 0,
    };
  } catch {
    return null;
  }
}

/** رقم نسخة الشعار (لإبطال الكاش بالواجهة) أو null عند عدم وجود شعار — بلا قراءة البايتات */
export async function readMosqueLogoVersion(mosqueId: number): Promise<number | null> {
  try {
    const rows = await db().sql`
      SELECT logo_updated_at FROM mosques WHERE id = ${mosqueId} AND logo_bytes IS NOT NULL
    `;
    if (!rows[0]) return null;
    return rows[0].logo_updated_at ? new Date(rows[0].logo_updated_at as string).getTime() : 0;
  } catch {
    return null;
  }
}

/** يحفظ/يستبدل شعار الجامع. يرجع false لو فشل (مثلاً الترحيل لم يُشغَّل) ليُبلَّغ المدير */
export async function saveMosqueLogo(mosqueId: number, image: ProcessedImage): Promise<boolean> {
  try {
    const rows = await db().sql`
      UPDATE mosques SET logo_bytes = ${image.bytes}, logo_mime = ${image.mime}, logo_updated_at = now()
      WHERE id = ${mosqueId} RETURNING id
    `;
    return rows.length > 0;
  } catch {
    return false;
  }
}

/** يزيل شعار الجامع (idempotent). false عند فشل القاعدة */
export async function removeMosqueLogo(mosqueId: number): Promise<boolean> {
  try {
    await db().sql`
      UPDATE mosques SET logo_bytes = NULL, logo_mime = NULL, logo_updated_at = NULL WHERE id = ${mosqueId}
    `;
    return true;
  } catch {
    return false;
  }
}

/** يحفظ شعار طلب التسجيل المعلّق — الفشل صامت (التسجيل نفسه لا يتعطل بسبب الشعار) */
export async function saveRequestLogo(requestId: number, image: ProcessedImage): Promise<boolean> {
  try {
    await db().sql`
      UPDATE mosque_registration_requests SET logo_bytes = ${image.bytes}, logo_mime = ${image.mime}
      WHERE id = ${requestId}
    `;
    return true;
  } catch {
    return false;
  }
}

/** عند الموافقة: ينسخ شعار الطلب إلى الجامع الجديد. الفشل صامت (لا يُلغي الموافقة المُنجَزة) */
export async function copyRequestLogoToMosque(requestId: number, mosqueId: number): Promise<boolean> {
  try {
    const rows = await db().sql`
      UPDATE mosques m
      SET logo_bytes = r.logo_bytes, logo_mime = r.logo_mime, logo_updated_at = now()
      FROM mosque_registration_requests r
      WHERE r.id = ${requestId} AND m.id = ${mosqueId} AND r.logo_bytes IS NOT NULL
      RETURNING m.id
    `;
    return rows.length > 0;
  } catch {
    return false;
  }
}
