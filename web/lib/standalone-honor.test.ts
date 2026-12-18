import { describe, expect, it } from "vitest";
import type { HalaqahMetrics, StudentMetrics } from "@/lib/metrics";
import { buildStandaloneHonor, STANDALONE_HONOR_LIMIT } from "./standalone-honor";

function student(id: string, name: string, engagementScore: number): StudentMetrics {
  return {
    id,
    name,
    wards: 0,
    approved: 0,
    attendanceRate: 80,
    streak: 3,
    hifzPagesInRange: 0,
    reviewPagesInRange: 0,
    plan: null,
    recitations: { count: 0, avgScore: null },
    engagementScore,
  };
}

function metrics(students: StudentMetrics[]): HalaqahMetrics {
  return {
    halaqah: { name: "حلقة أ", teacherName: "معلّم أ", activeStudents: students.length },
    totals: {
      wardsSubmitted: 0,
      wardsApproved: 0,
      attendanceRate: null,
      planOnTrackRatio: null,
      recitations: { count: 0, avgScore: null },
      hifzPagesInRange: 0,
    },
    students,
  };
}

const period = { from: "2026-12-12", to: "2026-12-15" };

describe("buildStandaloneHonor", () => {
  it("يرتّب طلاب الحلقة تنازلياً بدرجة التفاعل ويعطي المتساوين ترتيباً واحداً", () => {
    const out = buildStandaloneHonor(metrics([student("1", "طالب ب", 60), student("2", "طالب أ", 90), student("3", "طالب ج", 60)]), period);
    expect(out.students.map((s) => [s.rank, s.name, s.score])).toEqual([
      [1, "طالب أ", 90],
      [2, "طالب ب", 60],
      [2, "طالب ج", 60],
    ]);
    expect(out.rankedStudents).toBe(3);
    expect(out.period).toEqual(period);
  });

  it("الخصوصية: أسماء وأرقام فقط، بلا معلّم ولا أوسمة ولا فارس ولا معرّفات", () => {
    const out = buildStandaloneHonor(metrics([student("1", "طالب أ", 70)]), period);
    expect(Object.keys(out).sort()).toEqual(["period", "rankedStudents", "students"]);
    expect(Object.keys(out.students[0]).sort()).toEqual(["attendanceRate", "name", "rank", "score", "streak"]);
    const json = JSON.stringify(out);
    expect(json).not.toContain("معلّم أ");
    expect(json).not.toMatch(/knight|فارس|badges|teacher/i);
  });

  it("يقتصر على أفضل عشرة ويحسب كل المرتَّبين", () => {
    const many = Array.from({ length: 14 }, (_, i) => student(String(i), `طالب ${i}`, 100 - i));
    const out = buildStandaloneHonor(metrics(many), period);
    expect(out.students).toHaveLength(STANDALONE_HONOR_LIMIT);
    expect(out.rankedStudents).toBe(14);
  });

  it("حلقة بلا طلاب ⇒ قائمة فارغة", () => {
    expect(buildStandaloneHonor(metrics([]), period)).toEqual({ period, students: [], rankedStudents: 0 });
  });
});
