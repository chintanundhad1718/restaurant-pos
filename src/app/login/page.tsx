import type { Metadata } from "next";
import { Suspense } from "react";
import { LoginScreen } from "@/features/auth/login-screen";

export const metadata: Metadata = { title: "Log in" };

export default function LoginPage() {
  // useSearchParams() inside the screen needs a Suspense boundary.
  return (
    <Suspense>
      <LoginScreen />
    </Suspense>
  );
}
