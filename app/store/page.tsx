import type { Metadata } from "next";
import { StorePageClient } from "./store-page-client";

export const metadata: Metadata = {
  title: "Support StackChips",
};

export default function StorePage() {
  return <StorePageClient />;
}
