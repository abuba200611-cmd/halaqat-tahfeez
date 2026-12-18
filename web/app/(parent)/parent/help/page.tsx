"use client";

import Link from "next/link";
import { Skeleton } from "@/components/ds";
import { HowToSteps } from "@/components/how-to-steps";
import { ParentHowToCard } from "@/components/parent-how-to";
import { useParentSession } from "@/components/parent-shell";

/** دليل ولي الأمر — الدخول أول مرة ثم المتابعة اليومية */
export default function ParentHelpPage() {
  const { parent, checking } = useParentSession();

  if (checking) return <Skeleton className="h-40" />;

  if (!parent) {
    return (
      <div className="space-y-4">
        <h1 className="font-display text-[34px] font-bold leading-[1.4] pb-[0.3em] text-foreground">كيف أستخدم المنصة؟</h1>
        <ParentHowToCard id="how-to" />
        <p className="text-sm text-muted-foreground">
          جاهز؟{" "}
          <Link
            href="/parent/login"
            className="font-semibold text-accent-ink underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
          >
            سجّل دخولك من هنا
          </Link>
          .
        </p>
      </div>
    );
  }

  return (
    <HowToSteps
      title="كيف أستخدم المنصة؟"
      intro="متابعة ابنك لا تحتاج أكثر من دقيقة يومياً."
      steps={[
        {
          title: "اربط حسابك بابنك أول مرة",
          hint: "اطلب رمز الربط من معلّمه (أو رابط الدعوة من ابنك) ثم افتحه وأكّد الربط.",
        },
        {
          title: "دخلت بحساب أنشأه مشرف الحلقة؟",
          hint: "ادخل باسم الدخول وكلمة المرور اللذين سلّمهما لك المشرف. تبقى كلمة المرور كما هي ولا يُطلب منك تغييرها، ولك تغييرها من الإعدادات متى شئت. يُطلب منك عند أول دخول إقرار الخصوصية فقط ثم ترى ابنك.",
          cta: { label: "الإعدادات", href: "/parent/settings" },
        },
        {
          title: "تابع حفظ ابنك ومراجعته يومياً",
          hint: "من لوحتك: آخر الأوراد المعتمدة ونسبة الإتقان لكل جزء.",
          cta: { label: "لوحتي", href: "/parent" },
        },
        {
          title: "فعّل الإشعارات وواتساب",
          hint: "تصلك تنبيهات اعتماد الأوراد والرسائل — من الإعدادات.",
          cta: { label: "الإعدادات", href: "/parent/settings" },
        },
        {
          title: "راسل المعلّم أو الإدارة",
          hint: "محادثات مباشرة مع معلّم ابنك من صفحة الرسائل.",
          cta: { label: "الرسائل", href: "/parent/messages" },
        },
      ]}
    />
  );
}
