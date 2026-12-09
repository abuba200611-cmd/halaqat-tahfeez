import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { ListRow, Pill, Switch } from "./index";

/*
  بيئة Vitest هنا Node بلا DOM: نفحص الترميز عبر renderToStaticMarkup، ونفحص السلوك باستدعاء
  دالة المكوّن (بلا hooks) وقراءة props الزر الناتج — التفعيل بالمسافة/Enter يأتي من زر HTML أصيل.
*/

type ButtonEl = { type: string; props: { onClick: () => void; disabled?: boolean; type: string; role: string } };
const asButton = (el: unknown) => el as ButtonEl;

describe("Switch", () => {
  it("يُرسم زراً بدور switch وaria-checked وتسمية", () => {
    const off = renderToStaticMarkup(<Switch checked={false} onCheckedChange={() => {}} aria-label="تفعيل" />);
    expect(off).toContain('role="switch"');
    expect(off).toContain('type="button"');
    expect(off).toContain('aria-checked="false"');
    expect(off).toContain('aria-label="تفعيل"');
    const on = renderToStaticMarkup(<Switch checked onCheckedChange={() => {}} aria-labelledby="lbl" />);
    expect(on).toContain('aria-checked="true"');
    expect(on).toContain('aria-labelledby="lbl"');
  });

  it("الضغط يعكس القيمة الحالية", () => {
    const spy = vi.fn();
    asButton(Switch({ checked: false, onCheckedChange: spy })).props.onClick();
    asButton(Switch({ checked: true, onCheckedChange: spy })).props.onClick();
    expect(spy.mock.calls).toEqual([[true], [false]]);
  });

  it("زر HTML أصيل (type=button) فتفعّله المسافة وEnter بلا معالج لوحة مفاتيح مخصّص", () => {
    const el = asButton(Switch({ checked: false, onCheckedChange: () => {} }));
    expect(el.type).toBe("button");
    expect(el.props.type).toBe("button");
    expect(Object.keys(el.props).some((k) => k.startsWith("onKey"))).toBe(false);
  });

  it("المعطّل: disabled على الزر", () => {
    const html = renderToStaticMarkup(<Switch checked={false} disabled onCheckedChange={() => {}} aria-label="x" />);
    expect(html).toContain("disabled");
    expect(asButton(Switch({ checked: false, disabled: true, onCheckedChange: () => {} })).props.disabled).toBe(true);
  });
});

describe("ListRow", () => {
  it("مع href يُرسم رابطاً كامل الصف", () => {
    const html = renderToStaticMarkup(<ListRow href="/attendance" icon={<i />} title="الحضور" sub="سجّل" />);
    expect(html.startsWith("<a ")).toBe(true);
    expect(html).toContain('href="/attendance"');
    expect(html).toContain("ink-row");
    expect(html).toContain("min-h-16");
  });

  it("بلا href يُرسم زراً", () => {
    const html = renderToStaticMarkup(<ListRow onClick={() => {}} icon={<i />} title="إجراء" />);
    expect(html.startsWith("<button ")).toBe(true);
    expect(html).toContain('type="button"');
    expect(html).not.toContain("href=");
  });

  it("done يلوّن المؤشّر بالنجاح ويعرض عنصر الطرف", () => {
    const html = renderToStaticMarkup(
      <ListRow href="/x" icon={<i />} title="t" sub="s" done trailing={<Pill tone="ok">تمّ</Pill>} />,
    );
    expect(html).toContain("bg-success-soft");
    expect(html).toContain("تمّ");
  });
});

describe("Pill", () => {
  it("النغمة الافتراضية بلون التمييز، وok بالنجاح", () => {
    expect(renderToStaticMarkup(<Pill>٣</Pill>)).toContain("bg-accent-soft text-accent-ink");
    expect(renderToStaticMarkup(<Pill tone="ok">تمّ</Pill>)).toContain("bg-success-soft text-success");
  });
});
