import type { Metadata } from "next";
import { Suspense } from "react";
import { ForgotPasswordScreen } from "@/features/auth/forgot-password-screen";

export const metadata: Metadata = { title: "Forgot password" };

export default function ForgotPasswordPage() {
  // useSearchParams() inside the screen needs a Suspense boundary.
  return (
    <Suspense>
      <ForgotPasswordScreen />
    </Suspense>
  );
}
