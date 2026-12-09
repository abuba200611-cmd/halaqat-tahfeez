import type { Metadata } from "next";
import { RegisterMosqueForm } from "@/components/register-mosque-form";

export const metadata: Metadata = {
  title: "تسجيل جامع — أثر",
  description: "أرسل طلب تسجيل جامعك في منصة أثر.",
};

export default function RegisterMosquePage() {
  return <RegisterMosqueForm />;
}
