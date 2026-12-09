"use client";

import { useState } from "react";
import { Badge, Button } from "@/components/ui";
import { EmptyState, SectionTitle, SurfaceCard } from "@/components/ds";
import { DevAlert, DevHeader, DevLoadError, DevLoading } from "@/components/dev/parts";
import { callApi, useApi } from "@/components/mosque/use-api";
import type { RegistrationRequest } from "@/lib/mosque-registration-db";

/*
  طلبات تسجيل الجوامع: المعلّقة أولاً بأزرار موافقة (ينشئ الجامع ومديره
  بترانزاكشن واحدة) ورفض بسبب. المبتوت
  فيها تبقى للمراجعة.
*/

type Data = { requests: RegistrationRequest[]; pending: number };

const STATUS_LABEL = { pending: "معلّق", approved: "مقبول", rejected: "مرفوض" } as const;
const STATUS_TONE = { pending: "warn", approved: "good", rejected: "neutral" } as const;
const FILTERS = [
  { key: "pending", label: "المعلّقة" },
  { key: "approved", label: "المقبولة" },
  { key: "rejected", label: "المرفوضة" },
] as const;

const inputClass =
  "w-full rounded-xl border border-border bg-surface px-3.5 py-2.5 text-base focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring";

export default function DevMosqueRequestsPage() {
  const { data, loading, status, reload } = useApi<Data>("/api/dev/mosque-requests");
  const [filter, setFilter] = useState<(typeof FILTERS)[number]["key"]>("pending");

  const shown = data?.requests.filter((r) => r.status === filter) ?? [];
  const count = (key: string) => data?.requests.filter((r) => r.status === key).length ?? 0;

  return (
    <div className="space-y-5">
      <DevHeader
        title="طلبات تسجيل الجوامع"
        sub={
          <>
            طلبات وردت من صفحة <span dir="ltr">/register-mosque</span>. عند الموافقة يُنشأ الجامع ومديره بنفس اسم المستخدم وكلمة المرور التي اختارها مقدّم الطلب.
          </>
        }
      />

      <div className="flex flex-wrap gap-2" role="tablist" aria-label="حالة الطلب">
        {FILTERS.map((f) => (
          <button
            key={f.key}
            type="button"
            role="tab"
            aria-selected={filter === f.key}
            onClick={() => setFilter(f.key)}
            className={`min-h-11 cursor-pointer rounded-full border px-4 text-sm transition-colors duration-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring ${
              filter === f.key ? "border-primary bg-primary text-on-primary" : "border-border bg-surface hover:bg-muted"
            }`}
          >
            {f.label} <span className="tabular">({count(f.key)})</span>
          </button>
        ))}
      </div>

      {loading && !data && <DevLoading />}
      {!loading && !data && (
        <DevLoadError>{status === 401 ? "الجلسة انتهت — سجّل الدخول من جديد." : "تعذّر التحميل."}</DevLoadError>
      )}
      {data && shown.length === 0 && <EmptyState title="لا طلبات في هذه الحالة." />}
      {data && shown.length > 0 && (
        <section aria-labelledby="mr-list">
          <SectionTitle id="mr-list">الطلبات</SectionTitle>
          <div className="space-y-3">
            {shown.map((r) => (
              <RequestCard key={r.id} request={r} onChanged={reload} />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}

function RequestCard({ request: r, onChanged }: { request: RegistrationRequest; onChanged: () => void }) {
  const [rejecting, setRejecting] = useState(false);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function decide(path: "approve" | "reject", body: Record<string, unknown>) {
    setBusy(true);
    setError(null);
    const result = await callApi(`/api/dev/mosque-requests/${r.id}/${path}`, "POST", body);
    setBusy(false);
    if (!result.ok) {
      setError(result.error);
      // 409 = بُتّ فيه من جلسة أخرى: حدّث القائمة
      if (result.status === 409) onChanged();
      return;
    }
    onChanged();
  }

  return (
    <SurfaceCard className="p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="text-base font-semibold leading-snug">
            {r.mosqueName} <span className="text-xs font-normal text-muted-foreground">#{r.id}</span>
          </p>
          <p className="text-xs leading-relaxed text-muted-foreground">
            {r.city ? `${r.city} · ` : ""}
            {new Date(r.createdAt).toLocaleDateString("ar", { year: "numeric", month: "long", day: "numeric" })}
          </p>
        </div>
        <Badge tone={STATUS_TONE[r.status]}>{STATUS_LABEL[r.status]}</Badge>
      </div>

      <dl className="mt-3 grid gap-x-6 gap-y-1.5 text-sm sm:grid-cols-2">
        <Row label="مقدّم الطلب" value={r.applicantName} />
        <Row label="الجوال" value={r.phone} ltr />
        <Row label="البريد" value={r.email} ltr />
        <Row label="اسم المستخدم" value={r.username} ltr />
        {r.mosqueId !== null && <Row label="الجامع المُنشأ" value={`#${r.mosqueId}`} />}
      </dl>

      {r.status === "rejected" && r.rejectReason && (
        <p className="mt-3 rounded-xl bg-muted px-3 py-2 text-sm leading-relaxed">سبب الرفض: {r.rejectReason}</p>
      )}

      {r.status === "pending" && (
        <div className="mt-4 space-y-3 border-t border-border pt-4">
          {rejecting && (
            <label className="block">
              <span className="text-sm font-medium text-foreground">سبب الرفض (يظهر لمقدّم الطلب)</span>
              <textarea
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                rows={2}
                maxLength={300}
                className={`${inputClass} mt-1.5 leading-relaxed`}
              />
            </label>
          )}

          {error && <DevAlert>{error}</DevAlert>}

          <div className="flex flex-wrap gap-2">
            {!rejecting ? (
              <>
                <Button
                  type="button"
                  disabled={busy}
                  onClick={() => decide("approve", {})}
                >
                  {busy ? "لحظة…" : "موافقة وإنشاء الجامع"}
                </Button>
                <Button type="button" className="min-h-11 px-4" variant="danger" disabled={busy} onClick={() => setRejecting(true)}>
                  رفض
                </Button>
              </>
            ) : (
              <>
                <Button type="button" className="min-h-11 px-4" variant="danger" disabled={busy || reason.trim().length < 3} onClick={() => decide("reject", { reason })}>
                  {busy ? "لحظة…" : "تأكيد الرفض"}
                </Button>
                <Button type="button" className="min-h-11 px-4" variant="ghost" disabled={busy} onClick={() => setRejecting(false)}>
                  تراجع
                </Button>
              </>
            )}
          </div>
        </div>
      )}
    </SurfaceCard>
  );
}

function Row({ label, value, ltr = false }: { label: string; value: string; ltr?: boolean }) {
  return (
    <div className="flex gap-2">
      <dt className="shrink-0 text-xs leading-relaxed text-muted-foreground">{label}:</dt>
      <dd className="min-w-0 break-words leading-relaxed" dir={ltr ? "ltr" : undefined}>
        {value}
      </dd>
    </div>
  );
}
