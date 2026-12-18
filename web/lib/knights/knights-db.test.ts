import { beforeEach, describe, expect, it, vi } from "vitest";

/*
  نحاكي @netlify/database: نلتقط نصّ SQL وقيمه ونعيد نتائج مرتّبة مسبقاً (لا اتصال بقاعدة بيانات).
  نثبت: الفترات المغلقة فقط، الإدراج الذرّي الثابت (لا إعادة كتابة)، عدم احتساب غير الفعّالين/المحذوفين/غير المعتمد في SQL،
  فرسان مشتركون، وحساب لوحة المتميزين بقاعدة الحضور.
*/

type Call = { text: string; values: unknown[] };
const calls: Call[] = [];
const results: Record<string, unknown>[][] = [];
const smart = vi.hoisted(() => ({
  enabled: false,
  earliest: "2026-11-01" as string | null,
  stored: new Set<string>(),
  wardStats: new Map<string, Record<string, unknown>[]>(),
  defaultWardWinner: false,
  failKnightsTable: false,
  failKnightsWrapped: false,
}));

vi.mock("server-only", () => ({}));
vi.mock("@netlify/database", () => ({
  getDatabase: () => ({
    sql: async (strings: TemplateStringsArray, ...values: unknown[]) => {
      calls.push({ text: strings.join("?"), values });
      const text = strings.join("?");
      if (smart.enabled) {
        if (text.includes("MIN(date)")) return [{ earliest: smart.earliest }];
        if (text.includes("SELECT period_kind, period_start FROM halaqah_knights WHERE halaqah_id")) {
          if (smart.failKnightsWrapped) {
            throw Object.assign(new Error("Failed query: SELECT"), { cause: { code: "42P01" } });
          }
          if (smart.failKnightsTable) throw Object.assign(new Error("no table"), { code: "42P01" });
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
          const hit = smart.wardStats.get(`${start}:${end}`);
          if (hit) return hit;
          return smart.defaultWardWinner ? [wardStat("s1", "طالب أ", 1, 0, 1)] : [];
        }
      }
      return results.length > 0 ? (results.shift() as Record<string, unknown>[]) : [];
    },
  }),
}));

const { ensureClosedKnights, getKnightsOverview, groupKnightRows, listKnightHistory, loadBoard, loadWardStats } =
  await import("./knights-db");

const wardStat = (id: string, name: string, hifz: number | string, review: number | string, days: number | string) => ({
  student_id: id,
  name,
  hifz_pages: hifz,
  review_pages: review,
  active_days: days,
});

beforeEach(() => {
  calls.length = 0;
  results.length = 0;
  smart.enabled = false;
  smart.earliest = "2026-11-01";
  smart.stored.clear();
  smart.wardStats.clear();
  smart.defaultWardWinner = false;
  smart.failKnightsTable = false;
  smart.failKnightsWrapped = false;
});

describe("loadWardStats", () => {
  it("يحصر الاستعلام بالحلقة والمعتمد والفعّال غير المحذوف والفترة", async () => {
    results.push([wardStat("s1", "طالب أ", "4", "2", "3")]);
    const stats = await loadWardStats(7, { start: "2026-12-06", end: "2026-12-12" });
    expect(stats).toEqual([{ studentId: "s1", name: "طالب أ", hifzPages: 4, reviewPages: 2, activeDays: 3 }]);
    const sql = calls[0].text;
    expect(sql).toContain("w.status = 'approved'");
    expect(sql).toContain("s.active AND s.deleted_at IS NULL");
    expect(sql).toContain("w.teacher_id =");
    expect(calls[0].values).toEqual([7, "2026-12-06", "2026-12-12", 7]);
  });
});

