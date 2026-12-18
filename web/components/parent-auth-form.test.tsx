import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("./parent-shell", () => ({ useParentSession: () => ({ setParent: vi.fn() }) }));

const { ParentAuthForm } = await import("./parent-auth-form");

/* 009 US9: نموذج الدخول يقبل بريداً أو اسم دخول؛ التسجيل الذاتي يبقى بالبريد. */

describe("ParentAuthForm", () => {
  it("الدخول: حقل واحد «البريد الإلكتروني أو اسم الدخول» نصّي (لا type=email)", () => {
    const html = renderToStaticMarkup(<ParentAuthForm />);
    expect(html).toContain("البريد الإلكتروني أو اسم الدخول");
    expect(html).not.toContain('type="email"');
    expect(html).toContain('autoComplete="username"');
  });

  it("التسجيل: الحقل بريد صرف", () => {
    const html = renderToStaticMarkup(<ParentAuthForm initialMode="register" />);
    expect(html).toContain('type="email"');
    expect(html).not.toContain("أو اسم الدخول");
  });

  it("خانة الإقرار لا تظهر في الدخول العادي (تظهر فقط بعد 409 consent_required)", () => {
    expect(renderToStaticMarkup(<ParentAuthForm />)).not.toContain("أوافق على سياسة الخصوصية");
  });
});
