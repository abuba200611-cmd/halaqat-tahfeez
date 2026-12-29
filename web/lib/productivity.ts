/*
  إنتاجية الحلقة: صفحات الحفظ والمراجعة المعتمدة لكل طالب في أسبوع (الأحد–السبت) أو شهر هجري.
  نقية بلا قاعدة بيانات؛ الأرقام من loadWardStats (المصدر نفسه لـ«لوحة المتميزين»).
*/
import { HIJRI_MONTH_NAMES, hijriMonthOfISO, hijriMonthRange, hijriPartsOfISO, monthLabel } from "./hijri";
import { addDays, isIsoDate, weekPeriod, type KnightKind } from "./knights/periods";

/** أقدم تاريخ يُقبل للتصفح — قبل وجود أي ورد */
const EARLIEST = "2020-01-01";

export type ProductivityPeriod = {
  kind: KnightKind;
  label: string;
  start: string;
  end: string;
  /** يوم يقع في الفترة السابقة/التالية؛ null = لا تصفح أبعد (لا فترة تبدأ بعد اليوم) */
  prev: string | null;
  next: string | null;
};

export type ProductivityRow = { studentId: string; name: string; hifzPages: number; reviewPages: number; totalPages: number };
export type Productivity = ProductivityPeriod & {
  rows: ProductivityRow[];
  totals: Pick<ProductivityRow, "hifzPages" | "reviewPages" | "totalPages">;
};

function hijriDay(iso: string): string {
  const { month, day } = hijriPartsOfISO(iso);
  return `${day} ${HIJRI_MONTH_NAMES[month - 1]}`;
}

/** تاريخ صالح للتصفح: بصيغة صحيحة، ولا يسبق بداية المنصة ولا يتجاوز اليوم */
export function isBrowsableDate(value: string, today: string): boolean {
  return isIsoDate(value) && value >= EARLIEST && value <= today;
}

export function productivityPeriod(kind: KnightKind, date: string, today: string): ProductivityPeriod {
  const { start, end } = kind === "week" ? weekPeriod(date) : hijriMonthRange(hijriMonthOfISO(date));
  return {
    kind,
    label: kind === "week" ? `${hijriDay(start)} – ${hijriDay(end)}` : monthLabel(hijriMonthOfISO(date)),
    start,
    end,
    prev: start > EARLIEST ? addDays(start, -1) : null,
    next: end < today ? addDays(end, 1) : null,
  };
}

/** الأكثر صفحات أولاً، والتعادل بالاسم؛ ومن لا ورد له يبقى ظاهراً بصفر */
export function buildProductivity(
  period: ProductivityPeriod,
  stats: Omit<ProductivityRow, "totalPages">[],
): Productivity {
  const rows = stats
    .map(({ studentId, name, hifzPages, reviewPages }) => ({
      studentId,
      name,
      hifzPages,
      reviewPages,
      totalPages: hifzPages + reviewPages,
    }))
    .sort((a, b) => b.totalPages - a.totalPages || a.name.localeCompare(b.name, "ar"));
  const sum = (key: "hifzPages" | "reviewPages" | "totalPages") => rows.reduce((n, row) => n + row[key], 0);
  return {
    ...period,
    rows,
    totals: { hifzPages: sum("hifzPages"), reviewPages: sum("reviewPages"), totalPages: sum("totalPages") },
  };
}
