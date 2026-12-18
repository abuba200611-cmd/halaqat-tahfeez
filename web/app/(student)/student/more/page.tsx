"use client";

import Link from "next/link";
import { SectionTitle, SurfaceCard } from "@/components/ds";
import { ChevronLeftIcon } from "@/components/icons";
import { useStudentNav } from "@/components/student-nav-context";
import { studentBadge, studentIcon } from "@/components/student-nav-ui";
import { isChildStudent, moreItems, type MoreItem } from "@/lib/student-nav";

/** مجموعات «المزيد»: ترتيب العرض وعناوينها؛ العناصر نفسها من سجل lib/student-nav.ts */
const GROUPS: readonly { id: string; title: string; hrefs: readonly string[] }[] = [
  { id: "halaqah", title: "حلقتي", hrefs: ["/student/recitations", "/student/checkin", "/student/arif", "/student/classmates"] },
  { id: "talk", title: "التواصل", hrefs: ["/student/messages", "/student/suggest"] },
  { id: "account", title: "المساعدة والحساب", hrefs: ["/student/help", "/student/settings"] },
];

/** صف «المزيد»: بحجم ListRow الموحّد، ويكبر للطفل (≥72px، خط أكبر) */
function MoreRow({ item, child }: { item: MoreItem; child: boolean }) {
  return (
    <Link
      href={item.href}
      className={`ink-row flex items-center gap-3.5 rounded-2xl px-3 py-2.5 text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring ${
        child ? "min-h-[76px]" : "min-h-16"
      }`}
    >
      <span
        className={`flex shrink-0 items-center justify-center bg-accent-soft text-accent-ink ${
          child ? "h-14 w-14 rounded-[18px]" : "h-11 w-11 rounded-[14px]"
        }`}
      >
        {studentIcon(item.icon, child ? 26 : 20)}
      </span>
      <span className="min-w-0 flex-1">
        <span className={`block font-semibold leading-tight ${child ? "text-[19px]" : "text-base"}`}>{item.label}</span>
        <span className={`mt-0.5 block text-muted-foreground ${child ? "text-[15px]" : "text-[13px]"}`}>{item.desc}</span>
      </span>
      {studentBadge(item.badge)}
      <span className="shrink-0 text-muted-foreground">
        <ChevronLeftIcon size={18} />
      </span>
    </Link>
  );
}

/**
 * «المزيد» (004): كل ما خرج من القائمة الأساسية بمجموعات مفهومة، من سجل
 * lib/student-nav.ts. صفحة عميل لأن الفئة وتفعيل الزملاء يصلان من سياق البوابة.
 */
export default function StudentMorePage() {
  const ctx = useStudentNav();
  const child = ctx ? isChildStudent(ctx) : false;
  // قبل وصول السياق: العنوان فقط، حتى لا تظهر قائمة الكبير للطفل لحظةً
  const items = ctx ? moreItems(ctx) : [];

  const known = new Set(GROUPS.flatMap((g) => g.hrefs));
  const groups = [
    ...GROUPS.map((g) => ({ id: g.id, title: g.title, items: items.filter((i) => g.hrefs.includes(i.href)) })),
    // أي عنصر جديد في السجل لم يُصنَّف بعد لا يضيع من الصفحة
    { id: "other", title: "أخرى", items: items.filter((i) => !known.has(i.href)) },
  ].filter((g) => g.items.length > 0);

  return (
    <div className="space-y-5">
      <header>
        <h1 className={`font-display font-bold leading-[1.4] pb-[0.3em] ${child ? "text-[38px]" : "text-[34px]"}`}>المزيد</h1>
        <p className={`mt-1 text-muted-foreground ${child ? "text-base" : "text-[13px]"}`}>بقية أقسامك في مكان واحد.</p>
      </header>
      <div className="grid items-start gap-5 lg:grid-cols-2">
        {groups.map((group) => (
          <section key={group.id} aria-labelledby={`more-${group.id}`}>
            <SectionTitle id={`more-${group.id}`}>{group.title}</SectionTitle>
            <SurfaceCard padding="xs">
              <ul className="divide-y divide-border">
                {group.items.map((item) => (
                  <li key={item.href}>
                    <MoreRow item={item} child={child} />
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
