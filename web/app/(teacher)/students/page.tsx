"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { Badge, Button } from "@/components/ui";
import { EmptyState, Pill, SectionTitle, Skeleton, SurfaceCard } from "@/components/ds";
import { ChevronDownIcon, ChevronLeftIcon, PlusIcon, SearchIcon } from "@/components/icons";
import { ShowMoreButton, useShowMore } from "@/components/show-more";
import { LinkPanel } from "@/components/link-button";
import { StudentUnlinkDialog } from "@/components/student-unlink-dialog";
import { StudentRenameForm } from "@/components/student-rename-form";
import { STUDENT_ACTIONS, StudentActionsHelp } from "@/components/student-actions-help";
import { latinInputProps, PasswordHint, UsernameHint, useLatinUsername } from "@/components/latin-hint";
import { ParentInviteLink } from "@/components/parent-invite-link";
import { ParentAccountDialog, type ParentEntry } from "@/components/accounts/parent-account-dialog";
import { StudentWithLoginDialog } from "@/components/accounts/student-with-login-dialog";
import { pageCount, studentJuzes } from "@/lib/pairing";
import { juzLabel, juzToPages } from "@/lib/quran";
import { avgMastery } from "@/lib/students-stats";
import { StudentsPanels } from "@/components/students-dashboard/panels";
import { AreaChart, Panel } from "@/components/charts";
import type { DailyPoint } from "@/lib/chart-series";
import { useStudents } from "@/lib/store";
import { loginSourceLabel, parseLoginSource, type LoginSourceValue } from "@/lib/login-source-label";
import type { AttendanceSummary } from "@/lib/attendance";
import { STATUS_LABELS, type FeeStatus } from "@/lib/fees";
import type { Student } from "@/lib/types";
import { useTeacherNav } from "@/components/teacher-nav-context";

type DeletedStudent = { id: string; name: string; deletedAt: string };

/** زر ثانوي لأفعال الصف — منطقة ضغط ≥44px */
const rowActionClass =
  "ink-press inline-flex min-h-11 cursor-pointer items-center rounded-xl border border-border bg-surface px-3 text-[13px] font-medium text-foreground transition-colors duration-200 hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring";

/** رابط ثانوي (زر بشكل رابط) لشريط الأدوات — ≥44px */
const toolbarLinkClass =
  "ink-press inline-flex min-h-11 items-center rounded-xl border border-border bg-surface px-4 text-sm font-medium text-foreground transition-colors duration-200 hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring";

/** حقل إدخال نصّي موحّد (≥44px) */
const inputClass =
  "min-h-11 w-full rounded-xl border border-border bg-background px-3 text-base text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring";

/** زر إغلاق نصّي صغير داخل بطاقات الأدوات */
const closeClass =
  "min-h-11 cursor-pointer rounded-xl px-3 text-[13px] font-medium text-muted-foreground hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring";

