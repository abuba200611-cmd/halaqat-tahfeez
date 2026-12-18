import { currentTeacher, unauthorized } from "@/lib/auth";
import type { Teacher } from "@/lib/db";
import { guardImpersonation } from "@/lib/dev-impersonation";
import { errorResponse } from "@/lib/error-response";
import { notifyHalaqahExamPublished } from "@/lib/halaqah-exam-notify";
import { loadHalaqahScope } from "@/lib/halaqah-access-db";
import {
  HALAQAH_EXAMS_FEATURE,
  getHalaqahExamType,
  getHalaqahNomination,
  halaqahDeductions,
  recordHalaqahResult,
} from "@/lib/halaqah-exams-db";
import { checkRateLimit, rateLimited } from "@/lib/rate-limit";
import { requireFeature, requirePermission } from "@/lib/team/authz";
import { isFeatureEnabled } from "@/lib/mosque/db";
import { text } from "@/lib/mosque/api-gate";
import {
  effectiveDeductions,
  getExamConfig,
  getExamType,
  getNominationById,
  isSessionExaminer,
  recordResult,
} from "@/lib/mosque/exams-db";
import { DEFAULT_EXAM_CONFIG, parseErrorCounts, scoreExam } from "@/lib/mosque/exams";
import { notifyExamPublished } from "@/lib/mosque/exam-notify";

/*
  تسجيل نتيجة ترشيح — الممتحن معلّم بلجنة جلسة الترشيح حصراً (غيره 404).
  الدرجة تُحسب خادمياً من عدّادات الأخطاء بقواعد النوع فوق إعدادات الجامع
  (لقطة تُخزَّن مع النتيجة)، وpublish=true ينشرها فوراً ويشعِر.
  الحلقة المستقلة (بلا جامع، 009 US5): لا جلسات ولا لجنة — من له «exams.manage» (المشرف دائماً)
  يسجّل نتيجة ترشيح حلقته حصراً، وعند نشر الناجح تصدر شهادته (lib/halaqah-exams-db).
*/
export async function POST(request: Request) {
  const teacher = await currentTeacher();
  if (!teacher) return unauthorized();

  const scope = await loadHalaqahScope(teacher.halaqahId);
  if (scope && scope.mosqueId === null) return standaloneRecord(request, teacher);

  if (!(await checkRateLimit(`exam-record:${teacher.id}`, 300, 3600))) return rateLimited();

  const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
  const nominationId = Number(body.nominationId);
  if (!Number.isInteger(nominationId) || nominationId < 1) {
    return Response.json({ error: "nominationId مطلوب" }, { status: 400 });
  }
  const publish = body.publish === true;

  const nomination = await getNominationById(nominationId);
  if (!nomination) return Response.json({ error: "غير موجود" }, { status: 404 });
  if (!nomination.sessionId || !(await isSessionExaminer(nomination.sessionId, teacher.id))) {
    return Response.json({ error: "غير موجود" }, { status: 404 });
  }
  if (nomination.status !== "scheduled" && nomination.status !== "done") {
    return Response.json({ error: "الترشيح ليس بجلسة مجدولة" }, { status: 400 });
  }
  if (!(await isFeatureEnabled(nomination.mosqueId, "exams"))) {
    return Response.json({ error: "الاختبارات غير مفعّلة لهذا الجامع" }, { status: 404 });
  }

  const config = await getExamConfig(nomination.mosqueId);
  const errors = parseErrorCounts(body.errors, config.maxErrorCountPerKind);
  if (!errors) return Response.json({ error: "عدّادات الأخطاء غير صحيحة" }, { status: 400 });

  const type = await getExamType(nomination.mosqueId, nomination.typeId);
  if (!type) return Response.json({ error: "نوع الاختبار غير موجود" }, { status: 404 });
  const rules = {
    maxScore: type.maxScore,
    passMark: type.passMark,
    deductions: effectiveDeductions(type.errorRules, config),
  };
  const { score, passed } = scoreExam(rules, errors);

  const outcome = await recordResult(
    nomination.mosqueId,
    {
      nominationId: nomination.id,
      sessionId: nomination.sessionId,
      halaqahId: nomination.halaqahId,
      studentId: nomination.studentId,
      juzFrom: nomination.juzFrom,
      juzTo: nomination.juzTo,
      maxScore: rules.maxScore,
      passMark: rules.passMark,
      errors,
      score,
      passed,
      examinerId: teacher.id,
      notes: text(body.notes, 500),
    },
    publish,
  );
  if (outcome === "published") {
    return Response.json({ error: "النتيجة منشورة — اسحب نشرها من الإدارة قبل التعديل" }, { status: 409 });
  }
  if (!outcome) return Response.json({ error: "غير موجود" }, { status: 404 });

  notifyExamPublished(outcome.firstPublish, outcome.result);
  return Response.json({ result: outcome.result }, { status: 201 });
}

// ————— الحلقة المستقلة (بلا جامع): المشرف ممتحِن —————

async function standaloneRecord(request: Request, teacher: Teacher): Promise<Response> {
  const blocked = await guardImpersonation();
  if (blocked) return blocked;
  try {
    const denied = await requirePermission(teacher, "exams.manage");
    if (denied) return denied;
    const gate = await requireFeature(teacher.halaqahId, HALAQAH_EXAMS_FEATURE);
    if (gate) return gate;
    if (!(await checkRateLimit(`exam-record:${teacher.id}`, 300, 3600))) return rateLimited();

    const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
    const nominationId = Number(body.nominationId);
    if (!Number.isInteger(nominationId) || nominationId < 1) {
      return Response.json({ error: "nominationId مطلوب" }, { status: 400 });
    }
    const publish = body.publish === true;

    const nomination = await getHalaqahNomination(teacher.halaqahId, nominationId);
    if (!nomination) return Response.json({ error: "غير موجود" }, { status: 404 });
    if (nomination.status === "withdrawn") return Response.json({ error: "الترشيح مسحوب" }, { status: 400 });

    const errors = parseErrorCounts(body.errors, DEFAULT_EXAM_CONFIG.maxErrorCountPerKind);
    if (!errors) return Response.json({ error: "عدّادات الأخطاء غير صحيحة" }, { status: 400 });

    const type = await getHalaqahExamType(teacher.halaqahId, nomination.typeId);
    if (!type) return Response.json({ error: "نوع الاختبار غير موجود" }, { status: 404 });
    const rules = { maxScore: type.maxScore, passMark: type.passMark, deductions: halaqahDeductions(type.errorRules) };
    const { score, passed } = scoreExam(rules, errors);

    const outcome = await recordHalaqahResult(
      teacher.halaqahId,
      {
        nominationId: nomination.id,
        maxScore: rules.maxScore,
        passMark: rules.passMark,
        errors,
        score,
        passed,
        examinerId: teacher.id,
        notes: text(body.notes, 500),
      },
      publish,
    );
    if (outcome === "published") return Response.json({ error: "النتيجة منشورة ولا تُعدَّل" }, { status: 409 });
    if (outcome === "closed") return Response.json({ error: "الترشيح مسحوب" }, { status: 400 });
    if (!outcome) return Response.json({ error: "غير موجود" }, { status: 404 });

    notifyHalaqahExamPublished(outcome.firstPublish, outcome.result);
    return Response.json({ result: outcome.result, certificate: outcome.certificate }, { status: 201 });
  } catch (error) {
    return errorResponse("exam-results.standalone.post", error);
  }
}