describe("ensureClosedKnights", () => {
  beforeEach(() => {
    smart.enabled = true;
  });

  it("يكتب الفترات النهائية فقط (بعد مهلة السماح) مع الإدراج الذرّي", async () => {
    smart.wardStats.set("2026-12-06:2026-12-12", [wardStat("s1", "طالب أ", 4, 2, 3)]);
    smart.wardStats.set("2026-11-01:2026-11-30", [wardStat("s2", "طالب ب", 9, 0, 5)]);
    const res = await ensureClosedKnights(7, "2026-12-20");
    expect(res.written).toBeGreaterThanOrEqual(2);
    const inserts = calls.filter((c) => c.text.includes("INSERT INTO halaqah_knights"));
    expect(inserts.some((c) => c.values.includes("2026-12-06"))).toBe(true);
    expect(inserts.some((c) => c.values.includes("2026-11-01"))).toBe(true);
    expect(inserts[0].text).toContain("NOT EXISTS");
    expect(inserts[0].text).toContain("ON CONFLICT DO NOTHING");
    expect(inserts[0].values).toContain(JSON.stringify({ hifz: 1, review: 1 }));
  });

  it("فترة ما زالت ضمن مهلة السماح لا تُكتب", async () => {
    smart.wardStats.set("2026-12-06:2026-12-12", [wardStat("s1", "طالب أ", 4, 2, 3)]);
    await ensureClosedKnights(7, "2026-12-15");
    expect(calls.some((c) => c.text.includes("INSERT INTO halaqah_knights"))).toBe(false);
  });

  it("ثلاثة أسابيع نهائية غير مسجّلة تُملأ دفعة واحدة", async () => {
    for (const start of ["2026-11-15", "2026-11-22", "2026-11-29"]) {
      const end = start === "2026-11-29" ? "2026-12-05" : start === "2026-11-22" ? "2026-11-28" : "2026-11-21";
      smart.wardStats.set(`${start}:${end}`, [wardStat("s1", "طالب أ", 1, 0, 1)]);
    }
    const res = await ensureClosedKnights(7, "2026-12-20");
    const weekInserts = calls.filter((c) => c.text.includes("INSERT") && c.values.includes("week"));
    expect(weekInserts.length).toBeGreaterThanOrEqual(3);
    expect(res.written).toBeGreaterThanOrEqual(3);
  });

  it("لا يتجاوز ١٢ فترة نهائية لكل نوع", async () => {
    smart.earliest = "2020-01-01";
    smart.defaultWardWinner = true;
    await ensureClosedKnights(7, "2027-06-01");
    const weekInserts = calls.filter((c) => c.text.includes("INSERT") && c.values.includes("week"));
    expect(weekInserts.length).toBe(12);
  });

  it("بلا أي ورد معتمد: لا إحصاء ولا إدراج", async () => {
    smart.earliest = null;
    const res = await ensureClosedKnights(7, "2026-12-20");
    expect(res).toEqual({ written: 0 });
    expect(calls.some((c) => c.text.includes("MIN(date)"))).toBe(true);
    expect(calls.some((c) => c.text.includes("INSERT INTO halaqah_knights"))).toBe(false);
    expect(
      calls.some((c) => c.text.includes("FROM ward_logs w") && c.text.includes("approved") && !c.text.includes("MIN(date)")),
    ).toBe(false);
    expect(calls.some((c) => c.text.includes("SELECT period_kind, period_start FROM halaqah_knights"))).toBe(false);
  });

  it("لا يحسب فترات تنتهي قبل أول ورد معتمد", async () => {
    smart.earliest = "2026-12-01";
    smart.wardStats.set("2026-11-01:2026-11-30", [wardStat("s1", "طالب أ", 9, 0, 5)]);
    await ensureClosedKnights(7, "2026-12-20");
    expect(calls.some((c) => c.text.includes("INSERT") && c.values.includes("2026-11-01"))).toBe(false);
  });

  it("فترة مسجَّنة سابقاً لا تُعاد كتابتها", async () => {
    smart.stored.add("week:2026-12-06");
    smart.wardStats.set("2026-12-06:2026-12-12", [wardStat("s1", "طالب أ", 4, 2, 3)]);
    await ensureClosedKnights(7, "2026-12-20");
    expect(calls.some((c) => c.text.includes("INSERT") && c.values.includes("2026-12-06"))).toBe(false);
  });

  it("فترة بلا ورد معتمد لا تُكتب", async () => {
    smart.wardStats.set("2026-12-06:2026-12-12", [wardStat("s1", "طالب أ", 0, 0, 0)]);
    await ensureClosedKnights(7, "2026-12-20");
    expect(calls.some((c) => c.text.includes("INSERT"))).toBe(false);
  });

  it("تعادل تام ⇒ صفّان لنفس الفترة (فرسان مشتركون)", async () => {
    smart.wardStats.set("2026-12-06:2026-12-12", [
      wardStat("s1", "طالب أ", 3, 1, 2),
      wardStat("s2", "طالب ب", 1, 3, 2),
      wardStat("s3", "طالب ج", 1, 0, 1),
    ]);
    await ensureClosedKnights(7, "2026-12-20");
    const payload = JSON.parse(
      calls.find((c) => c.text.includes("INSERT"))!.values.find((v) => typeof v === "string" && v.startsWith("[")) as string,
    ) as { student_id: string }[];
    expect(payload.map((p) => p.student_id).sort()).toEqual(["s1", "s2"]);
  });

  it("غياب جدول halaqah_knights ⇒ لا كتابة ولا رمي", async () => {
    smart.failKnightsTable = true;
    const res = await ensureClosedKnights(7, "2026-12-20");
    expect(res).toEqual({ written: 0 });
  });

  it("42P01 ملفوف في cause ⇒ لا كتابة ولا رمي", async () => {
    smart.failKnightsWrapped = true;
    const res = await ensureClosedKnights(7, "2026-12-20");
    expect(res).toEqual({ written: 0 });
  });

  it("لا يمسّ حلقة أخرى: كل الاستعلامات تحمل معرّف الحلقة المُمرَّر", async () => {
    smart.wardStats.set("2026-12-06:2026-12-12", [wardStat("s1", "طالب أ", 1, 0, 1)]);
    await ensureClosedKnights(42, "2026-12-20");
    for (const c of calls) expect(c.values).toContain(42);
  });
});

