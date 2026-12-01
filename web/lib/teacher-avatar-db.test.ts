import { beforeEach, describe, expect, it, vi } from "vitest";

const sqlMock = vi.fn();
vi.mock("./db", () => ({ db: vi.fn(() => ({ sql: sqlMock })) }));

import { readTeacherAvatar, saveTeacherAvatar } from "./teacher-avatar-db";

describe("صورة المعلّم — مقاومة غياب العمود", () => {
  beforeEach(() => {
    sqlMock.mockReset();
  });

  it("القراءة: ترجع الرابط عند وجوده", async () => {
    sqlMock.mockResolvedValue([{ avatar_url: "https://lh3.googleusercontent.com/a" }]);
    expect(await readTeacherAvatar(1)).toBe("https://lh3.googleusercontent.com/a");
  });

  it("القراءة: null عند غياب العمود (خطأ قاعدة) أو القيمة الفارغة", async () => {
    sqlMock.mockImplementation(() => Promise.reject(new Error('column "avatar_url" does not exist')));
    expect(await readTeacherAvatar(1)).toBeNull();
    sqlMock.mockResolvedValue([{ avatar_url: null }]);
    expect(await readTeacherAvatar(1)).toBeNull();
    sqlMock.mockResolvedValue([]);
    expect(await readTeacherAvatar(1)).toBeNull();
  });

  it("الكتابة: لا ترمي عند غياب العمود", async () => {
    sqlMock.mockImplementation(() => Promise.reject(new Error('column "avatar_url" does not exist')));
    expect(await saveTeacherAvatar(1, "https://lh3.googleusercontent.com/a")).toBeUndefined();
    expect(sqlMock).toHaveBeenCalledTimes(1);
  });

  it("الكتابة: لا استعلام عند null", async () => {
    await saveTeacherAvatar(1, null);
    expect(sqlMock).not.toHaveBeenCalled();
  });
});
