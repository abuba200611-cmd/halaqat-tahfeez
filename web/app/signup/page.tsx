import type { Metadata } from "next";
import { joinCodeFromParam } from "@/lib/teacher-invite";
import { SignupForm } from "@/components/signup-form";

export const metadata: Metadata = {
  title: "إنشاء حساب معلّم — أثر",
  description: "أنشئ حسابك وابدأ إدارة حلقتك في منصة أثر.",
};

export default async function SignupPage({
  searchParams,
}: {
  searchParams: Promise<{ join?: string | string[] }>;
}) {
  const join = joinCodeFromParam((await searchParams).join);
  return <SignupForm initialJoinCode={join} />;
}
