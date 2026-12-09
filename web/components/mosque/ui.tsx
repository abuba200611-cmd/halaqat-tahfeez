import type { ReactNode } from "react";
import { EmptyState, INK_PRESS, SurfaceCard } from "@/components/ds";

/** بطاقة «أثر»: نفس غلاف SurfaceCard (زوايا 20px + حدّ + سطح الهوية) بحشوة تُمرَّر بـclassName */
export function Card({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <SurfaceCard className={className}>{children}</SurfaceCard>;
}

/** بطاقة رقم: نفس إيقاع StatCard (عنوان 13px، رقم كبير)؛ tone="primary" لبطاقة مميّزة بلون الحبر */
export function Stat({
  label,
  value,
  hint,
  icon,
  tone = "surface",
}: {
  label: string;
  value: ReactNode;
  hint?: string;
  icon?: ReactNode;
  tone?: "surface" | "primary";
}) {
  const dark = tone === "primary";
  return (
    <div
      className={`rounded-[20px] px-4 py-3.5 ${
        dark ? "bg-primary text-on-primary" : "border border-border bg-surface"
      }`}
    >
      <div className="flex items-start justify-between gap-2">
        <div className={`text-[13px] ${dark ? "text-on-primary/80" : "text-muted-foreground"}`}>{label}</div>
        {icon && (
          <div
            className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-[10px] ${
              dark ? "bg-on-primary/15 text-on-primary" : "bg-accent-soft text-accent-ink"
            }`}
          >
            {icon}
          </div>
        )}
      </div>
      <div className={`tabular mt-1 text-[28px] font-bold leading-tight ${dark ? "text-on-primary" : "text-foreground"}`}>
        {value}
      </div>
      {hint && <div className={`mt-1 text-xs ${dark ? "text-on-primary/70" : "text-muted-foreground"}`}>{hint}</div>}
    </div>
  );
}

type ButtonProps = React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "primary" | "ghost" | "danger";
};

export function Button({ variant = "primary", className = "", ...props }: ButtonProps) {
  const styles = {
    primary: "bg-primary text-on-primary hover:bg-primary-hover",
    ghost: "border border-border bg-surface text-foreground hover:bg-muted",
    danger: "border border-border bg-surface text-destructive hover:bg-muted",
  }[variant];

  return (
    <button
      {...props}
      className={`${INK_PRESS} inline-flex min-h-11 cursor-pointer items-center justify-center rounded-xl px-4 py-2 text-sm font-semibold transition-colors duration-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:cursor-not-allowed disabled:opacity-50 ${styles} ${className}`}
    />
  );
}

/**
 * شارة/رقاقة حالة بشكل Pill «أثر» — خريطة واحدة معتمدة لكل الواجهة:
 * نجاح=success، تحذير=accent، خطأ=destructive، محايد=muted.
 */
export function Badge({
  children,
  tone = "neutral",
}: {
  children: ReactNode;
  tone?: "neutral" | "good" | "warn" | "error";
}) {
  const styles = {
    neutral: "bg-muted text-muted-foreground",
    good: "bg-success-soft text-success",
    warn: "bg-accent-soft text-accent-ink",
    error: "bg-destructive-soft text-destructive",
  }[tone];
  return (
    <span className={`tabular inline-block whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-semibold ${styles}`}>
      {children}
    </span>
  );
}

export function Empty({ title, action }: { title: string; action?: ReactNode }) {
  return <EmptyState title={title} action={action} />;
}
