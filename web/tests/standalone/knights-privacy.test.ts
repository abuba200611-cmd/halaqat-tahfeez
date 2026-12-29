import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";

/*
  T118 (FR-119، FR-127، SC-031): الفارس ولوحة المتميزين للمشرف والمعلّم فقط.
  (1) مسح ساكن: لا مسار/صفحة/مكتبة للطالب أو ولي الأمر أو /api/v1 أو الـwebhooks يستورد lib/knights/* أو مكوّنات الفرسان
      أو يستدعي مساراتهم أو جدولهم، ولا مكوّن في مسارات الطالب/الولي يعرض لوحة المتميزين.
  (2) طلب بلا جلسة معلّم (الطالب والولي لا يملكان جلسة معلّم) ⇒ 401 على المسارين، وبلا أي وصول لقاعدة البيانات.
  أسماء وهمية فقط.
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

describe("مسح ساكن: لا استيراد للفرسان خارج المعلّم/المشرف", () => {
  const dirs = ["app/api/student", "app/api/parent", "app/api/v1", "app/api/webhooks", "app/(student)", "app/(parent)"].map((d) =>
    join(root, d),
  );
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

  it("لا lib/knights ولا components/knights ولا مسارات/جدول الفرسان", () => {
    const offenders: string[] = [];
    for (const f of files) {
      let text = "";
      try {
        text = readFileSync(f, "utf8");
      } catch {
        continue;
      }
      if (/lib\/knights|components\/knights|halaqah\/knights|halaqah_knights|KnightsBoard|KnightsCard|lib\/productivity|halaqah\/productivity|ProductivityTable/.test(text)) {
        offenders.push(relative(root, f));
      }
    }
    expect(offenders).toEqual([]);
  });

  it("كل مستورد لـlib/knights/* خارج المكتبة نفسها هو مسار/مكوّن المعلّم المعروف", () => {
    const allowed = [
      /^app[\\/]api[\\/]halaqah[\\/]knights[\\/]/,
      /^app[\\/]api[\\/]halaqah[\\/]productivity[\\/]/, // للمشرف وحده
      /^components[\\/]knights[\\/]/,
      /^lib[\\/]knights[\\/]/,
      /^lib[\\/]teacher-nav\.ts$/,
      /^app[\\/]\(teacher\)[\\/]/,
      /^app[\\/]api[\\/]cron[\\/]/,
      /^tests[\\/]/,
    ];
    const importers = [...walk(join(root, "app")), ...walk(join(root, "components")), ...walk(join(root, "lib"))]
      .filter((f) => /from\s+["']@\/lib\/knights|from\s+["']@\/components\/knights/.test(readFileSync(f, "utf8")))
      .map((f) => relative(root, f))
      .filter((rel) => !allowed.some((re) => re.test(rel)));
    expect(importers).toEqual([]);
  });
});

const authMocks = vi.hoisted(() => ({
  currentTeacher: vi.fn(async () => null),
  unauthorized: vi.fn(() => Response.json({ error: "يجب تسجيل الدخول أولاً" }, { status: 401 })),
}));
vi.mock("@/lib/auth", () => authMocks);
vi.mock("@netlify/database", () => ({
  getDatabase: () => {
    throw new Error("no database in tests");
  },
}));

describe("طلب بلا جلسة معلّم (طالب/ولي) ⇒ 401", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("GET /api/halaqah/knights", async () => {
    const { GET } = await import("@/app/api/halaqah/knights/route");
    const res = await GET();
    expect(res.status).toBe(401);
  });

  it("GET /api/halaqah/knights/board", async () => {
    const { GET } = await import("@/app/api/halaqah/knights/board/route");
    const res = await GET(new Request("http://localhost/api/halaqah/knights/board?period=week"));
    expect(res.status).toBe(401);
  });
});
