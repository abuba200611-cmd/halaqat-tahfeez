import { beforeEach, describe, expect, it, vi } from "vitest";

/*
  007 — طبقة DB للربط بمحاكاة @netlify/database (لا اتصال بقاعدة حقيقية).
  نثبّت تسلسل الاستعلامات في ترانزاكشن الربط (research.md §R4)، وشروط الأهلية في نص SQL،
  وأن الكتابة محصورة بما حدّده data-model §2. القيم كلها وهمية.
*/

const sqlMock = vi.fn();
const connectMock = vi.fn();
vi.mock("./db", () => ({ db: vi.fn(() => ({ sql: sqlMock, pool: { connect: connectMock } })) }));

const ensureIdentityMock = vi.fn();
vi.mock("./identity", () => ({ ensureStudentIdentity: (...args: unknown[]) => ensureIdentityMock(...args) }));

import {
  claimImportedStudent,
  halaqahMatchAllowed,
  listLoginAccountIds,
  loadMatchCandidates,
  recordHalaqahMatchAttempt,
  saveNewStudentContacts,
  setNewStudentUsername,
  usernameInUse,
  type ClaimAttach,
} from "./invite-match-db";
import type { ContactPlan } from "./invite-match";

function norm(text: string): string {
  return text.replace(/\s+/g, " ").trim();
}

function sqlText(call: unknown[]): string {
  return norm((call[0] as readonly string[]).join("?"));
}

type Reply = { rows?: Record<string, unknown>[]; rowCount?: number };
type Handler = (text: string, params: unknown[]) => Reply | undefined;

function makeClient(handler?: Handler) {
  const calls: { text: string; params: unknown[] }[] = [];
  const query = vi.fn(async (text: string, params: unknown[] = []) => {
    const t = norm(text);
    calls.push({ text: t, params });
    const custom = handler?.(t, params);
    if (custom) return { rows: custom.rows ?? [], rowCount: custom.rowCount ?? custom.rows?.length ?? 0 };
    if (t.includes("FOR UPDATE")) return { rows: [{ name: "طالب اختباري", active: false }], rowCount: 1 };
    if (t.includes("AS taken")) return { rows: [{ taken: false }], rowCount: 1 };
    return { rows: [], rowCount: 0 };
  });
  const release = vi.fn();
  connectMock.mockResolvedValue({ query, release });
  return { calls, release, texts: () => calls.map((c) => c.text) };
}

const GOOGLE: ClaimAttach = { kind: "google", providerSubject: "sub-123", providerEmail: "student@example.test" };
const LINK: ClaimAttach = { kind: "link", linkUsername: "link.user" };
const FULL_PLAN: ContactPlan = { phone: "0500000001", parentPhone: "0500000002", birthYear: 2012 };
const EMPTY_PLAN: ContactPlan = { phone: null, parentPhone: null, birthYear: null };

function indexOfStartingWith(texts: string[], prefix: string): number {
  return texts.findIndex((t) => t.startsWith(prefix));
}

beforeEach(() => {
  sqlMock.mockReset();
  connectMock.mockReset();
  ensureIdentityMock.mockReset();
});

