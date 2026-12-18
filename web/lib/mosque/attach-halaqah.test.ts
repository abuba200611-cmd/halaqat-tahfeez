import { beforeEach, describe, expect, it, vi } from "vitest";

const sqlMock = vi.fn();
vi.mock("@/lib/db", () => ({ db: () => ({ sql: sqlMock }) }));
vi.mock("@/lib/identity", () => ({ ensureMosqueAdminIdentity: async () => {}, syncMosqueAdminUserHandle: async () => {} }));

import { attachHalaqahToMosque } from "./db";

const text = (call: unknown[]) => (call[0] as readonly string[]).join("?").replace(/\s+/g, " ").trim();

describe("attachHalaqahToMosque — standalone_origin (D4، T025)", () => {
  beforeEach(() => sqlMock.mockReset());

  it("يضبط standalone_origin من نشاط الحلقة في الجملة نفسها وبشرط mosque_id IS NULL", async () => {
    sqlMock.mockResolvedValueOnce([{ id: 42 }]);
    expect(await attachHalaqahToMosque(5, 42)).toBe("linked");
    expect(sqlMock).toHaveBeenCalledTimes(1);
    const sql = text(sqlMock.mock.calls[0]);
    expect(sql).toContain("SET mosque_id = ?, standalone_origin = (");
    expect(sql).toContain("WHERE id = ? AND mosque_id IS NULL");
    for (const table of ["ward_logs", "halaqah_permission_grants", "halaqah_features", "halaqah_team_events", "teacher_ward_logs"]) {
      expect(sql).toContain(table);
    }
    expect(sqlMock.mock.calls[0].slice(1)).toEqual([5, 42, 42, 42, 42, 42, 42]);
  });

  it("العمود غير موجود (42703) ⇒ الجملة القديمة بلا العلامة ولا يتعطل الانضمام", async () => {
    sqlMock.mockRejectedValueOnce(Object.assign(new Error("column does not exist"), { code: "42703" }));
    sqlMock.mockResolvedValueOnce([{ id: 42 }]);
    expect(await attachHalaqahToMosque(5, 42)).toBe("linked");
    expect(text(sqlMock.mock.calls[1])).not.toContain("standalone_origin");
  });

  it("42703 ملفوف في cause ⇒ نفس التراجع", async () => {
    sqlMock.mockRejectedValueOnce(
      Object.assign(new Error("Failed query: UPDATE halaqahs"), { cause: { code: "42703" } }),
    );
    sqlMock.mockResolvedValueOnce([{ id: 42 }]);
    expect(await attachHalaqahToMosque(5, 42)).toBe("linked");
    expect(text(sqlMock.mock.calls[1])).not.toContain("standalone_origin");
  });

  it("خطأ آخر يُعاد رميه", async () => {
    sqlMock.mockRejectedValueOnce(new Error("boom"));
    await expect(attachHalaqahToMosque(5, 42)).rejects.toThrow("boom");
  });

  it("حلقة بجامع آخر ⇒ conflict بلا مساس", async () => {
    sqlMock.mockResolvedValueOnce([]).mockResolvedValueOnce([{ mosque_id: 9 }]);
    expect(await attachHalaqahToMosque(5, 42)).toBe("conflict");
  });
});
