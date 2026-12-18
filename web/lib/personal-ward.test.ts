import { describe, expect, it } from "vitest";
import { UserError } from "./user-error";
import {
  canReviewPersonal,
  canTeacherEditPersonal,
  isPersonalWardStatus,
  parsePersonalWardBody,
  parseReviewDecision,
  personalHifzLabel,
  personalReviewLabel,
  reviewConflictMessage,
} from "./personal-ward";

const TODAY = "2026-12-15";
const msg = (fn: () => unknown) => {
  try {
    fn();
  } catch (e) {
    expect(e).toBeInstanceOf(UserError);
    return (e as Error).message;
  }
  throw new Error("لم يُرمَ خطأ");
};

describe("parsePersonalWardBody", () => {
  it("التاريخ الافتراضي اليوم، والحفظ بنطاق آيات", () => {
    const { date, log } = parsePersonalWardBody({ hifz: { from: { surah: 112, ayah: 1 }, to: { surah: 112, ayah: 4 } } }, TODAY);
    expect(date).toBe(TODAY);
    expect(log.hifzAyah).toEqual({ fromSurah: 112, fromAyah: 1, toSurah: 112, toAyah: 4 });
    expect(log.buddyStudentId).toBeNull();
    expect(log.reviewSegmentTracks).toBeUndefined();
  });

  it("سورة كاملة تتحوّل إلى ١ → آخر آية", () => {
    const { log } = parsePersonalWardBody({ wholeSurah: 112 }, TODAY);
    expect(log.hifzAyah).toEqual({ fromSurah: 112, fromAyah: 1, toSurah: 112, toAyah: 4 });
  });

  it("سورة كاملة مع نطاق آيات ⇒ خطأ، وسورة خارج 1–114 ⇒ خطأ", () => {
    expect(msg(() => parsePersonalWardBody({ wholeSurah: 112, hifz: { from: { surah: 112, ayah: 1 }, to: { surah: 112, ayah: 2 } } }, TODAY))).toMatch(/لا الاثنين/);
    expect(msg(() => parsePersonalWardBody({ wholeSurah: 115 }, TODAY))).toBe("سورة غير صحيحة");
    expect(msg(() => parsePersonalWardBody({ wholeSurah: "x" }, TODAY))).toBe("سورة غير صحيحة");
  });

  it("المراجعة مقاطع، والملاحظة وحدها تكفي وتُقصّ عند 500", () => {
    const { log } = parsePersonalWardBody({ review: [{ from: { surah: 1, ayah: 1 }, to: { surah: 1, ayah: 7 } }] }, TODAY);
    expect(log.reviewSegments).toHaveLength(1);
    const note = parsePersonalWardBody({ note: ` ${"ا".repeat(600)} ` }, TODAY).log.note;
    expect(note).toHaveLength(500);
  });

  it("بلا حفظ ولا مراجعة ولا ملاحظة ⇒ خطأ", () => {
    expect(msg(() => parsePersonalWardBody({}, TODAY))).toBe("سجّل حفظاً أو مراجعة قبل الإرسال");
  });

  it("التاريخ: مستقبل ⇒ خطأ، أكثر من ٣ أيام ⇒ خطأ، صيغة سيئة ⇒ خطأ، قبل يومين مقبول", () => {
    expect(msg(() => parsePersonalWardBody({ wholeSurah: 112, date: "2026-12-16" }, TODAY))).toMatch(/مستقبلي/);
    expect(msg(() => parsePersonalWardBody({ wholeSurah: 112, date: "2026-12-01" }, TODAY))).toMatch(/٣ أيام/);
    expect(msg(() => parsePersonalWardBody({ wholeSurah: 112, date: "غدا" }, TODAY))).toBe("تاريخ غير صحيح");
    expect(parsePersonalWardBody({ wholeSurah: 112, date: "2026-12-13" }, TODAY).date).toBe("2026-12-13");
  });

  it("studentId في الجسم يُتجاهل (لا يدخل المدخل)", () => {
    const parsed = parsePersonalWardBody({ wholeSurah: 112, studentId: "s1" }, TODAY);
    expect(JSON.stringify(parsed)).not.toContain("s1");
  });
});

describe("انتقالات الحالة", () => {
  it("المعلّم يعدّل new وneeds_revision فقط", () => {
    expect(canTeacherEditPersonal("new")).toBe(true);
    expect(canTeacherEditPersonal("needs_revision")).toBe(true);
    expect(canTeacherEditPersonal("approved")).toBe(false);
  });

  it("القرار من new فقط", () => {
    expect(canReviewPersonal("new")).toBe(true);
    expect(canReviewPersonal("approved")).toBe(false);
    expect(canReviewPersonal("needs_revision")).toBe(false);
  });

  it("parseReviewDecision: الاعتماد بلا ملاحظة، والإعادة بملاحظة إلزامية، وغير ذلك خطأ", () => {
    expect(parseReviewDecision({ status: "approved" })).toEqual({ status: "approved", note: null });
    expect(parseReviewDecision({ status: "approved", note: " ممتاز " })).toEqual({ status: "approved", note: "ممتاز" });
    expect(parseReviewDecision({ status: "needs_revision", note: "أعد الآيات" })).toEqual({ status: "needs_revision", note: "أعد الآيات" });
    expect(msg(() => parseReviewDecision({ status: "needs_revision", note: "  " }))).toMatch(/ملاحظة/);
    expect(msg(() => parseReviewDecision({ status: "new" }))).toBe("حالة غير صحيحة");
    expect(msg(() => parseReviewDecision({}))).toBe("حالة غير صحيحة");
  });

  it("رسائل التعارض والحالات", () => {
    expect(reviewConflictMessage("approved")).toBe("الورد معتمد سابقاً");
    expect(reviewConflictMessage("needs_revision")).toMatch(/تعديل/);
    expect(isPersonalWardStatus("new")).toBe(true);
    expect(isPersonalWardStatus("seen")).toBe(false);
  });
});

describe("نصوص العرض", () => {
  const base = {
    hifzFromSurah: null, hifzFromAyah: null, hifzToSurah: null, hifzToAyah: null,
    hifzFromPage: null, hifzToPage: null, reviewSegments: null, reviewFromPage: null, reviewToPage: null,
  };
  it("الحفظ: آيات ثم صفحات ثم null", () => {
    expect(personalHifzLabel({ ...base, hifzFromSurah: 112, hifzFromAyah: 1, hifzToSurah: 112, hifzToAyah: 4 })).toContain("1–4");
    expect(personalHifzLabel({ ...base, hifzFromPage: 5, hifzToPage: 7 })).toBe("ص 5–7");
    expect(personalHifzLabel(base)).toBeNull();
  });
  it("المراجعة: مقاطع JSON (نص أو مصفوفة) ثم صفحات ثم null", () => {
    const seg = [{ fromSurah: 67, fromAyah: 1, toSurah: 67, toAyah: 10, fromPage: 562, toPage: 562 }];
    expect(personalReviewLabel({ ...base, reviewSegments: seg })).toContain("1–10");
    expect(personalReviewLabel({ ...base, reviewSegments: JSON.stringify(seg) })).toContain("1–10");
    expect(personalReviewLabel({ ...base, reviewSegments: "{bad", reviewFromPage: 2, reviewToPage: 3 })).toBe("ص 2–3");
    expect(personalReviewLabel(base)).toBeNull();
  });
});
