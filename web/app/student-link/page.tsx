"use client";

import { Suspense, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import {
  AuthCard,
  AuthShell,
  authError,
  authField,
  authH1,
  authLabel,
  authLink,
  authMuted,
  authPrimary,
  authPrimaryLink,
} from "@/components/auth-shell";
import { Button } from "@/components/ui";
import { BrandLockup } from "@/components/brand";

/*
  صفحة منعزلة عمداً — STEP 6B. لا تظهر داخل student-gate العام ولا في أي
  تنقّل عام؛ تُفتح فقط عبر رابط مباشر يشاركه المعلّم مع طالب موجود مسبقاً
  بعدما يسلّمه رمز الربط. هذا يتفادى ظهور "دخول بجوجل" لطالب موجود
  أكاديمياً بلا حساب جوجل بعد قبل أن يملك رمز ربط فعلي — بالضبط ما
  اكتُشِف كخطر في مرحلة التحليل (STEP 6).
*/
export default function StudentLinkPage() {
  return (
    <Suspense>
      <StudentLinkFlow />
    </Suspense>
  );
}

function StudentLinkFlow() {
  const params = useSearchParams();
  const step = params.get("step");
  const urlError = params.get("error");

  if (step === "code") return <EnterLinkCodeForm />;
  return <StartGoogle initialError={urlError} />;
}

function PageShell({ title, subtitle, children }: { title: string; subtitle?: string; children: React.ReactNode }) {
  return (
    <AuthShell>
      <div className="mb-4 flex justify-center">
        <BrandLockup tone="onLight" href="/welcome" />
      </div>
      <h1 className={`${authH1} mb-1`}>{title}</h1>
      {subtitle && <p className={`mb-6 text-center ${authMuted}`}>{subtitle}</p>}
      <AuthCard>{children}</AuthCard>
    </AuthShell>
  );
}

function StartGoogle({ initialError }: { initialError: string | null }) {
  return (
    <PageShell title="ربط حساب Google" subtitle="لديك رمز ربط من معلّمك؟">
      {initialError && (
        <p role="alert" className={`${authError} mb-3 text-center`}>
          {initialError}
        </p>
      )}
      <a href="/api/student-auth/google/link/start" className={authPrimaryLink}>
        الدخول بحساب Google
      </a>
      <p className="mt-4 text-center text-sm text-muted-foreground">
        لا تملك رمزاً؟ اطلبه من معلّم حلقتك.{" "}
        <Link href="/student" className={authLink}>
          أو سجّل دخولك من هنا
        </Link>
      </p>
    </PageShell>
  );
}

function EnterLinkCodeForm() {
  const router = useRouter();
  const [linkCode, setLinkCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/student-account-link/complete", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ linkCode }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setError(data.error ?? "تعذّر إتمام الربط");
        return;
      }
      router.push("/student");
    } catch {
      setError("تعذّر الاتصال بالخادم");
    } finally {
      setBusy(false);
    }
  }

  return (
    <PageShell title="أدخل رمز الربط" subtitle="تم التحقق من حساب Google بنجاح. أدخل رمز الربط الذي أعطاك إياه معلّمك لإتمام ربط حسابك.">
      <form onSubmit={submit} className="space-y-4">
        <label className="block">
          <span className={authLabel}>رمز الربط</span>
          <input
            value={linkCode}
            onChange={(e) => setLinkCode(e.target.value)}
            required
            className={authField}
          />
        </label>
        {error && (
          <p role="alert" className={authError}>
            {error}
          </p>
        )}
        <Button type="submit" disabled={busy} className={authPrimary}>
          {busy ? "لحظة…" : "ربط الحساب"}
        </Button>
      </form>
    </PageShell>
  );
}
