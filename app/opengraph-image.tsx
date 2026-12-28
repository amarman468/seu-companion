import { ImageResponse } from "next/og";
import { PUBLIC_TOOLS } from "@/lib/seo";

export const alt = "SEU Companion — All-in-One Student Hub for Southeast University";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function OpenGraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          padding: "56px 64px",
          background: "linear-gradient(135deg, #0b1220 0%, #162944 55%, #0f1724 100%)",
          color: "#f8fafc",
          fontFamily: "system-ui, -apple-system, sans-serif",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <div style={{ display: "flex", alignItems: "center", gap: "16px" }}>
            <div
              style={{
                width: "56px",
                height: "56px",
                borderRadius: "16px",
                background: "linear-gradient(135deg, #f59e0b, #fbbf24)",
                color: "#0f172a",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                fontWeight: 900,
                fontSize: "24px",
              }}
            >
              SEU
            </div>
            <div style={{ display: "flex", flexDirection: "column" }}>
              <span style={{ fontSize: "24px", fontWeight: 800, letterSpacing: "-0.02em" }}>
                SEU Companion
              </span>
              <span style={{ fontSize: "15px", color: "#94a3b8" }}>
                Southeast University · Tejgaon, Dhaka
              </span>
            </div>
          </div>

          <div
            style={{
              padding: "10px 20px",
              borderRadius: "999px",
              background: "rgba(245, 158, 11, 0.16)",
              border: "1px solid rgba(245, 158, 11, 0.45)",
              color: "#fbbf24",
              fontSize: "16px",
              fontWeight: 700,
            }}
          >
            {`${PUBLIC_TOOLS.length} Free Public Tools + Student Pass`}
          </div>
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: "18px", maxWidth: "980px" }}>
          <div
            style={{
              fontSize: "62px",
              fontWeight: 900,
              lineHeight: 1.08,
              letterSpacing: "-0.03em",
            }}
          >
            Everything Every SEU Student Needs — In One Place.
          </div>
          <div style={{ fontSize: "24px", color: "#cbd5e1", lineHeight: 1.4 }}>
            {`${PUBLIC_TOOLS.length} instant public tools + Past Question Bank, UniChat, Campus Mart, Campus To-Let, Advising Clash Solver, Exam Routine AI OCR, ATS Resume Studio, AI Study Studio & Live Bus GPS.`}
          </div>
        </div>

        <div style={{ display: "flex", gap: "14px", flexWrap: "wrap" }}>
          {[
            "Advising Clash Solver",
            "Free PDF Cover Pages",
            "Campus To-Let",
            "8 Bus Routes + Live GPS",
            "AI Study Studio",
            "Blood Bank & CP",
          ].map((pill) => (
            <div
              key={pill}
              style={{
                padding: "10px 18px",
                borderRadius: "12px",
                background: "rgba(255, 255, 255, 0.08)",
                border: "1px solid rgba(148, 163, 184, 0.22)",
                color: "#e2e8f0",
                fontSize: "16px",
                fontWeight: 600,
              }}
            >
              {pill}
            </div>
          ))}
        </div>
      </div>
    ),
    { ...size }
  );
}
