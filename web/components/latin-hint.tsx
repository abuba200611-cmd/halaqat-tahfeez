"use client";

import { useCallback, useState } from "react";
import {
  hasArabicLetters,
  PASSWORD_ARABIC_HINT,
  sanitizeUsername,
  USERNAME_ARABIC_HINT,
} from "@/lib/latin-input";

type Tone = "onDark" | "onLight" | "default";

// التلميح تحذير لا خطأ: لون الهوية النصّي (accent-ink) يتبع الفاتح/الداكن؛ النغمات باقية لتوافق الاستدعاءات
const toneClass: Record<Tone, string> = {
  onDark: "text-accent-ink",
  onLight: "text-accent-ink",
  default: "text-accent-ink",
};

/**
 * خطّاف لحقول اسم المستخدم/المعرّف: يرجع دالة تنظّف القيمة المدخلة (أرقام لاتينية، بلا حروف عربية ولا مسافات)
 * وعلامة `stripped` تظهر التلميح بعد أن أُزيلت حروف عربية.
 */
export function useLatinUsername() {
  const [stripped, setStripped] = useState(false);
  const clean = useCallback((raw: string) => {
    setStripped(hasArabicLetters(raw));
    return sanitizeUsername(raw);
  }, []);
  return { stripped, clean };
}

/** تلميح اسم المستخدم — منطقة aria-live ثابتة في الصفحة ليُعلن النص عند ظهوره. */
export function UsernameHint({ show, tone = "onDark" }: { show: boolean; tone?: Tone }) {
  return (
    <p aria-live="polite" className={`text-xs leading-relaxed ${toneClass[tone]} ${show ? "mt-1" : ""}`}>
      {show ? USERNAME_ARABIC_HINT : null}
    </p>
  );
}

/** تنبيه كلمة المرور (تحذير فقط، لا يمنع شيئاً ولا يغيّر القيمة). */
export function PasswordHint({ value, tone = "onDark" }: { value: string; tone?: Tone }) {
  const show = hasArabicLetters(value);
  return (
    <p aria-live="polite" className={`text-xs leading-relaxed ${toneClass[tone]} ${show ? "mt-1" : ""}`}>
      {show ? PASSWORD_ARABIC_HINT : null}
    </p>
  );
}

/** خصائص الإدخال اللاتيني المشتركة. */
export const latinInputProps = {
  dir: "ltr" as const,
  autoCapitalize: "none" as const,
  autoCorrect: "off" as const,
  spellCheck: false,
};
