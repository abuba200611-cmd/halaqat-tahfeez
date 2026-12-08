import Link from "next/link";

/*
  اسم المنصة الموحّد بلا رمز (أبوبكر 2026-12-08: شيل شعار السلام؛ شعار «أثر» يأتي في T108).
  tone="onDark" للأسطح السوداء، و"onLight" للفاتحة.
  سياق القسم (المعلم/إدارة الجامع...) يظهر كسطر صغير تحت السطر الفرعي.
*/

export function BrandLockup({
  tone = "onDark",
  context,
  href = "/",
  className = "",
}: {
  tone?: "onDark" | "onLight";
  context?: string;
  href?: string;
  className?: string;
}) {
  const onDark = tone === "onDark";
  return (
    <div className={`flex items-center gap-2.5 ${className}`}>
      <div className="flex min-w-0 flex-col gap-1">
        <Link
          href={href}
          className={`font-display block pb-0.5 text-xl leading-[1.35] font-black ${onDark ? "text-sand" : "text-foreground"}`}
        >
          السلام
        </Link>
        <p className={`truncate text-[11px] leading-normal ${onDark ? "text-sand/80" : "text-muted-foreground"}`}>
          MOS — نظام تشغيل الجامع
        </p>
        {context && (
          <p className={`truncate text-[11px] leading-normal ${onDark ? "text-white/60" : "text-muted-foreground/80"}`}>
            {context}
          </p>
        )}
      </div>
    </div>
  );
}

