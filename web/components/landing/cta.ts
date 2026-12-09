/* أصناف الأزرار المشتركة — ملف عادي (لا "use client") كي تُستورد نصوصاً من الخادم.
   حركة الضغط (يغوص ١–٢px ويغمق قليلاً ~١٢٠ms) في landing.css تحت lp-btn، وتتوقف مع reduced-motion. */
const ctaBase =
  "lp-btn relative inline-flex min-h-11 items-center justify-center gap-2.5 rounded-2xl font-semibold focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring";

export const CTA_PRIMARY = `${ctaBase} lp-btn-primary bg-foreground text-background px-7 py-4 text-base lg:text-[17px]`;
export const CTA_GHOST = `${ctaBase} border border-border bg-surface text-foreground hover:border-secondary px-7 py-4 text-base lg:text-[17px]`;
/** رابط نصّي بخط سفلي (سجّل جامعك، أنا طالب…) — هدف لمس ≥٤٤px */
export const LINK_TEXT =
  "inline-flex min-h-11 items-center font-semibold text-accent-ink underline decoration-secondary/60 decoration-2 underline-offset-[6px] hover:decoration-secondary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring";
