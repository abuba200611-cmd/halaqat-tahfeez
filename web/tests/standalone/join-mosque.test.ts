import { beforeEach, describe, expect, it, vi } from "vitest";

/*
  009 US6 (T170، FR-047–049، FR-070، FR-079، SC-006): انضمام حلقة مستقلة لجامع، بلا قاعدة بيانات حقيقية.
  الدوال الحقيقية: joinHalaqahToMosqueByCode (lib/mosque/db) + الحلّال والحارس (halaqah-access-db، team/authz)
  + قائمة المزيد (teacher-nav) فوق قاعدة وهمية في الذاكرة. كل جملة SQL تُسجَّل لإثبات أن الانضمام لا يكتب
  إلا في halaqahs (لا حذف ولا مساس بالصلاحيات ولا الأوراد ولا العرفاء). أسماء وهمية فقط.
*/

type HalaqahRow = { mosqueId: number | null; standaloneOrigin: boolean };
type FeatureRow = { enabled: boolean; config: unknown };
type Grant = { halaqahId: number; kind: "teacher" | "student"; subjectId: string; key: string; granted: boolean };

const world = vi.hoisted(() => ({
  halaqahs: new Map<number, HalaqahRow>(),
  halaqahFeatures: new Map<string, FeatureRow>(),
  mosqueFeatures: new Map<string, boolean>(),
  grants: [] as Grant[],
  wardLogHalaqahs: new Set<number>(),
  teamEvents: new Set<number>(),
  supervisors: new Map<number, number[]>(), // halaqahId ← معرّفات المشرفين
  personalWardRows: new Map<number, number>(), // halaqahId ← عدد أسطر teacher_ward_logs
  statements: [] as string[],
}));

function halaqahHadStandaloneActivity(halaqahId: number): boolean {
  return (
    world.wardLogHalaqahs.has(halaqahId) ||
    world.grants.some((g) => g.halaqahId === halaqahId) ||
    [...world.halaqahFeatures.keys()].some((k) => k.startsWith(`${halaqahId}:`)) ||
    world.teamEvents.has(halaqahId) ||
    (world.personalWardRows.get(halaqahId) ?? 0) > 0
  );
}
const MOSQUE_CODE = "JOIN-CODE-A";
const fkey = (halaqahId: number, key: string) => `${halaqahId}:${key}`;

function sqlText(strings: TemplateStringsArray): string {
  return strings.join("?").replace(/\s+/g, " ").trim();
}

vi.mock("@/lib/identity", () => ({ ensureMosqueAdminIdentity: async () => {}, syncMosqueAdminUserHandle: async () => {} }));
vi.mock("@/lib/db", () => ({
  sessionSecret: async () => "test-secret",
  db: () => ({
    pool: {
      query: async (text: string, params: unknown[]) => {
        world.statements.push(text.replace(/\s+/g, " ").trim());
        const [halaqahId, studentId, key] = params as [number, string, string];
        const row = world.grants.find(
          (g) => g.halaqahId === halaqahId && g.kind === "student" && g.subjectId === studentId && g.key === key,
        );
        return { rows: row ? [{ granted: row.granted }] : [] };
      },
    },
    sql: async (strings: TemplateStringsArray, ...v: unknown[]) => {
      const text = sqlText(strings);
      world.statements.push(text);

      if (text.startsWith("SELECT id, name, city, created_at FROM mosques WHERE teacher_join_code")) {
        return v[0] === MOSQUE_CODE ? [{ id: 5, name: "جامع تجريبي", city: "مدينة", created_at: "2026-01-01" }] : [];
      }
      if (text.startsWith("SELECT enabled FROM mosque_features WHERE mosque_id")) {
        const enabled = world.mosqueFeatures.get(`${v[0]}:${v[1]}`);
        return enabled === undefined ? [] : [{ enabled }];
      }
      if (text.startsWith("UPDATE halaqahs SET mosque_id")) {
        const mosqueId = v[0] as number;
        const halaqahId = v[v.length - 1] as number;
        const row = world.halaqahs.get(halaqahId);
        if (!row || row.mosqueId !== null) return [];
        row.mosqueId = mosqueId;
        row.standaloneOrigin = halaqahHadStandaloneActivity(halaqahId);
        return [{ id: halaqahId }];
      }
      if (text.startsWith("SELECT mosque_id FROM halaqahs")) {
        const row = world.halaqahs.get(v[0] as number);
        return row ? [{ mosque_id: row.mosqueId }] : [];
      }
      if (text.includes("FROM halaqahs h LEFT JOIN halaqah_features f")) {
        const [onlyKey, , halaqahId] = v as [string | null, string | null, number];
        const h = world.halaqahs.get(halaqahId);
        if (!h) return [];
        const base = { mosque_id: h.mosqueId, standalone_origin: h.standaloneOrigin };
        const rows = [...world.halaqahFeatures]
          .filter(([k]) => k.startsWith(`${halaqahId}:`))
          .map(([k, row]) => ({ ...base, feature_key: k.split(":")[1], enabled: row.enabled }))
          .filter((row) => onlyKey === null || row.feature_key === onlyKey);
        return rows.length > 0 ? rows : [{ ...base, feature_key: null, enabled: null }];
      }
      if (text.startsWith("SELECT feature_key, enabled FROM mosque_features WHERE mosque_id")) {
        return [...world.mosqueFeatures]
          .filter(([k]) => k.startsWith(`${v[0]}:`))
          .map(([k, enabled]) => ({ feature_key: k.split(":")[1], enabled }));
      }
      if (text.startsWith("SELECT permission_key, granted FROM halaqah_permission_grants")) {
        const [halaqahId, kind, subjectId] = v as [number, string, string];
        return world.grants
          .filter((g) => g.halaqahId === halaqahId && g.kind === kind && g.subjectId === subjectId)
          .map((g) => ({ permission_key: g.key, granted: g.granted }));
      }
      return [];
    },
  }),
}));

