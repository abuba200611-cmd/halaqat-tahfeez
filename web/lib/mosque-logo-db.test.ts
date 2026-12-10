import { beforeEach, describe, expect, it, vi } from "vitest";

const sqlMock = vi.fn();
vi.mock("./db", () => ({ db: vi.fn(() => ({ sql: sqlMock })) }));

import {
  copyRequestLogoToMosque,
  readMosqueLogo,
  readMosqueLogoVersion,
  removeMosqueLogo,
  saveMosqueLogo,
  saveRequestLogo,
} from "./mosque-logo-db";

const IMAGE = { bytes: Buffer.from("webp"), mime: "image/webp" as const, sizeBytes: 4, width: 8, height: 8 };
const missingColumn = () => Promise.reject(new Error('column "logo_bytes" does not exist'));

describe("شعار الجامع — مقاومة غياب الأعمدة", () => {
  beforeEach(() => {
    sqlMock.mockReset();
  });

  it("القراءة: ترجع البايتات والنسخة عند وجود شعار", async () => {
    sqlMock.mockResolvedValue([{ logo_bytes: new Uint8Array([1, 2, 3]), logo_updated_at: "2026-12-10T00:00:00Z" }]);
    const logo = await readMosqueLogo(1);
    expect(logo?.mime).toBe("image/webp");
    expect(logo?.bytes.length).toBe(3);
    expect(logo?.version).toBe(Date.parse("2026-12-10T00:00:00Z"));
  });

  it("القراءة: null عند غياب الأعمدة أو عدم وجود شعار", async () => {
    sqlMock.mockImplementation(missingColumn);
    expect(await readMosqueLogo(1)).toBeNull();
    expect(await readMosqueLogoVersion(1)).toBeNull();
    sqlMock.mockReset();
    sqlMock.mockResolvedValue([]);
    expect(await readMosqueLogo(1)).toBeNull();
    expect(await readMosqueLogoVersion(1)).toBeNull();
  });

  it("النسخة: رقم عند وجود شعار", async () => {
    sqlMock.mockResolvedValue([{ logo_updated_at: "2026-12-10T00:00:00Z" }]);
    expect(await readMosqueLogoVersion(1)).toBe(Date.parse("2026-12-10T00:00:00Z"));
  });

  it("الحفظ: true عند النجاح، false (لا رمي) عند غياب الأعمدة أو جامع غير موجود", async () => {
    sqlMock.mockResolvedValue([{ id: 1 }]);
    expect(await saveMosqueLogo(1, IMAGE)).toBe(true);
    sqlMock.mockResolvedValue([]);
    expect(await saveMosqueLogo(1, IMAGE)).toBe(false);
    sqlMock.mockImplementation(missingColumn);
    expect(await saveMosqueLogo(1, IMAGE)).toBe(false);
  });

  it("الإزالة: false عند فشل القاعدة", async () => {
    sqlMock.mockResolvedValue([]);
    expect(await removeMosqueLogo(1)).toBe(true);
    sqlMock.mockImplementation(missingColumn);
    expect(await removeMosqueLogo(1)).toBe(false);
  });

  it("شعار الطلب: الحفظ والنسخ للجامع لا يرميان عند غياب الأعمدة", async () => {
    sqlMock.mockImplementation(missingColumn);
    expect(await saveRequestLogo(5, IMAGE)).toBe(false);
    expect(await copyRequestLogoToMosque(5, 9)).toBe(false);
  });

  it("النسخ للجامع: true فقط إن كان للطلب شعار", async () => {
    sqlMock.mockResolvedValue([{ id: 9 }]);
    expect(await copyRequestLogoToMosque(5, 9)).toBe(true);
    sqlMock.mockResolvedValue([]);
    expect(await copyRequestLogoToMosque(5, 9)).toBe(false);
  });
});
