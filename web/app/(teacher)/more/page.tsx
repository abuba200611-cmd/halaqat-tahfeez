import Link from "next/link";
import type { Metadata } from "next";
import { teacherBadge, teacherIcon } from "@/components/teacher-nav-ui";
import { currentTeacher } from "@/lib/auth";
import { getHalaqahStage } from "@/lib/halaqah-stage-db";
import { findHalaqahMosque } from "@/lib/mosque/db";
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
  const ctx: TeacherNavCtx = { stage, hasMosque: mosque !== null, queueReady: QUEUE_ROUTE_READY };

  return (
    <div className="space-y-6">
      <h1 className="font-display text-2xl font-bold">المزيد</h1>
      {MORE_GROUPS(ctx).map((group) => (
        <section key={group.id} aria-labelledby={`more-${group.id}`} className="space-y-2">
          <h2 id={`more-${group.id}`} className="text-sm font-semibold text-muted-foreground">
            {group.title}
          </h2>
          <ul className="grid gap-2 sm:grid-cols-2">
            {group.items.map((item) => (
              <li key={item.href}>
                <Link
                  href={item.href}
                  className="flex min-h-16 items-center gap-3 rounded-2xl border border-border bg-surface p-3 text-foreground transition-colors duration-200 hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                >
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-accent-soft text-accent-ink">
                    {teacherIcon(item.icon, 20)}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-semibold">{item.label}</span>
                    <span className="mt-0.5 block text-xs leading-relaxed text-muted-foreground">{item.desc}</span>
                  </span>
                  {teacherBadge(item.badge)}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
