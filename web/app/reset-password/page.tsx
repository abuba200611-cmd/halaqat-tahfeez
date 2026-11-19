"use client";

import { BrandLockup } from "@/components/brand";
import { AuthBackLink } from "@/components/auth-back-link";

import { Suspense, useState } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import { Button, Card } from "@/components/ui";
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
        <BrandLockup tone="onLight" size={44} href="/welcome" />
      </div>
      <h1 className="font-display mb-1 text-center text-2xl font-bold text-primary">كلمة مرور جديدة</h1>

      <Card className="mt-5 p-5">
        {!token ? (
          <div className="text-center text-sm">
            <p className="mb-2 text-muted-foreground">صار الاسترجاع برمز من ٦ أرقام يوصلك على الإيميل بدل الرابط.</p>
            <Link href="/forgot-password" className="font-semibold text-accent-ink hover:underline">
              اطلب رمزاً جديداً
            </Link>
          </div>
        ) : done ? (
          <div className="text-center">
            <p className="mb-3 text-sm text-success">تم تعيين كلمة المرور ✓</p>
            <Link href="/" className="text-sm text-accent-ink hover:underline">
              سجّل دخولك الآن
            </Link>
          </div>
        ) : (
          <form onSubmit={submit} className="space-y-3">
            <label className="block text-sm">
              <span className="text-xs text-muted-foreground">كلمة المرور الجديدة</span>
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoComplete="new-password"
                minLength={8}
                required
                {...latinInputProps}
                className="mt-1 w-full rounded-md border border-border bg-surface px-3 py-1.5 text-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
              />
              <PasswordHint value={password} tone="onLight" />
            </label>
            {error && (
              <p className="text-sm text-destructive">
                {error}{" "}
                <Link href="/forgot-password" className="font-semibold text-accent-ink hover:underline">
                  اطلب رمزاً جديداً
                </Link>
              </p>
            )}
            <Button type="submit" disabled={busy} className="w-full">
              {busy ? "لحظة…" : "حفظ كلمة المرور"}
            </Button>
          </form>
        )}
      </Card>
    </main>
  );
}
