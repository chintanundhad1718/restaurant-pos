import type { Metadata } from "next";
import { KitchenScreen } from "@/features/kitchen/kitchen-screen";

export const metadata: Metadata = { title: "Kitchen Display" };

export default function Page() {
  return <KitchenScreen />;
}
