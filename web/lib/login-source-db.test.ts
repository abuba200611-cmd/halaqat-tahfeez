import { beforeEach, describe, expect, it, vi } from "vitest";

const sqlMock = vi.fn();
const connectMock = vi.fn();
vi.mock("./db", () => ({ db: vi.fn(() => ({ sql: sqlMock, pool: { connect: connectMock } })) }));

import { readLoginSources, recordLoginSource, type LoginSource } from "./login-source-db";

/*
  007 — مصدر الدخول متسامح مع غياب الجدول (يُنشر الكود قبل تطبيق المايقريشن):
  لا يرمي أبداً ولا يفتح ترانزاكشن.
*/

function queryText(call: unknown[]): string {
  return (call[0] as readonly string[]).join("?").replace(/\s+/g, " ").trim();
}

const missingTable = () => Promise.reject(Object.assign(new Error('relation "student_login_sources" does not exist'), { code: "42P01" }));

describe("recordLoginSource", () => {
  beforeEach(() => {
    sqlMock.mockReset();
    connectMock.mockReset();
  });

  it("INSERT … ON CONFLICT (halaqah_id, student_id) DO NOTHING — أول مصدر يبقى", async () => {
    sqlMock.mockResolvedValue([]);
    await recordLoginSource(7, "s1", "self");
    expect(sqlMock).toHaveBeenCalledTimes(1);
    const text = queryText(sqlMock.mock.calls[0]);
    expect(text).toContain("INSERT INTO student_login_sources");
    expect(text).toContain("ON CONFLICT (halaqah_id, student_id) DO NOTHING");
    expect(sqlMock.mock.calls[0].slice(1)).toEqual([7, "s1", "self"]);
  });

  it.each<LoginSource>(["self", "teacher", "linked"])("القيمة %s تُكتب", async (source) => {
    sqlMock.mockResolvedValue([]);
    await recordLoginSource(1, "s1", source);
    expect(sqlMock.mock.calls[0].slice(1)).toEqual([1, "s1", source]);
  });

  it("قيمة خارج {self, teacher, linked} ⇒ لا تُكتب", async () => {
    await recordLoginSource(1, "s1", "admin" as unknown as LoginSource);
    await recordLoginSource(1, "s1", "" as unknown as LoginSource);
    expect(sqlMock).not.toHaveBeenCalled();
  });

  it("غياب الجدول (42P01) أو أي خطأ ⇒ يُبتلع ولا يرمي", async () => {
    sqlMock.mockImplementation(missingTable);
    await expect(recordLoginSource(1, "s1", "linked")).resolves.toBeUndefined();
    sqlMock.mockImplementation(() => Promise.reject(new Error("connection reset")));
    await expect(recordLoginSource(1, "s1", "linked")).resolves.toBeUndefined();
  });

  it("خطأ يُرمى تزامنياً من الاستعلام يُبتلع أيضاً", async () => {
    sqlMock.mockImplementation(() => {
      throw new Error("boom");
    });
    await expect(recordLoginSource(1, "s1", "self")).resolves.toBeUndefined();
  });

  it("لا ترانزاكشن ولا اتصال من المجمّع", async () => {
    sqlMock.mockResolvedValue([]);
    await recordLoginSource(1, "s1", "self");
    expect(connectMock).not.toHaveBeenCalled();
  });
});

describe("readLoginSources", () => {
  beforeEach(() => {
    sqlMock.mockReset();
    connectMock.mockReset();
  });

  it("تعيد Map<studentId, source> للحلقة", async () => {
    sqlMock.mockResolvedValue([
      { student_id: "a", source: "self" },
      { student_id: "b", source: "teacher" },
      { student_id: "c", source: "linked" },
    ]);
    const map = await readLoginSources(7);
    expect(map).toBeInstanceOf(Map);
    expect([...map.entries()]).toEqual([
      ["a", "self"],
      ["b", "teacher"],
      ["c", "linked"],
    ]);
    const text = queryText(sqlMock.mock.calls[0]);
    expect(text).toContain("FROM student_login_sources");
    expect(text).toContain("WHERE halaqah_id =");
    expect(sqlMock.mock.calls[0].slice(1)).toEqual([7]);
  });

  it("تتجاهل قيماً غير معروفة في الجدول (قيم لاحقة) ولا تكسر القراءة", async () => {
    sqlMock.mockResolvedValue([
      { student_id: "a", source: "future-kind" },
      { student_id: "b", source: "self" },
    ]);
    expect([...(await readLoginSources(7)).entries()]).toEqual([["b", "self"]]);
  });

  it("غياب الجدول أو أي خطأ ⇒ خريطة فارغة", async () => {
    sqlMock.mockImplementation(missingTable);
    expect((await readLoginSources(7)).size).toBe(0);
    sqlMock.mockImplementation(() => Promise.reject(new Error("timeout")));
    expect((await readLoginSources(7)).size).toBe(0);
  });

  it("لا ترانزاكشن ولا اتصال من المجمّع", async () => {
    sqlMock.mockResolvedValue([]);
    await readLoginSources(7);
    expect(connectMock).not.toHaveBeenCalled();
  });
});
