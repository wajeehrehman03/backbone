import { ImageResponse } from "next/og";

export const alt = "Backbone — reliability gate for company AI assistants";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function Image() {
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", justifyContent: "center", gap: 28, padding: 80, background: "#0f1222", color: "#f4f5fb", fontFamily: "sans-serif" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 18, fontSize: 36, fontWeight: 600 }}>
          <div style={{ width: 52, height: 52, borderRadius: 14, background: "#5b5bd6" }} />
          Backbone
        </div>
        <div style={{ fontSize: 72, fontWeight: 700, lineHeight: 1.05, letterSpacing: -2 }}>Your bot shouldn’t fold under pressure.</div>
        <div style={{ fontSize: 32, color: "#a9adc6" }}>
          Test your assistant against your own policy, harden it with proof, and gate releases in CI.
        </div>
      </div>
    ),
    size,
  );
}