const { joinHalaqahToMosqueByCode } = await import("@/lib/mosque/db");
const { resolveHalaqahFeature, getHalaqahFeatureStates, loadHalaqahScope } = await import("@/lib/halaqah-access-db");
const { loadTeacherAccess, requireFeature, requirePermission, requireSupervisorAction, requireStudentPermission } = await import(
  "@/lib/team/authz"
);
const { MORE_GROUPS } = await import("@/lib/teacher-nav");
const { permissionScoped, roleLabelAr } = await import("@/lib/halaqah-scope");

/** 7: مستقلة تنضمّ. 8: مستقلة أخرى. 9: جامع أصلية بالجامع نفسه. 10: جامع أصلية بجامع آخر. */
const SUPERVISOR_7 = { id: 1, halaqahId: 7, role: "supervisor" as const, teacherName: "مشرف أ" };
const ASSISTANT_7 = { id: 2, halaqahId: 7, role: "assistant" as const, teacherName: "معلّم أ" };
const ASSISTANT_9 = { id: 20, halaqahId: 9, role: "assistant" as const, teacherName: "معلّم ب" };
const asTeacher = (t: object) => ({ ...t }) as never; // كائن جديد لكل «طلب»: لا تخزين عبر الطلبات

const counters = () => ({
  grants: world.grants.length,
  halaqahFeatures: world.halaqahFeatures.size,
  supervisors: [...world.supervisors].map(([h, ids]) => [h, [...ids]]),
  personalWards: [...world.personalWardRows],
});

const writes = () => world.statements.filter((s) => /^(INSERT|UPDATE|DELETE|TRUNCATE|ALTER|DROP)/i.test(s));

