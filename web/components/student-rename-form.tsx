"use client";

import { useState } from "react";
import { SurfaceCard } from "@/components/ds";
import { Button } from "@/components/ui";
import { DISPLAY_NAME_MAX, normalizeDisplayName } from "@/lib/account-settings";

/** تعديل اسم الطالب (للمشرف): في صفحة الطلاب وفي ملف الطالب */
export function StudentRenameForm({
  studentId,
  currentName,
  onClose,
  onSaved,
}: {
  studentId: string;
  currentName: string;
  onClose: () => void;
  onSaved: (name: string) => void;
}) {
  const [name, setName] = useState(currentName);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function save(event: React.FormEvent) {
    event.preventDefault();
    const checked = normalizeDisplayName(name);
    if (!checked.ok) {
      setError(checked.error);
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/students/name", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ studentId, name: checked.name }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string; name?: string };
      if (!res.ok) {
        setError(data.error ?? "تعذّر حفظ الاسم");
        return;
      }
      onSaved(data.name ?? checked.name);
    } catch {
      setError("تعذّر الاتصال بالخادم");
    } finally {
      setBusy(false);
    }
  }

  return (
    <SurfaceCard padding="md" className="no-print" role="group" aria-labelledby="rename-title">
      <form onSubmit={save} className="space-y-3">
        <h2 id="rename-title" className="text-[15px] font-semibold">
          تعديل اسم الطالب: <span className="font-naskh">{currentName}</span>
        </h2>
        <label className="block">
          <span className="mb-1 block text-[13px] text-muted-foreground">الاسم الصحيح</span>
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            maxLength={DISPLAY_NAME_MAX}
            autoComplete="off"
            autoFocus
            required
            className="min-h-11 w-full rounded-xl border border-border bg-background px-3 text-base text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
          />
        </label>
        <p className="text-[13px] text-muted-foreground">
          يظهر الاسم الجديد للطالب وولي أمره وفريق الحلقة. حفظه وحضوره واسم دخوله لا يتغيّر، والشهادات الصادرة تبقى بالاسم القديم.
        </p>
        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}
        <div className="flex flex-wrap gap-2">
          <Button type="submit" disabled={busy || name.trim() === "" || name.trim() === currentName} className="min-h-11 px-5">
            {busy ? "لحظة…" : "حفظ الاسم"}
          </Button>
          <Button type="button" variant="ghost" onClick={onClose} disabled={busy} className="min-h-11 px-5">
            رجوع
          </Button>
        </div>
      </form>
    </SurfaceCard>
  );
}
