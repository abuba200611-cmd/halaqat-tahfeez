"use client";

import { Fragment, Suspense, useEffect, useRef, useState, type CSSProperties, type PointerEvent, type ReactNode } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { AnimatePresence, MotionConfig, motion, useReducedMotion } from "motion/react";
import { INTRO_COOKIE, REGISTER_MOSQUE_PATH, safeNextPath } from "@/lib/landing";
import { applyTheme } from "@/lib/theme";
import { AtharWordmark } from "@/components/brand";
import { BookIcon, CheckCircleIcon, CloseIcon, MailIcon, MenuIcon, UsersIcon } from "@/components/icons";
import { CTA_GHOST, CTA_PRIMARY } from "./cta";

/* مكوّنات التفاعل في /welcome — الصفحة نفسها خادمية، وهذي أوراق صغيرة فقط. */

const EASE = [0.22, 1, 0.36, 1] as const;

/** يحترم تفضيل «تقليل الحركة» لكل ما بداخله */
export function LandingMotion({ children }: { children: ReactNode }) {
  return <MotionConfig reducedMotion="user">{children}</MotionConfig>;
}

/** ظهور عند التمرير */
export function Reveal({
  children,
  delay = 0,
  y = 28,
  className = "",
}: {
  children: ReactNode;
  delay?: number;
  y?: number;
  className?: string;
}) {
  return (
    <motion.div
      className={className}
      initial={{ opacity: 0, y }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: "0px 0px -8% 0px" }}
      transition={{ duration: 0.8, delay, ease: EASE }}
    >
      {children}
    </motion.div>
  );
}

/** بطاقة ترتفع قليلاً عند المرور + وهج ناعم يتبع المؤشر (ماوس/مؤشر دقيق فقط، يُعطَّل في الجوال وتقليل الحركة).
    radius: نفس انحناء البطاقة الداخلية كي يُقصّ الوهج عليها. */
export function Lift({
  children,
  className = "",
  radius = "rounded-3xl",
  lift = -6,
}: {
  children: ReactNode;
  className?: string;
  radius?: string;
  lift?: number;
}) {
  const ref = useRef<HTMLDivElement>(null);

  function onMove(e: PointerEvent<HTMLDivElement>) {
    if (e.pointerType !== "mouse") return;
    const el = ref.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    el.style.setProperty("--mx", `${e.clientX - r.left}px`);
    el.style.setProperty("--my", `${e.clientY - r.top}px`);
  }

  return (
    <motion.div
      ref={ref}
      className={`lp-spotwrap relative ${radius} ${className}`}
      whileHover={{ y: lift }}
      transition={{ type: "spring", stiffness: 300, damping: 22 }}
      onPointerMove={onMove}
    >
      {children}
      <span aria-hidden className="lp-spot" />
    </motion.div>
  );
}

/** كلمة واحدة تظهر: ترتفع + تتوضّح (blur ٨ → ٠) + تتلاشى.
    التقسيم بالكلمات فقط (المسافات) — لا بالحروف أبداً، كي تبقى الحروف العربية متصلة.
    مع «تقليل الحركة» يفرض CSS (.lp-word) الحالة النهائية. */
function Words({ text, start, className = "", shine = false }: { text: string; start: number; className?: string; shine?: boolean }) {
  const words = text.split(" ");
  return (
    <>
      {words.map((w, i) => (
        <Fragment key={`${w}-${i}`}>
          {i > 0 && " "}
          <motion.span
            className={`lp-word inline-block ${shine ? "lp-shine" : ""} ${className}`}
            style={shine ? ({ "--sd": `${(start + words.length * 0.08 + 0.7 + i * 0.16).toFixed(2)}s` } as CSSProperties) : undefined}
            initial={{ y: 22, opacity: 0, filter: "blur(8px)" }}
            animate={{ y: 0, opacity: 1, filter: "blur(0px)" }}
            transition={{ duration: 0.8, delay: start + i * 0.08, ease: EASE }}
          >
            {w}
          </motion.span>
        </Fragment>
      ))}
    </>
  );
}

/** العنوان الرئيسي (h1 واحد): سطر أساسي + سطر مميَّز بلون الحبر، كلمةً كلمة؛
    ثم لمعة ضوء تمرّ مرة واحدة على السطر المميَّز بعد اكتمال الظهور */
