/**
 * اسم الجامع للعرض مع كلمة «جامع» قبله — بلا تكرار لو الاسم المخزّن يبدأ
 * أصلاً بـ«جامع» أو «مسجد» (المديرون يكتبون الاسم بالطريقتين: «السلام» و«جامع أبو أحمد»).
 */
const PREFIX = /^\s*(ال)?(جامع|مسجد)(\s|$)/;

export function mosqueLabel(name: string | null | undefined): string {
  const n = (name ?? "").trim();
  if (!n) return "الجامع";
  return PREFIX.test(n) ? n : `جامع ${n}`;
}