export default function StudentsPage() {
  const { students, loading, upsert, applyName } = useStudents();
  const accountScoped = useTeacherNav().access?.permissionScoped === true;
  const [query, setQuery] = useState("");
  const [showForm, setShowForm] = useState(false);
  const [usernames, setUsernames] = useState<Record<string, string>>({});
  // 007: من لهم دخول ← مصدره (null = مجهول). غياب المعرّف = لا دخول معروف أو فشل الجلب
  const [accounts, setAccounts] = useState<Record<string, LoginSourceValue | null>>({});
  const [credentialFor, setCredentialFor] = useState<Student | null>(null);
  const [renameFor, setRenameFor] = useState<Student | null>(null);
  const [links, setLinks] = useState<Record<string, string>>({});
  const [linkSummaries, setLinkSummaries] = useState<Record<string, string>>({});
  const [linkFor, setLinkFor] = useState<Student | null>(null);
  // 008: فكّ دخول طالب (للمشرف) + تأكيد قصير بعد النجاح
  const [unlinkFor, setUnlinkFor] = useState<Student | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [deleted, setDeleted] = useState<DeletedStudent[]>([]);
  const [parents, setParents] = useState<Record<string, ParentEntry[]>>({});
  const [canUnlinkParents, setCanUnlinkParents] = useState(false);
  // زر حساب الطالب للمشرف فقط — الدور من الخادم (/api/teacher/settings)
  const [isSupervisor, setIsSupervisor] = useState(false);
  const [parentsFor, setParentsFor] = useState<Student | null>(null);
  // 009: نوافذ حسابات المشرف (طالب بدخول، حساب ولي)
  const [withLoginOpen, setWithLoginOpen] = useState(false);
  const withLoginCreated = useRef(false);
  const [parentAccountFor, setParentAccountFor] = useState<Student | null>(null);
  const [attendance, setAttendance] = useState<Record<string, AttendanceSummary>>({});
  // أوراد الحلقة اليومية (مواصفة 003) — سلسلة الرسم المساحي أعلى اللوحات
  const [wardsDaily, setWardsDaily] = useState<DailyPoint[]>([]);
  // حالة رسوم آخر فترة (قراءة فقط) — تظهر الخانة فقط إن فُعّلت الميزة لجامع الحلقة
  const [importEnabled, setImportEnabled] = useState(false);
  const [fees, setFees] = useState<Record<string, { status: FeeStatus; periodLabel: string }> | null>(null);

  useEffect(() => {
    fetch("/api/teacher/settings")
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { role?: "supervisor" | "assistant" } | null) => {
        if (data?.role) setIsSupervisor(data.role === "supervisor");
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/teacher/import")
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { enabled?: boolean } | null) => {
        if (!cancelled && data?.enabled) setImportEnabled(true);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/teacher/fees")
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { enabled?: boolean; statuses?: Record<string, { status: FeeStatus; periodLabel: string }> } | null) => {
        if (!cancelled && data?.enabled) setFees(data.statuses ?? {});
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/attendance/summary")
      .then((res) => (res.ok ? res.json() : null))
      .then(
        (
          data:
            | { summaries?: Record<string, AttendanceSummary>; wardsDaily?: DailyPoint[] }
            | null,
        ) => {
          if (cancelled) return;
          if (data?.summaries) setAttendance(data.summaries);
          if (data?.wardsDaily) setWardsDaily(data.wardsDaily);
        },
      )
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(null), 6000);
    return () => clearTimeout(timer);
  }, [notice]);

  const loadParents = useCallback(() => {
    fetch("/api/students/parents")
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { parents?: Record<string, ParentEntry[]>; canUnlink?: boolean } | null) => {
        if (data?.parents) setParents(data.parents);
        setCanUnlinkParents(data?.canUnlink === true);
      })
      .catch(() => {});
  }, []);

  async function unlinkParent(studentId: string, parent: ParentEntry) {
    if (!confirm(`فكّ ربط ${parent.name} بهذا الطالب؟ لن يتمكّن من متابعته بعدها.`)) return;
    const res = await fetch("/api/students/parents", {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ studentId, parentId: parent.parentId }),
    });
    if (res.ok) loadParents();
  }

  const loadDeleted = useCallback(() => {
    fetch("/api/students/deleted")
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { deleted?: DeletedStudent[] } | null) => {
        if (data?.deleted) setDeleted(data.deleted);
      })
      .catch(() => {});
  }, []);

  async function restoreStudent(id: string) {
    const res = await fetch("/api/students/deleted", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id }),
    });
    if (res.ok) {
      loadDeleted();
      window.location.reload(); // أبسط طريقة نضمن فيها ظهور الطالب المسترجَع بقائمة useStudents
    }
  }

  const loadUsernames = useCallback(() => {
    fetch("/api/students/credentials")
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { usernames?: Record<string, string> } | null) => {
        if (data?.usernames) setUsernames(data.usernames);
      })
      .catch(() => {});
  }, []);

  // مرة واحدة عند التحميل؛ الفشل بصمت (تحسين لا يعطّل الصفحة)
  const loadAccounts = useCallback(() => {
    fetch("/api/students/accounts")
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { accounts?: { studentId?: unknown; source?: unknown }[] } | null) => {
        if (!Array.isArray(data?.accounts)) return;
        const next: Record<string, LoginSourceValue | null> = {};
        for (const entry of data.accounts) {
          if (typeof entry.studentId === "string") next[entry.studentId] = parseLoginSource(entry.source);
        }
        setAccounts(next);
      })
      .catch(() => {});
  }, []);

  const loadLinks = useCallback(() => {
    fetch("/api/students/link")
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { links?: Record<string, string>; summaries?: Record<string, string> } | null) => {
        if (data?.links) setLinks(data.links);
        if (data?.summaries) setLinkSummaries(data.summaries);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    loadUsernames();
    loadAccounts();
    loadLinks();
    loadDeleted();
    loadParents();
  }, [loadUsernames, loadAccounts, loadLinks, loadDeleted, loadParents]);

  const filtered = useMemo(() => {
    const q = query.trim();
    const list = q ? students.filter((s) => s.name.includes(q) || s.group.includes(q)) : students;
    return [...list].sort((a, b) => pageCount(b) - pageCount(a));
  }, [students, query]);

  const paging = useShowMore(filtered.length);
  const [statsOpen, setStatsOpen] = useState(false);

  const wardsTotal = useMemo(() => wardsDaily.reduce((sum, p) => sum + p.value, 0), [wardsDaily]);

  if (loading) {
    return (
      <div className="space-y-5" role="status" aria-busy="true">
        <span className="sr-only">جارٍ تحميل الطلاب…</span>
        <Skeleton className="h-14 w-2/3" />
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-3" aria-hidden="true">
          <Skeleton className="h-28" />
          <Skeleton className="h-28" />
          <Skeleton className="h-28" />
        </div>
        <Skeleton className="h-72" />
      </div>
    );
  }

  if (students.length === 0 && !showForm) {
    return (
      <div className="space-y-5">
        <DeletedBanner deleted={deleted} onRestore={restoreStudent} />
        <header>
          <h1 className="font-display text-[34px] font-bold leading-[1.4] pb-[0.3em]">الطلاب</h1>
          <p className="mt-1 text-[13px] text-muted-foreground">أضف طلاب حلقتك وتابع حفظهم وحضورهم من مكان واحد.</p>
        </header>
        <EmptyState
          title="لا طلاب في حلقتك بعد. أضف أول طالب لتبدأ."
          action={
            <div className="flex flex-wrap justify-center gap-2">
              <Button onClick={() => setShowForm(true)} className="min-h-11 px-4">
                أضف أول طالب
              </Button>
              {importEnabled && (
                <Link href="/students/import" className={toolbarLinkClass}>
                  إضافة طلاب دفعة واحدة
                </Link>
              )}
            </div>
          }
        />
      </div>
    );
  }

  return (
    <div className="space-y-5 lg:space-y-6">
      <DeletedBanner deleted={deleted} onRestore={restoreStudent} />

      <header className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <h1 className="font-display text-[34px] font-bold leading-[1.4] pb-[0.3em]">الطلاب</h1>
          <p className="tabular mt-1 text-[13px] text-muted-foreground">
            {students.length.toLocaleString("en")} طالب في حلقتك
          </p>
        </div>
        <div className="no-print flex shrink-0 flex-wrap justify-end gap-2">
          {isSupervisor && accountScoped && (
            <Button variant="ghost" onClick={() => setWithLoginOpen(true)} className="flex min-h-11 items-center gap-1.5 px-4">
              <PlusIcon size={14} /> إضافة طالب مع حساب دخول
            </Button>
          )}
          <Button
            onClick={() => setShowForm((v) => !v)}
            aria-expanded={showForm}
            className="flex min-h-11 items-center gap-1.5 px-4"
          >
            {showForm ? (
              "إغلاق"
            ) : (
              <>
                <PlusIcon size={14} /> إضافة طالب
              </>
            )}
          </Button>
        </div>
      </header>

      {withLoginOpen && (
        <StudentWithLoginDialog
          onCreated={() => {
            withLoginCreated.current = true;
          }}
          onClose={() => {
            setWithLoginOpen(false);
            // القائمة تأتي من مخزن الطلاب: نحدّث الصفحة بعد تسليم بطاقة البيانات ليظهر الطالب الجديد
            if (withLoginCreated.current) window.location.reload();
          }}
        />
      )}
      {parentAccountFor && (
        <ParentAccountDialog
          student={parentAccountFor}
          parents={parents[parentAccountFor.id] ?? []}
          onClose={() => setParentAccountFor(null)}
          onChanged={loadParents}
        />
      )}

      {showForm && (
        <AddStudentForm
          onAdd={(s) => {
            upsert(s);
            setShowForm(false);
          }}
        />
      )}

      {renameFor && (
        <StudentRenameForm
          key={renameFor.id}
          studentId={renameFor.id}
          currentName={renameFor.name}
          onClose={() => setRenameFor(null)}
          onSaved={(name) => {
            applyName(renameFor.id, name);
            setRenameFor(null);
            setNotice("تم تعديل اسم الطالب");
          }}
        />
      )}

      {credentialFor && (
        <StudentCredentialsForm
          student={credentialFor}
          existingUsername={usernames[credentialFor.id]}
          onClose={() => setCredentialFor(null)}
          onSaved={(username) => {
            setUsernames((prev) => ({ ...prev, [credentialFor.id]: username }));
            setAccounts((prev) => (credentialFor.id in prev ? prev : { ...prev, [credentialFor.id]: "teacher" }));
            setCredentialFor(null);
          }}
        />
      )}

      {notice && (
        <p role="status" className="no-print rounded-xl border border-border bg-success-soft px-4 py-3 text-sm font-medium text-success">
          {notice}
        </p>
      )}

      {unlinkFor && (
        <StudentUnlinkDialog
          endpoint="/api/students/unlink-login"
          studentId={unlinkFor.id}
          studentName={unlinkFor.name}
          onClose={() => setUnlinkFor(null)}
          onDone={() => {
            setUnlinkFor(null);
            setNotice("تم إلغاء دخول الطالب");
            // الفكّ قد ينقل الحساب إلى سجل آخر: نعيد الجلب بدل التخمين
            loadUsernames();
            loadAccounts();
            loadLinks();
          }}
        />
      )}

      {linkFor && (
        <LinkPanel
          student={linkFor}
          linkUsername={links[linkFor.id]}
          summaryLabel={linkSummaries[linkFor.id]}
          onClose={() => setLinkFor(null)}
          onLinked={(linkUsername, summaryLabel, updated) => {
            setLinks((prev) => ({ ...prev, [linkFor.id]: linkUsername }));
            setLinkSummaries((prev) => ({ ...prev, [linkFor.id]: summaryLabel }));
            upsert(updated);
            setLinkFor(null);
          }}
        />
      )}

      {parentsFor && (
        <SurfaceCard padding="md" className="no-print space-y-3" role="group" aria-labelledby="parents-panel-title">
          <div className="flex items-center justify-between gap-2">
            <h2 id="parents-panel-title" className="text-[15px] font-semibold">
              أولياء الأمور: <span className="font-naskh">{parentsFor.name}</span>
            </h2>
            <button onClick={() => setParentsFor(null)} className={closeClass}>
              إغلاق
            </button>
          </div>
          {isSupervisor && accountScoped && (
            <Button variant="ghost" onClick={() => setParentAccountFor(parentsFor)} className="min-h-11 px-4">
              إنشاء حساب لولي الأمر أو تغيير كلمة مروره
            </Button>
          )}
          <ParentInviteLink
            endpoint="/api/students/parent-link"
            studentId={parentsFor.id}
            shareText={`دعوة لمتابعة ابنك ${parentsFor.name} في حلقة التحفيظ:\n١) افتح الرابط أدناه\n٢) أنشئ حسابك كولي أمر\n٣) أدخل رمز الربط (مضمن في الرابط) ليُربط حسابك بابنك تلقائياً`}
          />
          {(parents[parentsFor.id] ?? []).length === 0 ? (
            <p className="text-[13px] text-muted-foreground">لا أولياء أمور مرتبطون بعد.</p>
          ) : (
            <ul className="divide-y divide-border">
              {parents[parentsFor.id].map((p) => (
                <li key={p.parentId} className="flex min-h-12 items-center justify-between gap-2 text-sm">
                  <span className="min-w-0">
                    {p.name} <span dir="ltr" className="text-xs text-muted-foreground">{p.login}</span>
                  </span>
                  {canUnlinkParents && (
                    <button
                      onClick={() => unlinkParent(parentsFor.id, p)}
                      className="min-h-11 shrink-0 cursor-pointer rounded-xl px-3 text-[13px] font-medium text-destructive hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                    >
                      إلغاء ربط ولي الأمر
                    </button>
                  )}
                </li>
              ))}
            </ul>
          )}
        </SurfaceCard>
      )}

      <section id="students-table" className="scroll-mt-4" aria-labelledby="students-list-title">
        <SectionTitle id="students-list-title">قائمة الطلاب</SectionTitle>

        <div className="no-print mb-3 space-y-2.5">
          <div className="relative">
            <SearchIcon
              size={16}
              className="pointer-events-none absolute start-3.5 top-1/2 -translate-y-1/2 text-muted-foreground"
            />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="ابحث بالاسم أو الحلقة"
              aria-label="ابحث بالاسم أو الحلقة"
              className={`${inputClass} ps-10`}
            />
          </div>
          <div className="flex flex-wrap gap-2">
            <Link href="/students/invites" className={toolbarLinkClass}>
              روابط الدعوة
            </Link>
            <a href="/api/students/export" className={toolbarLinkClass}>
              تنزيل القائمة (ملف Excel)
            </a>
            {importEnabled && (
              <Link href="/students/import" className={toolbarLinkClass}>
                إضافة طلاب دفعة واحدة
              </Link>
            )}
          </div>
        </div>

        <div className="mb-3">
          <StudentActionsHelp
            actions={isSupervisor ? ["rating", "rename", "password", "unlink", "parent", "oldApp"] : ["rating", "parent", "oldApp"]}
          />
        </div>

        {filtered.length === 0 ? (
          <EmptyState title="لا نتائج مطابقة للبحث." />
        ) : (
          <SurfaceCard padding="xs">
            <ul className="divide-y divide-border">
              {filtered.slice(0, paging.visible).map((student) => (
                <StudentRow
                  key={student.id}
                  student={student}
                  attendance={attendance[student.id]}
                  fee={fees?.[student.id]}
                  showFees={fees !== null}
                  parentCount={parents[student.id]?.length ?? 0}
                  username={usernames[student.id]}
                  hasAccount={student.id in accounts}
                  loginSource={accounts[student.id] ?? null}
                  linked={Boolean(links[student.id])}
                  isSupervisor={isSupervisor}
                  onRate={(rating) => upsert({ ...student, rating })}
                  onRename={() => setRenameFor(student)}
                  onCredentials={() => setCredentialFor(student)}
                  onParents={() => setParentsFor(student)}
                  onLink={() => setLinkFor(student)}
                  onUnlink={() => setUnlinkFor(student)}
                />
              ))}
            </ul>
            <ShowMoreButton remaining={paging.remaining} onClick={paging.more} />
          </SurfaceCard>
        )}
      </section>

      <section aria-labelledby="students-overview-title">
        <div className="flex items-center justify-between gap-2">
          <SectionTitle id="students-overview-title">الإحصاءات</SectionTitle>
          <button
            type="button"
            onClick={() => setStatsOpen((v) => !v)}
            aria-expanded={statsOpen}
            aria-controls="students-overview-body"
            className="no-print ink-press mb-2.5 inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-xl border border-border bg-surface px-3 text-[13px] font-medium text-foreground transition-colors duration-200 hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring lg:hidden"
          >
            {statsOpen ? "إخفاء" : "عرض"}
            <ChevronDownIcon size={16} className={statsOpen ? "rotate-180" : ""} />
          </button>
        </div>
        {/* جوال: مطويّة افتراضياً كي تبقى القائمة أولاً؛ ديسكتوب: ظاهرة دائماً */}
        <div id="students-overview-body" className={`space-y-3 sm:space-y-4 ${statsOpen ? "" : "hidden lg:block lg:space-y-4"}`}>
          <Panel title="أوراد الحلقة اليومية (٣٠ يوماً)">
            <AreaChart
              points={wardsDaily}
              ariaLabel={`أوراد الحلقة يومياً خلال آخر ٣٠ يوماً، الإجمالي ${wardsTotal} ورداً`}
            />
          </Panel>

          <StudentsPanels students={students} attendance={attendance} fees={fees} />
        </div>
      </section>
    </div>
  );
}

