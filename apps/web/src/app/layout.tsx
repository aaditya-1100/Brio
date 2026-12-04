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

export const metadata: Metadata = {
  metadataBase: new URL("https://bugsnap-flow.vercel.app"),
  title: "BugSnap — From bug spotted to bug understood",
  description:
    "Lightweight, privacy-conscious visual bug reporting. Capture screenshots, redact sensitive data, generate AI-structured reports, and export to GitHub Issues in under two minutes.",
  alternates: {
    canonical: "/",
  },
  openGraph: {
    title: "BugSnap — From bug spotted to bug understood",
    description:
      "Lightweight, privacy-conscious visual bug reporting. Capture screenshots, redact sensitive data, generate AI-structured reports, and export to GitHub Issues in under two minutes.",
    url: "https://bugsnap-flow.vercel.app",
    siteName: "BugSnap",
    type: "website",
    images: [
      {
        url: "https://bugsnap-flow.vercel.app/og-image.png",
        width: 1200,
        height: 630,
        alt: "BugSnap — From bug spotted to bug understood",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "BugSnap — From bug spotted to bug understood",
    description:
      "Lightweight, privacy-conscious visual bug reporting. Capture screenshots, redact sensitive data, generate AI-structured reports, and export to GitHub Issues in under two minutes.",
    images: ["https://bugsnap-flow.vercel.app/og-image.png"],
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
