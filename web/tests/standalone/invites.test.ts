import { beforeEach, describe, expect, it, vi } from "vitest";
import { fakePool } from "@/lib/team/tx-test-utils";

/*
  009 US11 (T099، FR-101–FR-104، SC-027): لكل حلقة رمز دعوة واحد للطلاب ورمز واحد للمعلّمين؛ تجديد أحدهما يوقف القديم
  فوراً دون المساس بالآخر؛ المعلّم (غير المشرف) لا يرى رمز المعلّمين؛ والانضمام برمز المعلّمين يُنشئ معلّماً
  (assistant) بمجموعة التدريس الافتراضية (بلا صفوف تجاوزات). دوال lib/db الحقيقية فوق جدول halaqahs مُحاكى بالذاكرة.
*/

type Row = { invite_code: string | null; teacher_invite_code: string | null };
const world = vi.hoisted(() => ({ halaqahs: new Map<number, { invite_code: string | null; teacher_invite_code: string | null }>(), pool: null as unknown }));

const norm = (strings: TemplateStringsArray) => strings.join("?").replace(/\s+/g, " ").trim();

async function fakeSql(strings: TemplateStringsArray, ...v: unknown[]): Promise<Record<string, unknown>[]> {
  const t = norm(strings);
  const row = (id: unknown): Row | undefined => world.halaqahs.get(Number(id));
  if (t.startsWith("SELECT invite_code FROM halaqahs WHERE id")) return [{ invite_code: row(v[0])?.invite_code ?? null }];
  if (t.startsWith("SELECT teacher_invite_code FROM halaqahs WHERE id")) return [{ teacher_invite_code: row(v[0])?.teacher_invite_code ?? null }];
  if (t.startsWith("UPDATE halaqahs SET invite_code") && t.includes("AND invite_code IS NULL")) {
    const r = row(v[1]);
    if (r && r.invite_code === null) r.invite_code = v[0] as string;
    return [];
  }
  if (t.startsWith("UPDATE halaqahs SET teacher_invite_code") && t.includes("AND teacher_invite_code IS NULL")) {
    const r = row(v[1]);
    if (r && r.teacher_invite_code === null) r.teacher_invite_code = v[0] as string;
    return [];
  }
  if (t.startsWith("UPDATE halaqahs SET invite_code")) {
    const r = row(v[1]);
    if (r) r.invite_code = v[0] as string;
    return [];
  }
  if (t.startsWith("UPDATE halaqahs SET teacher_invite_code")) {
    const r = row(v[1]);
    if (r) r.teacher_invite_code = v[0] as string;
    return [];
  }
  if (t.includes("WHERE h.invite_code =")) {
    const hit = [...world.halaqahs.entries()].find(([, r]) => r.invite_code === v[0]);
    return hit ? [{ id: hit[0], halaqah_name: "حلقة أ", teacher_names: "" }] : [];
  }
  if (t.startsWith("SELECT id FROM halaqahs WHERE teacher_invite_code")) {
    const hit = [...world.halaqahs.entries()].find(([, r]) => r.teacher_invite_code === v[0]);
    return hit ? [{ id: hit[0] }] : [];
  }
  return [];
}

vi.mock("@netlify/database", () => ({
  // lib/db يخزّن النتيجة بعد أول نداء، فنمرّر وكيلاً ثابتاً يقرأ الـpool الحالي عند الاتصال
  getDatabase: () => ({
    pool: { connect: (...args: unknown[]) => (world.pool as { connect: (...a: unknown[]) => unknown }).connect(...args) },
    sql: fakeSql,
  }),
}));

const authMocks = vi.hoisted(() => ({ currentTeacher: vi.fn() }));
vi.mock("@/lib/auth", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/auth")>()),
  currentTeacher: authMocks.currentTeacher,
}));
vi.mock("@/lib/team/authz", async () => (await import("@/lib/team/authz.test-utils")).authzModuleMock());

const dbLib = await import("@/lib/db");
const { mockAuthz } = await import("@/lib/team/authz.test-utils");
const colleagueGET = (await import("@/app/api/teacher/invite-colleague/route")).GET;
const rotateStudents = (await import("@/app/api/teacher/invite/rotate/route")).POST;
const rotateTeachers = (await import("@/app/api/teacher/invite-colleague/rotate/route")).POST;

const SUPERVISOR = { id: 1, halaqahId: 7, role: "supervisor" };
const ASSISTANT = { id: 2, halaqahId: 7, role: "assistant" };

beforeEach(() => {
  vi.clearAllMocks();
  mockAuthz();
  world.halaqahs.clear();
  world.halaqahs.set(7, { invite_code: null, teacher_invite_code: null });
  world.halaqahs.set(8, { invite_code: null, teacher_invite_code: null });
});

describe("رمز واحد لكل نوع (FR-101)", () => {
  it("يُولَّد مرة واحدة ويبقى ثابتاً، ورمز الطلاب غير رمز المعلّمين", async () => {
    const student = await dbLib.halaqahInviteCode(7);
    const teacher = await dbLib.halaqahTeacherInviteCode(7);
    expect(student).toMatch(/^[0-9a-f]{10}$/);
    expect(teacher).toMatch(/^[0-9a-f]{10}$/);
    expect(student).not.toBe(teacher);
    expect(await dbLib.halaqahInviteCode(7)).toBe(student);
    expect(await dbLib.halaqahTeacherInviteCode(7)).toBe(teacher);
  });

  it("لكل حلقة رموزها الخاصة", async () => {
    expect(await dbLib.halaqahInviteCode(7)).not.toBe(await dbLib.halaqahInviteCode(8));
    expect(await dbLib.halaqahTeacherInviteCode(7)).not.toBe(await dbLib.halaqahTeacherInviteCode(8));
  });
});

