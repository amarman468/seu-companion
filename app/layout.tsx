import type { Metadata, Viewport } from "next";
import { Inter, JetBrains_Mono } from "next/font/google";
import "./globals.css";
import { Providers } from "./providers";
import { SITE_URL } from "@/lib/constants";
import { PUBLIC_TOOLS } from "@/lib/seo";
import { getLiveAppSettings, getLiveUiConfig } from "@/lib/site-config";

function serializeJsonLd(data: unknown): string {
  return JSON.stringify(data)
    .replace(/</g, "\\u003c")
    .replace(/>/g, "\\u003e")
    .replace(/&/g, "\\u0026");
}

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
    { media: "(prefers-color-scheme: light)", color: "#f4f6fa" },
    { media: "(prefers-color-scheme: dark)", color: "#0b1220" },
  ],
  colorScheme: "dark light",
  interactiveWidget: "resizes-content",
};

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: "SEU Companion — All-in-One Student Hub for Southeast University",
    template: "%s | SEU Companion",
  },
  description:
    `Student companion app for Southeast University (SEU), Dhaka. ${PUBLIC_TOOLS.length} free instant tools (CGPA, attendance, tuition, cover page PDF, CodeShare, Hackathons BD, SEU Quick Hub & Campus Guide, bus map, all-department course catalog) plus the SEU Student Pass for Question Bank, UniChat, Campus Mart, Campus To-Let, Advising OCR, Exam Routine, ATS Resume Studio, AI Study Studio & live bus GPS.`,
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
    "SEU Campus To-Let",
    "Southeast University Dhaka",
    "student app",
  ],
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
    title: "SEU Companion — All-in-One Student Hub for Southeast University",
    description:
      `${PUBLIC_TOOLS.length} free zero-login student tools + SEU Student Pass for Question Bank, UniChat, Campus Mart, Campus To-Let, Advising Planner, Exam Routine AI OCR, ATS Resume Studio, AI Study Studio, Smart Quizzes, Live Bus GPS & Live SEU Faculty Reviews.`,
    url: SITE_URL,
    siteName: "SEU Companion",
    locale: "en_US",
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: "SEU Companion — Southeast University Student Hub",
    description:
      `${PUBLIC_TOOLS.length} free SEU tools (CGPA, 75% attendance, tuition, cover page PDF, CodeShare, SEU Hub & Campus Guide, bus map) + SEU Student Pass for Question Bank, UniChat, Campus To-Let, AI Study Studio, UMS OCR, Exam Routine & ATS Resume Builder.`,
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
        `Student-built academic and campus utility platform for Southeast University (SEU) students in Dhaka, Bangladesh, with ${PUBLIC_TOOLS.length} free public tools and a Cloud Student Pass.`,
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

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const [siteSettings, uiConfig] = await Promise.all([
    getLiveAppSettings(),
    getLiveUiConfig(),
  ]);
  const defaultThemeMode = uiConfig.theme.defaultMode;
  return (
    <html
      lang="en"
      suppressHydrationWarning
      data-scroll-behavior="smooth"
      data-accent={uiConfig.theme.accentPreset}
      data-surface={uiConfig.theme.surfaceStyle}
      data-radius={uiConfig.theme.radiusScale}
      data-density={uiConfig.theme.density}
      data-reduced-motion={uiConfig.theme.reducedMotion ? "true" : undefined}
      className={`${inter.variable} ${jetbrainsMono.variable} h-full antialiased`}
    >
      <body className="min-h-svh flex flex-col font-sans overflow-x-clip">
        <script
          dangerouslySetInnerHTML={{
            __html: `try{var s=localStorage.getItem("seu_theme");var d=${JSON.stringify(defaultThemeMode)};var useLight=s==="light"||(!s&&(d==="light"||(d==="system"&&window.matchMedia("(prefers-color-scheme: light)").matches)));if(useLight){document.documentElement.classList.add("light");document.documentElement.classList.remove("dark");document.documentElement.style.colorScheme="light";document.querySelectorAll('meta[name="theme-color"]').forEach(function(m){m.setAttribute("content","#f4f6fa");});}else{document.documentElement.classList.remove("light");document.documentElement.classList.add("dark");document.documentElement.style.colorScheme="dark";document.querySelectorAll('meta[name="theme-color"]').forEach(function(m){m.setAttribute("content","#0b1220");});}}catch(e){}`,
          }}
        />
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: serializeJsonLd(structuredData) }}
        />
        <Providers siteSettings={siteSettings} uiConfig={uiConfig}>
          {children}
        </Providers>
      </body>
    </html>
  );
}
