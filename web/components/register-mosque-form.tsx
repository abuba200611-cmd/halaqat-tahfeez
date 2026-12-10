"use client";

import { useCallback, useEffect, useId, useRef, useState } from "react";
import Link from "next/link";
import {
  AuthCard,
  AuthShell,
  authError,
  authField,
  authH1,
  authLabel,
  authLinkBlock,
  authMuted,
  authPrimaryLink,
} from "./auth-shell";
import { BrandLockup } from "./brand";
import {
  BuildingIcon,
  CheckCircleIcon,
  CheckIcon,
  ChevronLeftIcon,
  ClipboardIcon,
  LockIcon,
  TrashIcon,
  UploadIcon,
  UserIcon,
} from "./icons";
import { PrivacyConsentField } from "./privacy-consent-field";
import { PRIVACY_CONSENT_REQUIRED_MESSAGE } from "@/lib/privacy-consent-shared";
import { latinInputProps, PasswordHint, UsernameHint, useLatinUsername } from "./latin-hint";
import { resizeImageForUpload } from "@/lib/client-image-resize";
import { checkLogoFile, LOGO_ACCEPT, LOGO_CLIENT_DIMENSION, LOGO_HELPER_TEXT } from "@/lib/mosque-logo";
import {
  LAST_STEP,
  stepOfField,
  validateStep,
  WIZARD_STEPS,
  type WizardField,
  type WizardForm,
} from "@/lib/mosque-registration-steps";

/*
  معالج «تسجيل جامع» العام بأربع خطوات. تحقق العميل مرآة لتحقق الخادم (نفس
  parseMosqueRegistrationBody عبر lib/mosque-registration-steps.ts) لرسائل فورية فقط؛
  الخادم هو الحَكَم دائماً. الإرسال ينشئ طلباً معلّقاً بانتظار موافقة المطوّر — لا حساب
  يُنشأ هنا. الشعار اختياري ويسافر مع الطلب (multipart).
*/

const invalidClass = "border-destructive";

const EMPTY: WizardForm = {
  mosqueName: "",
  city: "",
  applicantName: "",
  phone: "",
  email: "",
  username: "",
  password: "",
  confirmPassword: "",
};

const STEP_ICONS = [BuildingIcon, UserIcon, LockIcon, ClipboardIcon];

const STEP_INTROS = [
  "عرّفنا بالجامع الذي ترغب بتسجيله.",
  "من سيتواصل معنا بخصوص هذا الطلب؟",
  "اختر بيانات الدخول التي ستستخدمها بعد الموافقة على الطلب.",
  "راجع بياناتك ثم أرسل الطلب.",
];

const ARABIC_DIGITS = ["٠", "١", "٢", "٣", "٤", "٥", "٦", "٧", "٨", "٩"];
const arabicNumber = (n: number) => String(n).replace(/\d/g, (d) => ARABIC_DIGITS[Number(d)]);

