import { describe, expect, it } from "vitest";
import { LAST_STEP, stepOfField, validateStep, WIZARD_STEPS, type WizardForm } from "./mosque-registration-steps";
import { checkLogoFile, LOGO_MAX_BYTES } from "./mosque-logo";

const GOOD: WizardForm = {
  mosqueName: "جامع النور",
  city: "",
  applicantName: "أحمد",
  phone: "+966501234567",
  email: "a@b.co",
  username: "noor",
  password: "secret123",
  confirmPassword: "secret123",
};

describe("خطوات معالج تسجيل الجامع", () => {
  it("أربع خطوات والأخيرة للمراجعة بلا حقول", () => {
    expect(WIZARD_STEPS).toHaveLength(4);
    expect(LAST_STEP).toBe(3);
    expect(WIZARD_STEPS[LAST_STEP].fields).toHaveLength(0);
  });

  it("stepOfField يربط كل حقل بخطوته (confirm = تأكيد كلمة المرور)", () => {
    expect(stepOfField("mosqueName")).toBe(0);
    expect(stepOfField("phone")).toBe(1);
    expect(stepOfField("confirm")).toBe(2);
    expect(stepOfField("privacyConsent")).toBe(LAST_STEP);
  });

  it("نموذج سليم يمرّ في كل الخطوات", () => {
    for (let s = 0; s <= LAST_STEP; s++) expect(validateStep(GOOD, s).ok).toBe(true);
  });

  it("خطأ في خطوة لاحقة لا يمنع الخطوة الحالية", () => {
    const form = { ...GOOD, phone: "12" };
    expect(validateStep(form, 0).ok).toBe(true);
    const r = validateStep(form, 1);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.field).toBe("phone");
  });

  it("تأكيد كلمة المرور غير المطابق يُنسب لخطوة الحساب بحقل confirmPassword", () => {
    const r = validateStep({ ...GOOD, confirmPassword: "x" }, 2);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.field).toBe("confirmPassword");
  });

  it("المراجعة تعيد أول خطأ أينما كان", () => {
    const r = validateStep({ ...GOOD, mosqueName: "", email: "bad" }, LAST_STEP);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.field).toBe("mosqueName");
  });

  it("اسم الجامع الفارغ يمنع الخطوة الأولى", () => {
    const r = validateStep({ ...GOOD, mosqueName: " " }, 0);
    expect(r.ok).toBe(false);
  });
});

describe("فحص ملف الشعار بالعميل", () => {
  it("يقبل PNG/JPG/WebP ضمن الحجم", () => {
    for (const type of ["image/png", "image/jpeg", "image/webp"]) expect(checkLogoFile({ type, size: 1000 })).toBeNull();
  });
  it("يرفض SVG/GIF والملفات الكبيرة", () => {
    expect(checkLogoFile({ type: "image/svg+xml", size: 10 })).toMatch(/غير مدعومة/);
    expect(checkLogoFile({ type: "image/gif", size: 10 })).toMatch(/غير مدعومة/);
    expect(checkLogoFile({ type: "image/png", size: LOGO_MAX_BYTES + 1 })).toMatch(/٥ ميغابايت/);
  });
});
