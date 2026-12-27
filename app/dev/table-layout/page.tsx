import { TableAnchorsDebug } from "@/components/table/scene/table-anchors-debug";
import { DESKTOP_LANDSCAPE_FRAME, MOBILE_LANDSCAPE_FRAME } from "@/lib/scene/table-anchors";

export default function TableLayoutDevPage() {
  return (
    <div style={{ background: "#08090c", minHeight: "100vh", padding: 24, display: "flex", flexDirection: "column", gap: 32 }}>
      <div style={{ color: "#f4f4f4", font: "16px system-ui, sans-serif" }}>
        2.5D table geometry &mdash; seat3/seat4 are locked to <code>SEAT_ART_SLOT</code>;
        seat1/seat2/seat5 are hand-tuned in <code>SEAT_ART_OVERRIDES</code>, both in{" "}
        <code>lib/scene/seat-art.ts</code>. Edit and save to see it update.
      </div>
      <TableAnchorsDebug frame={DESKTOP_LANDSCAPE_FRAME} label="Desktop landscape (1600x900)" seatArt="character4" />
      <TableAnchorsDebug frame={MOBILE_LANDSCAPE_FRAME} label="Mobile landscape (844x390)" seatArt="character4" />
    </div>
  );
}
