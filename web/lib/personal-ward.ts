/*
  الورد الشخصي للمعلّم (009 US4، FR-035، FR-038): تحليل المدخل وانتقالات الحالة. دوال نقية بلا قاعدة بيانات.
  يعيد استعمال قواعد تحليل أوراد المعلّم نفسها (ward-log-body) فلا تتكرر قواعد النطاق والتاريخ (الدستور VI).
  الورد الشخصي ليس ورد طالب: لا طالب ولا زميل مراجعة ولا تصنيف كبرى/صغرى.
*/
import { UserError } from "./user-error";
import { buildLog, parseHifzBody, parseReviewBody } from "./ward-log-body";
import { formatAyahRange, formatReviewSegments } from "./ward-ayah";
import { wholeSurahRange } from "./ward-units";
import { pageRangeOfAyahRange, SURAH_COUNT } from "./quran-surahs";
import { wardDateError } from "./ward-policy";
import type { NewWardLog } from "./db";
import type { AyahRange } from "./types";

export const PERSONAL_WARD_STATUSES = ["new", "approved", "needs_revision"] as const;
export type PersonalWardStatus = (typeof PERSONAL_WARD_STATUSES)[number];

export const PERSONAL_WARD_NOTE_MAX = 500;
export const REVIEW_NOTE_MAX = 500;
/** حدّ التسجيل لكل معلّم: 120 بالساعة (contracts/personal-wards-api.md) */
export const PERSONAL_WARD_RATE = { max: 120, windowSeconds: 3600 } as const;

export function isPersonalWardStatus(value: unknown): value is PersonalWardStatus {
  return typeof value === "string" && (PERSONAL_WARD_STATUSES as readonly string[]).includes(value);
}

/* ————— تحليل المدخل ————— */

export type PersonalWardInput = { date: string; log: NewWardLog };

/**
 * يحوّل جسم الطلب (date?, hifz | hifzPages | wholeSurah, review, note) إلى مدخل جاهز للتخزين.
 * يرمي UserError برسالة عربية دقيقة. لا يقبل studentId (يُتجاهل: الورد عن صاحبه فقط).
 */
export function parsePersonalWardBody(body: Record<string, unknown>, today: string): PersonalWardInput {
  const date = body.date == null || body.date === "" ? today : String(body.date).trim();
  const dateError = wardDateError(date, today);
  if (dateError) throw new UserError(dateError);

  const hasWholeSurah = body.wholeSurah != null;
  let hifz: ReturnType<typeof parseHifzBody>;
  if (hasWholeSurah) {
    if (body.hifz != null || (body.hifzPages != null && body.hifzPages !== "")) {
      throw new UserError("اختر نطاق آيات أو سورة كاملة، لا الاثنين معاً");
    }
    const surah = Number(body.wholeSurah);
    if (!Number.isInteger(surah) || surah < 1 || surah > SURAH_COUNT) throw new UserError("سورة غير صحيحة");
    const ayah: AyahRange = wholeSurahRange(surah);
    hifz = { ayah, pages: pageRangeOfAyahRange(ayah.fromSurah, ayah.fromAyah, ayah.toSurah, ayah.toAyah) };
  } else {
    hifz = parseHifzBody(body);
  }

  const review = parseReviewBody(body.review);
  const note = String(body.note ?? "").trim().slice(0, PERSONAL_WARD_NOTE_MAX);
  if (!hifz && !review && !note) throw new UserError("سجّل حفظاً أو مراجعة قبل الإرسال");

  return { date, log: buildLog(date, hifz, review, null, note, null) };
}

/* ————— انتقالات الحالة (data-model أ.8) ————— */

/** المعلّم يعدّل ورده بينما لم يُعتمد: new أو needs_revision (يعود new بعد التعديل). approved نهائية */
export function canTeacherEditPersonal(status: PersonalWardStatus): boolean {
  return status === "new" || status === "needs_revision";
}

