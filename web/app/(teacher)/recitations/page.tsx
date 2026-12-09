"use client";

import { useCallback, useEffect, useState } from "react";
import { EmptyState, INK_PRESS, Pill, SectionTitle, Skeleton, SurfaceCard } from "@/components/ds";
import { Button } from "@/components/ui";
import { WardsTabs } from "@/components/wards-tabs";
import { RecitationPlayer, formatRecitationDate } from "@/components/recitation-card";
import {
  RECITATION_NOTE_MAX,
  formatDuration,
  formatRecitationRange,
  type RecitationView,
} from "@/lib/recitations";

/*
  STEP 64 — التلاوات: المعلّقة أولاً (الأقدم أولاً) ثم آخر المقيَّمة. المعلّم
  يستمع ويعطي درجة ١–١٠ وملاحظة اختيارية، والحفظ يحوّل الحالة إلى «تم التقييم»
  ويُشعر الطالب وأولياء أمره (من الخادم).
*/

function ReviewCard({ item, onSaved }: { item: RecitationView; onSaved: () => void }) {
  const reviewed = item.status === "reviewed";
  const [score, setScore] = useState<number | null>(item.score);
  const [note, setNote] = useState(item.teacherNote ?? "");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function save() {
    if (score === null) return;
    setSaving(true);
    setError(null);
    try {
      const res = await fetch(`/api/recitations/${item.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ score, note }),
      });
      if (!res.ok) {
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        setError(data.error ?? "تعذّر الحفظ");
        return;
      }
      onSaved();
    } catch {
      setError("تعذّر الاتصال — حاول مرة أخرى.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <SurfaceCard padding="md" className="space-y-3.5">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="text-base font-semibold leading-tight text-foreground">{item.studentName}</div>
          <div className="tabular mt-0.5 text-[13px] text-muted-foreground">
            {formatRecitationRange(item)} · {formatDuration(item.durationSec)} · {formatRecitationDate(item.createdAt)}
          </div>
        </div>
        <Pill tone={reviewed ? "ok" : "default"}>{reviewed ? "تم التقييم" : "بانتظار التقييم"}</Pill>
      </div>

      <RecitationPlayer id={item.id} />

      <div>
        <div className="mb-1.5 text-[13px] font-semibold text-muted-foreground">الدرجة (من 10)</div>
        <div className="grid grid-cols-5 gap-2 sm:grid-cols-10" role="group" aria-label="الدرجة">
          {Array.from({ length: 10 }, (_, i) => i + 1).map((n) => (
            <button
              key={n}
              type="button"
              aria-pressed={score === n}
              onClick={() => setScore(n)}
              className={`${INK_PRESS} tabular min-h-11 cursor-pointer rounded-xl border text-sm font-semibold transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring ${
                score === n
                  ? "border-success bg-success text-on-primary"
                  : "border-border bg-surface text-foreground hover:bg-success-soft"
              }`}
            >
              {n}
            </button>
          ))}
        </div>
      </div>

      <textarea
        value={note}
        onChange={(e) => setNote(e.target.value)}
        maxLength={RECITATION_NOTE_MAX}
        rows={2}
        placeholder="ملاحظة للطالب (اختياري)"
        aria-label="ملاحظة للطالب"
        className="min-h-[88px] w-full rounded-xl border border-border bg-background px-3 py-2.5 text-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
      />

      {error && (
        <p role="alert" className="rounded-xl bg-destructive-soft px-3 py-2.5 text-sm text-destructive">
          {error}
        </p>
      )}

      <Button onClick={save} disabled={score === null || saving} className="min-h-11 rounded-xl px-5">
        {saving ? "جارٍ الحفظ…" : reviewed ? "تحديث التقييم" : "حفظ التقييم"}
      </Button>
    </SurfaceCard>
  );
}

export default function TeacherRecitationsPage() {
  const [items, setItems] = useState<RecitationView[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [reload, setReload] = useState(0);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/recitations")
      .then((res) => (res.ok ? res.json() : Promise.reject(new Error("load"))))
      .then((data: { recitations: RecitationView[] }) => {
        if (cancelled) return;
        setItems(data.recitations);
        setFailed(false);
      })
      .catch(() => {
        if (!cancelled) setFailed(true);
      });
    return () => {
      cancelled = true;
    };
  }, [reload]);

  const refresh = useCallback(() => setReload((n) => n + 1), []);

  const pending = items?.filter((r) => r.status === "pending") ?? [];
  const reviewed = items?.filter((r) => r.status === "reviewed") ?? [];

  return (
    <div className="space-y-5">
      <WardsTabs />
      <header className="min-w-0">
        <h1 className="font-display text-[34px] font-bold leading-[1.4] pb-[0.3em]">التلاوات</h1>
        <p className="mt-1 text-[13px] text-muted-foreground">استمع لتلاوات طلابك وقيّمها بدرجة وملاحظة.</p>
      </header>

      {items === null && !failed ? (
        <div className="space-y-3" aria-busy="true" aria-label="جارٍ تحميل التلاوات">
          <Skeleton className="h-64" />
          <Skeleton className="h-64" />
        </div>
      ) : items === null ? (
        <EmptyState title="تعذّر تحميل التلاوات." />
      ) : items.length === 0 ? (
        <EmptyState title="لا تلاوات بعد — ستظهر هنا عندما يرسلها الطلاب." />
      ) : (
        <>
          <section aria-labelledby="recitations-pending-title">
            <SectionTitle id="recitations-pending-title">
              بانتظار التقييم <span className="tabular">({pending.length})</span>
            </SectionTitle>
            {pending.length === 0 ? (
              <EmptyState title="لا تلاوات معلّقة." />
            ) : (
              <div className="grid gap-3 lg:grid-cols-2 lg:items-start">
                {pending.map((r) => (
                  <ReviewCard key={r.id} item={r} onSaved={refresh} />
                ))}
              </div>
            )}
          </section>

          {reviewed.length > 0 && (
            <section aria-labelledby="recitations-reviewed-title">
              <SectionTitle id="recitations-reviewed-title">آخر التلاوات المقيَّمة</SectionTitle>
              <div className="grid gap-3 lg:grid-cols-2 lg:items-start">
                {reviewed.map((r) => (
                  <ReviewCard key={r.id} item={r} onSaved={refresh} />
                ))}
              </div>
            </section>
          )}
        </>
      )}
    </div>
  );
}
