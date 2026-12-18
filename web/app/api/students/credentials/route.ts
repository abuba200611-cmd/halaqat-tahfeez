import { errorResponse } from "@/lib/error-response";
import { requireSupervisorAction } from "@/lib/team/authz";
import { UserError } from "@/lib/user-error";
import { currentTeacher, hashPassword, unauthorized } from "@/lib/auth";
import { setStudentCredentials, studentUsernames } from "@/lib/db";
import { guardImpersonation } from "@/lib/dev-impersonation";
import { toLatinDigits } from "@/lib/latin-input";
import { recordLoginSource } from "@/lib/login-source-db";
import { canSetCredentials, getStudentLoginState, usernameTakenByOther } from "@/lib/student-login-state-db";

/** خريطة معرّف الطالب ← اسم مستخدمه، لعرض من يملك حساباً في صفحة الطلاب */
export async function GET() {
  const teacher = await currentTeacher();
  if (!teacher) return unauthorized();

  return Response.json({ usernames: await studentUsernames(teacher.halaqahId) });
}

/**
 * المعلّم يمنح طالباً موجوداً اسمَ مستخدم وكلمة مرور، ليدخل الطالب لنظامه
 * ويسجّل ورده. كلمة المرور لا تمرّ عبر مخزن الطلاب المتفائل، بل هنا مباشرة.
 */
export async function POST(request: Request) {
  const teacher = await currentTeacher();
  if (!teacher) return unauthorized();
  const denied = await requireSupervisorAction(teacher, "accounts.student_credentials", "تعيين حساب الطالب متاح لمشرف الحلقة فقط");
  if (denied) return denied;

  // منح/استبدال دخول طالب = تغيير بيانات دخول — ممنوع أثناء «عرض كـ»
  const impBlocked = await guardImpersonation();
  if (impBlocked) return impBlocked;

  try {
    const body = (await request.json()) as Record<string, unknown>;
    const studentId = String(body.studentId ?? "").trim();
    const username = toLatinDigits(String(body.username ?? "")).trim().toLowerCase();
    const password = String(body.password ?? "");

    if (!studentId) throw new UserError("معرّف الطالب مفقود");
    if (username.length < 3) throw new UserError("اسم المستخدم ٣ أحرف فأكثر");
    // نماذج الدخول تقبل اللاتيني فقط — اسم بغيره لن يستطيع الطالب كتابته
    if (!/^[a-z0-9._-]{3,40}$/.test(username)) {
      throw new UserError("اسم المستخدم بالأحرف الإنجليزية والأرقام و . _ - فقط");
    }
    if (password.length < 6) throw new UserError("كلمة المرور ٦ أحرف فأكثر");

    // 007 (FR-030): حساب واحد لكل طالب — بلا دخول ⇒ يُسمح؛ username+password ⇒ إعادة تعيين بالاسم نفسه فقط
    const state = await getStudentLoginState(teacher.halaqahId, studentId);
    if (!canSetCredentials(state, username)) {
      return Response.json({ error: "هذا الطالب لديه حساب" }, { status: 409 });
    }
    // التفرّد عبر الجدولين (FR-027): اسم يستعمله طالب آخر هنا أو في نظام تسجيل الطلاب مرفوض
    if (await usernameTakenByOther(teacher.halaqahId, studentId, username)) {
      throw new UserError("اسم المستخدم مستخدم من قبل");
    }

    await setStudentCredentials(teacher.halaqahId, studentId, username, hashPassword(password));
    // مصدر الدخول «أعطاه المعلّم» بعد النجاح فقط؛ متسامح (recordLoginSource لا يرمي) ولا يغيّر الرد
    try {
      await recordLoginSource(teacher.halaqahId, studentId, "teacher");
    } catch {
      // لا أثر على الرد
    }
    return Response.json({ ok: true, username });
  } catch (error) {
    return errorResponse("students-credentials:post", error);
  }
}
