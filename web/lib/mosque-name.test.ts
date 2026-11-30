import { describe, expect, it } from "vitest";
import { mosqueLabel } from "./mosque-name";

describe("mosqueLabel", () => {
  it("adds the prefix when missing", () => {
    expect(mosqueLabel("السلام")).toBe("جامع السلام");
  });
  it("does not double an existing prefix", () => {
    expect(mosqueLabel("جامع أبو أحمد")).toBe("جامع أبو أحمد");
    expect(mosqueLabel("مسجد النور")).toBe("مسجد النور");
    expect(mosqueLabel("  الجامع الكبير ")).toBe("الجامع الكبير");
  });
  it("does not treat a word that merely starts with the letters as a prefix", () => {
    expect(mosqueLabel("جامعة الملك")).toBe("جامع جامعة الملك");
  });
  it("falls back for empty names", () => {
    expect(mosqueLabel("")).toBe("الجامع");
    expect(mosqueLabel(null)).toBe("الجامع");
  });
});
