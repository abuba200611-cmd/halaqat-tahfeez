"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { EmptyState, INK_PRESS, Pill, SectionTitle, Skeleton, StatCard, SurfaceCard } from "@/components/ds";
import { Button } from "@/components/ui";
import {
  DISCIPLINE_NOTE_MAX,
  DOC_KIND_LABEL,
  VIOLATION_STEPS,
  docKindsForEvent,
  eventLabel,
  type DisciplineConfig,
  type DisciplineEventKind,
} from "@/lib/discipline";
import type { DisciplineEventRow, SuspensionRow } from "@/lib/discipline-db";

/*
  A2 — الانضباط والمتابعة للمعلّم: تسجيل المخالفات (والنظام يقترح درجة
  السُلّم التالية)، وأحداث سُلّم الغياب الآلية مع إقرارات الاستلام،
  والإيقافات السارية، وروابط طباعة المستندات وكشف المتابعة الشهري.
*/

type Student = { id: string; name: string; active: boolean };

type DisciplineData = {
  config: DisciplineConfig;
  mosqueName: string;
  halaqahName: string;
  events: DisciplineEventRow[];
  students: Student[];
  suspensions: SuspensionRow[];
};

const EVENT_TONE: Record<DisciplineEventKind, "neutral" | "good" | "warn"> = {
  absence_warning: "warn",
  parent_summons: "warn",
  admin_alert: "warn",
  violation: "neutral",
  dismissal: "warn",
};

function formatDate(iso: string): string {
  return iso.slice(0, 10);
}

export default function TeacherDisciplinePage() {
  const [data, setData] = useState<DisciplineData | null>(null);
  const [failed, setFailed] = useState(false);
  const [reload, setReload] = useState(0);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/discipline")
      .then((res) => (res.ok ? res.json() : Promise.reject(new Error("load"))))
      .then((d: DisciplineData) => {
        if (!cancelled) {
          setData(d);
          setFailed(false);
        }
      })
      .catch(() => {
        if (!cancelled) setFailed(true);
      });
    return () => {
      cancelled = true;
    };
  }, [reload]);

  if (failed) {
    return (
      <EmptyState
        title="الانضباط غير مفعّل أو تعذّر التحميل."
        action={
          <Link
            href="/suggest"
            className="inline-flex min-h-11 items-center text-sm font-semibold text-accent-ink hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
          >
            بلاغ إلى المطوّر
          </Link>
        }
      />
    );
  }
  if (!data) {
    return (
      <div className="space-y-3" aria-busy="true" aria-label="جارٍ التحميل">
        <Skeleton className="h-10 w-2/3" />
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-24" />
          ))}
        </div>
        <Skeleton className="h-56" />
      </div>
    );
  }

  const unacked = data.events.filter((e) => e.acknowledgedAt === null).length;
  const suspendedBy = new Map(data.suspensions.map((s) => [`${s.halaqahId}:${s.studentId}`, s]));
  const hasSuspensions = data.suspensions.length > 0;

  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          <h1 className="font-display text-[34px] font-bold leading-[1.4] pb-[0.3em]">الانضباط والمتابعة</h1>
          <p className="mt-1 text-[13px] text-muted-foreground">
            {data.mosqueName ? `${data.mosqueName} — ` : ""}{data.halaqahName}
          </p>
        </div>
        <Link
          href="/discipline/sheet"
          className={`${INK_PRESS} inline-flex min-h-11 items-center rounded-xl border border-border bg-surface px-4 text-sm font-semibold text-foreground transition-colors duration-200 hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring`}
        >
          كشف المتابعة الشهري
        </Link>
      </header>

      <section aria-labelledby="discipline-summary-title">
        <SectionTitle id="discipline-summary-title">ملخّص الانضباط</SectionTitle>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <StatCard label="حدثاً" value={data.events.length} />
          <StatCard label="بانتظار اطّلاعك" value={<span className="text-accent-ink">{unacked}</span>} />
          <StatCard label="إيقاف سارٍ" value={<span className="text-destructive">{data.suspensions.length}</span>} />
          <StatCard
            label="حدّا الإنذار (تتالي/فصل)"
            value={`${data.config.absence.warn1ConsecutiveDays} / ${data.config.absence.warn2TermAbsences}`}
          />
        </div>
      </section>

      <div className={hasSuspensions ? "grid gap-5 lg:grid-cols-2 lg:items-start" : "space-y-5"}>
        <ViolationForm
          students={data.students}
          categories={data.config.violations.categories}
          onSaved={() => setReload((n) => n + 1)}
        />

        {hasSuspensions && (
          <section aria-labelledby="discipline-suspensions-title">
            <SectionTitle id="discipline-suspensions-title">الإيقافات السارية</SectionTitle>
            <SurfaceCard padding="xs">
              <ul>
                {data.suspensions.map((s) => (
                  <li
                    key={`${s.halaqahId}:${s.studentId}`}
                    className="flex min-h-14 items-center gap-3.5 border-border px-3 py-2.5 not-first:border-t"
                  >
                    <span
                      aria-hidden="true"
                      className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[14px] bg-destructive-soft text-base font-bold text-destructive"
                    >
                      {s.studentName.trim().charAt(0)}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-base font-semibold leading-tight">{s.studentName}</span>
                      <span className="mt-0.5 block text-[13px] text-muted-foreground">({s.days} أيام)</span>
                    </span>
                    <span className="tabular shrink-0 text-xs text-muted-foreground">حتى {s.until.slice(0, 10)}</span>
                  </li>
                ))}
              </ul>
              <p className="px-3 pb-2 pt-1 text-xs text-muted-foreground">
                يُستعاد الطالب تلقائياً عند انتهاء المدة — يتحقق النظام عند فتح هذه الصفحة.
              </p>
            </SurfaceCard>
          </section>
        )}
      </div>

      <section aria-labelledby="discipline-events-title">
        <SectionTitle id="discipline-events-title">سجلّ الأحداث</SectionTitle>
        {data.events.length === 0 ? (
          <EmptyState title="لا أحداث انضباط بعد — السجل يبدأ فارغاً." />
        ) : (
          <SurfaceCard padding="xs">
            <ul>
              {data.events.map((event) => (
                <EventItem
                  key={event.id}
                  event={event}
                  suspension={suspendedBy.get(`${event.halaqahId}:${event.studentId}`)}
                  onAck={async () => {
                    await fetch(`/api/discipline/events/${event.id}`, { method: "PATCH" }).catch(() => null);
                    setReload((n) => n + 1);
                  }}
                />
              ))}
            </ul>
          </SurfaceCard>
        )}
      </section>
    </div>
  );
}

