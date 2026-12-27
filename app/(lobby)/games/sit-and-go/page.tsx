import type { Metadata } from "next";
import { SitAndGoShell } from "@/components/sit-and-go/sit-and-go-shell";

export const metadata: Metadata = {
  title: "Sit & Go · StackChips",
};

export default function SitAndGoPage() {
  return <SitAndGoShell />;
}
