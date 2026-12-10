"use client";

/*
  لوحة «مهام اليوم» العائمة في الهيرو — HTML/CSS حقيقي يحاكي لوحة الحلقة
  (لا صورة). الأسماء والأرقام وهمية للعرض فقط. ألوانها من رموز «أثر».
  الحركة: الحلقة تمتلئ من الصفر، والعدّاد يعدّ من ٠، وعلامات ✓ تظهر بالتتابع، ثم تطفو اللوحة
  (عائمة بـCSS). كل شيء يبدأ بعد التركيب وعند دخول اللوحة الشاشة (لا فرق في الـhydration)،
  ويُعرَض مباشرة بحالته النهائية مع «تقليل الحركة».
*/

import { useEffect, useRef } from "react";
import { animate, useInView } from "motion/react";

const TASKS = [
  { label: "الحضور", badge: "١٥ من ١٥", done: true },
  { label: "من يسمّع الآن", badge: "تمّ", done: true },
  { label: "الورد", badge: "٣ بانتظار اعتمادك", done: false },
] as const;

const EASE = [0.22, 1, 0.36, 1] as const;

/* الحلقة: ٢ من ٣ — محيط الدائرة ونقطة الانتهاء */
const RING_R = 32;
const RING_C = 2 * Math.PI * RING_R;
const RING_FINAL = RING_C * (1 - 2 / 3);
const ATTENDED = 15;

/** أرقام عربية-هندية (يبقى العرض كما كان نصاً ثابتاً) */
function ar(n: number): string {
  return String(n).replace(/\d/g, (d) => "٠١٢٣٤٥٦٧٨٩"[Number(d)]);
}

export function ProductPreview({ className = "" }: { className?: string }) {
  const rootRef = useRef<HTMLElement>(null);
  const ringRef = useRef<SVGCircleElement>(null);
  const inView = useInView(rootRef, { once: true, amount: 0.4 });
  const countRef = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    if (!inView) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    const ring = ringRef.current;
    const ticks = Array.from(rootRef.current?.querySelectorAll<SVGElement>("[data-tick]") ?? []);
    const stops: Array<() => void> = [];

    /* الحالة الابتدائية (بعد التركيب فقط) */
    ring?.setAttribute("stroke-dashoffset", String(RING_C));
    if (countRef.current) countRef.current.textContent = ar(0);
    ticks.forEach((t) => {
      t.style.opacity = "0";
      t.style.scale = "0.6";
    });

    /* الحلقة + العدّاد معاً (مؤشر واحد ٠ → ١) */
    const main = animate(0, 1, {
      duration: 1.4,
      delay: 0.9,
      ease: EASE,
      onUpdate: (p) => {
        ring?.setAttribute("stroke-dashoffset", String(RING_C - p * (RING_C - RING_FINAL)));
        if (countRef.current) countRef.current.textContent = ar(Math.round(p * ATTENDED));
      },
    });
    stops.push(() => main.stop());

    /* علامات ✓ تظهر بالتتابع: تكبر ٠٫٦ → ١ مع ظهور */
    ticks.forEach((t, i) => {
      const a = animate(t, { opacity: 1, scale: 1 }, { duration: 0.45, delay: 1.3 + i * 0.35, ease: EASE });
      stops.push(() => a.stop());
    });

    return () => stops.forEach((s) => s());
  }, [inView]);

  return (
    <aside
      ref={rootRef}
      aria-label="لمحة من المنصة"
      className={`lp-shadow-panel lp-float overflow-hidden rounded-[28px] border border-border bg-surface ${className}`}
    >
      <div className="bg-gradient-to-br from-accent-soft to-surface to-70% px-[22px] pb-[18px] pt-[22px]">
        <div className="flex items-center justify-between">
          <div>
            <p className="text-xs text-muted-foreground">لوحة الحلقة</p>
            <p className="font-display mt-0.5 text-[19px] leading-snug text-foreground">حلقة عمر بن الخطاب</p>
          </div>
          <span className="rounded-full bg-foreground px-2.5 py-1 text-[11px] text-background">اليوم</span>
        </div>

        <div className="mt-4 flex items-center gap-4">
          <div className="relative grid h-[74px] w-[74px] shrink-0 place-items-center">
            {/* حلقة التقدّم: مسار + قوس يمتلئ بـstroke-dashoffset (يبدأ من الأعلى) */}
            <svg aria-hidden viewBox="0 0 74 74" className="absolute inset-0 h-full w-full -rotate-90">
              <circle cx="37" cy="37" r={RING_R} fill="none" stroke="var(--color-muted)" strokeWidth="8" />
              <circle
                ref={ringRef}
                cx="37"
                cy="37"
                r={RING_R}
                fill="none"
                stroke="var(--color-accent-ink)"
                strokeWidth="8"
                strokeLinecap="round"
                strokeDasharray={RING_C}
                strokeDashoffset={RING_FINAL}
              />
            </svg>
            <span className="relative font-bold text-accent-ink">٢/٣</span>
          </div>
          <div>
            <p className="font-bold text-foreground">مهام اليوم</p>
            <p className="text-xs text-muted-foreground">الأحد ١٨ جمادى الآخرة</p>
          </div>
        </div>

        <ul className="mt-2 list-none p-0">
          {TASKS.map((t, idx) => (
            <li key={t.label} className="mt-2 flex items-center gap-3 rounded-[14px] border border-border bg-surface px-3.5 py-[11px] text-sm text-foreground">
              <span
                aria-hidden
                className={`grid h-[22px] w-[22px] shrink-0 place-items-center rounded-full border-2 ${
                  t.done ? "border-accent-ink bg-accent-ink text-on-primary" : "border-secondary"
                }`}
              >
                {t.done && (
                  <svg data-tick width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M5 12.5l4.5 4.5L19 7.5" />
                  </svg>
                )}
              </span>
              {t.label}
              <em className="ms-auto rounded-full bg-accent-soft px-2.5 py-[3px] text-xs not-italic text-accent-ink">
                {/* العدّاد يُحدَّث مباشرة في DOM (بلا state) كي لا تُعاد معالجة الحلقة والعلامات */}
                {idx === 0 ? (
                  <>
                    <span ref={countRef}>{ar(ATTENDED)}</span> من {ar(ATTENDED)}
                  </>
                ) : (
                  t.badge
                )}
              </em>
            </li>
          ))}
        </ul>
      </div>
    </aside>
  );
}
