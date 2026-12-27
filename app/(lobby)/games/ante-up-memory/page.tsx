import { redirect } from "next/navigation";

/** Old URL, kept as a redirect for existing links. */
export default function AnteUpMemoryRedirect() {
  redirect("/games/memory");
}
