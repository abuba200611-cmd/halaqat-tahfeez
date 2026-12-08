import type { HTMLAttributes } from "react";

const PADDING = {
  none: "",
  xs: "p-1.5",
  md: "p-4",
} as const;

const RADIUS = {
  xl: "rounded-[20px]",
  lg: "rounded-lg",
} as const;

export type SurfaceCardProps = HTMLAttributes<HTMLDivElement> & {
  /** حشوة جاهزة: none (الافتراضي، للحشوات المخصّصة عبر className) | xs | md */
  padding?: keyof typeof PADDING;
  /** نصف قطر الزوايا: xl = بطاقات «أثر» (20px)، lg = البطاقة القديمة */
  radius?: keyof typeof RADIUS;
};

/** غلاف البطاقة المشترك: زوايا مدوّرة + حدّ + سطح الهوية، وحشوة بمتغيّرات */
export function SurfaceCard({ padding = "none", radius = "xl", className = "", ...props }: SurfaceCardProps) {
  const classes = [RADIUS[radius], "border border-border bg-surface", PADDING[padding], className]
    .filter(Boolean)
    .join(" ");
  return <div {...props} className={classes} />;
}
