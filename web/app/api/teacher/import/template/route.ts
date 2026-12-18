import { currentTeacher, unauthorized } from "@/lib/auth";
import { requirePermission } from "@/lib/team/authz";
import { templateResponse } from "@/lib/enrollment-api";

/** قالب CSV للمعلّم (بلا عمود الحلقة) */
export async function GET() {
  const teacher = await currentTeacher();
  if (!teacher) return unauthorized();
  const denied = await requirePermission(teacher, "students.import");
  if (denied) return denied;
  return templateResponse(false);
}
