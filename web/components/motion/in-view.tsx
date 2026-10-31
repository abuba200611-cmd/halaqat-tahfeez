"use client";

import type { ReactNode } from "react";
import { motion, useReducedMotion } from "motion/react";

/*
  ظهور لمرة واحدة عند دخول الشاشة: تلاشٍ وصعود ٨px (بأسلوب Motion
  Primitives InView) — النسخة الخفيفة من Reveal في صفحة الترحيب، للبطاقات
  ولوحات الرسوم داخل لوحات التحكم. عنصر غلاف مستقل حتى لا يترك motion
  سمة transform داخلية تعطّل رفع البطاقة عند المرور (fx-card-lift). يحترم
  تفضيل «تقليل الحركة» فيُعرض المحتوى بحالته النهائية فوراً.
*/

const EASE = [0.22, 1, 0.36, 1] as const;

export function InView({
  children,
  delay = 0,
  className = "",
}: {
  children: ReactNode;
  /** ثوانٍ تُضاف قبل الظهور — لترتيب ظهور متتالٍ بين عدة عناصر */
  delay?: number;
  className?: string;
}) {
  const reduced = useReducedMotion();

  if (reduced) return <div className={className}>{children}</div>;

  return (
    <motion.div
      className={className}
      initial={{ opacity: 0, y: 8 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: "0px 0px -8% 0px" }}
      transition={{ duration: 0.5, delay, ease: EASE }}
    >
      {children}
    </motion.div>
  );
}
