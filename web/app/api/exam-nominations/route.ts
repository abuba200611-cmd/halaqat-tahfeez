import { currentTeacher, unauthorized } from "@/lib/auth";
import type { Teacher } from "@/lib/db";
import { guardImpersonation } from "@/lib/dev-impersonation";
import { errorResponse } from "@/lib/error-response";
import { listHalaqahCertificates } from "@/lib/halaqah-certificates";
import {
  HALAQAH_EXAMS_FEATURE,
  createHalaqahNomination,
  findHalaqahStudent,
  getHalaqahExamType,
  halaqahDeductions,
  listActiveHalaqahExamTypes,
  listHalaqahNominations,
  listHalaqahResults,
} from "@/lib/halaqah-exams-db";
import { checkRateLimit, rateLimited } from "@/lib/rate-limit";
import { requireFeature, requirePermission } from "@/lib/team/authz";
import { getHalaqah, isFeatureEnabled } from "@/lib/mosque/db";
import { text } from "@/lib/mosque/api-gate";
import {
  createNomination,
  findStudentInHalaqah,
  getExamConfig,
  getExamType,
  listActiveExamTypes,
  listExamTypes,
  listNominationsByHalaqah,
  listScoringSessionsForTeacher,
  seedDefaultExamTypes,
} from "@/lib/mosque/exams-db";
import { DEFAULT_EXAM_CONFIG, validateJuzRange } from "@/lib/mosque/exams";

/*
  الاختبارات لواجهة المعلّم — جامعه هو جامع حلقته (halaqahs.mosque_id)،
  فالمعلم بجامع معطّلة ميزته يرى 404، وطلابه المرشَّحون طلاب حلقته حصراً.
  الحلقة المستقلة (بلا جامع، 009 US5): المشرف هو الممتحِن؛ تُقرأ وتُكتب جداول halaqah_exam_*
  (lib/halaqah-exams-db) خلف ميزة «exams» وصلاحية «exams.manage»، وكل شيء بمعرّف حلقة الجلسة.
*/

async function teacherMosqueId(halaqahId: number): Promise<number | null> {
  const halaqah = await getHalaqah(halaqahId);
  return halaqah?.mosqueId ?? null;
}

/** أنواع جامعي + ترشيحات حلقتي + جلساتي كممتحن */
export async function GET() {
  const teacher = await currentTeacher();
  if (!teacher) return unauthorized();

  const mosqueId = await teacherMosqueId(teacher.halaqahId);
  if (mosqueId === null) return standaloneList(teacher);
  if (!(await isFeatureEnabled(mosqueId, "exams"))) {
    return Response.json({ error: "الاختبارات غير مفعّلة لجامع حلقتك" }, { status: 404 });
  }

  const config = await getExamConfig(mosqueId);
  const types = await listExamTypes(mosqueId);
  const activeTypes = types.length > 0 ? await listActiveExamTypes(mosqueId) : await seedDefaultExamTypes(mosqueId, config);

  const [nominations, sessions] = await Promise.all([
    listNominationsByHalaqah(teacher.halaqahId),
    listScoringSessionsForTeacher(teacher.id),
  ]);
  return Response.json({ types: activeTypes, nominations, sessions });
}

/** ترشيح طالب من حلقتي — النوع من جامعنا والنطاق بطول النوع */
export async function POST(request: Request) {
  const teacher = await currentTeacher();
  if (!teacher) return unauthorized();
  // حلقة الجامع الأصلية: تمرير بلا فحص (الصلاحيات الفردية لا تسري عليها)
  const denied = await requirePermission(teacher, "exams.manage");
  if (denied) return denied;

  const mosqueId = await teacherMosqueId(teacher.halaqahId);
  if (mosqueId === null) return standaloneNominate(request, teacher);
  if (!(await isFeatureEnabled(mosqueId, "exams"))) {
    return Response.json({ error: "الاختبارات غير مفعّلة لجامع حلقتك" }, { status: 404 });
  }

  const config = await getExamConfig(mosqueId);
  if (!(await checkRateLimit(`exam-nominate:${teacher.id}`, config.nominationsPerHourPerTeacher, 3600))) {
    return rateLimited();
  }

  const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
  const typeId = Number(body.typeId);
  if (!Number.isInteger(typeId) || typeId < 1) return Response.json({ error: "نوع الاختبار مطلوب" }, { status: 400 });

  const type = await getExamType(mosqueId, typeId);
  if (!type || !type.active) return Response.json({ error: "نوع الاختبار غير موجود" }, { status: 404 });

  const studentId = typeof body.studentId === "string" ? body.studentId.trim() : "";
  if (!studentId) return Response.json({ error: "الطالب مطلوب" }, { status: 400 });
  const student = await findStudentInHalaqah(teacher.halaqahId, studentId);
  if (!student) return Response.json({ error: "الطالب ليس من حلقتك" }, { status: 404 });

  const range = validateJuzRange(body.juzFrom, body.juzTo, type.juzCount);
  if ("error" in range) return Response.json({ error: range.error }, { status: 400 });

  const outcome = await createNomination(mosqueId, {
    typeId,
    halaqahId: teacher.halaqahId,
    studentId,
    juzFrom: range.from,
    juzTo: range.to,
    nominatedBy: teacher.id,
    note: text(body.note, 300),
  });
  if (outcome === "duplicate") return Response.json({ error: "هذا الترشيح قائم أصلاً بانتظار الاختبار" }, { status: 409 });
  if (outcome === "invalid") return Response.json({ error: "تعذّر إنشاء الترشيح" }, { status: 400 });
  return Response.json({ nomination: outcome }, { status: 201 });
}

