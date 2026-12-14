import { describe, expect, it } from "vitest";
import { compareNames, editDistanceAtMostOne, nameTokens } from "./invite-match-name";

/* 007 — مطابقة الاسم كلمة كلمة (نقي). الأمثلة من research.md §R3. أسماء عامة. */

const tokens = nameTokens;

describe("nameTokens", () => {
  it("«عبدالله» = «عبد الله» ⇒ كلمة واحدة", () => {
    expect(tokens("عبد الله")).toEqual(["عبدالله"]);
    expect(tokens("عبدالله")).toEqual(["عبدالله"]);
  });

  it("«أبو بكر» = «ابو بكر» ⇒ كلمة واحدة", () => {
    expect(tokens("أبو بكر")).toEqual(["ابوبكر"]);
    expect(tokens("ابو بكر")).toEqual(["ابوبكر"]);
    expect(tokens("أبوبكر")).toEqual(["ابوبكر"]);
  });

  it("«أم» تُضمّ كذلك", () => {
    expect(tokens("أم كلثوم")).toEqual(["امكلثوم"]);
  });

  it("«مصطفى» = «مصطفي»", () => {
    expect(tokens("مصطفى")).toEqual(tokens("مصطفي"));
  });

  it("تشكيل وتطويل وهمزات ومسافات متعددة", () => {
    expect(tokens("  أَحْمَدُ    إبراهيم  ")).toEqual(["احمد", "ابراهيم"]);
    expect(tokens("مـحـمـد")).toEqual(["محمد"]);
    expect(tokens("آمنة")).toEqual(["امنه"]);
  });

  it("المركّب في آخر الاسم بلا ما يليه يبقى كما هو", () => {
    expect(tokens("خالد عبد")).toEqual(["خالد", "عبد"]);
  });

  it("سلسلة مركّبات متتالية تُضمّ", () => {
    expect(tokens("ام عبد الله")).toEqual(["امعبدالله"]);
  });

  it("المركّب داخل الاسم لا يلتهم ما بعده الأبعد", () => {
    expect(tokens("محمد عبد الرحمن الغامدي")).toEqual(["محمد", "عبدالرحمن", "الغامدي"]);
  });

  it("الفارغ ⇒ مصفوفة فارغة", () => {
    expect(tokens("")).toEqual([]);
    expect(tokens("   ")).toEqual([]);
  });
});

describe("editDistanceAtMostOne", () => {
  it("صفر", () => expect(editDistanceAtMostOne("عمر", "عمر")).toBe(true));
  it("إدراج", () => expect(editDistanceAtMostOne("عمر", "عمرو")).toBe(true));
  it("حذف", () => expect(editDistanceAtMostOne("عمرو", "عمر")).toBe(true));
  it("استبدال", () => expect(editDistanceAtMostOne("حسن", "حسم")).toBe(true));
  it("اثنان ⇒ لا", () => {
    expect(editDistanceAtMostOne("يوسف", "يونس")).toBe(false);
    expect(editDistanceAtMostOne("عمر", "عمران")).toBe(false);
    expect(editDistanceAtMostOne("احمد", "محمد")).toBe(true);
    expect(editDistanceAtMostOne("ab", "ba")).toBe(false);
  });
  it("الفارق بالطول أكثر من واحد ⇒ لا", () => expect(editDistanceAtMostOne("ا", "ابجد")).toBe(false));
});

describe("compareNames — الأمثلة المقيسة", () => {
  const cmp = (a: string, b: string, years = false) => compareNames(tokens(a), tokens(b), years);

  it("عبدالله / عبد الله ⇒ exact", () => expect(cmp("عبدالله", "عبد الله")).toBe("exact"));
  it("مصطفى / مصطفي ⇒ exact", () => expect(cmp("مصطفى", "مصطفي")).toBe("exact"));

  it("عمر / عمرو: fuzzy-first بسنة متساوية فقط", () => {
    expect(cmp("عمر", "عمرو", true)).toBe("fuzzy-first");
    expect(cmp("عمر", "عمرو", false)).toBe("no");
  });

  it("يوسف / يونس ⇒ no ولو مع السنة (المسافة 2)", () => {
    expect(cmp("يوسف", "يونس", true)).toBe("no");
    expect(cmp("يوسف", "يونس", false)).toBe("no");
  });

  it("الكلمة الأولى القصيرة (< 3) لا تسامح معها", () => {
    expect(compareNames(["عم"], ["عن"], true)).toBe("no");
    expect(compareNames(["علي"], ["عل"], true)).toBe("no");
  });

  it("الأقصر ⊆ الأطول بالاتجاهين", () => {
    expect(cmp("محمد عبدالعزيز", "محمد عبدالعزيز الغامدي")).toBe("exact");
    expect(cmp("محمد عبدالعزيز الغامدي", "محمد عبدالعزيز")).toBe("exact");
  });

  it("كلمة غير موجودة ⇒ no", () => {
    expect(cmp("محمد خالد", "محمد عبدالعزيز الغامدي")).toBe("no");
  });

  it("الترتيب لا يهم في بقية الكلمات", () => {
    expect(cmp("محمد الغامدي عبدالعزيز", "محمد عبدالعزيز الغامدي")).toBe("exact");
  });

  it("الكلمة الأولى فقط تطابق سجلاً أطول يبدأ بها", () => {
    expect(cmp("محمد", "محمد عبدالعزيز الغامدي")).toBe("exact");
    expect(cmp("محمد عبدالعزيز الغامدي", "محمد")).toBe("exact");
  });

  it("الكلمة الأولى مختلفة ⇒ no ولو تطابقت البقية", () => {
    expect(cmp("خالد عبدالعزيز", "محمد عبدالعزيز")).toBe("no");
  });

  it("تساوي العدد يلزمه تساوي المجموعتين", () => {
    expect(cmp("محمد خالد سعد", "محمد خالد فهد")).toBe("no");
    expect(cmp("محمد خالد سعد", "محمد سعد خالد")).toBe("exact");
  });

  it("الكلمة الأولى المتسامَح بها مع بقية متطابقة ⇒ fuzzy-first", () => {
    expect(cmp("عمر خالد", "عمرو خالد", true)).toBe("fuzzy-first");
    expect(cmp("عمر خالد", "عمرو فهد", true)).toBe("no");
  });

  it("أحد الطرفين فارغ ⇒ no", () => {
    expect(compareNames([], ["محمد"], true)).toBe("no");
    expect(compareNames(["محمد"], [], true)).toBe("no");
  });

  it("الكلمة المكرّرة في الأقصر لا تُطابق كلمة واحدة في الأطول", () => {
    expect(compareNames(["محمد", "سعد", "سعد"], ["محمد", "سعد", "فهد", "علي"], false)).toBe("no");
  });
});
