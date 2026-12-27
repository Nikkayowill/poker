"use client";

import { useEffect, useState } from "react";

export function NextPuzzleCountdown({ deadline }: { deadline: number }) {
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  const total = Math.floor(Math.max(0, deadline - now) / 1000);
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const seconds = total % 60;
  const pad = (value: number) => String(value).padStart(2, "0");

  return (
    <p className="puzzle-countdown">
      Next puzzle in <strong>{hours}:{pad(minutes)}:{pad(seconds)}</strong>
    </p>
  );
}