function ViolationForm({
  students,
  categories,
  onSaved,
}: {
  students: Student[];
  categories: string[];
  onSaved: () => void;
}) {
  const [studentId, setStudentId] = useState("");
  const [category, setCategory] = useState(categories[0] ?? "");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<{ stepLabel: string; suspensionUntil: string | null } | null>(null);

  const effectiveCategory = categories.includes(category) ? category : (categories[0] ?? "");

  async function submit() {
    setBusy(true);
    setError(null);
    setResult(null);
    try {
      const res = await fetch("/api/discipline/violation", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ studentId, category: effectiveCategory, note: note.trim() || undefined }),
      });
      const d = (await res.json().catch(() => ({}))) as {
        error?: string;
        stepLabel?: string;
        suspensionUntil?: string | null;
      };
      if (!res.ok) {
        setError(d.error ?? "تعذّر حفظ المخالفة");
        return;
      }
      setResult({ stepLabel: d.stepLabel ?? "", suspensionUntil: d.suspensionUntil ?? null });
      setNote("");
      onSaved();
    } catch {
      setError("تعذّر الاتصال بالخادم");
    } finally {
      setBusy(false);
    }
  }

  const fieldClass =
    "min-h-11 w-full rounded-xl border border-border bg-background px-3 text-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring";

  return (
    <section aria-labelledby="discipline-violation-title">
      <SectionTitle id="discipline-violation-title">تسجيل مخالفة</SectionTitle>
      <SurfaceCard padding="md" className="space-y-3">
        <p className="text-[13px] text-muted-foreground">
          الإجراء التالي يقترحه النظام تلقائياً بحسب سُلّم الانضباط:{" "}
          {VIOLATION_STEPS.map((s) => s.labelAr).join(" ← ")}
        </p>
        {error && (
          <p role="alert" className="rounded-xl bg-destructive-soft px-3 py-2.5 text-sm text-destructive">
            {error}
          </p>
        )}
        {result && (
          <p className="rounded-xl bg-success-soft px-3 py-2.5 text-sm text-success">
            سُجّلت المخالفة — الإجراء المقترح: <strong>{result.stepLabel}</strong>
            {result.suspensionUntil && <> — إيقاف حتى {result.suspensionUntil.slice(0, 10)}</>}
          </p>
        )}
        {students.length === 0 ? (
          <p className="text-sm text-muted-foreground">لا طلاب في الحلقة بعد.</p>
        ) : (
          <div className="space-y-3">
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block text-sm">
                <span className="mb-1.5 block font-semibold text-muted-foreground">الطالب</span>
                <select value={studentId} onChange={(e) => setStudentId(e.target.value)} className={fieldClass}>
                  <option value="">— اختر طالباً —</option>
                  {students.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                      {s.active ? "" : " (غير فعّال)"}
                    </option>
                  ))}
                </select>
              </label>
              <label className="block text-sm">
                <span className="mb-1.5 block font-semibold text-muted-foreground">التصنيف</span>
                <select value={effectiveCategory} onChange={(e) => setCategory(e.target.value)} className={fieldClass}>
                  {categories.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <input
              value={note}
              maxLength={DISCIPLINE_NOTE_MAX}
              onChange={(e) => setNote(e.target.value)}
              placeholder="تفاصيل إضافية (اختياري)"
              aria-label="تفاصيل المخالفة"
              className={fieldClass}
            />
            <Button
              onClick={submit}
              disabled={busy || !studentId || !effectiveCategory}
              className="min-h-11 rounded-xl px-5"
            >
              {busy ? "جارٍ الحفظ…" : "تسجيل المخالفة"}
            </Button>
          </div>
        )}
      </SurfaceCard>
    </section>
  );
}

