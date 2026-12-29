"use client";

import { useEffect, useState, type ComponentType } from "react";
import { CheckCircle2, Circle, Clock, XCircle } from "lucide-react";
import { tapSound } from "@/lib/audio/ui-sounds";
import { useArcadeSound } from "@/components/arcade/use-arcade-sound";
import { FloorBackLink } from "@/components/arcade/floor-back-link";

type ArchiveStatus = "not-started" | "active" | "won" | "lost";
interface ArchiveDay {
  day: string;
  puzzleNumber: number;
  status: ArchiveStatus;
}

const STATUS_ICON: Record<ArchiveStatus, typeof CheckCircle2> = {
  won: CheckCircle2,
  lost: XCircle,
  active: Clock,
  "not-started": Circle,
};

const STATUS_LABEL: Record<ArchiveStatus, string> = {
  won: "Solved",
  lost: "Missed",
  active: "In progress",
  "not-started": "Not played",
};

/** The list of missed days, shared by the two daily puzzles. */
export function DailyArchive({ game, name, Board }: {
  game: "connections" | "word-stack";
  name: string;
  Board: ComponentType<{ day: string; onExit: () => void }>;
}) {
  useArcadeSound({ gameSounds: true });
  const [days, setDays] = useState<ArchiveDay[] | null>(null);
  const [selectedDay, setSelectedDay] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (selectedDay) return;
    let cancelled = false;
    void (async () => {
      try {
        const response = await fetch(`/api/arcade/${game}/archive`, { cache: "no-store" });
        const data = (await response.json().catch(() => null)) as ArchiveDay[] | { error?: string } | null;
        if (cancelled) return;
        if (!response.ok || !Array.isArray(data)) {
          setError((data as { error?: string } | null)?.error ?? "Could not load the archive.");
          return;
        }
        setDays(data);
      } catch {
        if (!cancelled) setError("Could not reach the archive. Check your connection.");
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [game, selectedDay]);

  if (selectedDay) {
    return <Board day={selectedDay} onExit={() => setSelectedDay(null)} />;
  }

  return (
    <main className="arcade-page puzzle-shell">
      <header className="arcade-page-header">
        <div className="arcade-page-header-copy">
          <div className="arcade-page-back-row">
            <FloorBackLink />
          </div>
          <h1>{name} Archive</h1>
          <p>Every day you missed, free to play.</p>
        </div>
      </header>

      {error && <p className="puzzle-notice puzzle-notice-on">{error}</p>}

      {!days && !error && <p className="puzzle-loading">Loading the archive…</p>}

      {days && days.length === 0 && <p className="puzzle-loading">Nothing missed yet — check back tomorrow.</p>}

      {days && days.length > 0 && (
        <ul className="puzzle-archive-list">
          {days.map((entry) => {
            const Icon = STATUS_ICON[entry.status];
            return (
              <li key={entry.day}>
                <button
                  type="button"
                  className={`puzzle-archive-row puzzle-archive-row-${entry.status}`}
                  onClick={() => { tapSound(); setSelectedDay(entry.day); }}
                >
                  <span className="puzzle-archive-row-main">
                    <strong>Puzzle #{entry.puzzleNumber}</strong>
                    <span className="puzzle-archive-row-day">{entry.day}</span>
                  </span>
                  <span className="puzzle-archive-row-status">
                    <Icon size={15} aria-hidden="true" />
                    {STATUS_LABEL[entry.status]}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </main>
  );
}
