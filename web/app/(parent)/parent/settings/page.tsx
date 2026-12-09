"use client";

import Link from "next/link";
import { ListRow, SectionTitle, Skeleton, SurfaceCard } from "@/components/ds";
import { HelpIcon, LogoutIcon, MessageIcon } from "@/components/icons";
import { useParentSession } from "@/components/parent-shell";
import { ParentPushToggle } from "@/components/parent-push-toggle";
import { ParentWhatsappCard } from "@/components/parent-whatsapp-card";
import { ThemeToggle } from "@/components/theme-toggle";
import { ProfileNameForm } from "@/components/profile-name-form";
import { PasswordChangeForm } from "@/components/password-change-form";
import { DataDeletionCard } from "@/components/data-deletion-card";

/** إعدادات ولي الأمر — تجمع الإشعارات وواتساب والحساب من مكوّنات قائمة */
export default function ParentSettingsPage() {
  const { parent, checking, logout } = useParentSession();

  if (checking) return <Skeleton className="h-40" />;
  if (!parent) {
    return (
      <p className="text-sm text-muted-foreground">
        سجّل دخولك أولاً من{" "}
        <Link
          href="/parent/login"
          className="font-semibold text-accent-ink underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
        >
          صفحة الدخول
        </Link>
        .
      </p>
    );
  }

  return (
    <div className="space-y-5">
      <header>
        <h1 className="font-display text-[34px] font-bold leading-[1.4] pb-[0.3em]">الإعدادات</h1>
        <p className="mt-1 text-[13px] text-muted-foreground">الإشعارات والمظهر والحساب.</p>
      </header>

      <div className="grid items-start gap-5 lg:grid-cols-2">
        <div className="space-y-5">
          <section aria-labelledby="set-push">
            <SectionTitle id="set-push">إشعارات هذا الجهاز</SectionTitle>
            <SurfaceCard padding="md">
              <ParentPushToggle />
            </SurfaceCard>
          </section>
          <ParentWhatsappCard />
          <ThemeToggle />
        </div>

        <div className="space-y-5">
          <section aria-labelledby="set-account">
            <SectionTitle id="set-account">الحساب</SectionTitle>
            <SurfaceCard padding="xs">
              <p className="px-3 pb-1 pt-3 text-sm text-muted-foreground">
                {parent.name} — {parent.email}
              </p>
              <ul className="divide-y divide-border">
                <li>
                  <ListRow href="/parent/help" icon={<HelpIcon size={20} />} title="كيف أستخدم المنصة؟" />
                </li>
                <li>
                  <ListRow href="/parent/suggest" icon={<MessageIcon size={20} />} title="اقتراح / بلاغ" />
                </li>
              </ul>
              <div className="p-3">
                <button
                  type="button"
                  onClick={logout}
                  className="ink-press flex min-h-11 cursor-pointer items-center gap-2 rounded-xl border border-destructive bg-destructive-soft px-4 text-sm font-semibold text-destructive focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                >
                  <LogoutIcon size={16} />
                  تسجيل خروج
                </button>
              </div>
            </SurfaceCard>
          </section>
          <ProfileNameForm key={parent.name} endpoint="/api/parent-auth/profile" initialName={parent.name} />
          <PasswordChangeForm endpoint="/api/parent-auth/change-password" />
          <DataDeletionCard kind="parent" />
        </div>
      </div>
    </div>
  );
}