/**
 * صف طالب مضغوط على الجوال: السطر الأول (اسم + إتقان) والفرعي سطر واحد، وأفعال الصف
 * (التقييم النجمي وأزرار STUDENT_ACTIONS) داخل لوحة تُفتح بزر «خيارات».
 * من sm فما فوق تبقى الأفعال ظاهرة تحت الصف كما كانت.
 */
function StudentRow({
  student,
  attendance,
  fee,
  showFees,
  parentCount,
  username,
  hasAccount,
  loginSource,
  linked,
  isSupervisor,
  onRate,
  onRename,
  onCredentials,
  onParents,
  onLink,
  onUnlink,
}: {
  student: Student;
  attendance?: AttendanceSummary;
  fee?: { status: FeeStatus; periodLabel: string };
  showFees: boolean;
  parentCount: number;
  username?: string;
  /** له دخول بحسب /api/students/accounts (يُعرض مصدره) */
  hasAccount: boolean;
  loginSource: LoginSourceValue | null;
  linked: boolean;
  isSupervisor: boolean;
  onRate: (rating: number) => void;
  onRename: () => void;
  onCredentials: () => void;
  onParents: () => void;
  onLink: () => void;
  onUnlink: () => void;
}) {
  const [actionsOpen, setActionsOpen] = useState(false);
  const mastery = avgMastery(student);
  const subParts = [student.group, `${pageCount(student).toLocaleString("en")} ص`, juzLabel(studentJuzes(student))].filter(Boolean);
  const actionsId = `student-actions-${student.id}`;

  return (
    <li className="px-1.5 py-1">
      <div className="flex items-center">
        <Link
          href={`/students/${encodeURIComponent(student.id)}`}
          className="ink-row flex min-h-16 min-w-0 flex-1 items-center gap-3 rounded-2xl px-2 py-1.5 text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
        >
          <span
            aria-hidden="true"
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-accent-soft text-base font-semibold text-accent-ink sm:h-11 sm:w-11"
          >
            {Array.from(student.name.trim())[0] ?? "؟"}
          </span>
          <span className="min-w-0 flex-1">
            <span className="flex items-center gap-x-2">
              <span className="truncate text-base font-semibold leading-tight">{student.name}</span>
              {hasAccount ? (
                <LoginSourceBadge source={loginSource} username={username} className="hidden sm:inline-flex" />
              ) : (
                username && <Badge>حساب</Badge>
              )}
              {parentCount > 0 && (
                <span className="shrink-0 text-xs text-muted-foreground" title="أولياء أمور مرتبطون">
                  👪 {parentCount}
                </span>
              )}
            </span>
            {/* على الجوال: العلامة سطر مستقل فلا تزاحم الاسم */}
            {hasAccount && <LoginSourceBadge source={loginSource} className="mt-1 flex sm:hidden" />}
            <span className="tabular mt-0.5 block truncate text-[13px] text-muted-foreground">{subParts.join(" · ")}</span>
            <span className="tabular hidden truncate text-[13px] text-muted-foreground sm:block">
              {attendance?.presentPct != null ? `حضور ${attendance.presentPct}٪ · غياب ${attendance.absent}` : "حضور —"}
              {showFees && (
                <>
                  {" · "}
                  {fee ? <span title={`الفترة ${fee.periodLabel}`}>{`الرسوم: ${STATUS_LABELS[fee.status]}`}</span> : "الرسوم: —"}
                </>
              )}
            </span>
          </span>
          <Pill tone={mastery >= 75 ? "ok" : "default"}>
            <span className="hidden sm:inline">إتقان </span>
            {mastery}٪
          </Pill>
          <span className="shrink-0 text-muted-foreground">
            <ChevronLeftIcon size={18} />
          </span>
        </Link>
        <button
          type="button"
          onClick={() => setActionsOpen((v) => !v)}
          aria-expanded={actionsOpen}
          aria-controls={actionsId}
          aria-label={`خيارات ${student.name}`}
          className="no-print flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-xl text-muted-foreground transition-colors duration-200 hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring sm:hidden"
        >
          <ChevronDownIcon size={18} className={actionsOpen ? "rotate-180" : ""} />
        </button>
      </div>
      <div
        id={actionsId}
        className={`no-print flex-wrap items-center gap-2 px-2 pb-1.5 pt-1 sm:ps-[4.75rem] ${actionsOpen ? "flex" : "hidden sm:flex"}`}
      >
        <span className="tabular w-full text-[13px] text-muted-foreground sm:hidden">
          {attendance?.presentPct != null ? `حضور ${attendance.presentPct}٪ · غياب ${attendance.absent}` : "حضور —"}
          {showFees && (
            <>
              {" · "}
              {fee ? `الرسوم: ${STATUS_LABELS[fee.status]}` : "الرسوم: —"}
            </>
          )}
        </span>
        <StarRating value={student.rating} onChange={onRate} />
        {isSupervisor && (
          <button onClick={onRename} className={rowActionClass}>
            {STUDENT_ACTIONS.rename.label}
          </button>
        )}
        {isSupervisor && username && (
          <button onClick={onCredentials} className={rowActionClass}>
            {STUDENT_ACTIONS.password.label}
          </button>
        )}
        {isSupervisor && hasAccount && (
          <button onClick={onUnlink} className={rowActionClass}>
            {STUDENT_ACTIONS.unlink.label}
          </button>
        )}
        <button onClick={onParents} className={rowActionClass}>
          {STUDENT_ACTIONS.parent.label}
        </button>
        {linked && <Badge tone="good">مرتبط بالتطبيق القديم</Badge>}
        <button onClick={onLink} className={rowActionClass}>
          {linked ? "جلب بياناته من التطبيق القديم" : STUDENT_ACTIONS.oldApp.label}
        </button>
      </div>
    </li>
  );
}

