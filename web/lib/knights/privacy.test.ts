import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, expect, it } from "vitest";

/*
  FR-119/FR-127: الفارس واللوحة للمشرف والمعلّم فقط. لا ملف في مسارات الطالب أو ولي الأمر أو /api/v1 أو
  الـwebhooks (ولا مكتباتها) يستورد lib/knights/* أو مسارات halaqah/knights.
*/
const root = process.cwd();

function walk(dir: string, out: string[] = []): string[] {
  let entries: string[] = [];
  try {
    entries = readdirSync(dir);
  } catch {
    return out;
  }
  for (const name of entries) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) walk(full, out);
    else if (/\.(ts|tsx)$/.test(name) && !/\.test\./.test(name)) out.push(full);
  }
  return out;
}

describe("الفرسان لا يصلون للطالب/الولي/v1/webhooks", () => {
  const dirs = [
    "app/api/student",
    "app/api/parent",
    "app/api/v1",
    "app/api/webhooks",
    "app/(student)",
    "app/(parent)",
  ].map((d) => join(root, d));
  const files = [
    ...dirs.flatMap((d) => walk(d)),
    join(root, "lib/api-v1.ts"),
    join(root, "lib/api-v1-db.ts"),
    join(root, "lib/webhooks.ts"),
    join(root, "lib/webhooks-db.ts"),
    join(root, "lib/webhooks-emit.ts"),
  ];

  it("يمسح ملفات فعلاً", () => {
    expect(files.length).toBeGreaterThan(5);
  });

  it("لا استيراد ولا نداء للفرسان", () => {
    const offenders: string[] = [];
    for (const f of files) {
      let text = "";
      try {
        text = readFileSync(f, "utf8");
      } catch {
        continue;
      }
      if (/lib\/knights|halaqah\/knights|halaqah_knights/.test(text)) offenders.push(relative(root, f));
    }
    expect(offenders).toEqual([]);
  });
});
