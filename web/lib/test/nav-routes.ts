/*
  مساعد اختبارات التنقّل (004 / T103): يمشي على نظام الملفات الحقيقي تحت app/
  ويعيد أنماط المسارات لكل page.tsx داخل مجموعة مسارات (مثل (student)).
  يحذف أقواس المجموعات ويُبقي المقاطع الديناميكية كما هي، مثل /mosque/[id]/archive.
*/

import { readdirSync, statSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";

const APP_DIR = fileURLToPath(new URL("../../app", import.meta.url));

function walk(dir: string, out: string[]): void {
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) walk(full, out);
    else if (name === "page.tsx") out.push(full);
  }
}

/** أنماط مسارات كل صفحات مجموعة مسارات، مثل routePatternsOf("(student)") */
export function routePatternsOf(group: string): string[] {
  const files: string[] = [];
  walk(join(APP_DIR, group), files);
  return files
    .map((file) => {
      const segs = relative(join(APP_DIR, group), file).split(sep).slice(0, -1);
      return `/${segs.join("/")}`;
    })
    .sort();
}
