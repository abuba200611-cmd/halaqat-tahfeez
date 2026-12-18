import { beforeEach, describe, expect, it, vi } from "vitest";

/*
  008 — طبقة DB لفكّ دخول الطالب ونقله بمحاكاة @netlify/database (لا اتصال بقاعدة حقيقية).
  نثبّت ترتيب الاستعلامات في الترانزاكشن، وROLLBACK عند عدم الأهلية، والمصدر قبل الهدف عند نقل username،
  وخطوات نقل الأوراد. القيم كلها وهمية.
*/

const sqlMock = vi.fn();
const connectMock = vi.fn();
const poolQueryMock = vi.fn();
vi.mock("./db", () => ({
  db: vi.fn(() => ({ sql: sqlMock, pool: { connect: connectMock, query: poolQueryMock } })),
}));

const ensureIdentityMock = vi.fn();
vi.mock("./identity", () => ({ ensureStudentIdentity: (...args: unknown[]) => ensureIdentityMock(...args) }));

import { listStudentLogins, previewUnlink, unlinkStudentLogin } from "./student-login-unlink-db";

function norm(text: string): string {
  return text.replace(/\s+/g, " ").trim();
}
function sqlText(call: unknown[]): string {
  return norm((call[0] as readonly string[]).join("?"));
}

type Opts = {
  /** صفوف قفل students (id → صف) */
  students: Record<string, Record<string, unknown>>;
  facts?: Record<string, { google?: boolean; link?: boolean }>;
  accountCreatedAt?: string | null;
  sourceRow?: { source: string; created_at: string } | null;
  sourceTableMissing?: boolean;
  membershipOwner?: { user_id: number; mosque_id: number | null } | null;
  halaqahOwned?: boolean;
  wards?: Record<string, unknown>[];
  buddies?: Record<string, unknown>[];
  attendanceMine?: Record<string, unknown>[];
  attendanceTarget?: Record<string, unknown>[];
  wardUpdateCount?: number;
  failOn?: string;
  grantsTableMissing?: boolean;
};

function makeClient(o: Opts) {
  const calls: { text: string; params: unknown[] }[] = [];
  const query = vi.fn(async (text: string, params: unknown[] = []) => {
    const t = norm(text);
    calls.push({ text: t, params });
    if (o.failOn && t.includes(o.failOn)) throw new Error("boom");
    if (o.grantsTableMissing && t.startsWith("DELETE FROM halaqah_permission_grants")) {
      throw Object.assign(new Error('relation "halaqah_permission_grants" does not exist'), { code: "42P01" });
    }
    const rows = (r: Record<string, unknown>[], rowCount?: number) => ({ rows: r, rowCount: rowCount ?? r.length });
    if (t.startsWith("SELECT 1 FROM halaqahs")) return rows(o.halaqahOwned === false ? [] : [{ "?column?": 1 }]);
    if (t.includes("FOR UPDATE")) {
      const ids = params[1] as string[];
      return rows(ids.filter((i) => o.students[i]).sort().map((i) => ({ id: i, deleted: false, active: true, name: `n-${i}`, ...o.students[i] })));
    }
    if (t.includes("AS has_google")) {
      const ids = params[1] as string[];
      return rows(ids.map((i) => ({ id: i, has_google: o.facts?.[i]?.google === true, has_link: o.facts?.[i]?.link === true })));
    }
    if (t.startsWith("SELECT min(created_at)")) return rows([{ created_at: o.accountCreatedAt ?? null }]);
    if (t.startsWith("SELECT source, created_at FROM student_login_sources")) {
      if (o.sourceTableMissing) throw new Error('relation "student_login_sources" does not exist');
      return rows(o.sourceRow ? [o.sourceRow] : []);
    }
    if (t.startsWith("UPDATE memberships SET active = false")) return rows(o.membershipOwner ? [o.membershipOwner] : []);
    if (t.startsWith("SELECT id, recorded_via")) return rows(o.wards ?? []);
    if (t.startsWith("SELECT ward_log_id")) return rows(o.buddies ?? []);
    if (t.startsWith("SELECT date, checkin_source")) return rows(o.attendanceMine ?? []);
    if (t.startsWith("SELECT date FROM attendance")) return rows(o.attendanceTarget ?? []);
    if (t.startsWith("UPDATE ward_logs SET student_id")) return rows([], o.wardUpdateCount ?? (params[3] as number[]).length);
    if (t.startsWith("UPDATE attendance SET student_id")) return rows([], (params[3] as string[]).length);
    return rows([]);
  });
  const release = vi.fn();
  connectMock.mockResolvedValue({ query, release });
  return { calls, release, texts: () => calls.map((c) => c.text) };
}