export function RegisterMosqueForm() {
  const uid = useId();
  const [form, setForm] = useState<WizardForm>(EMPTY);
  const [step, setStep] = useState(0);
  // الملف المصغَّر مع عنوان معاينته المؤقت (blob:) — يُحرَّر عند الاستبدال/الإزالة/الإغلاق
  const [logoState, setLogoState] = useState<{ file: File; url: string } | null>(null);
  const logo = logoState?.file ?? null;
  const logoPreview = logoState?.url ?? null;
  const [error, setError] = useState<string | null>(null);
  const [badField, setBadField] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [privacyConsent, setPrivacyConsent] = useState(false);
  const usernameHint = useLatinUsername();
  const emailHint = useLatinUsername();

  const wizardRef = useRef<HTMLDivElement>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const logoInputRef = useRef<HTMLInputElement>(null);
  // الحقل المطلوب تركيزه بعد تغيّر الخطوة (أول حقل غير صالح)، أو null لتركيز عنوان الخطوة
  const focusField = useRef<string | null>(null);
  const firstRender = useRef(true);

  const fieldId = useCallback((name: string) => `${uid}-${name}`, [uid]);

  const logoUrlRef = useRef<string | null>(null);
  useEffect(() => () => {
    if (logoUrlRef.current) URL.revokeObjectURL(logoUrlRef.current);
  }, []);

  /** يستبدل الشعار (أو يزيله بـnull) ويحرّر عنوان المعاينة السابق */
  function replaceLogo(file: File | null) {
    if (logoUrlRef.current) URL.revokeObjectURL(logoUrlRef.current);
    const url = file ? URL.createObjectURL(file) : null;
    logoUrlRef.current = url;
    setLogoState(file && url ? { file, url } : null);
  }

  // عند تغيّر الخطوة: تمرير لأعلى المعالج، وتركيز أول حقل غير صالح أو عنوان الخطوة لقارئ الشاشة
  useEffect(() => {
    if (firstRender.current) {
      firstRender.current = false;
      return;
    }
    wizardRef.current?.scrollIntoView({ block: "start" });
    const target = focusField.current ? document.getElementById(focusField.current) : null;
    focusField.current = null;
    (target ?? headingRef.current)?.focus({ preventScroll: true });
  }, [step]);

  const set = (key: WizardField) => (e: React.ChangeEvent<HTMLInputElement>) => {
    const value = e.target.value;
    setForm((f) => ({ ...f, [key]: value }));
  };

  const setLatin = (key: "username" | "email", hint: { clean: (raw: string) => string }) => (e: React.ChangeEvent<HTMLInputElement>) => {
    const value = hint.clean(e.target.value);
    setForm((f) => ({ ...f, [key]: value }));
  };

  /** ينتقل لخطوة ويركّز حقلاً اختيارياً؛ داخل الخطوة نفسها لا يعمل الـeffect فنركّز يدوياً */
  const goTo = useCallback(
    (target: number, field?: string) => {
      if (target === step) {
        if (field) document.getElementById(fieldId(field))?.focus();
        return;
      }
      focusField.current = field ? fieldId(field) : null;
      setStep(target);
    },
    [step, fieldId],
  );

  function fail(message: string, field: string, targetStep: number) {
    setError(message);
    setBadField(field);
    goTo(targetStep, field);
  }

  function next() {
    setError(null);
    setBadField(null);
    const checked = validateStep(form, step);
    if (!checked.ok) {
      fail(checked.error, checked.field, step);
      return;
    }
    goTo(Math.min(step + 1, LAST_STEP));
  }

  function jump(target: number) {
    setError(null);
    setBadField(null);
    goTo(Math.max(0, Math.min(target, LAST_STEP)));
  }

  async function onPickLogo(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    setError(null);
    setBadField(null);
    const invalid = checkLogoFile(file);
    if (invalid) {
      setError(invalid);
      setBadField("logo");
      return;
    }
    // تصغير بالمتصفح ليصل الطلب تحت حد المنصة؛ الخادم يعيد الترميز ويتحقق من جديد
    replaceLogo(await resizeImageForUpload(file, LOGO_CLIENT_DIMENSION).catch(() => file));
  }

  async function submit() {
    setError(null);
    setBadField(null);
    // كل الحقول من جديد: عند أي خطأ نرجع للخطوة صاحبته
    const checked = validateStep(form, LAST_STEP);
    if (!checked.ok) {
      fail(checked.error, checked.field, stepOfField(checked.field));
      return;
    }
    if (!privacyConsent) {
      setError(PRIVACY_CONSENT_REQUIRED_MESSAGE);
      setBadField("privacyConsent");
      return;
    }
    setBusy(true);
    try {
      const body = new FormData();
      for (const [key, value] of Object.entries(form)) body.append(key, value);
      body.append("privacyConsent", "true");
      if (logo) body.append("logo", logo);
      const res = await fetch("/api/register-mosque", { method: "POST", body });
      const data = (await res.json().catch(() => ({}))) as { error?: string; field?: string };
      if (!res.ok) {
        setError(data.error ?? "تعذّر إرسال الطلب");
        setBadField(data.field ?? null);
        // خطأ خادمي بحقل معيّن: نعود لخطوته ونركّز عليه (الشعار بالخطوة الأولى)
        if (data.field === "logo") goTo(0, "logo");
        else if (data.field && data.field !== "privacyConsent") goTo(stepOfField(data.field), data.field);
        return;
      }
      setDone(true);
    } catch {
      setError("تعذّر الاتصال بالخادم");
    } finally {
      setBusy(false);
    }
  }

  function onFormSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (step < LAST_STEP) next();
    else void submit();
  }

  if (done) {
    return (
      <AuthShell>
        <div className="mb-4 flex justify-center">
          <BrandLockup tone="onLight" href="/welcome" />
        </div>
        <AuthCard>
          <div className="text-center">
            <CheckCircleIcon size={44} className="mx-auto text-accent-ink" />
            <h1 className={`${authH1} mt-4`}>وصلنا طلبك</h1>
            <p className={`mt-3 ${authMuted}`}>
              طلب تسجيل جامعك قيد المراجعة. سنراجعه وتتمكن من الدخول بعد الموافقة عليه باسم المستخدم وكلمة المرور اللذين اخترتهما.
            </p>
            <Link href="/mosque-login" className={`${authPrimaryLink} mt-6`}>
              صفحة دخول مدير الجامع
            </Link>
            <Link href="/welcome" className={`${authLinkBlock} mt-2 w-full justify-center text-muted-foreground`}>
              العودة للواجهة
            </Link>
          </div>
        </AuthCard>
      </AuthShell>
    );
  }

  const cls = (name: string, extra = "") => `${authField} ${badField === name ? invalidClass : ""} ${extra}`;
  const progress = ((step + 1) / WIZARD_STEPS.length) * 100;
  const current = WIZARD_STEPS[step];
  /** خصائص الحقل المشتركة: ربط التسمية والمساعدة والخطأ */
  const aria = (name: string, hasHelp = true) => ({
    id: fieldId(name),
    "aria-invalid": badField === name ? true : undefined,
    "aria-describedby": hasHelp ? `${fieldId(name)}-help` : undefined,
  });

  return (
    <AuthShell wide>
      <div className="mb-4 flex justify-center">
        <BrandLockup tone="onLight" href="/welcome" />
      </div>
      <h1 className={`${authH1} mb-1`}>تسجيل جامع</h1>
      <p className={`mb-5 text-center ${authMuted}`}>
        أرسل طلب تسجيل جامعك، وبعد مراجعته والموافقة عليه تدخل بحساب مدير الجامع.
      </p>

      <div ref={wizardRef} className="scroll-mt-4 space-y-4">
        {/* بطاقة التقدّم */}
        <div className="rounded-3xl border border-border bg-surface p-5 shadow-sm sm:p-6">
          <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
            <p className="text-base font-bold text-foreground">
              الخطوة {arabicNumber(step + 1)} من {arabicNumber(WIZARD_STEPS.length)} — {current.title}
            </p>
            <p className="text-xs text-muted-foreground">لن يستغرق التسجيل أكثر من دقيقتين</p>
          </div>

          <div
            role="progressbar"
            aria-label="تقدّم التسجيل"
            aria-valuemin={1}
            aria-valuemax={WIZARD_STEPS.length}
            aria-valuenow={step + 1}
            aria-valuetext={`الخطوة ${arabicNumber(step + 1)} من ${arabicNumber(WIZARD_STEPS.length)}`}
            className="mt-3 h-1.5 overflow-hidden rounded-full bg-muted"
          >
            <div className="h-full rounded-full bg-primary transition-[width] duration-300 motion-reduce:transition-none" style={{ width: `${progress}%` }} />
          </div>

          <ol className="mt-4 grid grid-cols-4 gap-1">
            {WIZARD_STEPS.map((s, i) => {
              const Icon = STEP_ICONS[i];
              const isCurrent = i === step;
              const isDone = i < step;
              const circle = isCurrent
                ? "border-primary bg-primary text-on-primary"
                : isDone
                  ? "border-accent-ink bg-accent-soft text-accent-ink"
                  : "border-border-strong bg-surface text-muted-foreground";
              const inner = isDone ? <CheckIcon size={20} /> : <Icon size={20} />;
              return (
                <li key={s.id} className="flex flex-col items-center gap-1.5 text-center" aria-current={isCurrent ? "step" : undefined}>
                  {isDone ? (
                    <button
                      type="button"
                      onClick={() => jump(i)}
                      aria-label={`العودة إلى الخطوة ${arabicNumber(i + 1)}: ${s.title}`}
                      className={`flex h-11 w-11 cursor-pointer items-center justify-center rounded-full border-2 transition-colors duration-200 hover:bg-accent-soft/70 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring ${circle}`}
                    >
                      {inner}
                    </button>
                  ) : (
                    <span className={`flex h-11 w-11 items-center justify-center rounded-full border-2 ${circle}`}>{inner}</span>
                  )}
                  <span className={`text-xs leading-tight ${isCurrent ? "font-bold text-foreground" : "text-muted-foreground"}`}>
                    {s.title}
                    <span className="sr-only">{isDone ? " — مكتملة" : isCurrent ? " — الخطوة الحالية" : ""}</span>
                  </span>
                </li>
              );
            })}
          </ol>
        </div>

        {/* بطاقة المحتوى */}
        <AuthCard>
          <form onSubmit={onFormSubmit} noValidate>
            <h2 ref={headingRef} tabIndex={-1} className="text-lg font-bold text-foreground outline-none">
              {current.title}
            </h2>
            <p className={`mt-1 mb-5 ${authMuted}`}>{STEP_INTROS[step]}</p>

            {step === 0 && (
              <div className="grid gap-4 sm:grid-cols-2">
                <Field id={fieldId("mosqueName")} label="اسم الجامع" required>
                  <input {...aria("mosqueName", false)} value={form.mosqueName} onChange={set("mosqueName")} required aria-required="true" maxLength={100} className={cls("mosqueName")} autoComplete="organization" />
                </Field>
                <Field id={fieldId("city")} label="المدينة أو الحي (اختياري)">
                  <input {...aria("city", false)} value={form.city} onChange={set("city")} maxLength={60} className={cls("city")} />
                </Field>
                <div className="sm:col-span-2">
                  <span id={`${uid}-logo-label`} className={authLabel}>
                    شعار الجامع (اختياري)
                  </span>
                  <div className="mt-1.5 flex flex-wrap items-center gap-4 rounded-xl border border-dashed border-border-strong p-3">
                    {logoPreview ? (
                      // eslint-disable-next-line @next/next/no-img-element -- معاينة محلية blob:
                      <img src={logoPreview} alt="معاينة شعار الجامع" className="h-16 w-16 shrink-0 rounded-full border border-border bg-surface object-cover" />
                    ) : (
                      <span aria-hidden="true" className="flex h-16 w-16 shrink-0 items-center justify-center rounded-full bg-muted text-muted-foreground">
                        <BuildingIcon size={28} />
                      </span>
                    )}
                    <div className="min-w-0 flex-1">
                      <input
                        ref={logoInputRef}
                        id={fieldId("logo")}
                        type="file"
                        accept={LOGO_ACCEPT}
                        onChange={onPickLogo}
                        aria-labelledby={`${uid}-logo-label`}
                        aria-describedby={`${fieldId("logo")}-help`}
                        className="sr-only"
                        tabIndex={-1}
                      />
                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          onClick={() => logoInputRef.current?.click()}
                          aria-describedby={`${fieldId("logo")}-help`}
                          className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-xl border border-border bg-surface px-4 text-sm font-semibold text-foreground transition-colors duration-200 hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                        >
                          <UploadIcon size={18} />
                          {logo ? "تغيير الشعار" : "رفع شعار"}
                        </button>
                        {logo && (
                          <button
                            type="button"
                            onClick={() => replaceLogo(null)}
                            className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-xl px-3 text-sm font-semibold text-destructive transition-colors duration-200 hover:bg-destructive-soft focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                          >
                            <TrashIcon size={18} />
                            إزالة
                          </button>
                        )}
                      </div>
                      <p id={`${fieldId("logo")}-help`} className="mt-1.5 text-xs text-muted-foreground">
                        {LOGO_HELPER_TEXT}
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {step === 1 && (
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="sm:col-span-2">
                  <Field id={fieldId("applicantName")} label="اسم مقدّم الطلب" required>
                    <input {...aria("applicantName", false)} value={form.applicantName} onChange={set("applicantName")} required aria-required="true" maxLength={80} className={cls("applicantName")} autoComplete="name" />
                  </Field>
                </div>
                <Field id={fieldId("phone")} label="رقم الجوال" required help="مع رمز الدولة، مثال: +966 5X XXX XXXX">
                  <input {...aria("phone")} value={form.phone} onChange={set("phone")} required aria-required="true" inputMode="tel" dir="ltr" autoComplete="tel" placeholder="+966 5X XXX XXXX" className={cls("phone", "text-left")} />
                </Field>
                <Field id={fieldId("email")} label="البريد الإلكتروني" required help="نرسل عليه قرار المراجعة.">
                  <input {...aria("email")} value={form.email} onChange={setLatin("email", emailHint)} required aria-required="true" type="email" autoComplete="email" {...latinInputProps} className={cls("email", "text-left")} />
                  <UsernameHint show={emailHint.stripped} />
                </Field>
              </div>
            )}

            {step === 2 && (
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="sm:col-span-2">
                  <Field id={fieldId("username")} label="اسم المستخدم للدخول" required help="حروف لاتينية صغيرة وأرقام و ._- فقط (٣ إلى ٤٠).">
                    <input {...aria("username")} value={form.username} onChange={setLatin("username", usernameHint)} required aria-required="true" autoComplete="username" {...latinInputProps} className={cls("username", "text-left")} />
                    <UsernameHint show={usernameHint.stripped} />
                  </Field>
                </div>
                <Field id={fieldId("password")} label="كلمة المرور" required help="٨ أحرف فأكثر.">
                  <input {...aria("password")} value={form.password} onChange={set("password")} required aria-required="true" type="password" autoComplete="new-password" {...latinInputProps} className={cls("password", "text-left")} />
                  <PasswordHint value={form.password} />
                </Field>
                <Field id={fieldId("confirmPassword")} label="تأكيد كلمة المرور" required>
                  <input {...aria("confirmPassword", false)} value={form.confirmPassword} onChange={set("confirmPassword")} required aria-required="true" type="password" autoComplete="new-password" {...latinInputProps} className={cls("confirmPassword", "text-left")} />
                  <PasswordHint value={form.confirmPassword} />
                </Field>
              </div>
            )}

            {step === LAST_STEP && (
              <div className="space-y-4">
                <ReviewGroup title="بيانات الجامع" onEdit={() => jump(0)}>
                  <ReviewRow label="اسم الجامع" value={form.mosqueName.trim()} />
                  <ReviewRow label="المدينة أو الحي" value={form.city.trim() || "—"} />
                  <div className="flex items-center justify-between gap-3 py-1.5 text-sm">
                    <dt className="text-muted-foreground">شعار الجامع</dt>
                    <dd className="font-medium text-foreground">
                      {logoPreview ? (
                        // eslint-disable-next-line @next/next/no-img-element -- معاينة محلية blob:
                        <img src={logoPreview} alt="شعار الجامع" className="h-10 w-10 rounded-full border border-border object-cover" />
                      ) : (
                        "بدون شعار"
                      )}
                    </dd>
                  </div>
                </ReviewGroup>
                <ReviewGroup title="مقدّم الطلب" onEdit={() => jump(1)}>
                  <ReviewRow label="الاسم" value={form.applicantName.trim()} />
                  <ReviewRow label="رقم الجوال" value={form.phone.trim()} ltr />
                  <ReviewRow label="البريد الإلكتروني" value={form.email.trim()} ltr />
                </ReviewGroup>
                <ReviewGroup title="حساب الدخول" onEdit={() => jump(2)}>
                  <ReviewRow label="اسم المستخدم" value={form.username.trim()} ltr />
                  <ReviewRow label="كلمة المرور" value="تم تعيينها" />
                </ReviewGroup>

                <PrivacyConsentField checked={privacyConsent} onChange={setPrivacyConsent} invalid={badField === "privacyConsent"} />
              </div>
            )}

            {/* منطقة حيّة للأخطاء: role=alert تعلن النص عند ظهوره */}
            <div role="alert" className="mt-4 empty:hidden">
              {error && <p className={authError}>{error}</p>}
            </div>

            <div className="mt-6 flex items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => jump(step - 1)}
                disabled={step === 0 || busy}
                className="inline-flex min-h-12 min-w-28 cursor-pointer items-center justify-center gap-2 rounded-xl border border-border bg-surface px-5 text-base font-semibold text-foreground transition-colors duration-200 hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:cursor-not-allowed disabled:opacity-50"
              >
                <ChevronLeftIcon size={18} className="rotate-180" />
                السابق
              </button>
              {step < LAST_STEP ? (
                <button
                  type="submit"
                  className="inline-flex min-h-12 min-w-28 cursor-pointer items-center justify-center gap-2 rounded-xl bg-primary px-6 text-base font-bold text-on-primary transition-colors duration-200 hover:bg-primary-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                >
                  التالي
                  <ChevronLeftIcon size={18} />
                </button>
              ) : (
                <button
                  type="submit"
                  disabled={busy}
                  className="inline-flex min-h-12 min-w-36 cursor-pointer items-center justify-center rounded-xl bg-primary px-6 text-base font-bold text-on-primary transition-colors duration-200 hover:bg-primary-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {busy ? "لحظة…" : "إرسال الطلب"}
                </button>
              )}
            </div>
          </form>

          <div className="mt-4 space-y-0.5 text-center text-sm leading-relaxed text-muted-foreground">
            <p>
              عندك حساب مدير جامع؟{" "}
              <Link href="/mosque-login" className={authLinkBlock}>
                سجّل دخولك
              </Link>
            </p>
            <p>
              أنت معلّم؟{" "}
              <Link href="/signup" className={authLinkBlock}>
                أنشئ حساب معلّم
              </Link>
            </p>
          </div>
        </AuthCard>

        {/* إعلان تغيّر الخطوة لقارئ الشاشة */}
        <p className="sr-only" role="status" aria-live="polite">
          الخطوة {arabicNumber(step + 1)} من {arabicNumber(WIZARD_STEPS.length)}: {current.title}
        </p>
      </div>
    </AuthShell>
  );
}

function Field({
  id,
  label,
  required = false,
  help,
  children,
}: {
  id: string;
  label: string;
  required?: boolean;
  help?: string;
  children: React.ReactNode;
}) {
  return (
    <div>
      <label htmlFor={id} className={authLabel}>
        {label}
        {required && (
          <span aria-hidden="true" className="ms-1 text-destructive">
            *
          </span>
        )}
      </label>
      {children}
      {help && (
        <p id={`${id}-help`} className="mt-1 text-xs leading-relaxed text-muted-foreground">
          {help}
        </p>
      )}
    </div>
  );
}

function ReviewGroup({ title, onEdit, children }: { title: string; onEdit: () => void; children: React.ReactNode }) {
  return (
    <section className="rounded-2xl border border-border bg-background/60 px-4 py-3">
      <div className="flex items-center justify-between gap-3">
        <h3 className="text-sm font-bold text-foreground">{title}</h3>
        <button
          type="button"
          onClick={onEdit}
          aria-label={`تعديل ${title}`}
          className="inline-flex min-h-11 cursor-pointer items-center rounded-lg px-2 text-sm font-semibold text-accent-ink hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
        >
          تعديل
        </button>
      </div>
      <dl className="divide-y divide-border">{children}</dl>
    </section>
  );
}

function ReviewRow({ label, value, ltr = false }: { label: string; value: string; ltr?: boolean }) {
  return (
    <div className="flex items-center justify-between gap-3 py-1.5 text-sm">
      <dt className="shrink-0 text-muted-foreground">{label}</dt>
      <dd className={`min-w-0 break-words font-medium text-foreground ${ltr ? "text-left" : ""}`} dir={ltr ? "ltr" : undefined}>
        {value}
      </dd>
    </div>
  );
}
