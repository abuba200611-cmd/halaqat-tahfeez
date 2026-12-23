import { beforeEach, describe, expect, it, vi } from "vitest";

/* بداية جوجل: رمز دعوة المعلّم يُحمل بكوكي، ومحاولة لاحقة بلا رمز لا ترثه. */

const jar = vi.hoisted(() => ({ store: new Map<string, string>() }));
vi.mock("next/headers", () => ({
  cookies: async () => ({
    set: (name: string, value: string) => void jar.store.set(name, value),
    delete: (name: string) => void jar.store.delete(name),
  }),
}));
vi.mock("@/lib/google-auth", () => ({ googleAuthUrl: () => "https://accounts.google.com/x" }));

const { GET } = await import("./route");
const start = (query = "") => GET(new Request(`http://localhost/api/auth/google/start${query}`));

describe("GET /api/auth/google/start", () => {
  beforeEach(() => jar.store.clear());

  it("?join= يُحفظ بكوكي حتى الرجوع", async () => {
    await start("?join=deadbeef01");
    expect(jar.store.get("google_oauth_join")).toBe("deadbeef01");
    expect(jar.store.get("google_oauth_state")).toBeTruthy();
  });

  it("بلا رمز (أو برمز مشوّه) يُمسح رمز محاولة سابقة", async () => {
    for (const query of ["", "?join=a%20b"]) {
      jar.store.set("google_oauth_join", "old");
      await start(query);
      expect(jar.store.has("google_oauth_join")).toBe(false);
    }
  });
});