function idx(texts: string[], prefix: string): number {
  return texts.findIndex((t) => t.startsWith(prefix));
}
function has(texts: string[], prefix: string): boolean {
  return idx(texts, prefix) >= 0;
}

const PASSWORD_STUDENT = { s1: { username: "ali.test", password_hash: "salt:hash" }, s2: { username: null, password_hash: null } };

beforeEach(() => {
  sqlMock.mockReset();
  sqlMock.mockResolvedValue([]);
  connectMock.mockReset();
  poolQueryMock.mockReset();
  ensureIdentityMock.mockReset();
});

describe("unlinkStudentLogin — فكّ فقط", () => {
  it("يفكّ كل شيء في ترانزاكشن واحدة بالترتيب، ثم يحذف المصدر بعد COMMIT", async () => {
    const c = makeClient({ students: PASSWORD_STUDENT, membershipOwner: { user_id: 5, mosque_id: null }, sourceRow: { source: "teacher", created_at: "2026-12-01T00:00:00.000Z" } });
    const res = await unlinkStudentLogin({ halaqahId: 7, studentId: "s1" });
    expect(res).toEqual({ ok: true, mode: "unlink", kinds: ["password"], previousSource: "teacher", movedWards: 0, movedAttendance: 0 });

    const t = c.texts();
    expect(t[0]).toBe("BEGIN");
    const lock = c.calls.find((x) => x.text.includes("FOR UPDATE"))!;
    expect(lock.text).toContain("ORDER BY id FOR UPDATE");
    expect(lock.params).toEqual([7, ["s1"]]);
    const order = [
      idx(t, "SELECT id, name"),
      idx(t, "SELECT s.id"),
      idx(t, "UPDATE students SET username = NULL"),
      idx(t, "UPDATE student_google_link_tokens SET expires_at"),
      idx(t, "DELETE FROM student_push_subscriptions"),
      idx(t, "DELETE FROM halaqah_permission_grants"),
      idx(t, "DELETE FROM student_accounts"),
      idx(t, "DELETE FROM student_links"),
      t.indexOf("COMMIT"),
    ];
    expect(order.every((n) => n >= 0)).toBe(true);
    expect([...order].sort((a, b) => a - b)).toEqual(order);
    expect(c.calls[order[2]].text).toContain("session_version = session_version + 1");
    // العضويات مرتبطة بالسجل لا بالدخول: لا تُمسّ
    expect(t.some((x) => x.includes("memberships"))).toBe(false);
    // حذف مصدر الدخول بعد COMMIT وخارج الترانزاكشن
    expect(sqlMock).toHaveBeenCalledTimes(1);
    expect(sqlText(sqlMock.mock.calls[0])).toContain("DELETE FROM student_login_sources");
    expect(c.release).toHaveBeenCalledTimes(1);
    expect(ensureIdentityMock).not.toHaveBeenCalled();
  });

  it("لا يلمس الأوراد ولا الحضور ولا الملف ولا الولي", async () => {
    const c = makeClient({ students: PASSWORD_STUDENT });
    await unlinkStudentLogin({ halaqahId: 7, studentId: "s1" });
    const all = c.texts().join("\n");
    for (const table of ["ward_logs", "attendance", "student_profiles", "parent_children", "ward_review"]) {
      expect(all).not.toContain(table);
    }
  });

  it("سجل بلا دخول ⇒ ROLLBACK بلا أي تعديل", async () => {
    const c = makeClient({ students: { s1: { username: null, password_hash: null } } });
    expect(await unlinkStudentLogin({ halaqahId: 7, studentId: "s1" })).toEqual({ ok: false, reason: "no_login" });
    const t = c.texts();
    expect(t).toContain("ROLLBACK");
    expect(t).not.toContain("COMMIT");
    expect(has(t, "UPDATE")).toBe(false);
    expect(has(t, "DELETE")).toBe(false);
    expect(sqlMock).not.toHaveBeenCalled();
  });

  it("حساب Google أو ربط فقط يُعدّ دخولاً", async () => {
    makeClient({ students: { s1: { username: null, password_hash: null } }, facts: { s1: { google: true, link: true } } });
    const res = await unlinkStudentLogin({ halaqahId: 7, studentId: "s1" });
    expect(res).toMatchObject({ ok: true, kinds: ["google", "link"] });
  });

  it("سجل غير موجود أو محذوف ⇒ not_found", async () => {
    makeClient({ students: {} });
    expect(await unlinkStudentLogin({ halaqahId: 7, studentId: "zz" })).toEqual({ ok: false, reason: "not_found" });
    makeClient({ students: { s1: { username: "a.b", password_hash: "x:y", deleted: true } } });
    expect(await unlinkStudentLogin({ halaqahId: 7, studentId: "s1" })).toEqual({ ok: false, reason: "not_found" });
  });

  it("حلقة من جامع آخر ⇒ not_found قبل أي قفل", async () => {
    const c = makeClient({ students: PASSWORD_STUDENT, halaqahOwned: false });
    expect(await unlinkStudentLogin({ halaqahId: 7, studentId: "s1", mosqueId: 3 })).toEqual({ ok: false, reason: "not_found" });
    expect(c.texts().some((t) => t.includes("FOR UPDATE"))).toBe(false);
    expect(c.calls[1].params).toEqual([7, 3]);
  });

  it("جدول مصدر الدخول غير موجود: SAVEPOINT يحمي الترانزاكشن ويكتمل الفكّ", async () => {
    const c = makeClient({ students: PASSWORD_STUDENT, sourceTableMissing: true });
    sqlMock.mockRejectedValue(new Error("relation does not exist"));
    const res = await unlinkStudentLogin({ halaqahId: 7, studentId: "s1" });
    expect(res).toMatchObject({ ok: true, previousSource: null });
    const t = c.texts();
    expect(t).toContain("SAVEPOINT login_source_read");
    expect(t).toContain("ROLLBACK TO SAVEPOINT login_source_read");
    expect(t).toContain("COMMIT");
  });

  it("خطأ في منتصف الفكّ ⇒ ROLLBACK ويُرمى", async () => {
    const c = makeClient({ students: PASSWORD_STUDENT, failOn: "DELETE FROM student_links" });
    await expect(unlinkStudentLogin({ halaqahId: 7, studentId: "s1" })).rejects.toThrow("boom");
    expect(c.texts()).toContain("ROLLBACK");
    expect(c.texts()).not.toContain("COMMIT");
    expect(c.release).toHaveBeenCalledTimes(1);
    expect(sqlMock).not.toHaveBeenCalled();
  });
});

