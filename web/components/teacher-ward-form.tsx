"use client";

import { useMemo, useState } from "react";
import { INK_PRESS } from "@/components/ds";
import { Button } from "@/components/ui";
import { AyahRangeInputs } from "@/components/ayah-range-field";
import { ReviewSegmentsField } from "@/components/review-segments-field";
import { BookIcon, CalendarIcon } from "@/components/icons";
import { describeReviewSegments, EMPTY_AYAH_RANGE, isAyahRangeTouched, parseAyahRange, type AyahRangeInput } from "@/lib/ward-ayah";

/*
  نموذج تسجيل المعلّم للورد عن طالب الابتدائي (001 T026، FR-004): مبسّط
  بأزرار كبيرة من الجوال أولاً — من سورة إلى سورة وعدد الصفحات يُحسب
  وحده، ومراجعة وملاحظة اختياريتان، وتحذير التكرار بزرين.
*/

const FIELD =
  "tabular mt-1 min-h-12 w-full rounded-xl border border-border bg-background px-3 py-3 text-base text-foreground outline-none transition-colors duration-200 focus-visible:border-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring";

export type TeacherWardFormProps = {
  /** مطلوب في وضع الطالب (الافتراضي)؛ غير مستعمل في وضع «وردي» */
  student?: { id: string; name: string };
  /** «student» (الافتراضي، السلوك القائم بلا تغيير) أو «personal» = ورد المعلّم الشخصي (009 US4): مسار my-wards بلا طالب ولا تحذير تكرار */
  mode?: "student" | "personal" | "officer";
  /** وضع «officer» (طالب مسؤول الأوراد يسجّل لزميله): يوم الورد. بلا ملاحظة ولا تجاوز للتكرار */
  officerDate?: string;
  /** وضع «وردي» فقط: تصحيح ورد مطلوب إعادته (PUT) بدل تسجيل جديد */
  editId?: number;
  /** يُستدعى بعد نجاح الحفظ — ينتقل المستدعي للتالي أو لإغلاق النموذج */
  onSaved: (nextStudentId: string | null) => void;
};

