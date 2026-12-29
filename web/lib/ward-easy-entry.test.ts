import { describe, expect, it } from "vitest";
import { describeWardHifz, EMPTY_WARD_HIFZ, isWardHifzTouched, wardHifzBody } from "@/components/ward-input-by-unit";
import { countUniquePages, formatPages } from "./quran";
import { searchSurahs, surahAyahCount } from "./quran-surahs";
import { countReviewTrackPages } from "./review-tracks";
import { describeReviewSegments, EMPTY_AYAH_RANGE, isWholeSurahsRange, parseAyahRange, parseReviewSegments } from "./ward-ayah";

const surahs = (from: number, to: number) => ({
  from: { surah: from, ayah: 1 },
  to: { surah: to, ayah: surahAyahCount(to) },
});

describe("من سورة إلى سورة", () => {
  it("من الجاثية إلى القمر = 33 صفحة (499–531)", () => {
    expect(parseAyahRange(surahs(45, 54), "الحفظ")?.pages).toEqual({ from: 499, to: 531 });
  });

  it("الترتيب العكسي بسور كاملة يُقلب لترتيب المصحف", () => {
    expect(parseAyahRange(surahs(114, 78), "الحفظ")).toEqual(parseAyahRange(surahs(78, 114), "الحفظ"));
    expect(isWholeSurahsRange(surahs(114, 78))).toBe(true);
  });

  it("الترتيب العكسي بآيات محددة يبقى خطأ", () => {
    const partial = { from: { surah: 114, ayah: 1 }, to: { surah: 78, ayah: 5 } };
    expect(() => parseAyahRange(partial, "الحفظ")).toThrow("نهاية الورد");
    const sameSurah = { from: { surah: 67, ayah: 10 }, to: { surah: 67, ayah: 3 } };
    expect(() => parseAyahRange(sameSurah, "الحفظ")).toThrow("نهاية الورد");
  });
});

describe("الصفحة لا تُعدّ مرتين", () => {
  it("الإخلاص والفلق والناس في مواضع منفصلة = صفحة واحدة", () => {
    const segments = [surahs(112, 112), surahs(113, 113), surahs(114, 114)];
    expect(parseReviewSegments(segments)?.pagesTotal).toBe(1);
    expect(describeReviewSegments(segments)).toEqual({ errors: [null, null, null], pagesTotal: 1, blocking: false });
  });

  it("النطاقات المتباعدة تُجمع بلا الفجوة بينها", () => {
    expect(countUniquePages([{ from: 1, to: 1 }, { from: 562, to: 564 }])).toBe(4);
    expect(countUniquePages([])).toBe(0);
  });

  it("عدّاد المسارات يعدّ الصفحة المشتركة لأول موضع فقط", () => {
    const range = { fromSurah: 112, fromAyah: 1, toSurah: 112, toAyah: 4 };
    const log = {
      date: "2026-12-30",
      reviewSegments: [range, range],
      reviewSegmentTracks: ["sabqi" as const, "manzil" as const],
      reviewSegmentPages: [{ from: 603, to: 604 }, { from: 604, to: 604 }],
      reviewPagesTotal: 2,
    };
    expect(countReviewTrackPages([log], 7, "2026-12-30")).toEqual({ sabqi: 2, manzil: 0, untagged: 0 });
  });
});

describe("formatPages", () => {
  it("يوافق العدد لغوياً", () => {
    expect([1, 2, 3, 10, 11, 33].map(formatPages)).toEqual([
      "صفحة واحدة", "صفحتان", "3 صفحات", "10 صفحات", "11 صفحة", "33 صفحة",
    ]);
  });
});

describe("describeReviewSegments", () => {
  it("الموضع الفارغ لا يمنع الإرسال، والخطأ يظهر تحت موضعه", () => {
    expect(describeReviewSegments([EMPTY_AYAH_RANGE])).toEqual({ errors: [null], pagesTotal: 0, blocking: false });
    const bad = { from: { surah: 67, ayah: 1 }, to: { surah: 67, ayah: 99 } };
    const info = describeReviewSegments([surahs(67, 67), bad]);
    expect(info.errors[0]).toBeNull();
    expect(info.errors[1]).toContain("الملك");
    expect(info.blocking).toBe(true);
  });
});

describe("searchSurahs", () => {
  const first = (q: string) => searchSurahs(q)[0]?.name;

  it("يجد السورة مهما كانت كتابتها", () => {
    expect(first("الجاثيه")).toBe("الجاثية");
    expect(first("جاثية")).toBe("الجاثية");
    expect(first("سورة القمر")).toBe("القمر");
    expect(first("النبأ")).toBe("النبإ");
    expect(first("عم")).toBe("النبإ");
    expect(first("ياسين")).toBe("يس");
    expect(first("ال عمران")).toBe("آل عمران");
    expect(first("ص")).toBe("ص");
    expect(first("٦٧")).toBe("الملك");
  });

  it("الفارغ يعرض الكل، وغير الموجود لا شيء", () => {
    expect(searchSurahs("")).toHaveLength(114);
    expect(searchSurahs("زززز")).toEqual([]);
  });
});

describe("حلقة الصفحات", () => {
  const pages = { ...EMPTY_WARD_HIFZ, pages: { from: "10", to: "12" } };

  it("تبقى بالصفحات افتراضياً", () => {
    expect(isWardHifzTouched(pages, "page_wajh")).toBe(true);
    expect(wardHifzBody(pages, "page_wajh")).toEqual({ hifz: null, hifzPages: { from: 10, to: 12 } });
  });

  it("وعند اختيار السور تُرسل السور فقط", () => {
    const bySurah = { ...pages, bySurah: true, ayah: surahs(45, 54) };
    expect(describeWardHifz(bySurah, "page_wajh").error).toBeNull();
    expect(wardHifzBody(bySurah, "page_wajh")).toEqual({ hifz: surahs(45, 54), hifzPages: null });
  });
});
