import { beforeEach, describe, expect, it, vi } from "vitest";
import { FEATURE_REGISTRY } from "@/lib/mosque/features";

/*
  T156 (FR-043، قرار T002-ب): اختبارات وشهادات الحلقة المستقلة من الطرف إلى الطرف على المسارات وauthz الحقيقية،
  وطبقة الاختبارات والشهادات محاكاة في الذاكرة بنفس العقد (اختبار الاستعلامات نفسها في lib/halaqah-*.test.ts).
  لا اتصال قاعدة بيانات. أسماء وهمية فقط.
  - المشرف ممتحِن: يرشّح ويسجّل مسوّدة ثم ينشر؛ الطالب وولي الأمر لا يريان إلا المنشورة، بلا ملاحظات الممتحن.
  - الناجح المنشور تصدر شهادته مرة واحدة باسم الطالب وسطر الجهة «اسم الحلقة — أسماء المشرفين»، ويتحقق منها العامّة.
  - الميزة المعطّلة وغياب «exams.manage» وحلقة أخرى مرفوضة؛ مسارات الجامع لا تلمس جداول الحلقة.
*/

type Row = Record<string, unknown>;
const world = vi.hoisted(() => ({
  featureOn: true,
  grants: [] as { key: string; granted: boolean }[],
  teacher: null as Record<string, unknown> | null,
  mosqueId: null as number | null,
  students: [
    { halaqahId: 7, id: "s1", name: "طالب أ" },
    { halaqahId: 7, id: "s2", name: "طالب ب" },
    { halaqahId: 8, id: "x1", name: "طالب غريب" },
  ],
  supervisors: { 7: ["مشرف أ", "مشرف ب"], 8: ["مشرف آخر"] } as Record<number, string[]>,
  halaqahNames: { 7: "حلقة أ", 8: "حلقة أخرى" } as Record<number, string>,
  types: [] as Row[],
  nominations: [] as Row[],
  results: [] as Row[],
  certs: [] as Row[],
  nextId: 1,
  notified: [] as { firstPublish: boolean; id: number }[],
  mosqueCert: null as Row | null,
  mosqueTouched: 0,
}));

vi.mock("@/lib/db", () => ({ db: () => ({ pool: {}, sql: async () => [] }) }));

const access = vi.hoisted(() => ({
  loadHalaqahScope: vi.fn(async () => ({ mosqueId: world.mosqueId, standaloneOrigin: false })),
  getHalaqahFeatureStates: vi.fn(async () => ({})),
  resolveHalaqahFeature: vi.fn(async () => world.featureOn),
}));
vi.mock("@/lib/halaqah-access-db", () => access);
vi.mock("@/lib/team/grants-db", () => ({ listGrants: vi.fn(async () => world.grants), studentHasGrant: vi.fn() }));
vi.mock("@/lib/auth", () => ({
  currentTeacher: vi.fn(async () => (world.teacher ? { ...world.teacher } : null)),
  currentStudent: vi.fn(async () => ({ id: "s1", teacherId: 7 })),
  unauthorized: () => Response.json({ error: "x" }, { status: 401 }),
  studentUnauthorized: () => Response.json({ error: "x" }, { status: 401 }),
}));
vi.mock("@/lib/parent-auth", () => ({
  currentParent: vi.fn(async () => ({ id: 1 })),
  parentUnauthorized: () => Response.json({ error: "x" }, { status: 401 }),
}));
vi.mock("@/lib/parent-db", () => ({
  getParentChild: vi.fn(async (_p: number, halaqahId: number, studentId: string) =>
    halaqahId === 7 && studentId === "s1" ? { halaqahId, studentId } : null,
  ),
}));
vi.mock("@/lib/fees-db", () => ({ getMosqueIdForHalaqah: vi.fn(async () => world.mosqueId) }));
vi.mock("@/lib/dev-impersonation", () => ({ guardImpersonation: vi.fn(async () => null) }));
vi.mock("@/lib/rate-limit", () => ({
  checkRateLimit: vi.fn(async () => true),
  rateLimited: vi.fn(() => Response.json({ error: "x" }, { status: 429 })),
}));
vi.mock("@/lib/error-response", () => ({
  errorResponse: async (_s: string, e: unknown) => Response.json({ error: String((e as Error)?.message ?? e) }, { status: 500 }),
}));
vi.mock("@/lib/halaqah-exam-notify", () => ({
  notifyHalaqahExamPublished: vi.fn((firstPublish: boolean, result: { id: number }) => world.notified.push({ firstPublish, id: result.id })),
}));

