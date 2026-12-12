import type { Metadata } from "next";
import { Suspense } from "react";
import { PosScreen } from "@/features/pos/components/pos-screen";

export const metadata: Metadata = { title: "POS / New Order" };

export default function Page() {
  return (
    <Suspense>
      <PosScreen />
    </Suspense>
  );
}
