"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { Badge, Button, Card, Empty } from "@/components/mosque/ui";
import { SectionTitle } from "@/components/ds";
import { PageHeader } from "@/components/mosque/page-header";
import { ApiState, MosquePage, inputClass } from "@/components/mosque/mosque-page";
import { useApi, callApi } from "@/components/mosque/use-api";
import { DISCIPLINE_COMMITTEE_NOTE_MAX, eventLabel, type DisciplineConfig } from "@/lib/discipline";
import type { DisciplineEventRow, SuspensionRow } from "@/lib/discipline-db";
import type { Halaqah } from "@/lib/mosque/db";

/*
  A2 — الانضباط لإدارة الجامع: التنبيهات الحرجة غير المقروءة أولاً، ثم
  كل أحداث الحلقات والإيقافات السارية، والفصل النهائي (من هنا فقط وبملاحظة
  لجنة). الإعدادات في صفحتها وكشوف المتابعة كذلك.
*/

type DisciplineData = {
  config: DisciplineConfig;
  events: DisciplineEventRow[];
  suspensions: SuspensionRow[];
  criticalAlerts: number;
};

export default function MosqueDisciplinePage() {
  const params = useParams<{ id: string }>();
  const mosqueId = Number(params.id);
  return (
    <MosquePage mosqueId={mosqueId} activeHref={`/mosque/${mosqueId}/discipline`} title="الانضباط والمتابعة">
      <PageHeader title="الانضباط والمتابعة" subtitle="الإيقافات السارية وسجلّ أحداث الانضباط في الجامع." />
      <DisciplinePanel mosqueId={mosqueId} />
    </MosquePage>
  );
}

function DisciplinePanel({ mosqueId }: { mosqueId: number }) {
  const { data, status, loading, reload } = useApi<DisciplineData>(`/api/mosques/${mosqueId}/discipline`);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap gap-2">
        <Link
          href={`/mosque/${mosqueId}/discipline/settings`}
          className="inline-flex min-h-11 cursor-pointer items-center rounded-xl border border-border px-4 text-sm font-semibold hover:bg-muted"
        >
          إعدادات الإنذارات
        </Link>
        <Link
          href={`/mosque/${mosqueId}/discipline/sheets`}
          className="inline-flex min-h-11 cursor-pointer items-center rounded-xl border border-border px-4 text-sm font-semibold hover:bg-muted"
        >
          كشوف المتابعة الشهرية
        </Link>
      </div>

      <ApiState loading={loading} status={status} mosqueId={mosqueId} featureName="الانضباط والمتابعة" />
      {data && (
        <div className="grid gap-5 lg:grid-cols-5 lg:items-start">
          <div className="space-y-5 lg:col-span-2 lg:order-2">
          {data.criticalAlerts > 0 && (
            <Card className="border-accent/40 bg-accent/5 p-4">
              <p className="font-semibold text-accent-ink">🚨 {data.criticalAlerts} تنبيهاً حرجاً بانتظار الاطلاع</p>
              <p className="mt-1 text-xs text-muted-foreground">
                طلاب تجاوزوا عتبة الغياب الحرجة ({data.config.absence.adminAlertConsecutiveDays} أيام متتالية) —
                اطّلع على التنبيهات بالسجل وأقرّ باستلامها.
              </p>
            </Card>
          )}

          <DismissalForm mosqueId={mosqueId} onDone={reload} />

          {data.suspensions.length > 0 && (
            <section aria-labelledby="dis-suspensions">
              <SectionTitle id="dis-suspensions">الإيقافات السارية</SectionTitle>
              <Card>
                <ul className="divide-y divide-border">
                  {data.suspensions.map((s) => (
                    <li key={`${s.halaqahId}:${s.studentId}`} className="flex min-h-14 items-center justify-between gap-3 px-4 py-2.5">
                      <span className="min-w-0">
                        <span className="block text-sm font-semibold">{s.studentName}</span>
                        <span className="block text-xs text-muted-foreground">{s.halaqahName}</span>
                      </span>
                      <Badge tone="warn">حتى {s.until.slice(0, 10)}</Badge>
                    </li>
                  ))}
                </ul>
              </Card>
            </section>
          )}
          </div>

          <section aria-labelledby="dis-events" className="lg:col-span-3 lg:order-1">
            <SectionTitle id="dis-events">{`سجلّ الأحداث (${data.events.length})`}</SectionTitle>
            {data.events.length === 0 ? (
              <Empty title="لا أحداث انضباط في الجامع بعد." />
            ) : (
              <Card>
                <ul className="divide-y divide-border">
                  {data.events.map((event) => (
                    <EventRow key={event.id} mosqueId={mosqueId} event={event} onAck={reload} />
                  ))}
                </ul>
              </Card>
            )}
          </section>
        </div>
      )}
    </div>
  );
}