/** علامة من أنشأ دخول الطالب + اسم مستخدمه (لاتيني، يُعرض LTR) */
function LoginSourceBadge({
  source,
  username,
  className = "inline-flex",
}: {
  source: LoginSourceValue | null;
  username?: string;
  className?: string;
}) {
  const { text, tone } = loginSourceLabel(source);
  return (
    // العلامة لا تنكسر سطرين؛ موضعها (بجانب الاسم أو تحته) يحدده className
    <span className={`${className} shrink-0 items-center gap-1 whitespace-nowrap`}>
      <Badge tone={tone}>{text}</Badge>
      {username && (
        <span dir="ltr" className="tabular max-w-[7rem] truncate text-xs text-muted-foreground" title="اسم المستخدم">
          {username}
        </span>
      )}
    </span>
  );
}

function AddStudentForm({ onAdd }: { onAdd: (student: Student) => void }) {
  const [name, setName] = useState("");
  const [group, setGroup] = useState("الحلقة الأولى");
  const [fromJuz, setFromJuz] = useState(30);
  const [toJuz, setToJuz] = useState(30);
  const [mastery, setMastery] = useState(70);

  function submit(event: React.FormEvent) {
    event.preventDefault();
    if (!name.trim()) return;

    const { from, to } = juzToPages(fromJuz, toJuz);
    const masteryMap: Record<number, number> = {};
    for (let j = Math.min(fromJuz, toJuz); j <= Math.max(fromJuz, toJuz); j++) {
      masteryMap[j] = mastery;
    }

    onAdd({
      id: `s${Date.now()}`,
      name: name.trim(),
      group,
      ranges: [{ from, to, monthsAgo: 6 }],
      mastery: masteryMap,
      active: true,
      rating: 0,
    });
    setName("");
  }

  return (
    <SurfaceCard padding="md" className="no-print" role="group" aria-labelledby="add-student-title">
      <h2 id="add-student-title" className="mb-3 text-[15px] font-semibold">
        إضافة طالب
      </h2>
      <form onSubmit={submit} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <Field label="الاسم">
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            required
            className={inputClass}
          />
        </Field>
        <Field label="الحلقة">
          <input
            value={group}
            onChange={(e) => setGroup(e.target.value)}
            className={inputClass}
          />
        </Field>
        <Field label="من جزء">
          <NumberInput value={fromJuz} onChange={setFromJuz} min={1} max={30} />
        </Field>
        <Field label="إلى جزء">
          <NumberInput value={toJuz} onChange={setToJuz} min={1} max={30} />
        </Field>
        <Field label={`الإتقان: ${mastery}٪`}>
          <input
            type="range"
            min={20}
            max={98}
            value={mastery}
            onChange={(e) => setMastery(Number(e.target.value))}
            className="h-11 w-full cursor-pointer accent-primary"
          />
        </Field>
        <div className="lg:col-span-5">
          <Button type="submit" className="min-h-11 px-5">
            حفظ الطالب
          </Button>
        </div>
      </form>
    </SurfaceCard>
  );
}