beforeEach(() => {
  world.halaqahs.clear();
  world.halaqahFeatures.clear();
  world.mosqueFeatures.clear();
  world.grants.length = 0;
  world.supervisors.clear();
  world.personalWardRows.clear();
  world.wardLogHalaqahs.clear();
  world.teamEvents.clear();
  world.statements.length = 0;

  world.halaqahs.set(7, { mosqueId: null, standaloneOrigin: false });
  world.halaqahs.set(8, { mosqueId: null, standaloneOrigin: false });
  world.halaqahs.set(9, { mosqueId: 5, standaloneOrigin: false });
  world.halaqahs.set(10, { mosqueId: 6, standaloneOrigin: false });
  world.supervisors.set(7, [1, 3, 4]);
  world.supervisors.set(9, [20]);
  world.personalWardRows.set(7, 12);
  world.personalWardRows.set(9, 3);
  world.wardLogHalaqahs.add(7);
  world.halaqahs.set(12, { mosqueId: null, standaloneOrigin: false });

  // حلقة 7: ميزتان معطّلتان بصفوف حلقة، وإعداد مخزَّن، وصلاحيات معلّم وعريف
  world.halaqahFeatures.set(fkey(7, "discipline"), { enabled: false, config: { absence: { enabled: true } } });
  world.halaqahFeatures.set(fkey(7, "honor_board"), { enabled: true, config: {} });
  world.grants.push(
    { halaqahId: 7, kind: "teacher", subjectId: "2", key: "exams.manage", granted: true },
    { halaqahId: 7, kind: "teacher", subjectId: "2", key: "wards.review", granted: false },
    { halaqahId: 7, kind: "student", subjectId: "s1", key: "attendance.record", granted: true },
    { halaqahId: 8, kind: "teacher", subjectId: "9", key: "exams.manage", granted: true },
  );
  world.halaqahFeatures.set(fkey(8, "discipline"), { enabled: false, config: {} });
});

describe("قبل الانضمام: حلقة مستقلة", () => {
  it("المميزات من halaqah_features وفريقها بصلاحيات فردية", async () => {
    expect(await resolveHalaqahFeature(7, "discipline")).toBe(false);
    expect(await resolveHalaqahFeature(7, "honor_board")).toBe(true);
    const access = await loadTeacherAccess(asTeacher(ASSISTANT_7));
    expect(access.scoped).toBe(true);
    expect(access.permissions["exams.manage"]).toBe(true); // ميزة exams جاهزة فتُفعَّل افتراضياً (لا صف = مفعّلة)
  });
});

