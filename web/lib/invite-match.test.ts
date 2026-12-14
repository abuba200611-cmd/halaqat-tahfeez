import { describe, expect, it } from "vitest";
import type { MatchInput } from "./invite-match-input";
import { nameTokens } from "./invite-match-name";
import {
  COMPOUND_PREFIXES,
  INVITE_MATCH_LIMITS,
  isInviteMatchEnabled,
  matchImportedStudent,
  planContactSave,
  type MatchCandidate,
} from "./invite-match";

/*
  007 — قرار المطابقة (نقي). كل قواعد contracts/invite-match-module.md.
  الأسماء والأرقام والسنوات وهمية بالكامل.
*/

function input(over: Partial<MatchInput> & { name?: string } = {}): MatchInput {
  const { name = "طالب اختباري", ...rest } = over;
  return {
    phoneKey: "500000001",
    phoneDigits: "0500000001",
    phoneOwner: "student",
    secondPhoneDigits: null,
    secondPhoneKey: null,
    username: "test.user",
    birthYear: null,
    nameTokens: nameTokens(name),
    ...rest,
  };
}

function cand(over: Partial<MatchCandidate> & { name?: string; id?: string } = {}): MatchCandidate {
  const { name = "طالب اختباري", id = "s1", ...rest } = over;
  return {
    studentId: id,
    displayName: name,
    nameTokens: nameTokens(name),
    phoneKeys: ["500000001"],
    birthYear: null,
    ...rest,
  };
}

function linkedId(outcome: ReturnType<typeof matchImportedStudent>) {
  return outcome.kind === "linked" ? outcome.studentId : outcome.kind;
}

describe("مرساة الجوال", () => {
  it("جوال الطالب المطابق + اسم مطابق ⇒ linked", () => {
    const out = matchImportedStudent(input(), [cand()]);
    expect(out).toMatchObject({ kind: "linked", studentId: "s1", displayName: "طالب اختباري" });
  });

  it("المطابقة بجوال ولي الأمر (الخانة الثانية للسجل)", () => {
    const out = matchImportedStudent(input({ phoneOwner: "parent" }), [cand({ phoneKeys: ["500000009", "500000001"] })]);
    expect(linkedId(out)).toBe("s1");
  });

  it("جوال لا يطابق ⇒ none", () => {
    expect(matchImportedStudent(input({ phoneKey: "500000777", phoneDigits: "0500000777" }), [cand()]).kind).toBe("none");
  });

  it("اسم مختلف بجوال مطابق ⇒ none", () => {
    expect(matchImportedStudent(input({ name: "فهد سعد" }), [cand({ name: "طالب اختباري" })]).kind).toBe("none");
  });

  it("الفارغ لا يطابق الفارغ: لا مفاتيح جوال في السجل ولا سنة ⇒ لا ربط أبداً", () => {
    const empty = cand({ phoneKeys: [], birthYear: null });
    expect(matchImportedStudent(input({ phoneKey: "" }), [empty]).kind).toBe("none");
    expect(matchImportedStudent(input(), [empty]).kind).toBe("none");
  });

  it("سجل بجوال وسنة مكتوبة مختلفة ⇒ none؛ متساوية ⇒ linked؛ لم يكتبها الطالب ⇒ لا تُقارَن", () => {
    const record = cand({ birthYear: 2012 });
    expect(matchImportedStudent(input({ birthYear: 2011 }), [record]).kind).toBe("none");
    expect(matchImportedStudent(input({ birthYear: 2012 }), [record]).kind).toBe("linked");
    expect(matchImportedStudent(input({ birthYear: null }), [record]).kind).toBe("linked");
  });

  it("سجل بلا سنة والطالب كتبها ⇒ لا تُقارَن (ويُحفظ لاحقاً)", () => {
    expect(matchImportedStudent(input({ birthYear: 2012 }), [cand({ birthYear: null })]).kind).toBe("linked");
  });
});

