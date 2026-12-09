"use client";

import { canEditWard } from "@/lib/ward-ayah";
import { hifzRangeText, reviewRangeText, statusTone, STATUS_LABEL } from "@/lib/student-ward-display";
import { reviewTextWithTracks } from "@/lib/review-tracks";
import type { ReviewTrackConfig } from "@/lib/review-track-config";
import { formatScore } from "@/lib/error-grading";
import type { WardUnit } from "@/lib/halaqah-stage";
import type { WardLog } from "@/lib/types";

/**
 * صفّ ورد واحد بقائمة — مشترك بين لوحة الطالب الرئيسية (آخر 5، تعديل
 * فقط) وصفحة "أورادي" الكاملة (تعديل وحذف)، STEP 58. onEdit وonDelete
 * اختياريان: تمريرهما فقط يُظهر الزرّ المقابل، وبس للأوراد القابلة
 * للتعديل (canEditWard) كما بالتصميم الأصلي. trackConfig (اختياري)
 * بإعدادات جامع الحلقة: التسمية تحدّد أسماء المسارات، والتعطيل يحذف
 * لاحقة التصنيف من نص المراجعة. unit (اختياري، 001 T035) وحدة فئة
 * الحلقة يعاد بها تشكيل نص الحفظ/المراجعة — غيابها = النص الحالي.
 */
export function WardListItem({
  log,
  onEdit,
  onDelete,
  trackConfig,
  unit,
}: {
  log: WardLog;
  onEdit?: (log: WardLog) => void;
  onDelete?: (log: WardLog) => void;
  trackConfig?: ReviewTrackConfig;
  unit?: WardUnit | null;
}) {
  const editable = canEditWard(log.status);

  return (
    <li className="rounded-2xl border border-border bg-surface p-3.5">
      <div className="flex items-baseline justify-between gap-2">
        <span className="tabular text-sm font-medium text-foreground">{log.date}</span>
        <div className="flex shrink-0 items-center gap-2">
          {editable && onEdit && (
            <button
              type="button"
              onClick={() => onEdit(log)}
              className="min-h-11 cursor-pointer px-1 text-xs font-semibold text-accent-ink hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
            >
              تعديل
            </button>
          )}
          {editable && onDelete && (
            <button
              type="button"
              onClick={() => onDelete(log)}
              className="min-h-11 cursor-pointer px-1 text-xs font-semibold text-destructive hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
            >
              حذف
            </button>
          )}
          <span className={`tabular rounded-full px-2.5 py-0.5 text-xs font-semibold ${statusTone(log.status)}`}>
            {STATUS_LABEL[log.status]}
          </span>
        </div>
      </div>

      {log.previousAttemptId && <p className="mt-1 text-xs text-muted-foreground">↩ محاولة جديدة عن ورد سابق</p>}

      <div className="mt-1 space-y-0.5 text-sm text-muted-foreground">
        {hifzRangeText(log.hifz, log.hifzAyah, unit) && <p>حفظ: {hifzRangeText(log.hifz, log.hifzAyah, unit)}</p>}
        {reviewTextWithTracks(log, reviewRangeText(log, unit), trackConfig) && (
          <p>مراجعة: {reviewTextWithTracks(log, reviewRangeText(log, unit), trackConfig)}</p>
        )}
        {log.note && <p className="text-foreground">{log.note}</p>}
      </div>

      {log.errorScore !== undefined && log.errorBand && (
        <p className="tabular mt-2 text-sm font-semibold text-accent-ink">
          الدرجة {formatScore(log.errorScore)} · {log.errorBand}
        </p>
      )}

      {log.status === "approved" && (
        <p className="mt-2 flex items-center gap-1 text-xs text-muted-foreground">🔒 اعتمده المعلّم — للتعديل تواصل مع معلّمك</p>
      )}

      {log.status === "needs_revision" && (
        <div className="mt-2 space-y-1 rounded-xl border border-destructive bg-destructive-soft/60 p-2">
          {log.reviewNote && <p className="text-sm text-destructive">ملاحظة معلّمك: «{log.reviewNote}»</p>}
          <p className="text-xs text-muted-foreground">أرسل محاولة جديدة من صفحة «سجّل وردي» — هذه المحاولة لا يمكن تعديلها.</p>
        </div>
      )}
    </li>
  );
}
