import type { Metadata, Viewport } from "next";
import { Inter } from "next/font/google";
import "./globals.css";
import { Providers } from "./providers";
import { SITE_URL } from "@/lib/constants";

const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
  display: "swap",
});

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: dark)", color: "#0f1724" },
    { media: "(prefers-color-scheme: light)", color: "#f8fafc" },
  ],
  colorScheme: "dark light",
  interactiveWidget: "resizes-content",
};

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: "SEU Companion — Your Student Hub at Southeast University",
    template: "%s | SEU Companion",
  },
  description:
    "SEU Companion is the all-in-one student companion app for Southeast University (SEU), Dhaka. Advising routine planner, CGPA calculator, AI study assistant, live bus tracker, faculty reviews, and community forum.",
  applicationName: "SEU Companion",
  keywords: [
    "SEU Companion",
    "Southeast University",
    "SEU",
    "SEU routine planner",
    "SEU advising planner",
    "SEU CGPA calculator",
    "SEU bus tracker",
    "Southeast University Dhaka",
    "student app",
  ],
  alternates: {
    canonical: "/",
  },
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      "max-snippet": -1,
      "max-image-preview": "large",
    },
  },
  ...(process.env.GOOGLE_SITE_VERIFICATION
    ? { verification: { google: process.env.GOOGLE_SITE_VERIFICATION } }
    : {}),
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: "SEU Companion",
  },
  openGraph: {
    title: "SEU Companion — Your Student Hub at Southeast University",
    description:
      "All-in-one student companion portal for Southeast University (SEU): advising routine planner, CGPA calculator, AI study assistant, live bus tracker, and forum.",
    url: SITE_URL,
    siteName: "SEU Companion",
    locale: "en_US",
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: "SEU Companion — Southeast University Student Hub",
    description:
      "Advising routine planner, CGPA calculator, AI study assistant, live bus tracker, and forum for Southeast University students.",
  },
};

const structuredData = {
  "@context": "https://schema.org",
  "@type": "WebApplication",
  name: "SEU Companion",
  alternateName: "Southeast University Companion",
  url: SITE_URL,
  applicationCategory: "EducationalApplication",
  operatingSystem: "Web",
  description:
    "All-in-one academic and campus companion portal for Southeast University (SEU) students in Dhaka, Bangladesh.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html
      lang="en"
      suppressHydrationWarning
      data-scroll-behavior="smooth"
      className={`${inter.variable} h-full antialiased`}
    >
      <body className="min-h-dvh flex flex-col font-sans overflow-x-clip">
        <script
          dangerouslySetInnerHTML={{
            __html: `try{if(localStorage.getItem("seu_theme")==="light"){document.documentElement.classList.add("light");document.documentElement.style.colorScheme="light";}}catch(e){}`,
          }}
        />
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(structuredData) }}
        />
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
