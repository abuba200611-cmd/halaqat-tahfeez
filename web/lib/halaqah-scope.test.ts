import { describe, expect, it } from "vitest";
import { getAnyFeature } from "@/lib/mosque/features";
import { featureSource, permissionScoped, roleLabelAr } from "./halaqah-scope";

const STANDALONE = { mosqueId: null, standaloneOrigin: false };
const JOINED_AFTER_STANDALONE = { mosqueId: 7, standaloneOrigin: true };
const MOSQUE_NATIVE = { mosqueId: 7, standaloneOrigin: false };

function feature(key: string) {
  const found = getAnyFeature(key);
  if (!found) throw new Error(`ميزة غير موجودة: ${key}`);
  return found;
}

describe("نطاق الحلقة (permissionScoped)", () => {
  it("المستقلة والتي بدأت مستقلة تمرّ على الصلاحيات الفردية، وحلقة الجامع الأصلية لا", () => {
    expect(permissionScoped(STANDALONE)).toBe(true);
    expect(permissionScoped(JOINED_AFTER_STANDALONE)).toBe(true);
    expect(permissionScoped(MOSQUE_NATIVE)).toBe(false);
  });
});

describe("مصدر حالة الميزة (featureSource)", () => {
  it("حلقة مستقلة: الجاهزة من halaqah_features، و«قريباً» والمؤجَّلة وللجامع فقط مغلقة", () => {
    expect(featureSource(STANDALONE, feature("discipline"))).toBe("halaqah");
    expect(featureSource(STANDALONE, feature("registration"))).toBe("halaqah");
    expect(featureSource(STANDALONE, feature("badges"))).toBe("off");
    expect(featureSource(STANDALONE, feature("messaging"))).toBe("off");
    expect(featureSource(STANDALONE, feature("fees"))).toBe("off");
  });

  it("حلقة جامع (أصلية أو بدأت مستقلة): الجامع يتولّى كما هو اليوم (FR-047)", () => {
    for (const row of [MOSQUE_NATIVE, JOINED_AFTER_STANDALONE]) {
      expect(featureSource(row, feature("discipline"))).toBe("mosque");
      expect(featureSource(row, feature("fees"))).toBe("mosque");
      expect(featureSource(row, feature("badges"))).toBe("mosque");
    }
  });

  it("ميزات gate: standalone_only لا تُحجب في حلقات الجوامع (juz_progress، reports)", () => {
    for (const key of ["juz_progress", "reports"]) {
      expect(feature(key).standalone.gate).toBe("standalone_only");
      expect(featureSource(MOSQUE_NATIVE, feature(key))).toBe("always");
      expect(featureSource(STANDALONE, feature(key))).toBe("halaqah");
    }
  });

  it("الفارس (نطاق مستقلة فقط): يعمل لكل حلقة ذات صلاحيات فردية ويُغلق لحلقة الجامع الأصلية", () => {
    const knights = feature("knights");
    expect(knights.scope).toBe("standalone");
    expect(featureSource(STANDALONE, knights)).toBe("halaqah");
    expect(featureSource(JOINED_AFTER_STANDALONE, knights)).toBe("halaqah");
    expect(featureSource(MOSQUE_NATIVE, knights)).toBe("off");
  });
});

describe("تسمية الأدوار (roleLabelAr)", () => {
  it("الحلقة ذات الصلاحيات الفردية: مشرف / معلّم", () => {
    expect(roleLabelAr("supervisor", true)).toBe("مشرف");
    expect(roleLabelAr("assistant", true)).toBe("معلّم");
    expect(roleLabelAr("supervisor", true, true)).toBe("المشرفون");
    expect(roleLabelAr("assistant", true, true)).toBe("المعلّمون");
  });

  it("حلقة الجامع الأصلية تحتفظ بتسمياتها الحالية", () => {
    expect(roleLabelAr("supervisor", false)).toBe("معلّم");
    expect(roleLabelAr("assistant", false)).toBe("معلّم مساعد");
  });

  it("لا «مساعد» في تسميات الحلقة ذات الصلاحيات الفردية", () => {
    for (const plural of [false, true]) {
      expect(roleLabelAr("assistant", true, plural)).not.toContain("مساعد");
      expect(roleLabelAr("supervisor", true, plural)).not.toContain("مساعد");
    }
  });
});
