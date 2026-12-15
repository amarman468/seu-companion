import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "SEU Companion — Southeast University Student Hub",
    short_name: "SEU Companion",
    description:
      "Student academic and campus hub for Southeast University (SEU), Dhaka — 13 free public tools (CGPA, attendance, tuition, cover pages, CodeShare, SEU Quick Hub & Campus Guide, bus routes, all-department curricula) plus Student Pass Cloud Dashboard.",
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
