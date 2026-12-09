import { BackButton } from "./back-button";

/*
  زر «الرجوع للواجهة» الموحّد لكل صفحات الدخول/التسجيل — يعود دائماً إلى
  /welcome (لا إلى "/" الذي قد يعرض شاشة دخول المعلّم). نفس مكوّن BackButton
  (نفس الشكل والحجم)، بوضع المسار الاحتياطي الثابت. الغلاف فاتح الآن فالنغمتان
  تعرضان الشكل الافتراضي بالـtokens؛ يبقى الخيار tone لتوافق الاستدعاءات القائمة.
*/
export function AuthBackLink({ className = "" }: { tone?: "onDark" | "onLight"; className?: string }) {
  return <BackButton href="/welcome" mode="fallback" force label="الرجوع للواجهة" tone="default" className={className} />;
}
