"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { SurfaceCard } from "@/components/ds";

/*
  بطاقة «طلب حذف بياناتي» + رابط سياسة الخصوصية — تُوضع في صفحة إعدادات كل دور.
  الطلب يصل المطوّر في /dev/data-requests ويُنفَّذ بعد مراجعته؛ لا حذف فوري.
  بطاقة مستقلة التصميم (حدّ وخلفية سطحية بمتغيرات النظام) لتعمل في كل القوالب.
*/

type Kind = "teacher" | "parent" | "student" | "mosque_admin";

export function DataDeletionCard({ kind }: { kind: Kind }) {
  const [pending, setPending] = useState<boolean | null>(null);
  const [open, setOpen] = useState(false);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetch(`/api/data-deletion?kind=${kind}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((d: { pending?: boolean } | null) => {
        if (!cancelled && d) setPending(Boolean(d.pending));
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [kind]);

  async function submit() {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/data-deletion", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ kind, note }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setError(data.error ?? "تعذّر رفع الطلب");
        return;
      }
      setPending(true);
      setOpen(false);
      setMessage("وصل طلبك وسيُراجَع. سنتواصل معك عند تنفيذ الحذف.");
    } catch {
      setError("تعذّر الاتصال بالخادم");
    } finally {
      setBusy(false);
    }
  }

  return (
    <SurfaceCard padding="md" className="space-y-3 text-sm text-foreground">
      <h2 className="text-[15px] font-semibold">بياناتي وخصوصيتي</h2>
      <p className="text-[13px] leading-relaxed text-muted-foreground">
        لك حق الاطلاع على بياناتك وتصحيحها وحذفها وسحب موافقتك، كما تشرحه{" "}
        <Link href="/privacy" className="font-semibold text-accent-ink underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring">
          سياسة الخصوصية
        </Link>
        .
      </p>
      {pending ? (
        <p className="rounded-xl bg-muted px-3 py-2.5 text-[13px] leading-relaxed">طلب حذف بياناتك قيد المراجعة.</p>
      ) : open ? (
        <div className="space-y-2">
          <label className="block">
            <span className="block text-[13px] font-medium text-foreground">ملاحظة (اختياري)</span>
            <textarea
              value={note}
              onChange={(e) => setNote(e.target.value)}
              rows={2}
              maxLength={500}
              className="mt-1 min-h-11 w-full rounded-xl border border-border bg-background px-3 py-2.5 text-base text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
            />
          </label>
          <p className="text-[13px] leading-relaxed text-muted-foreground">
            سيُراجَع الطلب ثم تُحذف بياناتك الشخصية ويُغلق حسابك. لا يمكن التراجع بعد التنفيذ.
          </p>
          {error && <p className="text-[13px] text-destructive">{error}</p>}
          <div className="flex gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={submit}
              className="ink-press min-h-11 cursor-pointer rounded-xl border border-destructive bg-destructive-soft px-4 text-sm font-semibold text-destructive focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:opacity-60"
            >
              {busy ? "لحظة…" : "تأكيد طلب الحذف"}
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => setOpen(false)}
              className="ink-press min-h-11 cursor-pointer rounded-xl border border-border bg-surface px-4 text-sm text-foreground hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
            >
              تراجع
            </button>
          </div>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="ink-press min-h-11 cursor-pointer rounded-xl border border-destructive bg-destructive-soft px-4 text-sm font-semibold text-destructive focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
        >
          طلب حذف بياناتي
        </button>
      )}
      {message && <p className="text-[13px] leading-relaxed text-success">{message}</p>}
    </SurfaceCard>
  );
}
