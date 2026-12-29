import type { CSSProperties } from "react";

/** A full-screen layer over the game: the title screen, the rotate screen and the lost-connection notice. */
export const COVER: CSSProperties = {
  position: "absolute",
  inset: 0,
  zIndex: 5,
  display: "flex",
  flexDirection: "column",
  alignItems: "center",
  justifyContent: "center",
  gap: 14,
  padding: "16px 24px",
  textAlign: "center",
  color: "#e6edf3",
  background: "#050506",
};