function EventItem({
  event,
  suspension,
  onAck,
}: {
  event: DisciplineEventRow;
  suspension?: SuspensionRow;
  onAck: () => Promise<void>;
}) {
  const [busy, setBusy] = useState(false);
  const docs = docKindsForEvent(event.kind, event.level);

  return (
    <li className="space-y-2.5 border-border px-3 py-3.5 not-first:border-t">
      <div className="flex min-h-11 items-center gap-3.5">
        <span
          aria-hidden="true"
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[14px] bg-accent-soft text-base font-bold text-accent-ink"
        >
          {event.studentName.trim().charAt(0)}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-base font-semibold leading-tight">{event.studentName}</span>
          <span className="tabular mt-0.5 block text-[13px] text-muted-foreground">
            {event.origin === "auto" ? "تلقائي" : "يدوي"} · {formatDate(event.createdAt)}
          </span>
        </span>
        <EventPill tone={EVENT_TONE[event.kind]}>{eventLabel(event.kind, event.level)}</EventPill>
      </div>
      {event.reason && <p className="text-sm text-muted-foreground">{event.reason}</p>}
      {suspension && (
        <p className="text-xs font-semibold text-destructive">
          موقوف حتى {suspension.until.slice(0, 10)} — يُستعاد تلقائياً بعدها.
        </p>
      )}
      <div className="flex flex-wrap items-center gap-2">
        {event.acknowledgedAt ? (
          <span className="tabular text-xs font-semibold text-success">تم الاطلاع {formatDate(event.acknowledgedAt)}</span>
        ) : (
          <Button
            variant="ghost"
            className="min-h-11 rounded-xl px-4"
            onClick={async () => {
              setBusy(true);
              await onAck();
              setBusy(false);
            }}
            disabled={busy}
          >
            اطّلعت على هذا الإجراء
          </Button>
        )}
        {docs.map((doc) => (
          <Link
            key={doc}
            href={`/discipline/print?event=${event.id}&doc=${doc}`}
            target="_blank"
            rel="noreferrer"
            className={`${INK_PRESS} inline-flex min-h-11 items-center rounded-xl border border-border px-3.5 text-xs font-semibold text-foreground transition-colors duration-200 hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring`}
          >
            طباعة {DOC_KIND_LABEL[doc]}
          </Link>
        ))}
      </div>
    </li>
  );
}

/** رقاقة نوع الحدث: التحذير بلون التمييز، والمخالفة العادية بلون محايد */
function EventPill({ tone, children }: { tone: "neutral" | "good" | "warn"; children: React.ReactNode }) {
  if (tone === "neutral") {
    return (
      <span className="tabular shrink-0 whitespace-nowrap rounded-full bg-muted px-2.5 py-1 text-xs font-semibold text-muted-foreground">
        {children}
      </span>
    );
  }
  return <Pill tone={tone === "good" ? "ok" : "default"}>{children}</Pill>;
}
