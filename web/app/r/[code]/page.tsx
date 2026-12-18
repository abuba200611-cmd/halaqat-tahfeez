import type { Metadata } from "next";
import { PublicRegistrationForm } from "@/components/standalone/public-registration-form";

/* صفحة عامة لا تُفهرس ولا تُسرّب الرابط في المُحيل */
export const metadata: Metadata = {
  title: "تسجيل طالب — أثر",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

/** رابط التسجيل العام لحلقة مستقلة (009 US5): الرمز غير قابل للتخمين ولا يكشف رقم الحلقة */
export default async function PublicRegistrationPage({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  return <PublicRegistrationForm code={code} />;
}
