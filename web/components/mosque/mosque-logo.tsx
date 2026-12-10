"use client";

import { useState } from "react";

/*
  شعار الجامع الدائري: الصورة المرفوعة إن وُجدت (/api/mosques/[id]/logo)، وإلا — أو عند فشل
  تحميلها (404 لا شعار) — حرف الاسم الأول على سطح محايد. الاسم يظهر بجانبه دائماً فالصورة زخرفية.
  version يُلحَق بـ?v= لإبطال الكاش بعد التغيير؛ null = لا شعار فلا طلب أصلاً.
*/

export function MosqueLogo({
  mosqueId,
  name,
  version,
  size = 40,
  className = "",
}: {
  mosqueId: number;
  name: string;
  /** null = معروف أنه لا شعار؛ undefined = غير معروف (نجرّب التحميل) */
  version?: number | null;
  size?: number;
  className?: string;
}) {
  const src = `/api/mosques/${mosqueId}/logo${version ? `?v=${version}` : ""}`;
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const showPhoto = version !== null && failedSrc !== src;

  if (showPhoto) {
    return (
      // eslint-disable-next-line @next/next/no-img-element -- مسار داخلي بصلاحية؛ لا يلزم محسّن next/image
      <img
        src={src}
        alt=""
        width={size}
        height={size}
        onError={() => setFailedSrc(src)}
        className={`shrink-0 rounded-full border border-border bg-surface object-cover ${className}`}
        style={{ width: size, height: size }}
      />
    );
  }

  return (
    <span
      aria-hidden="true"
      className={`flex shrink-0 items-center justify-center rounded-full bg-muted font-display font-bold text-muted-foreground ${className}`}
      style={{ width: size, height: size, fontSize: Math.round(size * 0.45) }}
    >
      {name.trim().charAt(0) || "؟"}
    </span>
  );
}
