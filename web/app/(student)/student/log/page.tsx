"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { EmptyState, SectionTitle, Skeleton, SurfaceCard } from "@/components/ds";
import { Button } from "@/components/ui";
import { useStudentNav } from "@/components/student-nav-context";
import { isChildStudent } from "@/lib/student-nav";
import { StudentWardsTabs } from "@/components/student-wards-tabs";
import { WardInputByUnit, EMPTY_WARD_HIFZ, describeWardHifz, isWardHifzTouched, wardHifzBody, type WardHifzFormValue } from "@/components/ward-input-by-unit";
import { ReviewSegmentsField } from "@/components/review-segments-field";
import { WardListItem } from "@/components/ward-list";
import { useStudentWards } from "@/components/use-student-wards";
import { CalendarIcon } from "@/components/icons";
import { parseAyahRange, type AyahRangeInput } from "@/lib/ward-ayah";
import { kubraWindow, suggestReviewTrackFor } from "@/lib/review-tracks";
import { reviewTrackLabels, reviewTrackTermsText } from "@/lib/review-track-config";
import type { AyahRange, HalaqahMate, ReviewTrack, WardLog } from "@/lib/types";

const EMPTY_RANGE: AyahRangeInput = { from: { surah: null, ayah: null }, to: { surah: null, ayah: null } };

function isRangeTouched(v: AyahRangeInput): boolean {
  return v.from.surah != null || v.from.ayah != null || v.to.surah != null || v.to.ayah != null;
}

function ayahRangeToInput(range: AyahRange): AyahRangeInput {
  return {
    from: { surah: range.fromSurah, ayah: range.fromAyah },
    to: { surah: range.toSurah, ayah: range.toAyah },
  };
}

/**
 * يتحقّق من كل مقاطع المراجعة معاً (لحساب "≈ المجموع" وتعطيل الإرسال)،
 * ويرجع أيضاً رسالة خطأ لكل مقطع على حدة لعرضها تحت حقله مباشرة —
 * parseReviewSegments نفسها ترمي عند أول مقطع خاطئ فقط، فنعيد استدعاءها
 * تدريجياً (بادئة فمقطع فمقطع) لتحديد أي المقاطع بالضبط أخطأ الطالب فيها
 * كلّها دفعة واحدة، بدل إظهار خطأ واحد وإخفاء البقية.
 */
function describeReviewSegments(
  segments: AyahRangeInput[],
): { errors: (string | null)[]; pagesTotal: number | null; blocking: boolean } {
  const errors: (string | null)[] = segments.map(() => null);
  let pagesTotal = 0;
  let blocking = false;

  segments.forEach((segment, i) => {
    if (!isRangeTouched(segment)) {
      blocking = true;
      return;
    }
    try {
      const parsed = parseAyahRange(segment, "المراجعة");
      if (parsed) pagesTotal += parsed.pages.to - parsed.pages.from + 1;
    } catch (e) {
      errors[i] = e instanceof Error ? e.message : "قيمة غير صحيحة";
      blocking = true;
    }
  });

  return { errors, pagesTotal: segments.length > 0 ? pagesTotal : null, blocking };
}

