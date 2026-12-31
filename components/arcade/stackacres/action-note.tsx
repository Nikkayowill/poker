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

/**
 * The same line, for between the title and Done in an `sa-sheet-head`. Both stick to the top, so a note placed below
 * the header covers Done once the sheet scrolls. The margin cancels the note's own top margin.
 */
export function HeaderActionNote({ note }: { note: ActionNoteText | null }) {
  if (!note) return null;
  return (
    <div style={{ flex: "1 1 0", minWidth: 0, marginTop: -12 }}>
      <ActionNote note={note} />
    </div>
  );
}
