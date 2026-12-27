import type { Metadata } from "next";
import { ConnectionsBoard } from "@/components/arcade/connections-board";

export const metadata: Metadata = {
  title: "Connections · StackChips",
};

export default function ConnectionsPage() {
  return <ConnectionsBoard />;
}
