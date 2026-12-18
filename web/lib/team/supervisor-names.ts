/*
  سطر أسماء المشرفين (FR-043، FR-078): الحلقة قد يكون لها أكثر من مشرف، فحيث يظهر «اسم المشرف»
  (كشف الانضباط، جهة إصدار الشهادة) تُعرض الأسماء كلها. الترتيب يأتي من الاستعلام (معرّف المشرف تصاعدياً)
  فيبقى السطر ثابتاً بين الطلبات. دالة نقية بلا قاعدة بيانات.
*/

export function supervisorNamesLine(names: ReadonlyArray<string | null | undefined>): string {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of names) {
    const name = (raw ?? "").trim();
    if (name === "" || seen.has(name)) continue;
    seen.add(name);
    out.push(name);
  }
  return out.join("، ");
}