describe("unlinkStudentLogin — صلاحيات العريف (FR-064)", () => {
  it("يمسح صلاحيات الطالب المفكوك داخل الترانزاكشن نفسها قبل COMMIT، بحلقته وطالبه فقط", async () => {
    const c = makeClient({ students: PASSWORD_STUDENT });
    await unlinkStudentLogin({ halaqahId: 7, studentId: "s1" });
    const del = c.calls.find((x) => x.text.startsWith("DELETE FROM halaqah_permission_grants"))!;
    expect(del.text).toContain("subject_kind = 'student'");
    expect(del.params).toEqual([7, "s1"]);
    const t = c.texts();
    expect(idx(t, "DELETE FROM halaqah_permission_grants")).toBeLessThan(t.indexOf("COMMIT"));
  });

  it("وضع النقل: صلاحيات المصدر تُمسح ولا تنتقل للهدف", async () => {
    const c = makeClient({ students: PASSWORD_STUDENT });
    await unlinkStudentLogin({ halaqahId: 7, studentId: "s1", target: { studentId: "s2", moveActivity: false } });
    const dels = c.calls.filter((x) => x.text.startsWith("DELETE FROM halaqah_permission_grants"));
    expect(dels.map((d) => d.params)).toEqual([[7, "s1"]]);
  });

  it("الجدول غير موجود (قبل المايقريشن): SAVEPOINT يحمي والفكّ يكتمل", async () => {
    const c = makeClient({ students: PASSWORD_STUDENT, grantsTableMissing: true });
    const res = await unlinkStudentLogin({ halaqahId: 7, studentId: "s1" });
    expect(res).toMatchObject({ ok: true, mode: "unlink" });
    expect(c.texts()).toContain("ROLLBACK TO SAVEPOINT clear_student_grants");
    expect(c.texts()).toContain("COMMIT");
  });

  it("خطأ غير مخطط في المسح ⇒ ROLLBACK ويُرمى (لا فكّ بلا مسح)", async () => {
    const c = makeClient({ students: PASSWORD_STUDENT, failOn: "DELETE FROM halaqah_permission_grants" });
    await expect(unlinkStudentLogin({ halaqahId: 7, studentId: "s1" })).rejects.toThrow("boom");
    expect(c.texts()).not.toContain("COMMIT");
    expect(c.texts().filter((x) => x === "ROLLBACK").length).toBeGreaterThan(0);
  });
});

