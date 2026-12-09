"use client";

import { useState } from "react";
import { Badge, Button } from "@/components/ui";
import { SectionTitle, Switch, SurfaceCard } from "@/components/ds";
import { DevAlert, DevHeader, DevLoading } from "@/components/dev/parts";
import { callApi, useApi } from "@/components/mosque/use-api";

type MosqueCard = {
  id: number;
  name: string;
  city: string;
  createdAt: string;
  halaqahs: { id: number; name: string; teacher: string }[];
  adminUsername: string | null;
  features: { key: string; nameAr: string; enabled: boolean; status: string }[];
};

export default function DevMosquesPage() {
  const { data, loading, reload } = useApi<{ mosques: MosqueCard[] }>("/api/dev/mosques");
  const mosques = data?.mosques ?? null;

  return (
    <div className="space-y-5">
      <DevHeader title="الجوامع" sub="إنشاء الجوامع، حلقاتها، حساب مديرها، ومصفوفة مزاياها." />
      <CreateMosqueCard onCreated={reload} />
      {loading && !mosques && <DevLoading />}
      {mosques && (
        <section aria-labelledby="dev-mosques-list">
          <SectionTitle id="dev-mosques-list">{`الجوامع (${mosques.length})`}</SectionTitle>
          <div className="space-y-3">
            {mosques.map((mosque) => (
              <MosqueRow key={mosque.id} mosque={mosque} onChanged={reload} />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}

function CreateMosqueCard({ onCreated }: { onCreated: () => void }) {
  const [name, setName] = useState("");
  const [city, setCity] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      // نفس مسار الإنشاء القائم — بلا ازدواج
      const result = await callApi("/api/mosques", "POST", { name, city });
      if (!result.ok) {
        setError(result.error);
        return;
      }
      setName("");
      setCity("");
      onCreated();
    } finally {
      setBusy(false);
    }
  }

  return (
    <section aria-labelledby="dev-mosques-create">
      <SectionTitle id="dev-mosques-create">إضافة جامع جديد</SectionTitle>
      <SurfaceCard className="p-4">
      <form onSubmit={submit} className="grid gap-3 sm:grid-cols-3">
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="اسم الجامع"
          required
          className="h-12 w-full rounded-xl border border-border bg-surface px-3.5 text-base focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
        />
        <input
          value={city}
          onChange={(e) => setCity(e.target.value)}
          placeholder="المدينة (اختياري)"
          className="h-12 w-full rounded-xl border border-border bg-surface px-3.5 text-base focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
        />
        <Button type="submit" disabled={busy} className="h-12 text-base">
          {busy ? "لحظة…" : "إضافة"}
        </Button>
      </form>
      {error && (
        <div className="mt-3">
          <DevAlert>{error}</DevAlert>
        </div>
      )}
      </SurfaceCard>
    </section>
  );
}

function MosqueRow({ mosque, onChanged }: { mosque: MosqueCard; onChanged: () => void }) {
  const [open, setOpen] = useState(false);

  return (
    <SurfaceCard className="p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          className="min-h-11 cursor-pointer rounded-lg text-right focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
        >
          <p className="font-semibold">
            {mosque.name} <span className="text-xs font-normal text-muted-foreground">#{mosque.id}</span>
          </p>
          <p className="text-xs text-muted-foreground">
            {mosque.city ? `${mosque.city} · ` : ""}
            {mosque.halaqahs.length} حلقة
            {mosque.adminUsername ? ` · مدير: ${mosque.adminUsername}` : " · بلا حساب مدير"}
          </p>
        </button>
        <div className="flex items-center gap-2">
          <a href={`/mosque/${mosque.id}`} target="_blank" rel="noreferrer">
            <Button variant="ghost" type="button" className="min-h-11 px-4">
              فتح لوحة الجامع ↗
            </Button>
          </a>
          <Button variant="ghost" type="button" onClick={() => setOpen((v) => !v)} className="min-h-11 px-4">
            {open ? "إخفاء" : "التفاصيل"}
          </Button>
        </div>
      </div>

      {open && (
        <div className="mt-4 space-y-4 border-t border-border pt-4">
          <div>
            <h3 className="mb-2 text-[15px] font-semibold text-muted-foreground">الحلقات المرتبطة</h3>
            {mosque.halaqahs.length === 0 ? (
              <p className="text-xs text-muted-foreground">لا حلقات مرتبطة بعد.</p>
            ) : (
              <ul className="flex flex-wrap gap-2">
                {mosque.halaqahs.map((h) => (
                  <li key={h.id}>
                    <Badge>
                      {h.name}
                      {h.teacher ? ` — ${h.teacher}` : ""}
                    </Badge>
                  </li>
                ))}
              </ul>
            )}
          </div>
          <AdminAccountCard mosque={mosque} />
          <FeatureMatrix mosque={mosque} onChanged={onChanged} />
        </div>
      )}
    </SurfaceCard>
  );
}

function AdminAccountCard({ mosque }: { mosque: MosqueCard }) {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    setDone(false);
    try {
      // نفس مسار إنشاء/استبدال حساب المدير القائم
      const result = await callApi(`/api/mosques/${mosque.id}/admin-account`, "POST", { username, password });
      if (!result.ok) {
        setError(result.error);
        return;
      }
      setUsername("");
      setPassword("");
      setDone(true);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div>
      <h3 className="mb-2 text-[15px] font-semibold text-muted-foreground">
        حساب المدير {mosque.adminUsername ? `(الحالي: ${mosque.adminUsername})` : "(لا يوجد)"}
      </h3>
      <form onSubmit={submit} className="grid gap-3 sm:grid-cols-3">
        <input
          value={username}
          onChange={(e) => setUsername(e.target.value)}
          placeholder="اسم المستخدم"
          required
          dir="ltr"
          className="h-12 w-full rounded-xl border border-border bg-surface px-3.5 text-base focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
        />
        <input
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          placeholder="كلمة المرور (٨+)"
          type="password"
          required
          dir="ltr"
          className="h-12 w-full rounded-xl border border-border bg-surface px-3.5 text-base focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
        />
        <Button type="submit" disabled={busy} className="h-12 text-base">
          {busy ? "لحظة…" : mosque.adminUsername ? "استبدال" : "إنشاء"}
        </Button>
      </form>
      {error && (
        <div className="mt-3">
          <DevAlert>{error}</DevAlert>
        </div>
      )}
      {done && (
        <p role="status" className="mt-3 rounded-xl bg-success-soft px-3 py-2 text-sm text-success">
          حُفظ الحساب الجديد.
        </p>
      )}
    </div>
  );
}

function FeatureMatrix({ mosque, onChanged }: { mosque: MosqueCard; onChanged: () => void }) {
  const [busyKey, setBusyKey] = useState<string | null>(null);

  async function toggle(key: string, enabled: boolean) {
    setBusyKey(key);
    try {
      // نفس مسار التبديل القائم — يكتب سجل التدقيق من هناك
      await callApi(`/api/mosques/${mosque.id}/features`, "PATCH", { key, enabled });
      onChanged();
    } finally {
      setBusyKey(null);
    }
  }

  return (
    <div>
      <h3 className="mb-2 text-[15px] font-semibold text-muted-foreground">مصفوفة المزايا</h3>
      <ul className="divide-y divide-border rounded-2xl border border-border">
        {mosque.features.map((feature) => (
          <li key={feature.key} className="flex min-h-14 items-center justify-between gap-2 px-3 py-2">
            <div>
              <p id={`feature-${mosque.id}-${feature.key}`} className="text-sm font-medium">
                {feature.nameAr}
              </p>
              <p className="text-xs text-muted-foreground">{feature.status === "soon" ? "قريباً — لا يمكن تفعيلها" : feature.key}</p>
            </div>
            {feature.status === "soon" ? (
              <Badge tone="warn">قريباً</Badge>
            ) : (
              <Switch
                checked={feature.enabled}
                disabled={busyKey === feature.key}
                onCheckedChange={(next) => toggle(feature.key, next)}
                aria-labelledby={`feature-${mosque.id}-${feature.key}`}
              />
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}