// مسارات الجامع: أي لمس يُحصى (يجب ألا تُلمس من حلقة مستقلة)
vi.mock("@/lib/mosque/db", () => ({
  getHalaqah: vi.fn(async () => {
    world.mosqueTouched += 1;
    return { mosqueId: world.mosqueId };
  }),
  isFeatureEnabled: vi.fn(async () => {
    world.mosqueTouched += 1;
    return false;
  }),
}));
vi.mock("@/lib/mosque/exams-db", () => ({
  getNominationById: vi.fn(async () => {
    world.mosqueTouched += 1;
    return null;
  }),
  findCertificateForVerification: vi.fn(async () => world.mosqueCert),
  getExamConfig: vi.fn(async () => ({ verifyRateLimitPerMinute: 30 })),
  listPublishedResultsForStudent: vi.fn(async () => {
    world.mosqueTouched += 1;
    return [];
  }),
}));
vi.mock("@/lib/mosque/exam-notify", () => ({ notifyExamPublished: vi.fn() }));

// طبقة الحلقة المستقلة بالذاكرة (نفس عقد lib/halaqah-exams-db و lib/halaqah-certificates)
vi.mock("@/lib/halaqah-certificates", async () => {
  const { supervisorNamesLine } = await import("@/lib/team/supervisor-names");
  return {
    issuerLineFor: (name: string, names: string[]) => `${name} — ${supervisorNamesLine(names)}`,
    listHalaqahCertificates: vi.fn(async (halaqahId: number) => world.certs.filter((c) => c.halaqahId === halaqahId)),
    findHalaqahCertificateForVerification: vi.fn(async (code: string) => {
      const c = world.certs.find((x) => x.code === code);
      return c
        ? { valid: c.revokedAt === null, halaqahId: c.halaqahId, issuerLine: c.issuerLine, holderName: c.holderName, title: c.title, issuedAt: c.issuedAt }
        : null;
    }),
  };
});
vi.mock("@/lib/halaqah-exams-db", async () => {
  const actual = await vi.importActual<typeof import("@/lib/halaqah-exams-db")>("@/lib/halaqah-exams-db");
  const seed = (halaqahId: number) => {
    if (world.types.some((t) => t.halaqahId === halaqahId)) return;
    [["اختبار جزء", 1], ["اختبار خمسة أجزاء", 5]].forEach(([name, juzCount], i) =>
      world.types.push({ id: world.nextId++, halaqahId, name, juzCount, maxScore: 100, passMark: 60, errorRules: {}, active: true, sortOrder: i + 1 }),
    );
  };
  const typeView = (t: Row) => ({ id: t.id, name: t.name, juzCount: t.juzCount, maxScore: t.maxScore, passMark: t.passMark, errorRules: t.errorRules, active: t.active, sortOrder: t.sortOrder });
  const nomView = (n: Row) => ({
    id: n.id, typeId: n.typeId, typeName: world.types.find((t) => t.id === n.typeId)?.name, studentId: n.studentId,
    studentName: world.students.find((s) => s.halaqahId === n.halaqahId && s.id === n.studentId)?.name, juzFrom: n.juzFrom, juzTo: n.juzTo,
    nominatedBy: n.nominatedBy, nominatedByName: "", status: n.status, note: n.note, createdAt: "2026-12-15",
  });
  const resView = (r: Row) => {
    const n = world.nominations.find((x) => x.id === r.nominationId)!;
    return {
      id: r.id, nominationId: r.nominationId, typeId: n.typeId, typeName: world.types.find((t) => t.id === n.typeId)?.name, halaqahId: r.halaqahId,
      halaqahName: world.halaqahNames[r.halaqahId as number], studentId: r.studentId,
      studentName: world.students.find((s) => s.halaqahId === r.halaqahId && s.id === r.studentId)?.name, sessionDate: "2026-12-15",
      juzFrom: n.juzFrom, juzTo: n.juzTo, maxScore: r.maxScore, passMark: r.passMark, errors: r.errors, score: r.score, passed: r.passed,
      examinerId: r.examinerId, examinerName: "مشرف أ", nominatedBy: n.nominatedBy, notes: r.notes, publishedAt: r.publishedAt, createdAt: "2026-12-15",
    };
  };
  return {
    ...actual,
    listActiveHalaqahExamTypes: vi.fn(async (h: number) => {
      seed(h);
      return world.types.filter((t) => t.halaqahId === h && t.active).map(typeView);
    }),
    getHalaqahExamType: vi.fn(async (h: number, id: number) => {
      const t = world.types.find((x) => x.halaqahId === h && x.id === id);
      return t ? typeView(t) : null;
    }),
    findHalaqahStudent: vi.fn(async (h: number, id: string) => world.students.find((s) => s.halaqahId === h && s.id === id) ?? null),
    createHalaqahNomination: vi.fn(async (h: number, i: { typeId: number; studentId: string; juzFrom: number; juzTo: number; nominatedBy: number; note: string }) => {
      if (world.nominations.some((n) => n.halaqahId === h && n.studentId === i.studentId && n.typeId === i.typeId && n.juzFrom === i.juzFrom && n.juzTo === i.juzTo && n.status === "pending")) return "duplicate";
      const row = { id: world.nextId++, halaqahId: h, status: "pending", ...i };
      world.nominations.push(row);
      return nomView(row);
    }),
    listHalaqahNominations: vi.fn(async (h: number) => world.nominations.filter((n) => n.halaqahId === h).map(nomView)),
    getHalaqahNomination: vi.fn(async (h: number, id: number) => {
      const n = world.nominations.find((x) => x.halaqahId === h && x.id === id);
      return n ? nomView(n) : null;
    }),
    listHalaqahResults: vi.fn(async (h: number) => world.results.filter((r) => r.halaqahId === h).map(resView)),
    listPublishedHalaqahResultsForStudent: vi.fn(async (h: number, sid: string) =>
      world.results.filter((r) => r.halaqahId === h && r.studentId === sid && r.publishedAt !== null).map((r) => actual.toPublicResult(resView(r) as never)),
    ),
    recordHalaqahResult: vi.fn(async (h: number, i: Row, publish: boolean) => {
      const nom = world.nominations.find((n) => n.halaqahId === h && n.id === i.nominationId);
      if (!nom) return null;
      if (nom.status === "withdrawn") return "closed";
      let row = world.results.find((r) => r.nominationId === nom.id);
      if (row && row.publishedAt !== null) return "published";
      if (!row) {
        row = { id: world.nextId++, nominationId: nom.id, halaqahId: h, studentId: nom.studentId, publishedAt: null };
        world.results.push(row);
      }
      Object.assign(row, { maxScore: i.maxScore, passMark: i.passMark, errors: i.errors, score: i.score, passed: i.passed, examinerId: i.examinerId, notes: i.notes });
      if (publish) row.publishedAt = "2026-12-15T10:00:00Z";
      nom.status = "done";
      let certificate: Row | null = null;
      if (publish && i.passed) {
        const holder = world.students.find((s) => s.halaqahId === h && s.id === nom.studentId)!;
        certificate = world.certs.find((c) => c.resultId === row!.id) ?? null;
        if (!certificate) {
          const { supervisorNamesLine } = await import("@/lib/team/supervisor-names");
          certificate = {
            id: world.nextId++, code: `ATHAR-test${world.certs.length}`, halaqahId: h, studentId: holder.id, holderName: holder.name,
            issuerLine: `${world.halaqahNames[h]} — ${supervisorNamesLine(world.supervisors[h])}`, title: "حفظ الجزء 30", resultId: row.id, payload: {}, issuedAt: "2026-12-15", revokedAt: null,
          };
          world.certs.push(certificate);
        }
      }
      return { result: resView(row), firstPublish: publish, certificate };
    }),
  };
});

