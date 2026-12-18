"use client";

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  AuthCard,
  AuthShell,
  authDivider,
  authDividerLine,
  authError,
  authEyeButton,
  authField,
  authFieldIcon,
  authLabel,
  authLink,
  authLinkBlock,
  authMuted,
  authPrimary,
  authSecondaryBtn,
} from "@/components/auth-shell";
import { Button } from "@/components/ui";
import { BrandLockup } from "@/components/brand";
import { latinInputProps, PasswordHint, UsernameHint, useLatinUsername } from "@/components/latin-hint";
import { EyeIcon, EyeOffIcon, UserIcon } from "@/components/icons";
import { PrivacyConsentField } from "@/components/privacy-consent-field";
import { PRIVACY_CONSENT_REQUIRED_MESSAGE } from "@/lib/privacy-consent-shared";

/*
  M5 — صفحة الدخول الموحّدة لمنصة «أثر»: نموذج واحد يجرّب المُصدِّقات
  القديمة بترتيب ثابت (معلّم ← مدير جامع ← ولي أمر) عبر /api/login، فيضبط
  كوكي النوع المتطابق كما هو. الطالب له سياق حلقته الخاص فرابطه منفصل،
  وزر جوجل يبقى كما اليوم للمعلّمين. صفحات الدخول القديمة كلها تعمل كما
  هي — هذه بديل موحّد لا إلغاء.
*/

const field = `${authField} pr-11`;

function GoogleIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 48 48" aria-hidden="true">
      <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3c-1.6 4.7-6.1 8-11.3 8-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.9 1.2 8 3.1l5.7-5.7C34.6 6.1 29.6 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.7-.4-3.5z" />
      <path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.6 16 18.9 13 24 13c3.1 0 5.9 1.2 8 3.1l5.7-5.7C34.6 6.1 29.6 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
      <path fill="#4CAF50" d="M24 44c5.5 0 10.4-2.1 14.2-5.5l-6.6-5.6c-2 1.5-4.6 2.4-7.6 2.4-5.2 0-9.6-3.3-11.3-7.9l-6.6 5.1C9.6 39.6 16.3 44 24 44z" />
      <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.3-2.2 4.2-4.1 5.6l6.6 5.6C41.4 36.5 44 30.9 44 24c0-1.3-.1-2.7-.4-3.5z" />
    </svg>
  );
}

function UnifiedLoginForm() {
  const searchParams = useSearchParams();
  const [identifier, setIdentifier] = useState(() => searchParams.get("identifier") ?? "");
  const idHint = useLatinUsername();
  const [password, setPassword] = useState("");
  // خطأ دخول جوجل يصل بالمعامل ?googleError= من مسار الرجوع
  const [error, setError] = useState<string | null>(() => searchParams.get("googleError"));
  const [noAccount, setNoAccount] = useState(false);
  const [busy, setBusy] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [privacyConsent, setPrivacyConsent] = useState(false);
  const [consentNeeded, setConsentNeeded] = useState(false);

  useEffect(() => {
    if (error) window.history.replaceState(null, "", "/login");
  }, [error]);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (consentNeeded && !privacyConsent) {
      setError(PRIVACY_CONSENT_REQUIRED_MESSAGE);
      return;
    }
    setBusy(true);
    setError(null);
    setNoAccount(false);
    try {
      const res = await fetch("/api/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ identifier, password, ...(consentNeeded ? { privacyConsent } : {}) }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        kind?: string;
        redirect?: string;
        error?: string;
        code?: string;
      };
      if (res.status === 409 && data.code === "consent_required") {
        setConsentNeeded(true);
        setError(data.error ?? PRIVACY_CONSENT_REQUIRED_MESSAGE);
        return;
      }
      if (!res.ok || !data.kind) {
        setError(data.error ?? "تعذّر تسجيل الدخول");
        setNoAccount(data.code === "no_account");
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

  return (
    <AuthShell>
      <div className="mb-4 flex justify-center">
        <BrandLockup tone="onLight" href="/welcome" />
      </div>
      <p className={`mb-6 text-center ${authMuted}`}>دخول واحد لكل أدوارك</p>

      <AuthCard>
        <form onSubmit={submit} className="space-y-4">
          <label className="block">
            <span className={authLabel}>البريد الإلكتروني أو اسم المستخدم</span>
            <div className="relative">
              <input
                value={identifier}
                onChange={(e) => setIdentifier(idHint.clean(e.target.value))}
                autoComplete="username"
                required
                {...latinInputProps}
                className={`${field} text-left`}
              />
              <UserIcon size={18} className={authFieldIcon} />
            </div>
            <UsernameHint show={idHint.stripped} />
          </label>

          <label className="block">
            <span className={authLabel}>كلمة المرور</span>
            <div className="relative">
              <input
                type={showPassword ? "text" : "password"}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoComplete="current-password"
                required
                {...latinInputProps}
                className={`${field} text-left`}
              />
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                className={authEyeButton}
                aria-label={showPassword ? "إخفاء كلمة المرور" : "إظهار كلمة المرور"}
              >
                {showPassword ? <EyeOffIcon size={18} /> : <EyeIcon size={18} />}
              </button>
            </div>
            <PasswordHint value={password} />
          </label>

          {consentNeeded && (
            <PrivacyConsentField tone="onLight" checked={privacyConsent} onChange={setPrivacyConsent} />
          )}

          {error && (
            <p role="alert" className={authError}>
              {error}
            </p>
          )}
          {noAccount && !identifier.includes("@") && (
            <p className={authMuted}>
              إذا كنت طالباً،{" "}
              <Link href="/student" className={authLink}>
                ادخل من صفحة دخول الطالب
              </Link>
            </p>
          )}
          {noAccount && (
            <div>
              <Link href={`/signup?email=${encodeURIComponent(identifier.trim())}`} className={authSecondaryBtn}>
                أنشئ حساباً جديداً
              </Link>
            </div>
          )}

          <Button type="submit" disabled={busy} className={authPrimary}>
            {busy ? "لحظة…" : "دخول"}
          </Button>
        </form>

        <div className={authDivider}>
          <span className={authDividerLine} />
          أو
          <span className={authDividerLine} />
        </div>

        <a href="/api/auth/google/start" className={authSecondaryBtn}>
          <GoogleIcon />
          الدخول بحساب جوجل (معلّم)
        </a>

        <nav aria-label="روابط الحساب" className="mt-4 flex flex-col items-center text-center text-sm text-muted-foreground">
          <Link href="/signup" className={authLinkBlock}>
            معلّم جديد؟ أنشئ حساباً
          </Link>
          <Link href="/mosque-login" className={authLinkBlock}>
            دخول مدير الجامع
          </Link>
          <Link href="/register-mosque" className={authLinkBlock}>
            سجّل جامعك
          </Link>
          <Link href="/student" className={authLinkBlock}>
            دخول الطالب
          </Link>
          <Link href="/forgot-password" className={authLinkBlock}>
            نسيت كلمة المرور؟
          </Link>
        </nav>
      </AuthCard>
    </AuthShell>
  );
}

export default function UnifiedLoginPage() {
  return (
    <Suspense fallback={null}>
      <UnifiedLoginForm />
    </Suspense>
  );
}
