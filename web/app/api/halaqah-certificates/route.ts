import { currentTeacher, unauthorized } from "@/lib/auth";
import { errorResponse } from "@/lib/error-response";
import { listHalaqahCertificates } from "@/lib/halaqah-certificates";

/*
  قائمة شهادات الحلقة المستقلة السابقة (009 مهمة 13): قراءة تاريخية بلا بوابة ميزة ولا جامع.
  للمعلّم المسجّل دخولاً وحلقته فقط — قبل الانضمام لجامع وبعده.
*/

export async function GET() {
  const teacher = await currentTeacher();
  if (!teacher) return unauthorized();

  try {
    const certificates = await listHalaqahCertificates(teacher.halaqahId);
    return Response.json({ certificates });
  } catch (error) {
    return errorResponse("halaqah-certificates.list", error);
  }
}