import { beforeEach, describe, expect, it, vi } from "vitest";

/*
  009 US6 (T174، D4، FR-049): «بدأت مستقلة» = halaqahs.standalone_origin. تُضبط عند الانضمام لجامع للحلقة
  المنضمّة وحدها، ولا تتأثر بها أي حلقة أخرى (مستقلة، جامع أصلية بالجامع نفسه، جامع آخر). قاعدة وهمية بالذاكرة.
*/

type Row = { mosqueId: number | null; standaloneOrigin: boolean };
const world = vi.hoisted(() => ({
  halaqahs: new Map<number, Row>(),
  updates: [] as number[][],
  wardLogs: new Set<number>(),
  grants: new Set<number>(),
  features: new Set<number>(),
  teamEvents: new Set<number>(),
  personalWards: new Set<number>(),
  lastAttachSql: "",
}));

function standaloneFromActivity(halaqahId: number): boolean {
  return (
    world.wardLogs.has(halaqahId) ||
    world.grants.has(halaqahId) ||
    world.features.has(halaqahId) ||
    world.teamEvents.has(halaqahId) ||
    world.personalWards.has(halaqahId)
  );
}

vi.mock("@/lib/identity", () => ({ ensureMosqueAdminIdentity: async () => {}, syncMosqueAdminUserHandle: async () => {} }));
vi.mock("@/lib/db", () => ({
  db: () => ({
    sql: async (strings: TemplateStringsArray, ...v: unknown[]) => {
      const text = strings.join("?").replace(/\s+/g, " ").trim();
      if (text.startsWith("UPDATE halaqahs SET mosque_id")) {
        world.lastAttachSql = text;
        const mosqueId = v[0] as number;
        const halaqahId = v[v.length - 1] as number;
        world.updates.push([mosqueId, halaqahId]);
        const row = world.halaqahs.get(halaqahId);
        if (!row || row.mosqueId !== null) return [];
        row.mosqueId = mosqueId;
        row.standaloneOrigin = standaloneFromActivity(halaqahId);
        return [{ id: halaqahId }];
      }
      if (text.startsWith("SELECT mosque_id FROM halaqahs")) {
        const row = world.halaqahs.get(v[0] as number);
        return row ? [{ mosque_id: row.mosqueId }] : [];
      }
      return [];
    },
  }),
}));

const { attachHalaqahToMosque } = await import("@/lib/mosque/db");
const { permissionScoped } = await import("@/lib/halaqah-scope");

const snapshot = () => Object.fromEntries([...world.halaqahs].map(([id, row]) => [id, { ...row }]));

beforeEach(() => {
  world.halaqahs.clear();
  world.updates.length = 0;
  world.wardLogs.clear();
  world.grants.clear();
  world.features.clear();
  world.teamEvents.clear();
  world.personalWards.clear();
  world.lastAttachSql = "";
  world.halaqahs.set(7, { mosqueId: null, standaloneOrigin: false }); // مستقلة بأوراد تنضمّ
  world.halaqahs.set(8, { mosqueId: null, standaloneOrigin: false }); // مستقلة أخرى
  world.halaqahs.set(9, { mosqueId: 5, standaloneOrigin: false }); // جامع أصلية بالجامع نفسه
  world.halaqahs.set(10, { mosqueId: 6, standaloneOrigin: false }); // جامع أصلية بجامع آخر
  world.halaqahs.set(11, { mosqueId: null, standaloneOrigin: false }); // جديدة بلا نشاط
  world.wardLogs.add(7);
});

describe("standalone_origin عند الانضمام", () => {
  it("الجملة تفحص جداول النشاط الخمسة", async () => {
    await attachHalaqahToMosque(5, 7);
    for (const table of ["ward_logs", "halaqah_permission_grants", "halaqah_features", "halaqah_team_events", "teacher_ward_logs"]) {
      expect(world.lastAttachSql).toContain(table);
    }
  });

  it("حلقة بلا نشاط ⇒ false وتتصرّف كحلقة جامع أصلية في النطاق", async () => {
    expect(await attachHalaqahToMosque(5, 11)).toBe("linked");
    expect(world.halaqahs.get(11)).toEqual({ mosqueId: 5, standaloneOrigin: false });
    expect(permissionScoped({ mosqueId: 5, standaloneOrigin: false })).toBe(false);
  });

  it("حلقة بأوراد ⇒ true", async () => {
    expect(await attachHalaqahToMosque(5, 7)).toBe("linked");
    expect(world.halaqahs.get(7)?.standaloneOrigin).toBe(true);
  });

  it("تُضبط للحلقة المنضمّة وحدها، وكل الحلقات الأخرى كما هي", async () => {
    const before = snapshot();
    expect(await attachHalaqahToMosque(5, 7)).toBe("linked");
    const after = snapshot();
    expect(after[7]).toEqual({ mosqueId: 5, standaloneOrigin: true });
    for (const id of [8, 9, 10]) expect(after[id]).toEqual(before[id]);
    expect(world.updates).toEqual([[5, 7]]);
  });

  it("حلقة جامع أصلية لا تُوسَم أبداً: محاولة ربطها بنفس الجامع ⇒ already، وبجامع آخر ⇒ conflict", async () => {
    expect(await attachHalaqahToMosque(5, 9)).toBe("already");
    expect(await attachHalaqahToMosque(6, 9)).toBe("conflict");
    expect(await attachHalaqahToMosque(5, 10)).toBe("conflict");
    expect(world.halaqahs.get(9)).toEqual({ mosqueId: 5, standaloneOrigin: false });
    expect(world.halaqahs.get(10)).toEqual({ mosqueId: 6, standaloneOrigin: false });
  });

  it("إعادة الانضمام لا تغيّر العلامة، وحلقة غير موجودة ⇒ missing", async () => {
    await attachHalaqahToMosque(5, 7);
    expect(await attachHalaqahToMosque(5, 7)).toBe("already");
    expect(world.halaqahs.get(7)).toEqual({ mosqueId: 5, standaloneOrigin: true });
    expect(await attachHalaqahToMosque(5, 999)).toBe("missing");
  });
});

describe("أثر العلامة على النطاق", () => {
  it("مستقلة أو بدأت مستقلة ⇒ صلاحيات فردية؛ جامع أصلية ⇒ لا", () => {
    expect(permissionScoped({ mosqueId: null, standaloneOrigin: false })).toBe(true);
    expect(permissionScoped({ mosqueId: 5, standaloneOrigin: true })).toBe(true);
    expect(permissionScoped({ mosqueId: 5, standaloneOrigin: false })).toBe(false);
  });
});
