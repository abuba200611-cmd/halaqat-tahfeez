"use client";

import { BrandLockup } from "@/components/brand";
import { AuthBackLink } from "@/components/auth-back-link";

import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import { SurfaceCard } from "@/components/ds";

export default function VerifyEmailPage() {
  return (
    <Suspense>
      <VerifyEmailInner />
    </Suspense>
  );
}

function VerifyEmailInner() {
  const token = useSearchParams().get("token") ?? "";
  const [state, setState] = useState<"checking" | "ok" | "error">(token ? "checking" : "error");
  const [error, setError] = useState<string | null>(
    token ? null : "الرابط ناقص — تأكد إنك فتحته كاملاً من البريد.",
  );

  useEffect(() => {
    if (!token) return;
    fetch("/api/auth/verify-email", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token }),
    })
      .then(async (res) => {
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        if (!res.ok) {
          setState("error");
          setError(data.error ?? "تعذّر تأكيد البريد");
          return;
        }
        setState("ok");
      })
      .catch(() => {
        setState("error");
        setError("تعذّر الاتصال بالخادم");
      });
  }, [token]);

  return (
    <main className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center px-4 py-10">
      <AuthBackLink tone="onLight" className="mb-3 self-start" />
      <div className="mb-4 flex justify-center">
        <BrandLockup tone="onLight" href="/welcome" />
      </div>
      <h1 className="font-display mb-1 text-center text-[28px] font-bold leading-[1.4] pb-[0.3em] text-foreground sm:text-[34px]">تأكيد البريد</h1>
      <SurfaceCard className="mt-5 p-6 text-center shadow-[0_30px_60px_-36px_color-mix(in_srgb,var(--color-primary)_40%,transparent)]">
        {state === "checking" && <p role="status" className="text-sm text-muted-foreground">جارٍ التأكيد…</p>}
        {state === "ok" && (
          <>
            <p role="status" className="mb-3 rounded-xl bg-success-soft px-3 py-2 text-sm text-success">تم تأكيد بريدك ✓</p>
            <Link href="/" className="inline-flex min-h-11 items-center text-sm font-semibold text-accent-ink hover:underline">
              الرجوع للمعلم
            </Link>
          </>
        )}
        {state === "error" && (
          <p role="alert" className="rounded-xl bg-destructive-soft px-3 py-2 text-sm text-destructive">
            {error}
          </p>
        )}
      </SurfaceCard>
    </main>
  );
}
