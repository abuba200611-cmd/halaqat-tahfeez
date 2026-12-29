"use client";

import { useEffect, useState } from "react";
import { ListRow, SectionTitle, SurfaceCard } from "@/components/ds";
import { HelpIcon, MessageIcon } from "@/components/icons";
import { Button } from "@/components/ui";
import { PushToggle } from "@/components/push-toggle";
import { BuddyResetSetting, ClassmatesVisibleSetting, StageSetting } from "@/components/halaqah-settings";
import { CapacitySetting } from "@/components/capacity-setting";
import { ThemeToggle } from "@/components/theme-toggle";
import { ProfileNameForm } from "@/components/profile-name-form";
import { PasswordChangeForm } from "@/components/password-change-form";
import { JoinMosqueBox } from "@/components/join-mosque-box";
import { DataDeletionCard } from "@/components/data-deletion-card";
import { useStudents } from "@/lib/store";
import { useTeacherNav } from "@/components/teacher-nav-context";
import { roleLabelAr } from "@/lib/halaqah-scope";

type Me = { teacherName?: string; halaqahName?: string; role?: "supervisor" | "assistant"; email?: string | null };

const CONFIRM_WORD = "مسح";

/** منطقة الخطر — مسح كل طلاب الحلقة؛ يتطلب كتابة كلمة التأكيد حرفياً */
function DangerZone() {
  const { students, loading, clear } = useStudents();
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const [done, setDone] = useState(false);

  const hasStudents = students.length > 0;
  if (loading || (!hasStudents && !done)) return null;

  const matches = text.trim() === CONFIRM_WORD;

  function confirmClear() {
    if (!matches) return;
    clear();
    setOpen(false);
    setText("");
    setDone(true);
  }

  return (
    <section className="space-y-3" aria-labelledby="set-danger">
      <h2 id="set-danger" className="mb-2.5 text-[15px] font-semibold text-destructive">منطقة الخطر</h2>
      <SurfaceCard padding="md" className="space-y-3 border-destructive text-sm">
        {done && !hasStudents ? (
          <p className="text-[13px] leading-relaxed text-success" role="status">تم مسح جميع طلاب الحلقة.</p>
        ) : (
          <>
            <p className="text-[13px] leading-relaxed text-muted-foreground">
              يزيل هذا كل طلاب الحلقة من التطبيق. سجلاتهم تبقى محفوظة عندنا، لكن استرجاعها ما يتم من التطبيق ويحتاج التواصل مع إدارة المنصة.
            </p>
            {open ? (
              <div className="space-y-2">
                <label className="block">
                  <span className="block text-[13px] font-medium text-foreground">اكتب كلمة «{CONFIRM_WORD}» للتأكيد</span>
                  <input
                    value={text}
                    onChange={(e) => setText(e.target.value)}
                    autoComplete="off"
                    className="mt-1 min-h-11 w-full rounded-xl border border-border bg-background px-3 text-base text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                  />
                </label>
                <div className="flex flex-wrap gap-2">
                  <Button variant="danger" onClick={confirmClear} disabled={!matches} className="min-h-11 rounded-xl px-4">
                    تأكيد مسح كل الطلاب
                  </Button>
                  <Button variant="ghost" onClick={() => { setOpen(false); setText(""); }} className="min-h-11 rounded-xl px-4">
                    تراجع
                  </Button>
                </div>
              </div>
            ) : (
              <Button variant="danger" onClick={() => setOpen(true)} className="min-h-11 rounded-xl px-4">
                مسح كل الطلاب
              </Button>
            )}
          </>
        )}
      </SurfaceCard>
    </section>
  );
}

/** الإعدادات — تجمع خيارات الحلقة والحساب الموجودة أصلاً؛ كل عنصر يربط بمسار/واجهة قائمة */
export default function TeacherSettingsPage() {
  const { hasMosque, access } = useTeacherNav();
  const scoped = access?.permissionScoped === true;
  const [me, setMe] = useState<Me | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    fetch("/api/auth/me")
      .then((res) => res.json())
      .then((data: { teacher: Me | null }) => setMe(data.teacher))
      .catch(() => {});
  }, []);

  async function logoutAll() {
    if (!window.confirm("سيُنهى تسجيل دخولك على كل الأجهزة. متابعة؟")) return;
    setBusy(true);
    try {
      await fetch("/api/auth/logout-all", { method: "POST" });
      window.location.href = "/";
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-5">
      <header>
        <h1 className="font-display text-[34px] font-bold leading-[1.4] pb-[0.3em]">الإعدادات</h1>
        <p className="mt-1 text-[13px] text-muted-foreground">الحلقة والإشعارات والحساب والمظهر.</p>
      </header>

      <div className="grid items-start gap-5 lg:grid-cols-2">
        <div className="space-y-5">
          <section aria-labelledby="set-halaqah">
            <SectionTitle id="set-halaqah">إعدادات الحلقة</SectionTitle>
            <div className="space-y-3">
              <StageSetting />
              <CapacitySetting />
              <BuddyResetSetting />
              <ClassmatesVisibleSetting />
            </div>
          </section>

          {hasMosque && (
            <section aria-labelledby="set-mosque">
              <SectionTitle id="set-mosque">الجامع</SectionTitle>
              <JoinMosqueBox />
            </section>
          )}

          <section aria-labelledby="set-notify">
            <SectionTitle id="set-notify">الإشعارات</SectionTitle>
            <SurfaceCard padding="md" className="flex flex-wrap items-center justify-between gap-3">
              <span className="text-base font-semibold leading-tight">إشعارات أوراد الطلاب على هذا الجهاز</span>
              <PushToggle />
            </SurfaceCard>
          </section>

          <ThemeToggle />
        </div>

        <div className="space-y-5">
          <section aria-labelledby="set-account">
            <SectionTitle id="set-account">الحساب</SectionTitle>
            <div className="space-y-3">
              <SurfaceCard padding="xs">
                {me && (
                  <p className="px-3 pb-1 pt-3 text-sm text-muted-foreground">
                    {me.teacherName || "معلّم"} — {me.role ? roleLabelAr(me.role, scoped) : "معلّم"} · {me.halaqahName}
                  </p>
                )}
                <ul className="divide-y divide-border">
                  <li>
                    <ListRow href="/help" icon={<HelpIcon size={20} />} title="كيف أستخدم المنصة؟" />
                  </li>
                  <li>
                    <ListRow href="/suggest" icon={<MessageIcon size={20} />} title="اقتراح / بلاغ" />
                  </li>
                </ul>
                <div className="p-3">
                  <Button variant="ghost" onClick={logoutAll} disabled={busy} className="min-h-11 rounded-xl px-4 text-[13px]">
                    {busy ? "لحظة…" : "تسجيل الخروج من كل الأجهزة"}
                  </Button>
                </div>
              </SurfaceCard>
              {me && <ProfileNameForm key={me.teacherName ?? ""} endpoint="/api/teacher/profile" initialName={me.teacherName ?? ""} />}
              <PasswordChangeForm endpoint="/api/auth/change-password" />
            </div>
          </section>

          <DataDeletionCard kind="teacher" />

          {/* المسح للمشرف فقط (الخادم يرفض غيره) — لا نعرضه للمعلّم حتى لا يرى نجاحاً كاذباً */}
          {me?.role === "supervisor" && <DangerZone />}
        </div>
      </div>
    </div>
  );
}