const nominationsRoute = await import("@/app/api/exam-nominations/route");
const resultsRoute = await import("@/app/api/exam-results/route");
const verifyRoute = await import("@/app/api/verify/[code]/route");
const studentExams = await import("@/app/api/student/exams/route");
const parentExams = await import("@/app/api/parent/exams/route");

const supervisor = { id: 1, halaqahId: 7, role: "supervisor", teacherName: "مشرف أ", halaqahName: "حلقة أ" };
const assistant = { id: 2, halaqahId: 7, role: "assistant", teacherName: "معلّم أ", halaqahName: "حلقة أ" };
const otherSupervisor = { id: 9, halaqahId: 8, role: "supervisor", teacherName: "مشرف آخر", halaqahName: "حلقة أخرى" };
const ALL = Object.fromEntries(FEATURE_REGISTRY.map((f) => [f.key, true]));

const json = (res: Response) => res.json() as Promise<Record<string, any>>; // eslint-disable-line @typescript-eslint/no-explicit-any
const post = (route: { POST: (r: Request) => Promise<Response> }, body: unknown) =>
  route.POST(new Request("http://localhost/api/x", { method: "POST", body: JSON.stringify(body) }));
const nominate = (body: Record<string, unknown> = {}) => post(nominationsRoute, { typeId: 1, studentId: "s1", juzFrom: 30, juzTo: 30, ...body });
const record = (body: Record<string, unknown>) => post(resultsRoute, { errors: {}, ...body });
const parentGet = (halaqah = 7, student = "s1") => parentExams.GET(new Request(`http://localhost/api/parent/exams?halaqah=${halaqah}&student=${student}`));
const verify = (code: string) => verifyRoute.GET(new Request("http://localhost/api/verify/x"), { params: Promise.resolve({ code }) });

