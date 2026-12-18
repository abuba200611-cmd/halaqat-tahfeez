import { currentTeacher, unauthorized } from "@/lib/auth";
import { guardImpersonation } from "@/lib/dev-impersonation";
import { errorResponse } from "@/lib/error-response";
import { loadHalaqahScope, resolveHalaqahFeature } from "@/lib/halaqah-access-db";
import {
  REGISTRATION_FEATURE,
  countPendingRegistrationRequests,
  getOrCreateRegistrationCode,
  rotateRegistrationCode,
} from "@/lib/halaqah-registration-db";
import { checkRateLimit, rateLimited } from "@/lib/rate-limit";
import { requireSupervisorAction } from "@/lib/team/authz";

/*
  رابط التسجيل العام للحلقة المستقلة (009 US5، FR-045/106). للمشرف فقط (إجراء halaqah.features).
  GET: الرابط وحالته (مفتوح/مغلق) وعدد الطلبات بانتظار القرار. POST { rotate? }: رابط جديد يُبطل القديم.
  الإغلاق/الفتح = تبديل ميزة «التسجيل العام» من PATCH /api/halaqah/features (بضغطة واحدة)؛ الطلبات الواردة تبقى محفوظة.
  الحلقة من الجلسة حصراً؛ حلقة بجامع ⇒ 404.
*/

const SUPERVISOR_ACTION = "halaqah.features";

async function standaloneGuard(halaqahId: number): Promise<Response | null> {
  const scope = await loadHalaqahScope(halaqahId);
  if (!scope) return Response.json({ error: "الحلقة غير موجودة" }, { status: 404 });
  if (scope.mosqueId !== null) return Response.json({ error: "التسجيل العام يتولاه الجامع" }, { status: 404 });
  return null;
}

async function payload(request: Request, halaqahId: number, code: string) {
  const [open, pending] = await Promise.all([
    resolveHalaqahFeature(halaqahId, REGISTRATION_FEATURE),
    countPendingRegistrationRequests(halaqahId),
  ]);
  return { link: `${new URL(request.url).origin}/r/${encodeURIComponent(code)}`, open, pending };
}

export async function GET(request: Request) {
  const teacher = await currentTeacher();
  if (!teacher) return unauthorized();
  try {
    const denied = await requireSupervisorAction(teacher, SUPERVISOR_ACTION);
    if (denied) return denied;
    const notStandalone = await standaloneGuard(teacher.halaqahId);
    if (notStandalone) return notStandalone;

    const code = await getOrCreateRegistrationCode(teacher.halaqahId);
    if (!code) return Response.json({ error: "الرابط غير متاح" }, { status: 404 });
    return Response.json(await payload(request, teacher.halaqahId, code));
  } catch (error) {
    return errorResponse("halaqah.registration-link.get", error);
  }
}

export async function POST(request: Request) {
  const teacher = await currentTeacher();
  if (!teacher) return unauthorized();
  const blocked = await guardImpersonation();
  if (blocked) return blocked;
  try {
    const denied = await requireSupervisorAction(teacher, SUPERVISOR_ACTION);
    if (denied) return denied;
    const notStandalone = await standaloneGuard(teacher.halaqahId);
    if (notStandalone) return notStandalone;
    if (!(await checkRateLimit(`registration-link:${teacher.id}`, 30, 3600))) return rateLimited();

    const body = (await request.json().catch(() => ({}))) as { rotate?: unknown };
    const code =
      body.rotate === true ? await rotateRegistrationCode(teacher.halaqahId) : await getOrCreateRegistrationCode(teacher.halaqahId);
    if (!code) return Response.json({ error: "الرابط غير متاح" }, { status: 404 });
    return Response.json(await payload(request, teacher.halaqahId, code));
  } catch (error) {
    return errorResponse("halaqah.registration-link.post", error);
  }
}
