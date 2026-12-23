"use client";

import { TeacherAuthScreen } from "./teacher-auth";
import { joinHalaqahPath } from "@/lib/teacher-invite";

/*
  صفحة /signup العامة — نفس شاشة دخول/تسجيل المعلّم بوضع "حساب جديد"
  افتراضياً (دعوة الزميل ?join= تعمل هنا كما كانت على "/"). بعد النجاح:
  تحميل كامل لـ"/" حيث الجلسة مضبوطة فتُفتح لوحة المعلّم مباشرة. ومن دخل بحساب
  قائم من رابط دعوة يذهب لصفحة الانضمام بدل أن يضيع الرمز.
*/
export function SignupForm({ initialJoinCode = "" }: { initialJoinCode?: string }) {
  return (
    <TeacherAuthScreen
      initialMode="register"
      initialJoinCode={initialJoinCode}
      onAuthenticated={(_teacher, mode) => {
        window.location.href = mode === "login" && initialJoinCode ? joinHalaqahPath(initialJoinCode) : "/";
      }}
    />
  );
}
