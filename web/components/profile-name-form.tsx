"use client";

import { useState } from "react";
import { SurfaceCard } from "@/components/ds";
import { Button } from "@/components/ui";
import { DISPLAY_NAME_MAX, normalizeDisplayName } from "@/lib/account-settings";

/** حقل إدخال موحّد (≥44px) */
const INPUT =
  "min-h-11 w-full rounded-xl border border-border bg-background px-3 text-base text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring";
const LABEL = "block text-[13px] font-medium text-foreground";

/** تعديل اسم العرض — يرسل `{ name }` فقط للمسار المعطى (الهوية من الجلسة بالخادم) */
export function ProfileNameForm({
  endpoint,
  initialName,
  onSaved,
}: {
  endpoint: string;
  initialName: string;
  onSaved?: (name: string) => void;
}) {
  const [name, setName] = useState(initialName);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  async function save(event: React.FormEvent) {
    event.preventDefault();
    const checked = normalizeDisplayName(name);
    if (!checked.ok) {
      setMessage({ ok: false, text: checked.error });
      return;
    }
    setBusy(true);
    setMessage(null);
    try {
      const res = await fetch(endpoint, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: checked.name }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string; name?: string };
      if (!res.ok) {
        setMessage({ ok: false, text: data.error ?? "تعذّر حفظ الاسم" });
        return;
      }
      setName(data.name ?? checked.name);
      setMessage({ ok: true, text: "تم حفظ الاسم" });
      onSaved?.(data.name ?? checked.name);
    } catch {
      setMessage({ ok: false, text: "تعذّر الاتصال بالخادم" });
    } finally {
      setBusy(false);
    }
  }

  return (
    <SurfaceCard padding="md">
      <form onSubmit={save} className="space-y-3">
        <h2 className="text-[15px] font-semibold">الاسم</h2>
        <label className={LABEL}>
          اسم العرض
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            maxLength={DISPLAY_NAME_MAX + 20}
            autoComplete="name"
            className={`${INPUT} mt-1`}
          />
        </label>
        <div className="flex items-center gap-3">
          <Button type="submit" disabled={busy} className="min-h-11 rounded-xl px-5">{busy ? "لحظة…" : "حفظ الاسم"}</Button>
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
