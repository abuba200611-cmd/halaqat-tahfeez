import { currentTeacher, unauthorized } from "@/lib/auth";
import { isMissingSchemaError } from "@/lib/db-missing";
import { errorResponse } from "@/lib/error-response";
import { getHalaqahCertificate } from "@/lib/halaqah-certificates";

/*
  شهادة حلقة واحدة للطباعة (009 مهمة 13): قراءة تاريخية بلا بوابة ميزة ولا جامع.
  الشهادة يجب أن تخص حلقة المعلّم؛ غير ذلك أو مخطط ناقص ⇒ 404.
*/

export async function GET(_request: Request, context: { params: Promise<{ certId: string }> }) {
  const teacher = await currentTeacher();
  if (!teacher) return unauthorized();

  const { certId } = await context.params;
  const id = Number(certId);
  if (!Number.isInteger(id) || id < 1) {
    return Response.json({ error: "معرّف الشهادة غير صالح" }, { status: 400 });
  }

  try {
    const certificate = await getHalaqahCertificate(teacher.halaqahId, id);
    if (!certificate) return Response.json({ error: "الشهادة غير موجودة" }, { status: 404 });
    return Response.json({ certificate });
  } catch (error) {
    if (isMissingSchemaError(error)) return Response.json({ error: "الشهادة غير موجودة" }, { status: 404 });
    return errorResponse("halaqah-certificates.get", error);
  }
}