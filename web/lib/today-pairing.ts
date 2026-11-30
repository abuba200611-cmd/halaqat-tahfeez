/*
  «من يسمّع الآن» (003 US1، FR-005): ترتيب تسميع لليوم بلا اشتراط جدول شهري.
  منطق نقي فوق generatePairs/DEFAULT_SETTINGS (lib/pairing.ts بلا تعديل).
  لا يكتب شيئاً في أي مكان: الواجهة هي التي تحفظ تفضيل الثبات بالمتصفح.

  الأولوية: جدول معتمد لليوم (إن وُجد) كما هو، وإلا توليد فوري من الحاضرين.
*/

import type { AttendanceStatus } from "./attendance";
import { DEFAULT_SETTINGS, generatePairs } from "./pairing";
import type { SavedScheduleDay, SavedSchedulePair, ScheduleStudent } from "./schedule";
import type { PairingSettings, Student } from "./types";

export type TodayPairsResult = {
  /** saved = من جدول معتمد، instant = مولَّد الآن من الحاضرين */
  source: "saved" | "instant";
  pairs: SavedSchedulePair[];
  /** من لا شريك له اليوم — يسمّعون للمعلّم */
  unmatched: ScheduleStudent[];
  /** too_few = أقل من طالبين حاضرين فلا أزواج */
  reason?: "too_few";
};

export type TodayPairsInput = {
  students: Student[];
  /** حضور اليوم كما يعيده GET /api/attendance (الحالة null = لم تُسجَّل) */
  attendanceRows: { studentId: string; status: AttendanceStatus | null }[];
  /** يوم اليوم من جدول شهري معتمد إن وُجد */
  savedToday: SavedScheduleDay | null;
  settings?: PairingSettings;
  /** نتيجة سابقة: تُتجنَّب أزواجها وتُرفع أولوية من بقي بلا شريك (زر «أعد الترتيب») */
  previous?: { pairs: { a: { id: string }; b: { id: string } }[]; unmatched: { id: string }[] } | null;
  /** يتجاهل الجدول المعتمد ويولّد فورياً (إعادة الترتيب) */
  forceInstant?: boolean;
};

/** من لا يحضر اليوم: غائب أو مستأذن */
const NOT_ATTENDING: readonly AttendanceStatus[] = ["absent", "excused"];

const ref = (s: { id: string; name: string }): ScheduleStudent => ({ id: s.id, name: s.name });

function pairKey(aId: string, bId: string): string {
  return aId < bId ? `${aId}|${bId}` : `${bId}|${aId}`;
}

export function resolveTodayPairs(input: TodayPairsInput): TodayPairsResult {
  const { students, attendanceRows, savedToday, settings = DEFAULT_SETTINGS, previous, forceInstant } = input;

  if (savedToday && !forceInstant) {
    return { source: "saved", pairs: savedToday.pairs, unmatched: savedToday.unmatched };
  }

  const away = new Set(
    attendanceRows.filter((r) => r.status !== null && NOT_ATTENDING.includes(r.status)).map((r) => r.studentId),
  );
  const present = students.filter((s) => s.active && !away.has(s.id));

  if (present.length < 2) {
    return { source: "instant", pairs: [], unmatched: present.map(ref), reason: "too_few" };
  }

  const prevPairs = new Set((previous?.pairs ?? []).map((p) => pairKey(p.a.id, p.b.id)));
  const prevAlone = new Set((previous?.unmatched ?? []).map((s) => s.id));
  const result = generatePairs(present, settings, {
    timesPaired: (a, b) => (prevPairs.has(pairKey(a, b)) ? 1 : 0),
    timesAlone: (id) => (prevAlone.has(id) ? 1 : 0),
  });

  return {
    source: "instant",
    pairs: result.pairs.map((p) => ({ a: ref(p.a), b: ref(p.b), overlapJuz: p.overlapJuz })),
    unmatched: result.unmatched.map(ref),
  };
}
