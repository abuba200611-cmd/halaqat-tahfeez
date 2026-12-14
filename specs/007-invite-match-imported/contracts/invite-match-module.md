# العقد: واجهات الوحدات الداخلية

> توقيعات مبدئية تُثبَّت باختبارات T006–T008 وT011–T012 قبل التنفيذ؛ التفاصيل الدقيقة قابلة للتعديل ما دامت السلوكيات أدناه محفوظة.

## `lib/invite-match-input.ts` (نقي)

```ts
export type MatchInput = {
  phoneKey: string;               // آخر ≤9 أرقام من الجوال الإلزامي
  phoneDigits: string;            // الرقم المنظَّف (أرقام فقط) — يُحفظ في ملف الطالب عند اللزوم
  phoneOwner: "student" | "parent"; // جواب «رقمك أم ولي أمرك؟» (إلزامي) — يحدّد الخانة
  secondPhoneDigits: string | null;
  username: string;               // ^[a-z0-9._-]{3,40}$ (parseUsername)
  secondPhoneKey: string | null;
  birthYear: number | null;
  nameTokens: string[];           // ≥ 1
};

export type RawMatchInput = { studentName: unknown; phone: unknown; phoneOwner: unknown; username?: unknown; secondPhone?: unknown; birthYear?: unknown };
export function parseUsername(raw: unknown): { ok: true; username: string } | { ok: false; error: string };   // أرقام عربية ⇒ لاتينية؛ يُصغَّر؛ ثم ^[a-z0-9._-]{3,40}$

export function parseMatchInput(raw: RawMatchInput, currentYear: number):
  | { ok: true; input: MatchInput }
  | { ok: false; error: string };   // رسالة عربية عامة
```

**السلوكيات**: الجوال إلزامي (فارغ ⇒ خطأ)؛ `phoneOwner` إلزامي ∈ {student, parent}؛ الأرقام العربية/الفارسية تُحوَّل؛ 7–15 رقماً؛ `phoneDigits` يُعاد مع `phoneKey`؛ الجوال الثاني الفارغ ⇒ `null`، والمطابق للأول ⇒ `null`؛ السنة الفارغة ⇒ `null`، خارج المدى (`parseBirthYear` = "invalid") ⇒ خطأ؛ الاسم الخالي من كلمات ⇒ خطأ.

## `lib/invite-match-name.ts` (نقي)

```ts
export function nameTokens(name: string): string[];                         // تطبيع + ضمّ عبد/ابو/ام
export function editDistanceAtMostOne(a: string, b: string): boolean;
export type NameVerdict = "exact" | "fuzzy-first" | "no";
export function compareNames(input: readonly string[], record: readonly string[], yearsAgree: boolean): NameVerdict;
```

## `lib/invite-match.ts` (نقي)

```ts
export const INVITE_MATCH_LIMITS = { perIp: 30, perHalaqah: 60, windowMinutes: 60 } as const;
export const COMPOUND_PREFIXES: readonly string[];      // عبد، ابو، ام

export type MatchCandidate = {
  studentId: string; displayName: string; nameTokens: string[];
  phoneKeys: string[];            // 0–2، بلا فارغ
  birthYear: number | null;
};
export type MatchOutcome =
  | { kind: "linked"; studentId: string; displayName: string; contactPlan: ContactPlan }
  | { kind: "ambiguous"; count: number }
  | { kind: "none"; nearMiss: boolean };

export function matchImportedStudent(input: MatchInput, candidates: readonly MatchCandidate[]): MatchOutcome;
export type ContactPlan = { phone: string | null; parentPhone: string | null; birthYear: number | null };   // null = لا كتابة
export function planContactSave(input: MatchInput, candidate: MatchCandidate): ContactPlan;   // الجوال بحسب phoneOwner، الثاني في الأخرى؛ لا حفظ لرقم يطابق قيمة موجودة (بالمفتاح)
export function isInviteMatchEnabled(env: { INVITE_MATCH_DISABLED?: string }): boolean;
```

**قواعد `matchImportedStudent`** (كلها اختبارات):

1. **المرساة**: مرشّح بجوال واحد على الأقل ⇒ مرساة جوال؛ بلا جوال وبسنة ميلاد ⇒ مرساة سنة؛ **بلا جوال وبلا سنة (اسم فقط) ⇒ لا يطابق أبداً** (FR-002).
2. **مرساة الجوال**: الجوال الإلزامي يجب أن يساوي أحد `phoneKeys` (الفارغ لا يساوي الفارغ).
3. الجوال الثاني (إن وُجد في الإدخال، لمرساة الجوال فقط): إن بقي للسجل جوال لم يُستعمل في المطابقة الأولى وجب أن يساويه؛ وإلا يُهمَل.
4. السنة في مرساة الجوال: إن كانت في السجل وفي الإدخال وجب تساويها؛ غير ذلك لا تُقارَن.
5. **مرساة السنة (D1)**: يجب أن يكون في الإدخال `birthYear` **مساوية** لسنة السجل؛ لا تُقارَن أرقام الجوال (الإدخال يُحفظ لاحقاً فقط).
6. الاسم: `compareNames(...)`؛ `fuzzy-first` يُسمح به فقط حين السنة مكتوبة ومتساوية في الطرفين (متحقق دائماً في مرساة السنة).
7. عدد المطابقين (بأي مرساة) = 1 ⇒ `linked`؛ ≥ 2 ⇒ `ambiguous`؛ 0 ⇒ `none`.
8. `nearMiss = true` ⇔ `none` أو `ambiguous` ووُجد مرشّح اسمه متوافق **أو** جواله مطابق (يشمل اسماً متوافقاً لسجل بلا جوال مع سنة خاطئة).
9. `contactPlan` في `linked` من `planContactSave`: الجوال في `phone`/`parentPhone` بحسب `phoneOwner`، الثاني في الأخرى، السنة في `birthYear`؛ كل منها `null` إن طابق قيمة موجودة. (الكتابة في SQL تتحقق بدورها من أن الخانة فارغة.)
10. **الموقوف والرمز**: لا يؤثران على النتيجة (لا حقل لهما في `MatchCandidate`).

