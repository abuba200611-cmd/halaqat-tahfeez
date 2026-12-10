"use client";

import Link from "next/link";
import { PRIVACY_CONSENT_LABEL } from "@/lib/privacy-consent-shared";

/*
  خانة الموافقة الإلزامية على سياسة الخصوصية — تُستخدم في كل نماذج التسجيل.
  الغلاف فاتح الآن: النغمتان "onDark"/"onLight" تعرضان نفس الألوان بالـtokens (الخيار باقٍ
  لتوافق الاستدعاءات). الخادم هو الحَكَم؛ required هنا للتنبيه فقط.
*/
export function PrivacyConsentField({
  checked,
  onChange,
  invalid = false,
}: {
  checked: boolean;
  onChange: (value: boolean) => void;
  /** باقٍ لتوافق الاستدعاءات — لا أثر له (الغلاف فاتح) */
  tone?: "onDark" | "onLight";
  invalid?: boolean;
}) {
  const text = "text-foreground";
  const link = "whitespace-nowrap font-semibold text-accent-ink underline";
  return (
    <label className={`flex min-h-11 cursor-pointer items-center gap-3 text-sm leading-relaxed ${text}`}>
      <input
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        required
        aria-invalid={invalid || undefined}
        className="h-6 w-6 shrink-0 cursor-pointer accent-primary"
      />
      <span>
        {PRIVACY_CONSENT_LABEL}{" "}
        <Link href="/privacy" target="_blank" rel="noopener" className={link}>
          (اقرأ السياسة)
        </Link>
      </span>
    </label>
  );
}
