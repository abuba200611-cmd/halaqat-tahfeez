import "server-only";

import { db } from "./db";

/*
  صورة المعلّم (avatar_url) بعيدة عن استعلامات الحساب الأساسية عمداً: قد يُنشر
  الكود قبل تشغيل الترحيل، فكل قراءة/كتابة هنا استعلام صغير منفصل بـtry/catch —
  غياب العمود يعني null أو لا شيء، ولا يتعطل الدخول ولا /api/auth/me.
*/

/** رابط صورة المعلّم، أو null (لا صورة أو العمود غير موجود بعد) */
export async function readTeacherAvatar(teacherId: number): Promise<string | null> {
  try {
    const rows = await db().sql`SELECT avatar_url FROM teachers WHERE id = ${teacherId}`;
    const value = rows[0]?.avatar_url;
    return typeof value === "string" && value ? value : null;
  } catch {
    return null;
  }
}

/** يحفظ الصورة (رابط مُتحقَّق منه) — null لا يمسّ الموجود؛ الفشل صامت */
export async function saveTeacherAvatar(teacherId: number, avatarUrl: string | null): Promise<void> {
  if (!avatarUrl) return;
  try {
    await db().sql`UPDATE teachers SET avatar_url = ${avatarUrl} WHERE id = ${teacherId}`;
  } catch {
    // العمود غير موجود بعد (الترحيل لم يُشغَّل) — لا أثر على الدخول
  }
}
