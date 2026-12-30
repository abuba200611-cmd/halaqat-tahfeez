"use client";

import { useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { Badge, Button, Card, Empty } from "@/components/mosque/ui";
import { SectionTitle } from "@/components/ds";
import { PageHeader } from "@/components/mosque/page-header";
import { ApiState, MosquePage, inputClass } from "@/components/mosque/mosque-page";
import { callApi, useApi } from "@/components/mosque/use-api";
import {
  DEFAULT_VISIT_CRITERIA,
  VISIT_STATUS_LABELS,
  VISITOR_KIND_LABELS,
  type VisitCriterion,
  type VisitorKind,
  type VisitStatus,
} from "@/lib/supervisor-visits";

/*
  B4 — زيارات المشرف التربوي لإدارة الجامع: جدولة زيارة جديدة (حلقة من
  حلقات الجامع + موعد)، قائمة الزيارات بجميع حالاتها، وضبط معايير التقييم. النموذج في صفحة الزيارة نفسها.
*/

type VisitListData = {
  visits: {
    id: number;
    status: VisitStatus;
    halaqahName: string;
    visitorKind: VisitorKind;
    visitorName: string;
    scheduledFor: string;
    visitedAt: string | null;
    overallScore: number | null;
    notes: string;
    recommendations: string;
  }[];
  criteria: VisitCriterion[];
};

const STATUS_TONE: Record<VisitStatus, "neutral" | "good" | "warn"> = {
  scheduled: "warn",
  done: "good",
  cancelled: "neutral",
};

export default function MosqueSupervisorVisitsPage() {
  const params = useParams<{ id: string }>();
  const mosqueId = Number(params.id);
  const { data, status, loading, reload } = useApi<VisitListData>(`/api/mosques/${mosqueId}/supervisor-visits`);

  return (
    <MosquePage mosqueId={mosqueId} activeHref={`/mosque/${mosqueId}/supervisor-visits`} title="زيارات المشرف التربوي">
      <PageHeader title="زيارات المشرف التربوي" subtitle="جدولة الزيارات وتقييمها بمعايير الجامع." />
      <ApiState loading={loading && !data} status={status} mosqueId={mosqueId} featureName="زيارات المشرف التربوي" />
      {data && (
        <div className="grid gap-5 lg:grid-cols-5 lg:items-start">
          <div className="space-y-5 lg:col-span-3">
            <ScheduleCard mosqueId={mosqueId} onScheduled={reload} />

            <section aria-labelledby="visits-list">
              <SectionTitle id="visits-list">{`الزيارات (${data.visits.length})`}</SectionTitle>
              {data.visits.length === 0 ? (
                <Empty title="لا زيارات بعد — جدول أول زيارة من الأعلى." />
              ) : (
                <Card>
                  <ul className="divide-y divide-border">
                    {data.visits.map((visit) => (
                      <li key={visit.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
                        <div className="flex min-w-0 items-center gap-3">
                          <span
                            className={`h-2.5 w-2.5 shrink-0 rounded-full ${visit.status === "done" ? "bg-success" : "bg-accent-ink"}`}
                            aria-hidden="true"
                          />
                          <div className="min-w-0">
                            <p className="font-semibold">{visit.halaqahName}</p>
                            <p className="text-[13px] text-muted-foreground">
                              {VISITOR_KIND_LABELS[visit.visitorKind]}
                              {visit.visitorName ? ` · ${visit.visitorName}` : ""} · <span className="tabular">{visit.scheduledFor}</span>
                            </p>
                          </div>
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                          <Badge tone={STATUS_TONE[visit.status]}>{VISIT_STATUS_LABELS[visit.status]}</Badge>
                          {visit.overallScore !== null && <Badge tone="good">{visit.overallScore} من ١٠٠</Badge>}
                          <Link
                            href={`/mosque/${mosqueId}/supervisor-visits/${visit.id}`}
                            className="inline-flex min-h-11 cursor-pointer items-center rounded-xl border border-border px-4 text-sm font-semibold hover:bg-muted"
                          >
                            {visit.status === "scheduled" ? "تعبئة التقييم" : "التفاصيل"}
                          </Link>
                          {visit.status === "done" && (
                            <Link
                              href={`/mosque/${mosqueId}/supervisor-visits/${visit.id}/print`}
                              className="inline-flex min-h-11 cursor-pointer items-center rounded-xl border border-border px-4 text-sm font-semibold hover:bg-muted"
                            >
                              طباعة
                            </Link>
                          )}
                        </div>
                      </li>
                    ))}
                  </ul>
                </Card>
              )}
            </section>
          </div>

          <div className="lg:col-span-2">
            <CriteriaCard mosqueId={mosqueId} initial={data.criteria} onSaved={reload} />
          </div>
        </div>
      )}
    </MosquePage>
  );
}

function ScheduleCard({ mosqueId, onScheduled }: { mosqueId: number; onScheduled: () => void }) {
  const [halaqahId, setHalaqahId] = useState("");
  const [scheduledFor, setScheduledFor] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const mosque = useApi<{ halaqahs: { id: number; halaqahName: string }[] }>(`/api/mosques/${mosqueId}`).data;

  async function schedule(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    const res = await callApi(`/api/mosques/${mosqueId}/supervisor-visits`, "POST", {
      halaqahId: Number(halaqahId),
      scheduledFor,
    });
    setBusy(false);
    if (!res.ok) {
      setError(res.error);
      return;
    }
    setScheduledFor("");
    onScheduled();
  }

  return (
    <section aria-labelledby="visits-schedule">
    <SectionTitle id="visits-schedule">جدولة زيارة</SectionTitle>
    <Card className="space-y-3 p-4">
      <form onSubmit={schedule} className="grid items-end gap-3 sm:grid-cols-[1fr_auto_auto]">
        <label className="block text-sm">
          <span className="mb-1 block text-[13px] text-muted-foreground">الحلقة</span>
          <select value={halaqahId} onChange={(e) => setHalaqahId(e.target.value)} required className={inputClass}>
            <option value="">اختر حلقة</option>
            {(mosque?.halaqahs ?? []).map((h) => (
              <option key={h.id} value={h.id}>
                {h.halaqahName}
              </option>
            ))}
          </select>
        </label>
        <label className="block text-sm">
          <span className="mb-1 block text-xs text-muted-foreground">موعد الزيارة</span>
          <input
            type="date"
            value={scheduledFor}
            onChange={(e) => setScheduledFor(e.target.value)}
            required
            className={inputClass}
          />
        </label>
        <Button type="submit" disabled={busy}>
          {busy ? "لحظة…" : "تحديد موعد الزيارة"}
        </Button>
      </form>
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
    </Card>
    </section>
  );
}

function CriteriaCard({
  mosqueId,
  initial,
  onSaved,
}: {
  mosqueId: number;
  initial: VisitCriterion[];
  onSaved: () => void;
}) {
  const [criteria, setCriteria] = useState<VisitCriterion[]>(initial);
  const [seen, setSeen] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  if (seen !== initial) {
    setSeen(initial);
    setCriteria(initial);
  }

  async function save() {
    setBusy(true);
    setError(null);
    setSaved(false);
    const res = await callApi(`/api/mosques/${mosqueId}/supervisor-visits/settings`, "PUT", { criteria });
    setBusy(false);
    if (!res.ok) {
      setError(res.error);
      return;
    }
    setSaved(true);
    onSaved();
  }

  return (
    <section aria-labelledby="visits-criteria">
    <div className="flex items-center justify-between gap-2">
      <SectionTitle id="visits-criteria">معايير التقييم</SectionTitle>
      <Button variant="ghost" type="button" className="mb-2.5" onClick={() => setCriteria(DEFAULT_VISIT_CRITERIA)}>
        إرجاع الإعدادات الأصلية
      </Button>
    </div>
    <Card className="space-y-3 p-4">
      {criteria.map((criterion, index) => (
        <div key={criterion.key} className="flex items-center gap-2">
          <input
            value={criterion.label}
            onChange={(e) =>
              setCriteria((prev) => prev.map((c, i) => (i === index ? { ...c, label: e.target.value } : c)))
            }
            className={inputClass}
            maxLength={60}
          />
          <button
            type="button"
            className="inline-flex min-h-11 cursor-pointer items-center rounded-lg px-3 text-xs text-destructive hover:bg-muted disabled:opacity-40"
            disabled={criteria.length <= 1}
            onClick={() => setCriteria((prev) => prev.filter((_, i) => i !== index))}
          >
            حذف
          </button>
        </div>
      ))}
      <Button
        variant="ghost"
        type="button"
        onClick={() => setCriteria((prev) => [...prev, { key: `c${Date.now().toString(36)}`, label: "معيار جديد" }])}
      >
        إضافة معيار
      </Button>
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      {saved && <p role="status" className="text-sm text-success">حُفظت المعايير.</p>}
      <Button type="button" disabled={busy} onClick={save}>
        {busy ? "لحظة…" : "حفظ المعايير"}
      </Button>
    </Card>
    </section>
  );
}
