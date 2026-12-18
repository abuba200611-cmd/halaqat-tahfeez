import { beforeEach, describe, expect, it, vi } from "vitest";

const parentAuthMocks = vi.hoisted(() => ({
  currentParent: vi.fn(),
  parentUnauthorized: vi.fn(() => Response.json({ error: "x" }, { status: 401 })),
}));
vi.mock("@/lib/parent-auth", () => parentAuthMocks);
vi.mock("@/lib/parent-db", () => ({ getParentChild: vi.fn() }));
const examsMocks = vi.hoisted(() => ({ listPublishedResultsForStudent: vi.fn() }));
vi.mock("@/lib/mosque/exams-db", () => examsMocks);
const mosqueMocks = vi.hoisted(() => ({ isFeatureEnabled: vi.fn() }));
vi.mock("@/lib/mosque/db", () => mosqueMocks);
const halaqahMocks = vi.hoisted(() => ({ resolveHalaqahFeature: vi.fn(), listPublishedHalaqahResultsForStudent: vi.fn() }));
vi.mock("@/lib/halaqah-access-db", () => ({ resolveHalaqahFeature: halaqahMocks.resolveHalaqahFeature }));
vi.mock("@/lib/halaqah-exams-db", () => ({
  HALAQAH_EXAMS_FEATURE: "exams",
  listPublishedHalaqahResultsForStudent: halaqahMocks.listPublishedHalaqahResultsForStudent,
}));
const feesMocks = vi.hoisted(() => ({ getMosqueIdForHalaqah: vi.fn() }));
vi.mock("@/lib/fees-db", () => feesMocks);

const { getParentChild } = await import("@/lib/parent-db");
const { GET } = await import("./route");

const req = () => new Request("http://localhost/api/parent/exams?halaqah=3&student=s1");

describe("GET /api/parent/exams — بوابة ميزة الاختبارات", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    parentAuthMocks.currentParent.mockResolvedValue({ id: 1 });
    vi.mocked(getParentChild).mockResolvedValue({ halaqahId: 3, studentId: "s1" } as never);
    feesMocks.getMosqueIdForHalaqah.mockResolvedValue(5);
    mosqueMocks.isFeatureEnabled.mockResolvedValue(true);
    examsMocks.listPublishedResultsForStudent.mockResolvedValue([]);
    halaqahMocks.resolveHalaqahFeature.mockResolvedValue(true);
    halaqahMocks.listPublishedHalaqahResultsForStudent.mockResolvedValue([{ id: 1, typeName: "اختبار جزء" }]);
  });

  it("الميزة مفعّلة: 200", async () => {
    expect((await GET(req())).status).toBe(200);
  });

  it("الميزة معطّلة: 404 ولا استعلام نتائج", async () => {
    mosqueMocks.isFeatureEnabled.mockResolvedValue(false);
    expect((await GET(req())).status).toBe(404);
    expect(examsMocks.listPublishedResultsForStudent).not.toHaveBeenCalled();
  });

  it("حلقة بلا جامع والميزة معطّلة: 404 ولا استعلام", async () => {
    feesMocks.getMosqueIdForHalaqah.mockResolvedValue(null);
    halaqahMocks.resolveHalaqahFeature.mockResolvedValue(false);
    expect((await GET(req())).status).toBe(404);
    expect(halaqahMocks.listPublishedHalaqahResultsForStudent).not.toHaveBeenCalled();
  });

  it("حلقة مستقلة والميزة مفعّلة: المنشورة فقط من جداول الحلقة للابن المرتبط", async () => {
    feesMocks.getMosqueIdForHalaqah.mockResolvedValue(null);
    const res = await GET(req());
    expect(res.status).toBe(200);
    expect(halaqahMocks.listPublishedHalaqahResultsForStudent).toHaveBeenCalledWith(3, "s1");
    expect(examsMocks.listPublishedResultsForStudent).not.toHaveBeenCalled();
  });

  it("طالب غير مرتبط بالولي: 404 ولا استعلام", async () => {
    vi.mocked(getParentChild).mockResolvedValue(null as never);
    feesMocks.getMosqueIdForHalaqah.mockResolvedValue(null);
    expect((await GET(req())).status).toBe(404);
    expect(halaqahMocks.listPublishedHalaqahResultsForStudent).not.toHaveBeenCalled();
  });
});
