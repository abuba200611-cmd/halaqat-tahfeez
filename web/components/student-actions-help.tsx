import { ButtonsHelp } from "./buttons-help";

/** شرح أزرار حساب الطالب بكلام بسيط — مصدر واحد لصفحة طلاب المعلّم وصفحة حلقة الجامع */
export const STUDENT_ACTIONS = {
  rating: { label: "النجوم", help: "تقييمك العام للطالب من ٥. اضغط على النجمة لتغييره." },
  rename: {
    label: "تعديل الاسم",
    help: "لتصحيح اسم الطالب إذا انكتب غلط. يتغير عند الطالب وولي الأمر أيضاً، وسجلاته تبقى كما هي.",
  },
  password: {
    label: "تغيير كلمة المرور",
    help: "إذا نسي الطالب كلمة مروره، اكتب له كلمة جديدة وأعطه إياها. تقدر تغيّر اسم المستخدم أيضاً.",
  },
  unlink: {
    label: "إلغاء دخول الطالب",
    help: "إذا دخل طالب باسم طالب آخر بالغلط: يخرج من هذا الاسم، وتقدر تنقل حسابه إلى اسمه الصحيح. اسمه وسجلاته تبقى في الحلقة.",
  },
  parent: { label: "دعوة ولي الأمر", help: "رابط ترسله لولي الأمر، فيفتح حسابه ويتابع حفظ ابنه وحضوره." },
  oldApp: {
    label: "ربط التطبيق القديم",
    help: "للطلاب الذين كانوا يسجّلون أورادهم في التطبيق السابق: يجلب بياناتهم منه. الطالب الجديد لا يحتاجه.",
  },
} as const;

export type StudentActionKey = keyof typeof STUDENT_ACTIONS;

/** يشرح الأزرار الظاهرة لهذا المستخدم فقط */
export function StudentActionsHelp({ actions }: { actions: readonly StudentActionKey[] }) {
  return <ButtonsHelp items={actions.map((key) => STUDENT_ACTIONS[key])} />;
}
