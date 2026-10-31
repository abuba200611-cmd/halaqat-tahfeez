"use client";

import { useEffect, useRef } from "react";
import { useInView, useMotionValue, useReducedMotion, useSpring } from "motion/react";

/*
  عدّاد أرقام بأسلوب Magic UI NumberTicker: يرتفع من الصفر إلى القيمة بحركة
  نابضة عند دخول الشاشة. تنسيق الأرقام عبر Intl مطابق لعرض القيم في الرسوم
  (أرقام لاتينية بلا فواصل — نفس String())، والافتراضي en-US لأن الرسوم
  الحالية تعرض أرقامها هكذا؛ ويمكن تمرير locale أخرى عند الحاجة. يحترم
  تفضيل «تقليل الحركة» فتظهر القيمة النهائية فوراً.
*/

/** نفس تنسيق القيم في الرسوم: بلا فواصل آلاف */
function formatNumber(value: number, locale: string): string {
  return new Intl.NumberFormat(locale, { useGrouping: false }).format(value);
}

/** عدد المنازل العشرية في القيمة الهدف (صفر للأعداد الصحيحة) */
function decimalPlaces(value: number): number {
  if (Number.isInteger(value)) return 0;
  const fraction = String(value).split(".")[1];
  if (!fraction || fraction.includes("e")) return 0;
  return fraction.length;
}

export function NumberTicker({
  value,
  locale = "en-US",
  delay = 0,
  className = "tabular-nums",
}: {
  value: number;
  /** تنسيق Intl — الافتراضي يطابق عرض الأرقام الحالي في الرسوم */
  locale?: string;
  /** ثوانٍ تُضاف قبل بدء العدّ */
  delay?: number;
  className?: string;
}) {
  const ref = useRef<HTMLSpanElement>(null);
  const inView = useInView(ref, { once: true });
  const reduced = useReducedMotion();
  const motionValue = useMotionValue(0);
  const spring = useSpring(motionValue, { damping: 60, stiffness: 100 });

  // عند دخول الشاشة: انطلق نحو القيمة (والقيمة الجديدة تُحدِّث العدّ)
  useEffect(() => {
    if (!inView || reduced) return;
    const timer = setTimeout(() => motionValue.set(value), delay * 1000);
    return () => clearTimeout(timer);
  }, [inView, reduced, value, delay, motionValue]);

  // اكتب الرقم الجاري مباشرة في النص — بلا إعادة رسم لكل إطار
  useEffect(() => {
    if (reduced) return;
    const decimals = decimalPlaces(value);
    // أثناء الحركة: قرّب إلى منازل القيمة الهدف فلا تظهر كسور طويلة،
    // والقيمة عند الاستقرار تُنسَّق كما هي تماماً
    const write = (latest: number) => {
      if (!ref.current) return;
      const shown = decimals === 0 ? Math.round(latest) : Number(latest.toFixed(decimals));
      ref.current.textContent = formatNumber(shown, locale);
    };
    write(spring.get());
    return spring.on("change", write);
  }, [spring, reduced, locale, value]);

  return (
    <span>
      <span ref={ref} aria-hidden="true" className={className}>
        {formatNumber(reduced ? value : 0, locale)}
      </span>
      <span className="sr-only">{formatNumber(value, locale)}</span>
    </span>
  );
}