beforeEach(() => {
  vi.clearAllMocks();
  world.featureOn = true;
  world.grants = [];
  world.teacher = { ...supervisor };
  world.mosqueId = null;
  world.types = [];
  world.nominations = [];
  world.results = [];
  world.certs = [];
  world.nextId = 1;
  world.notified = [];
  world.mosqueCert = null;
  world.mosqueTouched = 0;
  access.getHalaqahFeatureStates.mockResolvedValue(ALL as never);
});

/** يهيّئ الأنواع ويرشّح طالباً ويرجع معرّف الترشيح */
async function nominated(body: Record<string, unknown> = {}): Promise<number> {
  await nominationsRoute.GET();
  const res = await nominate(body);
  expect(res.status).toBe(201);
  return (await json(res)).nomination.id as number;
}

describe("المشرف ممتحِن: ترشيح، نتيجة، نشر", () => {
  it("GET يبذر الأنواع ويرجع شكل الحلقة (mode=halaqah) بقواعد الخصم وcanManage", async () => {
    const res = await nominationsRoute.GET();
    expect(res.status).toBe(200);
    const body = await json(res);
    expect(body.mode).toBe("halaqah");
    expect(body.canManage).toBe(true);
    expect(body.types.length).toBeGreaterThan(0);
    expect(body.types[0].deductions).toEqual({ jali: 5, khafi: 2, taraddud: 1, nisyan: 3 });
    expect(world.mosqueTouched).toBe(1); // getHalaqah فقط لتحديد الفرع، لا ميزة الجامع ولا نتائجه
  });

  it("ترشيح ثم تسجيل مسوّدة: لا يراها الطالب ولا ولي الأمر، ولا شهادة", async () => {
    const id = await nominated();
    const res = await record({ nominationId: id, errors: { jali: 1 } }); // 95 ناجح
    expect(res.status).toBe(201);
    const body = await json(res);
    expect(body.result.score).toBe(95);
    expect(body.result.passed).toBe(true);
    expect(body.result.publishedAt).toBeNull();
    expect(body.certificate).toBeNull();
    expect(world.notified).toEqual([{ firstPublish: false, id: body.result.id }]);

    expect((await json(await studentExams.GET())).results).toEqual([]);
    expect((await json(await parentGet())).results).toEqual([]);
    expect(world.certs).toHaveLength(0);
  });

  it("النشر: يصل للطالب وولي أمره بلا ملاحظات الممتحن، وتصدر الشهادة باسم الطالب وسطر الجهة بالمشرفين", async () => {
    const id = await nominated();
    const res = await record({ nominationId: id, errors: { jali: 1 }, notes: "ملاحظة خاصة بالممتحن", publish: true });
    expect(res.status).toBe(201);
    const body = await json(res);
    expect(body.result.publishedAt).not.toBeNull();
    expect(body.certificate.holderName).toBe("طالب أ"); // الاسم الرئيسي = الطالب لا المشرف
    expect(body.certificate.issuerLine).toBe("حلقة أ — مشرف أ، مشرف ب");
    expect(world.notified.at(-1)?.firstPublish).toBe(true);

    for (const seen of [await json(await studentExams.GET()), await json(await parentGet())]) {
      expect(seen.results).toHaveLength(1);
      expect(seen.results[0].score).toBe(95);
      expect(seen.results[0].sessionDate).toBe("2026-12-15");
      expect(seen.results[0]).not.toHaveProperty("notes");
      expect(seen.results[0]).not.toHaveProperty("examinerId");
    }
    // الطالب وولي الأمر لا يلمسان جداول الجامع ولا ميزته
    const mosqueExams = await import("@/lib/mosque/exams-db");
    expect(mosqueExams.listPublishedResultsForStudent).not.toHaveBeenCalled();
  });

  it("مسوّدة ثم نشرها لاحقاً بنفس الترشيح: أول نشر فقط يشعِر والشهادة تصدر مرة واحدة", async () => {
    const id = await nominated();
    await record({ nominationId: id, errors: { jali: 1 } });
    const published = await record({ nominationId: id, errors: { jali: 1 }, publish: true });
    expect(published.status).toBe(201);
    expect(world.certs).toHaveLength(1);
    const again = await record({ nominationId: id, errors: {}, publish: true });
    expect(again.status).toBe(409); // المنشورة لا تُعدَّل ولا تُكرَّر شهادتها
    expect(world.certs).toHaveLength(1);
  });

  it("راسب منشور: يراه الطالب (لم يُجتز) بلا شهادة", async () => {
    const id = await nominated();
    const res = await record({ nominationId: id, errors: { jali: 10 }, publish: true }); // 50 < 60
    const body = await json(res);
    expect(body.result.passed).toBe(false);
    expect(body.certificate).toBeNull();
    expect(world.certs).toHaveLength(0);
    expect((await json(await studentExams.GET())).results[0].passed).toBe(false);
  });

  it("الدرجة تُحسب خادمياً: درجة مرسلة في الجسم لا تُعتمد", async () => {
    const id = await nominated();
    const body = await json(await record({ nominationId: id, errors: { nisyan: 2 }, score: 100, passed: true }));
    expect(body.result.score).toBe(94);
  });

  it("مدخلات سيئة: ترشيح مكرر 409، نطاق خاطئ 400، عدّادات غير صحيحة 400، ترشيح مجهول 404", async () => {
    const id = await nominated();
    expect((await nominate()).status).toBe(409);
    expect((await nominate({ juzFrom: 1, juzTo: 3 })).status).toBe(400);
    expect((await record({ nominationId: id, errors: { jali: -1 } })).status).toBe(400);
    expect((await record({ nominationId: 9999 })).status).toBe(404);
    expect((await record({})).status).toBe(400);
  });
});

