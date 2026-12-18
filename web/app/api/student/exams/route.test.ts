import { beforeEach, describe, expect, it, vi } from "vitest";

const authMocks = vi.hoisted(() => ({
  currentStudent: vi.fn(),
  studentUnauthorized: vi.fn(() => Response.json({ error: "x" }, { status: 401 })),
}));
vi.mock("@/lib/auth", () => authMocks);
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

const { GET } = await import("./route");

describe("GET /api/student/exams — بوابة ميزة الاختبارات", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    authMocks.currentStudent.mockResolvedValue({ id: "s1", teacherId: 3 });
    feesMocks.getMosqueIdForHalaqah.mockResolvedValue(5);
    mosqueMocks.isFeatureEnabled.mockResolvedValue(true);
    examsMocks.listPublishedResultsForStudent.mockResolvedValue([]);
    halaqahMocks.resolveHalaqahFeature.mockResolvedValue(true);
    halaqahMocks.listPublishedHalaqahResultsForStudent.mockResolvedValue([{ id: 1, typeName: "اختبار جزء" }]);
  });

  it("الميزة مفعّلة: 200", async () => {
    expect((await GET()).status).toBe(200);
    expect(mosqueMocks.isFeatureEnabled).toHaveBeenCalledWith(5, "exams");
  });

  it("الميزة معطّلة: 404 ولا استعلام نتائج", async () => {
    mosqueMocks.isFeatureEnabled.mockResolvedValue(false);
    expect((await GET()).status).toBe(404);
    expect(examsMocks.listPublishedResultsForStudent).not.toHaveBeenCalled();
  });

  it("حلقة بلا جامع والميزة معطّلة: 404 ولا استعلام", async () => {
    feesMocks.getMosqueIdForHalaqah.mockResolvedValue(null);
    halaqahMocks.resolveHalaqahFeature.mockResolvedValue(false);
    expect((await GET()).status).toBe(404);
    expect(halaqahMocks.listPublishedHalaqahResultsForStudent).not.toHaveBeenCalled();
    expect(examsMocks.listPublishedResultsForStudent).not.toHaveBeenCalled();
  });

  it("حلقة مستقلة والميزة مفعّلة: المنشورة من جداول الحلقة بمعرّفات الجلسة، لا جداول الجامع", async () => {
    feesMocks.getMosqueIdForHalaqah.mockResolvedValue(null);
    const res = await GET();
    expect(res.status).toBe(200);
    expect(halaqahMocks.resolveHalaqahFeature).toHaveBeenCalledWith(3, "exams");
    expect(halaqahMocks.listPublishedHalaqahResultsForStudent).toHaveBeenCalledWith(3, "s1");
    expect(examsMocks.listPublishedResultsForStudent).not.toHaveBeenCalled();
    expect(mosqueMocks.isFeatureEnabled).not.toHaveBeenCalled();
    expect(((await res.json()) as { results: unknown[] }).results).toHaveLength(1);
  });
});
