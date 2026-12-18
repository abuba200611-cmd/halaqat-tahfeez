# العقد: السجلات ونقطة التحقق (وحدات داخلية)

> توقيعات مبدئية تُثبَّت باختبارات T010–T015 وT020–T024 قبل التنفيذ؛ السلوكيات أدناه ثابتة والتفاصيل قابلة للتعديل.

## `lib/team/limits.ts`
```ts
export const MAX_SUPERVISORS = 3;   // قرار 10 (يؤكده المالك: 2 أو 3)
export const MAX_ARIFS = 3;         // قرار 11
```

## `lib/mosque/features.ts` (تعديل)
```ts
export type StandaloneStatus = "ready" | "soon" | "deferred" | "mosque_only";
export type FeatureScope = "mosque" | "standalone" | "both";
export type Feature = {
  key: string; nameAr: string; descriptionAr: string; defaultEnabled: boolean; status: FeatureStatus;
  scope: FeatureScope;                                   // الافتراضي "mosque" للمدخلات القائمة بلا تعديل نصها
  standalone: { status: StandaloneStatus; adapted: boolean; gate: "all" | "standalone_only" };
};
export const FEATURE_REGISTRY: readonly Feature[];       // المصدر (29 مدخلاً: 28 + knights)
export const FEATURES: readonly Feature[];               // مشتق: scope !== "standalone" — نفس الـ28 بنفس الترتيب
export const STANDALONE_FEATURES: readonly Feature[];    // مشتق: scope !== "mosque"
export function standaloneFeatureCards(states): { feature: Feature; enabled: boolean; toggleable: boolean }[]; // ready قابلة للتبديل، soon معطّلة، غيرهما مخفية
```
**ثوابت**: `FEATURES.length === 28` ومفاتيحها وترتيبها كما اليوم (اختبار T012)؛ `getFeature(key)` تبقى تبحث في `FEATURES` (للجامع) و`getAnyFeature(key)` تبحث في `FEATURE_REGISTRY`.

## `lib/team/permissions.ts`
```ts
export type PermissionSubject = "teacher" | "student";
export type PermissionDef = {
  key: string; labelAr: string; descAr: string; group: string;
  appliesTo: readonly PermissionSubject[];
  defaultForTeacher: boolean; defaultForStudent: boolean;
  legacy: boolean;                      // ضمن قدرات المعلّم الحالية (FR-014)
  requiresFeature?: string;
};
export const PERMISSIONS: readonly PermissionDef[];       // المصدر الوحيد (§research R5)
export function getPermission(key: string): PermissionDef | undefined;
export function permissionsFor(subject: PermissionSubject): PermissionDef[];
export type PermissionKey = (typeof PERMISSIONS)[number]["key"];
```

## `lib/team/supervisor-actions.ts`
```ts
export type SupervisorActionDef = { key: string; labelAr: string; legacySupervisorOnly: boolean };
export const SUPERVISOR_ACTIONS: readonly SupervisorActionDef[];   // غير قابلة للتفويض أبداً (قرار 9)
export function isEnforcedFor(action: SupervisorActionDef, permissionScoped: boolean): boolean; // الجامع الأصلي: legacySupervisorOnly فقط
```

## `lib/team/effective-permissions.ts` (نقي)
```ts
export type GrantRow = { key: string; granted: boolean };
export function effectivePermissions(input: {
  subject: PermissionSubject; role: "supervisor" | "assistant" | "student";
  rows: GrantRow[]; features: Record<string, boolean>; registry?: readonly PermissionDef[];
}): Record<string, boolean>;
```
- `role==="supervisor"` ⇒ كل صلاحيات التفويض `true` (لا صفوف).
- غير ذلك: `override ?? baseline`؛ `requiresFeature` معطّلة ⇒ `false` (القيمة المخزَّنة لا تُمسّ).
- `registry` يُحقن في الاختبار (SC-007): إضافة مدخل تجريبي يظهر في النتيجة بلا أي تعديل آخر.

## `lib/halaqah-scope.ts` (نقي)
```ts
export type HalaqahScopeRow = { mosqueId: number | null; standaloneOrigin: boolean };
export function permissionScoped(row: HalaqahScopeRow): boolean;           // mosqueId==null || standaloneOrigin
export function featureSource(row: HalaqahScopeRow, feature: Feature): "halaqah" | "mosque" | "off" | "always";
export function roleLabelAr(role: "supervisor" | "assistant", scoped: boolean, plural?: boolean): string;
```

