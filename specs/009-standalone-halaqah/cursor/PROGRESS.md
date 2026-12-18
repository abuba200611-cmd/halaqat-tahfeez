# سجل التقدّم — مواصفة 009 (الحلقة المستقلة) / Progress log

كل جلسة (Claude أو Cursor) تضيف إدخالاً جديداً في آخر الملف. لا يُحذف شيء.
Every session appends one entry at the bottom. Never delete entries.

## الحالة الحالية / Current state (2026-12-14)

| الدفعة | الحالة | بواسطة |
|---|---|---|
| B0 (T001–T003) | منتهية | Claude، 2026-12-14 |
| B1 (T010–T019) | منتهية | Claude، 2026-12-14 |
| B2 (T020–T028) | جارية | Claude (إن توقّف: كمّل بـ`B02.md`) |
| B3–B4 (T030–T041) | منتهية | Claude (Sonnet agent)، 2026-12-14 |
| B5 (T050–T057) | منتهية | Claude (Sonnet agent)، 2026-12-14 |
| B6 (T058–T063) | منتهية | Claude (Sonnet agent)، 2026-12-14 |
| B7 (T064–T069) | منتهية | Claude (Sonnet agent)، 2026-12-14 |
| B8–B17، B19، B20 | لم تبدأ | — |
| B18 | مؤجَّلة خارج 009 (قرار المالك 28) | — |

Next batch for Cursor: the first batch in `tasks.md` whose tasks are not all ticked (currently B2, only if Claude stopped).

---

## B0 — 2026-12-14
- Tasks ticked: T001–T003
- Done by: Claude
- Gates: baseline recorded in `baseline.md` (tsc 0 errors, eslint 0 errors / 21 warnings, vitest 250 files / 3103 tests, build ok)

## B1 — 2026-12-14
- Tasks ticked: T010–T019
- Done by: Claude
- Files: `lib/team/*`, `lib/halaqah-scope.ts`, `lib/mosque/features.ts`, `lib/migration-additive.test.ts`, the two migration files (written only, not applied)
- Open issues: none

## B2 — in progress (Claude, 2026-12-14)

## B3 + B4 — 2026-12-14
- Done by: Claude (Sonnet agent)
- Tasks ticked: T030, T031, T032, T033, T034, T035, T036, T038, T039, T040, T041
- Files created: `app/api/halaqah/features/route.ts` + `route.test.ts`; `components/features/halaqah-features-panel.tsx`, `feature-gate.tsx` + `feature-gate.test.tsx`; `app/(teacher)/features/page.tsx`; `app/api/reports/monthly/route.test.ts`; `lib/standalone-readers.test.ts`; `tests/standalone/features-flow.test.ts`
- Files changed: readers `lib/discipline-db.ts`, `lib/error-grading-db.ts`, `lib/qr-checkin-db.ts`, `lib/mosque/review-tracks-db.ts`, `lib/mosque/enrollment-db.ts` (+ `enrollment-db.test.ts`); `lib/teacher-nav.ts` + test; `app/(teacher)/more/page.tsx`, `attendance/page.tsx`, `students/import/page.tsx`, `students/[id]/page.tsx`, `reports/page.tsx`; `app/(student)/student/page.tsx`, `app/(parent)/parent/page.tsx`; `app/api/reports/monthly/route.ts`, `app/api/student/nav-context/route.ts` (+test), `app/api/parent/child/route.ts` (+test)
- Gates: tsc ok (0) | eslint ok (0 errors, 21 warnings = baseline, none new) | vitest 271 files / 3315 tests (was 3255)
- Decisions: standalone readers return `mosqueId: null` and `mosqueName: ""` in DisciplineContext/ErrorGradingContext (types widened to `number | null`); `/features` nav entry only when `!hasMosque && access.permissionScoped`, supervisor-only; MORE_GROUPS now filters its own items through `visibleFor` (discipline requires feature `discipline`, reports requires `reports`); `reports` API uses `requireFeature` (403 for a disabled standalone halaqah, mosque halaqahs unchanged); student/parent/child endpoints return `features.juz_progress` from the resolver (mosque halaqahs always true); student page reads it from `/api/student/nav-context`, teacher student page uses `FeatureGate`.
- Open issues: (1) discipline pages (`(teacher)/discipline/page.tsx`, `sheet/page.tsx`, `print/page.tsx`) render `{mosqueName} — {halaqahName}`; for a standalone halaqah `mosqueName` is "" so a leading dash shows: fix in the batch that owns those pages (display only). (2) T041: student/parent have no teacher session so the route answers 401 (not 403); teacher assistant gets 403. (3) Needs browser verification at 375px light/dark RTL: `/features` page, `/more` entry, attendance QR button hide, reports disabled state, student/parent juz card hide.
- Next batch: B5


