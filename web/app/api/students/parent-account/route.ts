import { logSecurityEvent } from "@/lib/audit-log";
import { hashPassword } from "@/lib/auth";
import { errorResponse } from "@/lib/error-response";
import {
  normalizeParentUsername,
  validateParentPassword,
  validateParentUsername,
} from "@/lib/parent-accounts";
import {
  createParentWithUsername,
  isValidParentEmail,
  linkExistingParent,
  normalizeParentEmail,
} from "@/lib/parent-db";
import { accountsGuard, bodyString } from "../_accounts-guard";

const STUDENT_NOT_FOUND = "الطالب غير موجود بحلقتك";

/**
 * المشرف ينشئ حساب ولي أمر لطالب في حلقته بيانات دخول يضعها بنفسه (FR-086–088)، أو يربط ولياً مرتبطاً أصلاً
 * بحلقته بابن آخر (`link.parentId`, FR-087). كلمة المرور لا تُعاد ولا تُسجَّل (تُسلَّم من واجهة المشرف مرة واحدة).
 * بريد مكرّر ⇒ 409 EMAIL_EXISTS بلا أي بيان عن الحساب (FR-090).
 */
export async function POST(request: Request) {
  const guard = await accountsGuard("accounts.parent_create", "إنشاء حساب ولي الأمر لمشرف الحلقة فقط");
  if (guard.denied) return guard.denied;
  const { teacher } = guard;

  try {
    const body = (await request.json()) as Record<string, unknown>;
    const studentId = bodyString(body, "studentId").trim();
    if (!studentId) return Response.json({ error: "معرّف الطالب مفقود" }, { status: 400 });

    // ربط ولي مرتبط أصلاً بحلقتك بابن آخر
    if (typeof body.link === "object" && body.link !== null) {
      const parentId = Number((body.link as Record<string, unknown>).parentId);
      if (!Number.isInteger(parentId) || parentId <= 0) return Response.json({ error: "طلب غير صحيح" }, { status: 400 });
      const linked = await linkExistingParent({ halaqahId: teacher.halaqahId, studentId, parentId });
      if (!linked.ok) {
        const error = linked.code === "student_not_found" ? STUDENT_NOT_FOUND : "الحساب غير موجود";
        return Response.json({ error }, { status: 404 });
      }
      await logSecurityEvent({
        event: "account.parent_link",
        actorKind: "teacher",
        actorId: teacher.id,
        details: { halaqahId: teacher.halaqahId, studentId, targetId: linked.parentId },
      });
      return Response.json({ ok: true, linked: true });
    }

    const name = bodyString(body, "name").trim().slice(0, 80);
    const username = normalizeParentUsername(bodyString(body, "username"));
    const password = bodyString(body, "password");
    const rawEmail = normalizeParentEmail(bodyString(body, "email"));

    if (!name) return Response.json({ error: "اسم ولي الأمر مطلوب" }, { status: 400 });
    const usernameError = validateParentUsername(username);
    if (usernameError) return Response.json({ error: usernameError }, { status: 400 });
    const passwordError = validateParentPassword(password);
    if (passwordError) return Response.json({ error: passwordError }, { status: 400 });
    if (rawEmail !== "" && !isValidParentEmail(rawEmail)) {
      return Response.json({ error: "البريد الإلكتروني غير صحيح" }, { status: 400 });
    }

    const result = await createParentWithUsername({
      halaqahId: teacher.halaqahId,
      teacherId: teacher.id,
      studentId,
      name,
      username,
      email: rawEmail === "" ? null : rawEmail,
      passwordHash: hashPassword(password),
    });
    if (!result.ok) {
      if (result.code === "STUDENT_NOT_FOUND") return Response.json({ error: STUDENT_NOT_FOUND }, { status: 404 });
      if (result.code === "USERNAME_TAKEN") {
        return Response.json({ error: "اسم الدخول مستخدم من قبل", code: "USERNAME_TAKEN" }, { status: 409 });
      }
      return Response.json(
        { error: "يوجد حساب بهذا البريد — اربطه بالطالب بدل إنشاء حساب جديد", code: "EMAIL_EXISTS" },
        { status: 409 },
      );
    }

    await logSecurityEvent({
      event: "account.parent_create",
      actorKind: "teacher",
      actorId: teacher.id,
      details: { halaqahId: teacher.halaqahId, studentId, targetId: result.parentId },
    });
    return Response.json({ ok: true, parentId: result.parentId });
  } catch (error) {
    return errorResponse("students-parent-account:post", error);
  }
}
