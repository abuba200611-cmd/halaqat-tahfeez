"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { EmptyState, INK_PRESS, SectionTitle, Skeleton, SurfaceCard } from "@/components/ds";
import { Button } from "@/components/ui";
import { PushToggle } from "@/components/push-toggle";
import { WardsTabs } from "@/components/wards-tabs";
import { ReviewTrackSelect } from "@/components/review-track-bits";
import { WardErrorGrader } from "@/components/ward-error-grader";
import type { ErrorCounts, ErrorGradingConfig } from "@/lib/error-grading";
import { juzLabel, juzesOfRange } from "@/lib/quran";
import { pageRangeOfAyahRange } from "@/lib/quran-surahs";
import { formatAyahRange, formatReviewSegments } from "@/lib/ward-ayah";
import {
  hifzRangeText,
  reviewRangeText as unitReviewRangeText,
} from "@/lib/student-ward-display";
import { kubraWindow, reviewTextWithTracks, suggestReviewTrackFor } from "@/lib/review-tracks";
import type { WardUnit } from "@/lib/halaqah-stage";
import {
  DEFAULT_REVIEW_TRACK_CONFIG,
  parseReviewTrackConfig,
  reviewTrackLabels,
  reviewTrackTermsText,
  type ReviewTrackConfig,
} from "@/lib/review-track-config";
import type { AyahRange, PageRange, ReviewTrack, WardLog, WardStatus } from "@/lib/types";
import { ButtonsHelp, type ButtonHelp } from "@/components/buttons-help";
import { refreshNewWardBadge } from "@/components/new-ward-badge";

const STATUS_LABEL: Record<WardStatus, string> = {
  new: "جديد",
  seen: "مطّلع عليه",
  approved: "معتمد",
  needs_revision: "يحتاج إعادة",
};

const WARD_ACTIONS_HELP: ButtonHelp[] = [
  { label: "اعتماد الورد", help: "الورد صحيح: يُحسب للطالب." },
  { label: "اطّلعت عليه فقط", help: "قرأته ولم تقرر بعد: يخرج من «الجديدة»، وتقدر تعتمده لاحقاً." },
  { label: "اطلب إعادته من الطالب", help: "الورد يحتاج إعادة: اكتب السبب، فيصل للطالب ليسجّله من جديد." },
];
const OFFICER_CHECK_HELP: ButtonHelp = {
  label: "تمت مراجعته",
  help: "للورد الذي سجّله مسؤول الأوراد: تأكيد أنك راجعته بعده.",
};

/** زميل المراجعة (STEP 56) — تسمية حالة التأكيد */
const BUDDY_STATUS_LABEL: Record<"pending" | "confirmed" | "declined", string> = {
  pending: "بانتظار",
  confirmed: "مؤكَّد",
  declined: "مرفوض",
};

/** شارة من سجّل الورد (001 T037) — أوراد الطالب بلا شارة كما كانت */
const RECORDED_VIA_LABEL: Record<"teacher" | "queue", string> = {
  teacher: "سجّله المعلّم",
  queue: "سجّله الطابور",
};

/** رقاقة الحالة بنفس شكل Pill المشتركة، بأربع نغمات (Pill تعرف نغمتين فقط) — رموز الهوية فقط */
const STATUS_PILL: Record<WardStatus, string> = {
  new: "bg-accent-soft text-accent-ink",
  seen: "bg-muted text-muted-foreground",
  approved: "bg-success-soft text-success",
  needs_revision: "bg-destructive-soft text-destructive",
};

function StatusPill({ status }: { status: WardStatus }) {
  return (
    <span className={`tabular shrink-0 whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-semibold ${STATUS_PILL[status]}`}>
      {STATUS_LABEL[status]}
    </span>
  );
}

const ACTION_BTN = "min-h-11 rounded-xl px-4";
const PANEL = "space-y-2 rounded-[14px] border border-border bg-background p-3";

/**
 * الحفظ يبقى نطاقاً واحداً دائماً. وحدة الفئة (001 T035) تعيد التشكيل عبر
 * hifzRangeText المشتركة؛ وبلا فئة يبقى نص الوارد الحالي كما هو حرفياً.
 */
function rangeText(range: PageRange | null, ayahRange: AyahRange | null, unit: WardUnit | null): string | null {
  if (unit) return hifzRangeText(range, ayahRange, unit);
  if (ayahRange) return formatAyahRange(ayahRange);
  if (!range) return null;
  return `صفحة ${range.from}–${range.to} · ${juzLabel(juzesOfRange(range.from, range.to))}`;
}

