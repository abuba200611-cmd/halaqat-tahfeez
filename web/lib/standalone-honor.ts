import type { HalaqahMetrics } from "@/lib/metrics";
import { rankStudents } from "@/lib/mosque/honor-board";

/*
  لوحة الشرف للحلقة المستقلة (009، US5): ترتيب طلاب هذه الحلقة وحدها بدرجة التفاعل من مقاييسها (الجامع
  لا يدخل، فلا برامج جامع). الحقول المكشوفة أسماء وأرقام فقط: بلا معلّمين، بلا أوسمة، وبلا «فارس» ولا
  «لوحة المتميزين» (للمعلّم والمشرف فقط). ورد المعلّم الشخصي لا يدخل: المقاييس
  تُحسب من أوراد الطلاب وحدها.
*/

export const STANDALONE_HONOR_LIMIT = 10;

export type StandaloneHonorRow = {
  rank: number;
  name: string;
  score: number;
  attendanceRate: number | null;
  streak: number;
};

export type StandaloneHonor = {
  period: { from: string; to: string };
  students: StandaloneHonorRow[];
  rankedStudents: number;
};

export function buildStandaloneHonor(metrics: HalaqahMetrics, period: { from: string; to: string }): StandaloneHonor {
  const ranking = rankStudents([{ halaqahId: 0, name: metrics.halaqah.name, metrics }], []);
  return {
    period,
    rankedStudents: ranking.students.length,
    students: ranking.students.slice(0, STANDALONE_HONOR_LIMIT).map((row) => ({
      rank: row.rank,
      name: row.name,
      score: row.combinedScore,
      attendanceRate: row.attendanceRate,
      streak: row.streak,
    })),
  };
}
