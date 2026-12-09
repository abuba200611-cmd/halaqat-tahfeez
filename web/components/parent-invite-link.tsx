"use client";

import { useState } from "react";

/**
 * يصدر رابط دعوة ولي الأمر (STEP 61) من مسار يحدّده المستدعي (المعلّم أو
 * الطالب) ويعرضه للنسخ والمشاركة عبر واتساب. الرابط صالح ٧ أيام ولمرة واحدة؛
 * الرمز الخام يظهر هنا مرة واحدة فقط ولا يُخزَّن بالخادم إلا مجزَّأً.
 */
export function ParentInviteLink({
  endpoint,
  studentId,
  shareText,
}: {
  endpoint: string;
  /** يُرسَل فقط لمسار المعلّم — مسار الطالب يتجاهل الجسم ويأخذ هويته من الجلسة */
  studentId?: string;
  shareText: string;
}) {
  const [link, setLink] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function generate() {
    setBusy(true);
    setError(null);
    setCopied(false);
    try {
      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(studentId ? { studentId } : {}),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string; token?: string };
      if (!res.ok || !data.token) {
        setError(data.error ?? "تعذّر إنشاء الرابط");
        return;
      }
      setLink(`${window.location.origin}/parent/join?token=${encodeURIComponent(data.token)}`);
    } catch {
      setError("تعذّر الاتصال بالخادم");
    } finally {
      setBusy(false);
    }
  }

  async function copy() {
    if (!link) return;
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
    } catch {
      setError("تعذّر النسخ — انسخ الرابط يدوياً");
    }
  }

  return (
    <div className="space-y-2">
      {!link ? (
        <button
          type="button"
          onClick={generate}
          disabled={busy}
          className="ink-press min-h-11 cursor-pointer rounded-xl bg-accent-soft px-4 text-[13px] font-semibold text-accent-ink transition-colors duration-200 hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:cursor-not-allowed disabled:opacity-60"
        >
          {busy ? "لحظة…" : "إنشاء رابط ولي الأمر"}
        </button>
      ) : (
        <>
          <input
            readOnly
            dir="ltr"
            value={link}
            onFocus={(e) => e.currentTarget.select()}
            className="min-h-11 w-full rounded-xl border border-border bg-background px-3 text-left text-xs text-muted-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
          />
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={copy}
              className="ink-press min-h-11 cursor-pointer rounded-xl bg-secondary px-4 text-[13px] font-semibold text-on-secondary transition-colors duration-200 hover:bg-secondary-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
            >
              {copied ? "تم النسخ ✓" : "نسخ الرابط"}
            </button>
            <a
              href={`https://wa.me/?text=${encodeURIComponent(`${shareText}\n${link}`)}`}
              target="_blank"
              rel="noopener noreferrer"
              className="ink-press inline-flex min-h-11 items-center rounded-xl bg-primary px-4 text-[13px] font-semibold text-on-primary transition-colors duration-200 hover:bg-primary-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
            >
              مشاركة عبر واتساب
            </a>
            <button
              type="button"
              onClick={generate}
              disabled={busy}
              className="min-h-11 cursor-pointer px-2 text-[13px] font-semibold text-muted-foreground underline hover:no-underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:opacity-60"
            >
              رابط جديد
            </button>
          </div>
          <p className="text-xs text-muted-foreground">الرابط صالح ٧ أيام ويعمل لمرة واحدة فقط.</p>
        </>
      )}
      {error && <p className="text-xs text-destructive">{error}</p>}
    </div>
  );
}
