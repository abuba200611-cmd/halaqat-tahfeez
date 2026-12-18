import { describe, expect, it, vi } from "vitest";
import { MAX_SUPERVISORS } from "./limits";
import { fakePool } from "./tx-test-utils";

const dbState = vi.hoisted(() => ({ pool: null as unknown, sql: vi.fn() }));
vi.mock("@/lib/db", () => ({ db: () => ({ pool: dbState.pool, sql: dbState.sql }) }));

import { demoteSupervisor, listTeam, promoteToSupervisor } from "./team-db";

type Member = { role: string; deactivated_at: unknown };

/** members: id ← صف؛ supervisors: عدد المشرفين الحالي */
function setup(members: Record<number, Member>, supervisors: number, opts: { grantsMissing?: boolean } = {}) {
  const fake = fakePool((t, params) => {
    if (t.startsWith("SELECT id FROM halaqahs")) return { rows: [{ id: 1 }] };
    if (t.startsWith("SELECT role, deactivated_at FROM teachers")) {
      const m = members[params[0] as number];
      return { rows: m ? [m] : [] };
    }
    if (t.includes("count(*)")) return { rows: [{ n: supervisors }] };
    if (t.startsWith("DELETE FROM halaqah_permission_grants") && opts.grantsMissing) {
      throw Object.assign(new Error("missing"), { code: "42P01" });
    }
    return undefined;
  });
  dbState.pool = fake.pool;
  return fake;
}

const SUP: Member = { role: "supervisor", deactivated_at: null };
const ASSIST: Member = { role: "assistant", deactivated_at: null };

describe("promoteToSupervisor", () => {
  it("ينجح: يقفل الحلقة، يحدّث الدور والعضوية، ثم COMMIT", async () => {
    const { calls } = setup({ 1: SUP, 2: ASSIST }, 1);
    expect(await promoteToSupervisor(7, 1, 2)).toEqual({ ok: true });
    expect(calls[1].text).toBe("SELECT id FROM halaqahs WHERE id = $1 FOR UPDATE");
    expect(calls.find((c) => c.text.startsWith("UPDATE teachers SET role = 'supervisor'"))?.params).toEqual([2, 7]);
    expect(calls.find((c) => c.text.startsWith("UPDATE memberships SET role = 'supervisor'"))?.params).toEqual(["2"]);
    expect(calls.at(-1)?.text).toBe("COMMIT");
  });

  it(`السقف (${MAX_SUPERVISORS}) ⇒ 409 SUPERVISOR_CAP بلا كتابة`, async () => {
    const { calls } = setup({ 1: SUP, 2: ASSIST }, MAX_SUPERVISORS);
    expect(await promoteToSupervisor(7, 1, 2)).toMatchObject({
      ok: false, status: 409, code: "SUPERVISOR_CAP", error: "وصلت الحلقة للحد الأقصى من المشرفين",
    });
    expect(calls.some((c) => c.text.startsWith("UPDATE"))).toBe(false);
  });

  it("الهدف مشرف ⇒ NOT_ASSISTANT، موقوف ⇒ TARGET_SUSPENDED، مجهول ⇒ 404", async () => {
    setup({ 1: SUP, 2: SUP }, 2);
    expect(await promoteToSupervisor(7, 1, 2)).toMatchObject({ status: 409, code: "NOT_ASSISTANT" });
    setup({ 1: SUP, 2: { role: "assistant", deactivated_at: "2026-12-01" } }, 1);
    expect(await promoteToSupervisor(7, 1, 2)).toMatchObject({ status: 409, code: "TARGET_SUSPENDED" });
    setup({ 1: SUP }, 1);
    expect(await promoteToSupervisor(7, 1, 99)).toMatchObject({ status: 404 });
  });

  it("المنفّذ ليس مشرفاً بالحلقة ⇒ 404 موحّد", async () => {
    setup({ 1: ASSIST, 2: ASSIST }, 1);
    expect(await promoteToSupervisor(7, 1, 2)).toMatchObject({ ok: false, status: 404 });
  });
});

describe("demoteSupervisor", () => {
  it("ينجح: دور معلّم + إبطال الجلسات + مسح التجاوزات + العضوية", async () => {
    const { calls } = setup({ 1: SUP, 2: SUP }, 2);
    expect(await demoteSupervisor(7, 1, 2)).toEqual({ ok: true });
    const update = calls.find((c) => c.text.startsWith("UPDATE teachers SET role = 'assistant'"))!;
    expect(update.text).toContain("session_version = session_version + 1");
    expect(update.params).toEqual([2, 7]);
    const del = calls.find((c) => c.text.startsWith("DELETE FROM halaqah_permission_grants"))!;
    expect(del.text).toContain("subject_kind = 'teacher'");
    expect(del.params).toEqual([7, "2"]);
    expect(calls.find((c) => c.text.startsWith("UPDATE memberships SET role = 'assistant'"))?.params).toEqual(["2"]);
    expect(calls.at(-1)?.text).toBe("COMMIT");
  });

  it("آخر مشرف (ولو النفس) ⇒ 409 LAST_SUPERVISOR بلا كتابة", async () => {
    const { calls } = setup({ 1: SUP }, 1);
    expect(await demoteSupervisor(7, 1, 1)).toMatchObject({ status: 409, code: "LAST_SUPERVISOR", error: "لا يمكن تخفيض آخر مشرف" });
    expect(calls.some((c) => c.text.startsWith("UPDATE"))).toBe(false);
  });

  it("الهدف معلّم ⇒ NOT_SUPERVISOR", async () => {
    setup({ 1: SUP, 2: ASSIST }, 2);
    expect(await demoteSupervisor(7, 1, 2)).toMatchObject({ status: 409, code: "NOT_SUPERVISOR" });
  });

  it("جدول التجاوزات غائب ⇒ ROLLBACK TO SAVEPOINT ويكمل (لا يفسد الترانزاكشن)", async () => {
    const { calls } = setup({ 1: SUP, 2: SUP }, 2, { grantsMissing: true });
    expect(await demoteSupervisor(7, 1, 2)).toEqual({ ok: true });
    expect(calls.some((c) => c.text === "ROLLBACK TO SAVEPOINT clear_grants")).toBe(true);
    expect(calls.at(-1)?.text).toBe("COMMIT");
  });
});

describe("listTeam", () => {
  it("يحوّل الصفوف: المشرفون أولاً والحالة من deactivated_at", async () => {
    dbState.sql.mockResolvedValueOnce([
      { id: 1, teacher_name: "مشرف تجريبي", role: "supervisor", deactivated_at: null },
      { id: 2, teacher_name: "معلّم موقوف", role: "assistant", deactivated_at: "2026-12-01" },
    ]);
    expect(await listTeam(7)).toEqual([
      { id: 1, name: "مشرف تجريبي", role: "supervisor", active: true },
      { id: 2, name: "معلّم موقوف", role: "assistant", active: false },
    ]);
    expect((dbState.sql.mock.calls[0][0] as string[]).join("?")).toContain("ORDER BY (role = 'supervisor') DESC, id");
  });
});
