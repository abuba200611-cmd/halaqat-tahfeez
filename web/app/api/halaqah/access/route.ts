import { currentTeacher, unauthorized } from "@/lib/auth";
import { errorResponse } from "@/lib/error-response";
import { findHalaqahMosque } from "@/lib/mosque/db";
import { loadTeacherAccess } from "@/lib/team/authz";

/*
  نقطة التحقق للواجهة (contracts/features-and-access-api.md): دور المعلّم وصلاحياته الفعّالة وميزات حلقته.
  الحلقة من الجلسة حصراً. حلقة جامع أصلية ⇒ permissionScoped=false وقوائم فارغة (الواجهة لا تُصفّي).
  لا بيانات شخصية. القراءة فقط؛ لا يتغير بها سلوك أي مسار.
*/

export async function GET() {
  const teacher = await currentTeacher();
  if (!teacher) return unauthorized();

  try {
    const [access, mosque] = await Promise.all([loadTeacherAccess(teacher), findHalaqahMosque(teacher.halaqahId)]);
    return Response.json({
      role: teacher.role,
      permissionScoped: access.scoped,
      features: access.scoped ? access.features : {},
      permissions: access.scoped ? access.permissions : {},
      mosque: mosque ? { id: mosque.id, name: mosque.name } : null,
    });
  } catch (error) {
    return errorResponse("halaqah.access", error);
  }
}
