import type { Metadata } from "next";
import { HowToSteps } from "@/components/how-to-steps";
import { ReopenOnboardingButton } from "@/components/teacher-onboarding";

export const metadata: Metadata = { title: "كيف أستخدم المنصة؟ — المعلم" };

/** دليل المعلّم — المهام الرئيسية بالترتيب الطبيعي لأسبوع حلقة ناجح */
export default function TeacherHelpPage() {
  return (
    <div className="space-y-4">
      <HowToSteps
        intro="مهامك الرئيسية كمعلّم، بالترتيب الذي تسير به عادةً."
        steps={[
          {
            title: "أضف طلابك",
            hint: "يدوياً من صفحة الطلاب، أو استورد قائمتك كاملة من ملف Excel.",
            cta: { label: "الطلاب", href: "/students" },
          },
          {
            title: "سجّل الحضور يومياً",
            hint: "علامة سريعة لكل طالب في جلسة اليوم — تُحتسب في متابعة الانضباط والتقارير.",
            cta: { label: "الحضور", href: "/attendance" },
          },
          {
            title: "استقبل أوراد الطلاب",
            hint: "كل ورد يرسله طالبك يصلك في «الأوراد» (أوراد الطلاب) للاطلاع أو الاعتماد.",
            cta: { label: "أوراد الطلاب", href: "/inbox" },
          },
          {
            title: "اعتمد الخطة الشهرية وجدول التسميع",
            hint: "مستهدف الحفظ والمراجعة لكل طالب، وثنائيات التسميع للشهر كاملاً — تجدهما في «المزيد».",
            cta: { label: "الخطة الشهرية", href: "/plans" },
          },
          {
            title: "ادعُ أولياء الأمور",
            hint: "من صفحة كل طالب: زر «دعوة ولي الأمر» يفتح رابطاً جاهزاً للمشاركة عبر واتساب.",
            cta: { label: "الطلاب", href: "/students" },
          },
          {
            title: "انضم لجامعك",
            hint: "تظهر حلقتك في إدارة الجامع (الحضور والمتابعة والتقاريم) عند انضمامك برابط من مدير الجامع.",
            cta: { label: "الإعدادات", href: "/settings" },
          },
        ]}
      />
      <div>
        <ReopenOnboardingButton />
      </div>
    </div>
  );
}
