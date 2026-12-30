"use client";

import { InstallBanner } from "@/components/install-banner";
import { latinInputProps, PasswordHint, UsernameHint, useLatinUsername } from "@/components/latin-hint";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import {
  AuthCard,
  AuthShell,
  authDivider,
  authDividerLine,
  authError,
  authEyeButton,
  authField,
  authFieldIcon,
  authH1,
  authLabel,
  authLink,
  authMuted,
  authPrimary,
  authSecondaryBtn,
} from "./auth-shell";
import { Button } from "./ui";
import { BrandLockup } from "./brand";
import { RoleSwitcherList } from "./role-switcher";
import { BackButton } from "./back-button";
import { BellIcon, EyeIcon, EyeOffIcon, UserIcon } from "./icons";
import { RoleBottomNav, RoleSidebar, type RoleNavItem, type RoleNavSection } from "./role-shell-nav";
import { StudentNavProvider } from "./student-nav-context";
import { studentBadge, studentIcon } from "./student-nav-ui";
import {
  isChildStudent,
  moreGroups,
  primaryItems,
  primaryKeyForPath,
  titleForPath,
  type PrimaryKey,
  type StudentNavCtx,
} from "@/lib/student-nav";

export type StudentSession = { id: string; name: string; halaqahName: string };
export type StudentNavItem = RoleNavItem;

const DEFAULT_NAV_CTX: StudentNavCtx = { stage: null, classmatesEnabled: false };

type StudentContextValue = { student: StudentSession; logout: () => Promise<void> };
const StudentContext = createContext<StudentContextValue | null>(null);

/** هوية الطالب الحالي — يقرأها محتوى الصفحة بعد اجتياز البوابة */
export function useStudentSession(): StudentSession | null {
  return useContext(StudentContext)?.student ?? null;
}

/** تسجيل خروج الطالب — لزر بصفحة الإعدادات (STEP 58) */
export function useStudentLogout(): () => Promise<void> {
  const ctx = useContext(StudentContext);
  return ctx?.logout ?? (async () => {});
}

/**
 * يحرس واجهة الطالب: لا يعرض شيئاً قبل التحقق من جلسته، ويعرض شاشة دخول
 * إن لم يكن مسجّلاً — وإلا الهيكل الكامل (قائمة جانبية + شريط علوي على
 * الكمبيوتر، شريط تنقّل سفلي على الجوال) بنفس هوية هيكل المعلّم (STEP 58).
 */