describe("unlinkStudentLogin — فكّ ونقل", () => {
  const base = { halaqahId: 7, studentId: "s1", target: { studentId: "s2", moveActivity: false } };

  it("يقفل الصفّين بترتيب id، ويفرّغ المصدر قبل كتابة الهدف، وينقل الحساب والرابط", async () => {
    const c = makeClient({ students: PASSWORD_STUDENT, membershipOwner: { user_id: 5, mosque_id: 2 }, sourceRow: { source: "linked", created_at: "2026-12-01T00:00:00.000Z" } });
    const res = await unlinkStudentLogin(base);
    expect(res).toEqual({ ok: true, mode: "move", kinds: ["password"], previousSource: "linked", movedWards: 0, movedAttendance: 0 });
    const t = c.texts();
    expect(c.calls.find((x) => x.text.includes("FOR UPDATE"))!.params).toEqual([7, ["s1", "s2"]]);
    const nullSource = idx(t, "UPDATE students SET username = NULL");
    const setTarget = idx(t, "UPDATE students SET username = $3");
    expect(nullSource).toBeGreaterThan(0);
    expect(setTarget).toBeGreaterThan(nullSource);
    expect(c.calls[setTarget].params).toEqual([7, "s2", "ali.test", "salt:hash"]);
    expect(c.calls[setTarget].text).toContain("session_version = session_version + 1");
    expect(c.calls[idx(t, "UPDATE student_accounts SET student_id")].params).toEqual([7, "s1", "s2"]);
    expect(c.calls[idx(t, "UPDATE student_links SET student_id")].params).toEqual([7, "s1", "s2"]);
    expect(has(t, "DELETE FROM student_accounts")).toBe(false);
    // الرموز الفعّالة للسجلين
    expect(c.calls[idx(t, "UPDATE student_google_link_tokens")].params).toEqual([7, ["s1", "s2"]]);
    // العضويات لا تُمسّ في النقل أيضاً (لا نقل ملكية ولا مستخدم يتيم)
    expect(t.some((x) => x.includes("memberships"))).toBe(false);
    expect(ensureIdentityMock).not.toHaveBeenCalled();
    // نقل مصدر الدخول بعد COMMIT
    expect(sqlMock).toHaveBeenCalledTimes(2);
    expect(sqlText(sqlMock.mock.calls[1])).toContain("UPDATE student_login_sources SET student_id");
  });

  it.each([
    ["الهدف له اسم مستخدم", { s2: { username: "x.y", password_hash: null } }, {}],
    ["الهدف له حساب Google", {}, { s2: { google: true } }],
    ["الهدف له ربط", {}, { s2: { link: true } }],
    ["الهدف محذوف", { s2: { username: null, password_hash: null, deleted: true } }, {}],
  ])("%s ⇒ target_ineligible مع ROLLBACK كامل", async (_label, studentsOver, facts) => {
    const c = makeClient({ students: { ...PASSWORD_STUDENT, ...studentsOver }, facts });
    expect(await unlinkStudentLogin(base)).toEqual({ ok: false, reason: "target_ineligible" });
    const t = c.texts();
    expect(t).toContain("ROLLBACK");
    expect(t).not.toContain("COMMIT");
    expect(has(t, "UPDATE")).toBe(false);
    expect(sqlMock).not.toHaveBeenCalled();
  });

  it("هدف غير موجود في الحلقة (حلقة أخرى) أو هو المصدر ⇒ target_ineligible", async () => {
    makeClient({ students: { s1: PASSWORD_STUDENT.s1 } });
    expect(await unlinkStudentLogin(base)).toEqual({ ok: false, reason: "target_ineligible" });
    makeClient({ students: PASSWORD_STUDENT });
    expect(await unlinkStudentLogin({ ...base, target: { studentId: "s1", moveActivity: false } })).toEqual({
      ok: false,
      reason: "target_ineligible",
    });
  });

  it("المصدر بلا دخول ⇒ no_login حتى مع هدف مؤهَّل", async () => {
    makeClient({ students: { s1: { username: null, password_hash: null }, s2: PASSWORD_STUDENT.s2 } });
    expect(await unlinkStudentLogin(base)).toEqual({ ok: false, reason: "no_login" });
  });

  it("moveActivity بوقت ربط مجهول ⇒ link_time_unknown وROLLBACK", async () => {
    const c = makeClient({ students: PASSWORD_STUDENT });
    expect(await unlinkStudentLogin({ ...base, target: { studentId: "s2", moveActivity: true } })).toEqual({
      ok: false,
      reason: "link_time_unknown",
    });
    expect(c.texts()).toContain("ROLLBACK");
    expect(has(c.texts(), "UPDATE")).toBe(false);
  });
});

