/** The line a sheet shows after an action: it worked, it was refused, or it is still going through. */
export interface ActionNoteText {
  readonly tone: "paid" | "refused" | "pending";
  readonly text: string;
}

export function ActionNote({ note }: { note: ActionNoteText | null }) {
  if (!note) return null;
  return (
    <p className={`sa-contracts-note is-${note.tone}`} role={note.tone === "refused" ? "alert" : "status"}>
      {note.text}
    </p>
  );
}
