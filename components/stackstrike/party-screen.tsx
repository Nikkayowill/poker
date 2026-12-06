"use client";

import { useEffect, useRef, useState } from "react";
import { browserSupabase } from "@/lib/supabase/browser-client";
import { createGuest, type CloseReason, type GuestSession } from "@/lib/stackstrike/net/client";
import { createHost, type HostSession } from "@/lib/stackstrike/net/host";
import type { RosterEntry } from "@/lib/stackstrike/net/protocol";
import { realtimeTransport } from "@/lib/stackstrike/net/realtime-transport";
import { inviteUrl, makeRoomCode, parseRoomCode } from "@/lib/stackstrike/net/room";
import { HUD_FONT } from "./hud-style";
import type { NetPlay } from "./stackstrike-scene";

/** Why a guest could not get in or was sent away, in words for a person. */
export function closeMessage(reason: CloseReason): string {
  switch (reason) {
    case "full":
      return "That room is full.";
    case "started":
      return "That run has already started.";
    case "version":
      return "That room is on a different version of the game. Reload and try again.";
    case "no-room":
      return "No room with that code. Check it and try again.";
    case "host-left":
      return "The host left, so the run is over.";
    case "host-silent":
      return "Lost the host. The run is over.";
    case "closed":
      return "The room closed.";
    case "left":
      return "";
  }
}

const PANEL: React.CSSProperties = {
  position: "absolute",
  inset: 0,
  zIndex: 6,
  display: "flex",
  flexDirection: "column",
  alignItems: "center",
  justifyContent: "center",
  gap: 12,
  padding: "16px 24px",
  textAlign: "center",
  color: "#e9f3d8",
  background: "rgba(10,6,24,.94)",
  fontFamily: HUD_FONT,
};

const BIG: React.CSSProperties = {
  padding: "10px 34px",
  fontSize: 18,
  fontWeight: 900,
  letterSpacing: "0.08em",
  color: "#06210f",
  background: "linear-gradient(#d7ff5a, #7be820 55%, #46bb1f)",
  border: "3px solid #06210f",
  borderRadius: 999,
};

const QUIET: React.CSSProperties = { background: "transparent", border: 0, color: "#e3e8ef", fontSize: 13, fontWeight: 700, textDecoration: "underline", textUnderlineOffset: 4, padding: "4px 8px" };

type Stage = "choose" | "hosting" | "joining";

interface Props {
  /** A code that came in on the link. */
  initialCode: string | null;
  /** Called from a tap, so the page can go fullscreen where that needs a tap. */
  onGesture: () => void;
  onBack: () => void;
  onStart: (play: NetPlay) => void;
  /** A run that just ended: the same room and the same people, waiting for the next start. */
  resume?: NetPlay | null;
}

