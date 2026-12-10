import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { AtharWordmark } from "@/components/brand";
import {
  BellIcon,
  BookIcon,
  CalendarIcon,
  ChartIcon,
  CheckCircleIcon,
  GlobeIcon,
  HomeIcon,
  MailIcon,
  PhoneIcon,
  SproutIcon,
  StarIcon,
  UserIcon,
  UsersIcon,
} from "@/components/icons";
import { CTA_GHOST, CTA_PRIMARY, LINK_TEXT } from "@/components/landing/cta";
import {
  HeroQuote,
  HeroTitle,
  HeroToasts,
  IntroCookie,
  LandingMotion,
  LandingNav,
  Lift,
  NextBanner,
  Reveal,
  SignupCta,
} from "@/components/landing/client";
import { ProductPreview } from "@/components/landing/preview";
import { FAQ, TOUR_GROUPS } from "@/components/landing/tour";
import "@/components/landing/landing.css";

/* الصفحة الترحيبية العامة — ثابتة (SSG): next/كوكي athar_intro تتولاها مكوّنات العميل.
   فاتحة بالكامل على رموز «أثر» (تتبدّل مع data-theme)، بلا ألوان ثابتة. */

const TITLE = "أثر";
const DESCRIPTION =
  "منصة أثر للمعلّم: سجّل حضور طلاب حلقتك وحفظهم ومراجعتهم، وتابع أولياء الأمور من مكان واحد. وفيها نظام لإدارة الجامع وحلقاته.";

const SITE =
  process.env.URL ??
  (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : "http://localhost:3000");

export const metadata: Metadata = {
  metadataBase: new URL(SITE),
  title: TITLE,
  description: DESCRIPTION,
  alternates: { canonical: "/" },
  openGraph: {
    type: "website",
    locale: "ar",
    siteName: "أثر",
    title: TITLE,
    description: DESCRIPTION,
    images: [{ url: "/brand/athar/icon-any-512.png", width: 512, height: 512, alt: "شعار أثر" }],
  },
  twitter: { card: "summary", title: TITLE, description: DESCRIPTION, images: ["/brand/athar/icon-any-512.png"] },
};

const KEYWORDS = ["الحلقات", "الحضور والغياب", "الحفظ", "المراجعة", "أولياء الأمور", "ورد الطالب", "لوحة الشرف", "التقارير"];

/* قاعدة المالك: لا ذكر للاختبارات في الصفحة — نُسقط من الجولة ما يخصها (السجل نفسه يبقى كاملاً للاختبار) */
const EXAM_WORDS = /اختبار|امتحان/;
const VISIBLE_GROUPS = TOUR_GROUPS.map((g) => ({
  ...g,
  items: g.items.filter((i) => i.featureKey !== "exams" && !EXAM_WORDS.test(`${i.title} ${i.text}`)),
}));
const VISIBLE_FAQ = FAQ.filter((f) => !EXAM_WORDS.test(`${f.q} ${f.a}`));

const HERO_TILES = [
  { title: "الحضور بنقرة", text: "وملخّص أسبوعي لكل طالب", icon: CheckCircleIcon },
  { title: "الحفظ والمراجعة", text: "الجديد والكبرى والصغرى بوضوح", icon: BookIcon },
  { title: "أولياء الأمور", text: "تقرير ورسائل مباشرة", icon: MailIcon },
];

/* شريط المزايا تحت أزرار الهيرو */
const HERO_FEATURES = [
  { label: "مجاني بالكامل", icon: CheckCircleIcon },
  { label: "يعمل على الجوال", icon: PhoneIcon },
  { label: "بلا تثبيت", icon: GlobeIcon },
  { label: "عربي بالكامل", icon: BookIcon },
];

const GALLERY = [
  { src: "/landing/mosque-arches.jpg", alt: "ضوء يدخل من نوافذ مقوّسة في جامع", title: "الجامع", text: "حلقات ومعلّمون وجداول في لوحة واحدة", pos: "object-center" },
  { src: "/landing/mushaf-bookmark.jpg", alt: "مصحف مفتوح وفيه علامة عند موضع الوقوف", title: "الحفظ", text: "الجديد والمراجعة لكل طالب", pos: "object-center" },
  { src: "/landing/halaqa-attendance.jpg", alt: "طالب جالس مع معلّمه في الحلقة أمام صف من حوامل المصاحف", title: "الحضور", text: "بنقرة، وملخّص أسبوعي", pos: "object-[72%_50%]" },
];

