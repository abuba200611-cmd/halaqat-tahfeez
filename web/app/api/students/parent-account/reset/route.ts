import { logSecurityEvent } from "@/lib/audit-log";
import { hashPassword } from "@/lib/auth";
import { errorResponse } from "@/lib/error-response";
import { normalizeParentUsername, validateParentPassword, validateParentUsername } from "@/lib/parent-accounts";
import { resetParentPassword } from "@/lib/parent-db";
import { accountsGuard, bodyString } from "../../_accounts-guard";

/**
 * المشرف يعيد تعيين كلمة مرور ولي أنشأته حلقته (FR-091) وله اختيارياً تغيير اسم الدخول: يُبطل جلساته
 * (session_version+1)، والكلمة الجديدة تُعرض للمشرف مرة واحدة من واجهته ولا تُعاد هنا ولا تُسجَّل.
 * ولي غير مرتبط بحلقتك ⇒ 404.
 */
export async function POST(request: Request) {
  const guard = await accountsGuard("accounts.parent_create", "إعادة تعيين كلمة ولي الأمر لمشرف الحلقة فقط");
  if (guard.denied) return guard.denied;
  const { teacher } = guard;

  try {
    const body = (await request.json()) as Record<string, unknown>;
    const parentId = Number(body.parentId);
    const password = bodyString(body, "password");
    const rawUsername = bodyString(body, "username");
    if (!Number.isInteger(parentId) || parentId <= 0) return Response.json({ error: "طلب غير صحيح" }, { status: 400 });
    const passwordError = validateParentPassword(password);
    if (passwordError) return Response.json({ error: passwordError }, { status: 400 });

    let username: string | undefined;
    if (rawUsername.trim() !== "") {
      username = normalizeParentUsername(rawUsername);
      const usernameError = validateParentUsername(username);
      if (usernameError) return Response.json({ error: usernameError }, { status: 400 });
    }

    const result = await resetParentPassword({
      halaqahId: teacher.halaqahId,
      parentId,
      passwordHash: hashPassword(password),
      username,
    });
    if (!result.ok) {
      if (result.code === "username_taken") {
        return Response.json({ error: "اسم الدخول مستخدم من قبل", code: "USERNAME_TAKEN" }, { status: 409 });
      }
      return Response.json({ error: "ولي الأمر غير مرتبط بطالب من حلقتك" }, { status: 404 });
    }

    await logSecurityEvent({
      event: "account.parent_reset",
      actorKind: "teacher",
      actorId: teacher.id,
      details: { halaqahId: teacher.halaqahId, targetId: parentId },
    });
    return Response.json({ ok: true });
  } catch (error) {
    return errorResponse("students-parent-account-reset:post", error);
  }
}