function EventRow({ mosqueId, event, onAck }: { mosqueId: number; event: DisciplineEventRow; onAck: () => void }) {
  const [busy, setBusy] = useState(false);
  const pending = event.kind === "admin_alert" && !event.acknowledgedAt;
  return (
    <li className="flex min-h-14 flex-wrap items-center gap-3 px-4 py-2.5">
      <span
        className={`h-2.5 w-2.5 shrink-0 rounded-full ${
          event.kind === "dismissal" ? "bg-destructive" : pending ? "bg-accent-ink" : "bg-border"
        }`}
        aria-hidden="true"
      />
      <div className="min-w-0 flex-1">
        <p className="text-sm font-semibold">{event.studentName}</p>
        <p className="text-[13px] text-muted-foreground">
          {event.halaqahName} · {event.origin === "auto" ? "تلقائي" : "يدوي"} · <span className="tabular">{event.createdAt.slice(0, 10)}</span>
        </p>
        {event.reason && <p className="mt-0.5 text-xs text-muted-foreground">{event.reason}</p>}
      </div>
      <div className="flex shrink-0 items-center gap-2">
        <Badge tone={pending ? "warn" : "neutral"}>{eventLabel(event.kind, event.level)}</Badge>
        {event.kind === "dismissal" && <Badge tone="error">مفصول</Badge>}
        {event.acknowledgedAt ? (
          <Badge tone="good">تم الاطلاع</Badge>
        ) : (
          <Button
            variant="ghost"
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              await callApi(`/api/mosques/${mosqueId}/discipline/events/${event.id}`, "PATCH");
              setBusy(false);
              onAck();
            }}
          >
            اطّلعت عليه
          </Button>
        )}
      </div>
    </li>
  );
}

function DismissalForm({ mosqueId, onDone }: { mosqueId: number; onDone: () => void }) {
  const { data: halaqat } = useApi<{ halaqahs: Halaqah[] }>(`/api/mosques/${mosqueId}/halaqahs`);
  const [halaqahId, setHalaqahId] = useState("");
  const [students, setStudents] = useState<{ id: string; name: string }[]>([]);
  const [studentId, setStudentId] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);

  useEffect(() => {
    if (!halaqahId) return;
    let cancelled = false;
    fetch(`/api/mosques/${mosqueId}/discipline/students?halaqahId=${halaqahId}`)
      .then((res) => (res.ok ? res.json() : { students: [] }))
      .then((d: { students?: { id: string; name: string }[] }) => {
        if (!cancelled) setStudents(d.students ?? []);
      })
      .catch(() => {
        if (!cancelled) setStudents([]);
      });
    return () => {
      cancelled = true;
    };
  }, [mosqueId, halaqahId]);

  async function submit() {
    setBusy(true);
    setError(null);
    setDone(null);
    const res = await callApi(`/api/mosques/${mosqueId}/discipline/dismissal`, "POST", {
      halaqahId: Number(halaqahId),
      studentId,
      committeeNote: note,
    });
    setBusy(false);
    if (!res.ok) {
      setError(res.error);
      return;
    }
    setDone("تم الفصل النهائي وتسجيل الحدث بملاحظة اللجنة.");
    setNote("");
    onDone();
  }

  return (
    <section aria-labelledby="dis-dismissal">
    <SectionTitle id="dis-dismissal">فصل نهائي</SectionTitle>
    <Card className="space-y-3 p-4">
      <p className="text-[13px] text-muted-foreground">
        من إدارة الجامع فقط، بملاحظة لجنة إلزامية — الطالب يصير غير فعّال بلا استرجاع.
      </p>
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      {done && <p role="status" className="text-sm text-success">{done}</p>}
      <div className="grid gap-3">
        <select value={halaqahId} onChange={(e) => {
          setHalaqahId(e.target.value);
          setStudentId("");
          setStudents([]);
        }} className={inputClass} aria-label="الحلقة">
          <option value="">— الحلقة —</option>
          {(halaqat?.halaqahs ?? []).map((h) => (
            <option key={h.id} value={h.id}>
              {h.halaqahName}
            </option>
          ))}
        </select>
        <select value={studentId} onChange={(e) => setStudentId(e.target.value)} disabled={!halaqahId} className={inputClass} aria-label="الطالب">
          <option value="">— الطالب —</option>
          {students.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
        </select>
        <input
          value={note}
          maxLength={DISCIPLINE_COMMITTEE_NOTE_MAX}
          onChange={(e) => setNote(e.target.value)}
          placeholder="ملاحظة اللجنة (إلزامية)"
          aria-label="ملاحظة اللجنة"
          className={inputClass}
        />
      </div>
      <Button onClick={submit} disabled={busy || !halaqahId || !studentId || note.trim().length < 10}>
        {busy ? "جارٍ التنفيذ…" : "فصل الطالب نهائياً"}
      </Button>
    </Card>
    </section>
  );
}