const ROLES = [
  { title: "المعلّم", text: "يسجّل الحفظ والمراجعة والحضور في دقائق، ويرى كل طالب أمامه.", icon: UserIcon, span: "md:col-span-3" },
  { title: "الطالب", text: "يتابع تقدّمه ويسجّل ورده ويعرف ما عليه اليوم.", icon: SproutIcon, span: "md:col-span-3" },
  { title: "وليّ الأمر", text: "يطمئن على ابنه بتقرير واضح ورسائل مباشرة.", icon: HomeIcon, span: "md:col-span-3" },
  { title: "مدير الجامع", text: "يدير الحلقات والمعلّمين والجداول من لوحة واحدة.", icon: UsersIcon, span: "md:col-span-3" },
];

const STEPS = [
  { n: "١", title: "أنشئ حسابك معلّماً", text: "أنشئ حسابك مباشرة وأضف طلابك. وإن كنت تدير جامعاً فسجّل جامعك، وبعد الموافقة تدخل بحساب مدير الجامع." },
  { n: "٢", title: "سجّل الحضور والأوراد", text: "سجّل حضور طلابك وأورادهم كل يوم، وشارك رابط الانضمام مع طلابك ومعلّميك." },
  { n: "٣", title: "تابع كل شيء من لوحة واحدة", text: "الحفظ والحضور والتقارير أمامك، محدّثة لحظة بلحظة." },
];

function SectionHead({ eyebrow, title }: { eyebrow: string; title: string }) {
  return (
    <div className="max-w-2xl">
      <p className="text-sm font-bold tracking-wide text-accent-ink">{eyebrow}</p>
      <h2 className="font-display mt-3 text-4xl leading-[1.35] text-foreground sm:text-5xl">{title}</h2>
    </div>
  );
}

const card = "rounded-3xl border border-border bg-background p-6 sm:p-8 transition-colors hover:border-secondary";

