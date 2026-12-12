import type { Metadata } from "next";
import { TablesScreen } from "@/features/tables/tables-screen";

export const metadata: Metadata = { title: "Tables" };

export default function Page() {
  return <TablesScreen />;
}
