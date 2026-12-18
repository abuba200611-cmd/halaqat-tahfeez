"use client";

import { createContext, useContext } from "react";
import type { TeacherNavCtx } from "@/lib/teacher-nav";

/*
  سياق تنقّل المعلّم (003): يحمل مستوى الحلقة وارتباطها بجامع وجاهزية الطابور
  ودور المعلّم لأي مكوّن عميل (تبويبات الأوراد، اليوم…) دون إعادة جلبها.
  القيمة الافتراضية آمنة: بلا مستوى ولا جامع ولا طابور (سلوك الحلقة الافتراضية).
*/

export type TeacherNavValue = TeacherNavCtx & {
  role: "supervisor" | "assistant" | null;
};

const DEFAULT_VALUE: TeacherNavValue = {
  stage: null,
  hasMosque: false,
  queueReady: false,
  access: null,
  role: null,
};

const TeacherNavContext = createContext<TeacherNavValue>(DEFAULT_VALUE);

export function TeacherNavProvider({ value, children }: { value: TeacherNavValue; children: React.ReactNode }) {
  return <TeacherNavContext.Provider value={value}>{children}</TeacherNavContext.Provider>;
}

export function useTeacherNav(): TeacherNavValue {
  return useContext(TeacherNavContext);
}
