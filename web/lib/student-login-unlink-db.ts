import "server-only";

import { db } from "./db";
import { isMissingSchemaError } from "./db-missing";
import { deleteLoginSource, moveLoginSource, readLoginSourceInfo, type LoginSource } from "./login-source-db";
import {
  isEligibleTarget,
  linkTime,
  loginKinds,
  remapBuddies,
  selectBrokenPreviousAttempts,
  selectMovableAttendance,
  selectMovableWards,
  type BuddyRow,
  type LoginKind,
} from "./student-login-unlink";

/*
  008 — فكّ دخول الطالب (ونقله). لا مايقريشن: كل الجداول قائمة.
  كل التغيير في ترانزاكشن واحدة بقفل الصفوف بترتيب id (D2) وإعادة فحص الأهلية بعد القفل بجمل منفصلة
  (READ COMMITTED). مصدر الدخول (student_login_sources) قد لا يكون موجوداً: القراءة داخل الترانزاكشن
  بـSAVEPOINT (فشلها لا يُفسدها)، والحذف/النقل بعد COMMIT متسامحان (D7).
*/

type Row = Record<string, unknown>;
type Queryable = { query: (text: string, params?: unknown[]) => Promise<{ rows: Row[]; rowCount?: number | null }> };

export type UnlinkTarget = { studentId: string; moveActivity: boolean };

export type UnlinkParams = {
  halaqahId: number;
  studentId: string;
  /** يُفحص داخل الدالة نفسها: الحلقة تتبع هذا الجامع وإلا not_found (مسار مدير الجامع) */
  mosqueId?: number | null;
  target?: UnlinkTarget;
};

export type UnlinkResult =
  | {
      ok: true;
      mode: "unlink" | "move";
      kinds: LoginKind[];
      previousSource: LoginSource | null;
      movedWards: number;
      movedAttendance: number;
    }
  | { ok: false; reason: "not_found" | "no_login" | "target_ineligible" | "link_time_unknown" };

export type UnlinkPreview =
  | {
      ok: true;
      kinds: LoginKind[];
      linkTimeKnown: boolean;
      targets: { id: string; name: string }[];
      movable?: { wards: number; attendanceDays: number };
    }
  | { ok: false; reason: "not_found" | "no_login" | "target_ineligible" };

function isLoginSource(value: unknown): value is LoginSource {
  return value === "self" || value === "teacher" || value === "linked";
}

function hasPasswordHash(row: Row): boolean {
  return typeof row.username === "string" && row.username !== "" && typeof row.password_hash === "string" && row.password_hash !== "";
}

function iso(value: unknown): string | null {
  if (value === null || value === undefined) return null;
  const ms = new Date(value as string).getTime();
  return Number.isFinite(ms) ? new Date(ms).toISOString() : null;
}

/** وقت إنشاء حساب Google الأقدم للسجل (من student_accounts)، أو null */
async function accountCreatedAt(q: Queryable, halaqahId: number, studentId: string): Promise<string | null> {
  const res = await q.query(
    `SELECT min(created_at) AS created_at FROM student_accounts WHERE halaqah_id = $1 AND student_id = $2`,
    [halaqahId, studentId],
  );
  return iso(res.rows[0]?.created_at);
}

type MovableWard = { id: number; recordedVia: string | null; createdAt: string; previousAttemptId: number | null };

async function loadMovableWards(q: Queryable, halaqahId: number, studentId: string, linkTimeIso: string | null): Promise<MovableWard[]> {
  if (linkTimeIso === null) return [];
  const res = await q.query(
    `SELECT id, recorded_via, created_at, previous_attempt_id FROM ward_logs
     WHERE teacher_id = $1 AND student_id = $2 AND (recorded_via IS NULL OR recorded_via = 'student')`,
    [halaqahId, studentId],
  );
  const rows: MovableWard[] = res.rows.map((r) => ({
    id: Number(r.id),
    recordedVia: (r.recorded_via as string | null) ?? null,
    createdAt: typeof r.created_at === "string" ? r.created_at : String(iso(r.created_at) ?? ""),
    previousAttemptId: r.previous_attempt_id === null || r.previous_attempt_id === undefined ? null : Number(r.previous_attempt_id),
  }));
  return selectMovableWards(rows, linkTimeIso);
}

