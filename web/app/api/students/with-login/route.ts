import { logSecurityEvent } from "@/lib/audit-log";
import { hashPassword } from "@/lib/auth";
import { logServerError } from "@/lib/dev-error-log";
import { errorResponse } from "@/lib/error-response";
import { toLatinDigits } from "@/lib/latin-input";
import { createStudentWithLogin } from "@/lib/student-create-with-login-db";
import { UserError } from "@/lib/user-error";
import { emitHalaqahEvent } from "@/lib/webhooks-db";
import { studentCreatedPayload } from "@/lib/webhooks";
import { accountsGuard, bodyString } from "../_accounts-guard";

/**
 * المشرف ينشئ طالباً جديداً ومعه اسم مستخدم وكلمة مرور يضعهما بنفسه في خطوة واحدة (FR-096–100)،
 * بقواعد 007 نفسها (اسم لاتيني فريد عبر نظامي الدخول، كلمة ≥ 6). الكلمة ليست مؤقتة، ولا تُعاد ولا تُسجَّل.
 */
export async function POST(request: Request) {
  const guard = await accountsGuard("accounts.student_create", "إنشاء طالب بحساب دخول لمشرف الحلقة فقط");
  if (guard.denied) return guard.denied;
  const { teacher } = guard;

  try {
    const body = (await request.json()) as Record<string, unknown>;
    const name = bodyString(body, "name").trim().slice(0, 80);
    const group = bodyString(body, "group").trim().slice(0, 60);
    const username = toLatinDigits(bodyString(body, "username")).trim().toLowerCase();
    const password = bodyString(body, "password");

    if (!name) throw new UserError("اسم الطالب مطلوب");
    if (!/^[a-z0-9._-]{3,40}$/.test(username)) {
      throw new UserError("اسم المستخدم بالأحرف الإنجليزية والأرقام و . _ - فقط");
    }
    if (password.length < 6) throw new UserError("كلمة المرور ٦ أحرف فأكثر");

    const result = await createStudentWithLogin({
      halaqahId: teacher.halaqahId,
      name,
      group,
      username,
      passwordHash: hashPassword(password),
    });
    if (!result.ok) return Response.json({ error: "اسم المستخدم مستخدم من قبل" }, { status: 409 });

    await logSecurityEvent({
      event: "account.student_create",
      actorKind: "teacher",
      actorId: teacher.id,
      details: { halaqahId: teacher.halaqahId, studentId: result.studentId },
    });
    // حدث «طالب جديد» كمسار الإضافة العادي؛ فشله لا يُفشل الإنشاء
    try {
      await emitHalaqahEvent(
        teacher.halaqahId,
        "student.created",
        studentCreatedPayload(teacher.halaqahId, result.studentId, name),
      );
    } catch (error) {
      await logServerError("students-with-login:event", error);
    }
    return Response.json({ ok: true, studentId: result.studentId });
  } catch (error) {
    return errorResponse("students-with-login:post", error);
  }
}
