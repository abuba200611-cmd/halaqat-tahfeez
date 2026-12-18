import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { HandoffCard } from "./handoff-card";

/* 009 (SC-023/SC-025): بطاقة التسليم تعرض البيانات مع تحذير «مرة واحدة»، وتطلب إغلاقاً صريحاً. بيانات وهمية. */

describe("HandoffCard", () => {
  it("تعرض اسم الدخول وكلمة المرور والتحذير وزر الإغلاق", () => {
    const html = renderToStaticMarkup(
      <HandoffCard
        data={{ heading: "حساب الطالب", personName: "طالب أ", username: "talib.a", password: "Pw-123456", loginPath: "/student" }}
        onDone={vi.fn()}
      />,
    );
    expect(html).toContain("talib.a");
    expect(html).toContain("Pw-123456");
    expect(html).toContain("مرة واحدة فقط");
    expect(html).toContain("تم التسليم");
    expect(html).toContain('role="alert"');
  });

  it("دخول بالبريد: يعرض الملاحظة بدل اسم الدخول", () => {
    const html = renderToStaticMarkup(
      <HandoffCard
        data={{ heading: "حساب ولي الأمر", personName: "أب أ", loginNote: "يدخل بالبريد ab***@example.com", password: "Pw-123456", loginPath: "/parent" }}
        onDone={vi.fn()}
      />,
    );
    expect(html).toContain("ab***@example.com");
    expect(html).not.toContain("اسم الدخول");
  });
});
