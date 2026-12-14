import { normalizeText } from "./student-import";

/*
  007 — مطابقة الاسم كلمة كلمة (نقي بلا قاعدة بيانات، يُختبر مباشرة).
  قواعد حتمية لا نسبة تشابه (research.md §R3): نسب الشخص نفسه والإخوة المختلفين تتداخل
  فأي عتبة تخطئ في الاتجاهين. `normalizeText` يُستعمل كما هو دون تعديل (كشف تكرار الاستيراد يبقى).
*/

/** بوادئ تُضمّ إلى الكلمة التي تليها (بعد التطبيع: «أبو» ⇒ «ابو») — ثابت قابل للتوسيع */
export const COMPOUND_PREFIXES: readonly string[] = ["عبد", "ابو", "ام"];

const PREFIXES = new Set(COMPOUND_PREFIXES);

/** أقصر طول للكلمة الأولى يُسمح معه بفرق حرف واحد */
const MIN_FUZZY_LENGTH = 3;

export type NameVerdict = "exact" | "fuzzy-first" | "no";

/** كلمات الاسم بعد التطبيع، مع ضمّ «عبد/ابو/ام» إلى ما بعدها: «عبد الله» = «عبدالله» */
export function nameTokens(name: string): string[] {
  const words = normalizeText(name).split(" ").filter(Boolean);
  const out: string[] = [];
  for (let i = 0; i < words.length; i += 1) {
    let word = words[i];
    let last = word;
    // سلسلة مركّبات متتالية («ام عبد الله») تُضمّ كلها
    while (PREFIXES.has(last) && i + 1 < words.length) {
      i += 1;
      last = words[i];
      word += last;
    }
    out.push(word);
  }
  return out;
}

/** هل المسافة بين الكلمتين (إدراج/حذف/استبدال حرف) ≤ 1؟ خطّي بلا مكتبة */
export function editDistanceAtMostOne(a: string, b: string): boolean {
  if (a === b) return true;
  if (Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  while (i < a.length && i < b.length && a[i] === b[i]) i += 1;
  if (a.length === b.length) return a.slice(i + 1) === b.slice(i + 1); // استبدال
  const [shorter, longer] = a.length < b.length ? [a, b] : [b, a];
  return shorter.slice(i) === longer.slice(i + 1); // إدراج/حذف
}

/**
 * الكلمة الأولى: تطابق تام ⇒ exact؛ أو فرق حرف مع سنة مكتوبة متساوية في الطرفين وطول ≥ 3 ⇒ fuzzy-first.
 * بقية الكلمات: كلمات الأقصر ⊆ كلمات الأطول (تطابق تام، الترتيب لا يهم؛ عند تساوي العدد تتساوى المجموعتان).
 */
export function compareNames(input: readonly string[], record: readonly string[], yearsAgree: boolean): NameVerdict {
  if (input.length === 0 || record.length === 0) return "no";

  let verdict: NameVerdict;
  if (input[0] === record[0]) verdict = "exact";
  else if (
    yearsAgree &&
    Math.min(input[0].length, record[0].length) >= MIN_FUZZY_LENGTH &&
    editDistanceAtMostOne(input[0], record[0])
  ) {
    verdict = "fuzzy-first";
  } else return "no";

  const restInput = input.slice(1);
  const restRecord = record.slice(1);
  const [shorter, longer] = restInput.length <= restRecord.length ? [restInput, restRecord] : [restRecord, restInput];
  const pool = [...longer];
  for (const word of shorter) {
    const at = pool.indexOf(word);
    if (at === -1) return "no";
    pool.splice(at, 1);
  }
  return verdict;
}
