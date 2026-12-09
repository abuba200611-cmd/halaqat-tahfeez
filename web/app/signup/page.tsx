import type { Metadata } from "next";
import { SignupForm } from "@/components/signup-form";

export const metadata: Metadata = {
  title: "إنشاء حساب معلّم — أثر",
  description: "أنشئ حسابك وابدأ إدارة حلقتك في منصة أثر.",
};

export default function SignupPage() {
  return <SignupForm />;
}