describe("loadMatchCandidates — شروط الأهلية في نص SQL", () => {
  it("يحوي الشروط ويخلو من active ومن الرموز", async () => {
    sqlMock.mockResolvedValue([]);
    await loadMatchCandidates(7);
    expect(sqlMock).toHaveBeenCalledTimes(1);
    const text = sqlText(sqlMock.mock.calls[0]);
    expect(text).toContain("s.deleted_at IS NULL");
    expect(text).toContain("s.username IS NULL");
    expect(text).toMatch(/NOT EXISTS \(SELECT 1 FROM student_accounts/);
    expect(text).toMatch(/NOT EXISTS \(SELECT 1 FROM student_links/);
    expect(text).toMatch(/JOIN student_profiles/);
    expect(text).toContain("s.teacher_id =");
    expect(text).not.toMatch(/active/i);
    expect(text).not.toContain("student_google_link_tokens");
    expect(sqlMock.mock.calls[0].slice(1)).toEqual([7]);
  });

  it("يحوّل الصفوف إلى مرشّحين: كلمات الاسم، مفاتيح جوال بلا فارغ ولا مكرر، السنة", async () => {
    sqlMock.mockResolvedValue([
      { id: "a", name: "عبد الله  محمد", phone: "0500000001", parent_phone: "966500000002", birth_year: 2012 },
      { id: "b", name: "طالب", phone: "", parent_phone: "", birth_year: null },
      { id: "c", name: "طالب آخر", phone: "0500000003", parent_phone: "+966500000003", birth_year: 0 },
    ]);
    const list = await loadMatchCandidates(7);
    expect(list).toEqual([
      { studentId: "a", displayName: "عبد الله  محمد", nameTokens: ["عبدالله", "محمد"], phoneKeys: ["500000001", "500000002"], birthYear: 2012 },
      { studentId: "b", displayName: "طالب", nameTokens: ["طالب"], phoneKeys: [], birthYear: null },
      { studentId: "c", displayName: "طالب آخر", nameTokens: ["طالب", "اخر"], phoneKeys: ["500000003"], birthYear: null },
    ]);
  });
});

describe("claimImportedStudent — تسلسل الترانزاكشن", () => {
  it("Google: BEGIN ← قفل ← فحص منفصل ← تفرّد ← INSERT ← username ← إبطال رموز ← ملف ← COMMIT", async () => {
    const client = makeClient();
    const result = await claimImportedStudent(7, "s1", GOOGLE, FULL_PLAN, "new.user");
    expect(result).toEqual({ status: "claimed" });

    const t = client.texts();
    const order = [
      indexOfStartingWith(t, "BEGIN"),
      t.findIndex((x) => x.includes("FOR UPDATE")),
      t.findIndex((x) => x.includes("AS taken")),
      t.findIndex((x) => x.includes("lower(link_username)")),
      indexOfStartingWith(t, "INSERT INTO student_accounts"),
      indexOfStartingWith(t, "UPDATE students SET username"),
      indexOfStartingWith(t, "UPDATE student_google_link_tokens"),
      indexOfStartingWith(t, "UPDATE student_profiles"),
      indexOfStartingWith(t, "COMMIT"),
    ];
    expect(order.every((i) => i >= 0)).toBe(true);
    expect([...order].sort((a, b) => a - b)).toEqual(order);
    // جملة الفحص منفصلة عن جملة القفل
    expect(order[1]).not.toBe(order[2]);
    expect(t.some((x) => x.includes("FOR UPDATE") && x.includes("EXISTS"))).toBe(false);
    expect(t.some((x) => x.startsWith("ROLLBACK"))).toBe(false);
    expect(client.release).toHaveBeenCalledTimes(1);
  });

  it("القفل بلا شرط active، ويقيّد الحلقة والسجل والحذف والاسم", async () => {
    const client = makeClient();
    await claimImportedStudent(7, "s1", GOOGLE, EMPTY_PLAN, "new.user");
    const lock = client.calls.find((c) => c.text.includes("FOR UPDATE"))!;
    expect(lock.text).toContain("deleted_at IS NULL");
    expect(lock.text).toContain("username IS NULL");
    expect(lock.text).not.toMatch(/active\s*=|AND active/i);
    expect(lock.params).toEqual([7, "s1"]);
    const taken = client.calls.find((c) => c.text.includes("AS taken"))!;
    expect(taken.text).toContain("student_accounts");
    expect(taken.text).toContain("student_links");
  });

  it("Google: يُكتب students.username وحده (العمود الوحيد) ويُستدعى ensureStudentIdentity بـactive الفعلية", async () => {
    const client = makeClient();
    await claimImportedStudent(7, "s1", GOOGLE, EMPTY_PLAN, "new.user");
    const updates = client.texts().filter((x) => x.startsWith("UPDATE students"));
    expect(updates).toHaveLength(1);
    expect(updates[0]).toMatch(/^UPDATE students SET username = \$3 WHERE teacher_id = \$1 AND id = \$2 AND username IS NULL$/);
    const insert = client.calls.find((c) => c.text.startsWith("INSERT INTO student_accounts"))!;
    expect(insert.text).toContain("'google'");
    expect(insert.params).toEqual([7, "s1", "sub-123", "student@example.test"]);

    expect(ensureIdentityMock).toHaveBeenCalledTimes(1);
    expect(ensureIdentityMock.mock.calls[0][1]).toEqual({
      halaqahId: 7,
      id: "s1",
      name: "طالب اختباري",
      username: "new.user",
      active: false,
    });
    expect(client.texts().some((x) => x.startsWith("INSERT INTO student_profiles"))).toBe(false);
  });

  it("Google بلا اسم مستخدم: لا UPDATE students", async () => {
    const client = makeClient();
    await claimImportedStudent(7, "s1", GOOGLE, EMPTY_PLAN, null);
    expect(client.texts().some((x) => x.startsWith("UPDATE students"))).toBe(false);
    expect(client.texts().some((x) => x.includes("lower(link_username)"))).toBe(false);
  });

  it("كلمة المرور: INSERT INTO student_links بلا ON CONFLICT، ولا UPDATE students ولا هوية", async () => {
    const client = makeClient();
    const result = await claimImportedStudent(7, "s1", LINK, FULL_PLAN, null);
    expect(result).toEqual({ status: "claimed" });
    const insert = client.calls.find((c) => c.text.startsWith("INSERT INTO student_links"))!;
    expect(insert).toBeTruthy();
    expect(insert.text).not.toContain("ON CONFLICT");
    expect(insert.params.slice(0, 3)).toEqual([7, "s1", "link.user"]);
    expect(client.texts().some((x) => x.startsWith("UPDATE students"))).toBe(false);
    expect(client.texts().some((x) => x.startsWith("INSERT INTO student_accounts"))).toBe(false);
    expect(client.texts().some((x) => x.startsWith("INSERT INTO student_profiles"))).toBe(false);
    expect(ensureIdentityMock).not.toHaveBeenCalled();
  });

  it("مسار كلمة المرور يفحص تفرّد linkUsername نفسه (lower) على الجدولين", async () => {
    const client = makeClient();
    await claimImportedStudent(7, "s1", LINK, EMPTY_PLAN, null);
    const check = client.calls.find((c) => c.text.includes("lower(link_username)"))!;
    expect(check.text).toContain("student_links");
    expect(check.text).toContain("lower(username)");
    expect(check.params).toEqual(["link.user"]);
  });

  it("إبطال الرموز: يعطّل الفعّالة غير المستعملة للسجل فقط", async () => {
    const client = makeClient();
    await claimImportedStudent(7, "s1", GOOGLE, EMPTY_PLAN, "new.user");
    const tokens = client.calls.find((c) => c.text.startsWith("UPDATE student_google_link_tokens"))!;
    expect(tokens.text).toContain("expires_at = now()");
    expect(tokens.text).toContain("used_at IS NULL");
    expect(tokens.text).toContain("expires_at > now()");
    expect(tokens.params).toEqual([7, "s1"]);
  });

  it("حفظ الملف: UPDATE واحد بـCASE لا يستبدل غير الفارغ وCOALESCE للسنة", async () => {
    const client = makeClient();
    await claimImportedStudent(7, "s1", GOOGLE, FULL_PLAN, "new.user");
    const updates = client.calls.filter((c) => c.text.startsWith("UPDATE student_profiles"));
    expect(updates).toHaveLength(1);
    const { text, params } = updates[0];
    expect(text).toMatch(/phone = CASE WHEN phone = '' AND \$3::text IS NOT NULL THEN \$3 ELSE phone END/);
    expect(text).toMatch(/parent_phone = CASE WHEN parent_phone = '' AND \$4::text IS NOT NULL THEN \$4 ELSE parent_phone END/);
    expect(text).toMatch(/birth_year = COALESCE\(birth_year, \$5/);
    expect(text).toContain("WHERE halaqah_id = $1 AND student_id = $2");
    expect(text).not.toMatch(/notes|name|active|created_at/);
    expect(params).toEqual([7, "s1", "0500000001", "0500000002", 2012]);
  });

  it("خطة فارغة ⇒ لا UPDATE student_profiles", async () => {
    const client = makeClient();
    await claimImportedStudent(7, "s1", GOOGLE, EMPTY_PLAN, "new.user");
    expect(client.texts().some((x) => x.startsWith("UPDATE student_profiles"))).toBe(false);
    expect(client.texts().at(-1)).toBe("COMMIT");
  });

  it("خطة بسنة فقط ⇒ UPDATE والقيم الأخرى null", async () => {
    const client = makeClient();
    await claimImportedStudent(7, "s1", LINK, { phone: null, parentPhone: null, birthYear: 2011 }, null);
    const update = client.calls.find((c) => c.text.startsWith("UPDATE student_profiles"))!;
    expect(update.params).toEqual([7, "s1", null, null, 2011]);
  });

  it("صفر صفوف من القفل ⇒ ROLLBACK و lost بلا أي كتابة", async () => {
    const client = makeClient((text) => (text.includes("FOR UPDATE") ? { rows: [], rowCount: 0 } : undefined));
    expect(await claimImportedStudent(7, "s1", GOOGLE, FULL_PLAN, "new.user")).toEqual({ status: "lost" });
    const t = client.texts();
    expect(t.some((x) => x.startsWith("ROLLBACK"))).toBe(true);
    expect(t.some((x) => x.startsWith("INSERT") || x.startsWith("UPDATE") || x.startsWith("COMMIT"))).toBe(false);
    expect(client.release).toHaveBeenCalledTimes(1);
  });

  it("وجود حساب/ربط في جملة الفحص ⇒ ROLLBACK و lost بلا إبطال رمز ولا حفظ جوال", async () => {
    const client = makeClient((text) => (text.includes("AS taken") ? { rows: [{ taken: true }] } : undefined));
    expect(await claimImportedStudent(7, "s1", GOOGLE, FULL_PLAN, "new.user")).toEqual({ status: "lost" });
    const t = client.texts();
    expect(t.some((x) => x.startsWith("ROLLBACK"))).toBe(true);
    expect(t.some((x) => x.startsWith("INSERT") || x.startsWith("UPDATE") || x.startsWith("COMMIT"))).toBe(false);
  });

  it("اسم مستخدم مأخوذ ⇒ ROLLBACK و username_taken بلا إدراج", async () => {
    const client = makeClient((text) => (text.includes("lower(link_username)") ? { rows: [{ "?column?": 1 }] } : undefined));
    expect(await claimImportedStudent(7, "s1", LINK, FULL_PLAN, null)).toEqual({ status: "username_taken" });
    const t = client.texts();
    expect(t.some((x) => x.startsWith("ROLLBACK"))).toBe(true);
    expect(t.some((x) => x.startsWith("INSERT") || x.startsWith("UPDATE") || x.startsWith("COMMIT"))).toBe(false);
  });

  it("سباق نادر على فهرس students.username (23505) ⇒ ROLLBACK و username_taken", async () => {
    const client = makeClient((text) => {
      if (text.startsWith("UPDATE students SET username")) {
        throw Object.assign(new Error("duplicate key value violates unique constraint"), { code: "23505" });
      }
      return undefined;
    });
    expect(await claimImportedStudent(7, "s1", GOOGLE, FULL_PLAN, "new.user")).toEqual({ status: "username_taken" });
    expect(client.texts().some((x) => x.startsWith("ROLLBACK"))).toBe(true);
    expect(client.texts().some((x) => x.startsWith("COMMIT"))).toBe(false);
    expect(client.release).toHaveBeenCalledTimes(1);
  });

  it("خطأ في الترانزاكشن ⇒ ROLLBACK ثم رمي، ويُحرَّر الاتصال", async () => {
    const client = makeClient((text) => {
      if (text.startsWith("INSERT INTO student_accounts")) throw new Error("boom");
      return undefined;
    });
    await expect(claimImportedStudent(7, "s1", GOOGLE, FULL_PLAN, "new.user")).rejects.toThrow("boom");
    expect(client.texts().some((x) => x.startsWith("ROLLBACK"))).toBe(true);
    expect(client.texts().some((x) => x.startsWith("COMMIT"))).toBe(false);
    expect(client.release).toHaveBeenCalledTimes(1);
  });
});

describe("saveNewStudentContacts — طالب جديد", () => {
  it("INSERT … ON CONFLICT DO NOTHING بالجوالين والسنة", async () => {
    sqlMock.mockResolvedValue([]);
    await saveNewStudentContacts(7, "s1", FULL_PLAN);
    expect(sqlMock).toHaveBeenCalledTimes(1);
    const text = sqlText(sqlMock.mock.calls[0]);
    expect(text).toContain("INSERT INTO student_profiles (halaqah_id, student_id, phone, parent_phone, birth_year)");
    expect(text).toContain("ON CONFLICT DO NOTHING");
    expect(sqlMock.mock.calls[0].slice(1)).toEqual([7, "s1", "0500000001", "0500000002", 2012]);
  });

  it("الخانة غير المحفوظة تُكتب فارغة ('') لا null (الأعمدة NOT NULL)", async () => {
    sqlMock.mockResolvedValue([]);
    await saveNewStudentContacts(7, "s1", { phone: null, parentPhone: "0500000002", birthYear: null });
    expect(sqlMock.mock.calls[0].slice(1)).toEqual([7, "s1", "", "0500000002", null]);
  });

  it("خطة فارغة ⇒ لا استعلام", async () => {
    await saveNewStudentContacts(7, "s1", EMPTY_PLAN);
    expect(sqlMock).not.toHaveBeenCalled();
  });

  it("يبتلع الأخطاء", async () => {
    sqlMock.mockRejectedValue(new Error("db down"));
    await expect(saveNewStudentContacts(7, "s1", FULL_PLAN)).resolves.toBeUndefined();
  });
});

describe("setNewStudentUsername — Google", () => {
  it("UPDATE students SET username … WHERE username IS NULL", async () => {
    sqlMock.mockResolvedValue([]);
    await setNewStudentUsername(7, "s1", "new.user");
    const text = sqlText(sqlMock.mock.calls[0]);
    expect(text).toContain("UPDATE students SET username =");
    expect(text).toContain("username IS NULL");
    expect(sqlMock.mock.calls[0].slice(1)).toEqual(["new.user", 7, "s1"]);
  });

  it("يبتلع الأخطاء (23505 النادر)", async () => {
    sqlMock.mockRejectedValue(Object.assign(new Error("dup"), { code: "23505" }));
    await expect(setNewStudentUsername(7, "s1", "new.user")).resolves.toBeUndefined();
  });
});

describe("حدّ الحلقة", () => {
  it("halaqahMatchAllowed: يعدّ صفوف ip='h:<id>' خلال ساعة ويقارن بـ60", async () => {
    sqlMock.mockResolvedValue([{ n: "59" }]);
    expect(await halaqahMatchAllowed(7)).toBe(true);
    const text = sqlText(sqlMock.mock.calls[0]);
    expect(text).toContain("FROM invite_attempts");
    expect(text).toContain("created_at > now()");
    expect(sqlMock.mock.calls[0].slice(1)).toEqual(["h:7", 60]);

    sqlMock.mockResolvedValue([{ n: "60" }]);
    expect(await halaqahMatchAllowed(7)).toBe(false);
    sqlMock.mockResolvedValue([{ n: 0 }]);
    expect(await halaqahMatchAllowed(7)).toBe(true);
  });

  it("recordHalaqahMatchAttempt: صف ip='h:<id>' و endpoint='invite-match'", async () => {
    sqlMock.mockResolvedValue([]);
    await recordHalaqahMatchAttempt(7);
    const text = sqlText(sqlMock.mock.calls[0]);
    expect(text).toContain("INSERT INTO invite_attempts (ip, endpoint)");
    expect(text).toContain("'invite-match'");
    expect(sqlMock.mock.calls[0].slice(1)).toEqual(["h:7"]);
  });
});

describe("usernameInUse", () => {
  it("مقارنة lower() على الجدولين", async () => {
    sqlMock.mockResolvedValue([{ one: 1 }]);
    expect(await usernameInUse("Some.User")).toBe(true);
    const text = sqlText(sqlMock.mock.calls[0]);
    expect(text).toContain("lower(link_username) = lower(");
    expect(text).toContain("FROM student_links");
    expect(text).toContain("lower(username) = lower(");
    expect(text).toContain("FROM students");
    sqlMock.mockResolvedValue([]);
    expect(await usernameInUse("free.name")).toBe(false);
  });
});

describe("listLoginAccountIds", () => {
  it("معرّفات من لهم دخول (username أو حساب أو ربط) غير المحذوفين في الحلقة", async () => {
    sqlMock.mockResolvedValue([{ id: "a" }, { id: "b" }]);
    expect(await listLoginAccountIds(7)).toEqual(["a", "b"]);
    const text = sqlText(sqlMock.mock.calls[0]);
    expect(text).toContain("deleted_at IS NULL");
    expect(text).toContain("username IS NOT NULL");
    expect(text).toContain("student_accounts");
    expect(text).toContain("student_links");
    expect(sqlMock.mock.calls[0].slice(1)).toEqual([7]);
  });
});

describe("US5 — سباق طلبين على السجل نفسه (T042، FR-007/FR-008)", () => {
  /** قاعدة وهمية مشتركة بين اتصالين: الإدراج المثبَّت يراه فحص الاتصال الثاني (READ COMMITTED) */
  function sharedDb() {
    const state = { accounts: 0, commits: 0, rollbacks: 0, tokenUpdates: 0, profileUpdates: 0 };
    const calls: { text: string }[][] = [];
    connectMock.mockImplementation(async () => {
      const mine: { text: string }[] = [];
      calls.push(mine);
      return {
        release: vi.fn(),
        query: vi.fn(async (raw: string) => {
          const text = norm(raw);
          mine.push({ text });
          if (text.includes("FOR UPDATE")) return { rows: [{ name: "طالب اختباري", active: true }], rowCount: 1 };
          if (text.includes("AS taken")) return { rows: [{ taken: state.accounts > 0 }], rowCount: 1 };
          if (text.startsWith("INSERT INTO student_accounts") || text.startsWith("INSERT INTO student_links")) state.accounts += 1;
          if (text.startsWith("UPDATE student_google_link_tokens")) state.tokenUpdates += 1;
          if (text.startsWith("UPDATE student_profiles")) state.profileUpdates += 1;
          if (text.startsWith("COMMIT")) state.commits += 1;
          if (text.startsWith("ROLLBACK")) state.rollbacks += 1;
          return { rows: [], rowCount: 0 };
        }),
      };
    });
    return { state, calls };
  }

  it("الأول ينجح والثاني يجد الحساب في جملة الفحص ⇒ lost بلا إدراج", async () => {
    const { state, calls } = sharedDb();
    const first = await claimImportedStudent(7, "s1", GOOGLE, FULL_PLAN, "first.user");
    const second = await claimImportedStudent(7, "s1", { ...GOOGLE, providerSubject: "sub-999" }, FULL_PLAN, "second.user");
    expect(first).toEqual({ status: "claimed" });
    expect(second).toEqual({ status: "lost" });
    expect(state.accounts).toBe(1);
    expect(state.commits).toBe(1);
    expect(state.rollbacks).toBe(1);
    // لا إبطال رمز ولا كتابة جوال في الاتصال الخاسر
    const loser = calls[1].map((c) => c.text);
    expect(loser.some((x) => x.startsWith("UPDATE student_google_link_tokens") || x.startsWith("UPDATE student_profiles"))).toBe(false);
    expect(state.tokenUpdates).toBe(1);
    expect(state.profileUpdates).toBe(1);
  });

  it("جملة الفحص منفصلة عن FOR UPDATE وتأتي بعدها، وROLLBACK عند الخسارة آخر استدعاء", async () => {
    const { calls } = sharedDb();
    await claimImportedStudent(7, "s1", LINK, FULL_PLAN, null);
    await claimImportedStudent(7, "s1", { kind: "link", linkUsername: "other.user" }, FULL_PLAN, null);
    const loser = calls[1].map((c) => c.text);
    const lock = loser.findIndex((x) => x.includes("FOR UPDATE"));
    const check = loser.findIndex((x) => x.includes("AS taken"));
    expect(lock).toBeGreaterThanOrEqual(0);
    expect(check).toBeGreaterThan(lock);
    expect(loser[lock]).not.toContain("EXISTS");
    expect(loser.at(-1)).toBe("ROLLBACK");
  });
});

describe("US5 — حراسة نصّ SQL (T043، FR-018/FR-024)", () => {
  it("استعلام المرشّحين وإعادة الفحص يستبعدان المحذوف واسم المستخدم وحساب Google وربط tasjeel، بلا active ولا رموز", async () => {
    sqlMock.mockResolvedValue([]);
    await loadMatchCandidates(7);
    const candidates = sqlText(sqlMock.mock.calls[0]);
    const client = makeClient();
    await claimImportedStudent(7, "s1", GOOGLE, EMPTY_PLAN, "new.user");
    const lock = client.calls.find((c) => c.text.includes("FOR UPDATE"))!.text;
    const recheck = client.calls.find((c) => c.text.includes("AS taken"))!.text;

    // المرشّحون: الشروط الأربعة
    expect(candidates).toContain("deleted_at IS NULL");
    expect(candidates).toContain("username IS NULL");
    expect(candidates).toContain("student_accounts");
    expect(candidates).toContain("student_links");
    // القفل يغطي المحذوف واسم المستخدم، وإعادة الفحص تغطي الحساب والربط
    expect(lock).toContain("deleted_at IS NULL");
    expect(lock).toContain("username IS NULL");
    expect(recheck).toContain("student_accounts");
    expect(recheck).toContain("student_links");
    for (const text of [candidates, lock, recheck]) {
      expect(text).not.toMatch(/\bactive\s*=|AND\s+(s\.)?active\b/i);
      expect(text).not.toContain("student_google_link_tokens");
      expect(text).not.toMatch(/token/i);
    }
  });

  it("UPDATE students الوحيد في الربط هو SET username بشرط username IS NULL، ولا INSERT INTO student_profiles", async () => {
    for (const [attach, name] of [[GOOGLE, "new.user"], [LINK, null]] as const) {
      const client = makeClient();
      await claimImportedStudent(7, "s1", attach, FULL_PLAN, name);
      const texts = client.texts();
      const studentUpdates = texts.filter((x) => /^UPDATE students\b/.test(x));
      for (const u of studentUpdates) {
        expect(u).toMatch(/^UPDATE students SET username = \$3 /);
        expect(u).toContain("username IS NULL");
      }
      expect(texts.some((x) => x.includes("INSERT INTO student_profiles"))).toBe(false);
    }
  });

  it("UPDATE student_profiles محصور بـphone/parent_phone/birth_year بشروط لا تستبدل غير الفارغ", async () => {
    const client = makeClient();
    await claimImportedStudent(7, "s1", GOOGLE, FULL_PLAN, "new.user");
    const update = client.texts().find((x) => x.startsWith("UPDATE student_profiles"))!;
    const setClause = update.slice(update.indexOf("SET") + 3, update.indexOf("WHERE"));
    const assigned = [...setClause.matchAll(/(?:^|,)\s*(\w+)\s*=/g)].map((m) => m[1]).sort();
    expect(assigned).toEqual(["birth_year", "parent_phone", "phone"]);
    expect(update).toMatch(/phone = CASE WHEN phone = '' AND/);
    expect(update).toMatch(/parent_phone = CASE WHEN parent_phone = '' AND/);
    expect(update).toMatch(/birth_year = COALESCE\(birth_year,/);
  });
});
