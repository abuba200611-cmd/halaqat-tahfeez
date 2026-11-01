"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { animate } from "motion/react";

/*
  زر تأكيد بالاستمرار بالضغط (بأسلوب The Kitchen): يمتلئ شريط من جهة بداية
  السطر (start-0 منطقية فتعمل في RTL) خلف النص خلال ~١٫٢ ثانية، وعند
  اكتمالها يُنفَّذ onConfirm مرة واحدة. الإفلات أو خروج المؤشر أو فقدان
  التركيز قبل الاكتمال يلغي. يعمل بالإصبع والفأرة وبلوحة المفاتيح
  (Enter/Space مضغوطاً). تعبئة الشريط تغذية راجعة وظيفية عن تقدّم الضغط —
  لا زخرفة — فتبقى مع تفضيل «تقليل الحركة».
*/

const HOLD_SECONDS = 1.2;

export function HoldToConfirmButton({
  onConfirm,
  children,
  ariaLabel,
  hint,
  disabled = false,
  className = "",
  fillClassName = "bg-destructive/25",
}: {
  /** يُنفَّذ مرة واحدة عند اكتمال مدة الاستمرار */
  onConfirm: () => void;
  children: ReactNode;
  /** اسم مسموع يشرح طريقة التفعيل */
  ariaLabel: string;
  /** تلميح مرئي بطريقة التفعيل */
  hint: string;
  disabled?: boolean;
  className?: string;
  /** لون شريط التعبئة */
  fillClassName?: string;
}) {
  const [progress, setProgress] = useState(0);
  const controls = useRef<{ stop: () => void } | null>(null);
  const holding = useRef(false);

  function stop() {
    controls.current?.stop();
    controls.current = null;
    holding.current = false;
    setProgress(0);
  }

  function begin() {
    if (disabled || holding.current) return;
    holding.current = true;
    controls.current = animate(0, 1, {
      duration: HOLD_SECONDS,
      ease: "linear",
      onUpdate: setProgress,
      onComplete: () => {
        controls.current = null;
        holding.current = false;
        setProgress(0);
        onConfirm();
      },
    });
  }

  // أوقف أي استمرار جارٍ عند إزالة الزر أو تعطيله (والتعبئة تُصفَّر في الرسم أدناه)
  useEffect(() => {
    return () => controls.current?.stop();
  }, []);
  useEffect(() => {
    if (!disabled) return;
    controls.current?.stop();
    controls.current = null;
    holding.current = false;
  }, [disabled]);

  return (
    <span className="inline-flex flex-col gap-1">
      <button
        type="button"
        disabled={disabled}
        aria-label={ariaLabel}
        onPointerDown={begin}
        onPointerUp={stop}
        onPointerLeave={stop}
        onPointerCancel={stop}
        onBlur={stop}
        onContextMenu={(e) => e.preventDefault()}
        onKeyDown={(e) => {
          if ((e.key === "Enter" || e.key === " ") && !e.repeat && !disabled) {
            e.preventDefault();
            begin();
          }
        }}
        onKeyUp={(e) => {
          if (e.key === "Enter" || e.key === " ") stop();
        }}
        className={`fx-press relative touch-none select-none overflow-hidden ${className}`}
      >
        <span
          aria-hidden="true"
          className={`absolute inset-y-0 start-0 ${fillClassName}`}
          style={{ width: `${(disabled ? 0 : progress) * 100}%` }}
        />
        <span className="relative">{children}</span>
      </button>
      <span className="text-[11px] leading-none text-muted-foreground">{hint}</span>
    </span>
  );
}
