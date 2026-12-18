# حزمة تسليم Cursor — مواصفة 009 «الحلقة المستقلة» (تطبيق أثر)

> للمالك أبوبكر. هذي الحزمة تخليك تكمّل الشغل في Cursor على ويندوز لو انتهى حد Claude الأسبوعي. ما تحتاج تشرح شي: كل دفعة لها ملف موجز كامل.

## وش في المجلد

- `README.md` هذا الملف + «قواعد Cursor» (الإنجليزي تحت) تلصقه أول كل جلسة.
- `B02.md` … `B20.md`: موجز لكل دفعة (ما فيه B18 لأنها مؤجّلة خارج 009).
- `PROGRESS.md`: سجل التقدّم، Cursor يضيف فيه بعد كل دفعة.

## الخطوات

1. افتح Cursor ثم File > Open Folder واختر `D:\FromC\halaqat-009` (نفس المجلد بالضبط، الفرع `009-standalone-halaqah`).
2. افتح `specs/009-standalone-halaqah/tasks.md` وشوف أول دفعة فيها مهام ما انحطّ عليها علامة [x]. هذي دفعتك. إن كانت B2 جارية عند Claude فلا تبدأها إلا لو Claude توقّف فعلاً.
3. افتح محادثة جديدة في Cursor (جلسة جديدة لكل دفعة) والصق أول شي كتلة «Rules for Cursor» اللي تحت، ثم اكتب: `Do batch B0X. Read specs/009-standalone-halaqah/cursor/B0X.md and follow it.` (بدّل X برقم الدفعة).
4. اتركه يشتغل. لا توافق على أي أمر فيه commit أو push أو migration أو اتصال بقاعدة بيانات.
5. كيف تعرف إنه خلّص: (أ) علامات [x] على مهام الدفعة في `tasks.md`، (ب) إدخال جديد في `PROGRESS.md` فيه نتائج البوابات الثلاث (tsc وeslint وvitest) كلها ناجحة، (ج) رسالة منه تقول «Batch done». إن وقف بعد فشل بوابة مرتين فهذا طبيعي: لا تعيد المحاولة، خله لـClaude.
6. جلسة جديدة للدفعة اللي بعدها. الدفعات المتوازية (B10/B11 مع B12 ومع B14، وB15 مع B16) تقدر تفتحها في نافذتين لكن لا تعدّلان نفس الملف.

## متى توقف وتنتظر Claude

- أي شي له علاقة بـ T185 (اختبار Neon المعزول) أو T189 (مايقريشن الإنتاج) أو commit أو push أو دمج: Cursor ما يلمسه. B20 يقف عند T183.
- مراجعة Opus بين الدفعات وفحص `/delegate-review` يسوّيهم Claude.

## لما ترجع لـ Claude أرسل له

1. اسم آخر دفعة خلصت وآخر إدخال في `PROGRESS.md`.
2. أي دفعة وقفت عندها وسبب الوقوف.
3. نتيجة `git status` (قائمة الملفات المتغيّرة) من `D:\FromC\halaqat-009`.

قرار جديد من المالك (2026-12-14): الحضور يستعمل الحالات الأربع (حاضر/متأخر/مستأذن/غائب)، العريف يسجّلها كلها، ولوحة المتميزين تعرض نسبة الحضور ((حاضر+متأخر) ÷ الأيام المحسوبة، ومستأذن محايد) وعدد مرات التأخر. مذكور في B09 وB12 وB13.

---

## Rules for Cursor (paste at the top of EVERY session)

```
RULES FOR CURSOR — spec 009 "standalone halaqah" (app "أثر")

1. Work ONLY in D:\FromC\halaqat-009 on branch 009-standalone-halaqah (Windows, PowerShell).
2. NEVER: git commit, push, merge, rebase, run migrations (scripts/migrate.mjs or any SQL), connect to any database (Neon/Supabase/Postgres), add or update npm packages, read .env values, or put secrets or real student/parent data anywhere. Use fake names only ("طالب أ", "معلّم أ") and fake DB clients in tests.
3. ONE batch per session. Start from the FIRST batch in specs/009-standalone-halaqah/tasks.md whose tasks are not all ticked. Open specs/009-standalone-halaqah/cursor/B0X.md for that batch and re-read every spec document it lists before coding.
4. Write tests BEFORE logic. Gates, run from web/ in PowerShell: `npx tsc --noEmit`, then `npx eslint <the files you changed>`, then `npx vitest run`. ALL must pass before you tick any task. If a gate fails twice on the same problem, STOP and report; do not keep trying.
5. Do not touch files owned by another batch. Respect the "[NAV]" rule (only one task edits lib/teacher-nav.ts per batch) and the shared-file owners listed at the top of tasks.md. Mosque halaqah behaviour must not change. Database migration files are additive only and already written: never edit them.
6. When the batch is done: tick its tasks ([x]) in specs/009-standalone-halaqah/tasks.md, and append a dated entry to specs/009-standalone-halaqah/cursor/PROGRESS.md (batch, files changed, gate results, open issues).
7. Do NOT do T185 (Neon QA) or T189 (production migration) or anything in B20 after T183. Stop before them and tell the owner to wait for Claude.
8. Owner decision 2026-12-14: attendance uses the four existing statuses present/late/excused/absent (web/lib/attendance.ts); the monitor (arif) records all four; the excellence board shows attendance rate = (present+late) / counted days with excused neutral, plus a late count. 
9. Everything the user sees is Arabic RTL, mobile-first (375px, no horizontal scroll), dark and light, with the "أثر" design tokens. Read web/AGENTS.md first: this Next.js version differs from older versions.
```
