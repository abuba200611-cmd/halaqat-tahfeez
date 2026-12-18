import { beforeEach, describe, expect, it, vi } from "vitest";

const dbState = vi.hoisted(() => ({ query: vi.fn() }));
vi.mock("@/lib/db", () => ({ db: () => ({ pool: { query: dbState.query }, sql: vi.fn() }) }));

import { parsePersonalWardBody } from "./personal-ward";
import {
  createPersonalWard,
  listFollowPersonalWards,
  listOwnPersonalWards,
  reviewPersonalWard,
  updateOwnPersonalWard,
} from "./personal-ward-db";

const norm = (t: string) => t.replace(/\s+/g, " ").trim();
const missing = () => Object.assign(new Error("missing"), { code: "42P01" });
const input = parsePersonalWardBody({ wholeSurah: 112, note: "ملاحظة" }, "2026-12-15");

const row = {
  id: 5, date: "2026-12-15", hifz_from_surah: 112, hifz_from_ayah: 1, hifz_to_surah: 112, hifz_to_ayah: 4,
  hifz_from: 604, hifz_to: 604, review_segments: null, review_from: null, review_to: null,
  note: "ملاحظة", status: "new", review_note: null, created_at: new Date("2026-12-15T05:00:00Z"),
};

beforeEach(() => {
  dbState.query.mockReset();
});

describe("createPersonalWard", () => {
  it("يُدرج في teacher_ward_logs بحلقة ومعلّم الجلسة وstatus الافتراضي new، ويعيد المعرّف", async () => {
    dbState.query.mockResolvedValue({ rows: [{ id: 9 }] });
    expect(await createPersonalWard(7, 3, input)).toBe(9);
    const [text, params] = dbState.query.mock.calls[0];
    const sql = norm(text);
    expect(sql).toContain("INSERT INTO teacher_ward_logs");
    expect(sql).not.toContain("INTO ward_logs");
    expect(sql).not.toContain("status"); // الحالة من افتراضي الجدول
    expect(params.slice(0, 3)).toEqual([7, 3, "2026-12-15"]);
  });

  it("غياب المخطط ⇒ رسالة عربية واضحة (لا خطأ خام)", async () => {
    dbState.query.mockRejectedValue(missing());
    await expect(createPersonalWard(7, 3, input)).rejects.toThrow("يلزم تحديث قاعدة البيانات");
  });

  it("خطأ آخر يُرمى كما هو", async () => {
    dbState.query.mockRejectedValue(new Error("boom"));
    await expect(createPersonalWard(7, 3, input)).rejects.toThrow("boom");
  });
});

describe("listOwnPersonalWards", () => {
  it("يقيّد الحلقة والمعلّم معاً ويعيد نصوص العرض والحالة", async () => {
    dbState.query.mockResolvedValue({ rows: [row] });
    const wards = await listOwnPersonalWards(7, 3);
    expect(wards).toHaveLength(1);
    expect(wards[0]).toMatchObject({ id: 5, status: "new", reviewNote: null, createdAt: "2026-12-15T05:00:00.000Z" });
    expect(wards[0].hifz).toContain("الإخلاص");
    const [text, params] = dbState.query.mock.calls[0];
    expect(norm(text)).toContain("WHERE halaqah_id = $1 AND teacher_id = $2");
    expect(params.slice(0, 2)).toEqual([7, 3]);
  });

  it("غياب المخطط ⇒ فارغة", async () => {
    dbState.query.mockRejectedValue(missing());
    expect(await listOwnPersonalWards(7, 3)).toEqual([]);
  });
});

