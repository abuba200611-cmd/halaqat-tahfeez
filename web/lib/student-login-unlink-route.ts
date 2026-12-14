import { logSecurityEvent, type SecurityAuditInput } from "./audit-log";
import { guardImpersonation } from "./dev-impersonation";
import { errorResponse } from "./error-response";
import { checkRateLimit, rateLimited } from "./rate-limit";
import { previewUnlink, unlinkStudentLogin, type UnlinkResult } from "./student-login-unlink-db";
import { buildUnlinkAuditDetail } from "./student-login-unlink";

/*
  008 — منطق المسارين المشتركين (مشرف الحلقة / مدير الجامع). كل مسار يتحقق من صلاحيته ويحدّد النطاق
  (halaqahId من الجلسة أو من الجامع)، ثم يستدعي هنا: التحقق من المدخل، حدّ المعدّل، الفكّ، سجل الأمان.
  الرد عند النجاح `{ ok: true }` فقط (FR-012).
*/

export type UnlinkScope = {
  halaqahId: number;
  mosqueId: number | null;
  actor: { kind: SecurityAuditInput["actorKind"]; id: number | null };
};

const MAX_ID_LENGTH = 200;

function bad(error: string, status = 400): Response {
  return Response.json({ error }, { status });
}

function failure(reason: Extract<UnlinkResult, { ok: false }>["reason"] | "target_ineligible"): Response {
  switch (reason) {
    case "not_found":
      return bad("الطالب غير موجود", 404);
    case "no_login":
      return bad("هذا الطالب ليس له حساب", 409);
    case "target_ineligible":
      return bad("لا يمكن النقل إلى هذا الطالب: يجب أن يكون في الحلقة نفسها وبلا حساب", 409);
    case "link_time_unknown":
      return bad("لا نعرف متى رُبط الحساب، فلا يمكن نقل الأوراد");
  }
}

function idParam(value: unknown): string | null {
  return typeof value === "string" && value.trim() !== "" && value.length <= MAX_ID_LENGTH ? value.trim() : null;
}

/** GET ?studentId=S[&target=T] — معاينة قبل التأكيد */
export async function handleUnlinkPreview(scope: UnlinkScope, request: Request): Promise<Response> {
  const url = new URL(request.url);
  const studentId = idParam(url.searchParams.get("studentId"));
  if (!studentId) return bad("معرّف الطالب مفقود");
  const rawTarget = url.searchParams.get("target");
  const target = rawTarget === null || rawTarget === "" ? null : idParam(rawTarget);
  if (rawTarget && !target) return bad("معرّف الطالب الهدف غير صالح");

  try {
    const preview = await previewUnlink(scope.halaqahId, studentId, target, scope.mosqueId);
    if (!preview.ok) return failure(preview.reason);
    const { ok: _ok, ...body } = preview;
    void _ok;
    return Response.json(body, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return errorResponse("students-unlink-login:get", error);
  }
}

/** POST { studentId, mode, targetStudentId?, moveActivity? } */
export async function handleUnlinkExecute(scope: UnlinkScope, request: Request): Promise<Response> {
  // فكّ دخول طالب = إجراء هدّام — ممنوع أثناء «عرض كـ»
  const impBlocked = await guardImpersonation();
  if (impBlocked) return impBlocked;

  if (!(await checkRateLimit(`unlink-login:${scope.actor.kind}:${scope.actor.id ?? "dev"}`, 20, 3600))) {
    return rateLimited();
  }

  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body || typeof body !== "object") return bad("مدخل غير صالح");
  const studentId = idParam(body.studentId);
  if (!studentId) return bad("معرّف الطالب مفقود");
  if (body.mode !== "unlink" && body.mode !== "move") return bad("نوع الإجراء غير صالح");
  if (body.moveActivity !== undefined && typeof body.moveActivity !== "boolean") return bad("مدخل غير صالح");

  let target: { studentId: string; moveActivity: boolean } | undefined;
  if (body.mode === "move") {
    const targetStudentId = idParam(body.targetStudentId);
    if (!targetStudentId) return bad("اختر الطالب الذي سينتقل إليه الحساب");
    target = { studentId: targetStudentId, moveActivity: body.moveActivity === true };
  } else if (body.targetStudentId !== undefined || body.moveActivity === true) {
    return bad("خيارات النقل لا تصح مع «فكّ فقط»");
  }

  try {
    const result = await unlinkStudentLogin({
      halaqahId: scope.halaqahId,
      studentId,
      mosqueId: scope.mosqueId,
      target,
    });
    if (!result.ok) return failure(result.reason);

    await logSecurityEvent({
      event: "student_login.unlink",
      actorKind: scope.actor.kind,
      actorId: scope.actor.id,
      details: buildUnlinkAuditDetail({
        halaqahId: scope.halaqahId,
        mosqueId: scope.mosqueId,
        studentId,
        mode: result.mode,
        targetStudentId: target?.studentId ?? null,
        kinds: result.kinds,
        previousSource: result.previousSource,
        movedWards: result.movedWards,
        movedAttendance: result.movedAttendance,
      }),
    });
    return Response.json({ ok: true });
  } catch (error) {
    return errorResponse("students-unlink-login:post", error);
  }
}
