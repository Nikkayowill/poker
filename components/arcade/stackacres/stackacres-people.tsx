"use client";

import type { PersonRow } from "@/lib/stackacres/people-page";

/** Where the farmer stands with everyone in town who takes gifts. Nothing here is a button: it is a page to read. */
export function StackAcresPeople({ rows }: { rows: readonly PersonRow[] }) {
  return (
    <>
      <p className="sa-sheet-note">Talk to people and bring them things they like. Friends have more to say, and a story to tell.</p>
      <ul className="sa-people">
        {rows.map((row) => (
          <li key={row.id} className={row.story?.waiting ? "has-news" : undefined}>
            <span className="sa-people-name">{row.name}</span>
            <span className="sa-people-standing">{row.standing}</span>
            <span className="sa-people-about">{row.about}</span>
            <span className="sa-journal-meter" aria-hidden="true">
              <span style={{ width: `${Math.round(row.fill * 100)}%` }} />
            </span>
            <span className="sa-people-detail">
              {row.toNext === null ? "As close as can be." : `${row.toNext} more friendship ${row.toNext === 1 ? "point" : "points"} to the next step.`}
              {row.loved && ` Loved ${row.loved} you brought.`}
              {row.giftedToday && " Has had a gift today."}
            </span>
            {row.story && (
              <span className="sa-people-story">
                <span aria-hidden="true">{"●".repeat(row.story.told)}{"○".repeat(row.story.of - row.story.told)}</span>{" "}
                {row.story.waiting ? "Has something to tell you." : row.story.told === row.story.of ? "Has told you their whole story." : `Story: ${row.story.told} of ${row.story.of} told.`}
              </span>
            )}
          </li>
        ))}
      </ul>
    </>
  );
}