## B05 — 2026-12-14
- Tasks ticked: T050–T057
- Done by: Claude (Sonnet agent)
- Files changed (routes): `teacher/wards`, `teacher/wards/roster`, `wards` (PATCH), `wards/grade` (GET+PUT), `wards/track`, `attendance` (PUT/POST), `attendance/qr`, `students` (POST + non-empty PUT only), `students/deleted` (POST), `teacher/import` (GET/POST) + `template`, `cases` (+`[id]`, `[id]/actions`, `[id]/status`), `plans` + `copy-previous`, `schedules` (POST/DELETE), `discipline/{violation,sheet,events/[eventId]}`, `recitations/[id]` (PATCH). All under `web/app/api/`. Discipline pages `(teacher)/discipline/page.tsx` + `sheet/page.tsx`: leading «—» dropped when `mosqueName` is empty.
- Tests: added `app/api/route-permissions-a.test.ts` (403 PERMISSION_DENIED for every route + FEATURE_DISABLED where a feature applies + non-empty PUT /students); added the `authzModuleMock` mock line to 15 existing route tests (attendance, qr, cases, discipline sheet/violation, plans, recitations, teacher wards/roster, wards, grade, track, students/guard, enrollment-routes, error-leaks).
- Gates: tsc ok (0) | eslint ok (0 errors/0 warnings on changed files) | vitest 272 files / 3347 tests (was 271 / 3315)
- Decisions: features enforced with `requireFeature` only where the route had no reader gate: `wards/grade` PUT (`error_grading`), `wards/track` (`review_tracks`), discipline writes (`discipline`); `qr`, `teacher/import`, discipline GET rely on the B3 readers (return disabled/null). `wards/grade` GET and `teacher/import` GET/`qr` probe now need the permission (403 for assistants without it; the UI treats non-ok as disabled). Permission check runs right after the session check, before rate limit / body parsing / stage checks. `students` PUT: check only when the list is non-empty; empty-PUT/DELETE untouched (B6).
- Open issues: (1) `components/discipline-doc.tsx` and `SheetTable` in `discipline/sheet/page.tsx` still render `mosqueLabel("")` = «الجامع» for standalone halaqahs (out of this batch's scope; `print/page.tsx` has no dash expression to fix). (2) `discipline/page.tsx` GET and `/api/discipline` GET untouched (open).
- Next batch: B6


## B06 — 2026-12-14
- Tasks ticked: T058, T059, T060, T061, T062, T063
- Done by: Claude (Sonnet agent)
- Files changed (routes → `requireSupervisorAction`, same Arabic messages): `students/{credentials,link-code,parents(DELETE),unlink-login,parent-link}`, `students` (DELETE → `students.delete`; empty PUT → `students.clear`), `teacher/{settings,classmates-setting,invite/rotate,invite-colleague/rotate,assistants/[id],join-mosque(POST)}`. `parent-link` now supervisor-only for permission-scoped halaqahs only (mosque-native unchanged, decision 18).
- Tests: `lib/team/authz.test-utils.ts` (role-aware `requireSupervisorAction` mock + message passthrough), authz mock added to 10 existing tests (credentials, link-code, parents, unlink-login, assistants/[id], classmates-setting, invite/rotate, join-mosque, settings, supervisor-only); new `app/api/students/parent-link/route.test.ts`; `lib/team/route-policy.test.ts` scan now strict; new `tests/standalone/permission-matrix.test.ts` (real authz, mocked db: per permission x route 403 without / not-denied with; teacher with ALL permissions rejected in every supervisor-only route).
- `lib/team/route-policy.ts`: ~40 routes classified (auth/*, push, suggestions, profile, student `/api/wards*`, reads, mosque-feature-gated reads); fixed `POST /api/cases/[id]/status` key (was PATCH).
- Display fix: `components/discipline-doc.tsx` and `SheetTable` in `discipline/sheet/page.tsx` show the halaqah name (no «الجامع») when `mosqueName` is empty (doc body/signatures say حلقة/إدارة الحلقة).
- Gates: tsc ok (0) | eslint ok (0 errors, 0 warnings on changed files) | vitest 274 files / 3423 tests (was 272 / 3347)
- Open issues: (1) `POST /api/students/link` (refreshes a student's hifz/review from a saved external link) has no permission check; classified `open`, needs an owner decision (likely `students.manage`). (2) Matrix skips routes enforced in later batches: `registration-requests` (T132, file not created yet) and exam POST/PATCH routes (T151); add them when done. (3) `GET /api/teacher/invite-colleague` and `GET /api/students/parents`, `join-mosque` GET intentionally still return a reduced view to assistants (not a 403), so they are excluded from the matrix rejection check.
- Next batch: B7



## B07 — 2026-12-14
- Tasks ticked: T064, T065, T066, T067, T068, T069
- Done by: Claude (Sonnet agent)
- Files created: `app/api/team/{_guard.ts,_world.ts (test helper),route.ts,route.test.ts}`; `app/api/team/members/[teacherId]/permissions/route.ts` + test; `app/api/team/supervisors/route.ts` + test (incl. SC-019 concurrent cap); `app/api/team/supervisors/[teacherId]/route.ts` + test (incl. SC-020); `app/api/team/events/route.ts` + test; `app/api/students/link/route.test.ts`; `tests/standalone/teacher-join-default.test.ts`
- Files changed: `app/api/students/link/route.ts` (POST now `requirePermission(teacher, "students.manage")`), `lib/team/route-policy.ts` (`POST /api/students/link` open → `perm("students.manage")`), `tests/standalone/permission-matrix.test.ts` (explicit assertion; the route enters the matrix automatically). Team routes enter the supervisor matrix automatically (policy already classified them).
- How it works: all `/api/team/**` pass `_guard.ts` (session → `requireSupervisorAction(team.permissions|team.manage)` → scoped halaqah else 404 → writes: `guardImpersonation` + rate limit `team:<teacherId>` 120/h; CSRF is central). Promote/demote call `team-db` (halaqah row lock; `teachers.role` + `memberships.role` in the same transaction; demote also `session_version+1` and clears the target's grants = default teaching set, decision 27). After success each write logs a team event (`events-db`) and a security audit event (ids/keys only).
- Gates: tsc ok (0) | eslint ok (0 errors, 0 warnings on changed files) | vitest 281 files / 3463 tests (was 274 / 3423)
- Decisions: `GET /api/team` returns `arifs: []`, `arifCandidates: []`, `pendingRegistrations: 0` for now (filled by B9 T083/T085 and T132; no new db code here). `_guard.ts`/`_world.ts` underscore helpers live under `app/api/team/` (not routes). Bad body → 400; non-numeric teacherId → 404 (uniform). Concurrent demotion test asserts exactly one 200 (the loser is refused: 404 stale actor or 409 last supervisor).
- Open issues: none. Needs browser/UI later (B8).
- Next batch: B8


## B08 — 2026-12-15
- Tasks ticked: T070, T071, T072, T073, T074, T075, T076
- Done by: Claude (Sonnet agent)
- Files created: `components/team/{team-list,teacher-permissions-card,team-history}.tsx`, `app/(teacher)/team/page.tsx`, `lib/team/supervisor-names.ts` (+test), `lib/team/ui-messages.ts` (+test), `tests/standalone/regression-legacy.test.ts`. Moved `app/api/team/_world.ts` -> `tests/team/world.ts` (only the two supervisors route tests imported it; imports updated).
- Files changed: `lib/teacher-nav.ts` (+test: «فريق الحلقة» `/team` في مجموعة «الحلقة» للمشرف عند permissionScoped، عنوان المسار، ALL_TEACHER_HREFS = 20), `components/account-menu.tsx` (roleLabelAr), `components/invite-links-section.tsx` (roleLabelAr، نص الدعوة، زر ترقية/تخفيض بتأكيد، رابط «إدارة الفريق»، تظهر لحلقة permissionScoped فقط)، `components/halaqah-settings.tsx` (تعليقات فقط: لا نص «مساعد» ظاهر فيه)، `lib/discipline-db.ts` (`listMosqueSheets`: كل المشرفين بترتيب المعرّف عبر `supervisorNamesLine` بدل الأول فقط).
- Gates: tsc ok (0) | eslint ok (0 errors, 0 warnings on changed files) | vitest 284 files / 3487 tests (was 281 / 3463)
- Decisions: role labels depend on `useTeacherNav().access.permissionScoped` (mosque-native halaqahs unchanged); `/team` page loads `/api/team` client-side (403 -> «لمشرف الحلقة فقط»، 404 -> «تديره إدارة الجامع»); promote/demote use a custom confirm dialog on `/team` and `window.confirm` in invite-links (file's existing pattern); demote button hidden when only one supervisor, promote hidden at the cap; pending-registrations counter shows only when > 0 (no link until T132); arifs section left for B9.
- Open issues: (1) other files still say «معلّم مساعد» in standalone halaqahs and are outside B8's file list: `app/(teacher)/settings/page.tsx`, `app/(teacher)/students/invites/page.tsx` (T100/B11), `components/how-to-steps.tsx`, `teacher-onboarding.tsx`, `join-mosque-box.tsx`, `auth-gate.tsx`. (2) Needs browser verification at 375px light/dark RTL: `/team` (lists, permission card toggles, promote/demote dialogs, history), `/more` entry, invite-links buttons, account-menu label.
- Next batch: B9

## 2026-12-15 — B9 + B12 (Claude, Sonnet agents in parallel)
- B9 (T080–T087): student monitor attendance (`/api/student/arif/attendance`, `/api/team/students/[studentId]/permissions`, `lib/team/arif-db.ts`, `/student/arif`, team «العرفاء» section, «سجّله العريف» pill). Four statuses. Grants cleared on unlink/move.
- B12 (T110–T114): `lib/knights/*`, `GET /api/halaqah/knights`, `GET /api/halaqah/knights/board`, home `<KnightsCard/>`. Weights in `DEFAULT_KNIGHT_WEIGHTS`. Home card links to `/knights` (page comes in B13).
- Gates: tsc 0, eslint 0 on changed files, vitest 295 files / 3621 tests pass.
- Browser checks pending (QA at the end).

## 2026-12-15 — B10 + B13 (Claude, Sonnet agents in parallel)
- B10 (T090–T095): supervisor-created parent accounts (username login added beside email, consent at first login, placeholder email hidden), `POST /api/students/{parent-account,parent-account/reset,parent-account/link,with-login}`. Reviewer fix: `accounts.student_create` and `accounts.parent_create` set `legacySupervisorOnly: true` so mosque halaqahs don't gain new assistant powers.
- B13 (T115, T116, T118, T119): `/knights` board page, nav entry «لوحة المتميزين», privacy scan test, weights test. T117 (cron precompute) skipped — knights are computed on read.
- Open for B11: show `displayParentLogin` instead of the placeholder email in `listHalaqahStudentParents`.
- Gates: tsc 0; vitest 307 files / 3772 tests pass (B10 run).

## 2026-12-15 — B14 (Claude, Sonnet agent)
- T120–T127: teacher personal ward «وردي» (`/my-ward`, `GET/POST/PUT /api/teacher/my-wards`, supervisor follow `GET/PATCH /api/team/personal-wards`, section on `/team`). Isolation test: `teacher_ward_logs` only in `lib/personal-ward-db.ts`.
- Note: a supervisor can't approve his own ward; a sole supervisor's own ward stays «جديد» (owner may decide later).
- Gates: tsc 0; vitest 312 files / 3833 tests pass.

## 2026-12-15 — B16 (Claude, Sonnet agent)
- T140–T143: `/stats` + `GET /api/teacher/stats` (feature `stats`), `/honor` + `GET /api/teacher/honor` (feature `honor_board`, this halaqah only, top 10, no فارس/board/teacher wards). Nav entries in «المتابعة».
- Gates: tsc 0; vitest 315 files / 3858 tests pass.

## 2026-12-15 — B11 (Claude, Sonnet agent)
- T096–T101: «طالب بحساب دخول» dialog on /students; «حساب ولي أمر» dialog (create / link by email / reset) on parents panel and /students/[id]; one-time handoff card with copy + warning; parents list shows username or masked email; /students/invites wording via roleLabelAr; teacher-link rotate button.
- Handoff text login paths `/student` and `/parent` exist (verify in QA that they show the login gate).
- Gates: tsc 0; vitest 319 files / 3881 tests pass.

## 2026-12-15 — owner decision 32 «المشرف ماله ورد» (Claude)
- Spec decision 32 + US4/FR-035/042 aligned. `/api/teacher/my-wards` returns 403 `TEACHERS_ONLY` for supervisors, «وردي» nav entry hidden for supervisors, `/my-ward` shows a short message. `/api/team/personal-wards` "self" review branch kept (defends legacy supervisor-owned rows, still tested).

## 2026-12-15 — B15 (Claude, Sonnet agent)
- T130–T136: public registration `/r/[code]` + `/api/public/halaqah-registration`; requests page `/students/requests` + `/api/teacher/registration-requests`; link management `/api/halaqah/registration-link` (close/reopen/rotate); one-time notice bar `/api/teacher/notices`; `/team` pending counter. Abuse limits: per-IP, per-halaqah, pending cap 300, honeypot, 4KB body.
- Reviewer follow-up (B17): requests list/accept/reject must work even while registration is closed (drop requireFeature there; keep students.manage).
- Gates: tsc 0; vitest 326 files / 3962 tests pass.

## B17 — 2026-12-15 (Claude, Sonnet agent)
- Tasks ticked: T150, T151, T152, T153, T154, T155, T156 + reviewer fix from B15 (registration-requests no longer gated by the `registration` feature; `students.manage` only, policy entry updated).
- Files created: `lib/halaqah-exams-db.ts` (+test), `lib/halaqah-certificates.ts` (+test), `lib/halaqah-exam-notify.ts`, `components/standalone/halaqah-exams.tsx`, `app/(teacher)/exams/certificates/[certId]/print/page.tsx`, `tests/standalone/exams.test.ts`.
- Files changed: `app/api/exam-nominations/route.ts`, `app/api/exam-results/route.ts`, `app/api/verify/[code]/route.ts`, `app/api/student/exams/route.ts` (+test), `app/api/parent/exams/route.ts` (+test), `app/(teacher)/exams/page.tsx`, `app/verify/[code]/page.tsx` (shows `issuer` when present), `app/api/teacher/registration-requests/route.ts` (+test), `lib/team/route-policy.ts`, `tests/standalone/{permission-matrix,registration}.test.ts`, `tests/mosque/{exams-routes,exam-verify}.test.ts` (mock additions; the old "halaqah without mosque = 404" assertion removed because such a halaqah now takes the standalone branch).
- Gates: tsc ok (0) | eslint ok (0 errors, 0 warnings) | vitest 329 files / 4011 tests (was 326 / 3962)
- How it works: branch by teacher's halaqah (`mosqueId === null`). Supervisor is the examiner; `exams.manage` + feature `exams`. Results are drafts until `publish`; published are immutable (409). Certificate issued for passed + published results inside the same locked transaction (one per result). `issuer_line` = `issuerLineFor(halaqahName, supervisors by id)` using `supervisorNamesLine`. Student/parent routes return PUBLISHED results only, without examiner notes/ids; push notification to student, parents and nominating teacher on first publish (no WhatsApp: mosque-only service).
- Decisions: default 4 exam types seeded lazily on first GET (no type management UI/route in 009); certificate printed from `GET /api/exam-nominations` data (no extra route); `PATCH /api/exam-sessions/[sessionId]` stays in the matrix PENDING set (the route has no PATCH, mosque-only). In results route the permission check applies only to the standalone branch (mosque flow is committee-based and unchanged).
- Open issues: no way to withdraw a nomination or revoke a certificate yet (tables support it; not in the contract). Needs browser check at 375px light/dark: `/exams` standalone mode (nominate, score counters, publish confirm), `/exams/certificates/<id>/print`, `/verify/<code>` for a halaqah certificate, `/student/exams` and `/parent/exams` with a published result. One full vitest run showed a single transient failure that did not reproduce on 3 reruns.
- Next batch: B19

## B19 + B20 (code tasks) — 2026-12-15 (Claude, Sonnet agent)
- Tasks ticked: T170, T171, T172, T173, T174 (B19); T180, T181, T183 (B20). NOT done by design: T182, T184–T191.
- Files created: `tests/standalone/{join-mosque,registry-extensibility,standalone-origin}.test.ts`, `tests/standalone/join-mosque-ui.test.tsx`.
- Files changed: `components/join-mosque-box.tsx` (+`JoinEffectNotes`, يوضّح أثر الانضمام)، `app/(teacher)/join-mosque/page.tsx`، `app/privacy/page.tsx` (نص فقط، بلا رفع PRIVACY_POLICY_VERSION)، `app/(teacher)/help/page.tsx` (خطوات الأدوار/الحسابات/العريف لحلقة permissionScoped)، `app/(student)/student/help/page.tsx`، `app/(parent)/parent/help/page.tsx`، وتسمية الدور بـ`roleLabelAr` في `app/(teacher)/settings/page.tsx` و`components/auth-gate.tsx`؛ `lib/teacher-terms.test.ts` (أُعيد توجيه اختبار بطاقة المستخدم ليتحقق من roleLabelAr بدل النص الحرفي).
- Gates: tsc ok (0) | eslint ok (0 errors, 21 warnings = baseline) | vitest 333 files / 4045 tests (was 329 / 4011) | build ok (264 static pages generated), `web/.next` deleted.
- Decisions: T173 injects entries by pushing into FEATURE_REGISTRY/STANDALONE_FEATURES/PERMISSIONS in the test and removes them in afterAll (no source change). T172 UI test = route/nav contract (no jsdom in repo): `/api/halaqah/features` 404 → screen shows the mosque message, `/api/team` 200 for supervisor, `/features` hidden and `/team` kept in the «المزيد» menu. how-to-steps / teacher-onboarding / join-mosque-box had no visible role wording to change (only comments / «المساعدة»). Not touched: `components/teacher-auth.tsx:198` («ستنضم كمعلّم مساعد…», pre-login so scope unknown) and `components/invite-links-section.tsx:239` (already scoped-aware for the label, long hint text still says «معلّم مساعد» for non-scoped branch only).
- Open issues: browser checks at 375px light/dark for `/join-mosque` (effect list), the three help pages, `/privacy`; T182 screenshots by Claude. No flaky test in this run.
- Wait for Claude: T182, T184–T191 (screenshots, code review, QA, production migration, commit, push).
