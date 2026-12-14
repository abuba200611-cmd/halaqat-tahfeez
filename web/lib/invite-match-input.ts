import { parseBirthYear } from "./enrollment";
import { nameTokens } from "./invite-match-name";
import { cleanPhone, phoneKey } from "./student-import";

/*
  007 — تحويل مدخلات الجسم/النموذج إلى MatchInput مُتحقَّق (نقي بلا قاعدة بيانات).
  رسائل الخطأ عربية عامة: لا تذكر سجلات ولا مطابقة (FR-013).
*/

export type MatchInput = {
  /** آخر ≤ 9 أرقام من الجوال الإلزامي */
  phoneKey: string;
  /** الرقم المنظَّف (أرقام فقط) — يُحفظ في ملف الطالب عند اللزوم */
  phoneDigits: string;
  /** جواب «رقمك أم رقم ولي أمرك؟» (إلزامي) — يحدّد الخانة */
  phoneOwner: "student" | "parent";
  secondPhoneDigits: string | null;
  /** ^[a-z0-9._-]{3,40}$ — فارغ إن لم يرد في المدخلات (المستدعي يستعمل parseUsername) */
  username: string;
  secondPhoneKey: string | null;
  birthYear: number | null;
  /** ≥ 1 */
  nameTokens: string[];
};

export type RawMatchInput = {
  studentName: unknown;
  phone: unknown;
  phoneOwner: unknown;
  username?: unknown;
  secondPhone?: unknown;
  birthYear?: unknown;
};

const ERROR_PHONE = "أدخل رقم جوال صحيح";
const ERROR_OWNER = "حدّد: هل هذا رقمك أم رقم ولي أمرك؟";
const ERROR_YEAR = "سنة الميلاد غير صحيحة";
const ERROR_NAME = "اكتب اسمك";
const ERROR_USERNAME = "اسم المستخدم: ٣ إلى ٤٠ خانة من الأحرف الإنجليزية الصغيرة والأرقام و . _ -";

const USERNAME_PATTERN = /^[a-z0-9._-]{3,40}$/;

/** أرقام عربية/فارسية ⇒ لاتينية (دون حذف أي محرف آخر) */
function latinDigits(value: string): string {
  return value
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0));
}

/**
 * اسم المستخدم: أرقام عربية ⇒ لاتينية، ثم يُصغَّر (قاعدة مسار المشرف نفسها)، ثم `^[a-z0-9._-]{3,40}$`.
 * `strictCase` لمسار tasjeel: لا تحويل إطلاقاً (مفتاح مطابقة ملخّصاته عندهم)، فالحرف الكبير أو الرقم العربي خطأ.
 */
export function parseUsername(
  raw: unknown,
  options?: { strictCase?: boolean },
): { ok: true; username: string } | { ok: false; error: string } {
  if (typeof raw !== "string") return { ok: false, error: ERROR_USERNAME };
  const value = options?.strictCase ? raw : latinDigits(raw.trim()).toLowerCase();
  if (!USERNAME_PATTERN.test(value)) return { ok: false, error: ERROR_USERNAME };
  return { ok: true, username: value };
}

function parsePhoneField(raw: unknown): { digits: string } | { error: string } {
  if (typeof raw !== "string") return { error: ERROR_PHONE };
  const cleaned = cleanPhone(raw.trim());
  if ("error" in cleaned || cleaned.value === "") return { error: ERROR_PHONE };
  return { digits: cleaned.value };
}

export function parseMatchInput(
  raw: RawMatchInput,
  currentYear: number,
): { ok: true; input: MatchInput } | { ok: false; error: string } {
  const phone = parsePhoneField(raw.phone);
  if ("error" in phone) return { ok: false, error: phone.error };

  if (raw.phoneOwner !== "student" && raw.phoneOwner !== "parent") return { ok: false, error: ERROR_OWNER };

  let secondPhoneDigits: string | null = null;
  let secondPhoneKey: string | null = null;
  const secondRaw = raw.secondPhone;
  if (secondRaw !== undefined && secondRaw !== null && !(typeof secondRaw === "string" && secondRaw.trim() === "")) {
    const second = parsePhoneField(secondRaw);
    if ("error" in second) return { ok: false, error: second.error };
    // المطابق للأول لا يضيف شيئاً
    if (phoneKey(second.digits) !== phoneKey(phone.digits)) {
      secondPhoneDigits = second.digits;
      secondPhoneKey = phoneKey(second.digits);
    }
  }

  let birthYear: number | null = null;
  if (raw.birthYear !== undefined && raw.birthYear !== null) {
    const yearRaw = typeof raw.birthYear === "string" ? latinDigits(raw.birthYear.trim()) : raw.birthYear;
    const parsed = parseBirthYear(yearRaw, currentYear);
    if (parsed === "invalid") return { ok: false, error: ERROR_YEAR };
    birthYear = parsed;
  }

  if (typeof raw.studentName !== "string") return { ok: false, error: ERROR_NAME };
  const tokens = nameTokens(raw.studentName);
  if (tokens.length === 0) return { ok: false, error: ERROR_NAME };

  let username = "";
  if (raw.username !== undefined) {
    const parsed = parseUsername(raw.username);
    if (!parsed.ok) return { ok: false, error: parsed.error };
    username = parsed.username;
  }

  return {
    ok: true,
    input: {
      phoneKey: phoneKey(phone.digits),
      phoneDigits: phone.digits,
      phoneOwner: raw.phoneOwner,
      secondPhoneDigits,
      username,
      secondPhoneKey,
      birthYear,
      nameTokens: tokens,
    },
  };
}
