/** أصل الموقع العام (https://…) من بيئة النشر — لبيانات المشاركة وrobots وsitemap */
export function siteUrl(): string {
  if (process.env.URL) return process.env.URL;
  const vercel = process.env.VERCEL_PROJECT_PRODUCTION_URL;
  return vercel ? `https://${vercel}` : "http://localhost:3000";
}

/** صورة المشاركة الموحّدة (واتساب، X…) */
export const OG_IMAGE = { url: "/brand/athar/og-1200x630.png", width: 1200, height: 630, alt: "أثر — منصة الحلقات" };