/**
 * تقييم نجمي خاص بالمعلّم فقط — لا يظهر للطالب في أي واجهة (نظام تسجيل
 * دخوله يستخدم StudentAccount وهو نوع منفصل لا يحمل هذا الحقل أصلاً).
 */
function StarRating({ value, onChange }: { value: number; onChange: (rating: number) => void }) {
  return (
    <div className="flex" title="تقييمك الخاص لهذا الطالب — لا يراه الطالب" role="group" aria-label="تقييمك الخاص">
      {[1, 2, 3, 4, 5].map((n) => (
        <button
          key={n}
          type="button"
          onClick={() => onChange(n === value ? 0 : n)}
          aria-label={`تقييم ${n} من ٥`}
          className="flex h-11 w-9 cursor-pointer items-center justify-center rounded-lg text-lg leading-none transition-colors duration-200 hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
        >
          <span className={n <= value ? "text-accent-ink" : "text-border-strong"}>★</span>
        </button>
      ))}
    </div>
  );
}

/** شريط تراجع عن الحذف — يظهر بس لو فيه طالب محذوف خلال آخر ٢٤ ساعة */
function DeletedBanner({
  deleted,
  onRestore,
}: {
  deleted: DeletedStudent[];
  onRestore: (id: string) => void;
}) {
  if (deleted.length === 0) return null;
  return (
    <SurfaceCard padding="md" className="no-print flex flex-wrap items-center gap-2 bg-accent-soft!" role="status">
      <span className="text-sm text-foreground">
        حُذف مؤخراً: {deleted.map((d) => d.name).join("، ")}
      </span>
      <div className="flex flex-wrap gap-1.5">
        {deleted.map((d) => (
          <Button key={d.id} variant="ghost" onClick={() => onRestore(d.id)} className="min-h-11 px-3 text-[13px]">
            استرجاع {d.name}
          </Button>
        ))}
      </div>
    </SurfaceCard>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1 block text-[13px] text-muted-foreground">{label}</span>
      {children}
    </label>
  );
}