describe("unlinkStudentLogin — نقل الأوراد والحضور (D9/D10)", () => {
  const T = "2026-12-05T10:00:00.000Z";
  const move = { halaqahId: 7, studentId: "s1", target: { studentId: "s2", moveActivity: true } };

  it("الشريك: نسخ ثم حذف ثم تحديث الأوراد ثم إعادة إدراج بمقدِّم جديد، ويسقط شريك النفس", async () => {
    const c = makeClient({
      students: PASSWORD_STUDENT,
      sourceRow: { source: "linked", created_at: T },
      wards: [
        { id: 1, recorded_via: null, created_at: "2026-12-06T09:00:00.000Z", previous_attempt_id: null },
        { id: 2, recorded_via: "student", created_at: "2026-12-07T09:00:00.000Z", previous_attempt_id: 1 },
        { id: 3, recorded_via: null, created_at: "2026-12-07T10:00:00.000Z", previous_attempt_id: 99 },
        { id: 4, recorded_via: null, created_at: "2026-12-01T10:00:00.000Z", previous_attempt_id: null }, // قبل الربط
      ],
      buddies: [
        { ward_log_id: 1, buddy_student_id: "s9", status: "pending", created_at: "c", responded_at: null },
        { ward_log_id: 2, buddy_student_id: "s2", status: "confirmed", created_at: "c", responded_at: "r" },
      ],
    });
    const res = await unlinkStudentLogin(move);
    expect(res).toMatchObject({ ok: true, mode: "move", movedWards: 3, movedAttendance: 0 });
    const t = c.texts();
    const sel = idx(t, "SELECT ward_log_id");
    const del = idx(t, "DELETE FROM ward_review_buddies");
    const upd = idx(t, "UPDATE ward_logs SET student_id");
    const ins = idx(t, "INSERT INTO ward_review_buddies");
    expect([sel, del, upd, ins].every((n) => n > 0)).toBe(true);
    expect(sel < del && del < upd && upd < ins).toBe(true);
    expect(c.calls[upd].params).toEqual([7, "s1", "s2", [1, 2, 3]]);
    // إعادة إدراج واحدة فقط (الورد 2 شريكه الهدف نفسه فسقط)
    expect(t.filter((x) => x.startsWith("INSERT INTO ward_review_buddies"))).toHaveLength(1);
    expect(c.calls[ins].params).toEqual([1, 7, "s2", "s9", "pending", "c", null]);
    // المحاولة السابقة للورد 3 (99) بقيت في المصدر ⇒ تُفكّ؛ والورد 2 يشير لـ1 المنقول ⇒ تبقى
    const brokenCall = c.calls.find((x) => x.text.startsWith("UPDATE ward_logs SET previous_attempt_id = NULL WHERE id"))!;
    expect(brokenCall.params).toEqual([[3]]);
    // أوراد بقيت في المصدر وتشير لمنقول
    expect(has(t, "UPDATE ward_logs SET previous_attempt_id = NULL WHERE teacher_id")).toBe(true);
  });

  it("لا أوراد قابلة للنقل ⇒ لا تحديث ولا طلبات شريك", async () => {
    const c = makeClient({ students: PASSWORD_STUDENT, sourceRow: { source: "linked", created_at: T }, wards: [] });
    const res = await unlinkStudentLogin(move);
    expect(res).toMatchObject({ ok: true, movedWards: 0 });
    expect(has(c.texts(), "UPDATE ward_logs")).toBe(false);
    expect(has(c.texts(), "DELETE FROM ward_review_buddies")).toBe(false);
  });

  it("الحضور: QR من يوم الربط بلا تعارض يوم، والتحديث نفسه يحمي من التعارض", async () => {
    const c = makeClient({
      students: PASSWORD_STUDENT,
      sourceRow: { source: "linked", created_at: T },
      attendanceMine: [
        { date: "2026-12-04", checkin_source: "qr" },
        { date: "2026-12-06", checkin_source: "qr" },
        { date: "2026-12-07", checkin_source: "qr" },
      ],
      attendanceTarget: [{ date: "2026-12-07" }],
    });
    const res = await unlinkStudentLogin(move);
    expect(res).toMatchObject({ ok: true, movedWards: 0, movedAttendance: 1 });
    const upd = c.calls.find((x) => x.text.startsWith("UPDATE attendance SET student_id"))!;
    expect(upd.params).toEqual([7, "s1", "s2", ["2026-12-06"]]);
    expect(upd.text).toContain("checkin_source = 'qr'");
    expect(upd.text).toContain("NOT EXISTS");
  });

  it("وقت الربط من حساب Google إن كان أقدم", async () => {
    const c = makeClient({
      students: PASSWORD_STUDENT,
      accountCreatedAt: "2026-11-01T00:00:00.000Z",
      sourceRow: { source: "linked", created_at: T },
      wards: [{ id: 1, recorded_via: null, created_at: "2026-11-15T00:00:00.000Z", previous_attempt_id: null }],
    });
    const res = await unlinkStudentLogin(move);
    expect(res).toMatchObject({ ok: true, movedWards: 1 });
    expect(c.calls.some((x) => x.text.startsWith("UPDATE ward_logs SET student_id"))).toBe(true);
  });

  it("moveActivity=false لا يقرأ ولا يلمس الأوراد", async () => {
    const c = makeClient({ students: PASSWORD_STUDENT, sourceRow: { source: "linked", created_at: T }, wards: [{ id: 1, recorded_via: null, created_at: "2027-01-01T00:00:00.000Z", previous_attempt_id: null }] });
    await unlinkStudentLogin({ ...move, target: { studentId: "s2", moveActivity: false } });
    expect(c.texts().join("\n")).not.toContain("ward_logs");
    expect(c.texts().join("\n")).not.toContain("attendance");
  });
});

