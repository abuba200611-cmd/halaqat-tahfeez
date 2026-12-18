import type { Metadata } from "next";
import { SignupForm } from "@/components/signup-form";

export const metadata: Metadata = {
  title: "إنشاء حساب معلّم — أثر",
  description: "أنشئ حسابك وابدأ إدارة حلقتك في منصة أثر.",
};

export default async function SignupPage({
  searchParams,
}: {
  searchParams: Promise<{ join?: string }>;
}) {
  const join = (await searchParams).join?.trim() ?? "";
  return <SignupForm initialJoinCode={join} />;
}
