import "server-only";

import { db } from "./db";
import { isMissingSchemaError, SCHEMA_UPDATE_REQUIRED_MESSAGE } from "./db-missing";
import { featureSource, permissionScoped, type HalaqahScopeRow } from "./halaqah-scope";
import { FEATURE_REGISTRY, getAnyFeature, type RegistryFeature } from "./mosque/features";
import { UserError } from "./user-error";

/*
  009 — نطاق الحلقة وحالة مميزاتها (FR-002، FR-007–010، FR-047، research R4).

  القراءة متسامحة مع غياب المخطط (الكود قد يُنشر قبل المايقريشن): خطأ 42P01/42703 ⇒ «كما اليوم»
  (halaqah_features غائب = لا تجاوزات فالميزة الجاهزة مفعّلة، وhalaqahs.standalone_origin غائب = false).
  الكتابة لا تتسامح: ترمي UserError("يلزم تحديث قاعدة البيانات").
  لا تخزين عبر الطلبات هنا: «يسري عند الطلب التالي» (FR-007)؛ التخزين لكل طلب في lib/team/authz.ts.
*/

type FeatureOverrides = ReadonlyMap<string, boolean>;

/** صف الحلقة + تجاوزات المميزات (كلها أو ميزة واحدة) بجملة واحدة؛ null إن لم توجد الحلقة */
async function readScopeAndOverrides(
  halaqahId: number,
  onlyKey: string | null,
): Promise<{ scope: HalaqahScopeRow; overrides: FeatureOverrides } | null> {
  let rows: Record<string, unknown>[];
  try {
    rows = (await db().sql`
      SELECT h.mosque_id, h.standalone_origin, f.feature_key, f.enabled
      FROM halaqahs h
      LEFT JOIN halaqah_features f
        ON f.halaqah_id = h.id AND (${onlyKey}::text IS NULL OR f.feature_key = ${onlyKey}::text)
      WHERE h.id = ${halaqahId}
    `) as Record<string, unknown>[];
  } catch (error) {
    if (!isMissingSchemaError(error)) throw error;
    // المايقريشن لم يُطبَّق: الجامع كما هو، لا «بدأت مستقلة»، ولا تجاوزات
    const fallback = (await db().sql`SELECT mosque_id FROM halaqahs WHERE id = ${halaqahId}`) as Record<string, unknown>[];
    const row = fallback[0];
    if (!row) return null;
    return { scope: { mosqueId: toMosqueId(row.mosque_id), standaloneOrigin: false }, overrides: new Map() };
  }

  const first = rows[0];
  if (!first) return null;
  const overrides = new Map<string, boolean>();
  for (const row of rows) {
    if (typeof row.feature_key === "string") overrides.set(row.feature_key, row.enabled === true);
  }
  return {
    scope: { mosqueId: toMosqueId(first.mosque_id), standaloneOrigin: first.standalone_origin === true },
    overrides,
  };
}

function toMosqueId(value: unknown): number | null {
  return value === null || value === undefined ? null : Number(value);
}

/** نطاق الحلقة لحظة الطلب (لا من الجلسة)؛ null إن لم توجد */
export async function loadHalaqahScope(halaqahId: number): Promise<HalaqahScopeRow | null> {
  const snapshot = await readScopeAndOverrides(halaqahId, "");
  return snapshot ? snapshot.scope : null;
}

/** حالة الميزات عند جامع الحلقة (مفتاح ← مفعّلة) بجملة واحدة؛ الغياب = defaultEnabled في السجل */
async function readMosqueStates(mosqueId: number): Promise<Map<string, boolean>> {
  const rows = (await db().sql`
    SELECT feature_key, enabled FROM mosque_features WHERE mosque_id = ${mosqueId}
  `) as Record<string, unknown>[];
  const out = new Map<string, boolean>();
  for (const row of rows) out.set(String(row.feature_key), row.enabled === true);
  return out;
}

/** قاعدة الحلّال (research R4) على لقطة جاهزة — نقية */
function stateFor(
  scope: HalaqahScopeRow,
  feature: RegistryFeature,
  overrides: FeatureOverrides,
  mosqueStates: ReadonlyMap<string, boolean>,
): boolean {
  switch (featureSource(scope, feature)) {
    case "off":
      return false;
    case "always":
      return true;
    case "mosque":
      // كما isFeatureEnabled في lib/mosque/db.ts: الجاهزة فقط، والغياب = الافتراضي
      return feature.status === "ready" && (mosqueStates.get(feature.key) ?? feature.defaultEnabled);
    case "halaqah":
      return feature.standalone.status === "ready" && (overrides.get(feature.key) ?? true);
  }
}

