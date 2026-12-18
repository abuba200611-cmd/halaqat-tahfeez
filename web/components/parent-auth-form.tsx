"use client";

import { useState } from "react";
import { SurfaceCard } from "@/components/ds";
import { Button } from "@/components/ui";
import { latinInputProps, PasswordHint, UsernameHint, useLatinUsername } from "@/components/latin-hint";
import { useParentSession, type ParentSession } from "./parent-shell";
import { PrivacyConsentField } from "./privacy-consent-field";
import { PRIVACY_CONSENT_REQUIRED_MESSAGE } from "@/lib/privacy-consent-shared";

/**
 * نموذج دخول/إنشاء حساب ولي الأمر (STEP 61) — مشترك بين /parent/login
 * و/parent/join. بعد النجاح يحدّث سياق الجلسة ويستدعي onDone.
 * initialEmail تعبئة مسبقة فقط (من مبدّل الأدوار M5).
 */
export function ParentAuthForm({
  initialMode = "login",
  initialEmail = "",
  onDone,
}: {
  initialMode?: "login" | "register";
  initialEmail?: string;
  onDone?: (parent: ParentSession) => void;
}) {
  const { setParent } = useParentSession();
  const [mode, setMode] = useState<"login" | "register">(initialMode);
  const [name, setName] = useState("");
  const [email, setEmail] = useState(initialEmail);
  const emailHint = useLatinUsername();
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [noAccount, setNoAccount] = useState(false);
  const [privacyConsent, setPrivacyConsent] = useState(false);
  // 009: حساب أنشأه المشرف يطلب الإقرار عند أول دخول (409 consent_required) ثم يُعاد الطلب
  const [consentNeeded, setConsentNeeded] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if ((mode === "register" || consentNeeded) && !privacyConsent) {
      setError(PRIVACY_CONSENT_REQUIRED_MESSAGE);
      return;
    }
    setBusy(true);
    setError(null);
    setNoAccount(false);
    try {
      const res = await fetch(mode === "login" ? "/api/parent-auth/login" : "/api/parent-auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(
          mode === "login"
            ? { identifier: email, password, ...(consentNeeded ? { privacyConsent } : {}) }
            : { name, email, password, privacyConsent },
        ),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string; parent?: ParentSession; code?: string };
      if (res.status === 409 && data.code === "consent_required") {
        setConsentNeeded(true);
        setError(data.error ?? PRIVACY_CONSENT_REQUIRED_MESSAGE);
        return;
      }
      if (!res.ok || !data.parent) {
        setError(data.error ?? "تعذّر إكمال الطلب");
        setNoAccount(data.code === "no_account");
        return;
      }
      setParent(data.parent);
      onDone?.(data.parent);
    } catch {
      setError("تعذّر الاتصال بالخادم");
    } finally {
      setBusy(false);
    }
  }

  const input =
    "block min-h-12 w-full rounded-xl border border-border-strong bg-surface px-3 text-base text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring";
  const label = "block text-sm font-medium text-foreground";

  return (
    <SurfaceCard padding="md" className="p-5">
    <form onSubmit={submit} className="space-y-4">
      <div className="flex gap-1 rounded-xl bg-muted p-1 text-sm font-semibold">
        {(["login", "register"] as const).map((m) => (
          <button
            key={m}
            type="button"
            onClick={() => {
              setMode(m);
              setError(null);
              setConsentNeeded(false);
            }}
            className={`min-h-11 flex-1 cursor-pointer rounded-lg transition-colors duration-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring ${
              mode === m ? "bg-surface text-accent-ink shadow-sm" : "text-muted-foreground"
            }`}
          >
            {m === "login" ? "تسجيل الدخول" : "حساب جديد"}
          </button>
        ))}
      </div>

      {mode === "register" && (
        <label className={label}>
          الاسم
          <input value={name} onChange={(e) => setName(e.target.value)} required maxLength={80} className={`${input} mt-1.5`} />
        </label>
      )}
      <label className={label}>
        {mode === "login" ? "البريد الإلكتروني أو اسم الدخول" : "البريد الإلكتروني"}
        <input
          type={mode === "login" ? "text" : "email"}
          autoComplete={mode === "login" ? "username" : "email"}
          value={email}
          onChange={(e) => setEmail(emailHint.clean(e.target.value))}
          required
          {...latinInputProps}
          className={`${input} mt-1.5 text-left`}
        />
        <UsernameHint show={emailHint.stripped} tone="onLight" />
      </label>
      <label className={label}>
        كلمة المرور {mode === "register" && <span className="text-xs font-normal text-muted-foreground">(٨ أحرف على الأقل)</span>}
        <input
          type="password"
          autoComplete={mode === "login" ? "current-password" : "new-password"}
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          required
          minLength={mode === "register" ? 8 : undefined}
          {...latinInputProps}
          className={`${input} mt-1.5 text-left`}
        />
        <PasswordHint value={password} tone="onLight" />
      </label>

      {(mode === "register" || consentNeeded) && (
        <PrivacyConsentField tone="onLight" checked={privacyConsent} onChange={setPrivacyConsent} />
      )}

      {error && (
        <p role="alert" className="rounded-xl bg-destructive-soft px-3 py-2.5 text-sm leading-relaxed text-destructive">
          {error}
        </p>
      )}
      {noAccount && (
        <Button
          type="button"
          variant="ghost"
          onClick={() => {
            setMode("register");
            setError(null);
            setNoAccount(false);
          }}
          className="min-h-11 w-full rounded-xl font-semibold text-accent-ink"
        >
          أنشئ حساباً جديداً
        </Button>
      )}

      <Button type="submit" disabled={busy} className="min-h-12 w-full rounded-xl font-bold">
        {busy ? "لحظة…" : mode === "login" ? "دخول" : "إنشاء الحساب"}
      </Button>
    </form>
    </SurfaceCard>
  );
}