async function loadMovableAttendance(
  q: Queryable,
  halaqahId: number,
  studentId: string,
  targetId: string,
  linkTimeIso: string | null,
): Promise<string[]> {
  if (linkTimeIso === null) return [];
  const mine = await q.query(
    `SELECT date, checkin_source FROM attendance WHERE halaqah_id = $1 AND student_id = $2 AND checkin_source = 'qr'`,
    [halaqahId, studentId],
  );
  const theirs = await q.query(`SELECT date FROM attendance WHERE halaqah_id = $1 AND student_id = $2`, [halaqahId, targetId]);
  return selectMovableAttendance(
    mine.rows.map((r) => ({ date: String(r.date), checkinSource: (r.checkin_source as string | null) ?? null })),
    theirs.rows.map((r) => String(r.date)),
    linkTimeIso,
  ).map((r) => r.date);
}

/**
 * يفكّ دخول السجل (وضع unlink) أو ينقله إلى سجل آخر بلا دخول في الحلقة نفسها (وضع move).
 * كله أو لا شيء؛ يرمي عند خطأ غير متوقع بعد ROLLBACK.
 */
export async function unlinkStudentLogin(params: UnlinkParams): Promise<UnlinkResult> {
  const { halaqahId, studentId, mosqueId, target } = params;
  const client = (await db().pool.connect()) as Queryable & { release: () => void };
  let committed: Extract<UnlinkResult, { ok: true }> | null = null;
  try {
    await client.query("BEGIN");
    const fail = async (reason: Extract<UnlinkResult, { ok: false }>["reason"]): Promise<UnlinkResult> => {
      await client.query("ROLLBACK");
      return { ok: false, reason };
    };

    if (mosqueId !== undefined && mosqueId !== null) {
      const own = await client.query(`SELECT 1 FROM halaqahs WHERE id = $1 AND mosque_id = $2`, [halaqahId, mosqueId]);
      if (!own.rows[0]) return await fail("not_found");
    }

    // 1) قفل الصفوف بترتيب id ثابت (يمنع التعارض بين فكّين/نقلين متقاطعين)
    const ids = target ? [studentId, target.studentId] : [studentId];
    const locked = await client.query(
      `SELECT id, name, active, username, password_hash, (deleted_at IS NOT NULL) AS deleted
       FROM students WHERE teacher_id = $1 AND id = ANY($2::text[]) ORDER BY id FOR UPDATE`,
      [halaqahId, ids],
    );
    const byId = new Map<string, Row>(locked.rows.map((r) => [String(r.id), r]));
    const source = byId.get(studentId);
    if (!source || source.deleted === true) return await fail("not_found");

    // 2) إعادة فحص «له دخول» بجملة منفصلة بعد القفل
    const factsRes = await client.query(
      `SELECT s.id,
              EXISTS (SELECT 1 FROM student_accounts a WHERE a.halaqah_id = s.teacher_id AND a.student_id = s.id) AS has_google,
              EXISTS (SELECT 1 FROM student_links l WHERE l.teacher_id = s.teacher_id AND l.student_id = s.id) AS has_link
       FROM students s WHERE s.teacher_id = $1 AND s.id = ANY($2::text[])`,
      [halaqahId, ids],
    );
    const facts = new Map<string, Row>(factsRes.rows.map((r) => [String(r.id), r]));
    const sourceFacts = facts.get(studentId);
    const kinds = loginKinds({
      username: (source.username as string | null) ?? null,
      hasPassword: hasPasswordHash(source),
      hasGoogle: sourceFacts?.has_google === true,
      hasLink: sourceFacts?.has_link === true,
    });
    if (kinds.length === 0) return await fail("no_login");

    // 3) أهلية الهدف (FR-018)
    let targetRow: Row | undefined;
    if (target) {
      targetRow = byId.get(target.studentId);
      const targetFacts = facts.get(target.studentId);
      const targetHasLogin =
        (typeof targetRow?.username === "string" && targetRow.username !== "") ||
        targetFacts?.has_google === true ||
        targetFacts?.has_link === true;
      const eligible =
        targetRow !== undefined &&
        isEligibleTarget(
          { id: studentId, halaqahId },
          { id: target.studentId, halaqahId, deleted: targetRow.deleted === true, hasLogin: targetHasLogin },
        );
      if (!eligible) return await fail("target_ineligible");
    }

    // 4) مصدر الدخول ووقت الربط — SAVEPOINT لأن الجدول قد لا يوجد
    let previousSource: LoginSource | null = null;
    let sourceCreatedAt: string | null = null;
    await client.query("SAVEPOINT login_source_read");
    try {
      const src = await client.query(
        `SELECT source, created_at FROM student_login_sources WHERE halaqah_id = $1 AND student_id = $2`,
        [halaqahId, studentId],
      );
      await client.query("RELEASE SAVEPOINT login_source_read");
      const row = src.rows[0];
      if (row) {
        previousSource = isLoginSource(row.source) ? row.source : null;
        sourceCreatedAt = iso(row.created_at);
      }
    } catch {
      await client.query("ROLLBACK TO SAVEPOINT login_source_read");
    }
    const linkTimeIso = linkTime(await accountCreatedAt(client, halaqahId, studentId), sourceCreatedAt);
    if (target?.moveActivity && linkTimeIso === null) return await fail("link_time_unknown");

    // 5) إزالة دخول المصدر (المصدر إلى NULL أولاً: فهرس username الفريد)
    const username = (source.username as string | null) ?? null;
    const passwordHash = (source.password_hash as string | null) ?? null;
    await client.query(
      `UPDATE students SET username = NULL, password_hash = NULL, session_version = session_version + 1
       WHERE teacher_id = $1 AND id = $2`,
      [halaqahId, studentId],
    );
    const tokenSql = `UPDATE student_google_link_tokens SET expires_at = now()
       WHERE halaqah_id = $1 AND student_id = ANY($2::text[]) AND used_at IS NULL AND expires_at > now()`;
    await client.query(tokenSql, [halaqahId, ids]);
    await client.query(`DELETE FROM student_push_subscriptions WHERE teacher_id = $1 AND student_id = $2`, [halaqahId, studentId]);
    // 009 (FR-064): صلاحيات «العريف» لا تنتقل لحساب آخر. داخل الترانزاكشن نفسها ليسقط الدخول والصلاحية معاً؛
    // SAVEPOINT لأن الجدول قد لا يوجد قبل المايقريشن (غيابه ⇒ لا صلاحيات تُمسح)
    await clearGrantsInTx(client, halaqahId, studentId);
    // العضويات (memberships) لا تُمسّ: لكل سجل طالب مستخدم موحَّد وعضوية منذ إنشائه، مرتبطان بالسجل لا بالدخول.
    // إنهاء الجلسات (session_version) يكفي، فالتبديل لسجل يحتاج جلسة لمستخدم ذلك السجل نفسه.

    let movedWards = 0;
    let movedAttendance = 0;

    if (!target || !targetRow) {
      await client.query(`DELETE FROM student_accounts WHERE halaqah_id = $1 AND student_id = $2`, [halaqahId, studentId]);
      await client.query(`DELETE FROM student_links WHERE teacher_id = $1 AND student_id = $2`, [halaqahId, studentId]);
    } else {
      // 6) النقل: الحساب كما هو إلى الهدف
      await client.query(
        `UPDATE students SET username = $3, password_hash = $4, session_version = session_version + 1
         WHERE teacher_id = $1 AND id = $2`,
        [halaqahId, target.studentId, username, passwordHash],
      );
      await client.query(`UPDATE student_accounts SET student_id = $3 WHERE halaqah_id = $1 AND student_id = $2`, [
        halaqahId,
        studentId,
        target.studentId,
      ]);
      await client.query(`UPDATE student_links SET student_id = $3 WHERE teacher_id = $1 AND student_id = $2`, [
        halaqahId,
        studentId,
        target.studentId,
      ]);

      // 7) نقل ما أرسله الطالب منذ الربط (FR-021)
      if (target.moveActivity) {
        const moved = await moveActivity(client, halaqahId, studentId, target.studentId, linkTimeIso);
        movedWards = moved.wards;
        movedAttendance = moved.attendance;
      }
    }

    await client.query("COMMIT");
    committed = {
      ok: true,
      mode: target ? "move" : "unlink",
      kinds,
      previousSource,
      movedWards,
      movedAttendance,
    };
  } catch (error) {
    await client.query("ROLLBACK").catch(() => {});
    throw error;
  } finally {
    client.release();
  }

  // بعد COMMIT: مصدر الدخول متسامح (الجدول قد لا يوجد)
  if (target) await moveLoginSource(halaqahId, studentId, target.studentId);
  else await deleteLoginSource(halaqahId, studentId);
  if (!committed) throw new Error("unlink: unreachable state");
  return committed;
}