describe("الصلاحية والميزة والعزل", () => {
  it("الميزة معطّلة: القائمة والترشيح والنتيجة 403 FEATURE_DISABLED، والطالب وولي الأمر 404", async () => {
    world.featureOn = false;
    access.getHalaqahFeatureStates.mockResolvedValue({ ...ALL, exams: false } as never);
    expect((await nominationsRoute.GET()).status).toBe(403);
    expect((await nominate()).status).toBe(403);
    expect((await record({ nominationId: 1 })).status).toBe(403);
    expect((await studentExams.GET()).status).toBe(404);
    expect((await parentGet()).status).toBe(404);
  });

  it("معلّم بلا «exams.manage»: الترشيح والتسجيل 403 PERMISSION_DENIED، والقراءة تعمل بلا canManage؛ ومعها يعمل", async () => {
    world.teacher = { ...assistant };
    world.grants = [{ key: "exams.manage", granted: false }];
    const denied = await nominate();
    expect(denied.status).toBe(403);
    expect((await json(denied)).code).toBe("PERMISSION_DENIED");
    expect((await record({ nominationId: 1 })).status).toBe(403);
    const list = await nominationsRoute.GET();
    expect(list.status).toBe(200);
    expect((await json(list)).canManage).toBe(false);

    world.grants = [{ key: "exams.manage", granted: true }];
    expect((await nominate()).status).toBe(201);
    expect((await json(await nominationsRoute.GET())).canManage).toBe(true);
  });

  it("عزل الحلقات: ترشيح/نتيجة/شهادات حلقة أخرى لا تُرى ولا تُكتب", async () => {
    const id = await nominated();
    await record({ nominationId: id, errors: {}, publish: true });
    expect(world.certs).toHaveLength(1);

    world.teacher = { ...otherSupervisor };
    expect((await record({ nominationId: id, publish: true })).status).toBe(404);
    expect((await nominate({ studentId: "s1" })).status).toBe(404); // طالب حلقة أ
    const mine = await json(await nominationsRoute.GET());
    expect(mine.nominations).toEqual([]);
    expect(mine.results).toEqual([]);
    expect(mine.certificates).toEqual([]);

    world.teacher = { ...supervisor };
    const own = await json(await nominationsRoute.GET());
    expect(own.nominations).toHaveLength(1);
    expect(own.certificates).toHaveLength(1);
  });

  it("حلقة جامع: مسار النتائج يذهب لفرع الجامع (لجنة الجلسة) ولا يلمس طبقة الحلقة", async () => {
    world.mosqueId = 5;
    const res = await record({ nominationId: 1, publish: true });
    expect(res.status).toBe(404);
    expect(world.mosqueTouched).toBeGreaterThan(0);
    expect(world.nominations).toHaveLength(0);
    expect(world.results).toHaveLength(0);
  });

  it("حلقة جامع: قائمة الاختبارات تتبع فرع الجامع (ميزته معطّلة ⇒ 404) لا الحلقة", async () => {
    world.mosqueId = 5;
    const res = await nominationsRoute.GET();
    expect(res.status).toBe(404);
    expect(world.types).toHaveLength(0);
  });
});

