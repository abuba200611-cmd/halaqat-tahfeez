import { currentTeacher, unauthorized } from "@/lib/auth";
import { requirePermission } from "@/lib/team/authz";
import { logServerError } from "@/lib/dev-error-log";
import { errorResponse } from "@/lib/error-response";
import { UserError } from "@/lib/user-error";
import {
  applyLinkSummary,
  getStudentById,
  getStudentLink,
  listStudentLinkSummaries,
  listStudentLinks,
  saveStudentLink,
} from "@/lib/db";

const LINK_UNREACHABLE = "تعذّر الاتصال بنظام تسجيل الطلاب، حاول بعد قليل";

/** عنوان نظام تسجيل الورد المستقل (tasjeel-tullab) */
const LINK_API_URL = process.env.LINK_STUDENT_API_URL ?? "http://localhost:3100";

type RemoteSummary = {
  name: string;
  latestHifz: { from: number; to: number } | null;
  latestHifzDate: string | null;
  latestReview: { from: number; to: number } | null;
  latestReviewDate: string | null;
  lastWardDate: string | null;
};

/** يجلب ملخّص طالب من نظام تسجيل الورد، أو يرمي خطأ برسالة عربية واضحة */
async function fetchRemoteSummary(username: string): Promise<RemoteSummary> {
  const secret = process.env.LINK_SECRET;
  if (!secret) {
    await logServerError("students/link:post", new Error("LINK_SECRET غير مضبوط"));
    throw new UserError(LINK_UNREACHABLE);
  }

  let res: Response;
  try {
    res = await fetch(
      `${LINK_API_URL}/api/link/summary?username=${encodeURIComponent(username)}`,
      { headers: { "x-link-secret": secret }, cache: "no-store" },
    );
  } catch (error) {
    await logServerError("students/link:post", error);
    throw new UserError(LINK_UNREACHABLE);
  }

  const data = (await res.json().catch(() => ({}))) as { summary?: RemoteSummary; error?: string };
  if (!res.ok || !data.summary) {
    throw new UserError(data.error ?? "تعذّر جلب بيانات الطالب");
  }
  return data.summary;
}

/** ملخّص مقروء يُحفظ للعرض في صفحة الطلاب، مثل: "حفظ حتى ٤٥ · مراجعة ١–٢١ (٢٦-٠٧)" */
function describeSummary(summary: RemoteSummary): string {
  const parts: string[] = [];
  if (summary.latestHifz) parts.push(`حفظ حتى ${summary.latestHifz.to}`);
  if (summary.latestReview) {
    parts.push(`مراجعة ${summary.latestReview.from}–${summary.latestReview.to}`);
  }
  if (parts.length === 0) return "لا يوجد ورد مسجّل بعد";
  return parts.join(" · ");
}

export async function GET() {
  const teacher = await currentTeacher();
  if (!teacher) return unauthorized();

  return Response.json({
    links: await listStudentLinks(teacher.halaqahId),
    summaries: await listStudentLinkSummaries(teacher.halaqahId),
  });
}

/** يعيد سحب أحدث ملخّص لرابط موجود مسبقاً فقط، ويطبّقه على الطالب */
export async function POST(request: Request) {
  const teacher = await currentTeacher();
  if (!teacher) return unauthorized();
  // تحديث ورد الطالب من رابطه المحفوظ مهمّة تعليمية (قرار المراجع): «إدارة الطلاب» (حلقة الجامع الأصلية: تمرير)
  const denied = await requirePermission(teacher, "students.manage");
  if (denied) return denied;

  const body = (await request.json().catch(() => ({}))) as {
    studentId?: unknown;
  };
  const studentId = String(body.studentId ?? "").trim();
  if (!studentId) {
    return Response.json({ error: "معرّف الطالب مفقود" }, { status: 400 });
  }
  if (!(await getStudentById(teacher.halaqahId, studentId))) {
    return Response.json({ error: "الطالب غير موجود" }, { status: 404 });
  }

  // مصدر هوية الحساب الخارجي هو الرابط المحفوظ سلفاً حصراً — لا يجوز
  // اشتقاقه من مدخل عميل (نص يكتبه المعلّم لا يثبت ملكيته الفعلية لحساب
  // خارجي). إنشاء رابط جديد يمرّ حصراً عبر /api/link/join (نداء موثوق من
  // tasjeel-tullab نفسه وقت تسجيل الطالب)، لا من هنا إطلاقاً — إغلاق
  // F-01 (Cross-Tenant Data Exposure)، STEP 27.
  const existing = await getStudentLink(teacher.halaqahId, studentId);
  if (!existing) {
    return Response.json(
      { error: "لا يوجد ربط محفوظ لهذا الطالب — يُنشَأ الربط تلقائياً عند انضمام الطالب عبر نظام تسجيل الورد" },
      { status: 400 },
    );
  }
  const linkUsername = existing.linkUsername;

  try {
    const summary = await fetchRemoteSummary(linkUsername);
    const label = describeSummary(summary);
    await saveStudentLink(teacher.halaqahId, studentId, linkUsername, label);
    const student = await applyLinkSummary(teacher.halaqahId, studentId, {
      latestHifz: summary.latestHifz,
      latestReview: summary.latestReview,
    });
    return Response.json({ ok: true, linkUsername, summaryLabel: label, student });
  } catch (error) {
    // رفض النظام الآخر أو تعذّر الوصول إليه: 502 برسالته؛ غير ذلك عطل داخلي لا تُعرض تفاصيله
    if (error instanceof UserError) return Response.json({ error: error.message }, { status: 502 });
    return errorResponse("students/link:post", error);
  }
}
