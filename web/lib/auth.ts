import "server-only";

import { createHmac, randomBytes, scryptSync, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { recordSeen } from "./activity";
import {
  findStudentAccount,
  findTeacherById,
  sessionSecret,
  studentSessionVersion,
  teacherSessionVersion,
  type Teacher,
} from "./db";
import {
  clearSessionCookie as clearCookieStore,
  readSessionCookie,
  writeSessionCookie,
} from "./session-cookie";
import type { StudentAccount } from "./types";

export const SESSION_COOKIE = "halaqa_session";
export const STUDENT_SESSION_COOKIE = "halaqa_student";
const SESSION_MAX_AGE_SECONDS = 60 * 60 * 24 * 30; // ٣٠ يوماً

/** تجزئة كلمة المرور بـ scrypt — مدمج في Node، فلا حاجة لمكتبة خارجية */
export function hashPassword(password: string): string {
  const salt = randomBytes(16).toString("hex");
  const derived = scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${derived}`;
}

/** حساب أنشأه جوجل أو أُبطلت كلمة مروره: بصمة بلا ":" لا تقبل أي كلمة مرور */
export function hasUsablePassword(stored: string | null | undefined): boolean {
  return typeof stored === "string" && stored.includes(":");
}

export const GOOGLE_ONLY_MESSAGE =
  "حسابك مربوط بجوجل وما له كلمة مرور — ادخل بزر «الدخول بحساب جوجل»، أو عيّن كلمة مرور من (استرجاع كلمة المرور) برمز يوصلك على الإيميل";

/** بصمة ثابتة لمعادلة زمن التحقق حين لا حساب بهذا المعرّف (لا يُطابقها أي كلمة عملياً) */
export const LOGIN_DUMMY_PASSWORD_HASH = `${"00".repeat(16)}:${"00".repeat(64)}`;

export function verifyPassword(password: string, stored: string): boolean {
  const [salt, expectedHex] = stored.split(":");
  if (!salt || !expectedHex) return false;

  const expected = Buffer.from(expectedHex, "hex");
  const candidate = scryptSync(password, salt, expected.length);
  return candidate.length === expected.length && timingSafeEqual(candidate, expected);
}

async function sign(payload: string): Promise<string> {
  return createHmac("sha256", await sessionSecret()).update(payload).digest("hex");
}

export async function createSessionToken(teacherId: number, sessionVersion: number): Promise<string> {
  const payload = `${teacherId}.${sessionVersion}.${Date.now()}`;
  return `${payload}.${await sign(payload)}`;
}

/** يتحقق من التوقيع والصلاحية، ويرجع هوية جلسة المعلّم أو null */
export async function readSessionToken(
  token: string,
): Promise<{ teacherId: number; sessionVersion: number } | null> {
  const parts = token.split(".");
  // رموز ما قبل نسخ الجلسات: ٣ أجزاء بلا نسخة — تُعامل كنسخة ٠
  if (parts.length !== 3 && parts.length !== 4) return null;
  const idPart = parts[0];
  const versionPart = parts.length === 4 ? parts[1] : "0";
  const issuedPart = parts.length === 4 ? parts[2] : parts[1];
  const signature = parts.length === 4 ? parts[3] : parts[2];

  const expected = await sign(
    parts.length === 4 ? `${idPart}.${versionPart}.${issuedPart}` : `${idPart}.${issuedPart}`,
  );
  if (signature.length !== expected.length) return null;
  if (!timingSafeEqual(Buffer.from(signature), Buffer.from(expected))) return null;

  const issuedAt = Number(issuedPart);
  const teacherId = Number(idPart);
  const sessionVersion = Number(versionPart);
  if (!Number.isFinite(issuedAt) || !Number.isInteger(teacherId)) return null;
  if (!Number.isInteger(sessionVersion) || sessionVersion < 0) return null;
  if (Date.now() - issuedAt > SESSION_MAX_AGE_SECONDS * 1000) return null;

  return { teacherId, sessionVersion };
}

export async function setSessionCookie(teacherId: number): Promise<void> {
  const store = await cookies();
  writeSessionCookie(
    store,
    SESSION_COOKIE,
    await createSessionToken(teacherId, await teacherSessionVersion(teacherId)),
    SESSION_MAX_AGE_SECONDS,
  );
}

export async function clearSessionCookie(): Promise<void> {
  const store = await cookies();
  clearCookieStore(store, SESSION_COOKIE);
}

/** المعلّم صاحب الجلسة الحالية، أو null إن لم يكن مسجّلاً */
export async function currentTeacher(): Promise<Teacher | null> {
  const store = await cookies();
  const token = readSessionCookie(store, SESSION_COOKIE);
  if (!token) return null;

  const session = await readSessionToken(token);
  if (session === null) return null;
  const teacher = await findTeacherById(session.teacherId);
  // عدم تطابق نسخة الجلسة = صدرت قبل تغيير كلمة مرور أو "إنهاء كل الجلسات" — غير موثّق
  if (!teacher || teacher.sessionVersion !== session.sessionVersion) return null;
  // حساب موقوف من مشرف الحلقة = غير موثّق مهما كانت صلاحية رمز جلسته
  if (teacher.deactivatedAt) return null;
  // نشاط الحسابات: آخر ظهور (مكبوح ١٠ دقائق، صامت الفشل، بلا نسبة أثناء «عرض كـ»)
  await recordSeen({ role: "teacher", teacherId: teacher.id });
  return teacher;
}

/** رد موحّد لمن ليس مسجّل الدخول */
export function unauthorized(): Response {
  return Response.json({ error: "يجب تسجيل الدخول أولاً" }, { status: 401 });
}

// ————— جلسة الطالب —————
// كوكي منفصل عن المعلّم حتى يمكن أن يكون الجهاز مسجّلاً بالدورين معاً دون تعارض.
// الحمولة تحمل معرّف المعلّم ومعرّف الطالب (مُرمّزاً base64url لأنه نصّ قد يحوي أي محرف).

function studentPayload(teacherId: number, studentId: string, sessionVersion: number, issuedAt: number): string {
  const encodedId = Buffer.from(studentId).toString("base64url");
  return `student.${teacherId}.${encodedId}.${sessionVersion}.${issuedAt}`;
}

export async function createStudentSessionToken(
  teacherId: number,
  studentId: string,
  sessionVersion: number,
): Promise<string> {
  const payload = studentPayload(teacherId, studentId, sessionVersion, Date.now());
  return `${payload}.${await sign(payload)}`;
}

/** يتحقق من التوقيع والصلاحية، ويرجع (الحلقة، الطالب، نسخة الجلسة) أو null */
export async function readStudentSessionToken(
  token: string,
): Promise<{ teacherId: number; studentId: string; sessionVersion: number } | null> {
  const parts = token.split(".");
  // رموز ما قبل نسخ الجلسات: ٥ أجزاء بلا نسخة — تُعامل كنسخة ٠
  if (parts.length !== 5 && parts.length !== 6) return null;
  const [tag, idPart, encodedId] = parts;
  const versionPart = parts.length === 6 ? parts[3] : "0";
  const issuedPart = parts.length === 6 ? parts[4] : parts[3];
  const signature = parts.length === 6 ? parts[5] : parts[4];
  if (tag !== "student") return null;

  const expected = await sign(
    parts.length === 6
      ? `${tag}.${idPart}.${encodedId}.${versionPart}.${issuedPart}`
      : `${tag}.${idPart}.${encodedId}.${issuedPart}`,
  );
  if (signature.length !== expected.length) return null;
  if (!timingSafeEqual(Buffer.from(signature), Buffer.from(expected))) return null;

  const issuedAt = Number(issuedPart);
  const teacherId = Number(idPart);
  const sessionVersion = Number(versionPart);
  if (!Number.isFinite(issuedAt) || !Number.isInteger(teacherId)) return null;
  if (!Number.isInteger(sessionVersion) || sessionVersion < 0) return null;
  if (Date.now() - issuedAt > SESSION_MAX_AGE_SECONDS * 1000) return null;

  const studentId = Buffer.from(encodedId, "base64url").toString();
  if (!studentId) return null;
  return { teacherId, studentId, sessionVersion };
}

export async function setStudentSessionCookie(
  teacherId: number,
  studentId: string,
): Promise<void> {
  const store = await cookies();
  writeSessionCookie(
    store,
    STUDENT_SESSION_COOKIE,
    await createStudentSessionToken(teacherId, studentId, await studentSessionVersion(teacherId, studentId)),
    SESSION_MAX_AGE_SECONDS,
  );
}

export async function clearStudentSessionCookie(): Promise<void> {
  const store = await cookies();
  clearCookieStore(store, STUDENT_SESSION_COOKIE);
}

/** الطالب صاحب الجلسة الحالية، أو null إن لم يكن مسجّلاً */
export async function currentStudent(): Promise<StudentAccount | null> {
  const store = await cookies();
  const token = readSessionCookie(store, STUDENT_SESSION_COOKIE);
  if (!token) return null;

  const parsed = await readStudentSessionToken(token);
  if (parsed === null) return null;
  const account = await findStudentAccount(parsed.teacherId, parsed.studentId);
  // عدم تطابق نسخة الجلسة = صدرت قبل إعادة تعيين بيانات دخول الطالب — غير موثّق
  if (!account || account.sessionVersion !== parsed.sessionVersion) return null;
  // نشاط الحسابات: آخر ظهور (مكبوح ١٠ دقائق، صامت الفشل، بلا نسبة أثناء «عرض كـ»)
  await recordSeen({ role: "student", halaqahId: account.teacherId, studentId: account.id });
  return account;
}

/** رد موحّد لطالب غير مسجّل */
export function studentUnauthorized(): Response {
  return Response.json({ error: "يجب على الطالب تسجيل الدخول أولاً" }, { status: 401 });
}
