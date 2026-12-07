import type { MetadataRoute } from "next";

const BASE_URL =
  process.env.NEXT_PUBLIC_SITE_URL || "https://bugsnap-flow.vercel.app";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: "*",
        allow: "/",
        disallow: ["/dashboard", "/workspaces", "/auth/", "/api/", "/share/"],
      },
    ],
    sitemap: `${BASE_URL}/sitemap.xml`,
  };
}
