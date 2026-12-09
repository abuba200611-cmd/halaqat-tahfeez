"use client";

import { useEffect, useState } from "react";
import { SectionTitle, SurfaceCard } from "@/components/ds";
import { eventLabel, type DisciplineEventKind } from "@/lib/discipline";

/*
  A2 — أحداث انضباط الابن كما يراها ولي أمره (إنذارات/استدعاءات/مخالفات
  مجرّدة من تفاصيلها الإدارية). صامتة عند الفشل — لا تعطّل بقية اللوحة،
  وتختفي كلياً حين لا أحداث أو حين الانضباط معطّل بجامع الحلقة.
*/

type ChildRef = { halaqahId: number; studentId: string };

type ParentEvent = {
  id: number;
  kind: DisciplineEventKind;
  level: number;
  reason: string;
  createdAt: string;
};

export function ParentDisciplineCard({ child }: { child: ChildRef }) {
  const [events, setEvents] = useState<ParentEvent[] | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetch(`/api/parent/discipline?halaqah=${child.halaqahId}&student=${encodeURIComponent(child.studentId)}`)
      .then((res) => (res.ok ? res.json() : { events: [] }))
      .then((data: { events?: ParentEvent[] }) => {
        if (!cancelled) setEvents(data.events ?? []);
      })
      .catch(() => {
        if (!cancelled) setEvents([]);
      });
    return () => {
      cancelled = true;
    };
  }, [child.halaqahId, child.studentId]);

  if (events === null || events.length === 0) return null;

  return (
    <section aria-labelledby="parent-discipline-title">
      <SectionTitle id="parent-discipline-title">الانضباط والمتابعة</SectionTitle>
      <SurfaceCard padding="xs">
        <ul className="divide-y divide-border">
          {events.map((event) => (
            <li key={event.id} className="px-3 py-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-semibold text-foreground">{eventLabel(event.kind, event.level)}</span>
                <span className="tabular text-xs text-muted-foreground">{event.createdAt.slice(0, 10)}</span>
              </div>
              {event.reason && <p className="mt-1 text-sm text-muted-foreground">{event.reason}</p>}
            </li>
          ))}
        </ul>
      </SurfaceCard>
      <p className="mt-2 text-xs text-muted-foreground">للتواصل والتفاصيل، راجع معلّم الحلقة.</p>
    </section>
  );
}
