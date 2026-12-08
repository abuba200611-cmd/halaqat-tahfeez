"use client";

import { ListRow, SectionTitle, SurfaceCard } from "@/components/ds";
import { useStudentLogout, useStudentSession } from "@/components/student-gate";
import { useStudentNav } from "@/components/student-nav-context";
import { StudentPushToggle } from "@/components/student-push-toggle";
import { HelpIcon, LogoutIcon } from "@/components/icons";
import { ThemeToggle } from "@/components/theme-toggle";
import { DataDeletionCard } from "@/components/data-deletion-card";
import { isChildStudent } from "@/lib/student-nav";

/** "الإعدادات" — التذكير اليومي وتسجيل الخروج (STEP 58)، كان زر الإشعارات مبعثراً برأس الرئيسية */
export default function StudentSettingsPage() {
  const student = useStudentSession();
  const logout = useStudentLogout();
  const nav = useStudentNav();
  const child = nav ? isChildStudent(nav) : false;

  return (
    <div className="space-y-5">
      <header>
        <h1 className={`font-display font-bold leading-[1.4] pb-[0.3em] ${child ? "text-[38px]" : "text-[34px]"}`}>الإعدادات</h1>
        <p className={`mt-1 text-muted-foreground ${child ? "text-base" : "text-[13px]"}`}>التذكير والمظهر والحساب.</p>
      </header>

      <div className="grid items-start gap-5 lg:grid-cols-2">
        <div className="space-y-5">
          <section aria-labelledby="set-reminder">
            <SectionTitle id="set-reminder">التذكير اليومي</SectionTitle>
            <SurfaceCard padding="md">
              <StudentPushToggle large={child} />
            </SurfaceCard>
          </section>

          <ThemeToggle />
        </div>

        <div className="space-y-5">
          <section aria-labelledby="set-account">
            <SectionTitle id="set-account">الحساب</SectionTitle>
            <SurfaceCard padding="xs">
              <p className={`px-3 pb-1 pt-3 text-muted-foreground ${child ? "text-base" : "text-sm"}`}>
                {student?.name} — {student?.halaqahName || "بلا حلقة"}
              </p>
              <ul className="divide-y divide-border">
                <li>
                  <ListRow href="/student/help" icon={<HelpIcon size={20} />} title="كيف أستخدم المنصة؟" />
                </li>
              </ul>
              <div className="p-3">
                <button
                  type="button"
                  onClick={logout}
                  className={`ink-press flex cursor-pointer items-center gap-2 rounded-xl border border-destructive bg-destructive-soft px-4 font-semibold text-destructive focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring ${
                    child ? "min-h-14 text-base" : "min-h-11 text-sm"
                  }`}
                >
                  <LogoutIcon size={child ? 20 : 16} />
                  تسجيل خروج
                </button>
              </div>
            </SurfaceCard>
          </section>

          <DataDeletionCard kind="student" />
        </div>
      </div>
    </div>
  );
}
