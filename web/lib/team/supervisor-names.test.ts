import { describe, expect, it } from "vitest";
import { supervisorNamesLine } from "./supervisor-names";

describe("supervisorNamesLine (FR-043, FR-078)", () => {
  it("اسم واحد كما هو", () => {
    expect(supervisorNamesLine(["معلّم أ"])).toBe("معلّم أ");
  });

  it("عدّة أسماء بفاصلة عربية وبترتيب الإدخال (الترتيب يأتي من الاستعلام: المعرّف تصاعدياً)", () => {
    expect(supervisorNamesLine(["معلّم أ", "معلّم ب", "معلّم ج"])).toBe("معلّم أ، معلّم ب، معلّم ج");
  });

  it("يحذف الفارغ والمكرر والمسافات الزائدة", () => {
    expect(supervisorNamesLine(["  معلّم أ ", "", "معلّم أ", null, undefined, "معلّم ب"])).toBe("معلّم أ، معلّم ب");
  });

  it("بلا أسماء: نص فارغ", () => {
    expect(supervisorNamesLine([])).toBe("");
    expect(supervisorNamesLine([null, " "])).toBe("");
  });

  it("حتمي: نفس المدخل ينتج نفس السطر", () => {
    const input = ["معلّم ب", "معلّم أ"];
    expect(supervisorNamesLine(input)).toBe(supervisorNamesLine([...input]));
  });
});
