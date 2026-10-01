import type { Metadata } from "next";
import { Inter } from "next/font/google";
import "./globals.css";

const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
  display: "swap",
});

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
  openGraph: {
    title: "SEU Companion",
    description: "Your all-in-one student hub at Southeast University",
    type: "website",
  },
};

import { Providers } from "./providers";

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${inter.variable} h-full antialiased`}>
      <body className="min-h-full flex flex-col font-sans">
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
