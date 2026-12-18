import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { TeacherNavProvider, type TeacherNavValue } from "@/components/teacher-nav-context";
import { FeatureGate } from "./feature-gate";

/* FR-024: الإخفاء للعرض فقط؛ حلقة الجامع الأصلية (access=null) ترى كل شيء كما اليوم. */

const base: TeacherNavValue = { stage: null, hasMosque: false, queueReady: false, access: null, role: null };
const scoped = (features: Record<string, boolean>): TeacherNavValue => ({
  ...base,
  role: "supervisor",
  access: { permissionScoped: true, role: "supervisor", features, permissions: {} },
});

function render(value: TeacherNavValue) {
  return renderToStaticMarkup(
    <TeacherNavProvider value={value}>
      <FeatureGate feature="qr_attendance" fallback={<span>مخفي</span>}>
        <span>ظاهر</span>
      </FeatureGate>
    </TeacherNavProvider>,
  );
}

describe("FeatureGate", () => {
  it("حلقة جامع أصلية (access=null): يظهر دائماً", () => {
    expect(render(base)).toContain("ظاهر");
  });
  it("ميزة مفعّلة لحلقة مستقلة: يظهر", () => {
    expect(render(scoped({ qr_attendance: true }))).toContain("ظاهر");
  });
  it("ميزة معطّلة أو غائبة: يعرض البديل", () => {
    expect(render(scoped({ qr_attendance: false }))).toContain("مخفي");
    expect(render(scoped({}))).not.toContain("ظاهر");
  });
});