describe("التحقق العام من الشهادة", () => {
  it("شهادة حلقة: الاسم والإنجاز وسطر الجهة والصلاحية فقط — لا درجات ولا معرّفات", async () => {
    const id = await nominated();
    await record({ nominationId: id, errors: {}, publish: true });
    const code = world.certs[0].code as string;
    const res = await verify(code);
    expect(res.status).toBe(200);
    expect(await json(res)).toEqual({
      valid: true,
      kind: "student_exam",
      kindLabel: "شهادة إنجاز",
      issuer: "حلقة أ — مشرف أ، مشرف ب",
      holderName: "طالب أ",
      title: "حفظ الجزء 30",
      issuedAt: "2026-12-15",
    });
  });

  it("شهادة مسحوبة: valid=false، ورمز مجهول أو بشكل سيئ: 404", async () => {
    const id = await nominated();
    await record({ nominationId: id, errors: {}, publish: true });
    world.certs[0].revokedAt = "2026-12-16";
    expect((await json(await verify(world.certs[0].code as string))).valid).toBe(false);
    expect((await verify("ATHAR-unknown")).status).toBe(404);
    expect((await verify("bad code!")).status).toBe(404);
  });

  it("شهادة الجامع تُفضَّل وتحتفظ بشكلها (mosqueName) حين يوجد الرمز في الجدولين", async () => {
    world.mosqueCert = { valid: true, mosqueId: 5, mosqueName: "السلام", kind: "student_exam", holderName: "طالب ج", title: "حفظ الجزء 1", issuedAt: "2026-01-01" };
    const body = await json(await verify("ATHAR-mosque"));
    expect(body.mosqueName).toBe("السلام");
    expect(body).not.toHaveProperty("issuer");
  });
});
