"use client";

import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { EmptyState, Skeleton, SurfaceCard } from "@/components/ds";
import { Button } from "@/components/ui";

/*
  رابط دعوة معلّم يفتحه صاحب حساب قائم (انفتحت له حلقة جديدة بالغلط مثلاً). تحت (teacher)
  فيمرّ بـAuthGate: بلا جلسة يُحوَّل إلى /signup بالرمز نفسه. لا انتقال بلا ضغطة صريحة.
*/
export default function JoinHalaqahPage() {
  return (
    <Suspense>
      <JoinHalaqah />
    </Suspense>
  );
}

type Preview = { state: string; message: string | null; halaqahName: string; currentHalaqahName: string };

function JoinHalaqah() {
  const code = useSearchParams().get("join")?.trim() ?? "";
  const [preview, setPreview] = useState<Preview | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [joinError, setJoinError] = useState<string | null>(null);

  useEffect(() => {
    if (!code) return;
    let cancelled = false;
    fetch(`/api/teacher/join-halaqah?code=${encodeURIComponent(code)}`)
      .then(async (res) => {
        const data = (await res.json().catch(() => ({}))) as Preview & { error?: string };
        if (cancelled) return;
        if (!res.ok) setLoadError(data.error ?? "تعذّر فتح رابط الدعوة");
        else setPreview(data);
      })
      .catch(() => {
        if (!cancelled) setLoadError("تعذّر الاتصال، حاول لاحقاً");
      });
    return () => {
      cancelled = true;
    };
  }, [code]);

  async function join() {
    setBusy(true);
    setJoinError(null);
    try {
      const res = await fetch("/api/teacher/join-halaqah", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setJoinError(data.error ?? "تعذّر الانضمام");
        setBusy(false);
        return;
      }
      // تحميل كامل: الحلقة والدور تغيّرا، فتُبنى القشرة والمخزن من جديد
      // eslint-disable-next-line @next/next/no-location-assign-relative-destination -- التحميل الكامل مقصود
      window.location.assign("/");
    } catch {
      setJoinError("تعذّر الاتصال، حاول لاحقاً");
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto max-w-lg space-y-5">
      <header>
        <h1 className="font-display text-[34px] font-bold leading-[1.4] pb-[0.3em]">الانضمام لحلقة</h1>
        <p className="mt-1 text-[13px] text-muted-foreground">رابط الدعوة الذي وصلك من مشرف الحلقة.</p>
      </header>
      {renderBody()}
    </div>
  );

  function renderBody() {
    if (!code) return <EmptyState title="رابط الدعوة ناقص. اطلب الرابط من مشرف الحلقة." />;
    if (loadError) return <EmptyState title={loadError} />;
    if (!preview) {
      return (
        <div role="status">
          <Skeleton className="h-40" />
          <span className="sr-only">جارٍ فتح الرابط…</span>
        </div>
      );
    }
    if (preview.state === "already") {
      return (
        <SurfaceCard padding="md" className="text-center">
          <p role="status" className="font-semibold text-success">أنت في حلقة «{preview.halaqahName}» أصلاً.</p>
        </SurfaceCard>
      );
    }
    if (preview.state !== "ready") {
      return (
        <SurfaceCard padding="md" className="space-y-2">
          <h2 className="text-lg font-bold leading-snug">لا يمكن انتقالك إلى حلقة «{preview.halaqahName}»</h2>
          <p className="text-sm leading-relaxed text-muted-foreground">{preview.message}</p>
        </SurfaceCard>
      );
    }
    return (
      <SurfaceCard padding="md" className="space-y-4">
        <h2 className="text-lg font-bold leading-snug">الانضمام إلى حلقة «{preview.halaqahName}» معلّماً</h2>
        <p className="text-sm leading-relaxed text-muted-foreground">
          تترك حلقتك «{preview.currentHalaqahName}»، وهي فارغة بلا طلاب، وتصير معلّماً في حلقة «{preview.halaqahName}» بالصلاحيات التي يمنحها لك مشرفها.
        </p>
        <Button onClick={join} disabled={busy} className="min-h-11 rounded-xl px-6">
          {busy ? "لحظة…" : "انضم للحلقة"}
        </Button>
        {joinError && <p role="alert" className="text-sm text-destructive">{joinError}</p>}
      </SurfaceCard>
    );
  }
}
