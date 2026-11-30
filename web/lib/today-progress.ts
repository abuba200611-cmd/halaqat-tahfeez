/*
  جملة «تقدّم اليوم» (003 US1): منطق نقي يحوّل أرقام الحضور والأوراد المنتظرة
  إلى جمل بسيطة للمعلّم. الأرقام لاتينية كما تعرضها بقية الواجهة. القيمة
  المجهولة (null: فشل الجلب) لا تُخترع لها جملة، فتختفي السطر بدل أن يكذب.
*/

export type TodayProgressInput = {
  /** عدد من سُجّلت لهم حالة حضور اليوم (أي حالة) */
  present: number | null | undefined;
  /** عدد طلاب الحلقة النشطين */
  total: number | null | undefined;
  /** أوراد جديدة تنتظر الاعتماد */
  pendingWards: number | null | undefined;
};

export type TodayProgress = {
  attendance: string | null;
  wards: string | null;
};

/** عدد صحيح غير سالب؛ غير الصالح (NaN، لانهائي، سالب) = 0 */
function clean(n: number): number {
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : 0;
}

const fmt = (n: number) => n.toLocaleString("en");

function attendanceLine(present: number | null | undefined, total: number | null | undefined): string | null {
  if (present == null || total == null) return null;
  const t = clean(total);
  if (t === 0) return "لا طلاب بعد";
  const p = Math.min(clean(present), t);
  if (p === 0) return "لم تسجّل حضور اليوم بعد";
  return `سجّلت حضور ${fmt(p)} من ${fmt(t)}`;
}

function wardsLine(pending: number | null | undefined): string | null {
  if (pending == null) return null;
  const n = clean(pending);
  if (n === 0) return "لا أوراد تنتظرك";
  if (n === 1) return "ورد واحد ينتظر اعتمادك";
  if (n === 2) return "وردان ينتظران اعتمادك";
  if (n <= 10) return `${fmt(n)} أوراد تنتظر اعتمادك`;
  return `${fmt(n)} ورداً ينتظر اعتمادك`;
}

export function summarizeToday(input: TodayProgressInput): TodayProgress {
  return {
    attendance: attendanceLine(input.present, input.total),
    wards: wardsLine(input.pendingWards),
  };
}
