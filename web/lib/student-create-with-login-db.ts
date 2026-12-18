import "server-only";

import { randomBytes } from "node:crypto";
import { db, setStudentCredentials, upsertStudent } from "./db";
import { getPostgresErrorCode } from "./db-missing";
import { recordLoginSource } from "./login-source-db";
import { usernameTakenByOther } from "./student-login-state-db";
import { UserError } from "./user-error";

/*
  009 US10 (FR-096–100، D13) — طالب جديد + اسم مستخدم وكلمة مرور في معاملة واحدة.
  يعيد استعمال منطق 007 القائم لا نسخاً موازياً: فحص `usernameTakenByOther` (التفرّد عبر students وstudent_links)،
  و`upsertStudent` و`setStudentCredentials` بالعميل نفسه، ثم مصدر الدخول «teacher» بعد COMMIT بتسامح.
  طالب جديد ⇒ لا دخول سابق (حراسة «حساب واحد» تتحقق دائماً). الفشل في أي خطوة ⇒ ROLLBACK فلا طالب بلا دخول.
*/

const USERNAME_TAKEN_MESSAGE = "اسم المستخدم مستخدم من قبل";

export type CreateStudentWithLoginInput = {
  halaqahId: number;
  name: string;
  group: string;
  /** موحَّد ومُتحقَّق منه عند المستدعي (لاتيني ٣–٤٠) */
  username: string;
  passwordHash: string;
};

export type CreateStudentWithLoginResult =
  | { ok: true; studentId: string }
  | { ok: false; code: "USERNAME_TAKEN" };

function isUniqueViolation(error: unknown): boolean {
  return getPostgresErrorCode(error) === "23505";
}

export async function createStudentWithLogin(input: CreateStudentWithLoginInput): Promise<CreateStudentWithLoginResult> {
  // معرّف الطالب hex كما في بقية النظام؛ يولّده الخادم لا العميل
  const studentId = randomBytes(8).toString("hex");

  if (await usernameTakenByOther(input.halaqahId, studentId, input.username)) {
    return { ok: false, code: "USERNAME_TAKEN" };
  }

  const client = await db().pool.connect();
  try {
    await client.query("BEGIN");
    const created = await upsertStudent(
      input.halaqahId,
      { id: studentId, name: input.name, group: input.group, ranges: [], mastery: {}, active: true, rating: 0 },
      0,
      client,
    );
    if (!created) throw new Error("student id collision");
    await setStudentCredentials(input.halaqahId, studentId, input.username, input.passwordHash, client);
    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK").catch(() => undefined);
    if (isUniqueViolation(error) || (error instanceof UserError && error.message === USERNAME_TAKEN_MESSAGE)) {
      return { ok: false, code: "USERNAME_TAKEN" };
    }
    throw error;
  } finally {
    client.release();
  }

  // مصدر الدخول «أعطاه المعلّم» بعد النجاح فقط؛ متسامح ولا يغيّر الرد
  try {
    await recordLoginSource(input.halaqahId, studentId, "teacher");
  } catch {
    // لا أثر على الرد
  }
  return { ok: true, studentId };
}