## `lib/halaqah-access-db.ts` (`server-only`، قراءة متسامحة)
```ts
export async function loadHalaqahScope(halaqahId: number): Promise<HalaqahScopeRow | null>;
export async function resolveHalaqahFeature(halaqahId: number, key: string): Promise<boolean>;
export async function getHalaqahFeatureStates(halaqahId: number): Promise<Record<string, boolean>>;
export async function setHalaqahFeature(halaqahId: number, key: string, enabled: boolean, byTeacherId: number): Promise<void>;
export async function getHalaqahFeatureConfig<T>(halaqahId: number, key: string): Promise<unknown>;
export async function setHalaqahFeatureConfig(halaqahId: number, key: string, config: unknown): Promise<void>;
```
قراءة: خطأ جدول/عمود غائب ⇒ الافتراضي «كما اليوم» (مفعّلة للمتاح، `standaloneOrigin=false`). كتابة: ترمي `UserError("يلزم تحديث قاعدة البيانات")`.

## `lib/team/authz.ts` (`server-only`)
```ts
export type TeacherAccess = { scoped: boolean; isSupervisor: boolean; permissions: Record<string, boolean>; features: Record<string, boolean> };
export async function loadTeacherAccess(teacher: Teacher): Promise<TeacherAccess>;   // مخزَّن لكل كائن معلّم
export async function requirePermission(teacher: Teacher, key: string): Promise<Response | null>;
export async function requireSupervisorAction(teacher: Teacher, actionKey: string, message?: string): Promise<Response | null>;
export async function requireFeature(halaqahId: number, key: string): Promise<Response | null>;
export async function requireStudentPermission(student: StudentAccount, key: string): Promise<Response | null>;
```
- حلقة جامع أصلية (`!scoped`): `requirePermission` ⇒ `null` دائماً (لا تصفية)؛ `requireSupervisorAction` ⇒ فحص `role` فقط للأفعال ذات `legacySupervisorOnly`.
- الرفض: `403` JSON عربي بحقل `code`.
- ملف اختبار مشترك `lib/team/authz.test-utils.ts` يوفّر `mockAuthz({ allow })` لاختبارات المسارات القائمة (T024).

## `lib/team/grants-db.ts`
```ts
export async function listGrants(halaqahId: number, kind: PermissionSubject, subjectId: string): Promise<GrantRow[]>;
export async function setGrant(halaqahId: number, actorTeacherId: number, kind: PermissionSubject, subjectId: string, key: string, granted: boolean):
  Promise<{ ok: true } | { ok: false; status: 404 | 409 | 400; code: string; error: string }>;
export async function clearStudentGrants(halaqahId: number, studentId: string): Promise<void>;
export async function countArifs(halaqahId: number): Promise<number>;
```
`setGrant` للطالب: ترانزاكشن + قفل الحلقة + فحص (طالب فعّال، له دخول، `key` ينطبق على `student`) + سقف `MAX_ARIFS` عند الانتقال من «لا صلاحيات» إلى «صلاحية واحدة».

## `lib/team/team-db.ts`
```ts
export async function listTeam(halaqahId: number): Promise<TeamMember[]>;                 // مشرفون + معلّمون + حالة
export async function promoteToSupervisor(halaqahId: number, actorId: number, targetId: number): Promise<TeamChange>;
export async function demoteSupervisor(halaqahId: number, actorId: number, targetId: number): Promise<TeamChange>;
export type TeamChange = { ok: true } | { ok: false; status: 404 | 409; code: "SUPERVISOR_CAP" | "LAST_SUPERVISOR" | "NOT_ASSISTANT" | "NOT_SUPERVISOR" | "TARGET_SUSPENDED"; error: string };
```

## `lib/team/events-db.ts`
```ts
export const TEAM_EVENT_KINDS = [...] as const;
export async function logTeamEvent(e: { halaqahId; actorTeacherId; kind; subjectKind?; subjectId?; detail?: Record<string, unknown> }): Promise<void>; // لا يرمي أبداً
export async function listTeamEvents(halaqahId: number, limit = 100): Promise<TeamEventRow[]>;
```
يُقبل `detail` بعد `sanitizeAuditDetails` نفسها (بلا أسرار).

## `lib/team/route-policy.ts`
```ts
export type Rule = { kind: "open" } | { kind: "perm"; key: string } | { kind: "supervisor"; action: string }
  | { kind: "feature"; key: string } | { kind: "public" } | { kind: "external" } | { kind: "student" } | { kind: "parent" }
  | { kind: "mosque" } | { kind: "dev" };
export const ROUTE_POLICY: Record<string, Rule>;   // "GET /api/attendance" → ...
```
مفصَّل في [route-policy.md](./route-policy.md).
