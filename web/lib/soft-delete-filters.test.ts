import { beforeEach, describe, expect, it, vi } from "vitest";

/* الطلاب المحذوفون (deleted_at) لا يظهرون في API v1 والتصدير والانضباط وأوراد معتمدة — فحص نصّ SQL. */

const queries: string[] = [];
vi.mock("server-only", () => ({}));
vi.mock("@netlify/database", () => ({
  getDatabase: () => ({
    sql: async (strings: TemplateStringsArray) => {
      queries.push(strings.join("?"));
      return [];
    },
  }),
}));

const v1 = await import("./api-v1-db");
const discipline = await import("./discipline-db");
const main = await import("./db");

beforeEach(() => {
  queries.length = 0;
});

const NOT_DELETED = "s.deleted_at IS NULL";

describe("استبعاد الطلاب المحذوفين", () => {
  it("API v1: الحضور والتقدّم", async () => {
    const f = { from: null, to: null, halaqahId: null };
    await v1.listAttendanceV1(1, 10, { halaqahId: 0, studentId: "", date: "" }, f);
    await v1.listProgressV1(1, 10, 0, f);
    expect(queries).toHaveLength(2);
    for (const q of queries) expect(q).toContain(NOT_DELETED);
  });

  it("تصدير CSV: الطلاب والحضور والتقدّم", async () => {
    await v1.exportStudentsRows(1);
    await v1.exportAttendanceRows(1);
    await v1.exportProgressRows(1);
    expect(queries).toHaveLength(3);
    for (const q of queries) expect(q).toContain("deleted_at IS NULL");
  });

  it("الأوراد المعتمدة", async () => {
    await main.listApprovedWardLogs(3);
    expect(queries[0]).toContain(NOT_DELETED);
  });

  it("الانضباط: أحداث الحلقة والجامع والإيقافات السارية", async () => {
    await discipline.listHalaqahEvents(3);
    await discipline.listMosqueEvents(1);
    await discipline.listActiveSuspensions({ mosqueId: 1 });
    expect(queries).toHaveLength(3);
    for (const q of queries) expect(q).toContain(NOT_DELETED);
  });
});
