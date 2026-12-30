import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { STUDENT_ACTIONS, StudentActionsHelp } from "./student-actions-help";

describe("شرح أزرار الطالب", () => {
  it("يشرح الأزرار الممرّرة فقط، بالاسم نفسه المكتوب على الزر", () => {
    const html = renderToStaticMarkup(<StudentActionsHelp actions={["parent", "unlink"]} />);
    expect(html).toContain("ماذا يفعل كل زر؟");
    for (const key of ["parent", "unlink"] as const) {
      expect(html).toContain(STUDENT_ACTIONS[key].label);
      expect(html).toContain(STUDENT_ACTIONS[key].help);
    }
    expect(html).not.toContain(STUDENT_ACTIONS.password.label);
  });
});
