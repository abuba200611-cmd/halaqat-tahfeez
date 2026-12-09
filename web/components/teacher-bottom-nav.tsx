"use client";

import { usePathname } from "next/navigation";
import { RoleBottomNav, type RoleNavItem } from "@/components/role-shell-nav";
import { primaryKeyForPath, type PrimaryKey } from "@/lib/teacher-nav";

/** عنصر القائمة الأساسية للمعلّم: عنصر شريط عادي + مفتاحه في سجل التنقّل */
export type TeacherNavItem = RoleNavItem & { key: PrimaryKey };

/**
 * الشريط السفلي للمعلّم على الجوال (003): خمس خانات ثابتة، والتمييز النشط من
 * سجل المسارات (فتبقى «المزيد» نشطة على صفحاتها الفرعية). يختفي من lg حيث الشريط الجانبي.
 * خانة «المزيد» رابط إلى /more، فلا تنبثق ورقة سفلية (5 عناصر لا تفيض).
 */
export function TeacherBottomNav({ items }: { items: TeacherNavItem[] }) {
  const pathname = usePathname();
  const activeKey = primaryKeyForPath(pathname);
  return (
    <RoleBottomNav
      nav={items}
      homeHref="/"
      sheetId="teacher-more-sheet"
      breakpoint="lg"
      isActive={(item) => (item as TeacherNavItem).key === activeKey}
    />
  );
}
