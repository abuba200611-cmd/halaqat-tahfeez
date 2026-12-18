# العقد: مصفوفة المسارات ← القاعدة (`ROUTE_POLICY`)

> مقترح أوّلي مبني على قراءة المسارات؛ المهمة T062 تؤكده بقراءة كل ملف وتجعل اختبار المسح صارماً. أي مسار جديد يستورد `currentTeacher`/`currentStudent` ولم يُدرج يفشل الاختبار.

## معلّم — صلاحية (`perm`)
| المسار | الطريقة | القاعدة |
|---|---|---|
| `/api/teacher/wards` | POST | `wards.record` (+ قيود 001 القائمة) |
| `/api/teacher/wards/roster` | GET | `wards.record` |
| `/api/wards` | PATCH | `wards.review` (GET/POST/PUT/DELETE فروع الطالب: `student`) |
| `/api/wards/grade` | GET, PUT | `wards.review` + ميزة `error_grading` |
| `/api/wards/track` | PATCH | `wards.review` + ميزة `review_tracks` |
| `/api/recitations` | GET | `open` (قراءة)؛ `PATCH /api/recitations/[id]` ⇒ `wards.review` |
| `/api/attendance` | PUT, POST | `attendance.record`؛ GET `open` |
| `/api/attendance/qr` | GET | `attendance.record` + ميزة `qr_attendance` |
| `/api/students` | POST, PUT(غير فارغ) | `students.manage`؛ GET `open` |
| `/api/students/deleted` | POST | `students.manage`؛ GET `open` |
| `/api/teacher/import` (+`template`) | GET, POST | `students.import` + ميزة `student_import` |
| `/api/cases/**` | POST/PATCH | `followup.manage`؛ GET `open` |
| `/api/plans`, `/api/plans/copy-previous` | PUT, POST | `followup.manage`؛ GET `open` |
| `/api/schedules` | POST, DELETE | `followup.manage`؛ GET `open` |
| `/api/discipline/violation`, `/api/discipline/sheet` POST, `/api/discipline/events/[eventId]` | كتابة | `followup.manage` + ميزة `discipline`؛ GET `open` + الميزة |
| `/api/exam-nominations`, `/api/exam-results`, `/api/exam-sessions/[id]` | كتابة | `exams.manage` + ميزة `exams` (للمستقلة) |
| `/api/teacher/registration-requests` | GET, PATCH | `students.manage` + ميزة `registration` |

## معلّم — مشرف فقط (`supervisor`)
| المسار | الطريقة | الإجراء (`SUPERVISOR_ACTIONS`) | `legacy` |
|---|---|---|---|
| `/api/students/credentials` | POST | `accounts.student_credentials` | ✓ |
| `/api/students/link-code` | POST | `accounts.student_link_code` | ✓ |
| `/api/students/parents` | DELETE | `accounts.parent_unlink` | ✓ |
| `/api/students/unlink-login` | POST | `accounts.student_unlink` | ✓ |
| `/api/students` | DELETE, PUT(فارغ) | `students.delete`, `students.clear` | ✓ |
| `/api/students/parent-link` | POST | `accounts.parent_link` | **✗** (للمشرف وحده في الحلقات المستقلة بقرار المالك 18؛ مفتوح لمعلّمي الجوامع كما اليوم) |
| `/api/students/with-login` | POST | `accounts.student_create` | جديد |
| `/api/students/parent-account` (+`reset`,`link`) | POST | `accounts.parent_create` | جديد |
| `/api/teacher/settings`, `/classmates-setting` | PATCH | `halaqah.settings` | ✓ |
| `/api/teacher/invite/rotate`, `/invite-colleague/rotate`, `/invite-colleague` (الرمز) | POST/GET | `halaqah.invites` | ✓ |
| `/api/teacher/assistants/[id]` | PATCH | `team.manage` | ✓ |
| `/api/teacher/join-mosque` | POST | `halaqah.join_mosque` | ✓ |
| `/api/halaqah/features` | GET, PATCH | `halaqah.features` | جديد |
| `/api/team/**` | * | `team.permissions` / `team.manage` / `wards.personal_review` | جديد |

## مفتوح (`open`) أو ذاتي
`/api/auth/*`، `/api/teacher/profile`، `/api/teacher/onboarding`، `/api/teacher/invite` (رابط الطلاب)، `/api/teacher/join-info` (`public`)، `/api/teacher/mosque`، `/api/push`، `/api/suggestions`، `/api/data-deletion`، `/api/identity/*`، `/api/attendance/summary`، `/api/reports/monthly` (+ميزة `reports` للمستقلة)، `/api/teacher/students/[id]`، `/api/students/{accounts,export,link}`، `/api/halaqah/access`، `/api/halaqah/knights*` (ميزة `knights`)، `/api/teacher/my-wards`، `/api/teacher/notices`، `/api/teacher/stats`/`honor` (ميزتان).

## طالب / ولي / جامع / خارجي
`student`: كل `/api/student/**` و`/api/student-auth/**` (+`/api/student/arif/attendance` ⇒ `requireStudentPermission`). `parent`: `/api/parent/**` و`/api/parent-auth/**`. `mosque`: `/api/mosques/**` و`/api/mosque-admin/**` (لا تتغير). `external`: `/api/link/**`، `/api/v1/**`، `/api/webhooks/**`، `/api/cron/**` (سرّ). `dev`: `/api/dev/**`، `/api/admin/**`. `public`: `/api/register*`، `/api/login`، `/api/verify/**`، `/api/public/**`.