describe("الجوال الثاني", () => {
  it("يطابق الجوال الآخر الباقي في السجل ⇒ linked", () => {
    const record = cand({ phoneKeys: ["500000001", "500000002"] });
    expect(matchImportedStudent(input({ secondPhoneKey: "500000002", secondPhoneDigits: "0500000002" }), [record]).kind).toBe("linked");
  });

  it("لا يطابق الجوال الآخر الباقي ⇒ none", () => {
    const record = cand({ phoneKeys: ["500000001", "500000002"] });
    expect(matchImportedStudent(input({ secondPhoneKey: "500000333", secondPhoneDigits: "0500000333" }), [record]).kind).toBe("none");
  });

  it("يُهمَل لسجل بجوال واحد", () => {
    expect(matchImportedStudent(input({ secondPhoneKey: "500000333", secondPhoneDigits: "0500000333" }), [cand()]).kind).toBe("linked");
  });

  it("الجوال الأول يطابق الخانة الثانية والثاني يطابق الأولى ⇒ linked", () => {
    const record = cand({ phoneKeys: ["500000002", "500000001"] });
    const out = matchImportedStudent(input({ secondPhoneKey: "500000002", secondPhoneDigits: "0500000002" }), [record]);
    expect(out.kind).toBe("linked");
  });
});

describe("مرساة السنة (D1) — سجل بلا جوال", () => {
  const record = (over: Partial<MatchCandidate> & { name?: string; id?: string } = {}) =>
    cand({ phoneKeys: [], birthYear: 2012, ...over });

  it("اسم + سنة مساوية ⇒ linked ولا يُقارَن الجوال المكتوب", () => {
    const out = matchImportedStudent(input({ birthYear: 2012, phoneKey: "500999999", phoneDigits: "0500999999" }), [record()]);
    expect(out.kind).toBe("linked");
  });

  it("بلا سنة مكتوبة ⇒ لا ربط", () => {
    expect(matchImportedStudent(input({ birthYear: null }), [record()]).kind).toBe("none");
  });

  it("سنة مخالفة ⇒ لا ربط", () => {
    expect(matchImportedStudent(input({ birthYear: 2011 }), [record()]).kind).toBe("none");
  });

  it("سجل اسم فقط (بلا جوال ولا سنة) ⇒ لا ربط أبداً (FR-002)", () => {
    const nameOnly = cand({ name: "سارة", phoneKeys: [], birthYear: null });
    expect(matchImportedStudent(input({ name: "سارة", birthYear: 2012 }), [nameOnly]).kind).toBe("none");
    expect(matchImportedStudent(input({ name: "سارة" }), [nameOnly]).kind).toBe("none");
  });

  it("سجلان بلا جوال بالاسم والسنة نفسيهما ⇒ ambiguous", () => {
    const out = matchImportedStudent(input({ birthYear: 2012 }), [record({ id: "a" }), record({ id: "b" })]);
    expect(out).toEqual({ kind: "ambiguous", count: 2 });
  });

  it("سجل بجوال وسجل بلا جوال يطابقان معاً ⇒ ambiguous", () => {
    const withPhone = cand({ id: "a", birthYear: 2012 });
    const without = record({ id: "b" });
    expect(matchImportedStudent(input({ birthYear: 2012 }), [withPhone, without])).toEqual({ kind: "ambiguous", count: 2 });
  });

  it("الاسم الأول وحده يطابق سجلين ⇒ ambiguous (فيصل علي / فيصل خالد)", () => {
    const out = matchImportedStudent(input({ name: "فيصل", birthYear: 2012 }), [
      record({ id: "a", name: "فيصل علي" }),
      record({ id: "b", name: "فيصل خالد" }),
    ]);
    expect(out.kind).toBe("ambiguous");
  });

  it("fuzzy-first مع مرساة السنة (سنة متساوية) ⇒ يُقبل: عمر / عمرو", () => {
    expect(matchImportedStudent(input({ name: "عمر", birthYear: 2012 }), [record({ name: "عمرو" })]).kind).toBe("linked");
  });
});

describe("fuzzy-first مع مرساة الجوال", () => {
  it("عمر / عمرو بسنة متساوية ⇒ linked، وبلا سنة ⇒ none، وبسنة مخالفة ⇒ none", () => {
    const record = cand({ name: "عمرو", birthYear: 2012 });
    expect(matchImportedStudent(input({ name: "عمر", birthYear: 2012 }), [record]).kind).toBe("linked");
    expect(matchImportedStudent(input({ name: "عمر", birthYear: null }), [record]).kind).toBe("none");
    expect(matchImportedStudent(input({ name: "عمر", birthYear: 2011 }), [record]).kind).toBe("none");
  });

  it("سجل بلا سنة: fuzzy-first يحتاج سنة في الطرفين ⇒ none", () => {
    expect(matchImportedStudent(input({ name: "عمر", birthYear: 2012 }), [cand({ name: "عمرو", birthYear: null })]).kind).toBe("none");
  });

  it("يوسف / يونس ⇒ none ولو بجوال مطابق وسنة متساوية", () => {
    expect(matchImportedStudent(input({ name: "يوسف", birthYear: 2012 }), [cand({ name: "يونس", birthYear: 2012 })]).kind).toBe("none");
  });
});