describe("السجل", () => {
  const row = (start: string, name: string, score: number) => ({
    period_start: start,
    period_end: start,
    student_name: name,
    score: String(score),
    hifz_pages: 1,
    review_pages: 1,
    active_days: 1,
  });

  it("groupKnightRows يجمع المشتركين تحت فترة واحدة ويحوّل NUMERIC", () => {
    const periods = groupKnightRows([row("2026-12-06", "طالب ب", 6.5), row("2026-12-06", "طالب أ", 6.5), row("2026-11-29", "طالب ج", 3)]);
    expect(periods).toHaveLength(2);
    expect(periods[0].knights.map((k) => k.studentName)).toEqual(["طالب أ", "طالب ب"]);
    expect(periods[0].knights[0].score).toBe(6.5);
    expect(periods[0].closed).toBe(true);
    expect(periods[1].periodStart).toBe("2026-11-29");
  });

  it("listKnightHistory لا يعرض student_id ولا يحذف شيئاً (SELECT فقط)", async () => {
    results.push([row("2026-12-06", "طالب أ", 6)]);
    const history = await listKnightHistory(7, "week");
    expect(history).toHaveLength(1);
    expect(Object.keys(history[0].knights[0])).not.toContain("studentId");
    expect(calls[0].text).not.toMatch(/DELETE|UPDATE/);
  });

  it("getKnightsOverview: فترة نهائية مثبتة ⇒ الحالي من السجل وبلا تكرار أقدم", async () => {
    smart.enabled = true;
    smart.stored.add("week:2026-12-06");
    results.push(
      [row("2026-12-06", "طالب أ", 6), row("2026-11-29", "طالب ب", 5)],
      [],
    );
    const overview = await getKnightsOverview(7, "2026-12-17");
    expect(overview.current.week).toMatchObject({ periodStart: "2026-12-06", closed: true });
    expect(overview.current.week?.knights[0].studentName).toBe("طالب أ");
    expect(overview.history.week).toHaveLength(2);
  });

  it("getKnightsOverview: ضمن مهلة السماح ⇒ حيّ ومؤقت، والسجل فارغ إن لم يُكتب بعد", async () => {
    smart.enabled = true;
    smart.wardStats.set("2026-12-06:2026-12-12", [wardStat("s1", "طالب أ", 4, 2, 3)]);
    results.push([], []);
    const overview = await getKnightsOverview(7, "2026-12-15");
    expect(overview.current.week).toMatchObject({ periodStart: "2026-12-06", closed: false });
    expect(overview.history.week).toEqual([]);
    expect(calls.some((c) => c.text.includes("INSERT INTO halaqah_knights"))).toBe(false);
  });

  it("ورد متأخر يغيّر الفائز المؤقت دون المسجَّل", async () => {
    smart.enabled = true;
    smart.stored.add("week:2026-11-29");
    smart.wardStats.set("2026-11-29:2026-12-05", [wardStat("s2", "طالب ب", 5, 0, 2)]);
    smart.wardStats.set("2026-12-06:2026-12-12", [wardStat("s1", "طالب أ", 8, 0, 3)]);
    results.push(
      [row("2026-11-29", "طالب قديم", 9), row("2026-11-22", "آخر", 1)],
      [],
    );
    const overview = await getKnightsOverview(7, "2026-12-15");
    expect(overview.current.week?.knights[0].studentName).toBe("طالب أ");
    expect(overview.current.week?.closed).toBe(false);
    expect(overview.history.week.find((p) => p.periodStart === "2026-11-29")?.knights[0].studentName).toBe("طالب قديم");
  });

  it("getKnightsOverview بلا جدول ⇒ سجل فارغ ومعاينة حية", async () => {
    smart.enabled = true;
    smart.failKnightsTable = true;
    smart.wardStats.set("2026-12-06:2026-12-12", [wardStat("s1", "طالب أ", 2, 0, 1)]);
    const overview = await getKnightsOverview(7, "2026-12-15");
    expect(overview.history).toEqual({ week: [], month: [] });
    expect(overview.current.week?.knights[0].studentName).toBe("طالب أ");
  });
});

