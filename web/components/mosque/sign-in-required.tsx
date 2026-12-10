import Link from "next/link";
import { BrandLockup } from "@/components/brand";
import { BackButton } from "@/components/back-button";
import { INK_PRESS } from "@/components/ds/press";

/*
  شاشة «سجّل دخولك أولاً» لصفحات إدارة الجامع — مكوّن واحد بدل نسخ متفرقة.
  دايماً فيها طريق للواجهة: الشعار، وزر «رجوع» (يروح للترحيب مباشرة لا
  للتاريخ — الصفحة السابقة غالباً صفحة جامع محمية فيعلق المستخدم)، ورابط
  «الصفحة الرئيسية» جنب «دخول مدير الجامع»، و«دخول المشرف العام» رابط صغير تحت.
*/
const FOCUS = "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring";

export function MosqueSignInRequired() {
  return (
    <main className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center px-4 py-10 text-center">
      <BackButton force mode="fallback" href="/welcome" className="mb-6 self-start" />
      <div className="mb-5 flex justify-center">
        <BrandLockup tone="onLight" href="/welcome" />
      </div>
      <p className="mb-5 text-sm text-muted-foreground">سجّل دخولك أولاً.</p>
      <div className="flex flex-col gap-3">
        <Link
          href="/mosque-login"
          className={`${INK_PRESS} inline-flex min-h-12 items-center justify-center rounded-xl bg-primary px-4 text-sm font-bold text-on-primary transition-colors duration-200 hover:bg-primary-hover ${FOCUS}`}
        >
          دخول مدير الجامع
        </Link>
        <Link
          href="/welcome"
          className={`${INK_PRESS} inline-flex min-h-12 items-center justify-center rounded-xl border border-border bg-surface px-4 text-sm font-semibold text-foreground transition-colors duration-200 hover:bg-muted ${FOCUS}`}
        >
          الصفحة الرئيسية
        </Link>
      </div>
      {/* دخول مالك المنصة (ADMIN_SECRET) — رابط صغير لا زر */}
      <Link
        href="/mosque"
        className={`mt-5 inline-flex min-h-11 items-center justify-center self-center rounded-sm text-xs text-muted-foreground hover:text-accent-ink hover:underline ${FOCUS}`}
      >
        دخول المشرف العام
      </Link>
    </main>
  );
}
