import { beforeEach, describe, expect, it, vi } from "vitest";

/*
  دخول جوجل: حساب موجود → جلسة مباشرة؛ بريد بلا حساب → /signup بتسليم
  موقّع (لا إنشاء صامت)؛ وفحص state الـCSRF يبقى كما هو.
*/

process.env.SESSION_SECRET = "test-secret-not-for-production";

const jar = vi.hoisted(() => ({ store: new Map<string, string>() }));
vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) => (jar.store.has(name) ? { value: jar.store.get(name)! } : undefined),
    set: (name: string, value: string) => {
      jar.store.set(name, value);
    },
    delete: (name: string) => {
      jar.store.delete(name);
    },
  }),
}));

const dbMocks = vi.hoisted(() => ({
  findTeacherIdByGoogleEmail: vi.fn(),
  sessionSecret: async () => "test-secret-not-for-production",
}));
vi.mock("@/lib/db", () => dbMocks);

const authMocks = vi.hoisted(() => ({ setSessionCookie: vi.fn() }));
vi.mock("@/lib/auth", () => authMocks);

vi.mock("@/lib/activity", () => ({ recordLogin: vi.fn() }));

const googleMocks = vi.hoisted(() => ({ exchangeGoogleCode: vi.fn() }));
vi.mock("@/lib/google-auth", () => googleMocks);

const { GET } = await import("./route");
const { readGoogleHandoff } = await import("@/lib/google-handoff");

function req(state = "s1"): Request {
  return new Request(`http://localhost/api/auth/google/callback?code=abc&state=${state}`);
}

describe("GET /api/auth/google/callback", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    jar.store.clear();
    jar.store.set("google_oauth_state", "s1");
    googleMocks.exchangeGoogleCode.mockResolvedValue({ sub: "g1", email: "x@example.com", name: "اسم" });
  });

  it("بريد بلا حساب: تحويل لـ/signup بتسليم موقّع صالح + athar_intro، بلا جلسة ولا إنشاء", async () => {
    dbMocks.findTeacherIdByGoogleEmail.mockResolvedValue(null);

    const res = await GET(req());

    expect(res.headers.get("location")).toBe("http://localhost/signup?google=1");
    expect(authMocks.setSessionCookie).not.toHaveBeenCalled();
    expect(jar.store.get("athar_intro")).toBe("1");
    expect(await readGoogleHandoff()).toEqual({ email: "x@example.com", name: "اسم" });
  });

  it("بريد له حساب: جلسة مباشرة وتحويل للرئيسية بلا تسليم", async () => {
    dbMocks.findTeacherIdByGoogleEmail.mockResolvedValue(5);

    const res = await GET(req());

    expect(authMocks.setSessionCookie).toHaveBeenCalledWith(5);
    expect(new URL(res.headers.get("location")!).pathname).toBe("/");
    expect(jar.store.has("google_handoff")).toBe(false);
  });

  it("رابط دعوة معلّم: بريد بلا حساب يرجع للتسجيل بالرمز نفسه، والكوكي يُمسح", async () => {
    jar.store.set("google_oauth_join", "deadbeef01");
    dbMocks.findTeacherIdByGoogleEmail.mockResolvedValue(null);

    const loc = new URL((await GET(req())).headers.get("location")!);

    expect(loc.pathname).toBe("/signup");
    expect(Object.fromEntries(loc.searchParams)).toEqual({ google: "1", join: "deadbeef01" });
    expect(jar.store.has("google_oauth_join")).toBe(false);
  });

  it("رابط دعوة معلّم: حساب قائم يذهب لصفحة الانضمام، والفشل يُبقي الرمز", async () => {
    jar.store.set("google_oauth_join", "deadbeef01");
    dbMocks.findTeacherIdByGoogleEmail.mockResolvedValue(5);
    expect((await GET(req())).headers.get("location")).toBe("http://localhost/join-halaqah?join=deadbeef01");

    jar.store.set("google_oauth_join", "deadbeef01");
    const failed = new URL((await GET(req("tampered"))).headers.get("location")!);
    expect(failed.pathname).toBe("/signup");
    expect(failed.searchParams.get("join")).toBe("deadbeef01");
    expect(failed.searchParams.get("googleError")).toBeTruthy();
  });

  it("كوكي رمز مشوّه يُهمَل ولا يدخل رابط التحويل", async () => {
    jar.store.set("google_oauth_join", "x&next=//evil");
    dbMocks.findTeacherIdByGoogleEmail.mockResolvedValue(5);
    expect(new URL((await GET(req())).headers.get("location")!).pathname).toBe("/");
  });

  it("state لا يطابق: رفض (CSRF) بلا أي تبادل مع جوجل", async () => {
    const res = await GET(req("tampered"));

    const loc = new URL(res.headers.get("location")!);
    expect(loc.pathname).toBe("/login");
    expect(loc.searchParams.get("googleError")).toBeTruthy();
    expect(googleMocks.exchangeGoogleCode).not.toHaveBeenCalled();
    expect(authMocks.setSessionCookie).not.toHaveBeenCalled();
  });
});
