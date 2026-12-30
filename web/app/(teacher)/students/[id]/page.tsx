"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { Button } from "@/components/ui";
import { EmptyState, SectionTitle, Skeleton, StatCard, SurfaceCard } from "@/components/ds";
import { resetStore } from "@/lib/store";
import { ParentInviteLink } from "@/components/parent-invite-link";
import { StudentRenameForm } from "@/components/student-rename-form";
import { ParentAccountDialog, type ParentEntry } from "@/components/accounts/parent-account-dialog";
import { WardListItem } from "@/components/ward-list";
import { FeatureGate } from "@/components/features/feature-gate";
import { JuzProgressCard } from "@/components/juz-progress";
import { TOTAL_JUZ, TOTAL_PAGES } from "@/lib/quran";
import { ReviewTrackCountsCard } from "@/components/review-track-bits";
import { formatJuzFraction, type JuzProgress } from "@/lib/juz-progress";
import type { ReviewTrackCounts } from "@/lib/review-tracks";
import { reviewTrackLabels, DEFAULT_REVIEW_TRACK_CONFIG, type ReviewTrackConfig } from "@/lib/review-track-config";
import type { WardLog } from "@/lib/types";
import { useTeacherNav } from "@/components/teacher-nav-context";

/** رابط ثانوي بشكل زر — ≥44px */
const secondaryLinkClass =
  "ink-press inline-flex min-h-11 items-center rounded-xl border border-border bg-surface px-4 text-sm font-medium text-foreground transition-colors duration-200 hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring";

type StudentDetail = {
  student: { id: string; name: string; group: string };
  progress: JuzProgress;
  trackCounts: { days7: ReviewTrackCounts; days30: ReviewTrackCounts };
  reviewTrackConfig?: ReviewTrackConfig;
  wards: WardLog[];
};

/**
 * B3 — صفحة طالب واحد عند المعلّم: تقدّم الأجزاء من تاريخ أوراده الكامل،
 * وعدّادات المراجعة لكل مسار، وآخر أوراده. الوصول محصور بالحلقة — الـAPI
 * يرجع 404 لأي طالب خارجها قبل كشف أي شيء.
 */