describe("updateOwnPersonalWard", () => {
  it("الشرط (الحلقة، صاحب الورد، الحالة) داخل UPDATE، ويعيد الحالة new ويصفّر القرار", async () => {
    dbState.query.mockResolvedValue({ rows: [{ id: 5 }] });
    expect(await updateOwnPersonalWard(7, 3, 5, input)).toBe("updated");
    const sql = norm(dbState.query.mock.calls[0][0]);
    expect(sql).toContain("WHERE id = $1 AND halaqah_id = $2 AND teacher_id = $3 AND status IN ('new', 'needs_revision')");
    expect(sql).toContain("status = 'new', review_note = NULL, reviewed_by = NULL, reviewed_at = NULL");
  });

  it("معتمد ⇒ locked، وغير موجود/لغيره ⇒ not_found", async () => {
    dbState.query.mockResolvedValueOnce({ rows: [] }).mockResolvedValueOnce({ rows: [{ id: 5 }] });
    expect(await updateOwnPersonalWard(7, 3, 5, input)).toBe("locked");
    dbState.query.mockResolvedValueOnce({ rows: [] }).mockResolvedValueOnce({ rows: [] });
    expect(await updateOwnPersonalWard(7, 3, 6, input)).toBe("not_found");
    expect(norm(dbState.query.mock.calls[3][0])).toContain("teacher_id = $3");
  });
});

describe("listFollowPersonalWards", () => {
  it("كل معلّمي الحلقة بالاسم، والحالة اختيارية ومعاملة بمتغيّر لا بدمج نص", async () => {
    dbState.query.mockResolvedValue({ rows: [{ ...row, teacher_id: 3, teacher_name: "معلّم أ" }] });
    const wards = await listFollowPersonalWards(7, "new");
    expect(wards[0]).toMatchObject({ teacherId: 3, teacherName: "معلّم أ", status: "new" });
    const [text, params] = dbState.query.mock.calls[0];
    expect(norm(text)).toContain("w.halaqah_id = $1 AND w.status = $2");
    expect(params.slice(0, 2)).toEqual([7, "new"]);
    await listFollowPersonalWards(7);
    expect(dbState.query.mock.calls[1][1]).toHaveLength(2);
  });

  it("غياب المخطط ⇒ فارغة", async () => {
    dbState.query.mockRejectedValue(missing());
    expect(await listFollowPersonalWards(7)).toEqual([]);
  });
});

describe("reviewPersonalWard", () => {
  const decision = { status: "approved" as const, note: null };

  it("تحديث شرطي ذرّي: new فقط وصاحب الورد ≠ المراجِع وبحلقة المراجِع", async () => {
    dbState.query.mockResolvedValue({ rows: [{ id: 5 }] });
    expect(await reviewPersonalWard(7, 1, 5, decision)).toEqual({ kind: "ok" });
    const [text, params] = dbState.query.mock.calls[0];
    expect(norm(text)).toContain("WHERE id = $1 AND halaqah_id = $2 AND status = 'new' AND teacher_id <> $3");
    expect(params).toEqual([5, 7, 1, "approved", null]);
  });

  it("ورد حلقة أخرى ⇒ not_found، ومعتمد ⇒ conflict، ووردي أنا ⇒ self", async () => {
    dbState.query.mockResolvedValueOnce({ rows: [] }).mockResolvedValueOnce({ rows: [] });
    expect(await reviewPersonalWard(7, 1, 5, decision)).toEqual({ kind: "not_found" });
    expect(norm(dbState.query.mock.calls[1][0])).toContain("halaqah_id = $2");
    dbState.query.mockResolvedValueOnce({ rows: [] }).mockResolvedValueOnce({ rows: [{ status: "approved", teacher_id: 3 }] });
    expect(await reviewPersonalWard(7, 1, 5, decision)).toEqual({ kind: "conflict", current: "approved" });
    dbState.query.mockResolvedValueOnce({ rows: [] }).mockResolvedValueOnce({ rows: [{ status: "new", teacher_id: 1 }] });
    expect(await reviewPersonalWard(7, 1, 5, decision)).toEqual({ kind: "self" });
  });

  it("غياب المخطط ⇒ رسالة عربية", async () => {
    dbState.query.mockRejectedValue(missing());
    await expect(reviewPersonalWard(7, 1, 5, decision)).rejects.toThrow("يلزم تحديث قاعدة البيانات");
  });
});
