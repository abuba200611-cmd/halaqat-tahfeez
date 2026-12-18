"use client";

import { useEffect, useId, useState } from "react";
import { EmptyState, Pill, Skeleton, SurfaceCard, Switch } from "@/components/ds";

/*
  مميزات حلقتي (009، FR-056، SC-001): بطاقة لكل ميزة بمفتاح تبديل. الجاهزة قابلة للتبديل (مفعّلة افتراضياً)،
  و«قريباً» بطاقة معطّلة. التعطيل يخفي القسم عن المعلّمين وتبقى البيانات، وإعادة التفعيل تُرجع كل شيء.
  التبديل متفائل مع تراجع عند الفشل. الواجهة لا تقرّر الصلاحية: الخادم يردّ 403/404 فنعرض رسالة مناسبة.
*/

type Card = {
  key: string;
  nameAr: string;
  descriptionAr: string;
  status: "ready" | "soon";
  enabled: boolean;
  toggleable: boolean;
};

type LoadState =
  | { kind: "loading" }
  | { kind: "ready"; cards: Card[] }
  | { kind: "forbidden" }
  | { kind: "mosque" }
  | { kind: "error" };

function FeatureCard({ card, busy, onToggle }: { card: Card; busy: boolean; onToggle: (key: string, next: boolean) => void }) {
  const labelId = useId();
  const descId = useId();
  const soon = card.status === "soon";
  return (
    <SurfaceCard padding="md" className={soon ? "opacity-80" : undefined}>
      <div className="flex items-start gap-3">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h2 id={labelId} className="text-base font-semibold leading-tight text-foreground">
              {card.nameAr}
            </h2>
            {soon && <Pill>قريباً</Pill>}
          </div>
          <p id={descId} className="mt-1 text-[13px] leading-relaxed text-muted-foreground">
            {card.descriptionAr}
          </p>
        </div>
        <Switch
          checked={card.enabled}
          disabled={!card.toggleable || busy}
          onCheckedChange={(next) => onToggle(card.key, next)}
          aria-labelledby={labelId}
          aria-describedby={descId}
        />
      </div>
    </SurfaceCard>
  );
}

export function HalaqahFeaturesPanel() {
  const [state, setState] = useState<LoadState>({ kind: "loading" });
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [message, setMessage] = useState<{ tone: "ok" | "error"; text: string } | null>(null);

  // reload: يزداد عند «إعادة المحاولة» فيُعاد الجلب
  const [reload, setReload] = useState(0);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/halaqah/features")
      .then(async (res): Promise<LoadState> => {
        if (res.status === 403) return { kind: "forbidden" };
        if (res.status === 404) return { kind: "mosque" };
        if (!res.ok) return { kind: "error" };
        const data = (await res.json()) as { cards?: Card[] };
        return { kind: "ready", cards: data.cards ?? [] };
      })
      .catch((): LoadState => ({ kind: "error" }))
      .then((next) => {
        if (!cancelled) setState(next);
      });
    return () => {
      cancelled = true;
    };
  }, [reload]);

  async function toggle(key: string, next: boolean) {
    if (state.kind !== "ready") return;
    const previous = state.cards;
    setMessage(null);
    setBusyKey(key);
    setState({ kind: "ready", cards: previous.map((c) => (c.key === key ? { ...c, enabled: next } : c)) });
    try {
      const res = await fetch("/api/halaqah/features", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ key, enabled: next }),
      });
      if (!res.ok) {
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        setState({ kind: "ready", cards: previous });
        setMessage({ tone: "error", text: data.error ?? "تعذّر حفظ التغيير، حاول مرة أخرى" });
        return;
      }
      setMessage({ tone: "ok", text: next ? "تم التفعيل" : "تم الإيقاف — بياناتك محفوظة" });
    } catch {
      setState({ kind: "ready", cards: previous });
      setMessage({ tone: "error", text: "تعذّر الاتصال بالخادم" });
    } finally {
      setBusyKey(null);
    }
  }

  if (state.kind === "loading") {
    return (
      <div className="space-y-3" role="status" aria-busy="true">
        <span className="sr-only">جارٍ التحميل…</span>
        {Array.from({ length: 4 }).map((_, i) => (
          <Skeleton key={i} className="h-24" />
        ))}
      </div>
    );
  }
  if (state.kind === "forbidden") return <EmptyState title="هذه الصفحة لمشرف الحلقة فقط." />;
  if (state.kind === "mosque") return <EmptyState title="مميزات حلقتك يتحكّم بها الجامع من إعداداته." />;
  if (state.kind === "error") {
    return (
      <EmptyState
        title="تعذّر تحميل المميزات."
        action={
          <button
            type="button"
            onClick={() => {
              setState({ kind: "loading" });
              setReload((n) => n + 1);
            }}
            className="ink-press min-h-11 cursor-pointer rounded-xl border border-border bg-surface px-4 text-sm font-semibold text-foreground hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
          >
            إعادة المحاولة
          </button>
        }
      />
    );
  }

  return (
    <div className="space-y-3">
      <p
        role={message?.tone === "error" ? "alert" : "status"}
        className={`min-h-5 text-[13px] ${message?.tone === "error" ? "text-destructive" : "text-success"}`}
      >
        {message?.text ?? ""}
      </p>
      <ul className="grid gap-3 lg:grid-cols-2">
        {state.cards.map((card) => (
          <li key={card.key}>
            <FeatureCard card={card} busy={busyKey === card.key} onToggle={toggle} />
          </li>
        ))}
      </ul>
    </div>
  );
}
