import { currentTeacher, unauthorized } from "@/lib/auth";
import { listLoginAccountIds } from "@/lib/invite-match-db";
import { readLoginSources, type LoginSource } from "@/lib/login-source-db";

/**
 * 007 — من لهم دخول في حلقة المعلّم ومن أنشأه (للعلامة في صفحة الطلاب). قراءة فقط.
 * مسار منفصل عن GET /api/students عمداً: ذاك يغذّي lib/store.ts و/api/v1 فلا يُغيَّر شكله.
 * النطاق من الجلسة حصراً؛ لا أسماء ولا جوالات؛ فشل قراءة المصدر ⇒ source: null للجميع.
 */
export async function GET() {
  const teacher = await currentTeacher();
  if (!teacher) return unauthorized();

  const ids = await listLoginAccountIds(teacher.halaqahId);

  let sources = new Map<string, LoginSource>();
  try {
    sources = await readLoginSources(teacher.halaqahId);
  } catch {
    // الجدول غير موجود بعد أو عطل عابر: علامة «لديه حساب» المحايدة
  }

  const accounts = ids.map((studentId) => ({ studentId, source: sources.get(studentId) ?? null }));
  return Response.json({ accounts }, { headers: { "Cache-Control": "no-store" } });
}
