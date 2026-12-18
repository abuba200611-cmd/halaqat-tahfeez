import { currentTeacher, unauthorized } from "@/lib/auth";
import { guardImpersonation } from "@/lib/dev-impersonation";
import { errorResponse } from "@/lib/error-response";
import { checkRateLimit, rateLimited } from "@/lib/rate-limit";
import { riyadhTodayISO } from "@/lib/riyadh-date";
import { loadTeacherAccess } from "@/lib/team/authz";
import type { Teacher } from "@/lib/db";
import { createPersonalWard, listOwnPersonalWards, updateOwnPersonalWard } from "@/lib/personal-ward-db";
import { LOCKED_EDIT_MESSAGE, PERSONAL_WARD_RATE, parsePersonalWardBody } from "@/lib/personal-ward";

/*
  وردي (009 US4، FR-035/039/040/041/042، contracts/personal-wards-api.md): المعلّم يسجّل حفظه ومراجعته هو.
  - للمعلّم (assistant) فقط؛ المشرف ماله ورد (قرار المالك 2026-12-15) ⇒ 403.
  - المعلّم والحلقة من الجلسة حصراً، ولا studentId؛ الورد لصاحبه فقط (teacher_id = المعلّم).
  - متاح في أي حلقة بصلاحيات فردية (مستقلة أو بدأت مستقلة) بلا صلاحية ممنوحة؛ حلقة الجامع الأصلية ⇒ 403.
  - لا webhooks ولا إشعار ولي أمر ولا عدّاد: يمرّ على lib/personal-ward-db فقط (T127 يثبت العزل).
  الموقوف لا يمرّ: currentTeacher يرفضه.
*/

const NOT_AVAILABLE = "وردي متاح للحلقات المستقلة فقط";
const TEACHERS_ONLY = "الورد الشخصي للمعلّمين فقط";

async function guard(write: boolean): Promise<{ teacher: Teacher; denied: null } | { teacher: null; denied: Response }> {
  const teacher = await currentTeacher();
  if (!teacher) return { teacher: null, denied: unauthorized() };
  // قرار المالك 2026-12-15: «المشرف ماله ورد» — المشرف يتابع أوراد المعلّمين فقط
  if (teacher.role === "supervisor") return { teacher: null, denied: Response.json({ error: TEACHERS_ONLY, code: "TEACHERS_ONLY" }, { status: 403 }) };
  const access = await loadTeacherAccess(teacher);
  if (!access.scoped) return { teacher: null, denied: Response.json({ error: NOT_AVAILABLE, code: "NOT_AVAILABLE" }, { status: 403 }) };
  if (write) {
    const blocked = await guardImpersonation();
    if (blocked) return { teacher: null, denied: blocked };
    if (!(await checkRateLimit(`my-ward:${teacher.id}`, PERSONAL_WARD_RATE.max, PERSONAL_WARD_RATE.windowSeconds))) {
      return { teacher: null, denied: rateLimited() };
    }
  }
  return { teacher, denied: null };
}

export async function GET() {
  const { teacher, denied } = await guard(false);
  if (denied) return denied;
  try {
    const wards = await listOwnPersonalWards(teacher.halaqahId, teacher.id);
    return Response.json({ wards });
  } catch (error) {
    return errorResponse("my-wards:get", error);
  }
}

export async function POST(request: Request) {
  const { teacher, denied } = await guard(true);
  if (denied) return denied;
  try {
    const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
    const input = parsePersonalWardBody(body, riyadhTodayISO());
    const id = await createPersonalWard(teacher.halaqahId, teacher.id, input);
    return Response.json({ ok: true, id });
  } catch (error) {
    return errorResponse("my-wards:post", error);
  }
}

export async function PUT(request: Request) {
  const { teacher, denied } = await guard(true);
  if (denied) return denied;
  try {
    const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
    const id = Number(body.id);
    if (!Number.isInteger(id) || id <= 0) return Response.json({ error: "معرّف الورد غير صحيح" }, { status: 400 });
    const input = parsePersonalWardBody(body, riyadhTodayISO());
    const outcome = await updateOwnPersonalWard(teacher.halaqahId, teacher.id, id, input);
    if (outcome === "not_found") return Response.json({ error: "الورد غير موجود" }, { status: 404 });
    if (outcome === "locked") return Response.json({ error: LOCKED_EDIT_MESSAGE, code: "LOCKED" }, { status: 409 });
    return Response.json({ ok: true, id });
  } catch (error) {
    return errorResponse("my-wards:put", error);
  }
}
