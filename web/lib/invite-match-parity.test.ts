import { beforeEach, describe, expect, it, vi } from "vitest";
import { parseMatchInput } from "./invite-match-input";
import type { MatchCandidate } from "./invite-match";
import { nameTokens } from "./invite-match-name";

/*
  007 — تكافؤ المسارين (SC-006): المجموعة نفسها تمرّ على registerWithInviteMatch بمسار google ثم link
  بالطبقة السفلى نفسها فتتطابق النتيجة (status/outcome/ambiguous). القيم كلها وهمية.
*/

const dbMocks = vi.hoisted(() => ({
  findHalaqahByInviteCode: vi.fn(),
  createGoogleStudentAccount: vi.fn(),
  joinHalaqahByInviteCode: vi.fn(),
  checkInviteRateLimit: vi.fn(),
  recordFailedInviteAttempt: vi.fn(),
}));
vi.mock("./db", () => dbMocks);
const matchDb = vi.hoisted(() => ({
  loadMatchCandidates: vi.fn(),
  claimImportedStudent: vi.fn(),
  saveNewStudentContacts: vi.fn(),
  setNewStudentUsername: vi.fn(),
  usernameInUse: vi.fn(),
  halaqahMatchAllowed: vi.fn(),
  recordHalaqahMatchAttempt: vi.fn(),
}));
vi.mock("./invite-match-db", () => matchDb);
vi.mock("./login-source-db", () => ({ recordLoginSource: vi.fn() }));
vi.mock("./audit-log", () => ({ logSecurityEvent: vi.fn() }));

import { registerWithInviteMatch } from "./invite-match-register";

function cand(name: string, over: Partial<MatchCandidate> = {}): MatchCandidate {
  return { studentId: `id-${name}`, displayName: name, nameTokens: nameTokens(name), phoneKeys: ["500000001"], birthYear: null, ...over };
}

type Dataset = {
  label: string;
  name: string;
  input?: Record<string, unknown>;
  candidates: MatchCandidate[];
  /** نتيجة claim المحاكاة (سجل موقوف يُربط كغيره؛ المحذوف/له دخول لا يُحمَّل أصلاً) */
  claim?: "claimed" | "lost";
  expected: { outcome: "created" | "linked"; ambiguous: boolean };
};

const DATASETS: Dataset[] = [
  { label: "مطابق تام", name: "طالب اختباري", candidates: [cand("طالب اختباري")], expected: { outcome: "linked", ambiguous: false } },
  {
    label: "جوال ولي الأمر",
    name: "طالب اختباري",
    candidates: [cand("طالب اختباري", { phoneKeys: ["500000009", "500000001"] })],
    input: { phoneOwner: "parent" },
    expected: { outcome: "linked", ambiguous: false },
  },
  {
    label: "اسم مركّب",
    name: "عبد الله اختباري",
    candidates: [cand("عبدالله اختباري")],
    expected: { outcome: "linked", ambiguous: false },
  },
  {
    label: "عمر/عمرو بسنة",
    name: "عمر اختباري",
    candidates: [cand("عمرو اختباري", { birthYear: 2012 })],
    input: { birthYear: "2012" },
    expected: { outcome: "linked", ambiguous: false },
  },
  {
    label: "عمر/عمرو بلا سنة",
    name: "عمر اختباري",
    candidates: [cand("عمرو اختباري", { birthYear: 2012 })],
    expected: { outcome: "created", ambiguous: false },
  },
  {
    label: "يوسف/يونس",
    name: "يوسف اختباري",
    candidates: [cand("يونس اختباري")],
    expected: { outcome: "created", ambiguous: false },
  },
  {
    label: "التباس",
    name: "طالب اختباري",
    candidates: [cand("طالب اختباري"), cand("طالب اختباري", { studentId: "other" })],
    expected: { outcome: "created", ambiguous: true },
  },
  {
    label: "سجل بلا جوال بسنة",
    name: "طالب اختباري",
    candidates: [cand("طالب اختباري", { phoneKeys: [], birthYear: 2012 })],
    input: { birthYear: "2012" },
    expected: { outcome: "linked", ambiguous: false },
  },
  {
    label: "سجل اسم فقط",
    name: "طالب اختباري",
    candidates: [cand("طالب اختباري", { phoneKeys: [], birthYear: null })],
    input: { birthYear: "2012" },
    expected: { outcome: "created", ambiguous: false },
  },
  {
    label: "موقوف (يُربط كغيره) ثم سباق خسر",
    name: "طالب اختباري",
    candidates: [cand("طالب اختباري")],
    claim: "lost",
    expected: { outcome: "created", ambiguous: false },
  },
  {
    label: "سجل محذوف أو له دخول (لا يُحمَّل)",
    name: "طالب اختباري",
    candidates: [],
    expected: { outcome: "created", ambiguous: false },
  },
];

beforeEach(() => {
  vi.clearAllMocks();
  dbMocks.findHalaqahByInviteCode.mockResolvedValue({ id: 7, teacherName: "", halaqahName: "" });
  dbMocks.createGoogleStudentAccount.mockResolvedValue({ halaqahId: 7, studentId: "new1" });
  dbMocks.joinHalaqahByInviteCode.mockResolvedValue({ teacherId: 7, studentId: "new1" });
  dbMocks.checkInviteRateLimit.mockResolvedValue(true);
  matchDb.usernameInUse.mockResolvedValue(false);
  matchDb.halaqahMatchAllowed.mockResolvedValue(true);
});

describe("تكافؤ مساري Google وكلمة المرور", () => {
  it.each(DATASETS)("$label", async (ds) => {
    matchDb.loadMatchCandidates.mockResolvedValue(ds.candidates);
    matchDb.claimImportedStudent.mockResolvedValue({ status: ds.claim ?? "claimed" });

    const parsed = parseMatchInput(
      { studentName: ds.name, phone: "0500000001", phoneOwner: "student", username: "test.user", ...ds.input },
      2026,
    );
    if (!parsed.ok) throw new Error(parsed.error);

    const google = await registerWithInviteMatch({
      inviteCode: "code123",
      studentName: ds.name,
      match: parsed.input,
      path: "google",
      ip: "198.51.100.1",
      attach: { kind: "google", providerSubject: "sub", providerEmail: "a@example.test" },
    });
    const link = await registerWithInviteMatch({
      inviteCode: "code123",
      studentName: ds.name,
      match: parsed.input,
      path: "link",
      ip: "198.51.100.1",
      attach: { kind: "link", linkUsername: "test.user" },
    });

    expect(google).toMatchObject({ status: "ok", ...ds.expected });
    expect(link).toMatchObject({ status: "ok", ...ds.expected });
    const strip = (r: typeof google) => (r.status === "ok" ? { outcome: r.outcome, ambiguous: r.ambiguous, studentId: r.studentId } : r);
    expect(strip(link)).toEqual(strip(google));
  });
});
