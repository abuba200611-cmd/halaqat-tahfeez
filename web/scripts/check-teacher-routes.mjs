// فحص فتح كل مسارات المعلّم القديمة (003 T029، SC-004، FR-009).
//
// الاستعمال (على خادم محلي فقط، بحساب اختباري):
//   BASE_URL=http://localhost:3000 COOKIE="<قيمة ترويسة Cookie لجلسة حساب اختباري>" node scripts/check-teacher-routes.mjs
//
// يطلب كل مسار بـGET (بلا تتبّع إعادة توجيه) ويطبع الحالة؛ ينجح إن كانت 200 لكل المسارات.
// لا يقرأ ملفات .env ولا يطبع قيمة COOKIE. يرفض العمل إن لم يكن المضيف محلياً.
// المسارات منسوخة من ALL_TEACHER_HREFS في lib/teacher-nav.ts (المصدر) + /students/import + /join-mosque —
// عند تغيير السجل حدّث القائمة هنا.

const PATHS = [
  "/",
  "/inbox",
  "/messages",
  "/students",
  "/students/invites",
  "/attendance",
  "/recitations",
  "/pairing",
  "/schedule",
  "/plans",
  "/exams",
  "/discipline",
  "/cases",
  "/visits",
  "/reports",
  "/settings",
  "/help",
  "/suggest",
  "/record",
  "/more",
  "/students/import",
  "/join-mosque",
];

const baseUrl = process.env.BASE_URL;
const cookie = process.env.COOKIE;

if (!baseUrl || !cookie) {
  console.error("ضع BASE_URL و COOKIE في البيئة (حساب اختباري محلي فقط).");
  process.exit(2);
}

let base;
try {
  base = new URL(baseUrl);
} catch {
  console.error("BASE_URL غير صالح.");
  process.exit(2);
}

const host = base.hostname;
const isLocal = host === "localhost" || host.endsWith(".localhost") || host === "127.0.0.1" || host === "[::1]" || host === "::1";
if (!isLocal) {
  console.error(`رُفض التشغيل: المضيف "${host}" ليس محلياً. هذا السكربت للخادم المحلي بحساب اختباري فقط.`);
  process.exit(2);
}

let failed = 0;
for (const path of PATHS) {
  try {
    const res = await fetch(new URL(path, base), {
      headers: { cookie },
      redirect: "manual",
    });
    const ok = res.status === 200;
    if (!ok) failed += 1;
    const location = res.headers.get("location");
    console.log(`${ok ? "OK  " : "FAIL"} ${res.status} ${path}${location ? ` -> ${location}` : ""}`);
  } catch (error) {
    failed += 1;
    console.log(`FAIL ERR ${path} (${error instanceof Error ? error.message : "خطأ شبكة"})`);
  }
}

console.log(failed === 0 ? `\nكل المسارات (${PATHS.length}) تفتح.` : `\nفشل ${failed} من ${PATHS.length}.`);
process.exit(failed === 0 ? 0 : 1);
