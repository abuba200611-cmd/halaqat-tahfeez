"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Card, Empty } from "@/components/mosque/ui";
import { DashboardShell } from "@/components/mosque/shell";
import { HomeIcon, SettingsIcon } from "@/components/mosque/icons";
import { ListRow, SectionTitle } from "@/components/ds";
import { PageHeader } from "@/components/mosque/page-header";
import { BuildingIcon } from "@/components/mosque/icons";
import { Button } from "@/components/mosque/ui";
import { ThemeToggle } from "@/components/theme-toggle";

import { BackButton } from "@/components/back-button";
type Mosque = { id: number; name: string; city: string };

/** إعدادات المشرف العام: الحساب + روابط لإعدادات ومزايا كل جامع (الصفحات القائمة) */
export default function MosqueRootSettingsPage() {
  const [admin, setAdmin] = useState<boolean | null>(null);
  const [mosques, setMosques] = useState<Mosque[]>([]);

  useEffect(() => {
    fetch("/api/admin/me")
      .then((res) => res.json())
      .then((d: { admin: boolean }) => {
        setAdmin(d.admin);
        if (d.admin) {
          fetch("/api/mosques")
            .then((r) => r.json())
            .then((m: { mosques?: Mosque[] }) => setMosques(m.mosques ?? []))
            .catch(() => {});
        }
      })
      .catch(() => setAdmin(false));
  }, []);

  async function logout() {
    await fetch("/api/admin/logout", { method: "POST" });
    window.location.href = "/mosque";
  }

  if (admin === null) return <Empty title="جارٍ التحقق…" />;
  if (!admin) {
    return (
      <main className="mx-auto flex w-full max-w-sm flex-col px-4 py-10 text-center text-sm">
        <BackButton force href="/welcome" className="mb-4 self-start" />
        <Link href="/mosque" className="inline-flex min-h-11 items-center justify-center text-accent-ink underline">سجّل دخولك أولاً</Link>
      </main>
    );
  }

  return (
    <DashboardShell
      nav={[
        { href: "/mosque", label: "الرئيسية", icon: <HomeIcon />, group: "top" },
        { href: "/mosque/settings", label: "الإعدادات", icon: <SettingsIcon />, active: true, group: "bottom" },
      ]}
      title="الإعدادات"
      subtitle="الحساب وإعدادات الجوامع"
      userLabel="المشرف العام"
      onLogout={logout}
    >
      <div className="mx-auto w-full max-w-5xl space-y-5">
        <PageHeader title="الإعدادات" subtitle="الحساب وإعدادات الجوامع" />
        <section aria-labelledby="mosques-settings-title">
          <SectionTitle id="mosques-settings-title">إعدادات ومزايا كل جامع</SectionTitle>
          {mosques.length === 0 ? (
            <Card className="p-4">
              <p className="text-sm text-muted-foreground">لا جوامع بعد.</p>
            </Card>
          ) : (
            <Card className="p-1.5">
              <ul className="divide-y divide-border">
                {mosques.map((m) => (
                  <li key={m.id}>
                    <ListRow
                      href={`/mosque/${m.id}/settings`}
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
        <ThemeToggle />
        <section aria-labelledby="account-title">
          <SectionTitle id="account-title">الحساب</SectionTitle>
          <Card className="p-4">
            <Button variant="danger" onClick={logout} className="border-destructive bg-destructive-soft font-semibold">
              تسجيل خروج
            </Button>
          </Card>
        </section>
      </div>
    </DashboardShell>
  );
}