/** يمسح صفوف صلاحيات الطالب (FR-064) داخل الترانزاكشن الجارية، متسامحاً مع غياب الجدول */
async function clearGrantsInTx(client: Queryable, halaqahId: number, studentId: string): Promise<void> {
  await client.query("SAVEPOINT clear_student_grants");
  try {
    await client.query(
      `DELETE FROM halaqah_permission_grants WHERE halaqah_id = $1 AND subject_kind = 'student' AND subject_id = $2`,
      [halaqahId, studentId],
    );
    await client.query("RELEASE SAVEPOINT clear_student_grants");
  } catch (error) {
    await client.query("ROLLBACK TO SAVEPOINT clear_student_grants");
    if (!isMissingSchemaError(error)) throw error;
  }
}

async function moveActivity(
  client: Queryable,
  halaqahId: number,
  sourceId: string,
  targetId: string,
  linkTimeIso: string | null,
): Promise<{ wards: number; attendance: number }> {
  let wards = 0;
  const moving = await loadMovableWards(client, halaqahId, sourceId, linkTimeIso);
  if (moving.length > 0) {
    const wardIds = moving.map((w) => w.id);
    // طلبات الشريك تُنسخ وتُحذف أولاً: مفتاحها المركّب يشير لـ(id, teacher_id, student_id) بلا ON UPDATE
    const buddyRes = await client.query(
      `SELECT ward_log_id, buddy_student_id, status, created_at, responded_at
       FROM ward_review_buddies WHERE teacher_id = $1 AND ward_log_id = ANY($2::int[])`,
      [halaqahId, wardIds],
    );
    const buddies: BuddyRow[] = buddyRes.rows.map((r) => ({
      wardLogId: Number(r.ward_log_id),
      buddyStudentId: String(r.buddy_student_id),
      status: String(r.status),
      createdAt: r.created_at as string | Date,
      respondedAt: (r.responded_at as string | Date | null) ?? null,
    }));
    if (buddies.length > 0) {
      await client.query(`DELETE FROM ward_review_buddies WHERE teacher_id = $1 AND ward_log_id = ANY($2::int[])`, [halaqahId, wardIds]);
    }

    const updated = await client.query(
      `UPDATE ward_logs SET student_id = $3 WHERE teacher_id = $1 AND student_id = $2 AND id = ANY($4::int[])`,
      [halaqahId, sourceId, targetId, wardIds],
    );
    wards = updated.rowCount ?? wardIds.length;

    for (const row of remapBuddies(buddies, targetId)) {
      await client.query(
        `INSERT INTO ward_review_buddies
           (ward_log_id, teacher_id, requester_student_id, buddy_student_id, status, created_at, responded_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7)`,
        [row.wardLogId, halaqahId, row.requesterStudentId, row.buddyStudentId, row.status, row.createdAt, row.respondedAt],
      );
    }

    // محاولة سابقة بقيت في المصدر (من الطرفين): لا ارتباط عابر لسجلين
    const broken = selectBrokenPreviousAttempts(moving);
    if (broken.length > 0) {
      await client.query(`UPDATE ward_logs SET previous_attempt_id = NULL WHERE id = ANY($1::int[])`, [broken]);
    }
    await client.query(
      `UPDATE ward_logs SET previous_attempt_id = NULL
       WHERE teacher_id = $1 AND student_id = $2 AND previous_attempt_id = ANY($3::int[])`,
      [halaqahId, sourceId, wardIds],
    );
  }

  let attendance = 0;
  const dates = await loadMovableAttendance(client, halaqahId, sourceId, targetId, linkTimeIso);
  if (dates.length > 0) {
    const moved = await client.query(
      `UPDATE attendance SET student_id = $3
       WHERE halaqah_id = $1 AND student_id = $2 AND checkin_source = 'qr' AND date = ANY($4::text[])
         AND NOT EXISTS (SELECT 1 FROM attendance t WHERE t.halaqah_id = $1 AND t.student_id = $3 AND t.date = attendance.date)`,
      [halaqahId, sourceId, targetId, dates],
    );
    attendance = moved.rowCount ?? dates.length;
  }
  return { wards, attendance };
}

