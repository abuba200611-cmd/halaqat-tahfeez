import { beforeEach, describe, expect, it, vi } from "vitest";

/*
  SC-033 (T119): الأوزان في موضع واحد (DEFAULT_KNIGHT_WEIGHTS). تعديلها يغيّر الفترات التي تُسجَّل بعده،
  ولا يعيد كتابة فترة سُجّلت سابقاً (أول حساب يحسم). قاعدة بيانات وهمية، أسماء وهمية.
*/

type Call = { text: string; values: unknown[] };
const calls: Call[] = [];
const smart = vi.hoisted(() => ({
  earliest: "2026-11-01" as string | null,
  stored: new Set<string>(),
  wardStats: new Map<string, Record<string, unknown>[]>(),
}));

vi.mock("server-only", () => ({}));
vi.mock("@netlify/database", () => ({
  getDatabase: () => ({
    sql: async (strings: TemplateStringsArray, ...values: unknown[]) => {
      calls.push({ text: strings.join("?"), values });
      const text = strings.join("?");
      if (text.includes("MIN(date)")) return [{ earliest: smart.earliest }];
      if (text.includes("SELECT period_kind, period_start FROM halaqah_knights WHERE halaqah_id")) {
        return [...smart.stored].map((key) => {
          const [kind, start] = key.split(":");
          return { period_kind: kind, period_start: start };
        });
      }
      if (text.includes("INSERT INTO halaqah_knights")) {
        const kind = values[1];
        const start = values[2];
        if ((kind === "week" || kind === "month") && typeof start === "string") smart.stored.add(`${kind}:${start}`);
        return [{ student_id: "s1" }];
      }
      if (text.includes("FROM ward_logs w") && text.includes("approved")) {
        const start = values[1] as string;
        const end = values[2] as string;
        return smart.wardStats.get(`${start}:${end}`) ?? [];
      }
      return [];
    },
  }),
}));

const { ensureClosedKnights } = await import("./knights-db");
const { DEFAULT_KNIGHT_WEIGHTS, computeScore } = await import("./score");

const wardStat = (id: string, name: string, hifz: number, review: number, days: number) => ({
  student_id: id,
  name,
  hifz_pages: hifz,
  review_pages: review,
  active_days: days,
});

beforeEach(() => {
  calls.length = 0;
  smart.earliest = "2026-11-01";
  smart.stored.clear();
  smart.wardStats.clear();
});

const inserts = () => calls.filter((c) => c.text.includes("INSERT INTO halaqah_knights"));
const payloadOf = (c: Call) => c.values.find((v) => typeof v === "string" && v.includes("student_id")) as string;
const weightsOf = (c: Call) => c.values.find((v) => typeof v === "string" && v.includes('"hifz"')) as string;

describe("الأوزان — موضع واحد (SC-033)", () => {
  it("الافتراضي متساوٍ، والدرجة تتبع الأوزان الممرَّرة", () => {
    expect(DEFAULT_KNIGHT_WEIGHTS).toEqual({ hifz: 1, review: 1 });
    expect(computeScore({ hifzPages: 4, reviewPages: 2 }, DEFAULT_KNIGHT_WEIGHTS)).toBe(6);
    expect(computeScore({ hifzPages: 4, reviewPages: 2 }, { hifz: 2, review: 1 })).toBe(10);
  });

  it("فترة سُجّلت بوزن لا تُعاد كتابتها بعد تعديل الأوزان", async () => {
    smart.wardStats.set("2026-12-06:2026-12-12", [wardStat("s1", "طالب أ", 4, 2, 3)]);
    await ensureClosedKnights(7, "2026-12-20");
    const first = inserts();
    expect(first).toHaveLength(1);
    expect(payloadOf(first[0])).toContain('"score":6');
    expect(JSON.parse(weightsOf(first[0]))).toEqual({ hifz: 1, review: 1 });

    calls.length = 0;
    const again = await ensureClosedKnights(7, "2026-12-20", { hifz: 5, review: 1 });
    expect(again.written).toBe(0);
    expect(inserts()).toHaveLength(0);
  });

  it("الفترة التالية تأخذ الوزن الجديد وتحفظ نسخته معها", async () => {
    smart.stored.add("week:2026-11-29");
    smart.wardStats.set("2026-12-06:2026-12-12", [wardStat("s1", "طالب أ", 4, 2, 3)]);
    await ensureClosedKnights(7, "2026-12-20", { hifz: 2, review: 1 });
    const rows = inserts();
    expect(rows).toHaveLength(1);
    expect(payloadOf(rows[0])).toContain('"score":10');
    expect(JSON.parse(weightsOf(rows[0]))).toEqual({ hifz: 2, review: 1 });
  });

  it("لا موضع ثانٍ للأوزان: لا ملف خارج score.ts يعرّف وزناً افتراضياً", async () => {
    const { readdirSync, readFileSync } = await import("node:fs");
    const { join } = await import("node:path");
    const dir = join(process.cwd(), "lib/knights");
    const offenders = readdirSync(dir)
      .filter((f) => /\.ts$/.test(f) && !/\.test\./.test(f) && f !== "score.ts")
      .filter((f) => /hifz:\s*\d+\s*,\s*review:\s*\d+/.test(readFileSync(join(dir, f), "utf8")));
    expect(offenders).toEqual([]);
  });
});
