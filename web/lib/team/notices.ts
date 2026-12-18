import "server-only";

import { db } from "@/lib/db";
import { isMissingSchemaError } from "@/lib/db-missing";
import { loadHalaqahScope, resolveHalaqahFeature } from "@/lib/halaqah-access-db";
import type { Teacher } from "@/lib/db";

/*
  إشعارات «مرة واحدة» داخل التطبيق (FR-108، SC-029). الإغلاق يُحفظ لكل معلّم في teacher_notice_dismissals،
  فلا يتكرر، ويظهر للمشرف الجديد أو لحلقة جديدة عند أول دخول. حالياً إشعار واحد: «التسجيل العام صار مفتوحاً».
  يخرج المفتاح فقط (النص في الواجهة)، بلا أي بيانات.
*/

export const OPEN_REGISTRATION_NOTICE = "open_registration_v1";
export const NOTICE_KEYS = [OPEN_REGISTRATION_NOTICE] as const;
export type NoticeKey = (typeof NOTICE_KEYS)[number];

export function isNoticeKey(value: unknown): value is NoticeKey {
  return typeof value === "string" && (NOTICE_KEYS as readonly string[]).includes(value);
}

export type NoticeContext = {
  isSupervisor: boolean;
  /** حلقة بلا جامع (لها رابط تسجيل عام) */
  standalone: boolean;
  registrationOpen: boolean;
  dismissed: ReadonlySet<string>;
};

/** الإشعارات الفعّالة (نقية): لكل مشرف حلقة مستقلة التسجيل عندها مفتوح ولم يغلق الإشعار */
export function activeNotices(ctx: NoticeContext): NoticeKey[] {
  const out: NoticeKey[] = [];
  if (ctx.isSupervisor && ctx.standalone && ctx.registrationOpen && !ctx.dismissed.has(OPEN_REGISTRATION_NOTICE)) {
    out.push(OPEN_REGISTRATION_NOTICE);
  }
  return out;
}

async function readDismissed(teacherId: number): Promise<Set<string> | null> {
  try {
    const rows = (await db().sql`
      SELECT notice_key FROM teacher_notice_dismissals WHERE teacher_id = ${teacherId}
    `) as Record<string, unknown>[];
    return new Set(rows.map((r) => String(r.notice_key)));
  } catch (error) {
    if (isMissingSchemaError(error)) return null;
    throw error;
  }
}

/** إشعارات هذا المعلّم الآن. قبل المايقريشن أو لغير المشرف أو لحلقة جامع: لا شيء */
export async function listTeacherNotices(teacher: Teacher): Promise<NoticeKey[]> {
  if (teacher.role !== "supervisor") return [];
  const scope = await loadHalaqahScope(teacher.halaqahId);
  if (!scope || scope.mosqueId !== null) return [];
  const dismissed = await readDismissed(teacher.id);
  if (!dismissed) return [];
  const registrationOpen = await resolveHalaqahFeature(teacher.halaqahId, "registration");
  return activeNotices({ isSupervisor: true, standalone: true, registrationOpen, dismissed });
}

/** إغلاق إشعار لهذا المعلّم (idempotent) */
export async function dismissNotice(teacherId: number, key: NoticeKey): Promise<void> {
  await db().sql`
    INSERT INTO teacher_notice_dismissals (teacher_id, notice_key) VALUES (${teacherId}, ${key})
    ON CONFLICT (teacher_id, notice_key) DO NOTHING
  `;
}
