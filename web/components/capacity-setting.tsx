"use client";

import { useEffect, useId, useState } from "react";
import { SurfaceCard } from "@/components/ds";
import { Button } from "@/components/ui";
import { MAX_CAPACITY } from "@/lib/enrollment";
import { toLatinDigits } from "@/lib/latin-input";

type CapacityData = { capacity: number | null; count: number; hasMosque: boolean; role: "supervisor" | "assistant" };

/** إعداد الحلقة: الحد الأعلى لعدد الطلاب — مشرف الحلقة المستقلة يغيّره، وغيره يراه فقط */
export function CapacitySetting() {
  const inputId = useId();
  const descId = useId();
  const [data, setData] = useState<CapacityData | null>(null);
  const [value, setValue] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    fetch("/api/teacher/capacity")
      .then((res) => (res.ok ? res.json() : null))
      .then((loaded: CapacityData | null) => {
        if (!loaded) return;
        setData(loaded);
        setValue(loaded.capacity?.toString() ?? "");
      })
      .catch(() => {});
  }, []);

  if (!data) return null;

  const editable = data.role === "supervisor" && !data.hasMosque;
  const full = data.capacity !== null && data.count >= data.capacity;

  async function save(event: React.FormEvent) {
    event.preventDefault();
    const text = value.trim();
    const capacity = text === "" ? null : Number(text);
    setBusy(true);
    setError(null);
    setSaved(false);
    try {
      const res = await fetch("/api/teacher/capacity", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ capacity }),
      });
      if (!res.ok) {
        const reply = (await res.json().catch(() => ({}))) as { error?: string };
        setError(reply.error ?? "تعذّر حفظ العدد");
        return;
      }
      setData((prev) => (prev ? { ...prev, capacity } : prev));
      setSaved(true);
    } catch {
      setError("تعذّر الاتصال بالخادم");
    } finally {
      setBusy(false);
    }
  }

  return (
    <SurfaceCard padding="md" className="no-print">
      <form onSubmit={save}>
        <label htmlFor={inputId} className="block text-base font-semibold leading-tight">
          الحد الأعلى لعدد الطلاب
        </label>
        <p id={descId} className="mt-0.5 text-[13px] text-muted-foreground">
          إذا اكتمل العدد، ما يقدر طالب جديد ينضم بالرابط، وتطلع له رسالة يتواصل مع مشرف الحلقة. اتركه فارغاً بلا حد.
        </p>
        <div className="mt-3 flex items-center gap-2">
          <input
            id={inputId}
            aria-describedby={descId}
            value={value}
            onChange={(e) => {
              setValue(toLatinDigits(e.target.value).replace(/\D/g, "").slice(0, String(MAX_CAPACITY).length));
              setSaved(false);
            }}
            inputMode="numeric"
            placeholder="بلا حد"
            disabled={!editable || busy}
            className="min-h-11 w-28 rounded-xl border border-border bg-background px-3 text-base text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:opacity-60"
          />
          {editable && (
            <Button type="submit" disabled={busy || value === (data.capacity?.toString() ?? "")} className="min-h-11 rounded-xl px-4">
              {busy ? "يُحفظ…" : "حفظ"}
            </Button>
          )}
        </div>
      </form>
      <p className="tabular mt-2 text-[13px] text-muted-foreground" role="status">
        {saved ? "تم الحفظ. " : ""}
        عدد الطلاب الآن: {data.count}
        {full ? " — العدد مكتمل، الانضمام بالرابط متوقف." : ""}
      </p>
      {!editable && (
        <p className="mt-1 text-[13px] text-muted-foreground">
          {data.hasMosque ? "عدد طلاب حلقات الجامع تحدده إدارة الجامع." : "التغيير متاح لمشرف الحلقة فقط."}
        </p>
      )}
      {error && <p role="alert" className="mt-2 text-[13px] text-destructive">{error}</p>}
    </SurfaceCard>
  );
}
