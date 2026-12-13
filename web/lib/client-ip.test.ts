import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const { clientIp } = await import("./client-ip");

const req = (headers: Record<string, string>) => new Request("http://localhost/", { headers });

describe("clientIp", () => {
  it("يفضّل x-vercel-forwarded-for (أول عنوان) على غيره", () => {
    expect(
      clientIp(req({ "x-vercel-forwarded-for": "1.1.1.1, 2.2.2.2", "x-real-ip": "3.3.3.3", "x-forwarded-for": "9.9.9.9" })),
    ).toBe("1.1.1.1");
  });
  it("ثم x-real-ip قبل x-forwarded-for", () => {
    expect(clientIp(req({ "x-real-ip": "3.3.3.3", "x-forwarded-for": "9.9.9.9" }))).toBe("3.3.3.3");
  });
  it("ثم أول عنوان بـx-forwarded-for", () => {
    expect(clientIp(req({ "x-forwarded-for": " 9.9.9.9 , 8.8.8.8" }))).toBe("9.9.9.9");
  });
  it("بلا ترويسات: unknown", () => {
    expect(clientIp(req({}))).toBe("unknown");
  });
});
