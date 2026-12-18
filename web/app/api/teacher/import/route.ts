import { currentTeacher, unauthorized } from "@/lib/auth";
import { requirePermission } from "@/lib/team/authz";
import { guardImpersonation } from "@/lib/dev-impersonation";
import { handleImport } from "@/lib/enrollment-api";
import { teacherImportAccess } from "@/lib/mosque/enrollment-db";

/*
  استيراد المعلّم لطلاب حلقته فقط: الحلقة والجامع من جلسته حصراً (لا يُقبل أي معرّف
  من العميل، وعمود «الحلقة» في الملف يُتجاهل) فلا يمكنه الإدراج بحلقة غيره.
  حلقة بلا جامع: مسموح دائماً. حلقة بجامع: فقط إن فعّل الجامع الميزة.
  GET يخبر الواجهة إن كان الاستيراد متاحاً لهذه الحلقة.
*/
export async function GET() {
  const teacher = await currentTeacher();
  if (!teacher) return unauthorized();
  const denied = await requirePermission(teacher, "students.import");
  if (denied) return denied;
  return Response.json({ enabled: (await teacherImportAccess(teacher.halaqahId)) !== null });
}

export async function POST(request: Request) {
  const teacher = await currentTeacher();
  if (!teacher) return unauthorized();
  const denied = await requirePermission(teacher, "students.import");
  if (denied) return denied;

  const blocked = await guardImpersonation();
  if (blocked) return blocked;

  const access = await teacherImportAccess(teacher.halaqahId);
  if (access === null) return Response.json({ error: "استيراد الطلاب غير مفعّل لجامع حلقتك" }, { status: 404 });

  return handleImport(request, {
    mosqueId: access.mosqueId,
    scope: { kind: "teacher", halaqahId: teacher.halaqahId },
    rateKey: `teacher:${teacher.halaqahId}`,
  });
}
