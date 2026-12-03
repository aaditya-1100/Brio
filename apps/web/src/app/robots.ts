import type { MetadataRoute } from "next";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: "*",
        allow: "/",
        disallow: ["/workspaces/", "/api/", "/share/"],
      },
    ],
    sitemap: "https://bugsnap-flow.vercel.app/sitemap.xml",
  };
}
