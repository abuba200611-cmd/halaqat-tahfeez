"use client";

import { Suspense, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  AuthCard,
  AuthShell,
  authError,
  authEyeButton,
  authField,
  authFieldIcon,
  authH1,
  authLabel,
  authLink,
  authMuted,
  authPrimary,
} from "@/components/auth-shell";
import { Button } from "@/components/ui";
import { BrandLockup } from "@/components/brand";
import { latinInputProps, PasswordHint, UsernameHint, useLatinUsername } from "@/components/latin-hint";
import { EyeIcon, EyeOffIcon, UserIcon } from "@/components/icons";

const field = `${authField} pr-11`;

export default function MosqueLoginPage() {
  return (
    <Suspense fallback={null}>
      <MosqueLoginInner />
    </Suspense>
  );
}

/** يقرأ ?username= (تعبئة مسبقة من مبدّل الأدوار عند تحويل المستخدم لإثبات كلمة مرور المدير) */
function MosqueLoginInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [username, setUsername] = useState(searchParams.get("username") ?? "");
  const userHint = useLatinUsername();
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  /** طلب تسجيل معلّق أو مرفوض: رسالة حالة لا خطأ بيانات */
  const [requestState, setRequestState] = useState<"pending" | "rejected" | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    setRequestState(null);
    try {
      const res = await fetch("/api/mosque-admin/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username, password }),
      });
      if (!res.ok) {
        const data = (await res.json().catch(() => ({}))) as { error?: string; code?: string };
        if (data.code === "registration_pending") setRequestState("pending");
        else if (data.code === "registration_rejected") setRequestState("rejected");
        setError(data.error ?? "بيانات الدخول غير صحيحة");
        return;
      }
      const me = await fetch("/api/mosque-admin/me").then((r) => r.json());
      if (me.admin) router.push(`/mosque/${me.admin.mosqueId}`);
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
      <h1 className={`${authH1} mb-1`}>دخول مدير الجامع</h1>
      <p className={`mb-6 text-center ${authMuted}`}>إدارة حلقات جامعك وتوزيع طلابه الجدد</p>

      <AuthCard>
        <form onSubmit={submit} className="space-y-4">
          <label className="block">
            <span className={authLabel}>اسم المستخدم</span>
            <div className="relative">
              <input
                value={username}
                onChange={(e) => setUsername(userHint.clean(e.target.value))}
                autoComplete="username"
                required
                {...latinInputProps}
                className={`${field} text-left`}
              />
              <UserIcon size={18} className={authFieldIcon} />
            </div>
            <UsernameHint show={userHint.stripped} />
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

          {error && requestState ? (
            <p
              role="status"
              className={`rounded-xl px-3 py-2.5 text-sm leading-[1.8] ${
                requestState === "pending" ? "bg-accent-soft text-accent-ink" : "bg-destructive-soft text-destructive"
              }`}
            >
              {error}
            </p>
          ) : (
            error && (
              <p role="alert" className={authError}>
                {error}
              </p>
            )
          )}

          <Button type="submit" disabled={busy} className={authPrimary}>
            {busy ? "لحظة…" : "دخول"}
          </Button>
        </form>

        <div className="mt-4 space-y-0.5 text-center text-sm leading-relaxed text-muted-foreground">
          <p>مدير جامع ونسيت كلمة المرور؟ تواصل مع إدارة المنصة لإعادة تعيينها</p>
          <p>
            ما عندك حساب؟{" "}
            <Link href="/register-mosque" className={authLink}>
              سجّل جامعك
            </Link>
          </p>
          <p>
            أنت معلّم؟{" "}
            <Link href="/login" className={authLink}>
              دخول المعلّمين
            </Link>
            {" · "}
            ولي أمر؟{" "}
            <Link href="/parent/login" className={authLink}>
              دخول أولياء الأمور
            </Link>
          </p>
        </div>
      </AuthCard>
    </AuthShell>
  );
}
