import type { Metadata } from "next";
import { ListRow, SectionTitle, SurfaceCard } from "@/components/ds";
import { teacherBadge, teacherIcon } from "@/components/teacher-nav-ui";
import { currentTeacher } from "@/lib/auth";
import { getHalaqahStage } from "@/lib/halaqah-stage-db";
import { findHalaqahMosque } from "@/lib/mosque/db";
import { loadTeacherAccess } from "@/lib/team/authz";
import { MORE_GROUPS, QUEUE_ROUTE_READY, type TeacherNavCtx } from "@/lib/teacher-nav";

export const metadata: Metadata = { title: "المزيد — المعلم" };

/**
 * «المزيد» (003): كل ما خرج من القائمة الخمسة بمجموعات مفهومة، من سجل
 * lib/teacher-nav.ts. مجموعة «الجامع» تغيب كلياً عن المعلّم المستقل.
 */
export default async function TeacherMorePage() {
  const teacher = await currentTeacher();
  const [stage, mosque] = teacher
    ? await Promise.all([getHalaqahStage(teacher.halaqahId), findHalaqahMosque(teacher.halaqahId)])
    : [null, null];
  // 009: الميزة المعطّلة أو الممنوعة تختفي من «المزيد»؛ فشل التحميل = بلا تصفية (كما اليوم)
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

  // قاعدة المالك: لا ظهور للاختبارات في قوائم المعلّم — نرشّح مسارها من العرض هنا فقط
  const groups = MORE_GROUPS(ctx)
    .map((group) => ({ ...group, items: group.items.filter((item) => item.href !== "/exams") }))
    .filter((group) => group.items.length > 0);

  return (
    <div className="space-y-5">
      <header>
        <h1 className="font-display text-[34px] font-bold leading-[1.4] pb-[0.3em]">المزيد</h1>
        <p className="mt-1 text-[13px] text-muted-foreground">كل أدوات الحلقة والحساب في مكان واحد.</p>
      </header>
      <div className="grid items-start gap-5 lg:grid-cols-2">
        {groups.map((group) => (
          <section key={group.id} aria-labelledby={`more-${group.id}`}>
            <SectionTitle id={`more-${group.id}`}>{group.title}</SectionTitle>
            <SurfaceCard padding="xs">
              <ul className="divide-y divide-border">
                {group.items.map((item) => (
                  <li key={item.href}>
                    <ListRow
                      href={item.href}
                      icon={teacherIcon(item.icon, 20)}
                      title={item.label}
                      sub={item.desc}
                      trailing={teacherBadge(item.badge)}
                    />
                  </li>
                ))}
              </ul>
            </SurfaceCard>
          </section>
        ))}
      </div>
    </div>
  );
}