describe("الاسم الأقصر ⊆ الأطول", () => {
  it("بالاتجاهين مع جوال مطابق", () => {
    expect(matchImportedStudent(input({ name: "محمد عبدالعزيز" }), [cand({ name: "محمد عبدالعزيز الغامدي" })]).kind).toBe("linked");
    expect(matchImportedStudent(input({ name: "محمد عبدالعزيز الغامدي" }), [cand({ name: "محمد عبدالعزيز" })]).kind).toBe("linked");
  });

  it("كلمة غير موجودة ⇒ none", () => {
    expect(matchImportedStudent(input({ name: "محمد خالد" }), [cand({ name: "محمد عبدالعزيز الغامدي" })]).kind).toBe("none");
  });
});

describe("الالتباس", () => {
  it("أخوان بجوال ولي الأمر نفسه واسم الإدخال يطابقهما معاً ⇒ ambiguous", () => {
    const out = matchImportedStudent(input({ name: "محمد" }), [
      cand({ id: "a", name: "محمد علي" }),
      cand({ id: "b", name: "محمد خالد" }),
    ]);
    expect(out).toEqual({ kind: "ambiguous", count: 2 });
  });

  it("اسم كامل يميّز الأخ ⇒ linked بالمطابق وحده", () => {
    const out = matchImportedStudent(input({ name: "محمد علي" }), [
      cand({ id: "a", name: "محمد علي" }),
      cand({ id: "b", name: "محمد خالد" }),
    ]);
    expect(linkedId(out)).toBe("a");
  });
});

describe("nearMiss", () => {
  it("اسم متوافق + جوال خاطئ ⇒ true", () => {
    const out = matchImportedStudent(input({ phoneKey: "500000777", phoneDigits: "0500000777" }), [cand()]);
    expect(out).toEqual({ kind: "none", nearMiss: true });
  });

  it("جوال مطابق + اسم مختلف ⇒ true", () => {
    expect(matchImportedStudent(input({ name: "فهد سعد" }), [cand()])).toEqual({ kind: "none", nearMiss: true });
  });

  it("اسم + جوال صحيحان وسنة خاطئة ⇒ true", () => {
    expect(matchImportedStudent(input({ birthYear: 2011 }), [cand({ birthYear: 2012 })])).toEqual({ kind: "none", nearMiss: true });
  });

  it("اسم متوافق لسجل بلا جوال مع سنة خاطئة أو غائبة ⇒ true", () => {
    const record = cand({ phoneKeys: [], birthYear: 2012 });
    expect(matchImportedStudent(input({ birthYear: 2011 }), [record])).toEqual({ kind: "none", nearMiss: true });
    expect(matchImportedStudent(input({ birthYear: null }), [record])).toEqual({ kind: "none", nearMiss: true });
  });

  it("لا اسم متوافق ولا جوال مطابق ⇒ false", () => {
    const out = matchImportedStudent(input({ name: "فهد سعد", phoneKey: "500000777", phoneDigits: "0500000777" }), [cand()]);
    expect(out).toEqual({ kind: "none", nearMiss: false });
  });

  it("لا مرشّحين ⇒ false", () => {
    expect(matchImportedStudent(input(), [])).toEqual({ kind: "none", nearMiss: false });
  });

  it("سجل اسم فقط لا مرساة له لا يُحتسب شبه تطابق (لا يمكن تخمينه أصلاً)", () => {
    const nameOnly = cand({ phoneKeys: [], birthYear: null });
    expect(matchImportedStudent(input(), [nameOnly])).toEqual({ kind: "none", nearMiss: false });
  });

  it("الالتباس يحمل nearMiss ضمنياً عبر kind=ambiguous (لا حقل)", () => {
    const out = matchImportedStudent(input({ name: "محمد" }), [cand({ id: "a", name: "محمد علي" }), cand({ id: "b", name: "محمد خالد" })]);
    expect(out.kind).toBe("ambiguous");
  });
});

