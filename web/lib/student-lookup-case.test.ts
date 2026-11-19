import { beforeEach, describe, expect, it, vi } from "vitest";

/* البحث بالاسم ورمز الدعوة غير حسّاس للحالة — نفحص نص SQL والمعاملات المرسلة. */
const sqlMock = vi.hoisted(() => vi.fn());
vi.mock("@netlify/database", () => ({ getDatabase: () => ({ sql: sqlMock }) }));

const { findStudentByUsername, findHalaqahByInviteCode } = await import("./db");

const text = (call: unknown[]) => (call[0] as TemplateStringsArray).join("?");

beforeEach(() => {
  sqlMock.mockReset();
  sqlMock.mockResolvedValue([]);
});

describe("findStudentByUsername", () => {
  it("يقارن lower(username) = lower(القيمة)", async () => {
    await findStudentByUsername("AhMaD");
    expect(text(sqlMock.mock.calls[0])).toMatch(/lower\(username\)\s*=\s*lower\(\?\)/);
    expect(sqlMock.mock.calls[0][1]).toBe("AhMaD");
  });
});

describe("findHalaqahByInviteCode", () => {
  it("رمز بحروف كبيرة ومسافات يُطبَّع إلى صغير مقصوص", async () => {
    await findHalaqahByInviteCode("  85CED758D1 ");
    expect(sqlMock.mock.calls[0][1]).toBe("85ced758d1");
  });
});
