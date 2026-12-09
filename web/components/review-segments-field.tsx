"use client";

import { AyahRangeInputs } from "./ayah-range-field";
import { ReviewTrackSelect } from "./review-track-bits";
import { CloseIcon, PlusIcon } from "./icons";
import { MAX_REVIEW_SEGMENTS, type AyahRangeInput } from "@/lib/ward-ayah";
import { REVIEW_TRACK_LABEL } from "@/lib/review-tracks";
import { reviewTrackTermsText, DEFAULT_REVIEW_TRACK_CONFIG } from "@/lib/review-track-config";
import type { ReviewTrack } from "@/lib/types";

const EMPTY_SEGMENT: AyahRangeInput = { from: { surah: null, ayah: null }, to: { surah: null, ayah: null } };

export { EMPTY_SEGMENT };

/**
 * قائمة مقاطع المراجعة (STEP 52) — كل مقطع نطاق سورة/آية مستقل بنفس
 * مكوّن STEP 49 (AyahRangeInputs)، مع زر "+ أضف مقطع" (حتى ١٠) وزر
 * حذف لكل مقطع. رسالة الخطأ لكل مقطع تصل جاهزة من الأب (محسوبة عبر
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
  pagesTotal: number | null;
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
  function updateSegment(index: number, next: AyahRangeInput) {
    onChange(segments.map((s, i) => (i === index ? next : s)));
    if (onTracksChange && tracks && tracks[index] == null) {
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
    onChange([...segments, EMPTY_SEGMENT]);
    if (onTracksChange) onTracksChange([...(tracks ?? []), suggestFor?.(segments.length, EMPTY_SEGMENT) ?? null]);
  }

  return (
    <fieldset className="space-y-3">
      <legend className={`flex items-center gap-1.5 text-sm font-semibold ${colorClass}`}>
        {icon}
        {label}
      </legend>

      {tracks && (
        <p className="text-xs text-muted-foreground">
          {termsText ?? reviewTrackTermsText(DEFAULT_REVIEW_TRACK_CONFIG)} — التصنيف اختياري.
        </p>
      )}

      {segments.length === 0 && (
        <p className="text-xs text-muted-foreground">لا مراجعة اليوم — اضغط «أضف مقطع مراجعة» لو راجعت.</p>
      )}

      <div className="space-y-3">
        {segments.map((segment, i) => (
          <div key={i} className="rounded-xl border border-border bg-muted/50 p-3">
            <div className="mb-2 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="text-xs font-semibold text-muted-foreground">مقطع {i + 1}</span>
                {tracks && onTracksChange && (
                  <ReviewTrackSelect
                    id={`review-track-${i}`}
                    value={tracks[i] ?? null}
                    labels={labels}
                    onChange={(next) => onTracksChange(tracks.map((t, k) => (k === i ? next : t)))}
                  />
                )}
              </div>
              <button
                type="button"
                onClick={() => removeSegment(i)}
                className="inline-flex min-h-11 min-w-11 cursor-pointer items-center justify-center rounded-md text-muted-foreground transition-colors duration-200 hover:bg-destructive-soft hover:text-destructive focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                aria-label={`حذف مقطع ${i + 1}`}
              >
                <CloseIcon size={16} />
              </button>
            </div>
            <AyahRangeInputs
              idPrefix={`review-seg-${i}`}
              value={segment}
              onChange={(next) => updateSegment(i, next)}
              error={segmentErrors[i] ?? null}
              pageLabel={null}
            />
          </div>
        ))}
      </div>

      <button
        type="button"
        onClick={addSegment}
        disabled={segments.length >= MAX_REVIEW_SEGMENTS}
        className="flex min-h-12 w-full cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-dashed border-border py-2.5 text-sm font-medium text-muted-foreground transition-colors duration-200 hover:border-accent/60 hover:bg-accent-soft/50 hover:text-accent-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:cursor-not-allowed disabled:opacity-50"
      >
        <PlusIcon size={16} />
        أضف مقطع مراجعة {segments.length > 0 && `(${segments.length}/${MAX_REVIEW_SEGMENTS})`}
      </button>

      {pagesTotal !== null && pagesTotal > 0 && (
        <p className="tabular text-xs text-muted-foreground">≈ {pagesTotal} صفحة إجمالاً</p>
      )}
    </fieldset>
  );
}
