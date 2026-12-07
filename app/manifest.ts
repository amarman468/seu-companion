import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "SEU Companion — Southeast University Student Hub",
    short_name: "SEU Companion",
    description:
      "100% free student academic and campus hub for Southeast University (SEU), Dhaka — CGPA, attendance, tuition, cover pages, bus routes, Advising Clash Solver, Exam Routine AI OCR & ATS Resume Studio.",
    start_url: "/",
    display: "standalone",
    background_color: "#0f1724",
    theme_color: "#0f1724",
    icons: [
      {
        src: "/favicon.ico",
        sizes: "any",
        type: "image/x-icon",
      },
    ],
  };
}