describe("الموقوف والرمز ليسا سبب استبعاد", () => {
  it("المرشّح لا يحمل active ولا حقل رمز: لا شيء يمنع ربطه", () => {
    const record = cand();
    expect(Object.keys(record).sort()).toEqual(["birthYear", "displayName", "nameTokens", "phoneKeys", "studentId"]);
    expect(matchImportedStudent(input(), [record]).kind).toBe("linked");
  });
});

describe("planContactSave", () => {
  it("جوال الطالب في phone، والثاني في parentPhone، والسنة تُحفظ إن فرغت", () => {
    const plan = planContactSave(
      input({ phoneOwner: "student", secondPhoneKey: "500000002", secondPhoneDigits: "0500000002", birthYear: 2012 }),
      cand({ phoneKeys: [], birthYear: null }),
    );
    expect(plan).toEqual({ phone: "0500000001", parentPhone: "0500000002", birthYear: 2012 });
  });

  it("جوال ولي الأمر في parentPhone، والثاني في phone", () => {
    const plan = planContactSave(
      input({ phoneOwner: "parent", secondPhoneKey: "500000002", secondPhoneDigits: "0500000002" }),
      cand({ phoneKeys: [], birthYear: 2012 }),
    );
    expect(plan).toEqual({ phone: "0500000002", parentPhone: "0500000001", birthYear: null });
  });

  it("لا حفظ لرقم يطابق قيمة موجودة (بالمفتاح، بأي صيغة)", () => {
    const plan = planContactSave(
      input({ phoneKey: "500000001", phoneDigits: "966500000001", phoneOwner: "student" }),
      cand({ phoneKeys: ["500000001"] }),
    );
    expect(plan).toEqual({ phone: null, parentPhone: null, birthYear: null });
  });

  it("الثاني المطابق لقيمة موجودة لا يُحفظ، والأول الجديد يُحفظ", () => {
    const plan = planContactSave(
      input({ phoneKey: "500000005", phoneDigits: "0500000005", secondPhoneKey: "500000001", secondPhoneDigits: "0500000001" }),
      cand({ phoneKeys: ["500000001"] }),
    );
    expect(plan).toEqual({ phone: "0500000005", parentPhone: null, birthYear: null });
  });

  it("السنة لا تُحفظ إن كانت سنة السجل غير فارغة", () => {
    const plan = planContactSave(input({ birthYear: 2012 }), cand({ birthYear: 2012 }));
    expect(plan.birthYear).toBeNull();
  });

  it("matchImportedStudent يعيد الخطة نفسها في linked", () => {
    const out = matchImportedStudent(input({ phoneOwner: "parent", birthYear: 2012 }), [cand({ phoneKeys: ["500000001"], birthYear: null })]);
    expect(out).toMatchObject({ kind: "linked", contactPlan: { phone: null, parentPhone: null, birthYear: 2012 } });
  });

  it("سجل بلا جوال يُربط بالسنة ويُحفظ جواله حسب phoneOwner", () => {
    const out = matchImportedStudent(
      input({ phoneOwner: "parent", birthYear: 2012, phoneKey: "500999999", phoneDigits: "0500999999" }),
      [cand({ phoneKeys: [], birthYear: 2012 })],
    );
    expect(out).toMatchObject({ kind: "linked", contactPlan: { phone: null, parentPhone: "0500999999", birthYear: null } });
  });
});

describe("الثوابت وعلم التعطيل", () => {
  it("حدود المحاولات (قرار المالك D6)", () => {
    expect(INVITE_MATCH_LIMITS).toEqual({ perIp: 30, perHalaqah: 60, windowMinutes: 60 });
  });

  it("بوادئ الأسماء المركّبة", () => {
    expect([...COMPOUND_PREFIXES]).toEqual(["عبد", "ابو", "ام"]);
  });

  it('isInviteMatchEnabled: "1" ⇒ معطّل، وغيره ⇒ مفعّل', () => {
    expect(isInviteMatchEnabled({ INVITE_MATCH_DISABLED: "1" })).toBe(false);
    expect(isInviteMatchEnabled({ INVITE_MATCH_DISABLED: "0" })).toBe(true);
    expect(isInviteMatchEnabled({ INVITE_MATCH_DISABLED: "" })).toBe(true);
    expect(isInviteMatchEnabled({})).toBe(true);
  });
});
