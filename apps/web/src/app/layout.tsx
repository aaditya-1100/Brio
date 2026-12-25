import type { Metadata } from "next";
import { Inter, JetBrains_Mono } from "next/font/google";
import "./globals.css";

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-sans",
  display: "swap",
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  variable: "--font-mono",
  display: "swap",
});

const SITE_URL = (
  process.env.NEXT_PUBLIC_SITE_URL || "https://brio-flow.vercel.app"
).replace(/\/$/, "");

const DEFAULT_TITLE =
  "Brio — Visual Bug Reporter & 1-Click GitHub Issue Creator";
const DEFAULT_DESCRIPTION =
  "Brio bug reporter is a free Chrome extension for GitHub bug reporting. Capture visual bugs to GitHub Issues with annotated screenshots, tab video, console logs, and network telemetry.";

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: DEFAULT_TITLE,
    template: "%s | Brio",
  },
  applicationName: "Brio",
  description: DEFAULT_DESCRIPTION,
  keywords: [
    "Brio bug reporter",
    "visual bug reporter",
    "capture visual bugs to GitHub Issues",
    "Chrome extension for GitHub bug reporting",
    "1-click GitHub Issue creator",
    "Chrome bug recorder",
    "developer bug reporting tool",
    "free Jam.dev alternative",
  ],
  authors: [{ name: "Brio" }],
  creator: "Brio",
  publisher: "Brio",
  alternates: {
    canonical: "/",
  },
  openGraph: {
    title: DEFAULT_TITLE,
    description: DEFAULT_DESCRIPTION,
    url: SITE_URL,
    siteName: "Brio",
    locale: "en_US",
    type: "website",
    images: [
      {
        url: "/og-image.png",
        width: 1200,
        height: 630,
        type: "image/png",
        alt: DEFAULT_TITLE,
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: DEFAULT_TITLE,
    description: DEFAULT_DESCRIPTION,
    images: [
      {
        url: "/og-image.png",
        width: 1200,
        height: 630,
        alt: DEFAULT_TITLE,
      },
    ],
  },
  icons: {
    icon: [
      { url: "/favicon-32x32.png", sizes: "32x32", type: "image/png" },
      { url: "/favicon-16x16.png", sizes: "16x16", type: "image/png" },
    ],
    apple: [{ url: "/apple-touch-icon.png", sizes: "180x180", type: "image/png" }],
  },
  verification: {
    google: "yRFUm7PUmdo7uVF7qyoUBPIGooJZUKb3BXc_Lb3USQU",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`dark ${inter.variable} ${jetbrainsMono.variable}`}
    >
      <body className="min-h-screen bg-background font-sans text-foreground antialiased selection:bg-[#5E6AD2]/30 selection:text-white">
        {children}
      </body>
    </html>
  );
}
