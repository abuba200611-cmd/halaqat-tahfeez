import { currentTeacher, unauthorized } from "@/lib/auth";
import { listApprovedWardLogs, listStudentLinks } from "@/lib/db";
import { listWardsForUsernames } from "@/lib/tasjeel-db";
import { averageScore } from "@/lib/error-grading";
import { requireFeature } from "@/lib/team/authz";

type MonthlyReport = {
  key: string;
  hifzPages: number;
  reviewPages: number;
  activeStudents: number;
  /** متوسط درجات تقييم نقاط الأخطاء للأوراد المعتمدة المُقيَّمة بالشهر — null بلا أي ورد مُقيَّم */
  avgScore: number | null;
};

function monthKey(date: string): string {
  return date.slice(0, 7);
}

/**
 * أداء الحلقة الشهري: يجمع صفحات الحفظ والمراجعة من مصدرين معاً —
 * الطلاب المرتبطين بتسجيل الطلاب (المصدر الأساسي اليوم) + أي ورد قديم
 * من نظام الطلاب الداخلي (student-auth، إن استُخدم). "الطلاب النشطون"
 * لكل شهر = عدد فريد بغضّ النظر عن المصدر. المصدر الثاني يقتصر على
 * الأوراد المعتمدة فقط (status='approved') — تقرير رسمي، لا يجوز أن
 * يحسب أوراداً لم يعتمدها المعلّم بعد.
 */
export async function GET() {
  const teacher = await currentTeacher();
  if (!teacher) return unauthorized();
  // 009 (R18): للمستقلة فقط — «التقارير» المعطّلة ترفض الاستدعاء المباشر أيضاً؛ حلقة الجامع تمرّ كما كانت
  const featureDenied = await requireFeature(teacher.halaqahId, "reports");
  if (featureDenied) return featureDenied;

  const links = await listStudentLinks(teacher.halaqahId);
  const usernames = Object.values(links);

  const [tasjeelWards, legacyWards] = await Promise.all([
    listWardsForUsernames(usernames).catch(() => []),
    listApprovedWardLogs(teacher.halaqahId),
  ]);

  const byMonth = new Map<string, { hifzPages: number; reviewPages: number; active: Set<string>; scores: number[] }>();
  const entry = (key: string) => {
    let e = byMonth.get(key);
    if (!e) {
      e = { hifzPages: 0, reviewPages: 0, active: new Set(), scores: [] };
      byMonth.set(key, e);
    }
    return e;
  };

  for (const w of tasjeelWards) {
    const e = entry(monthKey(w.date));
    e.hifzPages += w.hifzPages ?? 0;
    e.reviewPages += w.reviewPages ?? 0;
    e.active.add(`t:${w.username}`);
  }
  for (const w of legacyWards) {
    const e = entry(monthKey(w.date));
    if (w.hifz) e.hifzPages += w.hifz.to - w.hifz.from + 1;
    // reviewPagesTotal لا w.review.to-w.review.from: الأخير عرض النطاق الكامل
    // من أول مقطع مراجعة لآخره (STEP 52)، فيبالغ بالعدّ لو كانت هناك فجوة
    // بين المقاطع (مثال: مراجعة صفحة واحدة من الفاتحة + ٣ صفحات من الملك
    // تُحسب ٥٦٤ صفحة بالخطأ بدل ٤ الصحيحة). reviewPagesTotal يجمع كل مقطع
    // على حدة، ويتوافق مع الأوراد القديمة بمقطع واحد تلقائياً (نفس القيمة).
    e.reviewPages += w.reviewPagesTotal;
    e.active.add(`l:${w.studentId}`);
    if (w.errorScore !== undefined) e.scores.push(w.errorScore);
  }

  const months: MonthlyReport[] = [...byMonth.entries()]
    .map(([key, v]) => ({
      key,
      hifzPages: v.hifzPages,
      reviewPages: v.reviewPages,
      activeStudents: v.active.size,
      avgScore: averageScore(v.scores),
    }))
    .sort((a, b) => (a.key < b.key ? 1 : -1));

  return Response.json({ months });
}