export function HeroTitle({ title, accent }: { title: string; accent: string }) {
  const titleWords = title.split(" ").length;
  return (
    <h1 className="font-display mt-3.5 text-[2.875rem] leading-[1.25] tracking-tight text-foreground lg:text-[4.75rem]">
      <span className="block">
        <Words text={title} start={0.1} />
      </span>
      <span className="mt-1.5 block text-[1.875rem] leading-[1.35] text-accent-ink lg:text-[2.75rem]">
        <Words text={accent} start={0.1 + titleWords * 0.08 + 0.1} shine />
      </span>
    </h1>
  );
}

/* ————— بطاقة الاقتباس الدوّارة (آية/حديث) ————— */

const QUOTES = [
  { tag: "حديث شريف", text: "«خيرُكم مَن تعلّم القرآنَ وعلّمه»", source: "رواه البخاري" },
  { tag: "آية كريمة", text: "﴿وَلَقَدْ يَسَّرْنَا الْقُرْآنَ لِلذِّكْرِ فَهَلْ مِن مُّدَّكِرٍ﴾", source: "سورة القمر: 17" },
  { tag: "حديث شريف", text: "«اقرؤوا القرآنَ فإنه يأتي يومَ القيامة شفيعًا لأصحابه»", source: "رواه مسلم" },
] as const;

const QUOTE_MS = 6000;

/** بطاقة عائمة تتبدّل كل ~٦ ثوانٍ؛ مع «تقليل الحركة» تثبت على الأولى */
export function HeroQuote({ className = "" }: { className?: string }) {
  const reduce = useReducedMotion();
  const [i, setI] = useState(0);

  useEffect(() => {
    if (reduce) return;
    const id = window.setInterval(() => setI((v) => (v + 1) % QUOTES.length), QUOTE_MS);
    return () => window.clearInterval(id);
  }, [reduce]);

  const q = QUOTES[reduce ? 0 : i];
  return (
    <div
      aria-live="off"
      className={`lp-shadow-qcard lp-float-b rounded-[20px] border border-border bg-surface/90 px-[18px] py-3.5 backdrop-blur-md ${className}`}
    >
        <motion.div
          key={reduce ? 0 : i}
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35, ease: EASE }}
        >
          <span className="inline-flex items-center rounded-full border border-secondary/40 bg-accent-soft px-3 py-1 text-xs font-semibold text-accent-ink">
            {q.tag}
          </span>
          <p className="font-naskh mt-2 text-[19px] leading-[1.7] text-foreground">{q.text}</p>
          <cite className="block text-xs not-italic text-muted-foreground">{q.source}</cite>
        </motion.div>
      <div className="mt-2.5 flex gap-1.5" aria-hidden>
        {QUOTES.map((_, k) => (
          <i key={k} className={`h-[7px] rounded-full transition-all duration-300 ${k === (reduce ? 0 : i) ? "w-[22px] bg-foreground" : "w-[7px] bg-border"}`} />
        ))}
      </div>
    </div>
  );
}

/* ————— إشعارات حيّة (عرض توضيحي للواجهة، بلا أرقام أو ادعاءات) ————— */

const TOASTS = [
  { text: "سمّع أحمد صفحة ٢٠٥ — ممتاز", icon: CheckCircleIcon },
  { text: "ولي أمر يوسف استلم تقرير اليوم", icon: MailIcon },
  { text: "حضر ١٢ طالباً في حلقة الفجر", icon: UsersIcon },
  { text: "أُضيف ورد مراجعة لعبدالله", icon: BookIcon },
] as const;

const TOAST_MS = 4200; /* ~٣٫٥ث ظهور + ~٠٫٧ث انتقال */

/** بطاقات إشعار تظهر واحدة تلو الأخرى في حلقة. زخرفية بالكامل (aria-hidden).
    تعمل على الشاشات العريضة فقط (تُخفى أقل من lg لتفادي التداخل)؛
    مع «تقليل الحركة» تُعرض الأولى ثابتة. */
