"use client";

import { useCallback, useEffect, useId, useState } from "react";
import { EmptyState, SectionTitle, Skeleton, SurfaceCard } from "@/components/ds";
import { Button } from "@/components/ui";
import { formatWardDate, PersonalWardStatusBadge } from "@/components/personal-ward/status-badge";
import type { PersonalWardStatus } from "@/lib/personal-ward";

/*
  متابعة أوراد المعلّمين الشخصية (009 US4، FR-037/038): للمشرف وحده. يعرض الجديد افتراضياً (أو الكل) بالاسم والتاريخ
  والحالة، مع اعتماد أو طلب إعادة بملاحظة إلزامية. لغير المشرف ولحلقة الجامع الأصلية لا يعرض شيئاً (قائمة الفريق تشرح السبب).
*/

type Ward = {
  id: number;
  teacherId: number;
  teacherName: string;
  date: string;
  hifz: string | null;
  review: string | null;
  note: string;
  status: PersonalWardStatus;
  reviewNote: string | null;
};
type Filter = "new" | "all";
type State = { kind: "loading" } | { kind: "ready"; wards: Ward[] } | { kind: "hidden" } | { kind: "error" };

export function PersonalWardsFollow() {
  const [state, setState] = useState<State>({ kind: "loading" });
  const [filter, setFilter] = useState<Filter>("new");
  const [reload, setReload] = useState(0);
  const [revising, setRevising] = useState<number | null>(null);
  const [revisionNote, setRevisionNote] = useState("");
  const [busyId, setBusyId] = useState<number | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const noteId = useId();

  useEffect(() => {
    let cancelled = false;
    fetch(`/api/team/personal-wards${filter === "new" ? "?status=new" : ""}`)
      .then(async (res): Promise<State> => {
        if (res.status === 403 || res.status === 404) return { kind: "hidden" };
        if (!res.ok) return { kind: "error" };
        const data = (await res.json()) as { wards?: Ward[] };
        return { kind: "ready", wards: data.wards ?? [] };
      })
      .catch((): State => ({ kind: "error" }))
      .then((next) => {
        if (!cancelled) setState(next);
      });
    return () => {
      cancelled = true;
    };
  }, [filter, reload]);

  const decide = useCallback(
    async (id: number, status: "approved" | "needs_revision", note?: string) => {
      setBusyId(id);
      setMessage(null);
      try {
        const res = await fetch("/api/team/personal-wards", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ id, status, ...(note ? { note } : {}) }),
        });
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        if (!res.ok) {
          setMessage(data.error ?? "تعذّر حفظ القرار");
          if (res.status === 409) setReload((n) => n + 1);
          return;
        }
        setRevising(null);
        setRevisionNote("");
        setReload((n) => n + 1);
      } catch {
        setMessage("تعذّر الاتصال بالخادم");
      } finally {
        setBusyId(null);
      }
    },
    [],
  );

  if (state.kind === "hidden") return null;

  return (
    <section aria-labelledby="personal-wards-title" className="space-y-3">
      <SectionTitle id="personal-wards-title">أوراد المعلّمين الشخصية</SectionTitle>
      <p className="text-[13px] text-muted-foreground">حفظ المعلّمين ومراجعتهم أنفسهم. لا يراها غيرك وصاحبها، ولا تدخل في أرقام الطلاب.</p>

      <div role="group" aria-label="تصفية الأوراد" className="flex gap-2">
        {([
          ["new", "الجديدة"],
          ["all", "الكل"],
        ] as const).map(([key, label]) => (
          <Button
            key={key}
            variant={filter === key ? "primary" : "ghost"}
            aria-pressed={filter === key}
            onClick={() => setFilter(key)}
            className="min-h-11 px-4"
          >
            {label}
          </Button>
        ))}
      </div>

      {message && (
        <p role="alert" className="rounded-xl bg-destructive-soft px-3 py-2.5 text-sm text-destructive">
          {message}
        </p>
      )}

      {state.kind === "loading" && (
        <div className="space-y-2" role="status" aria-busy="true">
          <span className="sr-only">جارٍ التحميل…</span>
          <Skeleton className="h-20" />
          <Skeleton className="h-20" />
        </div>
      )}
      {state.kind === "error" && <EmptyState title="تعذّر تحميل الأوراد الشخصية." />}
      {state.kind === "ready" && state.wards.length === 0 && (
        <EmptyState title={filter === "new" ? "لا أوراد جديدة بانتظارك." : "لم يسجّل أحد ورداً شخصياً بعد."} />
      )}
      {state.kind === "ready" && state.wards.length > 0 && (
        <SurfaceCard padding="md">
          <ul className="divide-y divide-border">
            {state.wards.map((ward) => (
              <li key={ward.id} className="space-y-1.5 py-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-sm font-semibold text-foreground">{ward.teacherName}</span>
                  <PersonalWardStatusBadge status={ward.status} />
                </div>
                <p className="tabular text-xs text-muted-foreground">{formatWardDate(ward.date)}</p>
                {ward.hifz && <p className="text-sm text-foreground">حفظ: {ward.hifz}</p>}
                {ward.review && <p className="text-sm text-foreground">مراجعة: {ward.review}</p>}
                {ward.note && <p className="text-[13px] text-muted-foreground">{ward.note}</p>}
                {ward.reviewNote && <p className="text-[13px] text-foreground">ملاحظتك: {ward.reviewNote}</p>}

                {ward.status === "new" && revising !== ward.id && (
                  <div className="flex flex-wrap gap-2 pt-1">
                    <Button variant="primary" disabled={busyId === ward.id} onClick={() => decide(ward.id, "approved")} className="min-h-11 px-4">
                      {busyId === ward.id ? "…" : "اعتماد الورد"}
                    </Button>
                    <Button
                      variant="ghost"
                      disabled={busyId === ward.id}
                      onClick={() => {
                        setRevising(ward.id);
                        setRevisionNote("");
                        setMessage(null);
                      }}
                      className="min-h-11 px-4"
                    >
                      اطلب إعادته
                    </Button>
                  </div>
                )}
                {ward.status === "new" && revising === ward.id && (
                  <div className="space-y-2 pt-1">
                    <label htmlFor={noteId} className="text-xs text-muted-foreground">
                      ملاحظة للمعلّم (إلزامية)
                    </label>
                    <textarea
                      id={noteId}
                      value={revisionNote}
                      onChange={(e) => setRevisionNote(e.target.value)}
                      rows={2}
                      maxLength={500}
                      className="min-h-12 w-full rounded-xl border border-border bg-background px-3 py-3 text-base text-foreground outline-none focus-visible:border-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                    />
                    <div className="flex flex-wrap gap-2">
                      <Button
                        variant="primary"
                        disabled={busyId === ward.id || !revisionNote.trim()}
                        onClick={() => decide(ward.id, "needs_revision", revisionNote.trim())}
                        className="min-h-11 px-4"
                      >
                        {busyId === ward.id ? "…" : "إرسال طلب الإعادة"}
                      </Button>
                      <Button variant="ghost" disabled={busyId === ward.id} onClick={() => setRevising(null)} className="min-h-11 px-4">
                        إلغاء
                      </Button>
                    </div>
                  </div>
                )}
              </li>
            ))}
          </ul>
        </SurfaceCard>
      )}
    </section>
  );
}
