import type { Metadata, Viewport } from "next";
import { Inter } from "next/font/google";
import "./globals.css";
import { Providers } from "./providers";

const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
  display: "swap",
});

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#0f1724",
  colorScheme: "dark",
  interactiveWidget: "resizes-content",
};

export const metadata: Metadata = {
  title: "SEU Companion — Your Student Hub at Southeast University",
  description:
    "The ultimate student companion app for Southeast University. Class routines, CGPA calculator, AI study assistant, community forum, and more — all in one place.",
  keywords: [
    "Southeast University",
    "SEU",
    "student app",
    "CGPA calculator",
    "class routine",
    "study assistant",
  ],
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: "SEU Companion",
  },
  openGraph: {
    title: "SEU Companion",
    description: "Your all-in-one student hub at Southeast University",
    type: "website",
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html
      lang="en"
      data-scroll-behavior="smooth"
      className={`${inter.variable} h-full antialiased`}
    >
      <body className="min-h-dvh flex flex-col font-sans overflow-x-clip">
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
