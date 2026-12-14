import "server-only";

import { db } from "./db";
import { ensureStudentIdentity } from "./identity";
import { INVITE_MATCH_LIMITS, type ContactPlan, type MatchCandidate } from "./invite-match";
import { nameTokens } from "./invite-match-name";
import { phoneKey } from "./student-import";

/*
  007 — طبقة قاعدة البيانات لربط الطالب المسجِّل بسجله المستورد.
  لا مايقريشن هنا: كل الجداول قائمة (مصدر الدخول في lib/login-source-db.ts بتسامح منفصل).
  الاستعلامات كلها محصورة بحلقة واحدة؛ المقارنة نفسها في الذاكرة (lib/invite-match.ts).
*/

export type ClaimAttach =
  | { kind: "google"; providerSubject: string; providerEmail: string }
  | { kind: "link"; linkUsername: string };

export type ClaimResult = { status: "claimed" } | { status: "lost" } | { status: "username_taken" };

/** مفتاح حدّ الحلقة في invite_attempts (بجانب مفتاح الـIP القائم) */
function halaqahKey(halaqahId: number): string {
  return `h:${halaqahId}`;
}

/**
 * سجلات الحلقة المؤهَّلة للربط: غير محذوفة، بلا اسم مستخدم، بلا حساب Google ولا ربط، ولها ملف student_profiles.
 * لا شرط على `active` (الموقوف يُربط ويبقى موقوفاً) ولا على رموز الربط (تُبطَل عند الربط).
 * المرساة (جوال أو سنة) تُحسب في الذاكرة؛ سجل الاسم وحده يُحمَّل ولا يطابق.
 */
export async function loadMatchCandidates(halaqahId: number): Promise<MatchCandidate[]> {
  const rows = await db().sql`
    SELECT s.id, s.name, p.phone, p.parent_phone, p.birth_year
    FROM students s
    JOIN student_profiles p ON p.halaqah_id = s.teacher_id AND p.student_id = s.id
    WHERE s.teacher_id = ${halaqahId}
      AND s.deleted_at IS NULL
      AND s.username IS NULL
      AND NOT EXISTS (SELECT 1 FROM student_accounts a WHERE a.halaqah_id = s.teacher_id AND a.student_id = s.id)
      AND NOT EXISTS (SELECT 1 FROM student_links l WHERE l.teacher_id = s.teacher_id AND l.student_id = s.id)
  `;
  return rows.map((row) => {
    const keys = [String(row.phone ?? ""), String(row.parent_phone ?? "")].map(phoneKey).filter((key) => key !== "");
    const year = row.birth_year === null || row.birth_year === undefined ? null : Number(row.birth_year);
    return {
      studentId: String(row.id),
      displayName: String(row.name),
      nameTokens: nameTokens(String(row.name)),
      phoneKeys: [...new Set(keys)],
      birthYear: year !== null && year > 0 ? year : null,
    };
  });
}

function planHasContent(plan: ContactPlan): boolean {
  return plan.phone !== null || plan.parentPhone !== null || plan.birthYear !== null;
}

function isUniqueViolation(error: unknown): boolean {
  return typeof error === "object" && error !== null && (error as { code?: unknown }).code === "23505";
}

/**
 * ربط ذرّي (research.md §R4): قفل صف الطالب ثم إعادة فحص «لا دخول» بجملة منفصلة (READ COMMITTED تُرى فيها
 * الصفوف المثبَّتة حديثاً) ثم فحص تفرّد اسم المستخدم ثم الإدراج وإبطال الرموز وحفظ الجوال والسنة، كلها أو لا شيء.
 * `lost`: سبقه طلب آخر أو أُخذ السجل/حُذف؛ `username_taken`: الاسم صار مأخوذاً.
 * مصدر الدخول يكتبه المنسِّق بعد COMMIT (لا داخل الترانزاكشن).
 */