/**
 * المراجعة: تفضّل مقاطع STEP 52 (مهما كان عددها)، ثم نطاق STEP 49 القديم بمقطع واحد، ثم الصفحات المجرّدة لأقدم الأوراد.
 * بوحدة الفئة يعاد تشكيل النطاق الواحد والصفحات عبر الدالة المشتركة.
 */
function reviewRangeText(ward: WardLog, unit: WardUnit | null): string | null {
  if (ward.reviewSegments && ward.reviewSegments.length > 0) return formatReviewSegments(ward.reviewSegments);
  if (unit) return unitReviewRangeText(ward, unit);
  return rangeText(ward.review, ward.reviewAyah, null);
}

const REVISION_NOTE_MAX = 500;

export default function InboxPage() {
  const [wards, setWards] = useState<WardLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<"all" | "new" | "officer">("all");
  const onlyNew = filter === "new";
  // أوراد سجّلها مسؤول الأوراد (009): معرّف الورد ← اسمه وهل رُوجع
  const [officerWards, setOfficerWards] = useState<Record<number, { name: string; checked: boolean }>>({});
  const [checkError, setCheckError] = useState<string | null>(null);

  // B3: إعدادات تصنيف المراجعة من جامع الحلقة — التفعيل والصفحات والتسمية
  const [reviewTrackConfig, setReviewTrackConfig] = useState<ReviewTrackConfig>(DEFAULT_REVIEW_TRACK_CONFIG);

  // 001 T035: وحدة عرض فئة الحلقة — null للحلقة بلا فئة (النص الحالي كما هو)
  const [unit, setUnit] = useState<WardUnit | null>(null);

  // حالة نموذج "طلب إعادة" — ورد واحد مفتوح كحد أقصى في كل مرة
  const [revisionOpenId, setRevisionOpenId] = useState<number | null>(null);
  const [revisionNote, setRevisionNote] = useState("");
  const [revisionBusy, setRevisionBusy] = useState(false);
  const [revisionError, setRevisionError] = useState<string | null>(null);

  // B3: مسوّدة تصنيف المقاطع (الكبرى/الصغرى) — معرّف الورد ← قيمة كل مقطع
  const [trackDrafts, setTrackDrafts] = useState<Record<number, (ReviewTrack | null)[]>>({});
  const [trackBusyId, setTrackBusyId] = useState<number | null>(null);
  const [trackError, setTrackError] = useState<string | null>(null);

  // تقييم نقاط الأخطاء: يظهر فقط إن فعّل الجامع الميزة (وإلا تبقى الواجهة كما هي)
  const [gradingConfig, setGradingConfig] = useState<ErrorGradingConfig | null>(null);
  useEffect(() => {
    let cancelled = false;
    fetch("/api/wards/grade")
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { enabled?: boolean; config?: ErrorGradingConfig } | null) => {
        if (!cancelled && data?.enabled && data.config) setGradingConfig(data.config);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  function onGraded(id: number, grade: { score: number; band: string; counts: ErrorCounts }) {
    setWards((prev) =>
      prev.map((w) =>
        w.id === id ? { ...w, errorScore: grade.score, errorBand: grade.band, errorCounts: grade.counts } : w,
      ),
    );
  }

  // الافتراضي آخر ٩٠ يوماً مع كل ما ينتظر قراراً؛ «عرض الأقدم» يجلب الكل
  const [showAll, setShowAll] = useState(false);
  const [hasOlder, setHasOlder] = useState(false);
  const [olderBusy, setOlderBusy] = useState(false);
  const [olderError, setOlderError] = useState<string | null>(null);

  const load = useCallback((all: boolean): Promise<boolean> => {
    return fetch(all ? "/api/wards?all=1" : "/api/wards")
      .then((res) => (res.ok ? res.json() : null))
      .then(
        (
          data: {
            wards?: WardLog[];
            officerWards?: { wardId: number; officerName: string; checked: boolean }[];
            reviewTrackConfig?: ReviewTrackConfig;
            stage?: string | null;
            unit?: WardUnit;
            hasOlder?: boolean;
          } | null,
        ) => {
          if (data) {
            setWards(data.wards ?? []);
            setHasOlder(data.hasOlder === true);
            setOfficerWards(
              Object.fromEntries((data.officerWards ?? []).map((o) => [o.wardId, { name: o.officerName, checked: o.checked }])),
            );
            if (data.reviewTrackConfig) setReviewTrackConfig(parseReviewTrackConfig(data.reviewTrackConfig));
            // بلا فئة (stage=null) لا وحدة عرض — نص الوارد كما هو (SC-005)
            setUnit(data.stage ? (data.unit ?? null) : null);
          }
          return data !== null;
        },
      )
      .catch(() => false)
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    void load(false);
  }, [load]);

  async function loadOlder() {
    setOlderBusy(true);
    setOlderError(null);
    if (await load(true)) setShowAll(true);
    else setOlderError("تعذّر تحميل الأوراد الأقدم، حاول مرة أخرى.");
    setOlderBusy(false);
  }

  const newCount = useMemo(() => wards.filter((w) => w.status === "new").length, [wards]);
  const awaitsCheck = (w: WardLog) => w.status === "approved" && officerWards[w.id]?.checked === false;
  const uncheckedCount = wards.filter(awaitsCheck).length;
  const shown = filter === "new" ? wards.filter((w) => w.status === "new") : filter === "officer" ? wards.filter(awaitsCheck) : wards;
  const trackLabels = useMemo(() => reviewTrackLabels(reviewTrackConfig.naming), [reviewTrackConfig.naming]);

  async function setStatus(id: number, status: WardStatus) {
    // تحديث متفائل ثم مزامنة
    setWards((prev) => prev.map((w) => (w.id === id ? { ...w, status } : w)));
    try {
      await fetch("/api/wards", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, status }),
      });
      refreshNewWardBadge();
    } catch {
      void load(showAll);
    }
  }

  /** «راجعته»: المعلّم اطّلع على ورد سجّله مسؤول الأوراد وأقرّه */
  async function markChecked(id: number) {
    setCheckError(null);
    try {
      const res = await fetch("/api/wards/officer", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id }),
      });
      if (!res.ok) throw new Error();
      setOfficerWards((prev) => (prev[id] ? { ...prev, [id]: { ...prev[id], checked: true } } : prev));
      refreshNewWardBadge();
    } catch {
      setCheckError("تعذّر حفظ المراجعة، حاول مرة أخرى.");
    }
  }

  function openRevisionForm(id: number) {
    setRevisionOpenId(id);
    setRevisionNote("");
    setRevisionError(null);
  }

  function closeRevisionForm() {
    setRevisionOpenId(null);
    setRevisionNote("");
    setRevisionError(null);
  }

  /**
   * B3: يفتح مسوّدة التصنيف — القيم المخزَّنة كما هي، وكل مقطع بلا قيمة
   * مخزَّنة يُعبَّى مسبقاً بالاقتراح (يغيّره المعلّم قبل «حفظ التصنيف» إن
   * شاء). بهذه الصفحة لا سجلّ حفظ كامل للطالب — حفظ هذا الورد نفسه هو
   * آخر نطاق معروف، فيحدّد الاتجاهَ قاعدةُ النصف الثاني من المصحف وحدها.
   * نافذة «الكبرى» بعدد صفحات جامع الحلقة (١٠ افتراضياً).
   */
  function openTrackDraft(ward: WardLog) {
    const count = ward.reviewSegments?.length ?? 0;
    const kubra = kubraWindow([ward.hifz], reviewTrackConfig.kubraPages);
    setTrackDrafts((prev) => ({
      ...prev,
      [ward.id]: Array.from({ length: count }, (_, i) => {
        const stored = ward.reviewSegmentTracks?.[i] ?? null;
        if (stored) return stored;
        const segment = ward.reviewSegments?.[i];
        const pages =
          ward.reviewSegmentPages?.[i] ??
          (segment ? pageRangeOfAyahRange(segment.fromSurah, segment.fromAyah, segment.toSurah, segment.toAyah) : null);
        return pages ? suggestReviewTrackFor(pages, kubra) : null;
      }),
    }));
    setTrackError(null);
  }

  /** B3: يحفظ التصنيفات — مسموح فقط قبل قرار المعلّم، والخطأ يظهر ولا يغيّر شيء */
  async function saveTrackDraft(id: number) {
    const draft = trackDrafts[id];
    if (!draft) return;
    setTrackBusyId(id);
    setTrackError(null);
    try {
      const res = await fetch("/api/wards/track", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, tracks: draft }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setTrackError(data.error ?? "تعذّر حفظ التصنيف");
        return;
      }
      setWards((prev) => prev.map((w) => (w.id === id ? { ...w, reviewSegmentTracks: draft } : w)));
      setTrackDrafts((prev) => {
        const next = { ...prev };
        delete next[id];
        return next;
      });
    } catch {
      setTrackError("تعذّر الاتصال بالخادم");
    } finally {
      setTrackBusyId(null);
    }
  }

  /** طلب إعادة له تدفق خاص (يتطلّب ملاحظة، ويعرض الخطأ صراحة) — لا يشارك setStatus أعلاه */
  async function submitRevision(id: number) {
    const note = revisionNote.trim();
    if (!note) {
      setRevisionError("اكتب ملاحظة توضّح سبب طلب الإعادة");
      return;
    }
    setRevisionBusy(true);
    setRevisionError(null);
    try {
      const res = await fetch("/api/wards", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, status: "needs_revision", note }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setRevisionError(data.error ?? "تعذّر إرسال طلب الإعادة");
        return;
      }
      setWards((prev) =>
        prev.map((w) => (w.id === id ? { ...w, status: "needs_revision", reviewNote: note } : w)),
      );
      setOfficerWards((prev) => (prev[id] ? { ...prev, [id]: { ...prev[id], checked: true } } : prev));
      closeRevisionForm();
      refreshNewWardBadge();
    } catch {
      setRevisionError("تعذّر الاتصال بالخادم");
    } finally {
      setRevisionBusy(false);
    }
  }

  if (loading) {
    return (
      <div className="space-y-5" aria-busy="true" aria-label="جارٍ تحميل أوراد الطلاب">
        <WardsTabs />
        <Skeleton className="h-16" />
        <Skeleton className="h-44" />
        <Skeleton className="h-44" />
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <WardsTabs />
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="font-display text-[34px] font-bold leading-[1.4] pb-[0.3em]">أوراد الطلاب</h1>
          <p className="mt-1 text-[13px] text-muted-foreground">
            {newCount > 0 ? (
              <span className="tabular font-semibold text-accent-ink">{newCount} جديد بانتظار اعتمادك</span>
            ) : (
              "كل الأوراد مطّلع عليها"
            )}
            {uncheckedCount > 0 && (
              <span className="tabular block font-semibold text-accent-ink">{uncheckedCount} سجّلها مسؤول الأوراد وتنتظر مراجعتك</span>
            )}
          </p>
        </div>
        <PushToggle />
      </header>

      <p className="no-print text-[13px] text-muted-foreground">
        إعدادات الحلقة (زميل المراجعة، زملاء الحلقة) انتقلت إلى{" "}
        <Link
          href="/settings"
          className="font-semibold text-accent-ink underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
        >
          الإعدادات
        </Link>
        .
      </p>

      <div className="flex flex-wrap gap-2" role="group" aria-label="تصفية الأوراد">
        {(
          [
            ["all", "الكل"],
            ["new", "الجديدة"],
            ...(Object.keys(officerWards).length > 0 ? ([["officer", `سجّلها المسؤول${uncheckedCount > 0 ? ` (${uncheckedCount})` : ""}`]] as const) : []),
          ] as const
        ).map(([value, label]) => {
          const on = value === filter;
          return (
            <button
              key={value}
              type="button"
              aria-pressed={on}
              onClick={() => setFilter(value)}
              className={`${INK_PRESS} min-h-11 cursor-pointer rounded-full border px-5 text-sm font-semibold transition-colors duration-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring ${
                on
                  ? "border-accent bg-accent-soft text-accent-ink"
                  : "border-border bg-surface text-muted-foreground hover:bg-muted"
              }`}
            >
              {label}
            </button>
          );
        })}
      </div>

      {checkError && (
        <p role="alert" className="text-sm text-destructive">
          {checkError}
        </p>
      )}

      {shown.length === 0 ? (
        <EmptyState
          title={
            filter === "officer"
              ? "راجعت كل ما سجّله مسؤول الأوراد."
              : onlyNew
              ? "لا توجد أوراد تنتظرك — كل شيء مطّلع عليه."
              : "لا توجد أوراد تنتظرك. يصل الورد هنا حين يسجّله الطالب من حسابه."
          }
          action={
            filter !== "all" ? undefined : (
              <Link href="/students/invites">
                <Button className={ACTION_BTN}>روابط الدعوة</Button>
              </Link>
            )
          }
        />
      ) : (
        <section aria-labelledby="inbox-list-title">
          <SectionTitle id="inbox-list-title">{filter === "officer" ? "سجّلها مسؤول الأوراد" : onlyNew ? "الأوراد الجديدة" : "كل الأوراد"}</SectionTitle>
          <div className="mb-3">
            <ButtonsHelp
              items={Object.keys(officerWards).length > 0 ? [...WARD_ACTIONS_HELP, OFFICER_CHECK_HELP] : WARD_ACTIONS_HELP}
            />
          </div>
          <ul className="grid gap-3 lg:grid-cols-2 lg:items-start">
            {shown.map((ward) => (
              <li key={ward.id}>
                <SurfaceCard padding="md" className="space-y-3">
                  <div className="flex items-center gap-3.5">
                    <span
                      aria-hidden="true"
                      className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[14px] bg-accent-soft text-base font-bold text-accent-ink"
                    >
                      {ward.studentName.trim().charAt(0)}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-base font-semibold leading-tight">{ward.studentName}</span>
                      <span className="tabular mt-0.5 block text-[13px] text-muted-foreground">{ward.date}</span>
                    </span>
                    <StatusPill status={ward.status} />
                  </div>

                  {(ward.previousAttemptId ||
                    ward.recordedVia === "teacher" ||
                    ward.recordedVia === "queue" ||
                    ward.buddy) && (
                    <div className="space-y-0.5 text-xs">
                      {ward.previousAttemptId && (
                        <p className="text-muted-foreground">↩ محاولة معادة بعد طلب إعادة سابق</p>
                      )}
                      {(ward.recordedVia === "teacher" || ward.recordedVia === "queue") && (
                        <p className="text-accent-ink">
                          {officerWards[ward.id]
                            ? `سجّله مسؤول الأوراد: ${officerWards[ward.id].name}${officerWards[ward.id].checked ? " · راجعه المعلّم ✓" : ""}`
                            : RECORDED_VIA_LABEL[ward.recordedVia]}
                        </p>
                      )}
                      {ward.buddy && (
                        <p className="text-muted-foreground">
                          🤝 مع: {ward.buddy.name} ({BUDDY_STATUS_LABEL[ward.buddy.status]})
                        </p>
                      )}
                    </div>
                  )}

                  <div className="space-y-0.5 text-sm text-muted-foreground">
                    {rangeText(ward.hifz, ward.hifzAyah, unit) && <p>حفظ: {rangeText(ward.hifz, ward.hifzAyah, unit)}</p>}
                    {reviewTextWithTracks(ward, reviewRangeText(ward, unit), reviewTrackConfig) && (
                      <p>مراجعة: {reviewTextWithTracks(ward, reviewRangeText(ward, unit), reviewTrackConfig)}</p>
                    )}
                    {ward.note && <p className="text-foreground">«{ward.note}»</p>}
                    {ward.status === "needs_revision" && ward.reviewNote && (
                      <p className="text-accent-ink">سبب طلب الإعادة: «{ward.reviewNote}»</p>
                    )}
                  </div>

                  {gradingConfig && <WardErrorGrader ward={ward} config={gradingConfig} onSaved={onGraded} />}

                  {(ward.status === "new" || ward.status === "seen") && (
                    <div className="space-y-2">
                      <div className="flex flex-wrap gap-2">
                        <Button onClick={() => setStatus(ward.id, "approved")} className={ACTION_BTN}>
                          اعتماد الورد
                        </Button>
                        {ward.status === "new" && (
                          <Button variant="ghost" onClick={() => setStatus(ward.id, "seen")} className={ACTION_BTN}>
                            اطّلعت عليه فقط
                          </Button>
                        )}
                        <Button
                          variant="ghost"
                          onClick={() =>
                            revisionOpenId === ward.id ? closeRevisionForm() : openRevisionForm(ward.id)
                          }
                          className={ACTION_BTN}
                        >
                          اطلب إعادته من الطالب
                        </Button>
                      </div>

                      {reviewTrackConfig.enabled && (ward.reviewSegments?.length ?? 0) > 0 && !trackDrafts[ward.id] && (
                        <Button variant="ghost" onClick={() => openTrackDraft(ward)} className={ACTION_BTN}>
                          تحديد نوع المراجعة ({trackLabels.sabqi} أو {trackLabels.manzil})
                        </Button>
                      )}

                      {reviewTrackConfig.enabled && trackDrafts[ward.id] && (
                        <div className={PANEL}>
                          <p className="text-xs text-muted-foreground">
                            صنّف كل مقطع: {reviewTrackTermsText(reviewTrackConfig)} — الحفظ الجديد نفسه بلا تصنيف.
                          </p>
                          <ul className="space-y-1.5">
                            {ward.reviewSegments!.map((segment, i) => (
                              <li key={i} className="flex min-h-11 items-center justify-between gap-2 text-sm">
                                <span className="min-w-0 truncate">{formatReviewSegments([segment])}</span>
                                <ReviewTrackSelect
                                  id={`inbox-track-${ward.id}-${i}`}
                                  value={trackDrafts[ward.id][i] ?? null}
                                  labels={trackLabels}
                                  onChange={(next) =>
                                    setTrackDrafts((prev) => ({
                                      ...prev,
                                      [ward.id]: prev[ward.id].map((t, k) => (k === i ? next : t)),
                                    }))
                                  }
                                />
                              </li>
                            ))}
                          </ul>
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            {trackError ? <p className="text-xs text-destructive">{trackError}</p> : <span />}
                            <div className="flex gap-2">
                              <Button
                                variant="ghost"
                                onClick={() =>
                                  setTrackDrafts((prev) => {
                                    const next = { ...prev };
                                    delete next[ward.id];
                                    return next;
                                  })
                                }
                                className={ACTION_BTN}
                                disabled={trackBusyId === ward.id}
                              >
                                إلغاء
                              </Button>
                              <Button
                                onClick={() => saveTrackDraft(ward.id)}
                                className={ACTION_BTN}
                                disabled={trackBusyId === ward.id}
                              >
                                {trackBusyId === ward.id ? "يُحفظ…" : "حفظ التصنيف"}
                              </Button>
                            </div>
                          </div>
                        </div>
                      )}
                    </div>
                  )}

                  {/* 001 T037: كل ورد معتمد يبقى قابلاً لـ«طلب إعادة» بملاحظة
                      (FR-009، قرار المالك Q1 ب) — أيّاً كان مسجِّله */}
                  {ward.status === "approved" && (
                    <div className="flex flex-wrap gap-2">
                      {awaitsCheck(ward) && (
                        <Button onClick={() => void markChecked(ward.id)} className={ACTION_BTN}>
                          تمت مراجعته
                        </Button>
                      )}
                      <Button
                        variant="ghost"
                        onClick={() =>
                          revisionOpenId === ward.id ? closeRevisionForm() : openRevisionForm(ward.id)
                        }
                        className={ACTION_BTN}
                      >
                        اطلب إعادته من الطالب
                      </Button>
                    </div>
                  )}

                  {revisionOpenId === ward.id && (
                    <div className={PANEL}>
                      <label className="block text-xs text-muted-foreground">
                        سبب طلب الإعادة (إلزامي)
                        <textarea
                          value={revisionNote}
                          onChange={(e) => setRevisionNote(e.target.value.slice(0, REVISION_NOTE_MAX))}
                          maxLength={REVISION_NOTE_MAX}
                          rows={2}
                          placeholder="مثال: راجع صفحة ٤٥ مرة أخرى، فيها تعثّر واضح"
                          className="mt-1 w-full rounded-xl border border-border bg-surface px-3 py-2.5 text-sm text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                        />
                      </label>
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="tabular text-xs text-muted-foreground">
                          {revisionNote.length}/{REVISION_NOTE_MAX}
                        </span>
                        <div className="flex gap-2">
                          <Button variant="ghost" onClick={closeRevisionForm} className={ACTION_BTN} disabled={revisionBusy}>
                            إلغاء
                          </Button>
                          <Button
                            onClick={() => submitRevision(ward.id)}
                            className={ACTION_BTN}
                            disabled={revisionBusy || !revisionNote.trim()}
                          >
                            {revisionBusy ? "يُرسل…" : "إرسال الطلب للطالب"}
                          </Button>
                        </div>
                      </div>
                      {revisionError && <p role="alert" className="text-xs text-destructive">{revisionError}</p>}
                    </div>
                  )}
                </SurfaceCard>
              </li>
            ))}
          </ul>
        </section>
      )}

      {filter === "all" && hasOlder && (
        <div className="space-y-2 text-center">
          <Button variant="ghost" onClick={() => void loadOlder()} disabled={olderBusy} className={ACTION_BTN}>
            {olderBusy ? "لحظة…" : "عرض الأقدم من ٩٠ يوماً"}
          </Button>
          {olderError && (
            <p role="alert" className="text-sm text-destructive">
              {olderError}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