describe("الانضمام (FR-047–049، SC-006)", () => {
  it("رمز صحيح ⇒ ينضم ويضبط standalone_origin، والجملة الوحيدة المكتوبة UPDATE halaqahs", async () => {
    const result = await joinHalaqahToMosqueByCode(7, MOSQUE_CODE);
    expect(result).toEqual({ ok: true, alreadyJoined: false, mosqueName: "جامع تجريبي" });
    expect(world.halaqahs.get(7)).toEqual({ mosqueId: 5, standaloneOrigin: true });

    const w = writes();
    expect(w).toHaveLength(1);
    expect(w[0]).toContain("UPDATE halaqahs SET mosque_id = ?");
    expect(w[0]).toContain("standalone_origin = (");
    expect(w[0]).toContain("ward_logs");
  });

  it("حلقة جديدة بلا نشاط ⇒ standalone_origin=false وتتصرّف كحلقة جامع أصلية للصلاحيات", async () => {
    const result = await joinHalaqahToMosqueByCode(12, MOSQUE_CODE);
    expect(result).toMatchObject({ ok: true });
    expect(world.halaqahs.get(12)).toEqual({ mosqueId: 5, standaloneOrigin: false });
    const scope = await loadHalaqahScope(12);
    expect(permissionScoped(scope!)).toBe(false);
    expect(await resolveHalaqahFeature(12, "knights")).toBe(false);
  });

  it("لا يحذف شيئاً: العدّادات (صلاحيات، ميزات حلقة، مشرفون، أوراد شخصية) متطابقة قبل وبعد", async () => {
    const before = counters();
    await joinHalaqahToMosqueByCode(7, MOSQUE_CODE);
    expect(counters()).toEqual(before);
    expect(writes().some((s) => /^(DELETE|TRUNCATE|ALTER|DROP)/i.test(s))).toBe(false);
    expect(world.supervisors.get(7)).toEqual([1, 3, 4]); // FR-079: المشرفون الثلاثة كما هم
  });

  it("المميزات تتحول للجامع: إعداد الجامع يحكم، وصفوف الحلقة تبقى مخزّنة بلا أثر", async () => {
    await joinHalaqahToMosqueByCode(7, MOSQUE_CODE);

    // discipline: معطّلة بصف الحلقة، لكن الجامع يفعّلها ⇒ مفعّلة (الجامع يتولّى)
    world.mosqueFeatures.set("5:discipline", true);
    expect(await resolveHalaqahFeature(7, "discipline")).toBe(true);
    // honor_board: مفعّلة بصف الحلقة، الجامع يعطّلها ⇒ معطّلة
    world.mosqueFeatures.set("5:honor_board", false);
    expect(await resolveHalaqahFeature(7, "honor_board")).toBe(false);

    // الصفوف والإعداد المخزَّن لم تُمسّ (تعود لو غادرت/تغيّر الإعداد)
    expect(world.halaqahFeatures.get(fkey(7, "discipline"))).toEqual({
      enabled: false,
      config: { absence: { enabled: true } },
    });
    const states = await getHalaqahFeatureStates(7);
    expect(states.discipline).toBe(true);
    expect(states.honor_board).toBe(false);
  });

  it("الحارس بعد الانضمام يتبع الجامع، وميزة تعطّلها الجامع ⇒ 403", async () => {
    await joinHalaqahToMosqueByCode(7, MOSQUE_CODE);
    world.mosqueFeatures.set("5:discipline", false);
    const denied = await requireFeature(7, "discipline");
    expect(denied?.status).toBe(403);
    expect((await denied?.json())?.code).toBe("FEATURE_DISABLED");
    world.mosqueFeatures.set("5:discipline", true);
    expect(await requireFeature(7, "discipline")).toBeNull();
  });

  it("ميزات الحلقة المستقلة فقط (knights) تبقى متاحة لحلقة «بدأت مستقلة» ومحجوبة عن حلقة الجامع الأصلية", async () => {
    await joinHalaqahToMosqueByCode(7, MOSQUE_CODE);
    expect(await resolveHalaqahFeature(7, "knights")).toBe(true);
    expect(await resolveHalaqahFeature(9, "knights")).toBe(false);
  });

  it("شاشة المميزات تختفي من قائمة المزيد، وفريق الحلقة يبقى (للمشرف)", async () => {
    const hrefsFor = (hasMosque: boolean) => {
      const access = {
        permissionScoped: true,
        role: "supervisor" as const,
        features: {},
        permissions: {},
      };
      return MORE_GROUPS({ stage: null, hasMosque, queueReady: false, access }).flatMap((g) => g.items.map((i) => i.href));
    };
    const before = hrefsFor(false);
    expect(before).toContain("/features");
    expect(before).toContain("/team");

    await joinHalaqahToMosqueByCode(7, MOSQUE_CODE);
    const scope = await loadHalaqahScope(7);
    expect(scope).toEqual({ mosqueId: 5, standaloneOrigin: true });
    expect(permissionScoped(scope!)).toBe(true);

    const after = hrefsFor(scope!.mosqueId !== null);
    expect(after).not.toContain("/features");
    expect(after).toContain("/team");
  });
});

describe("ما يبقى (FR-049، FR-070، FR-079)", () => {
  it("صلاحيات المعلّم الفردية سارية، وعدم منحها ما زال يرفض", async () => {
    await joinHalaqahToMosqueByCode(7, MOSQUE_CODE);
    world.mosqueFeatures.set("5:exams", true);

    const access = await loadTeacherAccess(asTeacher(ASSISTANT_7));
    expect(access.scoped).toBe(true);
    expect(access.permissions["exams.manage"]).toBe(true); // تجاوز ممنوح يبقى
    expect(access.permissions["wards.review"]).toBe(false); // تجاوز مسحوب يبقى
    expect(await requirePermission(asTeacher(ASSISTANT_7), "exams.manage")).toBeNull();
    expect((await requirePermission(asTeacher(ASSISTANT_7), "wards.review"))?.status).toBe(403);
  });

  it("صلاحية تتطلب ميزة عطّلها الجامع تبقى مخزّنة بلا أثر، وتعود بالتفعيل", async () => {
    await joinHalaqahToMosqueByCode(7, MOSQUE_CODE);
    world.mosqueFeatures.set("5:exams", false);
    const off = await loadTeacherAccess(asTeacher(ASSISTANT_7));
    expect(off.permissions["exams.manage"]).toBe(false);
    expect(world.grants.some((g) => g.halaqahId === 7 && g.subjectId === "2" && g.key === "exams.manage")).toBe(true);

    world.mosqueFeatures.set("5:exams", true);
    expect((await loadTeacherAccess(asTeacher(ASSISTANT_7))).permissions["exams.manage"]).toBe(true);
  });

  it("المشرف يبقى مشرفاً: الإجراءات الخاصة به ما زالت تُفرض على المعلّم، والتسميات «مشرف/معلّم» تبقى", async () => {
    await joinHalaqahToMosqueByCode(7, MOSQUE_CODE);
    expect(await requireSupervisorAction(asTeacher(SUPERVISOR_7), "team.permissions")).toBeNull();
    expect((await requireSupervisorAction(asTeacher(ASSISTANT_7), "team.permissions"))?.status).toBe(403);
    expect(roleLabelAr("assistant", true)).toBe("معلّم");
  });

  it("صلاحية العريف (طالب) سارية بعد الانضمام", async () => {
    await joinHalaqahToMosqueByCode(7, MOSQUE_CODE);
    const student = { id: "s1", teacherId: 7 } as never;
    expect(await requireStudentPermission(student, "attendance.record")).toBeNull();
    const other = { id: "s2", teacherId: 7 } as never;
    expect((await requireStudentPermission(other, "attendance.record"))?.status).toBe(403);
  });
});

