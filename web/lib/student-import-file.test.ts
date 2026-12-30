import { describe, expect, it } from "vitest";
import { parseImportFile } from "./student-import-file";

const csv = (text: string, name = "list.csv") => new File([text], name);

describe("parseImportFile — ملفات التطبيقات الأخرى", () => {
  it("أعمدة غير معروفة ⇒ 422 ومعها وصف الأعمدة للاختيار، وبالاختيار يُقرأ الملف", async () => {
    const file = csv("المشترك,تواصل\nأحمد,0501234567\n");
    const first = await parseImportFile(file);
    expect(first).toMatchObject({ ok: false, status: 422, layout: { headerCandidate: 0 } });
    const second = await parseImportFile(file, { headerRow: 0, columns: { name: 0 } });
    expect(second).toMatchObject({ ok: true, rows: [{ name: "أحمد", phone: "" }] });
  });

  it("ملف ‎.xls القديم: رسالة تقول ماذا يفعل", async () => {
    const result = await parseImportFile(csv("x", "طلاب.xls"));
    expect(result.ok === false && result.error).toContain(".xlsx");
  });

  it("ملف فارغ المحتوى ⇒ خطأ بلا وصف أعمدة", async () => {
    expect(await parseImportFile(csv("\n\n"))).toMatchObject({ ok: false, layout: undefined });
  });
});