/**
 * هل الميزة مفعّلة فعلاً لهذه الحلقة؟ مفتاح مجهول أو حلقة غير موجودة ⇒ false.
 * حلقة الجامع تتبع إعدادات الجامع (FR-047)، وحلقة بلا جامع تتبع halaqah_features (لا صف = مفعّلة للجاهزة).
 */
export async function resolveHalaqahFeature(halaqahId: number, key: string): Promise<boolean> {
  const feature = getAnyFeature(key);
  if (!feature) return false;
  const snapshot = await readScopeAndOverrides(halaqahId, key);
  if (!snapshot) return false;
  const mosqueStates =
    featureSource(snapshot.scope, feature) === "mosque" && snapshot.scope.mosqueId !== null
      ? await readMosqueStates(snapshot.scope.mosqueId)
      : new Map<string, boolean>();
  return stateFor(snapshot.scope, feature, snapshot.overrides, mosqueStates);
}

/**
 * الحالة الفعلية لكل ميزة متاحة لهذه الحلقة (مفتاح ← مفعّلة). غير الجاهزة لها (soon/deferred/
 * mosque_only لحلقة بلا جامع) غائبة من النتيجة (بطاقة «قريباً» من standaloneFeatureCards). حلقة غير موجودة ⇒ {}.
 */
export async function getHalaqahFeatureStates(halaqahId: number): Promise<Record<string, boolean>> {
  const snapshot = await readScopeAndOverrides(halaqahId, null);
  if (!snapshot) return {};
  const { scope, overrides } = snapshot;
  const mosqueStates = scope.mosqueId !== null ? await readMosqueStates(scope.mosqueId) : new Map<string, boolean>();

  const out: Record<string, boolean> = {};
  for (const feature of FEATURE_REGISTRY) {
    if (featureSource(scope, feature) === "off") continue;
    out[feature.key] = stateFor(scope, feature, overrides, mosqueStates);
  }
  return out;
}

/** يضبط حالة ميزة حلقة بلا جامع (upsert)؛ لا يمسّ بيانات الميزة (FR-008). يرمي إن لم يُطبَّق المخطط */
export async function setHalaqahFeature(
  halaqahId: number,
  key: string,
  enabled: boolean,
  byTeacherId: number,
): Promise<void> {
  try {
    await db().sql`
      INSERT INTO halaqah_features (halaqah_id, feature_key, enabled, updated_by)
      VALUES (${halaqahId}, ${key}, ${enabled}, ${byTeacherId})
      ON CONFLICT (halaqah_id, feature_key)
      DO UPDATE SET enabled = EXCLUDED.enabled, updated_by = EXCLUDED.updated_by, updated_at = now()
    `;
  } catch (error) {
    if (isMissingSchemaError(error)) throw new UserError(SCHEMA_UPDATE_REQUIRED_MESSAGE);
    throw error;
  }
}

/** إعداد الميزة (JSON) من halaqah_features.config؛ null بلا صف أو بلا مخطط. القراءة متسامحة */
export async function getHalaqahFeatureConfig<T = unknown>(halaqahId: number, key: string): Promise<T | null> {
  try {
    const rows = (await db().sql`
      SELECT config FROM halaqah_features WHERE halaqah_id = ${halaqahId} AND feature_key = ${key}
    `) as Record<string, unknown>[];
    const row = rows[0];
    return row ? (row.config as T) : null;
  } catch (error) {
    if (isMissingSchemaError(error)) return null;
    throw error;
  }
}

/**
 * يحفظ إعداد الميزة بلا تغيير حالة تفعيلها: صف جديد يبدأ مفعّلاً (= الافتراضي للجاهزة)،
 * وصف قائم يُحدَّث إعداده فقط. يرمي إن لم يُطبَّق المخطط.
 */
export async function setHalaqahFeatureConfig(
  halaqahId: number,
  key: string,
  config: unknown,
  byTeacherId?: number,
): Promise<void> {
  try {
    await db().sql`
      INSERT INTO halaqah_features (halaqah_id, feature_key, enabled, config, updated_by)
      VALUES (${halaqahId}, ${key}, true, ${JSON.stringify(config ?? {})}::jsonb, ${byTeacherId ?? null})
      ON CONFLICT (halaqah_id, feature_key)
      DO UPDATE SET config = EXCLUDED.config, updated_by = EXCLUDED.updated_by, updated_at = now()
    `;
  } catch (error) {
    if (isMissingSchemaError(error)) throw new UserError(SCHEMA_UPDATE_REQUIRED_MESSAGE);
    throw error;
  }
}

/** هل الحلقة تمرّ على الصلاحيات الفردية؟ (اختصار لنقطة التحقق) — null إن لم توجد */
export async function isHalaqahPermissionScoped(halaqahId: number): Promise<boolean | null> {
  const scope = await loadHalaqahScope(halaqahId);
  return scope ? permissionScoped(scope) : null;
}
