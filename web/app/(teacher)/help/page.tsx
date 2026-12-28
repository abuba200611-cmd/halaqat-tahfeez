import type { Metadata } from "next";
import { HowToSteps, type HowToStep } from "@/components/how-to-steps";
import { ReopenOnboardingButton } from "@/components/teacher-onboarding";
import { currentTeacher } from "@/lib/auth";
import { loadHalaqahScope } from "@/lib/halaqah-access-db";
import { permissionScoped } from "@/lib/halaqah-scope";
import { findHalaqahMosque } from "@/lib/mosque/db";

export const metadata: Metadata = { title: "كيف أستخدم المنصة؟ — المعلم" };

/**
 * دليل المعلّم — المهام الرئيسية بالترتيب الطبيعي لأسبوع حلقة ناجح.
 * خطوة الجامع تظهر فقط إن كانت حلقة المعلّم منضمّة لجامع (003، FR-019).
 * 009 (T181): حلقة بصلاحيات فردية (مستقلة أو بدأت مستقلة) تضيف خطوات الأدوار والحسابات والعريف بحسب دور القارئ؛
 * حلقة الجامع الأصلية تبقى كما هي بالحرف.
 */
export default async function TeacherHelpPage() {
  const teacher = await currentTeacher();
  let hasMosque = false;
  let scoped = false;
  if (teacher) {
    try {
      hasMosque = (await findHalaqahMosque(teacher.halaqahId)) !== null;
      const scope = await loadHalaqahScope(teacher.halaqahId);
      scoped = scope ? permissionScoped(scope) : false;
    } catch {
      // فشل الوصول (مخطط، اتصال، …) — المساعدة الأساسية دون إضافات 009
    }
  }
  const supervisor = scoped && teacher?.role === "supervisor";
  const teamSteps: HowToStep[] = !scoped
    ? []
    : supervisor
      ? [
          {
            title: "وزّع الأدوار على فريقك",
            hint: "في الحلقة ثلاثة أدوار: المشرف يدير الحلقة وفريقها، والمعلّم يعمل بالصلاحيات التي تمنحها له، والعريف طالب تمنحه الحضور أو الأوراد أو كليهما. غيّر أي صلاحية في أي وقت وتسري عند أول طلب.",
            cta: { label: "فريق الحلقة", href: "/team" },
          },
          {
            title: "أنشئ حسابات الطلاب وأولياء الأمور",
            hint: "أنت تضع اسم الدخول وكلمة المرور وتسلّمهما لصاحبهما. كلمة المرور تبقى كما وضعتها ولا يُجبَر صاحبها على تغييرها، وتظهر لك مرة واحدة عند الإنشاء ويمكنك إعادة تعيينها لاحقاً.",
            cta: { label: "الطلاب", href: "/students" },
          },
          {
            title: "اختر العريف: للحضور أو للأوراد",
            hint: "من فريق الحلقة اختر طالباً له حساب وحدّد مهمته: مسؤول الحضور يسجّل حضور زملائه، ومسؤول الأوراد يسجّل ورد من نسي ويُعتمد فوراً، ثم تراجعه من صفحة الأوراد. وتسحبها منه متى شئت.",
            cta: { label: "فريق الحلقة", href: "/team" },
          },
          ...(hasMosque
            ? []
            : [
                {
                  title: "فعّل ما تحتاجه من المميزات",
                  hint: "أطفئ ما لا تحتاجه حلقتك، وتبقى بياناتك كما هي وتعود عند إعادة التفعيل.",
                  cta: { label: "مميزات حلقتي", href: "/features" },
                },
              ]),
        ]
      : [
          {
            title: "اعرف ما تستطيع فعله",
            hint: "مشرف الحلقة هو من يمنحك الصلاحيات، فما لا يظهر لك في القائمة اطلبه منه. ولك ورد شخصي (حفظك ومراجعتك) تراه أنت ومشرف الحلقة فقط.",
            cta: { label: "وردي", href: "/my-ward" },
          },
          {
            title: "سجّل الحضور بالحالات الأربع",
            hint: "حاضر، متأخر، مستأذن، غائب — إن كان ذلك ضمن صلاحياتك. وقد يختار المشرف عريفاً من الطلاب يسجّله أيضاً.",
            cta: { label: "الحضور", href: "/attendance" },
          },
        ];

  return (
    <div className="space-y-5">
      <HowToSteps
        intro={supervisor ? "مهامك الرئيسية كمشرف للحلقة، بالترتيب الذي تسير به عادةً." : "مهامك الرئيسية كمعلّم، بالترتيب الذي تسير به عادةً."}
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
            hint: "مستهدف الحفظ والمراجعة لكل طالب، وأزواج التسميع للشهر كاملاً — تجدهما في «المزيد».",
            cta: { label: "الخطة الشهرية", href: "/plans" },
          },
          {
            title: "ادعُ أولياء الأمور",
            hint: "من صفحة كل طالب: زر «دعوة ولي الأمر» يفتح رابطاً جاهزاً للمشاركة عبر واتساب.",
            cta: { label: "الطلاب", href: "/students" },
          },
          ...teamSteps,
          ...(hasMosque
            ? [
                {
                  title: "حلقتك في جامعك",
                  hint: scoped
                    ? "حلقتك منضمّة لجامعك، فيرى مدير الجامع حضورها ومتابعتها وتقاريرها، ويتولّى الجامع تفعيل المميزات. يبقى فريقك وصلاحياتهم كما هي. تجد بيانات الجامع في الإعدادات."
                    : "حلقتك منضمّة لجامعك، فيرى مدير الجامع حضورها ومتابعتها وتقاريرها. تجد بيانات الجامع في الإعدادات.",
                  cta: { label: "الإعدادات", href: "/settings" },
                },
              ]
            : []),
        ]}
      />
      <div>
        <ReopenOnboardingButton />
      </div>
    </div>
  );
}
