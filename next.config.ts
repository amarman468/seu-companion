import type { NextConfig } from "next";

const rawDevOrigins = (process.env.ALLOWED_DEV_ORIGIN ?? "")
  .split(",")
  .map((s) => s.trim())
  .filter(Boolean);
const devHostnames = rawDevOrigins.map((entry) =>
  entry.replace(/^https?:\/\//i, "").replace(/\/.*$/, "").replace(/:\d+$/, "")
);
const devActionOrigins = rawDevOrigins.map((entry) =>
  entry.replace(/^https?:\/\//i, "").replace(/\/.*$/, "")
);
const isDev = process.env.NODE_ENV !== "production";

const nextConfig: NextConfig = {
  ...(isDev ? { allowedDevOrigins: ["localhost", ...devHostnames] } : {}),
  images: {
    remotePatterns: [
      {
        protocol: "https",
        hostname: "lh3.googleusercontent.com",
      },
      {
        protocol: "https",
        hostname: "*.public.blob.vercel-storage.com",
      },
    ],
  },
  experimental: {
    serverActions: {
      bodySizeLimit: "6mb",
      ...(isDev && devActionOrigins.length > 0
        ? { allowedOrigins: ["localhost:3000", ...devActionOrigins] }
        : {}),
    },
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          {
            key: "X-Frame-Options",
            value: "DENY",
          },
          {
            key: "X-Content-Type-Options",
            value: "nosniff",
          },
          {
            key: "Referrer-Policy",
            value: "strict-origin-when-cross-origin",
          },
          {
            key: "Permissions-Policy",
            value: "camera=(self), microphone=(), geolocation=(self)",
          },
          ...(process.env.NODE_ENV === "production"
            ? [{ key: "Strict-Transport-Security", value: "max-age=31536000" }]
            : []),
        ],
      },
      {
        source: "/sw.js",
        headers: [
          { key: "Cache-Control", value: "no-cache, no-store, must-revalidate" },
          { key: "Service-Worker-Allowed", value: "/" },
        ],
      },
    ];
  },
};

export default nextConfig;
