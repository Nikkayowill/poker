import type { Metadata } from "next";
import { ConnectionsArchive } from "@/components/arcade/connections-archive";

export const metadata: Metadata = {
  title: "Connections Archive · StackChips",
};

export default function ConnectionsArchivePage() {
  return <ConnectionsArchive />;
}
