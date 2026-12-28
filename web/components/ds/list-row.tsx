import Link from "next/link";
import type { ReactNode } from "react";
import { ChevronLeftIcon } from "@/components/icons";

export type ListRowProps = {
  /** يوجد href = رابط كامل الصف، أو onClick = زر، وبلا الاثنين = صف عرض بلا سهم ولا ضغط */
  href?: string;
  onClick?: () => void;
  /** أيقونة المؤشّر في الأول */
  icon: ReactNode;
  title: ReactNode;
  sub?: ReactNode;
  /** عنصر الطرف (رقاقة غالباً) قبل السهم */
  trailing?: ReactNode;
  /** تلوين مؤشّر الأيقونة بلون النجاح */
  done?: boolean;
  disabled?: boolean;
};

const BASE =
  "ink-row flex min-h-16 items-center gap-3.5 rounded-2xl px-3 py-2.5 text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring";

/** صف قائمة كامل الضغط (≥64px): مؤشّر أيقونة، عنوان وسطر فرعي، طرف اختياري، سهم، وحركة «ضغطة ثم حبر» */
export function ListRow({ href, onClick, icon, title, sub, trailing, done = false, disabled = false }: ListRowProps) {
  const content = (
    <>
      <span
        className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-[14px] ${
          done ? "bg-success-soft text-success" : "bg-accent-soft text-accent-ink"
        }`}
      >
        {icon}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-base font-semibold leading-tight">{title}</span>
        {sub !== undefined && <span className="mt-0.5 block text-[13px] text-muted-foreground">{sub}</span>}
      </span>
      {trailing}
      {(href !== undefined || onClick !== undefined) && (
        <span className="shrink-0 text-muted-foreground">
          <ChevronLeftIcon size={18} />
        </span>
      )}
    </>
  );

  if (href === undefined && onClick === undefined) {
    return <div className="flex min-h-16 items-center gap-3.5 px-3 py-2.5 text-foreground">{content}</div>;
  }

  if (href !== undefined) {
    return (
      <Link href={href} className={BASE}>
        {content}
      </Link>
    );
  }
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className={`${BASE} w-full cursor-pointer text-start disabled:cursor-not-allowed disabled:opacity-50`}
    >
      {content}
    </button>
  );
}
