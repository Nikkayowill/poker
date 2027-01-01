"use client";

import { useState } from "react";
import type { Neighbours, PersonRow } from "@/lib/stackacres/people-page";
import { isSpeaker, speakerSheet } from "@/lib/stackacres/speech";
import styles from "./stackacres-people.module.css";

function PersonName({ id, name }: { id: string; name: string }) {
  return (
    <span className={`sa-people-name ${styles.name}`}>
      {isSpeaker(id) && <span className={styles.portrait} aria-hidden="true" style={{ backgroundImage: `url(${speakerSheet(id)})` }} />}
      {name}
    </span>
  );
}

/** Where the farmer stands with everyone in town. Nothing here is a button: it is a page to read. */
export function StackAcresPeople({ rows, readNeighbours }: { rows: readonly PersonRow[]; readNeighbours: () => Neighbours }) {
  // Read as the page is opened: nobody can be talked to while it is up.
  const [neighbours] = useState(readNeighbours);
  return (
    <>
      <p className="sa-sheet-note">
        Talk to people and bring them things they like.
        {rows.some((row) => row.story) && " Friends have more to say, and a story to tell."}
      </p>
      <ul className="sa-people">
        {rows.map((row) => (
          <li key={row.id} className={row.story?.waiting ? "has-news" : undefined}>
            <PersonName id={row.id} name={row.name} />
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
            {row.story && (row.story.waiting || row.story.told > 0) && (
              <span className="sa-people-story">
                <span aria-hidden="true">{"●".repeat(row.story.told)}{"○".repeat(row.story.of - row.story.told)}</span>{" "}
                {row.story.waiting ? "Has something to tell you." : row.story.told === row.story.of ? "Has told you their whole story." : `Story: ${row.story.told} of ${row.story.of} told.`}
              </span>
            )}
          </li>
        ))}
      </ul>
      <h3 className="sa-people-heading">Neighbours</h3>
      <p className="sa-sheet-note">They want nothing but company. Drop by now and then to hear how things are going.</p>
      <ul className="sa-people">
        {neighbours.met.map((row) => (
          <li key={row.id} className={row.waiting ? "has-news" : undefined}>
            <PersonName id={row.id} name={row.name} />
            <span className="sa-people-standing">Talked on {row.days} {row.days === 1 ? "day" : "days"}</span>
            <span className="sa-people-about">{row.about}</span>
            {row.advice && <span className="sa-people-detail">You told them: “{row.advice}.”</span>}
            {row.waiting && <span className="sa-people-story">Has something to tell you.</span>}
          </li>
        ))}
      </ul>
      {neighbours.unmet.length > 0 && <p className={`sa-sheet-note ${styles.name}`}>Still to meet: {neighbours.unmet.join(", ")}.</p>}
    </>
  );
}
