"use client";

import { InstallBanner } from "@/components/install-banner";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { RoleSwitcher } from "./role-switcher";
import { BrandLockup } from "./brand";
import { BackButton } from "./back-button";
import { AccountMenu } from "./account-menu";
import { TeacherAvatar } from "./teacher-avatar";
import { markAccountKnown, type TeacherAuthUser } from "./teacher-auth";
import { BellIcon, CloseIcon, LogoutIcon, MailIcon, MenuIcon, SearchIcon } from "./icons";
import { resetStore } from "@/lib/store";
import { staleSessionDestination } from "@/lib/landing";
import { TeacherBottomNav, type TeacherNavItem } from "./teacher-bottom-nav";
import { useStudents } from "@/lib/store";
import { primaryKeyForPath, titleForPath } from "@/lib/teacher-nav";
import { roleLabelAr } from "@/lib/halaqah-scope";
import { useTeacherNav } from "./teacher-nav-context";

type Teacher = TeacherAuthUser;
export type { TeacherNavItem };

/* ————— لوحة ألوان الهيكل — هوية «أثر» (نموذج shells.html المعتمد): سايدبار فاتح من tokens، تفعيل سماوي خفيف بنص الحبر ————— */
const B = {
  sidebar: "var(--color-surface)",
  sidebarText: "var(--color-muted-foreground)",
};

/**
 * يحرس التطبيق كله: لا يعرض المحتوى قبل التحقق من الجلسة.
 * الحماية الفعلية على الخادم في مسارات الـ API — هذي طبقة تجربة استخدام.
 */