/** The lobby: make a room and share its code, or type a code to join one, then wait for the host to start. */
export function PartyScreen({ initialCode, onGesture, onBack, onStart, resume = null }: Props) {
  const [stage, setStage] = useState<Stage>(resume ? (resume.role.kind === "host" ? "hosting" : "joining") : "choose");
  const [code, setCode] = useState(initialCode ?? "");
  const [room, setRoom] = useState<string | null>(resume?.room ?? null);
  const [roster, setRoster] = useState<RosterEntry[]>(() => (resume ? (resume.role.kind === "host" ? resume.role.host.roster : resume.role.guest.roster) : []));
  const [name, setName] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const hostRef = useRef<HostSession | null>(resume?.role.kind === "host" ? resume.role.host : null);
  const guestRef = useRef<GuestSession | null>(resume?.role.kind === "guest" ? resume.role.guest : null);
  const handedOver = useRef(false);
  /** What this screen is listening to, put down when it goes away. */
  const offs = useRef<(() => void)[]>([]);

  // Whatever is still open when the screen goes away is closed, unless the game took it.
  useEffect(
    () => () => {
      for (const off of offs.current) off();
      offs.current = [];
      if (handedOver.current) return;
      hostRef.current?.close();
      guestRef.current?.leave();
    },
    [],
  );

  // While waiting, the host and the guest check in on a timer: the host drops guests who went quiet, the guest notices a silent host.
  useEffect(() => {
    if (stage === "choose") return;
    const timer = window.setInterval(() => {
      hostRef.current?.advance(0.5);
      guestRef.current?.tick();
    }, 500);
    return () => window.clearInterval(timer);
  }, [stage]);

  const reset = (message = "") => {
    hostRef.current?.close();
    guestRef.current?.leave();
    hostRef.current = null;
    guestRef.current = null;
    setRoster([]);
    setRoom(null);
    setStage("choose");
    setError(message);
    setBusy(false);
  };

  const listenForStart = (session: GuestSession, roomCode: string) =>
    session.onState(() => {
      if (handedOver.current || session.playerId === null) return;
      handedOver.current = true;
      onStart({ room: roomCode, role: { kind: "guest", guest: session }, localPlayer: session.playerId, names: session.roster.map((entry) => entry.name) });
    });

  // Coming back after a run: listen again, and hand over again when the next run starts.
  useEffect(() => {
    if (!resume) return;
    if (resume.role.kind === "host") {
      offs.current.push(resume.role.host.onRoster((list) => setRoster(list)));
      return;
    }
    const guest = resume.role.guest;
    offs.current.push(guest.onRoster((list) => setRoster(list)));
    offs.current.push(guest.onClose((reason) => { if (!handedOver.current) reset(closeMessage(reason)); }));
    offs.current.push(listenForStart(guest, resume.room));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const host = async () => {
    const supabase = browserSupabase();
    if (!supabase) {
      setError("Playing together needs the online connection, which is not set up here.");
      return;
    }
    onGesture();
    setBusy(true);
    setError("");
    const roomCode = makeRoomCode();
    const session = createHost({ transport: realtimeTransport(supabase, roomCode), hostName: name || "Host" });
    hostRef.current = session;
    offs.current.push(session.onRoster((list) => setRoster(list)));
    try {
      await session.open();
      setRoom(roomCode);
      setRoster(session.roster);
      setStage("hosting");
    } catch {
      reset("Could not reach the game server. Check your connection and try again.");
    }
    setBusy(false);
  };

  const join = async () => {
    const roomCode = parseRoomCode(code);
    if (!roomCode) {
      setError("Room codes are five letters and numbers.");
      return;
    }
    const supabase = browserSupabase();
    if (!supabase) {
      setError("Playing together needs the online connection, which is not set up here.");
      return;
    }
    onGesture();
    setBusy(true);
    setError("");
    const session = createGuest({ transport: realtimeTransport(supabase, roomCode), name: name || "Player" });
    guestRef.current = session;
    offs.current.push(session.onRoster((list) => setRoster(list)));
    offs.current.push(
      session.onClose((reason) => {
        if (!handedOver.current) reset(closeMessage(reason));
      }),
    );
    offs.current.push(listenForStart(session, roomCode));
    try {
      await session.join();
      setRoom(roomCode);
      setRoster(session.roster);
      setStage("joining");
    } catch (failure) {
      if (guestRef.current === session && session.status !== "closed") reset(failure instanceof Error ? failure.message : "Could not join.");
    }
    setBusy(false);
  };

  const start = () => {
    const session = hostRef.current;
    if (!session || session.roster.length < 2) return;
    session.start();
    handedOver.current = true;
    onStart({ room: room ?? "", role: { kind: "host", host: session }, localPlayer: 0, names: session.roster.map((entry) => entry.name) });
  };

  const link = room && typeof window !== "undefined" ? inviteUrl(window.location.origin, room) : "";
  const copy = async () => {
    try {
      if (navigator.share && window.matchMedia("(pointer: coarse)").matches) await navigator.share({ title: "StackDead", text: `Join my StackDead run with code ${room}`, url: link });
      else await navigator.clipboard.writeText(link);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Sharing was cancelled or is not allowed; the code is on screen anyway.
    }
  };

  return (
    <div data-testid="stackstrike-party" style={PANEL}>
      <div style={{ fontSize: 22, fontWeight: 900, letterSpacing: "0.06em" }}>PLAY TOGETHER</div>

      {stage === "choose" && (
        <>
          <input
            aria-label="Your name"
            placeholder="Your name"
            maxLength={16}
            value={name}
            onChange={(event) => setName(event.target.value)}
            style={{ width: 220, padding: "8px 12px", borderRadius: 10, border: "1px solid rgba(255,255,255,.25)", background: "rgba(255,255,255,.08)", color: "#fff", font: `700 14px ${HUD_FONT}`, textAlign: "center" }}
          />
          <button type="button" data-testid="stackstrike-host-game" disabled={busy} onClick={host} style={BIG}>
            HOST A GAME
          </button>
          <div style={{ fontSize: 12, color: "#aab2bf" }}>or join a friend</div>
          <div style={{ display: "flex", gap: 8 }}>
            <input
              aria-label="Room code"
              data-testid="stackstrike-code"
              placeholder="CODE"
              maxLength={8}
              value={code}
              autoCapitalize="characters"
              autoCorrect="off"
              spellCheck={false}
              onChange={(event) => setCode(event.target.value.toUpperCase())}
              style={{ width: 130, padding: "8px 12px", borderRadius: 10, border: "1px solid rgba(255,255,255,.25)", background: "rgba(255,255,255,.08)", color: "#fff", font: `900 20px ${HUD_FONT}`, letterSpacing: "0.2em", textAlign: "center" }}
            />
            <button type="button" data-testid="stackstrike-join" disabled={busy} onClick={join} style={{ ...BIG, padding: "8px 22px", fontSize: 16 }}>
              JOIN
            </button>
          </div>
        </>
      )}

      {stage !== "choose" && (
        <>
          <div style={{ fontSize: 12, color: "#aab2bf" }}>{stage === "hosting" ? "Tell your friends this code" : "You are in room"}</div>
          <div data-testid="stackstrike-room" style={{ fontSize: 44, fontWeight: 900, letterSpacing: "0.22em", color: "#d7ff5a", textShadow: "0 3px 0 #1b6a12" }}>
            {room}
          </div>
          {stage === "hosting" && (
            <button type="button" onClick={copy} style={{ ...QUIET, fontSize: 14 }}>
              {copied ? "Link copied" : "Copy invite link"}
            </button>
          )}
          <ul data-testid="stackstrike-roster" style={{ listStyle: "none", margin: 0, padding: 0, display: "flex", flexDirection: "column", gap: 4, minWidth: 220 }}>
            {roster.map((entry) => (
              <li key={entry.pid} style={{ padding: "6px 14px", borderRadius: 10, background: "rgba(255,255,255,.08)", fontWeight: 800, fontSize: 15 }}>
                {entry.name}
                {entry.seat === 0 ? " (host)" : ""}
              </li>
            ))}
          </ul>
          {stage === "hosting" ? (
            <button type="button" data-testid="stackstrike-start" disabled={roster.length < 2} onClick={start} style={{ ...BIG, opacity: roster.length < 2 ? 0.5 : 1 }}>
              {roster.length < 2 ? "WAITING FOR PLAYERS" : "START"}
            </button>
          ) : (
            <div style={{ fontSize: 13, color: "#aab2bf" }}>Waiting for the host to start…</div>
          )}
        </>
      )}

      {error && (
        <div role="alert" style={{ color: "#ff8f8f", fontSize: 13, maxWidth: 320 }}>
          {error}
        </div>
      )}
      <button type="button" onClick={() => (stage === "choose" ? onBack() : reset())} style={QUIET}>
        {stage === "choose" ? "Back" : "Leave room"}
      </button>
    </div>
  );
}
