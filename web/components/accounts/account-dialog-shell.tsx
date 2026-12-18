"use client";

import { useEffect, useId, useRef, type ReactNode } from "react";

/*
  009 (US9/US10) — غلاف نافذة الحسابات: ورقة سفلية على الجوال (375px) ونافذة وسط على الشاشات الأكبر،
  رموز «أثر» فقط. Escape يغلق إلا إن كان `locked` (بطاقة التسليم تُغلق بزرّها فقط كي لا تضيع البيانات).
  تركيز أولي على أول حقل (data-autofocus) وإرجاعه عند الإغلاق.
*/

export const accountFieldClass =
  "min-h-11 w-full rounded-xl border border-border bg-background px-3 text-base text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring";

export function AccountDialogShell({
  title,
  onClose,
  locked = false,
  children,
}: {
  title: ReactNode;
  onClose: () => void;
  locked?: boolean;
  children: ReactNode;
}) {
  const titleId = useId();
  const ref = useRef<HTMLDivElement>(null);
  const onCloseRef = useRef(onClose);
  const lockedRef = useRef(locked);
  useEffect(() => {
    onCloseRef.current = onClose;
    lockedRef.current = locked;
  });

  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    ref.current?.querySelector<HTMLElement>("[data-autofocus]")?.focus();
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape" && !lockedRef.current) onCloseRef.current();
    }
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      previous?.focus?.();
    };
  }, []);

  return (
    <div
      ref={ref}
      className="fixed inset-0 z-50 flex items-end justify-center bg-sidebar/60 p-0 sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
    >
      <div className="max-h-[92vh] w-full max-w-lg space-y-4 overflow-y-auto rounded-t-[20px] border border-border bg-surface p-4 sm:rounded-[20px]">
        <div className="flex items-start justify-between gap-2">
          <h2 id={titleId} className="font-display text-xl font-bold leading-[1.5]">
            {title}
          </h2>
          {!locked && (
            <button
              type="button"
              onClick={onClose}
              className="min-h-11 shrink-0 cursor-pointer rounded-xl px-3 text-[13px] font-medium text-muted-foreground hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
            >
              إغلاق
            </button>
          )}
        </div>
        {children}
      </div>
    </div>
  );
}