describe("التجديد يوقف القديم فوراً ولا يمسّ النوع الآخر (FR-101)", () => {
  it("تجديد رمز الطلاب: القديم لا يجد الحلقة والجديد يجدها، ورمز المعلّمين كما هو", async () => {
    const oldStudent = await dbLib.halaqahInviteCode(7);
    const teacher = await dbLib.halaqahTeacherInviteCode(7);
    expect(await dbLib.findHalaqahByInviteCode(oldStudent)).toMatchObject({ id: 7 });

    authMocks.currentTeacher.mockResolvedValue(SUPERVISOR);
    const res = await rotateStudents(new Request("http://localhost/api/teacher/invite/rotate", { method: "POST" }));
    expect(res.status).toBe(200);
    const { code } = (await res.json()) as { code: string };

    expect(code).not.toBe(oldStudent);
    expect(await dbLib.findHalaqahByInviteCode(oldStudent)).toBeNull();
    expect(await dbLib.findHalaqahByInviteCode(code)).toMatchObject({ id: 7 });
    expect(await dbLib.halaqahTeacherInviteCode(7)).toBe(teacher);
  });

  it("تجديد رمز المعلّمين: الانضمام بالقديم يُرفض (null بلا ترانزاكشن) ورمز الطلاب كما هو", async () => {
    const student = await dbLib.halaqahInviteCode(7);
    const oldTeacher = await dbLib.halaqahTeacherInviteCode(7);

    authMocks.currentTeacher.mockResolvedValue(SUPERVISOR);
    const res = await rotateTeachers();
    expect(res.status).toBe(200);
    const { inviteCode } = (await res.json()) as { inviteCode: string };
    expect(inviteCode).not.toBe(oldTeacher);

    const fake = fakePool(() => undefined);
    world.pool = fake.pool;
    expect(await dbLib.joinHalaqahAsAssistant(oldTeacher, "t@example.com", "hash")).toBeNull();
    expect(fake.pool.connect).not.toHaveBeenCalled();
    expect(await dbLib.halaqahInviteCode(7)).toBe(student);
  });

  it("المعلّم (غير المشرف) لا يجدّد أياً من الرابطين", async () => {
    authMocks.currentTeacher.mockResolvedValue(ASSISTANT);
    const a = await rotateStudents(new Request("http://localhost/api/teacher/invite/rotate", { method: "POST" }));
    const b = await rotateTeachers();
    expect(a.status).toBe(403);
    expect(b.status).toBe(403);
  });
});

describe("رابط المعلّمين للمشرف وحده (FR-103)", () => {
  const req = () => new Request("http://localhost/api/teacher/invite-colleague");

  it("المعلّم يرى قائمة الفريق بلا الرمز ولا الرابط ولا يُولَّد له رمز", async () => {
    authMocks.currentTeacher.mockResolvedValue(ASSISTANT);
    const res = await colleagueGET(req());
    const body = (await res.json()) as { code: unknown; link: unknown };
    expect(res.status).toBe(200);
    expect(body.code).toBeNull();
    expect(body.link).toBeNull();
    expect(world.halaqahs.get(7)?.teacher_invite_code).toBeNull();
  });

  it("المشرف يرى الرمز والرابط", async () => {
    authMocks.currentTeacher.mockResolvedValue(SUPERVISOR);
    const body = (await (await colleagueGET(req())).json()) as { code: string; link: string };
    expect(body.code).toMatch(/^[0-9a-f]{10}$/);
    expect(body.link).toBe(`http://localhost/?join=${body.code}`);
  });
});

describe("الانضمام برابط المعلّمين ⇒ معلّم بالمجموعة الافتراضية (FR-102، SC-027)", () => {
  it("يُنشأ assistant بلا أي صف في halaqah_permission_grants (المجموعة الافتراضية تُحسب من السجل)", async () => {
    const code = await dbLib.halaqahTeacherInviteCode(7);
    const fake = fakePool((text) => {
      if (text.startsWith("INSERT INTO teachers")) return { rows: [{ id: 21 }] };
      if (text.startsWith("INSERT INTO users")) return { rows: [{ id: 5 }] };
      return undefined;
    });
    world.pool = fake.pool;

    expect(await dbLib.joinHalaqahAsAssistant(code, "teacher-a@example.com", "hash", true, "معلّم أ")).toBe(21);
    const insert = fake.calls.find((c) => c.text.startsWith("INSERT INTO teachers"));
    expect(insert?.text).toContain("'assistant'");
    expect(insert?.params[2]).toBe(7);
    expect(insert?.text).not.toContain("'supervisor'");
    expect(fake.calls.some((c) => c.text.includes("halaqah_permission_grants"))).toBe(false);
  });
});

describe("تسجيل الطالب برابط الدعوة بلا تغيير (FR-104)", () => {
  it("رمز الطلاب يُبحث بصيغته الموحَّدة (حروف صغيرة وبلا مسافات طرفية)", async () => {
    const code = await dbLib.halaqahInviteCode(7);
    expect(await dbLib.findHalaqahByInviteCode(`  ${code.toUpperCase()} `)).toMatchObject({ id: 7 });
    expect(await dbLib.findHalaqahByInviteCode("0000000000")).toBeNull();
  });
});
