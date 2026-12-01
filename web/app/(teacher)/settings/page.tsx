"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Button, Card } from "@/components/ui";
import { PushToggle } from "@/components/push-toggle";
import { BuddyResetSetting, ClassmatesVisibleSetting, StageSetting } from "@/components/halaqah-settings";
import { ThemeToggle } from "@/components/theme-toggle";
import { ProfileNameForm } from "@/components/profile-name-form";
import { PasswordChangeForm } from "@/components/password-change-form";
import { JoinMosqueBox } from "@/components/join-mosque-box";
import { DataDeletionCard } from "@/components/data-deletion-card";
import { useStudents } from "@/lib/store";
import { useTeacherNav } from "@/components/teacher-nav-context";

type Me = { teacherName?: string; halaqahName?: string; role?: "supervisor" | "assistant"; email?: string | null };

const LINK = "font-semibold text-accent-ink underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring";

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
      <h2 id="set-danger" className="text-sm font-semibold text-destructive">منطقة الخطر</h2>
      <Card className="space-y-3 border-destructive p-4 text-sm">
        {done && !hasStudents ? (
          <p className="text-xs leading-relaxed text-success" role="status">تم مسح جميع طلاب الحلقة.</p>
        ) : (
          <>
            <p className="text-xs leading-relaxed text-muted-foreground">
              يزيل هذا كل طلاب الحلقة من التطبيق. سجلاتهم تبقى محفوظة عندنا، لكن استرجاعها ما يتم من التطبيق ويحتاج التواصل مع إدارة المنصة.
            </p>
            {open ? (
              <div className="space-y-2">
                <label className="block text-xs">
                  <span className="text-muted-foreground">اكتب كلمة «{CONFIRM_WORD}» للتأكيد</span>
                  <input
                    value={text}
                    onChange={(e) => setText(e.target.value)}
                    autoComplete="off"
                    className="mt-1 w-full rounded-md border border-border bg-background px-3 py-1.5 text-sm"
                  />
                </label>
                <div className="flex gap-2">
                  <Button variant="danger" onClick={confirmClear} disabled={!matches}>
                    تأكيد مسح كل الطلاب
                  </Button>
                  <Button variant="ghost" onClick={() => { setOpen(false); setText(""); }}>
                    تراجع
                  </Button>
                </div>
              </div>
            ) : (
              <Button variant="danger" onClick={() => setOpen(true)}>
                مسح كل الطلاب
              </Button>
            )}
          </>
        )}
      </Card>
    </section>
  );
}

/** الإعدادات — تجمع خيارات الحلقة والحساب الموجودة أصلاً؛ كل عنصر يربط بمسار/واجهة قائمة */
export default function TeacherSettingsPage() {
  const { hasMosque } = useTeacherNav();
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
    <div className="space-y-6">
      <h1 className="font-display text-2xl font-bold">الإعدادات</h1>

      <section className="space-y-3" aria-labelledby="set-halaqah">
        <h2 id="set-halaqah" className="text-sm font-semibold text-muted-foreground">إعدادات الحلقة</h2>
        <StageSetting />
        <BuddyResetSetting />
        <ClassmatesVisibleSetting />
      </section>

      {hasMosque && (
        <section className="space-y-3" aria-labelledby="set-mosque">
          <h2 id="set-mosque" className="text-sm font-semibold text-muted-foreground">الجامع</h2>
          <JoinMosqueBox />
        </section>
      )}

      <section className="space-y-3" aria-labelledby="set-notify">
        <h2 id="set-notify" className="text-sm font-semibold text-muted-foreground">الإشعارات</h2>
        <Card className="flex flex-wrap items-center justify-between gap-3 p-4">
          <span className="text-sm">إشعارات أوراد الطلاب على هذا الجهاز</span>
          <PushToggle />
        </Card>
      </section>

      <section className="space-y-3" aria-labelledby="set-account">
        <h2 id="set-account" className="text-sm font-semibold text-muted-foreground">الحساب</h2>
        <Card className="space-y-3 p-4 text-sm">
          {me && (
            <p>
              {me.teacherName || "معلّم"} — {me.role === "assistant" ? "معلّم مساعد" : "معلّم"} · {me.halaqahName}
            </p>
          )}
          <ul className="space-y-2">
            <li>
              <Link href="/help" className={LINK}>كيف أستخدم المنصة؟</Link>
            </li>
            <li>
              <Link href="/suggest" className={LINK}>اقتراح / بلاغ</Link>
            </li>
          </ul>
          <Button variant="ghost" onClick={logoutAll} disabled={busy} className="text-xs">
            {busy ? "لحظة…" : "تسجيل الخروج من كل الأجهزة"}
          </Button>
        </Card>
        {me && <ProfileNameForm key={me.teacherName ?? ""} endpoint="/api/teacher/profile" initialName={me.teacherName ?? ""} />}
        <PasswordChangeForm endpoint="/api/auth/change-password" />
      </section>

      <DataDeletionCard kind="teacher" />

      {/* المسح للمشرف فقط (الخادم يرفض غيره) — لا نعرضه للمساعد حتى لا يرى نجاحاً كاذباً */}
      {me?.role === "supervisor" && <DangerZone />}

      <section className="space-y-3" aria-labelledby="set-theme">
        <h2 id="set-theme" className="text-sm font-semibold text-muted-foreground">المظهر</h2>
        <ThemeToggle />
      </section>
    </div>
  );
}
