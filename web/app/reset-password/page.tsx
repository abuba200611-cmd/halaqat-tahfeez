"use client";

import { BrandLockup } from "@/components/brand";
import { AuthBackLink } from "@/components/auth-back-link";

import { Suspense, useState } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import { Button } from "@/components/ui";
import { SurfaceCard } from "@/components/ds";
import { latinInputProps, PasswordHint } from "@/components/latin-hint";

export default function ResetPasswordPage() {
  return (
    <Suspense>
      <ResetPasswordForm />
    </Suspense>
  );
}

function ResetPasswordForm() {
  const token = useSearchParams().get("token") ?? "";
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/auth/reset-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token, password }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setError(data.error ?? "تعذّر تعيين كلمة المرور");
        return;
      }
      setDone(true);
    } catch {
      setError("تعذّر الاتصال بالخادم");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center px-4 py-10">
      <AuthBackLink tone="onLight" className="mb-3 self-start" />
      <div className="mb-4 flex justify-center">
        <BrandLockup tone="onLight" href="/welcome" />
      </div>
      <h1 className="font-display mb-1 text-center text-[28px] font-bold leading-[1.4] pb-[0.3em] text-foreground sm:text-[34px]">كلمة مرور جديدة</h1>

      <SurfaceCard className="mt-5 p-6 shadow-[0_30px_60px_-36px_color-mix(in_srgb,var(--color-primary)_40%,transparent)]">
        {!token ? (
          <div className="text-center text-sm">
            <p className="mb-2 text-muted-foreground">صار الاسترجاع برمز من ٦ أرقام يوصلك على الإيميل بدل الرابط.</p>
            <Link href="/forgot-password" className="inline-flex min-h-11 items-center font-semibold text-accent-ink hover:underline">
              اطلب رمزاً جديداً
            </Link>
          </div>
        ) : done ? (
          <div className="text-center">
            <p role="status" className="mb-3 rounded-xl bg-success-soft px-3 py-2 text-sm text-success">تم تعيين كلمة المرور ✓</p>
            <Link href="/" className="inline-flex min-h-11 items-center text-sm font-semibold text-accent-ink hover:underline">
              سجّل دخولك الآن
            </Link>
          </div>
        ) : (
          <form onSubmit={submit} className="space-y-4">
            <label className="block">
              <span className="text-sm font-medium text-foreground">كلمة المرور الجديدة</span>
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoComplete="new-password"
                minLength={8}
                required
                {...latinInputProps}
                className="mt-1.5 block h-12 w-full rounded-xl border border-border bg-surface px-3.5 text-base text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
              />
              <PasswordHint value={password} tone="onLight" />
            </label>
            {error && (
              <p role="alert" className="rounded-xl bg-destructive-soft px-3 py-2 text-sm text-destructive">
                {error}{" "}
                <Link href="/forgot-password" className="inline-flex min-h-11 items-center font-semibold text-accent-ink hover:underline">
                  اطلب رمزاً جديداً
                </Link>
              </p>
            )}
            <Button type="submit" disabled={busy} className="h-12 w-full text-base">
              {busy ? "لحظة…" : "حفظ كلمة المرور"}
            </Button>
          </form>
        )}
      </SurfaceCard>
    </main>
  );
}
