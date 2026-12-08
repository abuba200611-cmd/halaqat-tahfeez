/**
 * صفحات الجامع تبني غلافها بنفسها (DashboardShell)، فالقالب هنا بلا غلاف div كي لا تتحرّك القائمة الجانبية؛
 * وجوده يعيد تركيب الصفحة عند كل تنقّل فيعيد صنف page-enter على <main> داخل الغلاف تشغيل الحركة.
 */
export default function Template({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
