import type { Metadata, Viewport } from "next";
import { Inter, JetBrains_Mono } from "next/font/google";
import "./globals.css";
import { Providers } from "./providers";
import { SITE_URL } from "@/lib/constants";

const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
  display: "swap",
});

const jetbrainsMono = JetBrains_Mono({
  variable: "--font-jetbrains-mono",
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
    default: "SEU Companion — Free All-in-One Student Hub for Southeast University",
    template: "%s | SEU Companion",
  },
  description:
    "100% free student companion app for Southeast University (SEU), Dhaka. Advising clash solver, CGPA & tuition calculators, cover page & ATS resume PDF generators, bus route map + live GPS, AI Study Studio, 318 faculty directory, and campus forum.",
  applicationName: "SEU Companion",
  keywords: [
    "SEU Companion",
    "Southeast University",
    "SEU",
    "SEU routine planner",
    "SEU advising planner",
    "SEU CGPA calculator",
    "SEU cover page generator",
    "SEU bus tracker",
    "SEU bus routes",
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
    title: "SEU Companion — Free Student Hub for Southeast University",
    description:
      "11 zero-login student tools + cloud-synced Advising Planner, Exam Routine AI OCR, ATS Resume Studio, AI Study Studio, Smart Quizzes, Live Bus GPS & 318 Faculty Reviews — 100% free forever.",
    url: SITE_URL,
    siteName: "SEU Companion",
    locale: "en_US",
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: "SEU Companion — Southeast University Student Hub",
    description:
      "Advising planner, free PDF cover page & ATS resume builders, CGPA/tuition calculators, live bus tracker, and AI Study Studio for SEU students.",
  },
};

const structuredData = {
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "Organization",
      "@id": `${SITE_URL}/#organization`,
      name: "SEU Companion",
      url: SITE_URL,
      description:
        "Community-built, 100% free academic and campus utility platform for Southeast University (SEU) students in Dhaka, Bangladesh.",
    },
    {
      "@type": "WebSite",
      "@id": `${SITE_URL}/#website`,
      url: SITE_URL,
      name: "SEU Companion",
      publisher: { "@id": `${SITE_URL}/#organization` },
      potentialAction: {
        "@type": "SearchAction",
        target: `${SITE_URL}/tools/course-catalog?q={search_term_string}`,
        "query-input": "required name=search_term_string",
      },
    },
    {
      "@type": "WebApplication",
      "@id": `${SITE_URL}/#webapp`,
      name: "SEU Companion",
      alternateName: "Southeast University Companion",
      url: SITE_URL,
      applicationCategory: "EducationalApplication",
      operatingSystem: "Web",
      offers: {
        "@type": "Offer",
        price: "0",
        priceCurrency: "BDT",
      },
      description:
        "All-in-one academic and campus companion portal for Southeast University (SEU) students in Dhaka, Bangladesh.",
    },
  ],
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html
      lang="en"
      suppressHydrationWarning
      data-scroll-behavior="smooth"
      className={`${inter.variable} ${jetbrainsMono.variable} h-full antialiased`}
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
