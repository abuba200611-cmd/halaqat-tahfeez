import { AuthGate } from "@/components/auth-gate";
import { TeacherNavProvider } from "@/components/teacher-nav-context";
import { teacherBadge, teacherIcon } from "@/components/teacher-nav-ui";
import { NewWardBadge } from "@/components/new-ward-badge";
import { ImpersonationBannerBar } from "@/components/dev/banner-server";
import { currentTeacher } from "@/lib/auth";
import { getHalaqahStage } from "@/lib/halaqah-stage-db";
import { findHalaqahMosque } from "@/lib/mosque/db";
import { QUEUE_ROUTE_READY, primaryItems, type TeacherNavCtx } from "@/lib/teacher-nav";
import type { Metadata } from "next";

/** عنوان تبويب قسم المعلّم — الاسم العربي للقسم يبقى، مع وسم MOS الموحّد (M5) */
export const metadata: Metadata = { title: "المعلم — السلام" };

export default async function TeacherLayout({ children }: { children: React.ReactNode }) {
  // سياق التنقّل (003): مستوى الحلقة وارتباطها بجامع من الخادم مرة واحدة؛
  // القائمة الخمسة و«المزيد» والتبويبات كلها تُشتق من سجل lib/teacher-nav.ts
  const teacher = await currentTeacher();
  const [stage, mosque] = teacher
    ? await Promise.all([getHalaqahStage(teacher.halaqahId), findHalaqahMosque(teacher.halaqahId)])
    : [null, null];

  const ctx: TeacherNavCtx = {
    stage,
    hasMosque: mosque !== null,
    queueReady: QUEUE_ROUTE_READY,
  };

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
          {children}
        </AuthGate>
      </TeacherNavProvider>
    </>
  );
}
