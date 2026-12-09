"use client";

import { useState } from "react";
import Link from "next/link";
import { SectionTitle, SurfaceCard } from "@/components/ds";
import { Button } from "@/components/ui";
import { ThemeToggle } from "@/components/theme-toggle";
import { DevHeader } from "@/components/dev/parts";

const LINK =
  "inline-flex min-h-11 items-center font-semibold text-accent-ink hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring";

/** إعدادات لوحة المطوّر: الجلسة والروابط السريعة لصفحات النظام القائمة */
export default function DevSettingsPage() {
  const [busy, setBusy] = useState(false);

  async function logout() {
    setBusy(true);
    try {
      await fetch("/api/admin/logout", { method: "POST" });
      window.location.href = "/admin";
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-5">
      <DevHeader title="الإعدادات" sub="الجلسة والمظهر وروابط النظام" />

      <section aria-labelledby="dev-settings-system">
        <SectionTitle id="dev-settings-system">النظام</SectionTitle>
        <SurfaceCard className="px-4 py-1">
          <ul className="divide-y divide-border text-sm">
            <li>
              <SettingsLink href="/dev/help">كيف أستخدم اللوحة؟</SettingsLink>
            </li>
            <li>
              <SettingsLink href="/dev/health">صحة النظام</SettingsLink>
            </li>
            <li>
              <SettingsLink href="/dev/audit">سجل التدقيق</SettingsLink>
            </li>
            <li>
              <SettingsLink href="/dev/mosques">الجوامع ومزاياها</SettingsLink>
            </li>
          </ul>
        </SurfaceCard>
      </section>

      <ThemeToggle />

      <section aria-labelledby="dev-settings-session">
        <SectionTitle id="dev-settings-session">الجلسة</SectionTitle>
        <SurfaceCard className="p-4">
          <Button type="button" variant="danger" onClick={logout} disabled={busy} className="min-h-11 px-4">
            {busy ? "…" : "تسجيل خروج"}
          </Button>
        </SurfaceCard>
      </section>
    </div>
  );
}

function SettingsLink({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <Link href={href} className={`${LINK} w-full`}>
      {children}
    </Link>
  );
}