export function StudentGate({ children }: { children: React.ReactNode }) {
  const [student, setStudent] = useState<StudentSession | null>(null);
  // سياق التنقّل مربوط بالطالب الذي جُلب له: قبل وصوله لا تُرسم عناصر القائمة
  // (فلا يرى الطفل قائمة الكبير لحظةً)، وتبدّل الطالب يعيده تلقائياً لـ«لم يصل بعد»
  const [loadedNav, setLoadedNav] = useState<{ forId: string; ctx: StudentNavCtx } | null>(null);
  const [checking, setChecking] = useState(true);
  const pathname = usePathname();

  useEffect(() => {
    let cancelled = false;
    fetch("/api/student-auth/me")
      .then((res) => res.json())
      .then((data: { student: StudentSession | null }) => {
        if (!cancelled) setStudent(data.student);
      })
      .catch(() => {
        if (!cancelled) setStudent(null);
      })
      .finally(() => {
        if (!cancelled) setChecking(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const studentId = student?.id ?? null;
  useEffect(() => {
    if (studentId === null) return;
    let cancelled = false;
    fetch("/api/student/nav-context")
      .then((res) => (res.ok ? res.json() : DEFAULT_NAV_CTX))
      .then((data: Partial<StudentNavCtx>) => {
        if (!cancelled) {
          setLoadedNav({
            forId: studentId,
            ctx: {
              stage: data.stage ?? null,
              classmatesEnabled: data.classmatesEnabled === true,
              arifAttendance: data.arifAttendance === true,
              arifWards: data.arifWards === true,
            },
          });
        }
      })
      .catch(() => {
        // فشل الجلب: نرجع للافتراضي (طالب كبير) بدل قائمة فارغة
        if (!cancelled) setLoadedNav({ forId: studentId, ctx: DEFAULT_NAV_CTX });
      });
    return () => {
      cancelled = true;
    };
  }, [studentId]);

  const navReady = loadedNav !== null && loadedNav.forId === studentId;
  const navCtx = navReady ? loadedNav.ctx : DEFAULT_NAV_CTX;

  // القائمة الأساسية من سجل lib/student-nav.ts (حدّ أقصى 5 عناصر: لا ورقة «مزيد» سفلية أبداً،
  // و«المزيد» رابط عادي لصفحته)
  const items = useMemo<(RoleNavItem & { key: PrimaryKey })[]>(
    () =>
      (navReady ? primaryItems(navCtx) : []).map((item) => ({
        key: item.key,
        href: item.href,
        label: item.label,
        desc: item.desc,
        icon: studentIcon(item.icon),
        badge: studentBadge(item.badge),
      })),
    [navReady, navCtx],
  );

  const sections = useMemo<RoleNavSection[]>(
    () =>
      (navReady ? moreGroups(navCtx) : []).map((group) => ({
        ...group,
        items: group.items.map((item) => ({ ...item, icon: studentIcon(item.icon), badge: studentBadge(item.badge) })),
      })),
    [navReady, navCtx],
  );

  const logout = useCallback(async () => {
    await fetch("/api/student-auth/logout", { method: "POST" });
    setStudent(null);
  }, []);

  if (checking) {
    return (
      <main className="mx-auto w-full max-w-md flex-1 px-4 py-6">
        <p className="text-sm text-muted-foreground">جارٍ التحقق…</p>
      </main>
    );
  }

  if (!student) {
    return <StudentLogin onAuthenticated={setStudent} />;
  }

  const activeKey = primaryKeyForPath(pathname, navCtx);
  const isActive = (item: RoleNavItem) => (item as RoleNavItem & { key: PrimaryKey }).key === activeKey;

  return (
    <StudentContext.Provider value={{ student, logout }}>
      <StudentNavProvider value={navReady ? navCtx : null}>
        <div className="flex min-h-full flex-1">
          <RoleSidebar
            nav={items.filter((item) => item.key !== "more")}
            sections={sections}
            isActive={isActive}
            homeHref="/student"
            brandContext="وردي"
            user={{ name: student.name, sub: student.halaqahName || "وردي" }}
            fallbackInitial="ط"
            onLogout={logout}
          />

          <div className="min-w-0 flex-1 pb-28 md:pb-0 md:mr-64">
            <TopBar student={student} onLogout={logout} />
            <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-6 md:px-8">
              <InstallBanner />
              {children}
            </main>
          </div>

          {navReady && (
            <RoleBottomNav
              nav={items}
              homeHref="/student"
              sheetId="student-more-sheet"
              isActive={isActive}
              size={isChildStudent(navCtx) ? "lg" : "md"}
            />
          )}
        </div>
      </StudentNavProvider>
    </StudentContext.Provider>
  );
}

/**
 * الشريط العلوي (على كل الأحجام — تحت md وحده BottomNav يغطي التنقّل
 * الأساسي أيضاً): عنوان الصفحة الحالية (من titleForPath حسب المسار)، اسم الطالب
 * وحلقته، جرس الإشعارات → الإعدادات، وأفاتار قابل للنقر يفتح قائمة
 * صغيرة "الإعدادات"/"تسجيل خروج" — هذا الأفاتار هو منفذ الجوال الوحيد
 * الصريح للإعدادات وتسجيل الخروج (بدل استبدال أحد الروابط الخمسة
 * بالشريط السفلي، فتبقى كلها بمكانها ويُضاف منفذ واضح بدلاً من تحميل
 * جرس الإشعارات معنى مزدوجاً STEP 58).
 */
function TopBar({ student, onLogout }: { student: StudentSession; onLogout: () => void }) {
  const pathname = usePathname();
  const active = titleForPath(pathname);
  const initial = (student.name || "ط").trim().charAt(0);

  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!menuOpen) return;
    function onClickOutside(e: MouseEvent) {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) setMenuOpen(false);
    }
    document.addEventListener("click", onClickOutside);
    return () => document.removeEventListener("click", onClickOutside);
  }, [menuOpen]);

  return (
    <header className="no-print border-b border-border bg-surface">
      <div className="flex items-center gap-3 px-4 py-3 md:px-8">
        <BackButton />
        <div className="min-w-0">
          <p className="font-display truncate text-base font-bold text-foreground sm:text-lg">{active.title}</p>
          {active.desc && <p className="hidden truncate text-xs text-muted-foreground sm:block">{active.desc}</p>}
        </div>

        <div className="mr-auto flex shrink-0 items-center gap-3">
          {/* من md: الاسم والحساب والخروج أسفل القائمة الجانبية، فلا تتكرر هنا */}
          <div className="hidden text-left sm:block md:hidden">
            <div className="truncate text-sm font-semibold text-foreground">{student.name}</div>
            <div className="truncate text-xs text-muted-foreground">{student.halaqahName}</div>
          </div>
          <Link
            href="/student/settings"
            className="relative flex items-center justify-center rounded-full p-2 text-muted-foreground transition-colors duration-200 hover:bg-muted hover:text-foreground"
            aria-label="الإشعارات"
          >
            <BellIcon size={19} />
          </Link>
          <div ref={menuRef} className="relative md:hidden">
            <button
              type="button"
              onClick={() => setMenuOpen((v) => !v)}
              className="tabular flex h-8 w-8 cursor-pointer items-center justify-center rounded-full text-sm font-bold text-on-secondary"
              style={{ backgroundColor: "var(--color-secondary)" }}
              aria-label="حساب الطالب"
              aria-expanded={menuOpen}
            >
              {initial}
            </button>
            {menuOpen && (
              <div className="absolute left-0 top-full z-40 mt-2 w-44 overflow-hidden rounded-xl border border-border bg-surface py-1 shadow-lg">
                <Link
                  href="/student/settings"
                  onClick={() => setMenuOpen(false)}
                  className="block px-4 py-2.5 text-sm text-foreground hover:bg-muted"
                >
                  الإعدادات
                </Link>
                <RoleSwitcherList />
                <button
                  type="button"
                  onClick={() => {
                    setMenuOpen(false);
                    onLogout();
                  }}
                  className="block w-full cursor-pointer px-4 py-2.5 text-right text-sm text-destructive hover:bg-destructive-soft"
                >
                  تسجيل خروج
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </header>
  );
}

const GOOGLE_ERROR_MESSAGES: Record<string, string> = {
  not_linked: "هذا الحساب غير مرتبط بأي طالب. اطلب رابط الدعوة من معلّمك.",
  failed: "تعذّر الدخول بحساب جوجل — حاول مرة ثانية.",
};

function StudentLogin({ onAuthenticated }: { onAuthenticated: (s: StudentSession) => void }) {
  const searchParams = useSearchParams();
  const googleError = searchParams.get("googleError");
  // تعبئة مسبقة من مبدّل الأدوار (M5) عند تحويل المستخدم لإثبات كلمة مرور الطالب
  const [username, setUsername] = useState(searchParams.get("username") ?? "");
  const userHint = useLatinUsername();
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/student-auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username, password }),
      });
      const data = (await res.json()) as { student?: { id: string; name: string }; error?: string };
      if (!res.ok || !data.student) {
        setError(data.error ?? "تعذّر تسجيل الدخول");
        return;
      }
      // نعيد الجلب من /me لأخذ اسم الحلقة كاملاً
      const me = (await fetch("/api/student-auth/me").then((r) => r.json())) as {
        student: StudentSession | null;
      };
      onAuthenticated(me.student ?? { ...data.student, halaqahName: "" });
    } catch {
      setError("تعذّر الاتصال بالخادم");
    } finally {
      setBusy(false);
    }
  }

  const field = `${authField} pr-11`;

  return (
    <AuthShell>
      <div className="mb-4 flex justify-center">
        <BrandLockup tone="onLight" href="/welcome" />
      </div>
      <h1 className={`${authH1} mb-1`}>وردي</h1>
      <p className={`mb-6 text-center ${authMuted}`}>
        سجّل حفظك ومراجعتك، ويصل معلّمك أنك أنجزت ورد اليوم.
      </p>

      <AuthCard>
        {googleError && (
          <p role="alert" className={`${authError} mb-3 text-center`}>
            {GOOGLE_ERROR_MESSAGES[googleError] ?? GOOGLE_ERROR_MESSAGES.failed}
          </p>
        )}

        {googleError === "not_linked" && (
          <p className="mb-3 text-center text-sm text-muted-foreground">
            إذا كنت معلّماً، ادخل من{" "}
            <Link href="/login" className={authLink}>
              صفحة المعلّمين
            </Link>
          </p>
        )}

        <a
          href="/api/student-auth/google/link/start?mode=login"
          className={authSecondaryBtn}
        >
          <GoogleIcon />
          الدخول بحساب Google
        </a>

        <div className={authDivider}>
          <span className={authDividerLine} />
          أو
          <span className={authDividerLine} />
        </div>

        <form onSubmit={submit} className="space-y-4">
          <label className="block">
            <span className={authLabel}>اسم المستخدم</span>
            <div className="relative">
              <input
                value={username}
                onChange={(e) => setUsername(userHint.clean(e.target.value))}
                autoComplete="username"
                required
                {...latinInputProps}
                className={`${field} text-left`}
              />
              <UserIcon size={18} className={authFieldIcon} />
            </div>
            <UsernameHint show={userHint.stripped} />
          </label>

          <label className="block">
            <span className={authLabel}>كلمة المرور</span>
            <div className="relative">
              <input
                type={showPassword ? "text" : "password"}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoComplete="current-password"
                required
                {...latinInputProps}
                className={`${field} text-left`}
              />
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                className={authEyeButton}
                aria-label={showPassword ? "إخفاء كلمة المرور" : "إظهار كلمة المرور"}
              >
                {showPassword ? <EyeOffIcon size={18} /> : <EyeIcon size={18} />}
              </button>
            </div>
            <PasswordHint value={password} />
          </label>

          {error && (
            <p role="alert" className={authError}>
              {error}
            </p>
          )}

          <Button type="submit" disabled={busy} className={authPrimary}>
            {busy ? "لحظة…" : "دخول"}
          </Button>
        </form>

        <p className="mt-4 text-center text-sm text-muted-foreground">
          لا تملك حساباً؟ اطلب من معلّم حلقتك أن ينشئ لك اسم مستخدم وكلمة مرور.
        </p>
        <p className="mt-1 text-center text-sm text-muted-foreground">
          أنت معلّم؟{" "}
          <Link href="/login" className={authLink}>
            ادخل من صفحة المعلّمين
          </Link>
        </p>
      </AuthCard>
    </AuthShell>
  );
}

function GoogleIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 48 48" aria-hidden="true">
      <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3c-1.6 4.7-6.1 8-11.3 8-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.9 1.2 8 3.1l5.7-5.7C34.6 6.1 29.6 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.7-.4-3.5z" />
      <path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.6 16 18.9 13 24 13c3.1 0 5.9 1.2 8 3.1l5.7-5.7C34.6 6.1 29.6 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
      <path fill="#4CAF50" d="M24 44c5.5 0 10.4-2.1 14.2-5.5l-6.6-5.6c-2 1.5-4.6 2.4-7.6 2.4-5.2 0-9.6-3.3-11.3-7.9l-6.6 5.1C9.6 39.6 16.3 44 24 44z" />
      <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.3-2.2 4.2-4.1 5.6l6.6 5.6C41.4 36.5 44 30.9 44 24c0-1.3-.1-2.7-.4-3.5z" />
    </svg>
  );
}
