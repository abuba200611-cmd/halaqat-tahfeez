import { vi } from "vitest";

/*
  عالم اختبار في الذاكرة لمسارات الترقية/التخفيض: يحاكي teachers وmemberships وhalaqah_permission_grants،
  وقفل الحلقة (SELECT ... FOR UPDATE) يُسلسل الترانزاكشنات فعلاً (يُحرَّر عند COMMIT/ROLLBACK) كما في Postgres.
  أسماء وهمية فقط؛ لا اتصال بأي قاعدة.
*/

export type FakeTeacher = { role: "supervisor" | "assistant"; deactivated: boolean; sessionVersion: number };

export function makeWorld(initial: Record<number, FakeTeacher>) {
  const teachers = new Map<number, FakeTeacher>(Object.entries(initial).map(([id, t]) => [Number(id), { ...t }]));
  const memberships = new Map<string, string>([...teachers].map(([id, t]) => [String(id), t.role]));
  const grants: { teacherId: string }[] = [];
  const log: string[] = [];
  let tail: Promise<void> = Promise.resolve();

  function connect() {
    let release: (() => void) | null = null;
    return {
      query: vi.fn(async (rawText: string, params: unknown[] = []) => {
        const text = rawText.replace(/\s+/g, " ").trim();
        log.push(text);
        if (text.includes("FROM halaqahs") && text.endsWith("FOR UPDATE")) {
          const previous = tail;
          tail = new Promise<void>((resolve) => {
            release = resolve;
          });
          await previous;
          return { rows: [{ id: 1 }] };
        }
        if (text === "COMMIT" || text === "ROLLBACK") {
          release?.();
          release = null;
          return { rows: [] };
        }
        if (text.startsWith("SELECT role, deactivated_at FROM teachers")) {
          const t = teachers.get(params[0] as number);
          return { rows: t ? [{ role: t.role, deactivated_at: t.deactivated ? "2026-01-01" : null }] : [] };
        }
        if (text.includes("count(*)")) {
          return { rows: [{ n: [...teachers.values()].filter((t) => t.role === "supervisor").length }] };
        }
        if (text.startsWith("UPDATE teachers SET role = 'supervisor'")) {
          teachers.get(params[0] as number)!.role = "supervisor";
        } else if (text.startsWith("UPDATE teachers SET role = 'assistant'")) {
          const t = teachers.get(params[0] as number)!;
          t.role = "assistant";
          t.sessionVersion += 1;
        } else if (text.startsWith("UPDATE memberships SET role")) {
          memberships.set(params[0] as string, text.includes("'supervisor'") ? "supervisor" : "assistant");
        } else if (text.startsWith("DELETE FROM halaqah_permission_grants")) {
          const id = params[1] as string;
          for (let i = grants.length - 1; i >= 0; i--) if (grants[i].teacherId === id) grants.splice(i, 1);
        }
        return { rows: [], rowCount: 0 };
      }),
      release: vi.fn(),
    };
  }
  const pool = { connect: vi.fn(async () => connect()), query: vi.fn() };
  return { teachers, memberships, grants, log, pool };
}
