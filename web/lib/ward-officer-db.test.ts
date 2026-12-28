import { beforeEach, describe, expect, it, vi } from "vitest";
import { fakePool, type Reply } from "@/lib/team/tx-test-utils";
import type { NewWardLog } from "@/lib/db";

/* تسجيل مسؤول الأوراد: معتمد في معاملة واحدة مع أثر من سجّله، ولا يتجاوز ورداً قائماً ولا قرار إعادة. */

const state = vi.hoisted(() => ({ pool: null as unknown, sql: vi.fn(), create: vi.fn() }));
vi.mock("@/lib/db", () => ({ db: () => ({ pool: state.pool, sql: state.sql }), createApprovedWardLog: state.create }));

const { countUncheckedOfficerWards, listOfficerWards, markOfficerWardChecked, recordWardAsOfficer } = await import("./ward-officer-db");

const LOG = { date: "2026-12-28" } as NewWardLog;
const OFFICER = { id: "off1", name: "مسؤول" };
const wrapped = () => Object.assign(new Error("Failed query"), { cause: { code: "42P01" } });

function setup(statuses: string[], opts: { student?: boolean; missingTable?: boolean } = {}) {
  const fake = fakePool((text): Reply => {
    if (text.startsWith("SELECT id FROM students")) return { rows: opts.student === false ? [] : [{ id: "s2" }] };
    if (text.startsWith("SELECT status FROM ward_logs")) return { rows: statuses.map((status) => ({ status })) };
    if (text.includes("ward_officer_records") && opts.missingTable) throw wrapped();
    return undefined;
  });
  state.pool = fake.pool;
  return fake;
}

describe("recordWardAsOfficer", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    state.create.mockResolvedValue({ id: 50, previousAttemptId: null });
  });

  it("يحفظ معتمداً على الاتصال نفسه، بلا معلّم وبلا إغلاق إعادة مفتوحة، ومعه من سجّله", async () => {
    const { calls, client } = setup([]);
    expect(await recordWardAsOfficer(7, OFFICER, "s2", LOG)).toEqual({ ok: true, wardId: 50 });
    expect(state.create).toHaveBeenCalledWith(
      7, "s2", LOG, { recordedVia: "teacher", recordedByTeacherId: null, linkOpenRevision: false }, client,
    );
    expect(calls.find((c) => c.text.includes("INSERT INTO ward_officer_records"))?.params).toEqual([50, 7, "off1", "مسؤول"]);
    expect(calls[1].text).toContain("FOR UPDATE");
    expect(calls.at(-1)?.text).toBe("COMMIT");
  });

  it.each([
    ["new", "duplicate"],
    ["approved", "duplicate"],
    ["needs_revision", "redo"],
  ])("ورد قائم %s ⇒ %s بلا كتابة", async (status, reason) => {
    const { calls } = setup([status]);
    expect(await recordWardAsOfficer(7, OFFICER, "s2", LOG)).toEqual({ ok: false, reason });
    expect(state.create).not.toHaveBeenCalled();
    expect(calls.at(-1)?.text).toBe("ROLLBACK");
  });

  it("طالب خارج الحلقة أو موقوف ⇒ not_found", async () => {
    setup([], { student: false });
    expect(await recordWardAsOfficer(7, OFFICER, "x", LOG)).toEqual({ ok: false, reason: "not_found" });
  });

  it("قبل المايقريشن: يُلغى كل شيء برسالة واضحة فلا ورد معتمد بلا أثر", async () => {
    const { calls } = setup([], { missingTable: true });
    await expect(recordWardAsOfficer(7, OFFICER, "s2", LOG)).rejects.toThrow("يلزم تحديث قاعدة البيانات");
    expect(calls.at(-1)?.text).toBe("ROLLBACK");
  });
});

describe("قراءات المعلّم تتسامح مع غياب المخطط", () => {
  it("قائمة فارغة وصفر وfalse", async () => {
    state.sql.mockImplementation(async () => {
      throw wrapped();
    });
    expect(await listOfficerWards(7)).toEqual([]);
    expect(await countUncheckedOfficerWards(7)).toBe(0);
    expect(await markOfficerWardChecked(7, 1, 2)).toBe(false);
  });
});