describe("حلقات أخرى لا تتغير (FR-001، FR-049)", () => {
  it("حلقة مستقلة ثانية وحلقة جامع أصلية بالجامع نفسه وبجامع آخر: لا تغيّر في النطاق ولا الصلاحيات", async () => {
    const scopeBefore = await Promise.all([8, 9, 10].map((id) => loadHalaqahScope(id)));
    await joinHalaqahToMosqueByCode(7, MOSQUE_CODE);
    const scopeAfter = await Promise.all([8, 9, 10].map((id) => loadHalaqahScope(id)));
    expect(scopeAfter).toEqual(scopeBefore);
    expect(scopeAfter).toEqual([
      { mosqueId: null, standaloneOrigin: false },
      { mosqueId: 5, standaloneOrigin: false },
      { mosqueId: 6, standaloneOrigin: false },
    ]);

    // المستقلة الأخرى ما زالت على halaqah_features
    expect(await resolveHalaqahFeature(8, "discipline")).toBe(false);
    // حلقة الجامع الأصلية: بلا تصفية ولا صلاحيات فردية
    const access = await loadTeacherAccess(asTeacher(ASSISTANT_9));
    expect(access).toEqual({ scoped: false, isSupervisor: false, permissions: {}, features: {} });
    expect(world.supervisors.get(9)).toEqual([20]);
    expect(world.personalWardRows.get(9)).toBe(3);
  });
});

describe("حالات حدّية", () => {
  it("رمز خاطئ ⇒ invalid بلا أي كتابة", async () => {
    expect(await joinHalaqahToMosqueByCode(7, "WRONG")).toEqual({ ok: false, reason: "invalid" });
    expect(writes()).toHaveLength(0);
    expect(world.halaqahs.get(7)).toEqual({ mosqueId: null, standaloneOrigin: false });
  });

  it("ميزة «الحلقات» معطّلة عند الجامع ⇒ disabled بلا كتابة", async () => {
    world.mosqueFeatures.set("5:halaqat", false);
    expect(await joinHalaqahToMosqueByCode(7, MOSQUE_CODE)).toEqual({ ok: false, reason: "disabled" });
    expect(writes()).toHaveLength(0);
  });

  it("حلقة منضمّة لجامع آخر ⇒ conflict بلا تغيير", async () => {
    expect(await joinHalaqahToMosqueByCode(10, MOSQUE_CODE)).toEqual({ ok: false, reason: "conflict" });
    expect(world.halaqahs.get(10)).toEqual({ mosqueId: 6, standaloneOrigin: false });
  });

  it("انضمام ثانٍ للجامع نفسه ⇒ alreadyJoined ولا تغيير في العلامة", async () => {
    await joinHalaqahToMosqueByCode(7, MOSQUE_CODE);
    expect(await joinHalaqahToMosqueByCode(7, MOSQUE_CODE)).toEqual({ ok: true, alreadyJoined: true, mosqueName: "جامع تجريبي" });
    expect(world.halaqahs.get(7)).toEqual({ mosqueId: 5, standaloneOrigin: true });
  });
});