export default function StudentLogPage() {
  const searchParams = useSearchParams();
  const editParam = searchParams.get("edit");
  const formRef = useRef<HTMLDivElement>(null);
  const { logs, loadingLogs, reload, reviewTrackConfig, unit } = useStudentWards();
  const nav = useStudentNav();
  const child = nav ? isChildStudent(nav) : false;

  const [editingId, setEditingId] = useState<number | null>(null);
  const [editingDate, setEditingDate] = useState<string | null>(null);
  // 001 T034: قسم الحفظ بوحدة الفئة — آيات أو صفحات (unit من فئة الحلقة)
  const [hifz, setHifz] = useState<WardHifzFormValue>(EMPTY_WARD_HIFZ);
  const [reviewSegments, setReviewSegments] = useState<AyahRangeInput[]>([]);
  // B3: تصنيف الكبرى/الصغرى لكل مقطع — محاذٍ لreviewSegments دائماً
  const [reviewTracks, setReviewTracks] = useState<(ReviewTrack | null)[]>([]);
  const [note, setNote] = useState("");
  const [buddyId, setBuddyId] = useState("");
  const [mates, setMates] = useState<HalaqahMate[]>([]);

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  /** تحذير التكرار (001 T029): ورد سجّله المعلّم اليوم — ملخّصه حتى يقرّر الطالب */
  const [duplicate, setDuplicate] = useState<{ summary: string } | null>(null);

  // STEP 56: زملاء الحلقة لاختيار "راجعت معه" — الاسم فقط، تحميل مرة واحدة
  useEffect(() => {
    fetch("/api/wards/buddies")
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { mates?: HalaqahMate[] } | null) => setMates(data?.mates ?? []))
      .catch(() => {});
  }, []);

  function applyEditValues(log: WardLog) {
    setSent(false);
    setError(null);
    setEditingId(log.id);
    setEditingDate(log.date);
    // يُعبَّأ القسمان معاً — أيّهما يعرض يتقرّر بوحدة الفئة، فلا تضيع قيمة
    // لو فُتح التعديل بوحدة مغايرة لما سُجّل بها الورد
    setHifz({
      ayah: log.hifzAyah ? ayahRangeToInput(log.hifzAyah) : EMPTY_RANGE,
      pages: log.hifz ? { from: String(log.hifz.from), to: String(log.hifz.to) } : { from: "", to: "" },
    });
    if (log.reviewSegments && log.reviewSegments.length > 0) {
      setReviewSegments(log.reviewSegments.map(ayahRangeToInput));
      setReviewTracks(
        log.reviewSegments.map((_, i) => log.reviewSegmentTracks?.[i] ?? null),
      );
    } else if (log.reviewAyah) {
      setReviewSegments([ayahRangeToInput(log.reviewAyah)]);
      setReviewTracks([null]);
    } else {
      setReviewSegments([]);
      setReviewTracks([]);
    }
    setNote(log.note);
    setBuddyId(log.buddy?.studentId ?? "");
  }

  /** زرّ "تعديل" بقائمة الأوراد — استدعاء مباشر من معالج نقر، لا من أثر جانبي */
  function startEdit(log: WardLog) {
    applyEditValues(log);
    formRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  /*
    فتح الصفحة برابط "?edit=المعرّف" (من الرئيسية أو "أورادي") يعبّئ
    النموذج تلقائياً بعد وصول الأوراد — نضبط الحالة أثناء العرض نفسه
    (نمط React الموصى به لمزامنة حالة محلية مع بيانات خارجية وصلت
    لاحقاً) لا بأثر جانبي، فلا ينشأ عنه استدعاء setState متزامن داخل
    useEffect. التمرير وحده يبقى بأثر جانبي منفصل (تأثير DOM حقيقي).
  */
  const [appliedEditParam, setAppliedEditParam] = useState<string | null>(null);
  if (!loadingLogs && editParam && appliedEditParam !== editParam) {
    setAppliedEditParam(editParam);
    const log = logs.find((l) => l.id === Number(editParam));
    if (log) applyEditValues(log);
  }
  useEffect(() => {
    if (appliedEditParam !== null && editingId !== null) {
      formRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- مرّة واحدة فقط عند تطبيق تعديل قادم من رابط، لا عند كل تغيّر لاحق بـeditingId
  }, [appliedEditParam]);

  async function deleteLog(log: WardLog) {
    if (!confirm(`متأكد تحذف ورد يوم ${log.date}؟`)) return;
    try {
      const res = await fetch("/api/wards", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: log.id }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        alert(data.error ?? "تعذّر حذف الورد");
        return;
      }
      if (editingId === log.id) resetForm();
      reload();
    } catch {
      alert("تعذّر الاتصال بالخادم");
    }
  }

  function resetForm() {
    setEditingId(null);
    setEditingDate(null);
    setHifz(EMPTY_WARD_HIFZ);
    setReviewSegments([]);
    setReviewTracks([]);
    setNote("");
    setBuddyId("");
    setError(null);
  }

  // B3: نافذة «الكبرى» = صفحات kubraPages (١٠ افتراضياً — إعداد جامع
  // الحلقة) ملاصقة لآخر حفظ باتجاه الحفظ نفسه. أوراد الطالب تصل من
  // الخادم أحدثها أولاً، وkubraWindow تتوقع الأقدم فالأحدث، فتُعكس هنا
  // قبل التمرير — والاقتراح يتجدّد مع تقدّم الحفظ
  const kubra = useMemo(
    () => kubraWindow([...logs].reverse().map((l) => l.hifz), reviewTrackConfig.kubraPages),
    [logs, reviewTrackConfig.kubraPages],
  );
  const trackLabels = useMemo(() => reviewTrackLabels(reviewTrackConfig.naming), [reviewTrackConfig.naming]);
  const trackTerms = useMemo(() => reviewTrackTermsText(reviewTrackConfig), [reviewTrackConfig]);

  /** اقتراح مسار مقطع من نطاقه (بقيمته الجديدة لا القديمة) — null للمقطع الفارغ/غير المكتمل بعد */
  function suggestTrackFor(segment: AyahRangeInput): ReviewTrack | null {
    try {
      const parsed = parseAyahRange(segment, "المراجعة");
      return parsed ? suggestReviewTrackFor(parsed.pages, kubra) : null;
    } catch {
      return null;
    }
  }

  const editingBuddy = useMemo(
    () => (editingId !== null ? (logs.find((l) => l.id === editingId)?.buddy ?? null) : null),
    [logs, editingId],
  );
  const hifzInfo = useMemo(() => describeWardHifz(hifz, unit), [hifz, unit]);
  const reviewInfo = useMemo(() => describeReviewSegments(reviewSegments), [reviewSegments]);
  const hasContent = isWardHifzTouched(hifz, unit) || reviewSegments.length > 0 || note.trim().length > 0;
  const hasBlockingError = !!hifzInfo.error || reviewInfo.blocking;
  const submitDisabled = busy || !hasContent || hasBlockingError;

  async function send(confirmDuplicate: boolean) {
    setBusy(true);
    setError(null);
    setSent(false);
    setDuplicate(null);
    try {
      // 001 T033/T034: الحفظ آيات أو صفحات بوحدة الفئة — لا يجتمعان
      const hifzPart = wardHifzBody(hifz, unit);
      const body: Record<string, unknown> = {
        hifz: hifzPart.hifz,
        hifzPages: hifzPart.hifzPages,
        review: reviewSegments.length > 0 ? reviewSegments : null,
        reviewTracks: reviewSegments.length > 0 ? reviewTracks : null,
        note: note.trim(),
        buddyStudentId: buddyId || null,
      };
      const isEditing = editingId !== null;
      if (isEditing) {
        body.id = editingId;
        body.date = editingDate;
      } else {
        // حارس التكرار اليومي: يُرسل true فقط بعد تحذير 409 وقرار صريح
        body.confirmDuplicate = confirmDuplicate;
      }
      const res = await fetch("/api/wards", {
        method: isEditing ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = (await res.json().catch(() => ({}))) as {
        error?: string;
        code?: string;
        existing?: { summary?: string };
      };
      if (res.status === 409 && data.code === "DUPLICATE_TODAY") {
        setDuplicate({ summary: data.existing?.summary ?? "" });
        return;
      }
      if (!res.ok) {
        setError(data.error ?? (isEditing ? "تعذّر حفظ التعديل" : "تعذّر إرسال الورد"));
        return;
      }
      setSent(true);
      resetForm();
      reload();
    } catch {
      setError("تعذّر الاتصال بالخادم");
    } finally {
      setBusy(false);
    }
  }

  function submit(event: React.FormEvent) {
    event.preventDefault();
    void send(false);
  }

  const field = `tabular mt-1.5 w-full rounded-xl border border-border bg-background px-3 text-foreground transition-colors duration-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring ${
    child ? "min-h-14 text-lg" : "min-h-12 text-base"
  }`;
  const label = `block font-medium text-foreground ${child ? "text-base" : "text-[13px]"}`;
  const hint = `mt-1 block text-muted-foreground ${child ? "text-sm" : "text-xs"}`;

  const recent = logs.slice(0, 5);

  return (
    <div className="space-y-5">
      <header>
        <h1 className={`font-display font-bold leading-[1.4] pb-[0.3em] ${child ? "text-[38px]" : "text-[34px]"}`}>سجّل وردي</h1>
        <p className={`mt-1 text-muted-foreground ${child ? "text-base" : "text-[13px]"}`}>سجّل حفظك ومراجعتك اليوم.</p>
      </header>
      <StudentWardsTabs />
      <div className="grid items-start gap-5 lg:grid-cols-2">
        <section aria-labelledby="log-form-title" ref={formRef} className="scroll-mt-4">
          <SectionTitle id="log-form-title">{editingId !== null ? "تعديل الورد" : "ورد اليوم"}</SectionTitle>
          <SurfaceCard padding="md">
            {editingId !== null && (
              <div className="mb-3 flex min-h-11 items-center justify-between gap-2 rounded-xl bg-accent-soft px-3 py-1.5 text-[13px] text-accent-ink">
                <span>تعديل ورد يوم {editingDate}</span>
                <button
                  type="button"
                  onClick={resetForm}
                  className="min-h-11 cursor-pointer px-1 font-semibold underline hover:no-underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                >
                  إلغاء التعديل
                </button>
              </div>
            )}
            <form onSubmit={submit} className="space-y-4">
              <WardInputByUnit unit={unit} value={hifz} onChange={setHifz} error={hifzInfo.error} />

              <ReviewSegmentsField
                label="المراجعة"
                icon={<CalendarIcon size={16} />}
                colorClass="text-accent-ink"
                segments={reviewSegments}
                onChange={setReviewSegments}
                segmentErrors={reviewInfo.errors}
                pagesTotal={reviewInfo.pagesTotal}
                tracks={reviewTrackConfig.enabled ? reviewTracks : undefined}
                onTracksChange={reviewTrackConfig.enabled ? setReviewTracks : undefined}
                suggestFor={reviewTrackConfig.enabled ? (_, segment) => suggestTrackFor(segment) : undefined}
                labels={trackLabels}
                termsText={trackTerms}
              />

              <label className="block">
                <span className={label}>راجعت مع زميل؟ (اختياري)</span>
                <select value={buddyId} onChange={(e) => setBuddyId(e.target.value)} className={field}>
                  <option value="">بلا زميل</option>
                  {mates.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name}
                    </option>
                  ))}
                </select>
                {editingId !== null && editingBuddy && (
                  <span className={hint}>
                    {editingBuddy.status === "confirmed" && "✓ أكّد الزميل المراجعة معك"}
                    {editingBuddy.status === "pending" && "بانتظار تأكيد الزميل"}
                    {editingBuddy.status === "declined" && "رفض الزميل — اختر غيره أو احذفه"}
                  </span>
                )}
              </label>

              <label className="block">
                <span className={label}>ملاحظة (اختياري)</span>
                <textarea
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  rows={2}
                  maxLength={500}
                  placeholder="مثال: تعثّرت في آخر صفحة"
                  className={`${field} py-2.5`}
                />
              </label>

              {error && <p className={`text-destructive ${child ? "text-base" : "text-sm"}`}>{error}</p>}
              {duplicate && (
                <div role="alert" className="space-y-2 rounded-xl border border-accent bg-accent-soft p-3.5">
                  <p className={`font-semibold text-accent-ink ${child ? "text-base" : "text-sm"}`}>
                    سجّل معلّمك ورداً لك هذا اليوم بالفعل{duplicate.summary ? `: ${duplicate.summary}` : ""}
                  </p>
                  <p className={`text-muted-foreground ${child ? "text-sm" : "text-xs"}`}>هل تريد إرسال ورد إضافي مع ذلك؟</p>
                  <div className="flex gap-2">
                    <Button
                      variant="ghost"
                      onClick={() => void send(true)}
                      disabled={busy}
                      className={`flex-1 rounded-xl px-3 font-semibold ${child ? "min-h-14 text-base" : "min-h-12"}`}
                    >
                      {busy ? "لحظة…" : "نعم، أرسل مع ذلك"}
                    </Button>
                    <button
                      type="button"
                      onClick={() => setDuplicate(null)}
                      disabled={busy}
                      className={`flex-1 cursor-pointer rounded-xl px-3 font-semibold text-muted-foreground underline hover:no-underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:cursor-not-allowed disabled:opacity-60 ${
                        child ? "min-h-14 text-base" : "min-h-12 text-sm"
                      }`}
                    >
                      رجوع
                    </button>
                  </div>
                </div>
              )}
              {sent && (
                <p role="status" className={`text-success ${child ? "text-base" : "text-sm"}`}>
                  {editingId !== null ? "تم حفظ التعديل ✓" : "تم إرسال وردك إلى معلّمك ✓"}
                </p>
              )}

              <Button
                type="submit"
                disabled={submitDisabled}
                className={`w-full rounded-xl px-3 font-bold ${child ? "min-h-14 text-lg" : "min-h-12 text-base"}`}
              >
                {busy ? "يُحفظ…" : editingId !== null ? "حفظ التعديل" : "أرسل وردي"}
              </Button>
              {editingId === null && (
                <p className={`text-center text-muted-foreground ${child ? "text-sm" : "text-xs"}`}>
                  سجّل حفظاً أو مراجعة أو كليهما، ثم أرسل.
                </p>
              )}
            </form>
          </SurfaceCard>
        </section>

        <section aria-labelledby="log-recent-title">
          <SectionTitle id="log-recent-title">أورادي الأخيرة</SectionTitle>
          {loadingLogs ? (
            <div role="status" className="space-y-2">
              <span className="sr-only">جارٍ التحميل…</span>
              <Skeleton className="h-20" />
              <Skeleton className="h-20" />
            </div>
          ) : recent.length === 0 ? (
            <EmptyState title="لم ترسل أي ورد بعد." />
          ) : (
            <ul className="space-y-2">
              {recent.map((log) => (
                <WardListItem key={log.id} log={log} onEdit={startEdit} onDelete={deleteLog} trackConfig={reviewTrackConfig} unit={unit} />
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}
