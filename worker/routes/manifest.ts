import { Hono } from "hono";
import { getSiteSettings } from "../lib/settings";
import type { AppEnv } from "../types";

export const manifestRoutes = new Hono<AppEnv>();

manifestRoutes.get("/", async (c) => {
  const settings = await getSiteSettings(c.env.DB);
  const title = settings.siteTitle || "OnlyMoments";
  const shortName = title.length > 12 ? title.slice(0, 12) : title;

  const manifest = {
    id: "/",
    name: title,
    short_name: shortName,
    description: settings.siteDescription || "记录生活里的每一个闪光瞬间",
    start_url: "/",
    scope: "/",
    display: "standalone",
    orientation: "portrait-primary",
    background_color: "#faf4f6",
    theme_color: "#e86f93",
    lang: "zh-CN",
    icons: [
      {
        src: "/icons/icon-192.png",
        sizes: "192x192",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/icons/icon-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/icons/icon-maskable-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ],
    shortcuts: [
      {
        name: "发布新瞬间",
        short_name: "发瞬间",
        url: "/admin",
        icons: [{ src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" }],
      },
      {
        name: "归档热力图",
        short_name: "归档",
        url: "/archive",
        icons: [{ src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" }],
      },
    ],
  };

  return new Response(JSON.stringify(manifest, null, 2), {
    headers: {
      "Content-Type": "application/manifest+json; charset=utf-8",
      "Cache-Control": "public, max-age=300",
    },
  });
});
