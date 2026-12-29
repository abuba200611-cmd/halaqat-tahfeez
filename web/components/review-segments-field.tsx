"use client";

import { AyahRangeInputs } from "./ayah-range-field";
import { ReviewTrackSelect } from "./review-track-bits";
import { CloseIcon, PlusIcon } from "./icons";
import { formatPages } from "@/lib/quran";
import { EMPTY_AYAH_RANGE, isAyahRangeTouched, MAX_REVIEW_SEGMENTS, type AyahRangeInput } from "@/lib/ward-ayah";
import { REVIEW_TRACK_LABEL } from "@/lib/review-tracks";
import { reviewTrackTermsText, DEFAULT_REVIEW_TRACK_CONFIG } from "@/lib/review-track-config";
import type { ReviewTrack } from "@/lib/types";

/**
 * قائمة مقاطع المراجعة (STEP 52) — كل مقطع نطاق سورة/آية مستقل بنفس
 * مكوّن الحفظ (AyahRangeInputs). الأول ظاهر دائماً بلا ضغط، والزيادة
 * (حتى ١٠) لمن راجع من أكثر من موضع. رسالة الخطأ لكل مقطع تصل جاهزة من الأب (محسوبة عبر
 * lib/ward-ayah.ts: parseReviewSegments، فلا تتكرر قواعد التحقق هنا).
 *
 * B3: تصنيف الكبرى/الصغرى لكل مقطع — اختياري بالكامل. المقاطع غير
 * المصنَّفة (null) تُقترح تلقائياً من الأب عبر suggestFor (بنطاق المقطع
 * الجديد) عند إضافة المقطع أو تغيير نطاقه؛ اختيار المستخدم الصريح
 * (الكبرى/الصغرى) لا يُمس، و«بلا تصنيف» يعني تركه فارغاً حتى يتغيّر
 * النطاق من جديد. تسمية الجامع (labels/termsText من إعداداته) تحدّد
 * الأسماء وشرحها — وإياها فالافتراضيات القياسية.
 */
export function ReviewSegmentsField({
  label,
  icon,
  colorClass,
  segments,
  onChange,
  segmentErrors,
  pagesTotal,
  tracks,
  onTracksChange,
  suggestFor,
  labels = REVIEW_TRACK_LABEL,
  termsText,
}: {
  label: string;
  icon: React.ReactNode;
  colorClass: string;
  segments: AyahRangeInput[];
  onChange: (next: AyahRangeInput[]) => void;
  /** رسالة خطأ لكل مقطع بنفس الفهرس، أو null لو المقطع صحيح/فارغ بعد */
  segmentErrors: (string | null)[];
  pagesTotal: number;
  /** تصنيف كل مقطع (B3) — محاذٍ لsegments؛ لا تُمرَّر = بلا تصنيف إطلاقاً */
  tracks?: (ReviewTrack | null)[];
  /** تحديث التصنيفات — يُستدعى فقط لو tracks مُمرَّرة */
  onTracksChange?: (next: (ReviewTrack | null)[]) => void;
  /** اقتراح مسار مقطع (الكبرى/الصغرى) من نطاقه الجديد — null لعدم اقتراح شيء */
  suggestFor?: (index: number, range: AyahRangeInput) => ReviewTrack | null;
  /** أسماء المسارات بتسمية الجامع — والافتراضي القياسي */
  labels?: Record<ReviewTrack, string>;
  /** شرح المصطلحات بإعدادات الجامع (reviewTrackTermsText) — والافتراضي القياسي */
  termsText?: string;
}) {
  const shown = segments.length > 0 ? segments : [EMPTY_AYAH_RANGE];
  const anyTouched = segments.some(isAyahRangeTouched);

  function updateSegment(index: number, next: AyahRangeInput) {
    if (shown.length === 1 && !isAyahRangeTouched(next)) {
      onChange([]);
      onTracksChange?.([]);
      return;
    }
    onChange(shown.map((s, i) => (i === index ? next : s)));
    if (segments.length === 0) {
      onTracksChange?.([suggestFor?.(0, next) ?? null]);
      return;
    }
    // الاقتراح يتجدد مع النطاق ما دام هو القائم؛ اختيار المستخدم المخالف له لا يُمس
    if (onTracksChange && tracks && (tracks[index] == null || tracks[index] === suggestFor?.(index, segments[index]))) {
      // النطاق الجديد لا القديم: الحالة لم تُعد عرضها بعد، فلو قرأ الأب
      // segments[index] لاقترح على النطاق السابق للتعديل لا بعده
      const suggestion = suggestFor?.(index, next) ?? null;
      if (suggestion !== null) onTracksChange(tracks.map((t, i) => (i === index ? suggestion : t)));
    }
  }

  function removeSegment(index: number) {
    onChange(segments.filter((_, i) => i !== index));
    if (onTracksChange && tracks) onTracksChange(tracks.filter((_, i) => i !== index));
  }

  function addSegment() {
    if (segments.length >= MAX_REVIEW_SEGMENTS) return;
    onChange([...segments, EMPTY_AYAH_RANGE]);
    if (onTracksChange) onTracksChange([...(tracks ?? []), null]);
  }

  return (
    <fieldset className="space-y-3">
      <legend className={`flex items-center gap-1.5 text-base font-semibold ${colorClass}`}>
        {icon}
        {label}
      </legend>

      <div className="space-y-3">
        {shown.map((segment, i) => (
          <div key={i} className={shown.length > 1 ? "rounded-xl border border-border p-3" : ""}>
            {shown.length > 1 && (
              <div className="mb-2 flex items-center justify-between gap-2">
                <span className="text-[13px] font-semibold text-muted-foreground">موضع {i + 1}</span>
                <button
                  type="button"
                  onClick={() => removeSegment(i)}
                  className="inline-flex min-h-11 min-w-11 cursor-pointer items-center justify-center rounded-md text-muted-foreground transition-colors duration-200 hover:bg-destructive-soft hover:text-destructive focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                  aria-label={`حذف موضع المراجعة ${i + 1}`}
                >
                  <CloseIcon size={16} />
                </button>
              </div>
            )}
            <AyahRangeInputs value={segment} onChange={(next) => updateSegment(i, next)} error={segmentErrors[i] ?? null} />
            {tracks && onTracksChange && isAyahRangeTouched(segment) && (
              <ReviewTrackSelect
                id={`review-track-${i}`}
                value={tracks[i] ?? null}
                labels={labels}
                onChange={(next) => onTracksChange(tracks.map((t, k) => (k === i ? next : t)))}
              />
            )}
          </div>
        ))}
      </div>

      {anyTouched && segments.length < MAX_REVIEW_SEGMENTS && (
        <button
          type="button"
          onClick={addSegment}
          className="flex min-h-12 w-full cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-dashed border-border py-2.5 text-sm font-medium text-muted-foreground transition-colors duration-200 hover:border-accent/60 hover:bg-accent-soft/50 hover:text-accent-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
        >
          <PlusIcon size={16} />
          راجعت من موضع ثانٍ؟
        </button>
      )}

      {tracks && anyTouched && (
        <p className="text-xs text-muted-foreground">
          {termsText ?? reviewTrackTermsText(DEFAULT_REVIEW_TRACK_CONFIG)} — التصنيف اختياري.
        </p>
      )}

      {segments.length > 1 && pagesTotal > 0 && (
        <p role="status" className="tabular text-sm font-semibold text-foreground">
          مجموع المراجعة: {formatPages(pagesTotal)}
        </p>
      )}
    </fieldset>
  );
}
