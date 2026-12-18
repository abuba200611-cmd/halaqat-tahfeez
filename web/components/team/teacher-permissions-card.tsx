"use client";

import { useId, useState } from "react";
import { Switch } from "@/components/ds";
import { teamErrorMessage } from "@/lib/team/ui-messages";

/*
  بطاقة صلاحيات معلّم واحد (009، FR-024، SC-002): مفتاح تبديل لكل صلاحية. فتح البطاقة ثم مفتاح = ضغطتان.
  التبديل متفائل مع تراجع عند الفشل. الواجهة لا تقرّر الصلاحية: الخادم هو الحكم، ونعرض رسالته.
*/

export type TeamPermission = {
  key: string;
  labelAr: string;
  descAr: string;
  granted: boolean;
  overridden: boolean;
};

function PermissionRow({
  permission,
  busy,
  onToggle,
}: {
  permission: TeamPermission;
  busy: boolean;
  onToggle: (key: string, next: boolean) => void;
}) {
  const labelId = useId();
  const descId = useId();
  return (
    <li className="flex items-start gap-3 py-2.5">
      <div className="min-w-0 flex-1">
        <p id={labelId} className="text-sm font-semibold leading-snug text-foreground">
          {permission.labelAr}
          {permission.overridden && <span className="ms-2 text-xs font-medium text-accent-ink">معدّلة</span>}
        </p>
        <p id={descId} className="mt-0.5 text-[13px] leading-relaxed text-muted-foreground">
          {permission.descAr}
        </p>
      </div>
      <Switch
        checked={permission.granted}
        disabled={busy}
        onCheckedChange={(next) => onToggle(permission.key, next)}
        aria-labelledby={labelId}
        aria-describedby={descId}
      />
    </li>
  );
}

export function TeacherPermissionsCard({
  teacherId,
  permissions,
  onChanged,
}: {
  teacherId: number;
  permissions: TeamPermission[];
  /** بعد نجاح الحفظ: القائمة الأم تحدّث حالتها وتعيد جلب السجل */
  onChanged: (key: string, granted: boolean) => void;
}) {
  const [local, setLocal] = useState(permissions);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [message, setMessage] = useState<{ tone: "ok" | "error"; text: string } | null>(null);

  async function toggle(key: string, next: boolean) {
    const previous = local;
    setMessage(null);
    setBusyKey(key);
    setLocal(previous.map((p) => (p.key === key ? { ...p, granted: next } : p)));
    try {
      const res = await fetch(`/api/team/members/${teacherId}/permissions`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ key, granted: next }),
      });
      if (!res.ok) {
        const data = (await res.json().catch(() => null)) as { error?: string; code?: string } | null;
        setLocal(previous);
        setMessage({ tone: "error", text: teamErrorMessage(data) });
        return;
      }
      setLocal((cur) => cur.map((p) => (p.key === key ? { ...p, overridden: true } : p)));
      setMessage({ tone: "ok", text: next ? "تم منح الصلاحية" : "تم سحب الصلاحية" });
      onChanged(key, next);
    } catch {
      setLocal(previous);
      setMessage({ tone: "error", text: "تعذّر الاتصال بالخادم" });
    } finally {
      setBusyKey(null);
    }
  }

  return (
    <div>
      <p
        role={message?.tone === "error" ? "alert" : "status"}
        className={`min-h-5 text-[13px] ${message?.tone === "error" ? "text-destructive" : "text-success"}`}
      >
        {message?.text ?? ""}
      </p>
      <ul className="divide-y divide-border">
        {local.map((p) => (
          <PermissionRow key={p.key} permission={p} busy={busyKey === p.key} onToggle={toggle} />
        ))}
      </ul>
    </div>
  );
}
