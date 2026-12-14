import { paramNotFound, parsePositiveIntParam } from "@/lib/mosque/api-gate";
import { unauthorized } from "@/lib/mosque/admin-auth";
import { canAccessMosque } from "@/lib/mosque/access";
import { currentMosqueActor } from "@/lib/mosque/actor";
import { getHalaqah, getMosque } from "@/lib/mosque/db";
import { handleUnlinkExecute, handleUnlinkPreview, type UnlinkScope } from "@/lib/student-login-unlink-route";

/*
  008 — فكّ دخول طالب من حلقات جامع (مدير الجامع): الحلقة يجب أن تتبع الجامع وإلا 404 موحّدة
  مع غير الموجودة (لا كشف لحلقات الجوامع الأخرى).
*/

type Params = { params: Promise<{ id: string; halaqahId: string }> };

async function scopeOrResponse(params: Params["params"]): Promise<UnlinkScope | Response> {
  const { id, halaqahId: rawHalaqahId } = await params;
  const mosqueId = parsePositiveIntParam(id);
  const halaqahId = parsePositiveIntParam(rawHalaqahId);
  if (mosqueId === null || halaqahId === null) return paramNotFound();
  if (!(await canAccessMosque(mosqueId))) return unauthorized();
  if (!(await getMosque(mosqueId))) return Response.json({ error: "الجامع غير موجود" }, { status: 404 });
  const halaqah = await getHalaqah(halaqahId);
  if (!halaqah || halaqah.mosqueId !== mosqueId) return Response.json({ error: "الحلقة غير موجودة" }, { status: 404 });
  const actor = await currentMosqueActor();
  return { halaqahId, mosqueId, actor: { kind: actor.kind, id: actor.id } };
}

export async function GET(request: Request, { params }: Params) {
  const scope = await scopeOrResponse(params);
  if (scope instanceof Response) return scope;
  return handleUnlinkPreview(scope, request);
}

export async function POST(request: Request, { params }: Params) {
  const scope = await scopeOrResponse(params);
  if (scope instanceof Response) return scope;
  return handleUnlinkExecute(scope, request);
}
