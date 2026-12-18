import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { KnightLine } from "./knights-card";

describe("KnightLine — فارس مؤقت", () => {
  const period = {
    periodStart: "2026-12-06",
    periodEnd: "2026-12-12",
    closed: false,
    knights: [{ studentName: "طالب أ", score: 6, hifzPages: 4, reviewPages: 2, activeDays: 3 }],
  };

  it("يعرض شارة «مؤقت» ونص التوضيح ظاهراً (ليس في title فقط)", () => {
    const html = renderToStaticMarkup(<KnightLine label="فارس الأسبوع الماضي" period={period} />);
    expect(html).toContain("مؤقت");
    expect(html).toContain("يثبت بعد ٣ أيام من نهاية الفترة");
    expect(html).not.toMatch(/title="يثبت بعد/);
  });

  it("لا شارة حين الفترة مثبتة", () => {
    const html = renderToStaticMarkup(<KnightLine label="فارس الأسبوع الماضي" period={{ ...period, closed: true }} />);
    expect(html).not.toContain("مؤقت");
  });
});