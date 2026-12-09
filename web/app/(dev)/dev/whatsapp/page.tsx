"use client";

import { useState } from "react";
import { EmptyState, SectionTitle, SurfaceCard } from "@/components/ds";
import { DevHeader, DevLoadError, DevLoading } from "@/components/dev/parts";
import { callApi, useApi } from "@/components/mosque/use-api";
import { WHATSAPP_TEMPLATE_LABELS, type WhatsappTemplateKey } from "@/lib/notify/templates";

/*
  صادر واتساب (B1) — آخر 200 رسالة مع فلترة بالحالة أو الجامع، وإعادة
  إرسال الفاشل يدوياً (تُسجَّل بسجل التدقيق). القوالب تُعرض بأسمائها
  العربية من خريطة القوالب نفسها التي تُرسل بها الرسائل.
*/

type Row = {
  id: number;
  mosqueId: number | null;
  toPhone: string;
  template: string;
  params: Record<string, string>;
  status: "queued" | "sent" | "failed" | "skipped";
  error: string;
  ref: string | null;
  createdAt: string;
  sentAt: string | null;
};

const STATUS_LABEL: Record<Row["status"], string> = {
  queued: "بالانتظار",
  sent: "أُرسلت",
  failed: "فاشلة",
  skipped: "متخطاة",
};

const STATUS_TONE: Record<Row["status"], string> = {
  queued: "bg-accent-soft text-accent-ink",
  sent: "bg-success-soft text-success",
  failed: "bg-destructive-soft text-destructive",
  skipped: "bg-muted text-muted-foreground",
};

const SKIP_REASON: Record<string, string> = {
  provider_not_configured: "المزوّد غير مهيأ",
  cap_mosque: "تجاوز سقف الجامع اليومي",
  cap_recipient: "تجاوز سقف الرقم اليومي",
  invalid_phone: "رقم غير صالح",
};

export default function DevWhatsappOutboxPage() {
  const [status, setStatus] = useState("");
  const [mosque, setMosque] = useState("");
  const [resending, setResending] = useState<number | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const query = new URLSearchParams();
  if (status) query.set("status", status);
  if (mosque) query.set("mosque", mosque);
  const { data, loading, status: httpStatus, reload } = useApi<{ rows: Row[] }>(
    `/api/dev/whatsapp-outbox?${query.toString()}`,
  );
  const rows = data?.rows ?? null;

  async function resend(id: number) {
    setResending(id);
    setMessage(null);
    const outcome = await callApi<{ status: string }>("/api/dev/whatsapp-outbox", "POST", { id });
    setResending(null);
    if (outcome.ok) {
      setMessage(`أُعيد الإرسال — الحالة الآن: ${STATUS_LABEL[outcome.data?.status as Row["status"]] ?? outcome.data?.status}`);
      reload();
    } else {
      setMessage(outcome.error ?? "تعذّر إعادة الإرسال");
    }
  }

  return (
    <div className="space-y-5">
      <DevHeader title="صادر واتساب" sub="آخر ٢٠٠ رسالة عبر الميزة — الأحدث أولاً." />

      <SurfaceCard className="flex flex-wrap items-center gap-3 p-3 text-sm">
        <label className="flex items-center gap-1.5">
          <span className="text-muted-foreground">الحالة</span>
          <select
            value={status}
            onChange={(e) => setStatus(e.target.value)}
            className="h-11 cursor-pointer rounded-xl border border-border bg-surface px-3 text-base focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
          >
            <option value="">الكل</option>
            {Object.keys(STATUS_LABEL).map((key) => (
              <option key={key} value={key}>
                {STATUS_LABEL[key as Row["status"]]}
              </option>
            ))}
          </select>
        </label>
        <label className="flex items-center gap-1.5">
          <span className="text-muted-foreground">الجامع</span>
          <input
            value={mosque}
            onChange={(e) => setMosque(e.target.value.replace(/[^0-9]/g, ""))}
            placeholder="رقم الجامع"
            dir="ltr"
            inputMode="numeric"
            className="tabular h-11 w-32 rounded-xl border border-border bg-surface px-3 text-base focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
          />
        </label>
        {message && (
          <span role="status" className="text-xs text-muted-foreground">
            {message}
          </span>
        )}
      </SurfaceCard>

      {loading ? (
        <DevLoading />
      ) : !rows ? (
        <DevLoadError>{httpStatus === 401 ? "الجلسة انتهت — سجّل الدخول من جديد." : "تعذّر التحميل."}</DevLoadError>
      ) : rows.length === 0 ? (
        <EmptyState title="لا رسائل بعد — الميزة معطّلة افتراضياً، وأول تفعيل وربط أولياء يظهران هنا." />
      ) : (
        <section aria-labelledby="wa-rows">
          <SectionTitle id="wa-rows">الرسائل</SectionTitle>
          <SurfaceCard>
            <ul className="divide-y divide-border">
            {rows.map((row) => (
              <li key={row.id} className="px-4 py-3 text-sm">
                <div className="flex flex-wrap items-center gap-2">
                  <span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${STATUS_TONE[row.status]}`}>
                    {STATUS_LABEL[row.status]}
                  </span>
                  <span className="font-semibold">
                    {WHATSAPP_TEMPLATE_LABELS[row.template as WhatsappTemplateKey] ?? row.template}
                  </span>
                  <span dir="ltr" className="tabular text-xs text-muted-foreground">
                    {row.toPhone}
                  </span>
                  {row.mosqueId !== null && (
                    <span className="text-xs text-muted-foreground">جامع #{row.mosqueId}</span>
                  )}
                  <span className="tabular ms-auto text-xs text-muted-foreground">
                    {row.createdAt.slice(0, 16).replace("T", " ")}
                  </span>
                </div>
                {row.error !== "" && (
                  <p className="mt-1 text-xs text-destructive">{SKIP_REASON[row.error] ?? row.error}</p>
                )}
                {row.status === "queued" && (
                  <p className="mt-1 text-xs text-accent-ink">بانتظار محاولة الإرسال</p>
                )}
                {row.status === "failed" && (
                  <button
                    type="button"
                    onClick={() => resend(row.id)}
                    disabled={resending === row.id}
                    className="mt-1 inline-flex min-h-11 cursor-pointer items-center rounded-xl bg-accent-soft px-4 text-xs font-semibold text-accent-ink hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    {resending === row.id ? "لحظة…" : "↺ إعادة الإرسال"}
                  </button>
                )}
              </li>
            ))}
            </ul>
          </SurfaceCard>
        </section>
      )}
    </div>
  );
}