export function HeroToasts({ className = "" }: { className?: string }) {
  const reduce = useReducedMotion();
  const [i, setI] = useState(0);

  useEffect(() => {
    if (reduce) return;
    /* لا نُدير المؤقّت على الجوال (العنصر مخفي هناك) */
    if (!window.matchMedia("(min-width: 1024px)").matches) return;
    const id = window.setInterval(() => setI((v) => (v + 1) % TOASTS.length), TOAST_MS);
    return () => window.clearInterval(id);
  }, [reduce]);

  const t = TOASTS[reduce ? 0 : i];
  return (
    <div aria-hidden aria-live="off" className={`pointer-events-none hidden lg:block ${className}`}>
      <AnimatePresence mode="wait" initial={false}>
        <motion.div
          key={reduce ? 0 : i}
          initial={{ opacity: 0, x: 22, y: 6 }}
          animate={{ opacity: 1, x: 0, y: 0 }}
          exit={{ opacity: 0, x: 22, y: -4 }}
          transition={{ duration: 0.4, ease: EASE }}
          className="lp-shadow-qcard flex items-center gap-2.5 rounded-2xl border border-border bg-surface px-3 py-2.5"
        >
          <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-accent-soft text-accent-ink">
            <t.icon size={16} />
          </span>
          <span className="text-[13px] leading-snug text-foreground">{t.text}</span>
        </motion.div>
      </AnimatePresence>
    </div>
  );
}

/* ————— بوابة التسجيل: كوكي athar_intro + مسار المتابعة ————— */

/** يضبط كوكي «مرّ بالترحيب» (٣٠ يوماً) فور عرض الصفحة */
export function IntroCookie() {
  useEffect(() => {
    try {
      const secure = window.location.protocol === "https:" ? "; Secure" : "";
      document.cookie = `${INTRO_COOKIE}=1; Max-Age=${60 * 60 * 24 * 30}; Path=/; SameSite=Lax${secure}`;
    } catch {
      /* كوكيات معطّلة: البوابة تعيد المحاولة في الزيارة التالية */
    }
  }, []);
  return null;
}

function useNext(): string | null {
  return safeNextPath(useSearchParams().get("next"));
}

function Arrow() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M19 12H5M11 6l-6 6 6 6" />
    </svg>
  );
}

function SignupCtaInner({ label, className, arrow }: { label: string; className: string; arrow: boolean }) {
  const next = useNext();
  return (
    <Link href={next ?? REGISTER_MOSQUE_PATH} className={className}>
      {label}
      {arrow && <Arrow />}
    </Link>
  );
}

/** زر تسجيل الجامع: يعود لمسار next الآمن إن وُجد، وإلا /register-mosque */
export function SignupCta({
  label,
  className = CTA_PRIMARY,
  arrow = true,
}: {
  label: string;
  className?: string;
  arrow?: boolean;
}) {
  return (
    <Suspense
      fallback={
        <Link href={REGISTER_MOSQUE_PATH} className={className}>
          {label}
          {arrow && <Arrow />}
        </Link>
      }
    >
      <SignupCtaInner label={label} className={className} arrow={arrow} />
    </Suspense>
  );
}

function BannerInner() {
  const next = useNext();
  if (!next) return null;
  return (
    <motion.div
      initial={{ opacity: 0, y: -16 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.6, ease: EASE }}
      className="bg-secondary text-on-secondary"
      role="region"
      aria-label="متابعة التسجيل"
    >
      <div className="mx-auto flex max-w-7xl flex-col items-start gap-3 px-5 py-3 sm:flex-row sm:items-center sm:justify-between sm:px-8">
        <p className="text-sm font-semibold sm:text-base">تعرّفت على المنصة؟ أكمل من حيث توقفت.</p>
        <Link
          href={next}
          className="lp-btn inline-flex min-h-11 items-center gap-2 rounded-2xl bg-foreground px-5 py-2.5 text-sm font-bold text-background focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-on-secondary"
        >
          متابعة التسجيل
          <Arrow />
        </Link>
      </div>
    </motion.div>
  );
}

export function NextBanner() {
  return (
    <Suspense fallback={null}>
      <BannerInner />
    </Suspense>
  );
}

/* ————— شريط التنقّل ————— */

const NAV = [
  { href: "#roles", label: "لمن المنصة" },
  { href: "#features", label: "المزايا" },
  { href: "#how", label: "كيف تبدأ" },
  { href: "#faq", label: "الأسئلة" },
];