describe("previewUnlink / listStudentLogins", () => {
  it("يعيد الأنواع والأهداف وعدّ القابل للنقل", async () => {
    poolQueryMock.mockImplementation(async (text: string) => {
      const t = norm(text);
      if (t.includes("AS has_google") && t.includes("s.password_hash")) {
        return { rows: [{ username: "a.b", password_hash: "x:y", has_google: true, has_link: false }] };
      }
      if (t.startsWith("SELECT min(created_at)")) return { rows: [{ created_at: "2026-12-05T10:00:00.000Z" }] };
      if (t.startsWith("SELECT s.id, s.name")) return { rows: [{ id: "s2", name: "زميل" }] };
      if (t.startsWith("SELECT id, recorded_via")) {
        return { rows: [{ id: 1, recorded_via: null, created_at: "2026-12-06T00:00:00.000Z", previous_attempt_id: null }, { id: 2, recorded_via: "student", created_at: "2026-12-01T00:00:00.000Z", previous_attempt_id: null }] };
      }
      if (t.startsWith("SELECT date, checkin_source")) return { rows: [{ date: "2026-12-06", checkin_source: "qr" }] };
      return { rows: [] };
    });
    const res = await previewUnlink(7, "s1", "s2");
    expect(res).toEqual({
      ok: true,
      kinds: ["password", "google"],
      linkTimeKnown: true,
      targets: [{ id: "s2", name: "زميل" }],
      movable: { wards: 1, attendanceDays: 1 },
    });
    expect(JSON.stringify(res)).not.toContain("a.b");
  });

  it("هدف غير مؤهَّل ⇒ target_ineligible، وبلا هدف لا movable", async () => {
    poolQueryMock.mockImplementation(async (text: string) => {
      const t = norm(text);
      if (t.includes("s.password_hash")) return { rows: [{ username: null, password_hash: null, has_google: false, has_link: true }] };
      return { rows: [] };
    });
    expect(await previewUnlink(7, "s1", "s5")).toEqual({ ok: false, reason: "target_ineligible" });
    const res = await previewUnlink(7, "s1");
    expect(res).toMatchObject({ ok: true, kinds: ["link"], linkTimeKnown: false, targets: [] });
    expect("movable" in res).toBe(false);
  });

  it("بلا دخول أو غير موجود", async () => {
    poolQueryMock.mockResolvedValueOnce({ rows: [] });
    expect(await previewUnlink(7, "zz")).toEqual({ ok: false, reason: "not_found" });
    poolQueryMock.mockResolvedValueOnce({ rows: [{ username: null, password_hash: null, has_google: false, has_link: false }] });
    expect(await previewUnlink(7, "s1")).toEqual({ ok: false, reason: "no_login" });
  });

  it("listStudentLogins: من له دخول فقط وبلا اسم مستخدم", async () => {
    sqlMock.mockResolvedValue([
      { id: "a", name: "أ", username: "u.a", has_password: true, has_google: false, has_link: false },
      { id: "b", name: "ب", username: null, has_password: false, has_google: false, has_link: false },
      { id: "c", name: "ج", username: null, has_password: false, has_google: true, has_link: true },
    ]);
    const out = await listStudentLogins(7);
    expect(out.map((e) => e.id)).toEqual(["a", "c"]);
    expect(out[1].kinds).toEqual(["google", "link"]);
    expect(JSON.stringify(out)).not.toContain("u.a");
  });
});
