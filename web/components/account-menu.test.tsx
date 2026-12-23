import { readFileSync } from "node:fs";
import { join } from "node:path";
import { isValidElement, type ReactElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({ usePathname: () => "/" }));

const { AccountMenuItems } = await import("./account-menu");
const { TeacherBottomNav } = await import("./teacher-bottom-nav");

type Props = { children?: ReactNode; onClick?: () => void };

/** يجد أول <button> في شجرة العناصر (بيئة node بلا DOM) */
function findButton(node: ReactNode): ReactElement<Props> | null {
  if (Array.isArray(node)) {
    for (const child of node) {
      const hit = findButton(child);
      if (hit) return hit;
    }
    return null;
  }
  if (!isValidElement<Props>(node)) return null;
  return node.type === "button" ? node : findButton(node.props.children);
}

describe("قائمة حساب المعلّم — منفذ الخروج الوحيد على الجوال", () => {
  it("تعرض الإعدادات والمساعدة وتسجيل الخروج", () => {
    const html = renderToStaticMarkup(<AccountMenuItems onClose={vi.fn()} onLogout={vi.fn()} />);
    expect(html).toContain("الإعدادات");
    expect(html).toContain("كيف أستخدم المنصة؟");
    expect(html).toContain("تسجيل خروج");
  });

  it("الضغط على الخروج يغلق القائمة وينادي onLogout مرة واحدة", () => {
    const onClose = vi.fn();
    const onLogout = vi.fn();
    findButton(AccountMenuItems({ onClose, onLogout }))?.props.onClick?.();
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(onLogout).toHaveBeenCalledTimes(1);
  });
});

describe("تنقّل واحد لكل مقاس شاشة في واجهة المعلّم", () => {
  const source = readFileSync(join(__dirname, "auth-gate.tsx"), "utf8");

  it("لا قائمة منزلقة ولا زر ☰", () => {
    expect(source).not.toMatch(/drawer/i);
    expect(source).not.toContain("فتح القائمة");
    expect(source).not.toContain("MenuIcon");
  });

  it("القائمة الجانبية من lg فقط، والشريط السفلي يختفي من lg", () => {
    expect(source.match(/<aside/g)).toHaveLength(1);
    expect(source).toMatch(/<aside className="[^"]*\bhidden\b[^"]*\blg:flex\b/);
    const nav = renderToStaticMarkup(<TeacherBottomNav items={[{ key: "today", href: "/", label: "اليوم", icon: null }]} />);
    expect(nav).toContain("lg:hidden");
    expect(nav).not.toContain("md:hidden");
  });
});
