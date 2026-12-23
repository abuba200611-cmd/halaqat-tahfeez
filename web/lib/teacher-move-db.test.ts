import { beforeEach, describe, expect, it, vi } from "vitest";
import { fakePool, type Reply } from "@/lib/team/tx-test-utils";

/* انتقال صاحب حلقة فارغة برمز دعوة: الشروط، وذرّية الكتابة، ولا كتابة عند الرفض. */

const state = vi.hoisted(() => ({ pool: null as unknown }));
vi.mock("@/lib/db", () => ({ db: () => ({ pool: state.pool, sql: vi.fn() }) }));

const { moveTeacherToHalaqah } = await import("./teacher-move-db");

const EMPTY = { halaqah_id: 62, role: "supervisor", mosque_id: null, has_team: false, has_students: false };

function setup(over: Record<string, unknown> = {}, opts: { target?: boolean; requests?: boolean; missingTable?: boolean; raced?: boolean } = {}) {
  const fake = fakePool((text): Reply => {
    if (text.startsWith("SELECT id, name FROM halaqahs")) return { rows: opts.target === false ? [] : [{ id: 7, name: "حلقة الفجر" }] };
    if (text.startsWith("SELECT t.halaqah_id")) return { rows: [{ ...EMPTY, ...over }] };
    if (text.includes("halaqah_registration_requests")) {
      if (opts.missingTable) throw Object.assign(new Error("Failed query"), { cause: { code: "42P01" } });
      return { rows: opts.requests ? [{ "?column?": 1 }] : [] };
    }
    if (text.startsWith("UPDATE teachers")) return { rows: opts.raced ? [] : [{ id: 5 }] };
    return undefined;
  });
  state.pool = fake.pool;
  return fake;
}
const writes = <T extends { text: string }>(calls: T[]) => calls.filter((c) => c.text.startsWith("UPDATE") || c.text.startsWith("DELETE"));

describe("moveTeacherToHalaqah", () => {
  beforeEach(() => vi.clearAllMocks());

  it("حلقة فارغة: ينتقل معلّماً مع عضويته، ويُبطل رابطَي الحلقة المتروكة بلا حذفها", async () => {
    const { calls, release } = setup();
    expect(await moveTeacherToHalaqah(5, "abc")).toEqual({ state: "ready", halaqahName: "حلقة الفجر" });
    const [teacher, membership, old] = writes(calls);
    expect(teacher.text).toContain("role = 'assistant'");
    expect(teacher.params).toEqual([7, 5, 62]);
    expect(membership.params).toEqual([7, "5"]);
    expect(old.text).toMatch(/invite_code = \$1, teacher_invite_code = \$2/);
    expect(old.params[2]).toBe(62);
    expect(writes(calls).some((c) => c.text.startsWith("DELETE"))).toBe(false);
    expect(calls.at(-1)?.text).toBe("COMMIT");
    expect(release).toHaveBeenCalledTimes(1);
  });

  it.each([
    ["already", { halaqah_id: 7 }],
    ["assistant", { role: "assistant" }],
    ["mosque", { mosque_id: 3 }],
    ["team", { has_team: true }],
    ["students", { has_students: true }],
  ])("%s: لا كتابة إطلاقاً", async (expected, over) => {
    const { calls } = setup(over);
    expect((await moveTeacherToHalaqah(5, "abc")).state).toBe(expected);
    expect(writes(calls)).toEqual([]);
    expect(calls.at(-1)?.text).toBe("ROLLBACK");
  });

  it("طلبات تسجيل على الحلقة تمنع، ورمز غير موجود يُرفض", async () => {
    const pending = setup({}, { requests: true });
    expect((await moveTeacherToHalaqah(5, "abc")).state).toBe("requests");
    expect(writes(pending.calls)).toEqual([]);
    const invalid = setup({}, { target: false });
    expect(await moveTeacherToHalaqah(5, "abc")).toEqual({ state: "invalid" });
    expect(writes(invalid.calls)).toEqual([]);
  });

  it("جدول الطلبات غير موجود بعد: يكمل عبر SAVEPOINT", async () => {
    const { calls } = setup({}, { missingTable: true });
    expect((await moveTeacherToHalaqah(5, "abc")).state).toBe("ready");
    expect(calls.map((c) => c.text)).toContain("ROLLBACK TO SAVEPOINT move_requests");
  });

  it("تغيّرت حلقته أثناء الانتقال: خطأ وتراجع كامل", async () => {
    const { calls } = setup({}, { raced: true });
    await expect(moveTeacherToHalaqah(5, "abc")).rejects.toThrow();
    expect(calls.at(-1)?.text).toBe("ROLLBACK");
  });
});
