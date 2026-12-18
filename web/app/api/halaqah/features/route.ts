import { logSecurityEvent } from "@/lib/audit-log";
import { currentTeacher, unauthorized } from "@/lib/auth";
import { guardImpersonation } from "@/lib/dev-impersonation";
import { errorResponse } from "@/lib/error-response";
import { getHalaqahFeatureStates, loadHalaqahScope, setHalaqahFeature } from "@/lib/halaqah-access-db";
import { getAnyFeature, standaloneFeatureCards } from "@/lib/mosque/features";
import { checkRateLimit, rateLimited } from "@/lib/rate-limit";
import { requireSupervisorAction } from "@/lib/team/authz";
import { logTeamEvent } from "@/lib/team/events-db";

/*
  مميزات حلقتي (contracts/features-and-access-api.md): المشرف وحده يعرض ويبدّل ميزات حلقته المستقلة.
  الحلقة من الجلسة حصراً. حلقة بجامع ⇒ 404 (إعدادات الجامع تتولّى). التعطيل لا يمسّ بيانات الميزة (FR-008)
  ويسري عند الطلب التالي لأي عضو (لا تخزين مؤقت عبر الطلبات).
*/

const MOSQUE_MESSAGE = "إعدادات الميزات تتولاها إعدادات الجامع";
const SUPERVISOR_ACTION = "halaqah.features";

/** حلقة بلا جامع؟ null = مسموح، وإلا الرد الجاهز */
async function requireStandaloneHalaqah(halaqahId: number): Promise<Response | null> {
  const scope = await loadHalaqahScope(halaqahId);
  if (!scope) return Response.json({ error: "الحلقة غير موجودة" }, { status: 404 });
  if (scope.mosqueId !== null) return Response.json({ error: MOSQUE_MESSAGE }, { status: 404 });
  return null;
}

export async function GET() {
  const teacher = await currentTeacher();
  if (!teacher) return unauthorized();

  try {
    const denied = await requireSupervisorAction(teacher, SUPERVISOR_ACTION);
    if (denied) return denied;
    const notStandalone = await requireStandaloneHalaqah(teacher.halaqahId);
    if (notStandalone) return notStandalone;

    const states = await getHalaqahFeatureStates(teacher.halaqahId);
    const cards = standaloneFeatureCards(states).map(({ feature, enabled, toggleable }) => ({
      key: feature.key,
      nameAr: feature.nameAr,
      descriptionAr: feature.descriptionAr,
      status: feature.standalone.status === "soon" ? "soon" : "ready",
      enabled,
      toggleable,
    }));
    return Response.json({ cards });
  } catch (error) {
    return errorResponse("halaqah.features.get", error);
  }
}

export async function PATCH(request: Request) {
  const teacher = await currentTeacher();
  if (!teacher) return unauthorized();

  const blocked = await guardImpersonation();
  if (blocked) return blocked;

  try {
    const denied = await requireSupervisorAction(teacher, SUPERVISOR_ACTION);
    if (denied) return denied;
    const notStandalone = await requireStandaloneHalaqah(teacher.halaqahId);
    if (notStandalone) return notStandalone;

    if (!(await checkRateLimit(`halaqah-features:${teacher.id}`, 60, 3600))) return rateLimited();

    const body = (await request.json().catch(() => ({}))) as { key?: unknown; enabled?: unknown };
    const feature = typeof body.key === "string" ? getAnyFeature(body.key) : undefined;
    if (!feature) return Response.json({ error: "ميزة غير معروفة" }, { status: 400 });
    // للجامع فقط أو مؤجَّلة: لا وجود لها في «مميزات حلقتي»
    if (feature.scope === "mosque" || feature.standalone.status === "mosque_only" || feature.standalone.status === "deferred") {
      return Response.json({ error: "هذه الميزة غير متاحة للحلقة" }, { status: 404 });
    }
    if (feature.standalone.status === "soon") {
      return Response.json({ error: "هذه الميزة قريباً — لا يمكن تفعيلها الآن", code: "FEATURE_SOON" }, { status: 409 });
    }
    if (typeof body.enabled !== "boolean") {
      return Response.json({ error: "قيمة enabled يجب أن تكون true/false" }, { status: 400 });
    }

    await setHalaqahFeature(teacher.halaqahId, feature.key, body.enabled, teacher.id);
    // الأثر الجانبي لا يُفشل الطلب: التسجيلان يبتلعان أخطاءهما
    await logSecurityEvent({
      event: "halaqah.feature_change",
      actorKind: "teacher",
      actorId: teacher.id,
      details: { halaqahId: teacher.halaqahId, featureKey: feature.key, enabled: body.enabled },
    });
    await logTeamEvent({
      halaqahId: teacher.halaqahId,
      actorTeacherId: teacher.id,
      kind: body.enabled ? "feature.enable" : "feature.disable",
      subjectKind: "feature",
      subjectId: feature.key,
      detail: { featureKey: feature.key, enabled: body.enabled },
    });
    return Response.json({ ok: true, enabled: body.enabled });
  } catch (error) {
    return errorResponse("halaqah.features.patch", error);
  }
}
