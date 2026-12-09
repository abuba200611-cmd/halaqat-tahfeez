"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  AuthCard,
  AuthShell,
  authError,
  authField,
  authFieldIcon,
  authH1,
  authLabel,
  authLinkBlock,
  authMuted,
  authPrimary,
  authSuccess,
} from "@/components/auth-shell";
import { latinInputProps, PasswordHint, UsernameHint, useLatinUsername } from "@/components/latin-hint";
import { UserIcon } from "@/components/icons";
import { Button } from "@/components/ui";
import { toLatinDigits } from "@/lib/latin-input";

const RESEND_SECONDS = 60;

const inputClass = authField;

export default function ForgotPasswordPage() {
  const [step, setStep] = useState<"email" | "code">("email");
  const [email, setEmail] = useState("");
  const emailHint = useLatinUsername();
  const [code, setCode] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [cooldown, setCooldown] = useState(0);

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = setTimeout(() => setCooldown((value) => value - 1), 1000);
    return () => clearTimeout(timer);
  }, [cooldown]);

  /** يطلب رمزاً (إرسال أول أو إعادة) — الرد موحّد من الخادم دائماً */
  async function sendCode(resend: boolean) {
    setBusy(true);
    setError(null);
    setInfo(null);
    try {
      const res = await fetch("/api/auth/forgot-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string; message?: string };
      if (!res.ok) {
        setError(data.error ?? "تعذّر إرسال الطلب");
        return;
      }
      setCooldown(RESEND_SECONDS);
      setInfo(data.message ?? "إذا كان البريد مسجّلاً سيصلك رمز");
      if (resend) setCode("");
      setStep("code");
    } catch {
      setError("تعذّر الاتصال بالخادم");
    } finally {
      setBusy(false);
    }
  }

  async function submitEmail(event: React.FormEvent) {
    event.preventDefault();
    await sendCode(false);
  }

  async function submitCode(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    if (!/^\d{6}$/.test(code)) {
      setError("الرمز ٦ أرقام");
      return;
    }
    if (password.length < 8) {
      setError("كلمة المرور ٨ أحرف فأكثر");
      return;
    }
    if (password !== confirm) {
      setError("تأكيد كلمة المرور غير مطابق");
      return;
    }
    setBusy(true);
    try {
      const res = await fetch("/api/auth/reset-code", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, code, password, confirm }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string; redirect?: string };
      if (!res.ok) {
        setError(data.error ?? "تعذّر تعيين كلمة المرور");
        return;
      }
      // تحميل كامل: القشرة الجديدة تقرأ الجلسة من الخادم من جديد
      window.location.href = data.redirect ?? "/";
    } catch {
      setError("تعذّر الاتصال بالخادم");
    } finally {
      setBusy(false);
    }
  }

  function back() {
    setStep("email");
    setError(null);
    setInfo(null);
    setCode("");
    setPassword("");
    setConfirm("");
  }

  return (
    <AuthShell>
      <h1 className={`${authH1} mb-1`}>استرجاع كلمة المرور</h1>
      <p className={`mb-6 text-center ${authMuted}`}>
        {step === "email"
          ? "اكتب بريدك، وبنبعث لك رمزاً من ٦ أرقام."
          : "أدخل الرمز اللي وصلك على بريدك، ثم كلمة مرور جديدة."}
      </p>

      <AuthCard>
        {step === "email" ? (
          <form onSubmit={submitEmail} className="space-y-4">
            <label className="block">
              <span className={authLabel}>البريد الإلكتروني</span>
              <div className="relative">
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(emailHint.clean(e.target.value))}
                  autoComplete="email"
                  required
                  {...latinInputProps}
                  className={`${inputClass} pr-11`}
                />
                <UserIcon size={18} className={authFieldIcon} />
              </div>
              <UsernameHint show={emailHint.stripped} />
            </label>
            {error && (
              <p role="alert" className={authError}>
                {error}
              </p>
            )}
            <Button type="submit" disabled={busy} className={authPrimary}>
              {busy ? "لحظة…" : "أرسل الرمز"}
            </Button>
          </form>
        ) : (
          <form onSubmit={submitCode} className="space-y-4">
            {info && (
              <p role="status" className={`${authSuccess} text-center`}>
                {info}
              </p>
            )}
            <p className="text-center text-sm text-muted-foreground" dir="ltr">
              {email}
            </p>
            <label className="block">
              <span className={authLabel}>الرمز المكوّن من ٦ أرقام</span>
              <input
                type="text"
                inputMode="numeric"
                autoComplete="one-time-code"
                pattern="[0-9]{6}"
                maxLength={6}
                dir="ltr"
                value={code}
                onChange={(e) => setCode(toLatinDigits(e.target.value).replace(/\D/g, "").slice(0, 6))}
                required
                className={`${inputClass} text-center font-mono text-2xl tracking-[0.5em]`}
              />
            </label>
            <label className="block">
              <span className={authLabel}>كلمة المرور الجديدة</span>
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoComplete="new-password"
                minLength={8}
                required
                {...latinInputProps}
                className={inputClass}
              />
              <PasswordHint value={password} />
            </label>
            <label className="block">
              <span className={authLabel}>تأكيد كلمة المرور</span>
              <input
                type="password"
                value={confirm}
                onChange={(e) => setConfirm(e.target.value)}
                autoComplete="new-password"
                minLength={8}
                required
                {...latinInputProps}
                className={inputClass}
              />
              <PasswordHint value={confirm} />
            </label>
            {error && (
              <p role="alert" className={authError}>
                {error}
              </p>
            )}
            <Button type="submit" disabled={busy} className={authPrimary}>
              {busy ? "لحظة…" : "حفظ كلمة المرور والدخول"}
            </Button>
            <div className="flex items-center justify-between gap-3 text-sm">
              <button
                type="button"
                onClick={() => sendCode(true)}
                disabled={busy || cooldown > 0}
                className="cursor-pointer text-muted-foreground hover:text-foreground hover:underline disabled:cursor-not-allowed disabled:text-muted-foreground disabled:no-underline"
              >
                {cooldown > 0 ? `إعادة إرسال الرمز (${cooldown})` : "إعادة إرسال الرمز"}
              </button>
              <button type="button" onClick={back} className="min-h-11 cursor-pointer rounded-sm font-semibold text-accent-ink hover:underline">
                تغيير البريد
              </button>
            </div>
          </form>
        )}
        <p className={`mt-4 text-center ${authMuted}`}>مدير جامع ونسيت كلمة المرور؟ تواصل مع إدارة المنصة لإعادة تعيينها</p>
        <Link href="/" className={`${authLinkBlock} mt-2 w-full justify-center`}>
          الرجوع لتسجيل الدخول
        </Link>
      </AuthCard>
    </AuthShell>
  );
}
