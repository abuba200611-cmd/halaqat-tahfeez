import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const host = vi.hoisted(() => ({ value: "halaqat-tahfeez.vercel.app" }));
vi.mock("next/headers", () => ({ headers: async () => new Headers({ host: host.value }) }));

const { default: robots } = await import("./robots");
const { default: sitemap } = await import("./sitemap");

beforeEach(() => vi.stubEnv("URL", "https://example.test"));
afterEach(() => vi.unstubAllEnvs());

describe("robots.txt وsitemap.xml", () => {
  it("المنصة العامة تُفهرس بلا ذكر لمسارات لوحة المطوّر", async () => {
    host.value = "halaqat-tahfeez.vercel.app";
    const out = await robots();
    expect(out).toEqual({ rules: { userAgent: "*", allow: "/", disallow: "/api/" }, sitemap: "https://example.test/sitemap.xml" });
    expect(JSON.stringify(out)).not.toMatch(/\/dev|\/admin/);
  });

  it("مستضيف لوحة المطوّر لا يُفهرس", async () => {
    host.value = "mos-dev-console.vercel.app";
    expect(await robots()).toEqual({ rules: { userAgent: "*", disallow: "/" } });
  });

  it("السايت ماب: صفحات عامة فقط بروابط مطلقة", () => {
    const urls = sitemap().map((e) => e.url);
    expect(urls).toContain("https://example.test/");
    expect(urls.join(" ")).not.toMatch(/\/(dev|admin|api|inbox|students)/);
  });
});