// ————— الحلقة المستقلة (بلا جامع): المشرف ممتحِن —————

/** أنواع الحلقة (بقواعد خصمها) + ترشيحاتها + نتائجها + شهاداتها */
async function standaloneList(teacher: Teacher): Promise<Response> {
  try {
    const gate = await requireFeature(teacher.halaqahId, HALAQAH_EXAMS_FEATURE);
    if (gate) return gate;
    const canManage = (await requirePermission(teacher, "exams.manage")) === null;
    const [types, nominations, results, certificates] = await Promise.all([
      listActiveHalaqahExamTypes(teacher.halaqahId),
      listHalaqahNominations(teacher.halaqahId),
      listHalaqahResults(teacher.halaqahId),
      listHalaqahCertificates(teacher.halaqahId),
    ]);
    return Response.json({
      mode: "halaqah",
      canManage,
      maxErrorCountPerKind: DEFAULT_EXAM_CONFIG.maxErrorCountPerKind,
      types: types.map((type) => ({ ...type, deductions: halaqahDeductions(type.errorRules) })),
      nominations,
      results,
      certificates,
    });
  } catch (error) {
    return errorResponse("exam-nominations.standalone.get", error);
  }
}

async function standaloneNominate(request: Request, teacher: Teacher): Promise<Response> {
  const blocked = await guardImpersonation();
  if (blocked) return blocked;
  try {
    const gate = await requireFeature(teacher.halaqahId, HALAQAH_EXAMS_FEATURE);
    if (gate) return gate;
    if (!(await checkRateLimit(`exam-nominate:${teacher.id}`, DEFAULT_EXAM_CONFIG.nominationsPerHourPerTeacher, 3600))) {
      return rateLimited();
    }

    const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
    const typeId = Number(body.typeId);
    if (!Number.isInteger(typeId) || typeId < 1) return Response.json({ error: "نوع الاختبار مطلوب" }, { status: 400 });
    const type = await getHalaqahExamType(teacher.halaqahId, typeId);
    if (!type || !type.active) return Response.json({ error: "نوع الاختبار غير موجود" }, { status: 404 });

    const studentId = typeof body.studentId === "string" ? body.studentId.trim() : "";
    if (!studentId) return Response.json({ error: "الطالب مطلوب" }, { status: 400 });
    if (!(await findHalaqahStudent(teacher.halaqahId, studentId))) {
      return Response.json({ error: "الطالب ليس من حلقتك" }, { status: 404 });
    }

    const range = validateJuzRange(body.juzFrom, body.juzTo, type.juzCount);
    if ("error" in range) return Response.json({ error: range.error }, { status: 400 });

    const outcome = await createHalaqahNomination(teacher.halaqahId, {
      typeId,
      studentId,
      juzFrom: range.from,
      juzTo: range.to,
      nominatedBy: teacher.id,
      note: text(body.note, 300),
    });
    if (outcome === "duplicate") return Response.json({ error: "هذا الترشيح قائم أصلاً بانتظار الاختبار" }, { status: 409 });
    if (outcome === "invalid") return Response.json({ error: "تعذّر إنشاء الترشيح" }, { status: 400 });
    return Response.json({ nomination: outcome }, { status: 201 });
  } catch (error) {
    return errorResponse("exam-nominations.standalone.post", error);
  }
}
