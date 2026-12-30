import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { activeSectionHref } from "@/lib/nav-path";
import { moreGroups, moreItems, type StudentNavCtx } from "@/lib/student-nav";
import { moreGroups as mosqueGroups, primaryItems as mosquePrimary, type MosqueNavCtx } from "@/lib/mosque-nav";
import { mosqueNavItems } from "./mosque/mosque-nav";

vi.mock("next/navigation", () => ({ usePathname: () => "/student/messages" }));
const { RoleSidebar } = await import("./role-shell-nav");

describe("قائمة اللابتوب بلا «المزيد» (قرار المالك 2026-12-30)", () => {
  const ctx: StudentNavCtx = { stage: null, classmatesEnabled: true, arifAttendance: true, arifWards: true };

  it("الطالب: كل عناصر «المزيد» في قسم معروف، ولا يتكرر عنصر", () => {
    for (const c of [ctx, { ...ctx, stage: "primary" as const }]) {
      const groups = moreGroups(c);
      expect(groups.map((g) => g.id)).not.toContain("other");
      expect(groups.flatMap((g) => g.items.map((i) => i.href)).sort()).toEqual(moreItems(c).map((i) => i.href).sort());
    }
  });

  it("الهيكل المشترك يعرض العناوين والعناصر ويميّز عنصر الصفحة وحده", () => {
    const html = renderToStaticMarkup(
      <RoleSidebar
        nav={[{ href: "/student", label: "اليوم", icon: null }]}
        sections={[{ id: "talk", title: "التواصل", items: [{ href: "/student/messages", label: "الرسائل", icon: null }] }]}
        homeHref="/student"
        brandContext="وردي"
        user={{ name: "خالد", sub: "حلقة" }}
        fallbackInitial="ط"
        onLogout={() => {}}
        isActive={() => true}
      />,
    );
    expect(html).toContain("التواصل");
    expect(html.match(/aria-current="page"/g)).toHaveLength(1);
    expect(html).toMatch(/aria-current="page"[^>]*href="\/student\/messages"|href="\/student\/messages"[^>]*aria-current="page"/);
  });

  it("الأطول أولاً: أوراد الحلقة لا تميّز «حضور الحلقة»", () => {
    expect(activeSectionHref("/student/arif/wards", moreGroups(ctx))).toBe("/student/arif/wards");
    expect(activeSectionHref("/student", moreGroups(ctx))).toBeNull();
  });
});

describe("سايدبار الجامع: كل صفحة تحت عنوان مجموعتها في سجل lib/mosque-nav.ts", () => {
  const features = Object.fromEntries(
    ["brain", "families", "committees", "weekly_evaluation", "badges", "weekly_schedule", "reports", "honor_board", "archive", "discipline", "permits", "teacher_eval", "supervisor_visits", "fees", "integrations", "auto_assign", "student_import", "error_grading", "messaging"].map((k) => [k, true]),
  );
  const items = mosqueNavItems({ mosqueId: 3, mosqueName: "جامع تجربة", features, isSuper: true });
  const groupOf = (href: string) => items.find((i) => i.href === href)?.group;

  it("المتابعة والتقارير والحلقات والمجتمع كما في السجل", () => {
    const ctx = { mosqueId: 3, features, isSuper: true } as unknown as MosqueNavCtx;
    for (const p of mosquePrimary(ctx)) for (const i of p.items) expect(groupOf(i.href), i.href).toBe(p.key);
    for (const g of mosqueGroups(ctx).filter((g) => g.id === "community")) for (const i of g.items) expect(groupOf(i.href), i.href).toBe("community");
  });

  it("الجامع نفسه وكل الجوامع أعلى، والإعدادات أسفل", () => {
    expect([groupOf("/mosque"), groupOf("/mosque/3"), groupOf("/mosque/3/settings")]).toEqual(["top", "top", "bottom"]);
  });
});