export function TeacherWardForm({ student, mode = "student", officerDate, editId, onSaved }: TeacherWardFormProps) {
  const personal = mode === "personal";
  const officer = mode === "officer";
  const [date, setDate] = useState("");
  const [hifz, setHifz] = useState<AyahRangeInput>(EMPTY_AYAH_RANGE);
  const [reviewSegments, setReviewSegments] = useState<AyahRangeInput[]>([]);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  /** تحذير التكرار (409 DUPLICATE_TODAY): ملخّص الورد القائم حتى يقرّر المعلّم */
  const [duplicate, setDuplicate] = useState<{ summary: string } | null>(null);

  const hifzError = useMemo(() => {
    try {
      parseAyahRange(hifz, "الحفظ");
      return null;
    } catch (e) {
      return e instanceof Error ? e.message : "قيمة غير صحيحة";
    }
  }, [hifz]);
  const reviewInfo = useMemo(() => describeReviewSegments(reviewSegments), [reviewSegments]);

  const review = reviewSegments.filter(isAyahRangeTouched);
  const hasHifz = isAyahRangeTouched(hifz);
  const hasContent = hasHifz || review.length > 0 || note.trim().length > 0;
  const disabled = busy || !hasContent || !!hifzError || reviewInfo.blocking;

  async function submit(confirmDuplicate: boolean) {
    if (!hasContent) return;
    if (!personal && !student) return;
    setBusy(true);
    setError(null);
    setDuplicate(null);
    try {
      const res = await fetch(personal ? "/api/teacher/my-wards" : officer ? "/api/student/arif/wards" : "/api/teacher/wards", {
        method: personal && editId ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...(personal ? { ...(editId ? { id: editId } : {}), ...(date ? { date } : {}) } : { studentId: student?.id, ...(officer ? { date: officerDate } : {}) }),
          ...(hasHifz ? { hifz } : {}),
          review: review.length > 0 ? review : null,
          ...(officer ? {} : { note: note.trim() }),
          ...(mode === "student" ? { confirmDuplicate } : {}),
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        nextStudentId?: string | null;
        code?: string;
        existing?: { summary?: string };
        error?: string;
      };
      if (res.status === 409 && data.code === "DUPLICATE_TODAY") {
        setDuplicate({ summary: data.existing?.summary ?? "" });
        return;
      }
      if (!res.ok) {
        setError(data.error ?? "تعذّر تسجيل الورد");
        return;
      }
      onSaved(data.nextStudentId ?? null);
    } catch {
      setError("تعذّر الاتصال بالخادم");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        submit(false);
      }}
      className="space-y-4"
    >
      <fieldset className="space-y-2">
        <legend className="flex items-center gap-1.5 text-base font-semibold text-success">
          <BookIcon size={16} />
          {personal ? "الحفظ" : `الحفظ — لـ${student?.name ?? ""}`}
        </legend>

        {personal && (
          <label className="block">
            <span className="text-xs text-muted-foreground">التاريخ (اختياري، الافتراضي اليوم)</span>
            <input type="date" value={date} onChange={(e) => setDate(e.target.value)} className={FIELD} />
          </label>
        )}

        <AyahRangeInputs value={hifz} onChange={setHifz} error={hifzError} />
      </fieldset>

      <ReviewSegmentsField
        label="المراجعة (اختياري)"
        icon={<CalendarIcon size={16} />}
        colorClass="text-accent-ink"
        segments={reviewSegments}
        onChange={setReviewSegments}
        segmentErrors={reviewInfo.errors}
        pagesTotal={reviewInfo.pagesTotal}
      />

      {!officer && <label className="block">
        <span className="text-xs text-muted-foreground">ملاحظة (اختياري)</span>
        <textarea
          value={note}
          onChange={(e) => setNote(e.target.value)}
          rows={2}
          maxLength={500}
          placeholder="مثال: ما شاء الله، أتقن كامل السورة"
          className={FIELD}
        />
      </label>}

      {/* TODO 001/US5 (T026): زر «متقن» يُضاف هنا عند تفعيل النقاط (M2/T043) —
          يمنح بونس الإتقان (mastered) عند اعتماد الورد. */}

      {duplicate && (
        <div role="alert" className="space-y-2 rounded-xl border border-accent bg-accent-soft p-3.5">
          <p className="text-sm font-semibold text-accent-ink">
            سُجِّل ورد لـ{student?.name} في هذا اليوم بالفعل{duplicate.summary ? `: ${duplicate.summary}` : ""}
          </p>
          <p className="text-xs text-muted-foreground">هل تريد تسجيل ورد إضافي مع ذلك؟</p>
          <div className="flex gap-2">
            <Button type="button" variant="ghost" onClick={() => submit(true)} disabled={busy} className="min-h-11 flex-1 rounded-xl py-2.5">
              {busy ? "لحظة…" : "نعم، سجّل مع ذلك"}
            </Button>
            <Button type="button" variant="ghost" onClick={() => setDuplicate(null)} disabled={busy} className="min-h-11 flex-1 rounded-xl py-2.5">
              رجوع
            </Button>
          </div>
        </div>
      )}

      {error && (
        <p role="alert" className="rounded-xl bg-destructive-soft px-3 py-2.5 text-sm text-destructive">
          {error}
        </p>
      )}

      <button
        type="submit"
        disabled={disabled}
        className={`${INK_PRESS} min-h-14 w-full cursor-pointer rounded-xl bg-primary px-3 py-4 text-base font-bold text-on-primary transition-colors duration-200 hover:bg-primary-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:cursor-not-allowed disabled:opacity-60`}
      >
        {busy ? "يُحفظ…" : personal ? (editId ? "حفظ التصحيح" : "حفظ وردي") : officer ? "سجّل الورد" : "اعتماد الورد"}
      </button>
      <p className="text-center text-xs text-muted-foreground">
        {personal ? "يصل وردك لمشرف الحلقة ليتابعه ويعتمده." : officer ? "يُعتمد فوراً، ويراجعه المعلّم بعدك." : "يُحفظ الورد معتمداً باسمك فوراً."}
      </p>
    </form>
  );
}
