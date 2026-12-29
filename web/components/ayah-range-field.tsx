"use client";

import { useState } from "react";
import { SurahPicker } from "@/components/surah-picker";
import { formatPages } from "@/lib/quran";
import { surahAyahCount } from "@/lib/quran-surahs";
import {
  EMPTY_AYAH_RANGE,
  isAyahRangeTouched,
  isWholeSurahsRange,
  parseAyahRange,
  type AyahPosInput,
  type AyahRangeInput,
} from "@/lib/ward-ayah";

const LINK =
  "min-h-11 cursor-pointer text-[13px] text-muted-foreground underline hover:no-underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring";

function AyahInput({ label, pos, onChange }: { label: string; pos: AyahPosInput; onChange: (pos: AyahPosInput) => void }) {
  return (
    <label className="block">
      <span className="text-[13px] text-muted-foreground">{label}</span>
      <input
        type="number"
        min={1}
        max={pos.surah ? surahAyahCount(pos.surah) : undefined}
        inputMode="numeric"
        disabled={!pos.surah}
        value={pos.ayah ?? ""}
        onChange={(e) => onChange({ surah: pos.surah, ayah: e.target.value ? Number(e.target.value) : null })}
        className="tabular mt-1 min-h-12 w-full rounded-xl border border-border bg-background px-3 text-base text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:cursor-not-allowed disabled:opacity-50"
      />
    </label>
  );
}

/** صفحات النطاق المكتمل — أو null (لا يرمي) */
function completePages(value: AyahRangeInput): { from: number; to: number } | null {
  try {
    return parseAyahRange(value, "")?.pages ?? null;
  } catch {
    return null;
  }
}

/**
 * «من سورة ← إلى سورة» والعدد يُحسب وحده: السورة تُؤخذ كاملة، والآيات
 * لا تظهر إلا لمن يطلبها أو لنطاق محفوظ بآيات محددة. الاختيار بأي ترتيب.
 */
export function AyahRangeInputs({
  value,
  onChange,
  error,
  singleSurah = false,
}: {
  value: AyahRangeInput;
  onChange: (next: AyahRangeInput) => void;
  error: string | null;
  /** سورة واحدة بآياتها (التلاوات) */
  singleSurah?: boolean;
}) {
  const [ayahsOpen, setAyahsOpen] = useState(false);
  const { from, to } = value;
  const touched = isAyahRangeTouched(value);
  const showAyahs = touched && (singleSurah || ayahsOpen || !isWholeSurahsRange(value));
  const pages = completePages(value);

  function pickFrom(surah: number) {
    // «إلى» تتبع «من» ما دامت لم تُختر سورة أخرى لها
    const follow = singleSurah || to.surah === null || to.surah === from.surah;
    onChange({ from: { surah, ayah: 1 }, to: follow ? { surah, ayah: surahAyahCount(surah) } : to });
  }

  function pickTo(surah: number) {
    onChange({
      from: from.surah === null ? { surah, ayah: 1 } : from,
      to: { surah, ayah: surahAyahCount(surah) },
    });
  }

  return (
    <div className="space-y-2.5">
      <div className={singleSurah ? "" : "grid grid-cols-2 gap-3"}>
        <SurahPicker label={singleSurah ? "السورة" : "من سورة"} value={from.surah} onChange={pickFrom} />
        {!singleSurah && <SurahPicker label="إلى سورة" value={to.surah} startAt={from.surah} onChange={pickTo} />}
      </div>

      {showAyahs && (
        <div className="grid grid-cols-2 gap-3">
          <AyahInput label="من آية" pos={from} onChange={(pos) => onChange({ from: pos, to })} />
          <AyahInput label="إلى آية" pos={to} onChange={(pos) => onChange({ from, to: pos })} />
        </div>
      )}

      {pages && !error && (
        <p role="status" className="tabular rounded-xl bg-success-soft px-3 py-2.5 text-success">
          <span className="text-lg font-bold">{formatPages(pages.to - pages.from + 1)}</span>
          <span className="ms-2 text-[13px]">
            {pages.from === pages.to ? `(صفحة ${pages.from})` : `(من صفحة ${pages.from} إلى ${pages.to})`}
          </span>
        </p>
      )}
      {error && (
        <p role="alert" className="text-[13px] text-destructive">
          {error}
        </p>
      )}

      {touched && (
        <div className="flex flex-wrap gap-x-5">
          {!showAyahs && (
            <button type="button" onClick={() => setAyahsOpen(true)} className={LINK}>
              تحديد الآيات
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              setAyahsOpen(false);
              onChange(EMPTY_AYAH_RANGE);
            }}
            className={LINK}
          >
            مسح
          </button>
        </div>
      )}
    </div>
  );
}

export function AyahRangeField({
  label,
  icon,
  colorClass,
  value,
  onChange,
  error,
}: {
  label: string;
  icon: React.ReactNode;
  colorClass: string;
  value: AyahRangeInput;
  onChange: (next: AyahRangeInput) => void;
  error: string | null;
}) {
  return (
    <fieldset className="space-y-2">
      <legend className={`flex items-center gap-1.5 text-base font-semibold ${colorClass}`}>
        {icon}
        {label}
      </legend>
      <AyahRangeInputs value={value} onChange={onChange} error={error} />
    </fieldset>
  );
}