describe("loadBoard", () => {
  it("أيام الانعقاد = أيام فيها صف حضور، والنسبة بقاعدة (حاضر+متأخر) ÷ المحسوبة وlateCount منفصل", async () => {
    results.push(
      [wardStat("s1", "طالب أ", 3, 1, 2), wardStat("s2", "طالب ب", 0, 0, 0)],
      [
        { student_id: "s1", date: "2026-12-13", status: "present" },
        { student_id: "s1", date: "2026-12-14", status: "late" },
        { student_id: "s1", date: "2026-12-15", status: "excused" },
        { student_id: "s2", date: "2026-12-13", status: "absent" },
        { student_id: "s2", date: "2026-12-16", status: "present" },
      ],
      [
        { student_id: "s1", date: "2026-12-13" },
        { student_id: "s1", date: "2026-12-17" },
      ],
    );
    const board = await loadBoard(7, { start: "2026-12-13", end: "2026-12-19" });
    expect(board.classDays).toBe(4);
    expect(board.empty).toBe(false);
    const a = board.rows.find((r) => r.studentId === "s1")!;
    // الأيام المحسوبة: 12-13 حاضر، 12-14 متأخر، 12-15 مستأذن، 12-17 ضمني ⇒ 4؛ (1+1+1) ÷ 4 = 75
    expect(a.attendanceRate).toBe(75);
    expect(a.lateCount).toBe(1);
    expect(a.score).toBe(4);
    expect(a.recitationRegularity).toBe(50);
    const b = board.rows.find((r) => r.studentId === "s2")!;
    expect(b.attendanceRate).toBe(50);
    expect(b.recitationRegularity).toBe(0);
    for (const c of calls) expect(c.values).toContain(7);
    expect(calls.map((c) => c.text).join("\n")).toContain("s.active AND s.deleted_at IS NULL");
  });
});
