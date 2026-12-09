"use client";

import { useState } from "react";
import Link from "next/link";
import {
  AuthCard,
  AuthShell,
  authError,
  authField,
  authH1,
  authLabel,
  authLink,
  authLinkBlock,
  authMuted,
  authPrimary,
  authPrimaryLink,
} from "./auth-shell";
import { BrandLockup } from "./brand";
import { CheckCircleIcon } from "./icons";
import { Button } from "./ui";
import { parseMosqueRegistrationBody } from "@/lib/mosque-registration";
import { PrivacyConsentField } from "./privacy-consent-field";
import { PRIVACY_CONSENT_REQUIRED_MESSAGE } from "@/lib/privacy-consent-shared";
import { latinInputProps, PasswordHint, UsernameHint, useLatinUsername } from "./latin-hint";

/*
  نموذج «تسجيل جامع» العام. تحقق العميل مرآة لتحقق الخادم (نفس
  parseMosqueRegistrationBody) لرسائل فورية فقط؛ الخادم هو الحَكَم دائماً.
  الإرسال ينشئ طلباً معلّقاً بانتظار موافقة المطوّر — لا حساب يُنشأ هنا.
*/

const fieldClass = authField;
const invalidClass = "border-destructive";

type Form = {
  mosqueName: string;
  city: string;
  applicantName: string;
  phone: string;
  email: string;
  username: string;
  password: string;
  confirmPassword: string;
};

const EMPTY: Form = {
  mosqueName: "",
  city: "",
  applicantName: "",
  phone: "",
  email: "",
  username: "",
  password: "",
  confirmPassword: "",
};

export function RegisterMosqueForm() {
  const [form, setForm] = useState<Form>(EMPTY);
  const [error, setError] = useState<string | null>(null);
  const [badField, setBadField] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [privacyConsent, setPrivacyConsent] = useState(false);
  const usernameHint = useLatinUsername();
  const emailHint = useLatinUsername();

  const set = (key: keyof Form) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setForm((f) => ({ ...f, [key]: e.target.value }));

  const setLatin = (key: "username" | "email", hint: { clean: (raw: string) => string }) => (e: React.ChangeEvent<HTMLInputElement>) => {
    const value = hint.clean(e.target.value);
    setForm((f) => ({ ...f, [key]: value }));
  };

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    setBadField(null);
    if (!privacyConsent) {
      setError(PRIVACY_CONSENT_REQUIRED_MESSAGE);
      setBadField("privacyConsent");
      return;
    }
    const checked = parseMosqueRegistrationBody(form);
    if (!checked.ok) {
      setError(checked.error);
      setBadField(checked.field === "confirm" ? "confirmPassword" : checked.field);
      return;
    }
    setBusy(true);
    try {
      const res = await fetch("/api/register-mosque", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...form, privacyConsent }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string; field?: string };
      if (!res.ok) {
        setError(data.error ?? "تعذّر إرسال الطلب");
        setBadField(data.field ?? null);
        return;
      }
      setDone(true);
    } catch {
      setError("تعذّر الاتصال بالخادم");
    } finally {
      setBusy(false);
    }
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

  const cls = (name: string) => `${fieldClass} ${badField === name ? invalidClass : ""}`;

  return (
    <AuthShell>
      <div className="mb-4 flex justify-center">
        <BrandLockup tone="onLight" href="/welcome" />
      </div>
      <h1 className={`${authH1} mb-1`}>تسجيل جامع</h1>
      <p className={`mb-6 text-center ${authMuted}`}>
        أرسل طلب تسجيل جامعك، وبعد مراجعته والموافقة عليه تدخل بحساب مدير الجامع.
      </p>

      <AuthCard>
        <form onSubmit={submit} noValidate className="space-y-4">
          <Field label="اسم الجامع">
            <input value={form.mosqueName} onChange={set("mosqueName")} required maxLength={100} className={cls("mosqueName")} autoComplete="organization" />
          </Field>
          <Field label="المدينة أو الحي (اختياري)">
            <input value={form.city} onChange={set("city")} maxLength={60} className={cls("city")} />
          </Field>
          <Field label="اسم مقدّم الطلب">
            <input value={form.applicantName} onChange={set("applicantName")} required maxLength={80} className={cls("applicantName")} autoComplete="name" />
          </Field>
          <Field label="رقم الجوال">
            <input value={form.phone} onChange={set("phone")} required inputMode="tel" dir="ltr" autoComplete="tel" className={`${cls("phone")} text-left`} />
          </Field>
          <Field label="البريد الإلكتروني">
            <input value={form.email} onChange={setLatin("email", emailHint)} required type="email" autoComplete="email" {...latinInputProps} className={`${cls("email")} text-left`} />
            <UsernameHint show={emailHint.stripped} />
          </Field>
          <Field label="اسم المستخدم للدخول (حروف لاتينية وأرقام)">
            <input value={form.username} onChange={setLatin("username", usernameHint)} required autoComplete="username" {...latinInputProps} className={`${cls("username")} text-left`} />
            <UsernameHint show={usernameHint.stripped} />
          </Field>
          <Field label="كلمة المرور (٨ أحرف فأكثر)">
            <input value={form.password} onChange={set("password")} required type="password" autoComplete="new-password" {...latinInputProps} className={`${cls("password")} text-left`} />
            <PasswordHint value={form.password} />
          </Field>
          <Field label="تأكيد كلمة المرور">
            <input value={form.confirmPassword} onChange={set("confirmPassword")} required type="password" autoComplete="new-password" {...latinInputProps} className={`${cls("confirmPassword")} text-left`} />
            <PasswordHint value={form.confirmPassword} />
          </Field>
          <PrivacyConsentField checked={privacyConsent} onChange={setPrivacyConsent} invalid={badField === "privacyConsent"} />

          {error && (
            <p role="alert" className={authError}>
              {error}
            </p>
          )}

          <Button type="submit" disabled={busy} className={authPrimary}>
            {busy ? "لحظة…" : "إرسال الطلب"}
          </Button>
        </form>

        <div className="mt-4 space-y-0.5 text-center text-sm leading-relaxed text-muted-foreground">
          <p>
            عندك حساب مدير جامع؟{" "}
            <Link href="/mosque-login" className={authLink}>
              سجّل دخولك
            </Link>
          </p>
          <p>
            أنت معلّم؟{" "}
            <Link href="/signup" className={authLink}>
              أنشئ حساب معلّم
            </Link>
          </p>
        </div>
      </AuthCard>
    </AuthShell>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className={authLabel}>{label}</span>
      {children}
    </label>
  );
}
