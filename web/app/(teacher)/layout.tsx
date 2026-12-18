import { AuthGate } from "@/components/auth-gate";
import { TeacherNavProvider } from "@/components/teacher-nav-context";
import { teacherBadge, teacherIcon } from "@/components/teacher-nav-ui";
import { NewWardBadge } from "@/components/new-ward-badge";
import { OpenRegistrationNotice } from "@/components/features/open-registration-notice";
import { ImpersonationBannerBar } from "@/components/dev/banner-server";
import { currentTeacher } from "@/lib/auth";
import { getHalaqahStage } from "@/lib/halaqah-stage-db";
import { findHalaqahMosque } from "@/lib/mosque/db";
import { loadTeacherAccess } from "@/lib/team/authz";
import { QUEUE_ROUTE_READY, primaryItems, type TeacherNavCtx } from "@/lib/teacher-nav";
import type { Metadata } from "next";

/** عنوان تبويب قسم المعلّم — الاسم العربي للقسم يبقى، مع اسم «أثر» الموحّد */
export const metadata: Metadata = { title: "المعلم — أثر" };

export default async function TeacherLayout({ children }: { children: React.ReactNode }) {
  // سياق التنقّل (003): مستوى الحلقة وارتباطها بجامع من الخادم مرة واحدة؛
  // القائمة الخمسة و«المزيد» والتبويبات كلها تُشتق من سجل lib/teacher-nav.ts
  const teacher = await currentTeacher();
  const [stage, mosque] = teacher
    ? await Promise.all([getHalaqahStage(teacher.halaqahId), findHalaqahMosque(teacher.halaqahId)])
    : [null, null];

  // 009: وصول المعلّم للتصفية لاحقاً (لا عنصر يحمل requires بعد ⇒ لا أثر ظاهر). فشله لا يعطّل الصفحة.
  const access = teacher ? await loadTeacherAccess(teacher).catch(() => null) : null;

  const ctx: TeacherNavCtx = {
    stage,
    hasMosque: mosque !== null,
    queueReady: QUEUE_ROUTE_READY,
    access:
      teacher && access?.scoped
        ? { permissionScoped: true, role: teacher.role, features: access.features, permissions: access.permissions }
        : null,
  };

  // 009 FR-108: إشعار «التسجيل العام صار مفتوحاً» لمشرف الحلقة المستقلة فقط (الخادم يقرّر ظهوره فعلاً ويحفظ إغلاقه)
  const showRegistrationNotice = teacher?.role === "supervisor" && access?.scoped === true && !mosque;

  const items = primaryItems(ctx).map((item) => ({
    key: item.key,
    href: item.href,
    label: item.label,
    desc: item.desc,
    icon: teacherIcon(item.icon),
    badge: teacherBadge(item.badge),
  }));

  // شريط «أنت تشاهد كـ» يظهر أعلى كل صفحات المعلّم أثناء العرض المنتحَل
  return (
    <>
      <ImpersonationBannerBar />
      <TeacherNavProvider value={{ ...ctx, role: teacher?.role ?? null }}>
        <AuthGate items={items} bell={<NewWardBadge />}>
          {showRegistrationNotice && <OpenRegistrationNotice />}
          {children}
        </AuthGate>
      </TeacherNavProvider>
    </>
  );
}