/** زر مظهر: يبدّل فاتح/داكن حسب المظهر الفعلي الحالي (يحفظ الاختيار مثل صفحات الإعدادات) */
function ThemeButton({ className = "", label }: { className?: string; label?: string }) {
  function toggle() {
    const root = document.documentElement;
    const attr = root.getAttribute("data-theme");
    const dark = attr ? attr === "dark" : window.matchMedia("(prefers-color-scheme: dark)").matches;
    applyTheme(dark ? "light" : "dark");
  }
  return (
    <button
      type="button"
      onClick={toggle}
      aria-label="تبديل الوضع الداكن"
      className={`lp-btn inline-flex h-11 min-w-11 items-center justify-center gap-2 rounded-full border border-border bg-surface px-0 text-muted-foreground hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring ${className}`}
    >
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
        <circle cx="12" cy="12" r="9" />
        <path d="M12 3a9 9 0 0 1 0 18z" fill="currentColor" />
      </svg>
      {label && <span className="text-base font-semibold">{label}</span>}
    </button>
  );
}

export function LandingNav() {
  const [open, setOpen] = useState(false);
  return (
    <header className="sticky top-0 z-50 border-b border-border/60 bg-background/80 backdrop-blur-xl">
      <div className="mx-auto flex h-16 max-w-[1240px] items-center gap-3 px-4 sm:px-6 lg:h-[76px] lg:gap-7">
        <Link href="/welcome" className="flex min-h-11 shrink-0 items-center gap-2.5" aria-label="أثر — الرئيسية">
          <AtharWordmark title="أثر" className="h-7 w-auto text-foreground lg:h-[34px]" />
        </Link>

        <nav aria-label="أقسام الصفحة" className="hidden items-center gap-[26px] lg:ms-6 lg:flex">
          {NAV.map((n) => (
            <a
              key={n.href}
              href={n.href}
              className="inline-flex min-h-11 items-center text-[15px] text-muted-foreground transition-colors hover:text-accent-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
            >
              {n.label}
            </a>
          ))}
        </nav>

        <div className="ms-auto flex items-center gap-2.5">
          <ThemeButton className="max-lg:hidden" />
          <Link href="/student-join" className={`${CTA_GHOST} max-lg:hidden !px-[22px] !py-3 !text-[15px] !rounded-[14px]`}>
            أنا طالب
          </Link>
          <Link href="/login" className={`${CTA_PRIMARY} !px-[22px] !py-3 !text-[15px] !rounded-[14px]`}>
            دخول
          </Link>
          <button
            type="button"
            className="inline-flex h-11 w-11 items-center justify-center rounded-full border border-border bg-surface text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring lg:hidden"
            aria-expanded={open}
            aria-controls="lp-menu"
            aria-label={open ? "إغلاق القائمة" : "فتح القائمة"}
            onClick={() => setOpen((v) => !v)}
          >
            {open ? <CloseIcon size={22} /> : <MenuIcon size={22} />}
          </button>
        </div>
      </div>

      {open && (
        <motion.div
          id="lp-menu"
          initial={{ opacity: 0, y: -8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.25 }}
          className="border-t border-border bg-background px-5 pb-6 pt-3 lg:hidden"
        >
          <nav aria-label="قائمة الجوال" className="flex flex-col">
            {NAV.map((n) => (
              <a
                key={n.href}
                href={n.href}
                onClick={() => setOpen(false)}
                className="flex min-h-12 items-center border-b border-border py-3 text-lg font-semibold text-foreground"
              >
                {n.label}
              </a>
            ))}
            <Link href="/student-join" onClick={() => setOpen(false)} className="flex min-h-12 items-center border-b border-border py-3 text-lg font-semibold text-foreground">
              أنا طالب
            </Link>
            <SignupCta
              label="تسجيل جامع"
              arrow={false}
              className="flex min-h-12 items-center border-b border-border py-3 text-lg font-semibold text-accent-ink"
            />
            <ThemeButton label="الوضع الداكن" className="mt-4 w-full justify-start rounded-2xl px-4" />
          </nav>
        </motion.div>
      )}
    </header>
  );
}
