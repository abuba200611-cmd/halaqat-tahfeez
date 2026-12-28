import { readFileSync, readdirSync, existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { migrationDirNames, sortMigrationNames } from "./migrations";

/*
  009 — فحوص بنيوية لملفَّي المايقريشن (FR-055، SC-006، الدستور III): إضافي فقط.
  لا اتصال بقاعدة بيانات. يُجرَّد التعليق (-- …) قبل الفحص كي لا تُفسده كلمات التوثيق.
*/

const MIGRATIONS_DIR = fileURLToPath(new URL("../netlify/database/migrations/", import.meta.url));

const CORE = "20261214000000_standalone_halaqah_core";
const EXTRAS = "20261214010000_standalone_halaqah_extras";
const OFFICER = "20261228000000_ward_officer";
const PREVIOUS_LATEST = "20261213000000";

function load(name: string): string {
  return readFileSync(`${MIGRATIONS_DIR}${name}/migration.sql`, "utf8");
}

function stripComments(sql: string): string {
  return sql.replace(/--[^\n]*/g, "");
}

function statements(sql: string): string[] {
  return stripComments(sql)
    .split(";")
    .map((s) => s.trim())
    .filter((s) => s.length > 0);
}

/** كل ما يُعدّ تعديلاً أو إتلافاً لشيء قائم */
const FORBIDDEN: readonly [string, RegExp][] = [
  ["DROP", /\bDROP\b/i],
  ["RENAME", /\bRENAME\b/i],
  ["TRUNCATE", /\bTRUNCATE\b/i],
  ["DELETE FROM", /\bDELETE\s+FROM\b/i],
  ["UPDATE", /\bUPDATE\b/i],
  ["ALTER COLUMN", /\bALTER\s+COLUMN\b/i],
  ["SET NOT NULL", /\bSET\s+NOT\s+NULL\b/i],
  ["INSERT", /\bINSERT\b/i],
];

describe.each([CORE, EXTRAS, OFFICER])("مايقريشن 009: %s", (name) => {
  const sql = load(name);

  it("الملف موجود وغير فارغ", () => {
    expect(existsSync(`${MIGRATIONS_DIR}${name}/migration.sql`)).toBe(true);
    expect(statements(sql).length).toBeGreaterThan(0);
  });

  it("إضافي فقط: لا DROP/RENAME/TRUNCATE/DELETE FROM/UPDATE/ALTER COLUMN/SET NOT NULL/INSERT", () => {
    const body = stripComments(sql);
    for (const [label, pattern] of FORBIDDEN) expect(pattern.test(body), label).toBe(false);
  });

  it("كل CREATE (جدول/فهرس) وكل ADD COLUMN يحمل IF NOT EXISTS", () => {
    for (const statement of statements(sql)) {
      const oneLine = statement.replace(/\s+/g, " ");
      if (/^CREATE\b/i.test(oneLine)) {
        expect(oneLine, oneLine.slice(0, 60)).toMatch(/^CREATE (UNIQUE )?(TABLE|INDEX) IF NOT EXISTS /i);
      } else if (/^ALTER TABLE\b/i.test(oneLine)) {
        expect(oneLine, oneLine.slice(0, 60)).toMatch(/^ALTER TABLE \w+ ADD COLUMN IF NOT EXISTS /i);
      } else {
        throw new Error(`جملة غير مسموحة في مايقريشن إضافي: ${oneLine.slice(0, 80)}`);
      }
    }
  });
});

describe("ترتيب مايقريشنات 009", () => {
  const all = sortMigrationNames(
    migrationDirNames(
      readdirSync(MIGRATIONS_DIR, { withFileTypes: true }).map((entry) => ({
        name: entry.name,
        isDirectory: entry.isDirectory(),
        hasMigrationSql: existsSync(`${MIGRATIONS_DIR}${entry.name}/migration.sql`),
      })),
    ),
  );

  it("الاسمان أحدث من 20261213000000 ويمرّان في مشغّل المايقريشن بترتيب الأساس ثم المكيَّفات", () => {
    for (const name of [CORE, EXTRAS]) {
      expect(name.slice(0, 14) > PREVIOUS_LATEST, name).toBe(true);
      expect(all, name).toContain(name);
    }
    expect(all.indexOf(CORE)).toBeLessThan(all.indexOf(EXTRAS));
  });

  it("لا مايقريشن بعدهما سوى ما أُضيف لاحقاً، وهما بعد آخر مايقريشن سابق", () => {
    const earlier = all.filter((name) => name !== CORE && name !== EXTRAS && name < CORE);
    expect(earlier.length).toBeGreaterThan(0);
    expect(earlier.every((name) => name.slice(0, 14) <= PREVIOUS_LATEST)).toBe(true);
  });
});

describe("جداول وأعمدة 009 المقصودة", () => {
  it("الملف الأول يضيف الجداول والأعمدة المتفق عليها فقط", () => {
    const sql = stripComments(load(CORE));
    for (const table of [
      "halaqah_features",
      "halaqah_permission_grants",
      "halaqah_team_events",
      "teacher_notice_dismissals",
      "teacher_ward_logs",
      "halaqah_knights",
    ]) {
      expect(sql, table).toMatch(new RegExp(`CREATE TABLE IF NOT EXISTS ${table}\\b`));
    }
    for (const column of [
      "halaqahs ADD COLUMN IF NOT EXISTS standalone_origin",
      "attendance ADD COLUMN IF NOT EXISTS recorded_by_student",
      "parents ADD COLUMN IF NOT EXISTS username",
      "parents ADD COLUMN IF NOT EXISTS email_is_placeholder",
      "parents ADD COLUMN IF NOT EXISTS created_by_teacher_id",
    ]) {
      expect(sql, column).toContain(column);
    }
  });

  it("الملف الثاني يضيف التسجيل العام والاختبارات والشهادات", () => {
    const sql = stripComments(load(EXTRAS));
    expect(sql).toContain("halaqahs ADD COLUMN IF NOT EXISTS public_registration_code");
    for (const table of [
      "halaqah_registration_requests",
      "halaqah_exam_types",
      "halaqah_exam_nominations",
      "halaqah_exam_results",
      "halaqah_certificates",
    ]) {
      expect(sql, table).toMatch(new RegExp(`CREATE TABLE IF NOT EXISTS ${table}\\b`));
    }
  });

  it("مفاتيح الطلاب المركّبة تطابق students(teacher_id, id)", () => {
    const sql = stripComments(load(EXTRAS));
    expect(sql).toMatch(/FOREIGN KEY \(halaqah_id, student_id\) REFERENCES students\(teacher_id, id\) ON DELETE CASCADE/);
  });
});
