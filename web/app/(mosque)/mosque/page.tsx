"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Button, Card, Empty } from "@/components/mosque/ui";
import { ListRow, SectionTitle, Skeleton, StatCard } from "@/components/ds";
import { PageHeader } from "@/components/mosque/page-header";
import { inputClass } from "@/components/mosque/mosque-page";
import { DashboardShell } from "@/components/mosque/shell";
import { BuildingIcon, HomeIcon, SettingsIcon } from "@/components/mosque/icons";

type Mosque = { id: number; name: string; city: string; createdAt: string };

export default function HomePage() {
  const [admin, setAdmin] = useState<boolean | null>(null);

  useEffect(() => {
    fetch("/api/admin/me")
      .then((res) => res.json())
      .then((data: { admin: boolean }) => setAdmin(data.admin))
      .catch(() => setAdmin(false));
  }, []);

  if (admin === null) return <Empty title="جارٍ التحقق…" />;
  if (!admin) return <AdminLogin onIn={() => setAdmin(true)} />;
  return <Dashboard onLoggedOut={() => setAdmin(false)} />;
}

function AdminLogin({ onIn }: { onIn: () => void }) {
  const [secret, setSecret] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/admin/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ secret }),
      });
      if (!res.ok) {
        setError("كلمة السر غير صحيحة");
        return;
      }
      onIn();
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center px-4 py-10">
      <h1 className="mb-1 text-center font-display text-2xl font-bold text-primary">إدارة الجامع</h1>
      <p className="mb-5 text-center text-sm text-muted-foreground">
        تنظيم الحلقات وتوزيع الطلاب الجدد
      </p>
      <Card className="p-5">
        <form onSubmit={submit} className="space-y-3">
          <input
            type="password"
            value={secret}
            onChange={(e) => setSecret(e.target.value)}
            placeholder="كلمة السر"
            autoFocus
            required
            className={inputClass}
          />
          {error && <p className="text-sm text-destructive">{error}</p>}
          <Button type="submit" disabled={busy} className="w-full">
            {busy ? "لحظة…" : "دخول"}
          </Button>
        </form>
      </Card>
      <Link href="/mosque-login" className="mt-4 inline-flex min-h-11 items-center justify-center text-center text-sm text-muted-foreground hover:text-foreground">
        مدير جامع؟ سجّل دخولك من هنا
      </Link>
      <Link href="/register-mosque" className="inline-flex min-h-11 items-center justify-center text-center text-sm text-muted-foreground hover:text-foreground">
        جامع جديد؟ سجّل جامعك
      </Link>
      <Link href="/welcome" className="inline-flex min-h-11 items-center justify-center text-center text-sm text-muted-foreground hover:text-foreground">
        → الرجوع للواجهة
      </Link>
    </main>
  );
}

function Dashboard({ onLoggedOut }: { onLoggedOut: () => void }) {
  const [mosques, setMosques] = useState<Mosque[] | null>(null);
  const [name, setName] = useState("");
  const [city, setCity] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function load() {
    fetch("/api/mosques")
      .then((res) => res.json())
      .then((data: { mosques?: Mosque[] }) => setMosques(data.mosques ?? []))
      .catch(() => setMosques([]));
  }

  useEffect(load, []);

  async function logout() {
    await fetch("/api/admin/logout", { method: "POST" });
    onLoggedOut();
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/mosques", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, city }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setError(data.error ?? "تعذّر الإضافة");
        return;
      }
      setName("");
      setCity("");
      load();
    } finally {
      setBusy(false);
    }
  }

  return (
    <DashboardShell
      nav={[
        { href: "/mosque", label: "الرئيسية", icon: <HomeIcon />, active: true, group: "top" },
        { href: "/mosque/settings", label: "الإعدادات", icon: <SettingsIcon />, group: "bottom" },
      ]}
      title="أهلاً بك 👋"
      subtitle="نظرة عامة على كل الجوامع اللي تديرها"
      userLabel="المشرف العام"
      onLogout={logout}
    >
      <div className="mx-auto w-full max-w-5xl space-y-5">
        <PageHeader title="الجوامع" subtitle="نظرة عامة على كل الجوامع اللي تديرها" />
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <StatCard label="عدد الجوامع" value={mosques?.length ?? "—"} />
        </div>

        <section aria-labelledby="add-mosque-title">
        <SectionTitle id="add-mosque-title">إضافة جامع جديد</SectionTitle>
        <Card className="p-4">
          <p className="mb-3 text-[13px] text-muted-foreground">اسم الجامع كافٍ للبدء</p>
          <form onSubmit={submit} className="grid gap-3 sm:grid-cols-3">
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="اسم الجامع"
              required
              className={inputClass}
            />
            <input
              value={city}
              onChange={(e) => setCity(e.target.value)}
              placeholder="المدينة (اختياري)"
              className={inputClass}
            />
            <Button type="submit" disabled={busy} className="min-h-12">
              {busy ? "لحظة…" : "إضافة"}
            </Button>
          </form>
          {error && <p className="mt-2 text-sm text-destructive">{error}</p>}
        </Card>
        </section>

        <section aria-labelledby="mosques-title">
          <SectionTitle id="mosques-title">الجوامع</SectionTitle>
          {mosques === null ? (
            <div className="space-y-2" role="status" aria-label="جارٍ التحميل…">
              <Skeleton className="h-16" />
              <Skeleton className="h-16" />
            </div>
          ) : mosques.length === 0 ? (
            <Empty title="ما فيه جوامع بعد — أضف أول واحد فوق." />
          ) : (
            <Card className="p-1.5">
              <ul className="divide-y divide-border">
                {mosques.map((m) => (
                  <li key={m.id}>
                    <ListRow
                      href={`/mosque/${m.id}`}
                      icon={<BuildingIcon className="h-5 w-5" />}
                      title={m.name}
                      sub={m.city || undefined}
                    />
                  </li>
                ))}
              </ul>
            </Card>
          )}
        </section>
      </div>
    </DashboardShell>
  );
}