export default function TeacherStudentPage() {
  const params = useParams<{ id: string }>();
  const accountScoped = useTeacherNav().access?.permissionScoped === true;
  const [detail, setDetail] = useState<StudentDetail | "error" | null>(null);
  // زر الحذف للمشرف فقط — الدور من الخادم (/api/teacher/settings)، لا افتراض بالواجهة
  const [isSupervisor, setIsSupervisor] = useState(false);
  // زر «تسجيل ورد» لحلقات الابتدائي فقط (001 T028، FR-003) — من ملف الفئة بالخادم
  const [teacherRecords, setTeacherRecords] = useState(false);
  // 009 (US9): أولياء هذا الطالب (للمشرف) ونافذة حساب ولي الأمر
  const [studentParents, setStudentParents] = useState<ParentEntry[]>([]);
  const [parentAccountOpen, setParentAccountOpen] = useState(false);
  const [renaming, setRenaming] = useState(false);

  const loadParents = useCallback(() => {
    fetch("/api/students/parents")
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { parents?: Record<string, ParentEntry[]> } | null) => {
        setStudentParents(data?.parents?.[params.id] ?? []);
      })
      .catch(() => {});
  }, [params.id]);

  useEffect(() => {
    if (isSupervisor) loadParents();
  }, [isSupervisor, loadParents]);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/teacher/settings")
      .then((res) => (res.ok ? res.json() : null))
      .then(
        (
          data:
            | { role?: "supervisor" | "assistant"; stageProfile?: { teacherRecords?: boolean } }
            | null,
        ) => {
          if (cancelled || !data) return;
          if (data.role) setIsSupervisor(data.role === "supervisor");
          setTeacherRecords(data.stageProfile?.teacherRecords === true);
        },
      )
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    fetch(`/api/teacher/students/${encodeURIComponent(params.id)}`)
      .then((res): Promise<StudentDetail | "error"> => (res.ok ? res.json() : Promise.resolve("error")))
      .then((data) => {
        if (!cancelled) setDetail(data);
      })
      .catch(() => {
        if (!cancelled) setDetail("error");
      });
    return () => {
      cancelled = true;
    };
  }, [params.id]);

  if (detail === null) {
    return (
      <div className="space-y-5" role="status" aria-busy="true">
        <span className="sr-only">جارٍ التحميل…</span>
        <Skeleton className="h-28" />
        <div className="grid grid-cols-3 gap-3" aria-hidden="true">
          <Skeleton className="h-28" />
          <Skeleton className="h-28" />
          <Skeleton className="h-28" />
        </div>
        <Skeleton className="h-56" />
      </div>
    );
  }
  if (detail === "error") {
    return (
      <EmptyState
        title="لم نجد هذا الطالب في حلقتك."
        action={
          <Link href="/students" className={secondaryLinkClass}>
            → كل الطلاب
          </Link>
        }
      />
    );
  }

  const { student, progress } = detail;
  const pagePct = Math.min(100, (progress.pagesMemorized / TOTAL_PAGES) * 100);
  const juzPct = Math.min(100, (progress.juzFraction / TOTAL_JUZ) * 100);

  return (
    <div className="space-y-5 lg:space-y-6">
      <Link href="/students" className="-mb-2 inline-flex min-h-11 items-center text-[13px] font-semibold text-accent-ink hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring">
        → كل الطلاب
      </Link>

      <header>
        <SurfaceCard padding="md" className="flex flex-wrap items-center gap-x-4 gap-y-3">
          <span
            aria-hidden="true"
            className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-accent-soft font-display text-2xl font-bold text-accent-ink"
          >
            {Array.from(student.name.trim())[0] ?? "؟"}
          </span>
          <div className="min-w-0 flex-1">
            <h1 className="font-display text-[28px] font-bold leading-[1.15] sm:text-[34px]">{student.name}</h1>
            <p className="mt-1 text-[13px] text-muted-foreground">{student.group}</p>
          </div>
          {isSupervisor && !renaming && (
            <Button variant="ghost" onClick={() => setRenaming(true)} className="no-print min-h-11 px-4">
              تعديل الاسم
            </Button>
          )}
          {/* الابتدائي فقط: افتح شاشة التسجيل على هذا الطالب مباشرة (سيناريو 4) */}
          {teacherRecords && (
            <Link
              href={`/record?student=${encodeURIComponent(student.id)}`}
              className="ink-press inline-flex min-h-12 w-full items-center justify-center rounded-xl bg-primary px-5 text-sm font-bold text-on-primary transition-colors duration-200 hover:bg-primary-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring sm:w-auto"
            >
              تسجيل ورد
            </Link>
          )}
        </SurfaceCard>
      </header>

      {renaming && (
        <StudentRenameForm
          studentId={student.id}
          currentName={student.name}
          onClose={() => setRenaming(false)}
          onSaved={(name) => {
            setDetail({ ...detail, student: { ...student, name } });
            resetStore();
            setRenaming(false);
          }}
        />
      )}

      <section aria-labelledby="student-stats-title">
        <SectionTitle id="student-stats-title">ملخّص الحفظ</SectionTitle>
        <div className="grid grid-cols-3 gap-3">
          <StatCard
            label="الأجزاء"
            value={formatJuzFraction(progress.juzFraction)}
            meter={juzPct}
            foot={<span>من {TOTAL_JUZ.toLocaleString("en")} جزء</span>}
          />
          <StatCard
            label="الصفحات"
            value={progress.pagesMemorized.toLocaleString("en")}
            meter={pagePct}
            foot={<span>من {TOTAL_PAGES.toLocaleString("en")}</span>}
          />
          <StatCard
            label="الأوراد"
            value={detail.wards.length.toLocaleString("en")}
            foot={<span>آخر المسجّلة</span>}
          />
        </div>
      </section>

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_360px] lg:items-start lg:gap-6">
        <div className="space-y-5 lg:space-y-6">
          <FeatureGate feature="juz_progress">
            <JuzProgressCard progress={progress} />
          </FeatureGate>

          {detail.reviewTrackConfig?.enabled !== false && (
            <ReviewTrackCountsCard
              days7={detail.trackCounts.days7}
              days30={detail.trackCounts.days30}
              labels={reviewTrackLabels((detail.reviewTrackConfig ?? DEFAULT_REVIEW_TRACK_CONFIG).naming)}
            />
          )}

          <section aria-labelledby="student-wards-title">
            <SectionTitle id="student-wards-title">آخر الأوراد</SectionTitle>
            {detail.wards.length === 0 ? (
              <EmptyState title="لا أوراد مسجّلة بعد." />
            ) : (
              <ul className="space-y-2">
                {detail.wards.map((log) => (
                  <WardListItem key={log.id} log={log} trackConfig={detail.reviewTrackConfig} />
                ))}
              </ul>
            )}
          </section>
        </div>

        <div className="space-y-5 lg:space-y-6">
          {/* دعوة ولي الأمر — نفس آلية رابط الدعوة بصفحة الطلاب (لا آلية جديدة) */}
          <section aria-labelledby="student-parent-title">
            <SectionTitle id="student-parent-title">دعوة ولي الأمر</SectionTitle>
            <SurfaceCard padding="md" className="space-y-3">
              <p className="text-[13px] leading-relaxed text-muted-foreground">
                أنشئ رابط دعوة وأرسله لولي أمر {student.name} عبر واتساب — يفتحه، ينشئ حسابه، ويدخل رمز الربط فيُربط بابنه تلقائياً.
              </p>
              {isSupervisor && accountScoped && (
                <div className="space-y-2 border-b border-border pb-3">
                  <p className="text-[13px] leading-relaxed text-muted-foreground">
                    أو أنشئ أنت حساب ولي الأمر بنفسك: تضع اسم الدخول وكلمة المرور وتسلّمهما له مرة واحدة، أو تربط حساباً موجوداً، أو تعيد تعيين الكلمة.
                  </p>
                  {studentParents.length > 0 && (
                    <ul className="text-sm">
                      {studentParents.map((p) => (
                        <li key={p.parentId} className="flex min-h-11 items-center justify-between gap-2">
                          <span className="font-naskh">{p.name}</span>
                          <span dir="ltr" className="truncate text-xs text-muted-foreground">
                            {p.login}
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}
                  <Button variant="ghost" onClick={() => setParentAccountOpen(true)} className="min-h-11 px-4">
                    إنشاء حساب لولي الأمر أو تغيير كلمة مروره
                  </Button>
                </div>
              )}
              <ParentInviteLink
                endpoint="/api/students/parent-link"
                studentId={student.id}
                shareText={`دعوة لمتابعة ابنك ${student.name} في حلقة التحفيظ:\n١) افتح الرابط أدناه\n٢) أنشئ حسابك كولي أمر\n٣) أدخل رمز الربط (مضمن في الرابط) ليُربط حسابك بابنك تلقائياً`}
              />
            </SurfaceCard>
          </section>

          {parentAccountOpen && (
            <ParentAccountDialog
              student={{ id: student.id, name: student.name }}
              parents={studentParents}
              onClose={() => setParentAccountOpen(false)}
              onChanged={loadParents}
            />
          )}

          {isSupervisor && <DangerZone studentId={student.id} name={student.name} />}
        </div>
      </div>
    </div>
  );
}

/**
 * منطقة الخطر — حذف الطالب (للمشرف فقط). الحذف ناعم: يظهر شريط «استرجاع»
 * بصفحة الطلاب لمدة ٢٤ ساعة. نفس واجهة الـAPI السابقة (DELETE /api/students).
 */
function DangerZone({ studentId, name }: { studentId: string; name: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function confirmDelete() {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/students", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: studentId }),
      });
      if (!res.ok) {
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        setError(data.error ?? "تعذّر الحذف");
        return;
      }
      resetStore(); // تُعاد قائمة الطلاب من الخادم عند فتح صفحة الطلاب
      router.push("/students");
    } catch {
      setError("تعذّر الاتصال بالخادم");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section
      aria-labelledby="danger-zone-title"
      className="no-print space-y-3 rounded-[20px] border border-destructive/40 bg-surface p-4"
    >
      <h2 id="danger-zone-title" className="text-[15px] font-semibold text-destructive">
        منطقة الخطر
      </h2>
      <p className="text-[13px] leading-relaxed text-muted-foreground">
        حذف {name} يخفيه من حلقتك. يمكنك التراجع واسترجاعه خلال ٢٤ ساعة من صفحة الطلاب.
      </p>
      <Button variant="danger" onClick={() => setOpen(true)} className="min-h-11 px-4">
        حذف الطالب
      </Button>

      {open && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-foreground/50 p-4"
          onKeyDown={(e) => {
            if (e.key === "Escape" && !busy) setOpen(false);
          }}
        >
          <div
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="delete-student-title"
            className="w-full max-w-sm space-y-3 rounded-[20px] border border-border bg-surface p-5 shadow-xl"
          >
            <h3 id="delete-student-title" className="text-base font-semibold text-foreground">
              حذف {name}؟
            </h3>
            <p className="text-sm text-muted-foreground">
              سيُحذف الطالب من قائمتك ويمكن استرجاعه خلال ٢٤ ساعة فقط.
            </p>
            {error && <p className="text-sm text-destructive">{error}</p>}
            <div className="flex justify-end gap-2">
              <Button variant="ghost" onClick={() => setOpen(false)} disabled={busy} autoFocus className="min-h-11 px-4">
                إلغاء
              </Button>
              <button
                type="button"
                onClick={confirmDelete}
                disabled={busy}
                className="ink-press min-h-11 cursor-pointer rounded-md bg-destructive px-4 text-sm font-medium text-on-primary transition-colors duration-200 hover:bg-destructive-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:cursor-not-allowed disabled:opacity-50"
              >
                {busy ? "جارٍ الحذف…" : "نعم، احذف"}
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
