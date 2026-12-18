import "server-only";

import { db } from "@/lib/db";
import { UserError } from "@/lib/user-error";

/*
  ترانزاكشن بقفل صف الحلقة (D7): كل ترقية/تخفيض/منح عريف يمرّ من هنا فيُسلسَل بلا سباق.
  الفشل ⇒ ROLLBACK ثم يُعاد الخطأ؛ الاتصال يُحرَّر دائماً.
*/

type Pool = ReturnType<typeof db>["pool"];
export type TxClient = Awaited<ReturnType<Pool["connect"]>>;

export async function withHalaqahLock<T>(halaqahId: number, fn: (client: TxClient) => Promise<T>): Promise<T> {
  const client = await db().pool.connect();
  try {
    await client.query("BEGIN");
    const lock = await client.query("SELECT id FROM halaqahs WHERE id = $1 FOR UPDATE", [halaqahId]);
    if ((lock.rows?.length ?? 0) === 0) throw new UserError("الحلقة غير موجودة");
    const result = await fn(client);
    await client.query("COMMIT");
    return result;
  } catch (error) {
    await client.query("ROLLBACK").catch(() => undefined);
    throw error;
  } finally {
    client.release();
  }
}