/**
 * معاينة قبل التأكيد (D12/FR-024): الأنواع، هل وقت الربط معروف، الأهداف المؤهَّلة، وعدّ القابل للنقل للهدف المختار.
 * قراءات بلا ترانزاكشن (الفحص النهائي يتكرر داخل unlinkStudentLogin).
 */
export async function previewUnlink(
  halaqahId: number,
  studentId: string,
  targetStudentId?: string | null,
  mosqueId?: number | null,
): Promise<UnlinkPreview> {
  const pool = db().pool;
  const q: Queryable = { query: (text, params) => pool.query(text, params) as Promise<{ rows: Row[]; rowCount?: number | null }> };

  if (mosqueId !== undefined && mosqueId !== null) {
    const own = await q.query(`SELECT 1 FROM halaqahs WHERE id = $1 AND mosque_id = $2`, [halaqahId, mosqueId]);
    if (!own.rows[0]) return { ok: false, reason: "not_found" };
  }

  const res = await q.query(
    `SELECT s.username, s.password_hash,
            EXISTS (SELECT 1 FROM student_accounts a WHERE a.halaqah_id = s.teacher_id AND a.student_id = s.id) AS has_google,
            EXISTS (SELECT 1 FROM student_links l WHERE l.teacher_id = s.teacher_id AND l.student_id = s.id) AS has_link
     FROM students s WHERE s.teacher_id = $1 AND s.id = $2 AND s.deleted_at IS NULL`,
    [halaqahId, studentId],
  );
  const row = res.rows[0];
  if (!row) return { ok: false, reason: "not_found" };
  const kinds = loginKinds({
    username: (row.username as string | null) ?? null,
    hasPassword: hasPasswordHash(row),
    hasGoogle: row.has_google === true,
    hasLink: row.has_link === true,
  });
  if (kinds.length === 0) return { ok: false, reason: "no_login" };

  const info = await readLoginSourceInfo(halaqahId, studentId);
  const linkTimeIso = linkTime(await accountCreatedAt(q, halaqahId, studentId), info?.createdAt ?? null);

  const candidates = await q.query(
    `SELECT s.id, s.name FROM students s
     WHERE s.teacher_id = $1 AND s.id <> $2 AND s.deleted_at IS NULL AND s.username IS NULL
       AND NOT EXISTS (SELECT 1 FROM student_accounts a WHERE a.halaqah_id = s.teacher_id AND a.student_id = s.id)
       AND NOT EXISTS (SELECT 1 FROM student_links l WHERE l.teacher_id = s.teacher_id AND l.student_id = s.id)
     ORDER BY s.sort_order, s.name`,
    [halaqahId, studentId],
  );
  const targets = candidates.rows.map((r) => ({ id: String(r.id), name: String(r.name) }));

  const out: Extract<UnlinkPreview, { ok: true }> = { ok: true, kinds, linkTimeKnown: linkTimeIso !== null, targets };
  if (targetStudentId) {
    if (!targets.some((t) => t.id === targetStudentId)) return { ok: false, reason: "target_ineligible" };
    if (linkTimeIso !== null) {
      const wards = await loadMovableWards(q, halaqahId, studentId, linkTimeIso);
      const days = await loadMovableAttendance(q, halaqahId, studentId, targetStudentId, linkTimeIso);
      out.movable = { wards: wards.length, attendanceDays: days.length };
    }
  }
  return out;
}