export async function claimImportedStudent(
  halaqahId: number,
  studentId: string,
  attach: ClaimAttach,
  plan: ContactPlan,
  username: string | null,
): Promise<ClaimResult> {
  const client = await db().pool.connect();
  try {
    await client.query("BEGIN");

    // 1) القفل — بلا شرط active (الموقوف يُربط)
    const locked = await client.query(
      `SELECT name, active FROM students
       WHERE teacher_id = $1 AND id = $2 AND deleted_at IS NULL AND username IS NULL FOR UPDATE`,
      [halaqahId, studentId],
    );
    if (!locked.rows[0]) {
      await client.query("ROLLBACK");
      return { status: "lost" };
    }
    const { name, active } = locked.rows[0] as { name: string; active: boolean };

    // 2) إعادة فحص «لا دخول» بجملة منفصلة عن القفل
    const check = await client.query(
      `SELECT (EXISTS (SELECT 1 FROM student_accounts WHERE halaqah_id = $1 AND student_id = $2)
            OR EXISTS (SELECT 1 FROM student_links WHERE teacher_id = $1 AND student_id = $2)) AS taken`,
      [halaqahId, studentId],
    );
    if (check.rows[0]?.taken) {
      await client.query("ROLLBACK");
      return { status: "lost" };
    }

    // 3) تفرّد اسم المستخدم (بلا حساسية حالة) عبر student_links وstudents — للمسارين
    const wanted = attach.kind === "link" ? attach.linkUsername : username;
    if (wanted) {
      const taken = await client.query(
        `SELECT 1 FROM student_links WHERE lower(link_username) = lower($1)
         UNION ALL
         SELECT 1 FROM students WHERE lower(username) = lower($1)
         LIMIT 1`,
        [wanted],
      );
      if (taken.rows[0]) {
        await client.query("ROLLBACK");
        return { status: "username_taken" };
      }
    }

    // 4) الإدراج
    if (attach.kind === "google") {
      await client.query(
        `INSERT INTO student_accounts (halaqah_id, student_id, provider, provider_subject, provider_email)
         VALUES ($1, $2, 'google', $3, $4)`,
        [halaqahId, studentId, attach.providerSubject, attach.providerEmail],
      );
      if (username) {
        try {
          // العمود الوحيد المكتوب في students؛ الفهرس الفريد شبكة أمان لسباق نادر
          await client.query("UPDATE students SET username = $3 WHERE teacher_id = $1 AND id = $2 AND username IS NULL", [
            halaqahId,
            studentId,
            username,
          ]);
        } catch (error) {
          if (!isUniqueViolation(error)) throw error;
          await client.query("ROLLBACK");
          return { status: "username_taken" };
        }
      }
      await ensureStudentIdentity(client, { halaqahId, id: studentId, name, username, active });
    } else {
      // INSERT صريح لا upsert: لا استبدال لربط قائم
      await client.query(
        `INSERT INTO student_links (teacher_id, student_id, link_username, last_pulled_at, last_summary)
         VALUES ($1, $2, $3, $4, NULL)`,
        [halaqahId, studentId, attach.linkUsername, new Date().toISOString()],
      );
    }

    // 5) إبطال رموز الربط الفعّالة للسجل (لا يبقى رمز صالح لحساب ثانٍ)
    await client.query(
      `UPDATE student_google_link_tokens SET expires_at = now()
       WHERE halaqah_id = $1 AND student_id = $2 AND used_at IS NULL AND expires_at > now()`,
      [halaqahId, studentId],
    );

    // 6) حفظ الجوال والسنة بجملة واحدة لا تستبدل غير الفارغ (FR-024)
    if (planHasContent(plan)) {
      await client.query(
        `UPDATE student_profiles SET
           phone = CASE WHEN phone = '' AND $3::text IS NOT NULL THEN $3 ELSE phone END,
           parent_phone = CASE WHEN parent_phone = '' AND $4::text IS NOT NULL THEN $4 ELSE parent_phone END,
           birth_year = COALESCE(birth_year, $5::smallint)
         WHERE halaqah_id = $1 AND student_id = $2`,
        [halaqahId, studentId, plan.phone, plan.parentPhone, plan.birthYear],
      );
    }

    await client.query("COMMIT");
    return { status: "claimed" };
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

/** ملف طالب جديد (لم يُربط بسجل): الجوالان والسنة. متسامح — فشله لا يُفشل التسجيل (FR-025) */
export async function saveNewStudentContacts(halaqahId: number, studentId: string, plan: ContactPlan): Promise<void> {
  if (!planHasContent(plan)) return;
  try {
    await db().sql`
      INSERT INTO student_profiles (halaqah_id, student_id, phone, parent_phone, birth_year)
      VALUES (${halaqahId}, ${studentId}, ${plan.phone ?? ""}, ${plan.parentPhone ?? ""}, ${plan.birthYear})
      ON CONFLICT DO NOTHING
    `;
  } catch {
    // لا أثر على التسجيل؛ يبقى الطالب بلا جوال في ملفه
  }
}

/** اسم مستخدم طالب Google الجديد (مقبض هوية بلا كلمة مرور). متسامح — 23505 النادر يُبتلع */
export async function setNewStudentUsername(halaqahId: number, studentId: string, username: string): Promise<void> {
  try {
    await db().sql`
      UPDATE students SET username = ${username}
      WHERE teacher_id = ${halaqahId} AND id = ${studentId} AND username IS NULL
    `;
  } catch {
    // سباق نادر على الاسم: يبقى الطالب بلا اسم
  }
}

/** هل الاسم مأخوذ (بلا حساسية حالة) في students.username أو student_links.link_username؟ */
export async function usernameInUse(linkUsername: string): Promise<boolean> {
  const rows = await db().sql`
    SELECT 1 FROM student_links WHERE lower(link_username) = lower(${linkUsername})
    UNION ALL
    SELECT 1 FROM students WHERE lower(username) = lower(${linkUsername})
    LIMIT 1
  `;
  return rows.length > 0;
}

/** حدّ «شبه التطابق» لكل حلقة في الساعة — يتجاوزه الجميع من عناوين مختلفة (يفحص فقط بلا تسجيل) */
export async function halaqahMatchAllowed(halaqahId: number): Promise<boolean> {
  const rows = await db().sql`
    SELECT COUNT(*) AS n FROM invite_attempts
    WHERE ip = ${halaqahKey(halaqahId)} AND created_at > now() - (${INVITE_MATCH_LIMITS.windowMinutes} || ' minutes')::interval
  `;
  return Number(rows[0]?.n ?? 0) < INVITE_MATCH_LIMITS.perHalaqah;
}

export async function recordHalaqahMatchAttempt(halaqahId: number): Promise<void> {
  await db().sql`INSERT INTO invite_attempts (ip, endpoint) VALUES (${halaqahKey(halaqahId)}, 'invite-match')`;
}

/** معرّفات طلاب الحلقة الذين لهم أي دخول (اسم مستخدم أو حساب Google أو ربط tasjeel) — غير المحذوفين */
export async function listLoginAccountIds(halaqahId: number): Promise<string[]> {
  const rows = await db().sql`
    SELECT s.id FROM students s
    WHERE s.teacher_id = ${halaqahId}
      AND s.deleted_at IS NULL
      AND (
        s.username IS NOT NULL
        OR EXISTS (SELECT 1 FROM student_accounts a WHERE a.halaqah_id = s.teacher_id AND a.student_id = s.id)
        OR EXISTS (SELECT 1 FROM student_links l WHERE l.teacher_id = s.teacher_id AND l.student_id = s.id)
      )
  `;
  return rows.map((row) => String(row.id));
}
