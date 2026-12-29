import "server-only";

import { db } from "@/lib/db";

export type HalaqahCapacity = { capacity: number | null; count: number; hasMosque: boolean };

/** حدّ الحلقة وعدد طلابها الفعّالين الآن؛ null لحلقة غير موجودة */
export async function getHalaqahCapacity(halaqahId: number): Promise<HalaqahCapacity | null> {
  const rows = (await db().sql`
    SELECT h.capacity, h.mosque_id,
           (SELECT count(*)::int FROM students s
             WHERE s.teacher_id = h.id AND s.deleted_at IS NULL AND s.active) AS cnt
    FROM halaqahs h WHERE h.id = ${halaqahId}
  `) as Record<string, unknown>[];
  const row = rows[0];
  if (!row) return null;
  return {
    capacity: row.capacity === null || row.capacity === undefined ? null : Number(row.capacity),
    count: Number(row.cnt ?? 0),
    hasMosque: row.mosque_id !== null && row.mosque_id !== undefined,
  };
}

/** يحفظ حدّ حلقة مستقلة؛ false لحلقة بجامع (سعتها عند إدارة الجامع) */
export async function setStandaloneCapacity(halaqahId: number, capacity: number | null): Promise<boolean> {
  const rows = (await db().sql`
    UPDATE halaqahs SET capacity = ${capacity} WHERE id = ${halaqahId} AND mosque_id IS NULL RETURNING id
  `) as Record<string, unknown>[];
  return rows.length > 0;
}
