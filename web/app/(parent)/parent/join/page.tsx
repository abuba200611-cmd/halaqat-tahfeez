"use client";

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ParentAuthForm } from "@/components/parent-auth-form";
import { SurfaceCard, Skeleton } from "@/components/ds";
import { ParentHowToCard } from "@/components/parent-how-to";
import { useParentSession } from "@/components/parent-shell";
import { Button } from "@/components/ui";

/*
  STEP 61 — صفحة قبول دعوة ولي الأمر: /parent/join?token=…
  غير مسجّل → إنشاء حساب أو دخول ثم شاشة تأكيد الربط؛ لا يُكشف اسم الطالب
  قبل الدخول ولا يُستهلك الرمز إلا بضغطة التأكيد.
*/
export default function ParentJoinPage() {
  return (
    <Suspense>
      <JoinFlow />
    </Suspense>
  );
}

type Preview = { studentName: string; halaqahName: string };

function JoinFlow() {
  const router = useRouter();
  const token = useSearchParams().get("token")?.trim() ?? "";
  const { parent, checking } = useParentSession();

  // null = لم يُجلب بعد، "invalid" = غير صالح، وإلا البيانات
  const [preview, setPreview] = useState<Preview | "invalid" | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const parentId = parent?.id ?? null;

  useEffect(() => {
    if (!token || parentId === null) return;
    let cancelled = false;
    fetch(`/api/parent/link?token=${encodeURIComponent(token)}`)
      .then((res): Promise<Preview | "invalid"> => (res.ok ? res.json() : Promise.resolve("invalid")))
      .then((data) => {
        if (!cancelled) setPreview(data);
      })
      .catch(() => {
        if (!cancelled) setPreview("invalid");
      });
    return () => {
      cancelled = true;
    };
  }, [token, parentId]);

  async function confirmLink() {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/parent/link", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        error?: string;
        child?: { halaqahId: number; studentId: string };
      };
      if (!res.ok || !data.child) {
        setError(data.error ?? "تعذّر الربط");
        return;
      }
      router.replace(
        `/parent?halaqah=${data.child.halaqahId}&student=${encodeURIComponent(data.child.studentId)}`,
      );
    } catch {
      setError("تعذّر الاتصال بالخادم");
    } finally {
      setBusy(false);
    }
  }

  if (!token) {
    return <Message>رابط الدعوة ناقص — اطلب رابطاً جديداً من المعلّم أو من ابنك.</Message>;
  }
  if (checking) return <Skeleton className="h-40" />;

  if (!parent) {
    return (
      <div className="mx-auto max-w-sm space-y-4">
        <h1 className="font-display text-[34px] font-bold leading-[1.4] pb-[0.3em] text-white">دعوة لمتابعة ابنك</h1>
        <p className="text-[13px] text-white/70">أنشئ حساب ولي أمر أو سجّل دخولك لإكمال الربط.</p>
        <ParentHowToCard />
        <ParentAuthForm initialMode="register" />
      </div>
    );
  }

  if (preview === null) return <Skeleton className="h-40" />;
  if (preview === "invalid") {
    return (
      <Message>
        الرابط غير صالح أو منتهي أو سبق استخدامه — اطلب رابطاً جديداً.{" "}
        <Link href="/parent" className="font-semibold text-accent-ink underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring">
          إلى لوحتي
        </Link>
      </Message>
    );
  }

  return (
    <SurfaceCard padding="md" className="force-light mx-auto max-w-sm space-y-4 p-5 text-center">
      <p className="text-2xl">👪</p>
      <p className="text-sm text-foreground">
        ربط حسابك بالطالب «<span className="font-bold">{preview.studentName}</span>» في حلقة «
        <span className="font-bold">{preview.halaqahName}</span>»
      </p>
      <p className="text-[13px] text-muted-foreground">ستتمكّن من متابعة تقدّمه (قراءة فقط).</p>
      {error && <p className="text-sm text-destructive">{error}</p>}
      <Button type="button" onClick={confirmLink} disabled={busy} className="min-h-12 w-full rounded-xl text-sm font-bold">
        {busy ? "لحظة…" : "تأكيد الربط"}
      </Button>
    </SurfaceCard>
  );
}

function Message({ children }: { children: React.ReactNode }) {
  return (
    <SurfaceCard padding="md" className="force-light p-5 text-sm leading-relaxed text-muted-foreground">
      {children}
    </SurfaceCard>
  );
}