## `lib/invite-match-db.ts` (server-only)

```ts
export async function loadMatchCandidates(halaqahId: number): Promise<MatchCandidate[]>;   // الأهلية في data-model §4؛ بلا شرط active ولا رموز

export type ClaimAttach =
  | { kind: "google"; providerSubject: string; providerEmail: string }
  | { kind: "link"; linkUsername: string };
export type ClaimResult = { status: "claimed" } | { status: "lost" } | { status: "username_taken" };
export async function claimImportedStudent(
  halaqahId: number, studentId: string, attach: ClaimAttach, plan: ContactPlan, username: string | null,
): Promise<ClaimResult>;
// ترانزاكشن: قفل ← فحص حساب/ربط ← فحص اسم المستخدم (المسارين) ← إدراج ← (Google) UPDATE students SET username ← إبطال الرموز الفعّالة ← حفظ الملف (CASE/COALESCE) ← COMMIT.
// لا يكتب المصدر (يكتبه المنسِّق بعد COMMIT).

export async function saveNewStudentContacts(halaqahId: number, studentId: string, plan: ContactPlan): Promise<void>;  // INSERT INTO student_profiles … ON CONFLICT DO NOTHING؛ يبتلع الأخطاء
export async function setNewStudentUsername(halaqahId: number, studentId: string, username: string): Promise<void>;   // UPDATE students SET username … WHERE username IS NULL؛ يبتلع الأخطاء (23505 نادر)
export async function usernameInUse(linkUsername: string): Promise<boolean>;          // lower() على students.username وstudent_links.link_username

export async function halaqahMatchAllowed(halaqahId: number): Promise<boolean>;
export async function recordHalaqahMatchAttempt(halaqahId: number): Promise<void>;
export async function listLoginAccountIds(halaqahId: number): Promise<string[]>;
```

## `lib/login-source-db.ts` (server-only، متسامح مع غياب الجدول)

```ts
export type LoginSource = "self" | "teacher" | "linked";
export async function recordLoginSource(halaqahId: number, studentId: string, source: LoginSource): Promise<void>;  // لا يرمي أبداً؛ ON CONFLICT DO NOTHING
export async function readLoginSources(halaqahId: number): Promise<Map<string, LoginSource>>;                        // خريطة فارغة عند أي خطأ
```

لا يُستدعيان داخل ترانزاكشن ولا يغيّران نتيجة أي مسار عند فشلهما.

## `lib/invite-match-register.ts` (server-only)

```ts
export type RegisterParams = {
  inviteCode: string;
  studentName: string;
  match: MatchInput | null;
  path: "google" | "link";
  ip: string | null;
  attach: ClaimAttach;
};
export type RegisterResult =
  | { status: "bad_code" }
  | { status: "invalid_username" }   // path="link" فقط
  | { status: "username_taken" }     // path="link" فقط
  | { status: "rate_limited" }
  | { status: "ok"; halaqahId: number; studentId: string; outcome: "created" | "linked"; ambiguous: boolean; recordName?: string };

export async function registerWithInviteMatch(params: RegisterParams): Promise<RegisterResult>;
```

**ضمانات**: لا يرمي لـ«لا تطابق» ولا لفشل حفظ الجوال أو تسجيل المصدر؛ يرمي فقط للأخطاء غير المتوقعة (يعالجها المسار كما اليوم). لا يُرجِع أي بيان طالب آخر في أي حالة. مسار «طالب جديد» يستدعي `createGoogleStudentAccount` أو `joinHalaqahByInviteCode` القائمتين دون تعديلهما. بعد الإنشاء: `saveNewStudentContacts` ثم `setNewStudentUsername` (Google) ثم `recordLoginSource("self")` (كلاهما متسامح)؛ وعند الربط الناجح: `recordLoginSource("linked")` بعد COMMIT.

## `lib/invite-match-notify.ts`

```ts
export function notifyInviteLinked(halaqahId: number, recordName: string): void;     // after()
export function notifyInviteAmbiguous(halaqahId: number): void;                       // after()
```

## `lib/student-login-state-db.ts` (server-only، قراءة فقط) — حراسة «حساب واحد» (FR-030)

```ts
export type StudentLoginState = { kind: "none" | "password" | "google" | "link"; username: string | null };
export async function getStudentLoginState(halaqahId: number, studentId: string): Promise<StudentLoginState>;
export function canSetCredentials(state: StudentLoginState, requestedUsername: string): boolean;  // none ⇒ نعم؛ password ⇒ فقط بالاسم نفسه (بلا حساسية حالة)؛ غير ذلك لا
export function canIssueLinkCode(state: StudentLoginState): boolean;                               // none فقط
export const ALREADY_HAS_ACCOUNT_MESSAGE = "هذا الطالب لديه حساب";
```

يستعملها `POST /api/students/credentials` و`POST /api/students/link-code` (409 عند المنع). الأسبقية عند تعدد الدخول: `google` ثم `link` ثم `password`.
