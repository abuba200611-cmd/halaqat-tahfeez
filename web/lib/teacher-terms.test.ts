import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { roleLabelAr } from "./halaqah-scope";

/**
 * 003 US4 (FR-016): المصطلحات الممنوعة لا تظهر في نصوص واجهة المعلّم الأساسية.
 * يقرأ الملفات نصّياً ويحذف التعليقات (// و/* *\/ و{/* *\/}) ثم يفحص ما تبقّى.
 * المسارات والمعرّفات ASCII فلا تتأثر بالفحص.
 */

const ROOT = process.cwd();

const BANNED = ["الوارد", "مطابقة", "ثنائيات", "دراسة الحالة", "الفئة"] as const;

/** الملفات الأساسية (T043) + ملفات T044 وما عُدّل معها من واجهة المعلّم */
const FILES = [
  "lib/teacher-nav.ts",
  "components/teacher-today.tsx",
  "components/wards-tabs.tsx",
  "components/teacher-onboarding.tsx",
  "app/(teacher)/more/page.tsx",
  "app/(teacher)/pairing/page.tsx",
  "app/(teacher)/cases/page.tsx",
  "app/(teacher)/inbox/page.tsx",
  "app/(teacher)/schedule/page.tsx",
  "app/(teacher)/settings/page.tsx",
  "app/(teacher)/record/page.tsx",
  "app/(teacher)/help/page.tsx",
  "components/halaqah-settings.tsx",
  "components/auth-gate.tsx",
];

/** يحذف التعليقات ويُبقي النصوص الظاهرة (سلاسل وJSX) */
export function stripComments(source: string): string {
  return source
    .replace(/\{\s*\/\*[\s\S]*?\*\/\s*\}/g, "")
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .split(/\r?\n/)
    .map((line) => line.replace(/(^|\s)\/\/.*$/, "$1"))
    .join("\n");
}

function visibleText(file: string): string {
  return stripComments(readFileSync(join(ROOT, file), "utf8"));
}

describe("stripComments", () => {
  it("يحذف التعليقات الثلاثة ويُبقي النص الظاهر", () => {
    const src = [
      "// الوارد في تعليق",
      "/* مطابقة */ const a = 'نص';",
      "const b = 1; // ثنائيات",
      "<p>{/* الفئة */}مرحباً</p>",
    ].join("\n");
    const out = stripComments(src);
    expect(out).toContain("نص");
    expect(out).toContain("مرحباً");
    for (const w of ["الوارد", "مطابقة", "ثنائيات", "الفئة"]) expect(out).not.toContain(w);
  });
});

describe("المصطلحات الممنوعة في نصوص واجهة المعلّم", () => {
  for (const file of FILES) {
    it(file, () => {
      const text = visibleText(file);
      for (const word of BANNED) {
        expect(text, `«${word}» ظاهرة في ${file}`).not.toContain(word);
      }
    });
  }

  it("بطاقة المستخدم تسمّي الدور عبر roleLabelAr: جامع أصلية «معلّم/معلّم مساعد»، ومستقلة «مشرف/معلّم»", () => {
    const text = visibleText("components/auth-gate.tsx");
    expect(text).toContain("roleLabelAr(teacher.role, scoped)");
    expect(text).not.toContain("مساعد مشرف");
    expect(roleLabelAr("supervisor", false)).toBe("معلّم");
    expect(roleLabelAr("assistant", false)).toBe("معلّم مساعد");
    expect(roleLabelAr("assistant", true)).toBe("معلّم");
  });
});
