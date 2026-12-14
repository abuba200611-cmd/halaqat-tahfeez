import { describe, expect, it } from "vitest";
import { parseMatchInput } from "./invite-match-input";
import { matchImportedStudent, type MatchCandidate } from "./invite-match";
import { nameTokens } from "./invite-match-name";

/*
  007 — T029: مصفوفة تخمين على حلقة نموذجية ⇒ صفر ربط (SC-002)، وبيانات صحيحة ⇒ ربط (SC-001).
  المطابِق نقي فنختبره مباشرة على المرشّحين كما يحمّلهم loadMatchCandidates. كل القيم وهمية.
*/

type Rec = { name: string; phones: string[]; year: number | null };

// حلقة نموذجية: أسماء متقاربة عمداً (عمر/عمرو، محمد/أحمد…)، سجلات بجوال، وبلا جوال بسنة، واسم فقط
const RECORDS: Rec[] = [
  { name: "محمد عبدالله الاختباري", phones: ["0500000101"], year: 2011 },
  { name: "أحمد عبدالله الاختباري", phones: ["0500000101", "0500000102"], year: 2013 },
  { name: "عمر خالد التجريبي", phones: ["0500000103"], year: null },
  { name: "عمرو خالد التجريبي", phones: ["0500000104"], year: 2012 },
  { name: "يوسف سعد الوهمي", phones: [], year: 2010 },
  { name: "يونس سعد الوهمي", phones: [], year: 2014 },
  { name: "فهد ناصر المثالي", phones: [], year: null },
  { name: "سلمان ناصر المثالي", phones: ["0500000105"], year: 2012 },
  { name: "عبد الرحمن إبراهيم النموذجي", phones: ["0500000106"], year: null },
  { name: "خالد إبراهيم النموذجي", phones: [], year: 2009 },
];

function digitsKey(phone: string): string {
  return phone.replace(/\D/g, "").slice(-9);
}

const CANDIDATES: MatchCandidate[] = RECORDS.map((r, i) => ({
  studentId: `r${i}`,
  displayName: r.name,
  nameTokens: nameTokens(r.name),
  phoneKeys: [...new Set(r.phones.map(digitsKey))],
  birthYear: r.year,
}));

type Attempt = { name: string; phone: string; year?: string; second?: string; owner?: "student" | "parent" };

function run(a: Attempt) {
  const parsed = parseMatchInput(
    { studentName: a.name, phone: a.phone, phoneOwner: a.owner ?? "student", secondPhone: a.second, birthYear: a.year },
    2026,
  );
  if (!parsed.ok) throw new Error(`${a.name}: ${parsed.error}`);
  return matchImportedStudent(parsed.input, CANDIDATES);
}

const WRONG = "0500009999";

function guesses(): Attempt[] {
  const out: Attempt[] = [];
  // اسم فقط (جوال وهمي لا يخص أحداً) — لكل سجل
  for (const r of RECORDS) out.push({ name: r.name, phone: WRONG });
  // اسم + جوال خاطئ + سنة صحيحة لسجل له جوال (المرساة جوال فلا تكفي السنة)
  for (const r of RECORDS) if (r.year && r.phones.length > 0) out.push({ name: r.name, phone: WRONG, year: String(r.year) });
  // اسم صحيح + جوال صحيح لسجل لكن بسنة خاطئة (لمن له جوال وسنة)
  for (const r of RECORDS) if (r.phones[0] && r.year) out.push({ name: r.name, phone: r.phones[0], year: String(r.year + 1) });
  // جوال الأخ + اسم خاطئ
  out.push({ name: "سعود فيصل الغريب", phone: "0500000101" });
  out.push({ name: "سعود فيصل الغريب", phone: "0500000103" });
  out.push({ name: "سعود فيصل الغريب", phone: "0500000105", year: "2012" });
  // الاسم الأول وحده مع جوال خاطئ
  for (const first of ["محمد", "عمر", "يوسف", "فهد", "خالد"]) out.push({ name: first, phone: WRONG });
  // اسم صحيح لسجل بلا جوال مع سنة خاطئة أو غائبة
  out.push({ name: "يوسف سعد الوهمي", phone: WRONG, year: "2011" });
  out.push({ name: "يوسف سعد الوهمي", phone: WRONG });
  out.push({ name: "خالد إبراهيم النموذجي", phone: "0500000101", year: "2010" });
  // اسم زميل بسنة ميلاد مخمَّنة (سجل بلا جوال): كل السنوات المعقولة
  for (const y of [2008, 2010, 2011, 2013, 2015]) out.push({ name: "خالد إبراهيم النموذجي", phone: WRONG, year: String(y) });
  // سجلات بلا جوال بسنوات مخمَّنة خاطئة (يوسف 2010، يونس 2014)
  for (const y of ["2009", "2012", "2013", "2015"]) out.push({ name: "يوسف سعد الوهمي", phone: WRONG, year: y });
  for (const y of ["2010", "2012", "2013", "2015"]) out.push({ name: "يونس سعد الوهمي", phone: WRONG, year: y });
  // اسم متقارب (عمر/عمرو، يوسف/يونس) بسنة السجل الآخر
  out.push({ name: "يوسف سعد الوهمي", phone: WRONG, year: "2014" });
  out.push({ name: "يونس سعد الوهمي", phone: WRONG, year: "2010" });
  // جوال صحيح لسجل مع الاسم الأول فقط لأخ مختلف، وجوال ثانٍ خاطئ
  out.push({ name: "سعد", phone: "0500000105" });
  out.push({ name: "ناصر المثالي", phone: "0500000105", year: "2012" });
  out.push({ name: "سلمان ناصر المثالي", phone: "0500000105", second: WRONG, owner: "parent", year: "2013" });
  // اسم سجل «اسم فقط» بأي سنة
  for (const y of ["2010", "2012", "2014"]) out.push({ name: "فهد ناصر المثالي", phone: WRONG, year: y });
  return out;
}