export function AuthGate({
  items,
  bell,
  children,
}: {
  /** العناصر الخمسة الأساسية (003) — تُبنى في layout من سجل lib/teacher-nav.ts */
  items: TeacherNavItem[];
  /** شارة جرس التنبيهات (أوراد جديدة) تُمرَّر صراحةً فلا يعتمد الجرس على بنية القائمة */
  bell?: React.ReactNode;
  children: React.ReactNode;
}) {
  const router = useRouter();
  const [teacher, setTeacher] = useState<Teacher | null>(null);
  const [checking, setChecking] = useState(true);
  const [offline, setOffline] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/auth/me")
      .then((res) => res.json())
      .then(async (data: { teacher: Teacher | null }) => {
        if (cancelled) return;
        if (data.teacher) {
          markAccountKnown();
          setTeacher(data.teacher);
          setChecking(false);
          return;
        }
        // لا جلسة صالحة: لا نعرض نموذج دخول عند الجذر. نمسح كوكي الجلسة الميّت
        // (وإلا يمنع proxy.ts إعادة كتابة "/" للترحيب) ثم نحوّل للواجهة.
        // روابط الدعوة/خطأ جوجل القديمة تذهب لـ/signup بمعاملاتها.
        const clearing = (await fetch("/api/auth/clear-stale", { method: "POST" })
          .then((r) => r.json())
          .catch(() => ({}))) as { home?: string | null };
        if (cancelled) return;
        router.replace(staleSessionDestination(clearing.home, window.location.search));
      })
      .catch(() => {
        // انقطاع الشبكة ≠ لا جلسة: لا نمسح شيئاً ولا نحوّل
        if (!cancelled) {
          setOffline(true);
          setChecking(false);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [router]);

  const logout = useCallback(async () => {
    await fetch("/api/auth/logout", { method: "POST" });
    resetStore();
    router.replace("/welcome");
  }, [router]);

  if (checking || (!teacher && !offline)) {
    return (
      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6">
        <p className="text-sm text-muted-foreground">جارٍ التحقق…</p>
      </main>
    );
  }

  if (!teacher) {
    return (
      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6">
        <p className="text-sm text-muted-foreground">تعذّر الاتصال بالخادم.</p>
        <button onClick={() => window.location.reload()} className="mt-3 cursor-pointer text-sm font-semibold text-accent-ink hover:underline">
          إعادة المحاولة
        </button>
      </main>
    );
  }

  return (
    <div className="flex min-h-full flex-1">
      <Sidebar items={items} teacher={teacher} drawerOpen={drawerOpen} onCloseDrawer={() => setDrawerOpen(false)} onLogout={logout} />

      {/* group/shell: يتيح للشريط العلوي معرفة أن الصفحة تعرض H1 بنفسها (CSS فقط، بلا حالة) */}
      <div className="group/shell min-w-0 flex-1 pb-28 lg:mr-64 lg:pb-0">
        <TopBar bell={bell} teacher={teacher} onOpenDrawer={() => setDrawerOpen(true)} />
        {!teacher.emailVerified && <VerifyEmailBanner />}
        <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-4 sm:py-6 lg:px-8">
          <InstallBanner />
          <NavChangeNotice />
          {children}
        </main>
      </div>

      <TeacherBottomNav items={items} />
    </div>
  );
}

/**
 * القائمة الجانبية — كاملة الطول، يمين (RTL). ديسكتوب: ثابتة دائماً
 * (lg+). جوال: Drawer ينزلق من زر ☰ بـTopBar، مع طبقة تعتيم خلفية
 * تُغلقه عند الضغط عليها (STEP 42 — يطابق مرجع القائمة الجانبية الكاملة
 * بدل تبويبات أفقية).
 */
function Sidebar({
  items,
  teacher,
  drawerOpen,
  onCloseDrawer,
  onLogout,
}: {
  items: TeacherNavItem[];
  teacher: Teacher;
  drawerOpen: boolean;
  onCloseDrawer: () => void;
  onLogout: () => void;
}) {
  const pathname = usePathname();
  const scoped = useTeacherNav().access?.permissionScoped === true;

  const activeKey = primaryKeyForPath(pathname);
  const renderItem = (item: TeacherNavItem) => {
    const active = item.key === activeKey;
    return (
      <Link
        key={item.key}
        href={item.href}
        onClick={onCloseDrawer}
        aria-current={active ? "page" : undefined}
        // حركة «ضغطة ثم حبر» (globals.css ‎.ink-side)
        className="ink-side flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
      >
        {item.icon}
        <span className="flex-1">{item.label}</span>
        {item.badge}
      </Link>
    );
  };

  const body = (
    <>
      <div className="flex items-center justify-between px-5 py-5">
        <BrandLockup tone="onLight" context="المعلم" />
        <button onClick={onCloseDrawer} className="flex h-11 w-11 cursor-pointer items-center justify-center rounded-md text-muted-foreground hover:text-foreground lg:hidden" aria-label="إغلاق القائمة">
          <CloseIcon size={20} />
        </button>
      </div>

      <nav aria-label="القائمة الرئيسية" className="mt-2 flex min-h-0 flex-1 flex-col gap-1 overflow-y-auto px-3">
        {items.map(renderItem)}
      </nav>

      {/* بطاقة المستخدم — أسفل القائمة الجانبية دائماً */}
      <div className="border-t border-border p-3">
        <div className="flex items-center gap-2.5 rounded-xl px-2 py-2">
          <TeacherAvatar src={teacher.avatarUrl} size={36} />
          <div className="min-w-0 flex-1">
            <div className="truncate text-sm font-semibold text-foreground">{teacher.teacherName || "معلّم"}</div>
            <div className="truncate text-xs" style={{ color: B.sidebarText }}>
              {roleLabelAr(teacher.role, scoped)} — {teacher.halaqahName}
            </div>
          </div>
          <button
            onClick={onLogout}
            className="shrink-0 cursor-pointer rounded-md p-1.5 text-muted-foreground transition-colors duration-200 hover:bg-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
            title="خروج"
            aria-label="خروج"
          >
            <LogoutIcon size={17} />
          </button>
        </div>
        <RoleSwitcher tone="light" />
      </div>
    </>
  );

  return (
    <>
      {/* ديسكتوب — ثابتة دائماً */}
      <aside className="no-print fixed inset-y-0 right-0 z-20 hidden w-64 flex-col border-l border-border lg:flex" style={{ backgroundColor: B.sidebar }}>
        {body}
      </aside>

      {/* جوال — Drawer */}
      {/* مغلق ⇒ inert: لا يستقبل تركيز لوحة المفاتيح ولا قارئ الشاشة وهو خارج الشاشة (003 T053) */}
      <div className={`no-print fixed inset-0 z-40 lg:hidden ${drawerOpen ? "" : "pointer-events-none"}`} inert={!drawerOpen}>
        <div
          className="absolute inset-0 bg-black/40 transition-opacity duration-200"
          style={{ opacity: drawerOpen ? 1 : 0 }}
          onClick={onCloseDrawer}
        />
        <aside
          className="absolute inset-y-0 right-0 flex w-72 max-w-[85vw] flex-col transition-transform duration-200"
          style={{ backgroundColor: B.sidebar, transform: drawerOpen ? "translateX(0)" : "translateX(100%)" }}
        >
          {body}
        </aside>
      </div>
    </>
  );
}

/**
 * الشريط العلوي الأبيض: زر ☰ (جوال فقط) + عنوان الصفحة النشطة ووصفها +
 * بحث (بصري حالياً — بلا نتائج فعلية، لا نضيف منطق بحث جديد فوق طلاب
 * الحلقة بهذي الخطوة) + جرس التنبيهات (newCount حقيقي) + صورة المعلّم.
 */
function TopBar({ bell, teacher, onOpenDrawer }: { bell?: React.ReactNode; teacher: Teacher; onOpenDrawer: () => void }) {
  const pathname = usePathname();
  const active = titleForPath(pathname);

  return (
    <header className="no-print border-b border-border bg-surface">
      <div className="flex items-center gap-3 px-4 py-2 sm:py-3 lg:px-8">
        <button onClick={onOpenDrawer} className="flex h-11 w-11 cursor-pointer items-center justify-center rounded-md text-foreground lg:hidden" aria-label="فتح القائمة">
          <MenuIcon size={22} />
        </button>

        <BackButton />
        <div className="min-w-0">
          {/* جوال: العنوان يلتفّ سطرين بدل القصّ («من يسمّع مع…»)، ويُخفى إن عرضت الصفحة H1 نفسه فلا يتكرّر ثلاث مرات */}
          <p className="font-display line-clamp-2 text-base font-bold leading-snug text-foreground group-has-[main_h1]/shell:max-sm:hidden sm:truncate sm:text-lg">
            {active.title}
          </p>
          {active.desc && <p className="hidden truncate text-xs text-muted-foreground sm:block">{active.desc}</p>}
        </div>

        <div className="relative mr-auto hidden max-w-xs flex-1 md:block">
          <SearchIcon size={16} className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
          <input
            type="search"
            placeholder="بحث…"
            className="w-full rounded-lg border border-border bg-background py-1.5 pl-3 pr-9 text-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
          />
        </div>

        <div className="mr-auto flex shrink-0 items-center gap-2 md:mr-0">
          <Link
            href="/inbox"
            aria-label="أوراد الطلاب الجديدة"
            className="relative flex h-11 w-11 items-center justify-center rounded-full text-muted-foreground transition-colors duration-200 hover:bg-muted hover:text-foreground"
          >
            <BellIcon size={19} />
            {bell && <span className="absolute -left-0.5 -top-0.5">{bell}</span>}
          </Link>
          <AccountMenu teacherName={teacher.teacherName} halaqahName={teacher.halaqahName} role={teacher.role} avatarUrl={teacher.avatarUrl} />
        </div>
      </div>
    </header>
  );
}

const NAV_NOTICE_KEY = "teacher-nav-v2-notice";

/** قراءة آمنة: لا تخزين متاح ⇒ يُعدّ الإشعار مقروءاً فلا يزعج المعلّم في كل زيارة */
function navNoticeSeen(): boolean {
  try {
    return window.localStorage.getItem(NAV_NOTICE_KEY) !== null;
  } catch {
    return true;
  }
}

/**
 * رسالة لمرة واحدة بعد اختصار القائمة (003 T027): تظهر فقط لمن لديهم طلاب
 * (أي معلّم قائم اعتاد القائمة القديمة)، و«حسناً» يُخفيها. يُركَّب هذا المكوّن
 * بعد التحقق من الجلسة فقط (عميل بحت) فلا فرق بين الخادم والعميل عند التهيئة.
 */
function NavChangeNotice() {
  const { students, loading } = useStudents();
  const [hidden, setHidden] = useState(navNoticeSeen);

  if (hidden || loading || students.length === 0) return null;

  function dismiss() {
    try {
      window.localStorage.setItem(NAV_NOTICE_KEY, "1");
    } catch {
      /* بلا تخزين: يُخفى في هذه الجلسة فقط */
    }
    setHidden(true);
  }

  return (
    <div role="status" className="no-print mb-3 flex items-center gap-2 rounded-xl border border-accent/40 bg-accent-soft px-3 py-1.5 text-xs text-accent-ink">
      <span className="min-w-0 flex-1">القائمة اختُصرت، وكل أقسامك تحت «المزيد».</span>
      {/* منطقة الضغط 44px (h-11) والمظهر صغير: الهامش السالب يبقي الشريط بسطر واحد */}
      <button
        type="button"
        onClick={dismiss}
        className="-my-3 flex h-11 shrink-0 cursor-pointer items-center rounded-md px-1 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
      >
        <span className="rounded-md bg-accent/20 px-3 py-1 text-xs font-semibold text-accent-ink transition-colors duration-200 hover:bg-accent/30">حسناً</span>
      </button>
    </div>
  );
}

/** شريط تذكير بتأكيد البريد — يظهر فقط لمن سجّل ببريد/كلمة مرور ولم يؤكّد بعد (STEP 40: بطاقة هادئة بدل شريط ممتد) */
function VerifyEmailBanner() {
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);

  async function resend() {
    setBusy(true);
    try {
      await fetch("/api/auth/resend-verification", { method: "POST" });
      setSent(true);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="no-print mx-auto w-full max-w-7xl px-4 pt-2 lg:px-8">
      <div className="flex items-center gap-2 rounded-xl border border-accent/40 bg-accent-soft px-3 py-1.5 text-xs text-accent-ink">
        <MailIcon size={16} className="shrink-0" />
        <span className="min-w-0 flex-1">لم تؤكّد بريدك الإلكتروني بعد.</span>
        {sent ? (
          <span className="shrink-0 font-semibold">أُعيد الإرسال ✓ تفقّد بريدك.</span>
        ) : (
          <button
            onClick={resend}
            disabled={busy}
            className="-my-3 flex h-11 shrink-0 cursor-pointer items-center rounded-md px-1 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:cursor-not-allowed disabled:opacity-60"
          >
            <span className="rounded-md bg-accent/20 px-3 py-1 text-xs font-semibold text-accent-ink transition-colors duration-200 hover:bg-accent/30">
              {busy ? "لحظة…" : "أعد الإرسال"}
            </span>
          </button>
        )}
      </div>
    </div>
  );
}
