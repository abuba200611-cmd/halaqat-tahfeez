import { cookies } from "next/headers";
import { LEGACY_SESSION_COOKIES, SESSION_COOKIES, hasSessionCookieNamed } from "@/lib/landing";
import { clearSessionCookie as clearCookieByName } from "@/lib/session-cookie";
import { clearStaleSessions, type RoleSessionCheck } from "@/lib/stale-session";
import { clearSessionCookie, clearStudentSessionCookie, currentStudent, currentTeacher } from "@/lib/auth";
import { clearParentSessionCookie, currentParent } from "@/lib/parent-auth";
import { clearMosqueAdminSession, currentMosqueAdmin } from "@/lib/mosque-auth";

/*
  يمسح كوكيات الجلسة القديمة/الفاسدة فقط (لا يلمس جلسة صالحة). تستدعيه بوابة
  المعلّم حين لا تجد جلسة، قبل إعادة التوجيه إلى /welcome — فلا يبقى كوكي
  ميّت يمنع proxy.ts من إعادة كتابة "/" إلى الترحيب. يرجع home = صفحة دور
  آخر مسجَّل صالح إن وُجد، فلا نُرسل مديراً مسجَّلاً إلى الترحيب.
  [teacher, student, parent, mosque_admin] بترتيب SESSION_COOKIES.
  وكوكيات الأدوار المُزالة (LEGACY_SESSION_COOKIES) تُمسح دائماً: لا جلسة
  صالحة لها بعد إزالة الدور.
*/

export async function POST() {
  const store = await cookies();
  const has = (name: string) => hasSessionCookieNamed((n) => store.get(n), name);
  const [teacher, student, parent, mosqueAdmin] = SESSION_COOKIES;

  const checks: RoleSessionCheck[] = [
    { role: "teacher", hasCookie: () => has(teacher), validHome: async () => ((await currentTeacher()) ? "/" : null), clear: clearSessionCookie },
    { role: "student", hasCookie: () => has(student), validHome: async () => ((await currentStudent()) ? "/student" : null), clear: clearStudentSessionCookie },
    { role: "parent", hasCookie: () => has(parent), validHome: async () => ((await currentParent()) ? "/parent" : null), clear: clearParentSessionCookie },
    {
      role: "mosque_admin",
      hasCookie: () => has(mosqueAdmin),
      validHome: async () => {
        const admin = await currentMosqueAdmin();
        return admin ? `/mosque/${admin.mosqueId}` : null;
      },
      clear: clearMosqueAdminSession,
    },
    ...LEGACY_SESSION_COOKIES.map((name) => ({
      role: "legacy",
      hasCookie: () => has(name),
      validHome: async () => null,
      clear: async () => clearCookieByName(store, name),
    })),
  ];

  const result = await clearStaleSessions(checks);
  return Response.json({ ok: true, ...result });
}
