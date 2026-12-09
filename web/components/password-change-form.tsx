"use client";

import { useEffect, useState } from "react";
import { SurfaceCard } from "@/components/ds";
import { Button } from "@/components/ui";
import { MIN_PASSWORD_LENGTH, validatePasswordChange } from "@/lib/account-settings";

/** حقل إدخال موحّد (≥44px) */
const INPUT =
  "min-h-11 w-full rounded-xl border border-border bg-background px-3 text-base text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring";
const LABEL = "block text-[13px] font-medium text-foreground";

/**
 * تغيير كلمة المرور من داخل الحساب: الحالية + الجديدة + التأكيد. يسأل المسار
 * (GET) هل للحساب كلمة مرور محلية؛ حساب جوجل فقط يرى ملاحظة بدل النموذج.
 */
export function PasswordChangeForm({ endpoint, note }: { endpoint: string; note?: string }) {
  const [hasPassword, setHasPassword] = useState<boolean | null>(null);
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    fetch(endpoint)
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { hasPassword?: boolean } | null) => setHasPassword(data ? data.hasPassword !== false : true))
      .catch(() => setHasPassword(true));
  }, [endpoint]);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    const body = { currentPassword: current, newPassword: next, confirmPassword: confirm };
    const checked = validatePasswordChange(body);
    if (!checked.ok) {
      setMessage({ ok: false, text: checked.error });
      return;
    }
    setBusy(true);
    setMessage(null);
    try {
      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string; code?: string };
      if (!res.ok) {
        if (data.code === "google_only") setHasPassword(false);
        setMessage({ ok: false, text: data.error ?? "تعذّر تغيير كلمة المرور" });
        return;
      }
      setCurrent("");
      setNext("");
      setConfirm("");
      setMessage({ ok: true, text: "تم تغيير كلمة المرور" });
    } catch {
      setMessage({ ok: false, text: "تعذّر الاتصال بالخادم" });
    } finally {
      setBusy(false);
    }
  }

  if (hasPassword === null) return null;

  if (!hasPassword) {
    return (
      <SurfaceCard padding="md">
        <h2 className="mb-2 text-[15px] font-semibold">كلمة المرور</h2>
        <p className="text-sm text-muted-foreground">كلمة المرور مُدارة من جوجل — تغيّرها من حساب جوجل نفسه.</p>
      </SurfaceCard>
    );
  }

  return (
    <SurfaceCard padding="md">
      <form onSubmit={submit} className="space-y-3">
        <h2 className="text-[15px] font-semibold">تغيير كلمة المرور</h2>
        <label className={LABEL}>
          كلمة المرور الحالية
          <input
            type="password"
            value={current}
            onChange={(e) => setCurrent(e.target.value)}
            autoComplete="current-password"
            className={`${INPUT} mt-1`}
          />
        </label>
        <label className={LABEL}>
          كلمة المرور الجديدة ({MIN_PASSWORD_LENGTH} أحرف فأكثر)
          <input
            type="password"
            value={next}
            onChange={(e) => setNext(e.target.value)}
            autoComplete="new-password"
            className={`${INPUT} mt-1`}
          />
        </label>
        <label className={LABEL}>
          تأكيد كلمة المرور الجديدة
          <input
            type="password"
            value={confirm}
            onChange={(e) => setConfirm(e.target.value)}
            autoComplete="new-password"
            className={`${INPUT} mt-1`}
          />
        </label>
        {note && <p className="text-[13px] text-muted-foreground">{note}</p>}
        <div className="flex items-center gap-3">
          <Button type="submit" disabled={busy} className="min-h-11 rounded-xl px-5">{busy ? "لحظة…" : "تغيير كلمة المرور"}</Button>
          {message && (
            <p role="status" className={`text-sm ${message.ok ? "text-success" : "text-destructive"}`}>
              {message.text}
            </p>
          )}
        </div>
      </form>
    </SurfaceCard>
  );
}
