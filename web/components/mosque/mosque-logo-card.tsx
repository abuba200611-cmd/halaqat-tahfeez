"use client";

import { useRef, useState } from "react";
import { Button, Card } from "./ui";
import { MosqueLogo } from "./mosque-logo";
import { resizeImageForUpload } from "@/lib/client-image-resize";
import { checkLogoFile, LOGO_ACCEPT, LOGO_CLIENT_DIMENSION, LOGO_HELPER_TEXT } from "@/lib/mosque-logo";
import { TrashIcon, UploadIcon } from "../icons";

/** بطاقة «شعار الجامع» بإعدادات الجامع: معاينة، رفع/تغيير، إزالة */
export function MosqueLogoCard({
  mosqueId,
  name,
  version,
  onChange,
}: {
  mosqueId: number;
  name: string;
  /** رقم نسخة الشعار الحالي، أو null/undefined لا شعار */
  version: number | null | undefined;
  onChange: (version: number | null) => void;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const hasLogo = typeof version === "number";

  async function onPick(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    setError(null);
    setMessage(null);
    const invalid = checkLogoFile(file);
    if (invalid) {
      setError(invalid);
      return;
    }
    setBusy(true);
    try {
      // تصغير بالمتصفح ليصل الطلب تحت حد المنصة؛ الخادم يعيد الترميز ويتحقق من جديد
      const resized = await resizeImageForUpload(file, LOGO_CLIENT_DIMENSION).catch(() => file);
      const form = new FormData();
      form.append("logo", resized);
      const res = await fetch(`/api/mosques/${mosqueId}/logo`, { method: "PUT", body: form });
      const data = (await res.json().catch(() => ({}))) as { error?: string; version?: number };
      if (!res.ok) {
        setError(data.error ?? "تعذّر رفع الشعار");
        return;
      }
      onChange(data.version ?? Date.now());
      setMessage("حُفظ الشعار.");
    } catch {
      setError("تعذّر الاتصال بالخادم");
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    setError(null);
    setMessage(null);
    setBusy(true);
    try {
      const res = await fetch(`/api/mosques/${mosqueId}/logo`, { method: "DELETE" });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setError(data.error ?? "تعذّرت إزالة الشعار");
        return;
      }
      onChange(null);
      setMessage("أُزيل الشعار.");
    } catch {
      setError("تعذّر الاتصال بالخادم");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card className="space-y-3 p-4">
      <p className="text-xs text-muted-foreground">
        يظهر بجانب اسم الجامع في لوحة الإدارة. الصيغ المقبولة: {LOGO_HELPER_TEXT}
      </p>

      <div className="flex flex-wrap items-center gap-4">
        <MosqueLogo mosqueId={mosqueId} name={name} version={hasLogo ? version : null} size={72} />
        <div className="flex flex-wrap gap-2">
          <input ref={inputRef} type="file" accept={LOGO_ACCEPT} onChange={onPick} className="sr-only" tabIndex={-1} aria-label="اختيار ملف الشعار" />
          <Button onClick={() => inputRef.current?.click()} disabled={busy} className="inline-flex min-h-11 items-center gap-2">
            <UploadIcon size={18} />
            {busy ? "جارٍ الرفع…" : hasLogo ? "تغيير" : "رفع شعار"}
          </Button>
          {hasLogo && (
            <Button variant="danger" onClick={remove} disabled={busy} className="inline-flex min-h-11 items-center gap-2">
              <TrashIcon size={18} />
              إزالة
            </Button>
          )}
        </div>
      </div>

      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      {message && <p role="status" className="text-sm text-success">{message}</p>}
    </Card>
  );
}
