"use client";

import { useEffect, useState } from "react";
import { EmptyState, Skeleton, SurfaceCard } from "@/components/ds";
import { eventKindLabel } from "@/lib/team/ui-messages";

/*
  سجل الفريق (009، FR-027): آخر ما تغيّر في الصلاحيات والأدوار. أسماء المعلّمين فقط، والطالب بمعرّف مختصر.
  يُعاد الجلب عند تغيّر refreshKey (بعد كل تعديل من القائمة).
*/

type TeamEvent = {
  id: string;
  kind: string;
  actorName: string | null;
  subjectLabel: string | null;
  detail: Record<string, unknown>;
  createdAt: string;
};

type State = { kind: "loading" } | { kind: "ready"; events: TeamEvent[] } | { kind: "error" };

const dateFmt = new Intl.DateTimeFormat("ar", { dateStyle: "medium", timeStyle: "short" });

function formatWhen(iso: string): string {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? "" : dateFmt.format(d);
}

export function TeamHistory({
  refreshKey = 0,
  permissionLabels = {},
}: {
  refreshKey?: number;
  /** مفتاح الصلاحية ← اسمها العربي (من قائمة الفريق) */
  permissionLabels?: Record<string, string>;
}) {
  const [state, setState] = useState<State>({ kind: "loading" });

  useEffect(() => {
    let cancelled = false;
    fetch("/api/team/events?limit=50")
      .then(async (res): Promise<State> => {
        if (!res.ok) return { kind: "error" };
        const data = (await res.json()) as { events?: TeamEvent[] };
        return { kind: "ready", events: data.events ?? [] };
      })
      .catch((): State => ({ kind: "error" }))
      .then((next) => {
        if (!cancelled) setState(next);
      });
    return () => {
      cancelled = true;
    };
  }, [refreshKey]);

  if (state.kind === "loading") {
    return (
      <div className="space-y-2" role="status" aria-busy="true">
        <span className="sr-only">جارٍ تحميل السجل…</span>
        <Skeleton className="h-14" />
        <Skeleton className="h-14" />
      </div>
    );
  }
  if (state.kind === "error") return <EmptyState title="تعذّر تحميل السجل." />;
  if (state.events.length === 0) return <EmptyState title="لا توجد تغييرات بعد." />;

  return (
    <SurfaceCard padding="md">
      <ul className="divide-y divide-border">
        {state.events.map((e) => {
          const permKey = typeof e.detail.key === "string" ? e.detail.key : null;
          const permLabel = permKey ? (permissionLabels[permKey] ?? null) : null;
          return (
            <li key={e.id} className="py-2.5">
              <p className="text-sm font-semibold text-foreground">
                {eventKindLabel(e.kind)}
                {permLabel && <span className="font-normal text-muted-foreground"> — {permLabel}</span>}
              </p>
              <p className="mt-0.5 text-[13px] text-muted-foreground">
                {e.subjectLabel && <span>{e.subjectLabel}</span>}
                {e.subjectLabel && e.actorName && <span> · </span>}
                {e.actorName && <span>بواسطة {e.actorName}</span>}
              </p>
              <p className="tabular mt-0.5 text-xs text-muted-foreground">{formatWhen(e.createdAt)}</p>
            </li>
          );
        })}
      </ul>
    </SurfaceCard>
  );
}
