import type { MatchInput } from "./invite-match-input";
import { COMPOUND_PREFIXES, compareNames } from "./invite-match-name";

/*
  007 — قرار ربط الطالب المسجِّل بسجله المستورد (نقي بلا قاعدة بيانات، يُختبر مباشرة).
  المرساة: جوال السجل إن وُجد، وإلا سنة ميلاده؛ سجل بالاسم وحده لا يطابق أبداً (FR-002).
  عدد المطابقين 1 ⇒ ربط، ≥ 2 ⇒ التباس، 0 ⇒ لا تطابق. لا يعرف الموقوف ولا الرموز (D2/D3).
*/

/** حدود المحاولات (قرار المالك D6) — ثوابت مسمّاة قابلة للتعديل */
export const INVITE_MATCH_LIMITS = { perIp: 30, perHalaqah: 60, windowMinutes: 60 } as const;

export { COMPOUND_PREFIXES };

export type MatchCandidate = {
  studentId: string;
  /** لإشعار المعلّم فقط — لا يُرجَع للعميل */
  displayName: string;
  nameTokens: string[];
  /** مفاتيح جوال الطالب وولي أمره، 0–2، بلا فارغ */
  phoneKeys: string[];
  birthYear: number | null;
};

/** ما يُكتب في ملف السجل (null = لا كتابة) — يتحقق SQL بدوره أن الخانة فارغة */
export type ContactPlan = { phone: string | null; parentPhone: string | null; birthYear: number | null };

export type MatchOutcome =
  | { kind: "linked"; studentId: string; displayName: string; contactPlan: ContactPlan }
  | { kind: "ambiguous"; count: number }
  | { kind: "none"; nearMiss: boolean };

/**
 * خطة حفظ الجوال والسنة: الجوال الإلزامي في `phone` أو `parentPhone` بحسب `phoneOwner`،
 * والثاني في الخانة الأخرى، والسنة في `birthYear`. لا حفظ لرقم يطابق (بالمفتاح) قيمة موجودة،
 * ولا لسنة وُجدت في السجل.
 */
export function planContactSave(input: MatchInput, candidate: MatchCandidate): ContactPlan {
  const known = new Set(candidate.phoneKeys);
  const primary = known.has(input.phoneKey) ? null : input.phoneDigits;
  const second =
    input.secondPhoneDigits !== null && input.secondPhoneKey !== null && !known.has(input.secondPhoneKey)
      ? input.secondPhoneDigits
      : null;
  const studentOwned = input.phoneOwner === "student";
  return {
    phone: studentOwned ? primary : second,
    parentPhone: studentOwned ? second : primary,
    birthYear: input.birthYear !== null && candidate.birthYear === null ? input.birthYear : null,
  };
}

export function matchImportedStudent(input: MatchInput, candidates: readonly MatchCandidate[]): MatchOutcome {
  const matched: MatchCandidate[] = [];
  let nearMiss = false;

  for (const candidate of candidates) {
    const phoneAnchored = candidate.phoneKeys.length > 0;
    // بلا جوال وبلا سنة (اسم فقط): لا مرساة ⇒ لا يطابق ولا يُحتسب شبه تطابق
    if (!phoneAnchored && candidate.birthYear === null) continue;

    const yearBoth = input.birthYear !== null && candidate.birthYear !== null;
    const yearsAgree = yearBoth && input.birthYear === candidate.birthYear;
    const nameOk = compareNames(input.nameTokens, candidate.nameTokens, yearsAgree) !== "no";

    let anchorOk: boolean;
    if (phoneAnchored) {
      anchorOk = candidate.phoneKeys.includes(input.phoneKey);
      if (anchorOk && input.secondPhoneKey !== null) {
        // الثاني يُهمَل إن لم يبقَ للسجل جوال غير المستعمل؛ وإلا وجب أن يساويه
        const remaining = candidate.phoneKeys.filter((key) => key !== input.phoneKey);
        if (remaining.length > 0 && !remaining.includes(input.secondPhoneKey)) anchorOk = false;
      }
      if (anchorOk && yearBoth && !yearsAgree) anchorOk = false;
    } else {
      // مرساة السنة: سنة مكتوبة مساوية؛ لا يُقارَن الجوال المكتوب
      anchorOk = yearsAgree;
    }

    if (nameOk && anchorOk) {
      matched.push(candidate);
      continue;
    }

    const phoneHit =
      candidate.phoneKeys.includes(input.phoneKey) ||
      (input.secondPhoneKey !== null && candidate.phoneKeys.includes(input.secondPhoneKey));
    if (nameOk || phoneHit) nearMiss = true;
  }

  if (matched.length === 1) {
    const [only] = matched;
    return {
      kind: "linked",
      studentId: only.studentId,
      displayName: only.displayName,
      contactPlan: planContactSave(input, only),
    };
  }
  if (matched.length >= 2) return { kind: "ambiguous", count: matched.length };
  return { kind: "none", nearMiss };
}

/** علم التعطيل الطارئ: `INVITE_MATCH_DISABLED=1` يعيد السلوك القديم دون نشر */
export function isInviteMatchEnabled(env: { INVITE_MATCH_DISABLED?: string }): boolean {
  return env.INVITE_MATCH_DISABLED !== "1";
}
