import Link from "next/link";
import type { ReactNode } from "react";
import { SurfaceCard } from "@/components/ds";

/*
  «كيف أستخدم المنصة؟» — قالب مساعدة موحّد لكل الأدوار: ٤–٦ خطوات مرقّمة
  قصيرة لمهام الدور الرئيسية، وكل خطوة قد تحمل زر إجراء ينقل لمسكها.
*/

export type HowToStep = {
  title: string;
  hint?: string;
  /** زر إجراء اختياري: نصه ومساره */
  cta?: { label: string; href: string };
};

export function HowToSteps({
  title = "كيف أستخدم المنصة؟",
  intro,
  steps,
}: {
  title?: string;
  intro?: string;
  steps: HowToStep[];
}) {
  return (
    <div className="space-y-5">
      <header>
        <h1 className="font-display text-[34px] font-bold leading-[1.4] pb-[0.3em]">{title}</h1>
        {intro && <p className="mt-1 text-[13px] text-muted-foreground">{intro}</p>}
      </header>
      <ol className="space-y-3">
        {steps.map((step, i) => (
          <li key={step.title}>
            <SurfaceCard className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:gap-3.5">
              <div className="flex min-w-0 flex-1 items-start gap-3.5">
                <span className="tabular flex h-11 w-11 shrink-0 items-center justify-center rounded-[14px] bg-accent-soft text-base font-bold text-accent-ink">
                  {i + 1}
                </span>
                <div className="min-w-0 flex-1 self-center">
                  <p className="text-base font-semibold leading-snug text-foreground">{step.title}</p>
                  {step.hint && <p className="mt-1 text-[13px] leading-relaxed text-muted-foreground">{step.hint}</p>}
                </div>
              </div>
              {step.cta && (
                <Link
                  href={step.cta.href}
                  className="ink-press inline-flex min-h-11 shrink-0 items-center justify-center self-stretch rounded-full bg-primary px-5 text-[13px] font-bold text-on-primary transition-colors duration-200 hover:bg-primary-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring sm:self-center"
                >
                  {step.cta.label}
                </Link>
              )}
            </SurfaceCard>
          </li>
        ))}
      </ol>
    </div>
  );
}

/** رابط «كيف أستخدم المنصة؟» — يُدمج بقوائم الإعدادات والقوائم السفلية */
export function HowToLink({ href, className }: { href: string; className?: string }) {
  return (
    <Link
      href={href}
      className={
        className ??
        "font-semibold text-accent-ink underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
      }
    >
      كيف أستخدم المنصة؟
    </Link>
  );
}

/** فاصل صغير اختياري لأسفل صفحة المساعدة */
export function HowToFooter({ children }: { children: ReactNode }) {
  return <p className="pt-2 text-center text-xs text-muted-foreground">{children}</p>;
}
