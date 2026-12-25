import type { MetadataRoute } from "next";

const BASE_URL = (
  process.env.NEXT_PUBLIC_SITE_URL || "https://brio-flow.vercel.app"
).replace(/\/$/, "");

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
    host: new URL(BASE_URL).host,
  };
}