export type StudentLoginEntry = { id: string; name: string; kinds: LoginKind[]; source: LoginSource | null };

/** طلاب الحلقة الذين لهم دخول (لقسم «حسابات الطلاب» عند مدير الجامع) — بلا اسم مستخدم ولا بريد */
export async function listStudentLogins(halaqahId: number): Promise<StudentLoginEntry[]> {
  const rows = await db().sql`
    SELECT s.id, s.name, s.username,
           (s.username IS NOT NULL AND s.password_hash IS NOT NULL AND s.password_hash <> '') AS has_password,
           EXISTS (SELECT 1 FROM student_accounts a WHERE a.halaqah_id = s.teacher_id AND a.student_id = s.id) AS has_google,
           EXISTS (SELECT 1 FROM student_links l WHERE l.teacher_id = s.teacher_id AND l.student_id = s.id) AS has_link
    FROM students s
    WHERE s.teacher_id = ${halaqahId} AND s.deleted_at IS NULL
    ORDER BY s.sort_order, s.name
  `;
  const out: StudentLoginEntry[] = [];
  for (const r of rows) {
    const kinds = loginKinds({
      username: (r.username as string | null) ?? null,
      hasPassword: r.has_password === true,
      hasGoogle: r.has_google === true,
      hasLink: r.has_link === true,
    });
    if (kinds.length > 0) out.push({ id: String(r.id), name: String(r.name), kinds, source: null });
  }
  return out;
}