describe("مصفوفة التخمين ⇒ صفر ربط (SC-002)", () => {
  const attempts = guesses();

  it("المصفوفة ≥ 50 محاولة", () => {
    expect(attempts.length).toBeGreaterThanOrEqual(50);
  });

  it.each(attempts.map((a, i) => [i, a] as const))("محاولة %i لا تربط", (_i, attempt) => {
    expect(run(attempt).kind).not.toBe("linked");
  });
});

describe("بيانات صحيحة ⇒ ربط (SC-001: 20 من 20)", () => {
  const valid: Array<[string, Attempt, string]> = [
    ["محمد بجواله", { name: "محمد عبدالله الاختباري", phone: "0500000101", year: "2011" }, "r0"],
    ["أحمد بجوال ثانٍ", { name: "أحمد عبدالله الاختباري", phone: "0500000102", year: "2013" }, "r1"],
    ["عمر بجواله", { name: "عمر خالد التجريبي", phone: "0500000103" }, "r2"],
    ["عمرو بجواله", { name: "عمرو خالد التجريبي", phone: "0500000104", year: "2012" }, "r3"],
    ["يوسف بالسنة", { name: "يوسف سعد الوهمي", phone: WRONG, year: "2010" }, "r4"],
    ["يونس بالسنة", { name: "يونس سعد الوهمي", phone: WRONG, year: "2014" }, "r5"],
    ["سلمان بجواله", { name: "سلمان ناصر المثالي", phone: "0500000105" }, "r7"],
    ["عبدالرحمن مكتوب بمسافة", { name: "عبدالرحمن إبراهيم النموذجي", phone: "0500000106" }, "r8"],
    ["عبد الرحمن بصيغته", { name: "عبد الرحمن إبراهيم النموذجي", phone: "0500000106" }, "r8"],
    ["خالد بالسنة", { name: "خالد إبراهيم النموذجي", phone: WRONG, year: "2009" }, "r9"],
    ["جوال ولي الأمر بصيغة +966", { name: "سلمان ناصر المثالي", phone: "+966500000105", owner: "parent" }, "r7"],
    ["أرقام عربية", { name: "عمر خالد التجريبي", phone: "٠٥٠٠٠٠٠١٠٣" }, "r2"],
    ["همزة وتشكيل", { name: "أَحمد عبدالله الاختباري", phone: "0500000102", year: "2013" }, "r1"],
    ["همزة مختلفة", { name: "احمد عبدالله الاختباري", phone: "0500000101", year: "2013" }, "r1"],
    ["ترتيب كامل مع الثاني", { name: "محمد عبدالله الاختباري", phone: "0500000101", second: WRONG, year: "2011" }, "r0"],
    ["بسنة مع مرساة سنة لسجل بلا جوال (محمد)", { name: "يوسف سعد الوهمي", phone: "0500007777", year: "2010" }, "r4"],
    ["يوسف بجوال ولي", { name: "يوسف سعد الوهمي", phone: "0500007778", year: "2010", owner: "parent" }, "r4"],
    ["عمرو بلا سنة", { name: "عمرو خالد التجريبي", phone: "0500000104" }, "r3"],
    ["سلمان بسنة صحيحة", { name: "سلمان ناصر المثالي", phone: "0500000105", year: "2012" }, "r7"],
    ["يونس بجوال وهمي مختلف", { name: "يونس سعد الوهمي", phone: "0500008888", year: "2014" }, "r5"],
  ];

  it.each(valid)("%s", (_label, attempt, id) => {
    const out = run(attempt);
    expect(out).toMatchObject({ kind: "linked", studentId: id });
  });
});
