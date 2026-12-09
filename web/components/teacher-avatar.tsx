"use client";

import { useState } from "react";

/*
  صورة المعلّم الدائرية: صورة حساب جوجل إن وُجدت، وإلا (أو عند فشل تحميلها)
  الصورة الرمادية الافتراضية (رأس وكتفان) — SVG مضمّن بألوان الهوية (muted) تُقرأ
  جيداً في الوضعين الفاتح والداكن. الاسم يظهر بجانبها دائماً فالصورة زخرفية.
*/

export function TeacherAvatar({
  src,
  size,
  className = "",
}: {
  src?: string | null;
  size: number;
  className?: string;
}) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const showPhoto = !!src && failedSrc !== src;

  if (showPhoto) {
    return (
      // eslint-disable-next-line @next/next/no-img-element -- رابط جوجل الخارجي؛ CSP يسمح بنطاقه فقط
      <img
        src={src}
        alt=""
        width={size}
        height={size}
        referrerPolicy="no-referrer"
        onError={() => setFailedSrc(src)}
        className={`shrink-0 rounded-full object-cover ${className}`}
        style={{ width: size, height: size }}
      />
    );
  }

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 40 40"
      aria-hidden="true"
      focusable="false"
      className={`shrink-0 rounded-full ${className}`}
      style={{ width: size, height: size }}
    >
      <rect width="40" height="40" className="fill-muted" />
      <circle cx="20" cy="16" r="7" className="fill-muted-foreground" opacity="0.6" />
      <path d="M5 40c0-9 6.7-14 15-14s15 5 15 14z" className="fill-muted-foreground" opacity="0.6" />
    </svg>
  );
}
