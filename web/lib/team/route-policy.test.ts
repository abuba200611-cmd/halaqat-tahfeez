import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { describe, expect, it } from "vitest";
import { FEATURE_REGISTRY } from "@/lib/mosque/features";
import { PERMISSIONS } from "./permissions";
import { policyFor, ROUTE_POLICY } from "./route-policy";
import { SUPERVISOR_ACTIONS } from "./supervisor-actions";

const API_DIR = join(process.cwd(), "app", "api");
const METHODS = ["GET", "POST", "PUT", "PATCH", "DELETE"] as const;

function walk(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) walk(full, out);
    else if (name === "route.ts") out.push(full);
  }
  return out;
}

/** مسارات المعلّم/الطالب (تستورد الجلسة) ← طرقها المصدَّرة */
function sessionRoutes(): { path: string; methods: string[] }[] {
  return walk(API_DIR)
    .map((file) => ({ file, source: readFileSync(file, "utf8") }))
    .filter(({ source }) => /currentTeacher|currentStudent/.test(source))
    .map(({ file, source }) => ({
      path: "/api/" + relative(API_DIR, file).split(sep).slice(0, -1).join("/"),
      methods: METHODS.filter((m) => new RegExp(`export\\s+(async\\s+)?function\\s+${m}\\b|export\\s+const\\s+${m}\\b`).test(source)),
    }));
}

describe("route-policy — سلامة المصفوفة", () => {
  const permKeys = new Set<string>(PERMISSIONS.map((p) => p.key));
  const actionKeys = new Set<string>(SUPERVISOR_ACTIONS.map((a) => a.key));
  const featureKeys = new Set<string>(FEATURE_REGISTRY.map((f) => f.key));

  it("كل مفتاح صلاحية/إجراء/ميزة مذكور موجود في سجله", () => {
    for (const [route, rule] of Object.entries(ROUTE_POLICY)) {
      if (rule.kind === "perm") {
        expect(permKeys.has(rule.key), `${route}: ${rule.key}`).toBe(true);
        if (rule.feature) expect(featureKeys.has(rule.feature), `${route}: ${rule.feature}`).toBe(true);
      }
      if (rule.kind === "supervisor") expect(actionKeys.has(rule.action), `${route}: ${rule.action}`).toBe(true);
      if (rule.kind === "feature") expect(featureKeys.has(rule.key), `${route}: ${rule.key}`).toBe(true);
    }
  });

  it("صيغة المفتاح METHOD /api/...", () => {
    for (const route of Object.keys(ROUTE_POLICY)) expect(route).toMatch(/^(GET|POST|PUT|PATCH|DELETE) \/api\//);
  });

  it("policyFor: التطابق التام ثم البادئة، والمجهول undefined", () => {
    expect(policyFor("put", "/api/attendance")).toEqual({ kind: "perm", key: "attendance.record" });
    expect(policyFor("GET", "/api/student/arif/attendance")).toEqual({ kind: "student" });
    expect(policyFor("POST", "/api/v1/students")).toEqual({ kind: "external" });
    expect(policyFor("GET", "/api/غير-مصنف")).toBeUndefined();
  });
});

describe("route-policy — مسح المسارات (صارم، SC-003)", () => {
  it("كل مسار يستورد currentTeacher/currentStudent مصنَّف لكل طريقة يصدّرها", () => {
    const unclassified: string[] = [];
    for (const { path, methods } of sessionRoutes()) {
      for (const method of methods) if (!policyFor(method, path)) unclassified.push(`${method} ${path}`);
    }
    expect(unclassified, `مسارات بلا تصنيف:\n${unclassified.join("\n")}`).toEqual([]);
  });

  it("المسح فعلاً يجد مسارات (لا يمرّ فارغاً)", () => {
    expect(sessionRoutes().length).toBeGreaterThan(20);
  });
});