/** يمنح طالباً حساب دخول (اسم مستخدم + كلمة مرور) ليسجّل ورده بنفسه */
function StudentCredentialsForm({
  student,
  existingUsername,
  onClose,
  onSaved,
}: {
  student: Student;
  existingUsername?: string;
  onClose: () => void;
  onSaved: (username: string) => void;
}) {
  const [username, setUsername] = useState(existingUsername ?? "");
  const userHint = useLatinUsername();
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/students/credentials", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ studentId: student.id, username: username.trim(), password }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setError(data.error ?? "تعذّر حفظ الحساب");
        return;
      }
      onSaved(username.trim());
    } catch {
      setError("تعذّر الاتصال بالخادم");
    } finally {
      setBusy(false);
    }
  }

  const field = inputClass;

  return (
    <SurfaceCard padding="md" className="no-print" role="group" aria-labelledby="credentials-title">
      <div className="mb-3 flex items-center justify-between gap-2">
        <h2 id="credentials-title" className="text-[15px] font-semibold">
          حساب دخول الطالب: <span className="font-naskh">{student.name}</span>
        </h2>
        <button
          type="button"
          onClick={onClose}
          className={closeClass}
        >
          إغلاق
        </button>
      </div>
      <form onSubmit={submit} className="grid gap-3 sm:grid-cols-2">
        <Field label="اسم المستخدم">
          <input
            value={username}
            onChange={(e) => setUsername(userHint.clean(e.target.value))}
            autoComplete="off"
            minLength={3}
            required
            {...latinInputProps}
            className={`${field} text-left`}
          />
          <UsernameHint show={userHint.stripped} tone="default" />
        </Field>
        <Field label={existingUsername ? "كلمة مرور جديدة" : "كلمة المرور"}>
          <input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoComplete="new-password"
            minLength={6}
            required
            {...latinInputProps}
            className={`${field} text-left`}
          />
          <PasswordHint value={password} tone="default" />
        </Field>
        <div className="sm:col-span-2">
          {error && <p className="mb-2 text-sm text-destructive">{error}</p>}
          <Button type="submit" disabled={busy} className="min-h-11 px-5">
            {busy ? "لحظة…" : "حفظ الحساب"}
          </Button>
          <p className="mt-2 text-[13px] text-muted-foreground">
            يفتح الطالب صفحة <span className="tabular">/student</span> ويسجّل الدخول بهذا الحساب
            ليرسل ورده.
          </p>
        </div>
      </form>
    </SurfaceCard>
  );
}

function NumberInput({
  value,
  onChange,
  min,
  max,
}: {
  value: number;
  onChange: (n: number) => void;
  min: number;
  max: number;
}) {
  return (
    <input
      type="number"
      value={value}
      min={min}
      max={max}
      onChange={(e) => onChange(Number(e.target.value))}
      className={`tabular ${inputClass}`}
    />
  );
}
