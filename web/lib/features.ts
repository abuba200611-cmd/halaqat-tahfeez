/*
  مفاتيح تشغيل المزايا — مكان واحد يقرّر ما يظهر في المنصة.

  الجمعيات: موقوفة مؤقتاً (2026-11-16) لأن هدف المنصة الحالي المعلّم.
  الإيقاف إخفاء فقط: الجداول والبيانات والكود باقية كما هي. لإعادة
  التشغيل ضع NEXT_PUBLIC_ASSOCIATIONS_ENABLED=1 في متغيّرات البيئة.
  NEXT_PUBLIC لأن القيمة تُقرأ في الخادم والمتصفح وproxy.ts معاً.
*/
export const ASSOCIATIONS_ENABLED = process.env.NEXT_PUBLIC_ASSOCIATIONS_ENABLED === "1";

/** مسارات صفحات وواجهات الجمعيات — تُحجب كلها حين تكون الميزة موقوفة */
export function isAssociationPath(pathname: string): boolean {
  return (
    pathname === "/association" ||
    pathname.startsWith("/association/") ||
    pathname === "/association-login" ||
    pathname === "/register-association" ||
    pathname.startsWith("/api/association/") ||
    pathname.startsWith("/api/associations/") ||
    pathname === "/api/register-association" ||
    pathname.startsWith("/dev/association") ||
    pathname.startsWith("/api/dev/association")
  );
}
