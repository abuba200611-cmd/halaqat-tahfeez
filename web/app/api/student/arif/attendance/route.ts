import { currentStudent, studentUnauthorized } from "@/lib/auth";
import { listDayForStudentDuty, setAttendanceAsStudent } from "@/lib/attendance-db";
import { isAttendanceStatus } from "@/lib/attendance";
import { logServerError } from "@/lib/dev-error-log";
import { checkRateLimit, rateLimited } from "@/lib/rate-limit";
import { riyadhTodayISO } from "@/lib/riyadh-date";
import { requireStudentPermission } from "@/lib/team/authz";
import { attendanceRecordedPayload } from "@/lib/webhooks";
import { emitHalaqahEvent } from "@/lib/webhooks-db";

/*
  009 US8 — تسجيل الحضور بالعريف (contracts/attendance-arif-api.md؛ قرار المالك: الحالات الأربع حاضر/متأخر/مستأذن/غائب).
  الصلاحية attendance.record تُفحص عند كل طلب (الإيقاف/الحذف/فكّ الدخول/السحب تسري فوراً). الحلقة والعريف من
  الجلسة فقط، واليوم من الخادم (الرياض) ولا يُقبل من العميل. لا إشعار ولي أمر ولا سُلّم غياب — حدث attendance.recorded وحده.
  القراءة بلا جوال/أوراد/ملاحظات.
*/

const PERMISSION = "attendance.record";

const bad = (error: string) => Response.json({ error }, { status: 400 });

/** أسماء طلاب الحلقة الفعّالين وحالة اليوم (واحدة من الأربع أو null) وهل هي مقفولة */
export async function GET() {
  const student = await currentStudent();
  if (!student) return studentUnauthorized();
  const denied = await requireStudentPermission(student, PERMISSION);
  if (denied) return denied;

  const date = riyadhTodayISO();
  const students = await listDayForStudentDuty(student.teacherId, date);
  return Response.json({ date, students });
}

/** يسجّل حالة طالب واحد لليوم (حفظ عند كل ضغطة) */
export async function PUT(request: Request) {
  const student = await currentStudent();
  if (!student) return studentUnauthorized();
  const denied = await requireStudentPermission(student, PERMISSION);
  if (denied) return denied;

  if (!(await checkRateLimit(`arif:${student.id}`, 300, 3600))) return rateLimited();

  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  const studentId = typeof body?.studentId === "string" ? body.studentId.trim() : "";
  if (!studentId) return bad("الطالب مفقود");
  if (!isAttendanceStatus(body?.status)) return bad("حالة غير صحيحة");
  const status = body.status;

  const date = riyadhTodayISO();
  try {
    const result = await setAttendanceAsStudent(student.teacherId, student.id, studentId, date, status);
    if (!result.ok) {
      if (result.reason === "locked") {
        return Response.json({ error: "سجّله المعلّم — لا يمكنك تعديله", code: "LOCKED" }, { status: 409 });
      }
      return Response.json({ error: "طالب غير موجود" }, { status: 404 });
    }

    await emitHalaqahEvent(
      student.teacherId,
      "attendance.recorded",
      attendanceRecordedPayload(student.teacherId, date, [{ studentId, status }]),
    );
    return Response.json({ ok: true });
  } catch (error) {
    await logServerError("arif-attendance:put", error);
    throw error;
  }
}