export default function WelcomePage() {
  return (
    <LandingMotion>
      <IntroCookie />
      <NextBanner />
      <LandingNav />

      <main className="overflow-x-clip bg-background text-foreground">
        {/* ————— الهيرو ————— */}
        <section className="relative isolate pb-12 pt-7 lg:pb-[72px] lg:pt-14">
          {/* موجات ضبابية بطيئة خلف الهيرو — حركتها CSS فقط (landing.css) */}
          <div aria-hidden className="lp-bgfx pointer-events-none absolute inset-0 -z-10 overflow-hidden">
            <i className="lp-blob lp-blob-1" />
            <i className="lp-blob lp-blob-2" />
            <i className="lp-blob lp-blob-3" />
            <i className="lp-blob lp-blob-4" />
            {/* نقش نجمة ثمانية خافت فوق البقع وتحت المحتوى: بلاطة ٤٠×٤٠ تتماسّ رؤوسها فتتشابك */}
            <svg className="lp-stars" focusable="false">
              <defs>
                <pattern id="lp-khatam" width="40" height="40" patternUnits="userSpaceOnUse">
                  <path className="lp-star-line" d="M5.86 5.86H34.14V34.14H5.86Z M20 0L40 20L20 40L0 20Z" />
                </pattern>
              </defs>
              <rect width="100%" height="100%" fill="url(#lp-khatam)" />
            </svg>
          </div>

          <div className="mx-auto grid max-w-[1240px] items-center gap-9 px-4 sm:px-6 lg:grid-cols-[1.15fr_0.85fr] lg:gap-14">
            <div>
              <Reveal y={12}>
                <span className="inline-flex items-center gap-2.5 rounded-full border border-secondary/40 bg-accent-soft px-4 py-[7px] text-sm font-semibold text-accent-ink">
                  <i className="h-[7px] w-[7px] rounded-full bg-secondary" aria-hidden />
                  للمعلّم والطالب ووليّ الأمر والجامع
                </span>
                <p className="mt-[22px] flex items-center gap-3 text-[15px] font-semibold text-accent-ink">
                  <b aria-hidden className="h-1.5 w-11 rounded-full bg-secondary" />
                  أثر — لحلقات القرآن في الجامع
                </p>
              </Reveal>

              <HeroTitle title="حلقتك كلّها" accent="في مكان واحد، بوضوح وسهولة" />

              <Reveal delay={0.4} y={20}>
                <p className="mt-[22px] max-w-[600px] text-base leading-[2] text-muted-foreground lg:text-[19px]">
                  سجّل حضور طلابك وحفظهم ومراجعتهم في دقائق، وخلّ وليّ الأمر يطمئن على ابنه أول بأول. وللجوامع نظام يدير حلقاتها ومعلّميها.
                </p>

                <div className="mt-8 flex flex-wrap items-center gap-3">
                  <Link href="/signup" className={`${CTA_PRIMARY} lp-sheen w-full lg:w-auto`}>
                    أنا معلّم — ابدأ مجاناً
                    <span aria-hidden className="lp-arrow">←</span>
                  </Link>
                  <Link href="/login" className={`${CTA_GHOST} w-full lg:w-auto`}>
                    دخول المنصة
                  </Link>
                  <SignupCta label="سجّل جامعك" arrow={false} className={`${LINK_TEXT} px-1.5`} />
                </div>

                {/* شريط المزايا: ٢×٢ على الجوال، صف واحد يلتفّ على الأعرض */}
                <ul className="mt-5 grid list-none grid-cols-2 gap-x-4 gap-y-2.5 p-0 sm:flex sm:flex-wrap sm:gap-x-6">
                  {HERO_FEATURES.map((f, i) => (
                    <li key={f.label} className="flex items-center gap-2 text-sm text-muted-foreground">
                      <Reveal delay={0.45 + i * 0.07} y={10}>
                        <span className="flex items-center gap-2">
                          <f.icon size={18} className="shrink-0 text-accent-ink" />
                          {f.label}
                        </span>
                      </Reveal>
                    </li>
                  ))}
                </ul>

                <p className="mt-[18px] flex flex-wrap items-center gap-x-3.5 gap-y-1 text-sm text-muted-foreground">
                  <Link href="/student-join" className={`${LINK_TEXT} !text-foreground`}>
                    أنا طالب
                  </Link>
                  <span aria-hidden>•</span>
                  <Link href="/parent/login#how-to" className={`${LINK_TEXT} !text-foreground`}>
                    أنا وليّ أمر
                  </Link>
                </p>
              </Reveal>

              {/* البطاقات الثلاث: ظهور متتابع + رفع وهج عند المرور */}
              <ul className="mt-10 grid list-none gap-2.5 p-0 lg:grid-cols-3 lg:gap-3.5">
                {HERO_TILES.map((t, i) => (
                  <li key={t.title}>
                    <Reveal delay={0.55 + i * 0.1} y={18} className="h-full">
                      <Lift className="h-full" radius="rounded-[20px]" lift={-4}>
                        <div className="lp-shadow-tile flex h-full items-center gap-3.5 rounded-[20px] border border-border bg-surface p-3.5 lg:block lg:px-[18px] lg:pb-4 lg:pt-[18px]">
                          <span className="grid h-[38px] w-[38px] shrink-0 place-items-center rounded-xl bg-accent-soft text-accent-ink">
                            <t.icon size={20} />
                          </span>
                          <div>
                            <h3 className="text-[17px] font-bold text-foreground lg:mt-3">{t.title}</h3>
                            <p className="mt-1 text-[13px] leading-[1.7] text-muted-foreground">{t.text}</p>
                          </div>
                        </div>
                      </Lift>
                    </Reveal>
                  </li>
                ))}
              </ul>
            </div>

            {/* العمود البصري: صورة كبيرة + بطاقة اقتباس + لوحة مهام اليوم */}
            <Reveal delay={0.3} y={30}>
              <div className="relative lg:pb-[60px] lg:pl-10">
                <Image
                  src="/landing/hero-mushaf.jpg"
                  alt="مصحف على حامل فوق سجادة"
                  width={1400}
                  height={933}
                  priority
                  sizes="(min-width: 1024px) 480px, calc(100vw - 32px)"
                  className="lp-shadow-photo block h-[300px] w-full rounded-3xl object-cover lg:h-[560px] lg:rounded-[32px]"
                />
                <HeroQuote className="absolute right-2.5 top-3 max-w-[220px] lg:-right-[18px] lg:top-6 lg:max-w-[270px]" />
                {/* صورة ثانوية تتراكب على الزاوية العليا اليسرى للصورة الرئيسية (تُخفى أقل من sm) */}
                <div className="absolute -left-2 -top-5 z-[5] hidden w-[38%] sm:block lg:left-0 lg:-top-6 lg:w-[calc((100%-2.5rem)*0.38)]">
                  <Reveal delay={0.7} y={18}>
                    <div className="lp-float-b">
                      <Image
                        src="/landing/halaqa-attendance.jpg"
                        alt="طالب يسمّع لمعلّمه في الحلقة"
                        width={400}
                        height={500}
                        sizes="(min-width: 1024px) 185px, 225px"
                        className="block aspect-[4/3] w-full rounded-3xl border-4 border-surface object-cover object-[72%_50%] shadow-xl lg:aspect-[4/5]"
                      />
                    </div>
                  </Reveal>
                </div>
                {/* إشعارات حيّة: يمين الصورة تحت بطاقة الاقتباس وبجانب لوحة الحلقة (شاشات lg فقط) */}
                <HeroToasts className="absolute -right-12 top-[37%] z-20 w-[210px]" />
                <ProductPreview className="relative z-10 mx-3.5 -mt-[70px] lg:absolute lg:bottom-0 lg:left-0 lg:m-0 lg:w-[330px] lg:-rotate-[1.5deg]" />
              </div>
            </Reveal>
          </div>
        </section>

        {/* ————— من داخل الحلقة ————— */}
        <section id="inside" aria-labelledby="inside-title" className="scroll-mt-20 pb-[72px] pt-6">
          <div className="mx-auto max-w-[1240px] px-4 sm:px-6">
            <Reveal>
              <h2 id="inside-title" className="font-display text-3xl text-foreground lg:text-[2.5rem]">
                من داخل الحلقة
              </h2>
              <p className="mt-2 text-muted-foreground">كل ما يصير في الحلقة يوصل للمعلّم ووليّ الأمر والجامع.</p>
            </Reveal>
            <ul className="mt-7 grid list-none gap-4 p-0 lg:grid-cols-[1.3fr_1fr_1fr]">
              {GALLERY.map((g, i) => (
                <li key={g.title}>
                  <Reveal delay={i * 0.08}>
                    <article className="group relative h-60 overflow-hidden rounded-[26px] lg:h-[340px]">
                      <Image
                        src={g.src}
                        alt={g.alt}
                        fill
                        sizes="(min-width: 1024px) 33vw, calc(100vw - 32px)"
                        className={`object-cover ${g.pos} transition-transform duration-500 group-hover:scale-[1.04] motion-reduce:transition-none`}
                      />
                      <div aria-hidden className="absolute inset-0 bg-gradient-to-t from-sidebar/90 to-transparent to-55%" />
                      <div className="absolute inset-x-5 bottom-[18px] z-10 text-white">
                        <h3 className="font-display text-[22px]">{g.title}</h3>
                        <p className="mt-1 text-sm text-white/85">{g.text}</p>
                      </div>
                    </article>
                  </Reveal>
                </li>
              ))}
            </ul>
          </div>
        </section>

        {/* ————— شريط الكلمات ————— */}
        <div className="lp-marquee overflow-hidden border-y border-border bg-accent-soft py-4" dir="ltr" aria-hidden>
          <div className="lp-marquee-track flex w-max items-center gap-10 whitespace-nowrap">
            {[0, 1].map((k) => (
              <div key={k} className="flex items-center gap-10" dir="rtl">
                {KEYWORDS.map((w) => (
                  <span key={`${k}-${w}`} className="flex items-center gap-10 font-display text-xl text-accent-ink">
                    {w}
                    <span className="h-2 w-2 rotate-45 bg-secondary" />
                  </span>
                ))}
              </div>
            ))}
          </div>
        </div>

        {/* ————— لمن المنصة ————— */}
        <section id="roles" className="scroll-mt-20 bg-background py-24 sm:py-32">
          <div className="mx-auto max-w-7xl px-5 sm:px-8">
            <Reveal>
              <SectionHead eyebrow="لمن المنصة" title="لكل من في الجامع، مكانه الواضح" />
            </Reveal>
            <div className="mt-14 grid gap-4 md:grid-cols-6 md:gap-5">
              {ROLES.map((r, i) => (
                <Reveal key={r.title} delay={(i % 3) * 0.08} className={r.span}>
                  <Lift className="h-full">
                    <article
                      className={`group flex h-full flex-col rounded-3xl border p-7 text-foreground sm:p-8 ${
                        i === 0 ? "border-secondary/50 bg-accent-soft" : "border-border bg-surface"
                      }`}
                    >
                      <span
                        className={`grid h-12 w-12 place-items-center rounded-2xl text-accent-ink ${
                          i === 0 ? "bg-surface" : "bg-accent-soft"
                        }`}
                      >
                        <r.icon size={24} />
                      </span>
                      <h3 className="font-display mt-6 text-3xl leading-snug">{r.title}</h3>
                      <p className="mt-3 text-base leading-[1.9] text-muted-foreground">{r.text}</p>
                    </article>
                  </Lift>
                </Reveal>
              ))}
            </div>
          </div>
        </section>

        {/* ————— المزايا (بينتو) ————— */}
        <section id="features" className="scroll-mt-20 border-y border-border bg-surface py-24 sm:py-32">
          <div className="mx-auto max-w-7xl px-5 sm:px-8">
            <Reveal>
              <SectionHead eyebrow="المزايا" title="كل ما تحتاجه الحلقة، دون تعقيد" />
            </Reveal>

            <div className="mt-14 grid gap-4 md:grid-cols-2 lg:grid-cols-6 lg:gap-5">
              {/* الحفظ والمراجعة — البطاقة الكبرى */}
              <Reveal className="md:col-span-2 lg:col-span-4 lg:row-span-2">
                <Lift className="h-full">
                  <article className={`${card} flex h-full flex-col justify-between bg-gradient-to-br from-accent-soft via-background to-background`}>
                    <div>
                      <BookIcon size={28} className="text-accent-ink" />
                      <h3 className="font-display mt-5 text-3xl leading-snug text-foreground sm:text-4xl">متابعة الحفظ والمراجعة</h3>
                      <p className="mt-3 max-w-lg text-base leading-[1.9] text-muted-foreground">
                        سجّل ما حفظه الطالب وما راجعه في لحظته، بتقسيم واضح يعرفه كل معلّم.
                      </p>
                    </div>
                    <div className="mt-8 grid gap-3 sm:grid-cols-3">
                      {[
                        { k: "حفظ جديد", d: "ما يحفظه الطالب اليوم", w: "w-3/4" },
                        { k: "الكبرى", d: "المراجعة بعد الحفظ مباشرة", w: "w-2/3" },
                        { k: "الصغرى", d: "ما بعد الكبرى من المحفوظ", w: "w-1/2" },
                      ].map((p) => (
                        <div key={p.k} className="rounded-2xl border border-border bg-surface p-4">
                          <p className="font-display text-2xl text-foreground">{p.k}</p>
                          <p className="mt-1 text-xs text-muted-foreground">{p.d}</p>
                          <div className="mt-4 h-1.5 overflow-hidden rounded-full bg-muted">
                            <div className={`h-full rounded-full bg-gradient-to-l from-secondary to-accent-ink ${p.w}`} />
                          </div>
                        </div>
                      ))}
                    </div>
                  </article>
                </Lift>
              </Reveal>

              <Reveal delay={0.08} className="lg:col-span-2">
                <Lift className="h-full">
                  <article className={`${card} h-full`}>
                    <CalendarIcon size={26} className="text-accent-ink" />
                    <h3 className="font-display mt-5 text-2xl text-foreground">الحضور والغياب</h3>
                    <p className="mt-2 text-sm leading-[1.9] text-muted-foreground">تسجيل بنقرة، وملخّص أسبوعي لكل طالب.</p>
                    <div className="mt-6 flex gap-2" aria-hidden>
                      {[1, 1, 1, 0, 1, 1, 1].map((v, i) => (
                        <span key={i} className={`h-7 flex-1 rounded-md ${v ? "bg-secondary" : "bg-muted"}`} />
                      ))}
                    </div>
                  </article>
                </Lift>
              </Reveal>

              <Reveal delay={0.16} className="lg:col-span-2">
                <Lift className="h-full">
                  <article className={`${card} h-full`}>
                    <SproutIcon size={26} className="text-accent-ink" />
                    <h3 className="font-display mt-5 text-2xl text-foreground">ورد الطالب</h3>
                    <p className="mt-2 text-sm leading-[1.9] text-muted-foreground">الطالب يسجّل ورده اليومي بنفسه ويتابع تقدّمه.</p>
                    <div className="mt-6 rounded-xl border border-border bg-surface px-4 py-3" aria-hidden>
                      <div className="flex items-center justify-between text-sm font-semibold text-foreground">
                        <span>ورد اليوم</span>
                        <span className="text-accent-ink">٢ من ٣</span>
                      </div>
                      <div className="mt-2.5 h-1.5 overflow-hidden rounded-full bg-muted">
                        <div className="h-full w-2/3 rounded-full bg-gradient-to-l from-secondary to-accent-ink" />
                      </div>
                    </div>
                  </article>
                </Lift>
              </Reveal>

              <Reveal className="lg:col-span-3">
                <Lift className="h-full">
                  <article className={`${card} h-full`}>
                    <div className="flex items-start justify-between gap-4">
                      <div>
                        <MailIcon size={26} className="text-accent-ink" />
                        <h3 className="font-display mt-5 text-2xl text-foreground">رسائل وإشعارات لأولياء الأمور</h3>
                        <p className="mt-2 max-w-sm text-sm leading-[1.9] text-muted-foreground">يصل وليّ الأمر ما يخص ابنه فور تسجيله.</p>
                      </div>
                      <BellIcon size={22} className="shrink-0 text-accent-ink" />
                    </div>
                    <div className="mt-6 space-y-2" aria-hidden>
                      <p className="w-4/5 rounded-2xl rounded-tr-sm bg-muted px-4 py-2.5 text-sm text-foreground">أتمّ يوسف حفظ صفحة اليوم.</p>
                      <p className="ms-auto w-3/5 rounded-2xl rounded-tl-sm bg-secondary px-4 py-2.5 text-sm font-semibold text-on-secondary">جزاكم الله خيراً.</p>
                    </div>
                  </article>
                </Lift>
              </Reveal>

              <Reveal delay={0.08} className="lg:col-span-3">
                <Lift className="h-full">
                  <article className={`${card} h-full`}>
                    <ChartIcon size={26} className="text-accent-ink" />
                    <h3 className="font-display mt-5 text-2xl text-foreground">تقارير الجامع</h3>
                    <p className="mt-2 max-w-sm text-sm leading-[1.9] text-muted-foreground">أرقام الأثر مجمّعة بلا جداول يدوية.</p>
                    <div className="mt-6 flex h-20 items-end gap-2" aria-hidden>
                      {[40, 62, 48, 80, 66, 94].map((h, i) => (
                        <span key={i} style={{ height: `${h}%` }} className="flex-1 rounded-t-md bg-gradient-to-t from-accent-ink to-secondary" />
                      ))}
                    </div>
                  </article>
                </Lift>
              </Reveal>

              <Reveal className="md:col-span-2 lg:col-span-6">
                <Lift>
                  <article className={`${card} flex flex-col gap-6 sm:flex-row sm:items-center sm:justify-between`}>
                    <div>
                      <StarIcon size={26} className="text-accent-ink" />
                      <h3 className="font-display mt-5 text-3xl text-foreground">لوحة الشرف</h3>
                      <p className="mt-2 max-w-md text-sm leading-[1.9] text-muted-foreground">تحفيز يومي يُبرز المجتهدين ويرفع همّة الحلقة كلها.</p>
                    </div>
                    <div className="flex items-end justify-center gap-3" aria-hidden>
                      {[
                        { h: "h-16", t: "٢" },
                        { h: "h-24", t: "١" },
                        { h: "h-12", t: "٣" },
                      ].map((p) => (
                        <span
                          key={p.t}
                          className={`font-display grid w-16 place-items-center rounded-t-xl bg-gradient-to-t from-accent-ink to-secondary text-2xl text-on-secondary ${p.h}`}
                        >
                          {p.t}
                        </span>
                      ))}
                    </div>
                  </article>
                </Lift>
              </Reveal>
            </div>
          </div>
        </section>

        {/* ————— كل المزايا (مجمّعة بالجمهور) ————— */}
        <section id="all-features" className="scroll-mt-20 bg-background py-24 sm:py-32">
          <div className="mx-auto max-w-7xl px-5 sm:px-8">
            <Reveal>
              <SectionHead eyebrow="كل المزايا" title="كل ما تفعله المنصة، جمهوراً بجمهور" />
            </Reveal>
            <div className="mt-14 space-y-14">
              {VISIBLE_GROUPS.map((group) => (
                <Reveal key={group.id}>
                  <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
                    <h3 className="font-display text-2xl leading-snug text-foreground sm:text-3xl">{group.title}</h3>
                    <p className="text-sm font-semibold text-accent-ink">{group.blurb}</p>
                  </div>
                  <ul className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-3 lg:gap-4">
                    {group.items.map((item) => (
                      <li
                        key={`${group.id}-${item.title}`}
                        className="flex gap-3 rounded-2xl border border-border bg-surface p-4"
                      >
                        <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-accent-soft text-accent-ink">
                          <item.icon size={18} />
                        </span>
                        <div className="min-w-0">
                          <p className="text-sm font-bold text-foreground">{item.title}</p>
                          <p className="mt-1 text-xs leading-[1.8] text-muted-foreground">{item.text}</p>
                        </div>
                      </li>
                    ))}
                  </ul>
                </Reveal>
              ))}
            </div>
          </div>
        </section>

        {/* ————— الأسئلة الشائعة ————— */}
        <section id="faq" className="scroll-mt-20 border-y border-border bg-surface py-24 sm:py-32">
          <div className="mx-auto max-w-3xl px-5 sm:px-8">
            <Reveal>
              <SectionHead eyebrow="الأسئلة الشائعة" title="أسئلة يطرحها الجميع" />
            </Reveal>
            <div className="mt-12 space-y-3">
              {VISIBLE_FAQ.map((f) => (
                <Reveal key={f.q}>
                  <details className="group rounded-2xl border border-border bg-background px-5 py-4">
                    <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-3 text-sm font-bold text-foreground focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring [&::-webkit-details-marker]:hidden">
                      {f.q}
                      <span aria-hidden className="text-xl leading-none text-accent-ink transition-transform duration-200 group-open:rotate-45">
                        +
                      </span>
                    </summary>
                    <p className="mt-3 text-sm leading-[1.9] text-muted-foreground">
                      {f.a}{" "}
                      {f.link && (
                        <Link href={f.link.href} className="font-bold text-accent-ink underline decoration-2 underline-offset-4">
                          {f.link.label}
                        </Link>
                      )}
                    </p>
                  </details>
                </Reveal>
              ))}
            </div>
          </div>
        </section>

        {/* ————— كيف تبدأ ————— */}
        <section id="how" className="scroll-mt-20 bg-background py-24 sm:py-32">
          <div className="mx-auto max-w-7xl px-5 sm:px-8">
            <Reveal>
              <SectionHead eyebrow="كيف تبدأ" title="ثلاث خطوات وتكون جاهزاً" />
            </Reveal>
            <ol className="mt-14 grid list-none gap-5 p-0 md:grid-cols-3">
              {STEPS.map((s, i) => (
                <li key={s.n}>
                  <Reveal delay={i * 0.1} className="h-full">
                    <div className="relative h-full overflow-hidden rounded-3xl border border-border bg-surface p-7 sm:p-8">
                      <span aria-hidden className="font-display absolute -left-2 -top-6 select-none text-[9rem] leading-none text-accent-soft">
                        {s.n}
                      </span>
                      <div className="relative">
                        <span className="grid h-11 w-11 place-items-center rounded-full bg-foreground font-display text-2xl text-background">{s.n}</span>
                        <h3 className="font-display mt-8 text-2xl leading-snug text-foreground">{s.title}</h3>
                        <p className="mt-3 text-base leading-[1.9] text-muted-foreground">{s.text}</p>
                      </div>
                    </div>
                  </Reveal>
                </li>
              ))}
            </ol>
          </div>
        </section>

        {/* ————— الدعوة الأخيرة ————— */}
        <section className="bg-background pb-20 sm:pb-28">
          <div className="mx-auto max-w-5xl px-4 sm:px-6">
            <Reveal>
              <div className="rounded-[2rem] border border-secondary/40 bg-accent-soft px-6 py-14 text-center sm:px-10 sm:py-20">
                <h2 className="font-display text-4xl leading-[1.35] text-foreground sm:text-6xl">ابدأ اليوم، وانظر حلقتك في مكان واحد</h2>
                <p className="mx-auto mt-5 max-w-xl text-lg leading-[1.9] text-muted-foreground">
                  التسجيل سريع، وبعده تضيف طلابك وتسجّل أول حضور.
                </p>
                <div className="mt-9 flex flex-col items-stretch justify-center gap-3 sm:flex-row sm:items-center">
                  <Link href="/signup" className={`${CTA_PRIMARY} lp-sheen`}>
                    أنا معلّم — ابدأ مجاناً
                  </Link>
                  <Link href="/login" className={CTA_GHOST}>
                    دخول المنصة
                  </Link>
                </div>
                <p className="mt-6 flex flex-wrap items-center justify-center gap-x-3.5 gap-y-1 text-sm text-muted-foreground">
                  <Link href="/student-join" className={LINK_TEXT}>
                    أنا طالب
                  </Link>
                  <span aria-hidden>•</span>
                  <Link href="/parent/login#how-to" className={LINK_TEXT}>
                    أنا وليّ أمر
                  </Link>
                  <span aria-hidden>•</span>
                  <SignupCta label="سجّل جامعك" arrow={false} className={LINK_TEXT} />
                </p>
              </div>
            </Reveal>
          </div>
        </section>
      </main>

      {/* ————— التذييل ————— */}
      <footer className="bg-sidebar">
        <div className="mx-auto flex max-w-7xl flex-col gap-10 px-5 py-14 sm:px-8 md:flex-row md:items-center md:justify-between">
          <div className="flex items-center gap-3">
            <div>
              <AtharWordmark title="أثر" className="h-9 w-auto text-white" />
              <p className="mt-1.5 text-xs text-secondary">منصة المعلّم لحلقات الجامع</p>
            </div>
          </div>
          <nav aria-label="روابط التذييل" className="flex flex-wrap gap-x-7 gap-y-1 text-sm font-semibold text-secondary">
            {[
              { href: "/privacy", label: "سياسة الخصوصية" },
              { href: "/login", label: "دخول" },
              { href: "/register-mosque", label: "تسجيل جامع" },
              { href: "/signup", label: "حساب معلّم" },
              { href: "/mosque-login", label: "دخول مدير الجامع" },
              { href: "/student-join", label: "أنا طالب" },
              { href: "/parent/login#how-to", label: "أنا ولي أمر" },
            ].map((l) => (
              <Link key={l.href} href={l.href} className="inline-flex min-h-11 items-center hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-secondary">
                {l.label}
              </Link>
            ))}
          </nav>
        </div>
        <div className="border-t border-white/10 py-6 text-center text-xs text-secondary/80">© أثر — جميع الحقوق محفوظة</div>
      </footer>
    </LandingMotion>
  );
}
