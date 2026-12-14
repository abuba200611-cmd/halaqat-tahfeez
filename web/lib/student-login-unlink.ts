/*
  008 — المنطق النقي لفكّ دخول الطالب ونقله (بلا قاعدة بيانات ولا server-only: يُختبر مباشرة).
  الكتابة الفعلية في lib/student-login-unlink-db.ts.
*/

export type LoginKind = "password" | "google" | "link";

export type LoginFacts = {
  username: string | null;
  /** username وpassword_hash غير فارغين */
  hasPassword: boolean;
  hasGoogle: boolean;
  hasLink: boolean;
};

/** أنواع دخول السجل بترتيب ثابت. اسم مستخدم يتيم (مقبض Google بلا كلمة مرور) يُعدّ google كما في getStudentLoginState */
export function loginKinds(facts: LoginFacts): LoginKind[] {
  const hasUsername = typeof facts.username === "string" && facts.username !== "";
  const kinds: LoginKind[] = [];
  if (facts.hasPassword) kinds.push("password");
  if (facts.hasGoogle || (hasUsername && !facts.hasPassword && !facts.hasLink)) kinds.push("google");
  if (facts.hasLink) kinds.push("link");
  return kinds;
}

export type TargetCandidate = { id: string; halaqahId: number; deleted: boolean; hasLogin: boolean };

/** FR-018: الحلقة نفسها، غير محذوف، بلا أي دخول، وليس المصدر نفسه */
export function isEligibleTarget(source: { id: string; halaqahId: number }, target: TargetCandidate): boolean {
  return target.id !== source.id && target.halaqahId === source.halaqahId && !target.deleted && !target.hasLogin;
}

type DateLike = Date | string | null | undefined;

function toMillis(value: DateLike): number | null {
  if (value === null || value === undefined) return null;
  const ms = value instanceof Date ? value.getTime() : new Date(value).getTime();
  return Number.isFinite(ms) ? ms : null;
}

/** FR-022/D8: أقدم وقت موثوق لإنشاء الدخول (ISO) أو null إن لم يُعرف */
export function linkTime(accountCreatedAt: DateLike, sourceCreatedAt: DateLike): string | null {
  const times = [toMillis(accountCreatedAt), toMillis(sourceCreatedAt)].filter((t): t is number => t !== null);
  return times.length === 0 ? null : new Date(Math.min(...times)).toISOString();
}

/** FR-021 أ: ما أرسله الطالب من حسابه (recorded_via فارغ أو student) منذ وقت الربط (created_at نص ISO) */
export function selectMovableWards<T extends { recordedVia: string | null; createdAt: string }>(
  rows: T[],
  linkTimeIso: string | null,
): T[] {
  const from = toMillis(linkTimeIso);
  if (from === null) return [];
  return rows.filter((row) => {
    if (row.recordedVia !== null && row.recordedVia !== "student") return false;
    const created = toMillis(row.createdAt);
    return created !== null && created >= from;
  });
}

/** تاريخ (YYYY-MM-DD) بتوقيت الرياض للحظة الربط — attendance.date نص بهذه الصيغة */
export function attendanceDateOf(linkTimeIso: string): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Riyadh",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date(linkTimeIso));
}

/** FR-021 ب/FR-023: حضور QR من يوم الربط فصاعداً، بلا تعارض يوم مع حضور قائم للهدف */
export function selectMovableAttendance<T extends { date: string; checkinSource: string | null }>(
  rows: T[],
  targetDates: Iterable<string>,
  linkTimeIso: string | null,
): T[] {
  if (toMillis(linkTimeIso) === null || linkTimeIso === null) return [];
  const from = attendanceDateOf(linkTimeIso);
  const taken = new Set(targetDates);
  return rows.filter((row) => row.checkinSource === "qr" && row.date >= from && !taken.has(row.date));
}

export type BuddyRow = {
  wardLogId: number;
  buddyStudentId: string;
  status: string;
  createdAt: string | Date;
  respondedAt: string | Date | null;
};

/** طلبات الشريك بمقدِّم جديد، مع إسقاط ما صار فيه الطالب شريك نفسه (قيد not_self) */
export function remapBuddies(rows: BuddyRow[], targetId: string): (BuddyRow & { requesterStudentId: string })[] {
  return rows
    .filter((row) => row.buddyStudentId !== targetId)
    .map((row) => ({ ...row, requesterStudentId: targetId }));
}

/** أوراد منقولة تشير previous_attempt_id لمحاولة لم تنتقل معها ⇒ يُفكّ الارتباط */
export function selectBrokenPreviousAttempts(moved: { id: number; previousAttemptId: number | null }[]): number[] {
  const ids = new Set(moved.map((row) => row.id));
  return moved
    .filter((row) => row.previousAttemptId !== null && !ids.has(row.previousAttemptId))
    .map((row) => row.id);
}

export type UnlinkAuditInput = {
  halaqahId: number;
  mosqueId?: number | null;
  studentId: string;
  mode: "unlink" | "move";
  targetStudentId?: string | null;
  kinds: LoginKind[];
  previousSource: string | null;
  movedWards: number;
  movedAttendance: number;
};

/** تفاصيل حدث الأمان (FR-011): معرّفات وأعداد فقط — لا اسم مستخدم ولا بريد ولا provider_subject ولا link_username */
export function buildUnlinkAuditDetail(input: UnlinkAuditInput): Record<string, unknown> {
  const detail: Record<string, unknown> = {
    halaqahId: input.halaqahId,
    studentId: input.studentId,
    mode: input.mode,
    kinds: input.kinds,
    previousSource: input.previousSource,
    movedWards: input.movedWards,
    movedAttendance: input.movedAttendance,
  };
  if (input.mosqueId !== undefined && input.mosqueId !== null) detail.mosqueId = input.mosqueId;
  if (input.mode === "move" && input.targetStudentId) detail.targetStudentId = input.targetStudentId;
  return detail;
}
