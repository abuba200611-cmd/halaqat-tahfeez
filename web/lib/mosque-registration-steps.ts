import { parseMosqueRegistrationBody, type MosqueRegistrationInput } from "./mosque-registration";

/*
  خطوات معالج «تسجيل جامع» — منطق نقي بلا واجهة. يعيد استخدام parseMosqueRegistrationBody
  نفسها (لا قواعد تحقق ثانية)، فيُفحص كل حقل بنفس رسائل الخادم. الحقول مرتّبة هنا بترتيب
  فحص الدالة الأصلية، فأول خطأ تُرجعه يقع دائماً في أبكر خطوة غير صالحة.
*/

export type WizardField = keyof MosqueRegistrationInput | "confirmPassword";
export type WizardForm = Record<WizardField, string>;

export const WIZARD_STEPS = [
  { id: "mosque", title: "بيانات الجامع", fields: ["mosqueName", "city"] },
  { id: "applicant", title: "مقدّم الطلب", fields: ["applicantName", "phone", "email"] },
  { id: "account", title: "حساب الدخول", fields: ["username", "password", "confirmPassword"] },
  { id: "review", title: "المراجعة والإرسال", fields: [] },
] as const satisfies readonly { id: string; title: string; fields: readonly WizardField[] }[];

export const LAST_STEP = WIZARD_STEPS.length - 1;

/** اسم حقل الخادم ("confirm") ← اسم حقل النموذج */
function formField(field: string): WizardField {
  return (field === "confirm" ? "confirmPassword" : field) as WizardField;
}

/** رقم الخطوة التي تحوي الحقل (أو الأخيرة لحقل غير معروف كالموافقة) */
export function stepOfField(field: string): number {
  const name = formField(field);
  const index = WIZARD_STEPS.findIndex((s) => (s.fields as readonly string[]).includes(name));
  return index === -1 ? LAST_STEP : index;
}

export type StepCheck = { ok: true } | { ok: false; error: string; field: WizardField };

/** يتحقق من حقول خطوة واحدة؛ خطأ في خطوة لاحقة لا يمنع الانتقال */
export function validateStep(form: WizardForm, step: number): StepCheck {
  const checked = parseMosqueRegistrationBody(form);
  if (checked.ok) return { ok: true };
  const field = formField(checked.field);
  if (stepOfField(field) <= step && step < LAST_STEP) return { ok: false, error: checked.error, field };
  // الخطوة الأخيرة: كل الحقول تُفحص ويُعاد أول خطأ أينما كان
  if (step === LAST_STEP) return { ok: false, error: checked.error, field };
  return { ok: true };
}