/** الاعتماد/طلب الإعادة من new فقط */
export function canReviewPersonal(status: PersonalWardStatus): boolean {
  return status === "new";
}

export type PersonalReviewDecision = { status: "approved" | "needs_revision"; note: string | null };

/** يقرأ قرار المشرف {status, note?}؛ الملاحظة إلزامية عند طلب الإعادة (كما أوراد الطلاب) */
export function parseReviewDecision(body: Record<string, unknown>): PersonalReviewDecision {
  const status = body.status;
  if (status !== "approved" && status !== "needs_revision") throw new UserError("حالة غير صحيحة");
  const note = String(body.note ?? "").trim().slice(0, REVIEW_NOTE_MAX);
  if (status === "needs_revision" && !note) throw new UserError("اكتب ملاحظة تبيّن المطلوب إعادته");
  return { status, note: note || null };
}

/** رسالة 409 حسب الحالة الحالية عند محاولة اعتماد ورد لا يقبل القرار */
export function reviewConflictMessage(current: PersonalWardStatus): string {
  return current === "approved" ? "الورد معتمد سابقاً" : "الورد بانتظار تعديل صاحبه";
}

/** رسالة 409 عند تعديل المعلّم لورد معتمد */
export const LOCKED_EDIT_MESSAGE = "الورد معتمد ولا يمكن تعديله";

/** رسالة منع اعتماد المعلّم/المشرف لوردِه (FR-038) */
export const SELF_REVIEW_MESSAGE = "لا يمكنك اعتماد وردك بنفسك، يعتمده مشرف آخر";

/* ————— العرض ————— */

export type PersonalWardRowLike = {
  hifzFromSurah: number | null;
  hifzFromAyah: number | null;
  hifzToSurah: number | null;
  hifzToAyah: number | null;
  hifzFromPage: number | null;
  hifzToPage: number | null;
  reviewSegments: unknown;
  reviewFromPage: number | null;
  reviewToPage: number | null;
};

const isNum = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);

/** نص الحفظ: سورة/آية إن وُجدت وإلا صفحات، وإلا null */
export function personalHifzLabel(row: PersonalWardRowLike): string | null {
  if (isNum(row.hifzFromSurah) && isNum(row.hifzFromAyah) && isNum(row.hifzToSurah) && isNum(row.hifzToAyah)) {
    return formatAyahRange({
      fromSurah: row.hifzFromSurah,
      fromAyah: row.hifzFromAyah,
      toSurah: row.hifzToSurah,
      toAyah: row.hifzToAyah,
    });
  }
  if (isNum(row.hifzFromPage) && isNum(row.hifzToPage)) return `ص ${row.hifzFromPage}–${row.hifzToPage}`;
  return null;
}

/** نص المراجعة: مقاطع الآيات (JSONB) إن وُجدت وإلا صفحات، وإلا null */
export function personalReviewLabel(row: PersonalWardRowLike): string | null {
  let raw: unknown = row.reviewSegments;
  if (typeof raw === "string") {
    try {
      raw = JSON.parse(raw);
    } catch {
      raw = null;
    }
  }
  if (Array.isArray(raw) && raw.length > 0) {
    const segments = raw
      .filter((s): s is Record<string, unknown> => typeof s === "object" && s !== null)
      .map((s) => ({ fromSurah: Number(s.fromSurah), fromAyah: Number(s.fromAyah), toSurah: Number(s.toSurah), toAyah: Number(s.toAyah) }))
      .filter((s) => Object.values(s).every(Number.isFinite));
    if (segments.length > 0) return formatReviewSegments(segments);
  }
  if (isNum(row.reviewFromPage) && isNum(row.reviewToPage)) return `ص ${row.reviewFromPage}–${row.reviewToPage}`;
  return null;
}

/** تسمية الحالة بالعربية */
export const PERSONAL_STATUS_LABEL: Record<PersonalWardStatus, string> = {
  new: "جديد",
  approved: "معتمد",
  needs_revision: "مطلوب إعادة",
};
