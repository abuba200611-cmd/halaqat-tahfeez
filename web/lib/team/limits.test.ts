import { describe, expect, it } from "vitest";
import { MAX_ARIFS, MAX_SUPERVISORS } from "./limits";

describe("سقوف فريق الحلقة", () => {
  it("المشرفون 3 والعرفاء 3 (قيمتان مؤكَّدتان من المالك)", () => {
    expect(MAX_SUPERVISORS).toBe(3);
    expect(MAX_ARIFS).toBe(3);
  });

  it("كل سقف عدد صحيح موجب (يلزم مشرف واحد على الأقل)", () => {
    for (const cap of [MAX_SUPERVISORS, MAX_ARIFS]) {
      expect(Number.isInteger(cap)).toBe(true);
      expect(cap).toBeGreaterThanOrEqual(1);
    }
  });
});
