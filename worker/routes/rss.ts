import { Hono } from "hono";
import { hydrateMoments, type MomentRow } from "../lib/moments";
import { getSiteSettings } from "../lib/settings";
import type { AppEnv } from "../types";

export const rssRoutes = new Hono<AppEnv>();

function escapeXml(str: string): string {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function stripMarkdownPreview(md: string): string {
  return md
    .replace(/```[\s\S]*?```/g, "")
    .replace(/`([^`]+)`/g, "$1")
    .replace(/!\[[^\]]*\]\([^)]+\)/g, "")
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
    .replace(/[#>*_~-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

rssRoutes.get("/", async (c) => {
  const origin = new URL(c.req.url).origin;
  const [settings, rowsRes] = await Promise.all([
    getSiteSettings(c.env.DB),
    c.env.DB.prepare(
      `SELECT id, content, visibility, is_pinned, allow_comment, like_count, comment_count, created_at, updated_at
       FROM moments
       WHERE visibility = 'public'
       ORDER BY created_at DESC
       LIMIT 30`,
    ).all<MomentRow>(),
  ]);

  const moments = await hydrateMoments(c.env.DB, rowsRes.results);
  const itemsXml = moments
    .map((m) => {
      const link = `${origin}/m/${encodeURIComponent(m.id)}`;
      const preview = stripMarkdownPreview(m.content);
      const title = preview.slice(0, 60) || `${settings.siteSubtitle} #${m.id}`;
      const pubDate = new Date(m.createdAt * 1000).toUTCString();
      const mediaTags = m.media
        .map((med) => {
          const absUrl = med.url.startsWith("/") ? `${origin}${med.url}` : med.url;
          if (med.type === "image") {
            return `<p><img src="${escapeXml(absUrl)}" alt="${escapeXml(med.alt || "")}" /></p>`;
          }
          if (med.type === "video") {
            return `<p><video src="${escapeXml(absUrl)}" controls></video></p>`;
          }
          return `<p><audio src="${escapeXml(absUrl)}" controls></audio></p>`;
        })
        .join("");

      const descriptionHtml = `<p>${escapeXml(m.content).replace(/\n/g, "<br/>")}</p>${mediaTags}`;
      const categories = m.tags.map((t) => `<category>${escapeXml(t)}</category>`).join("");

      return `  <item>
    <title>${escapeXml(title)}</title>
    <link>${escapeXml(link)}</link>
    <guid isPermaLink="true">${escapeXml(link)}</guid>
    <pubDate>${escapeXml(pubDate)}</pubDate>
    ${categories}
    <description><![CDATA[${descriptionHtml}]]></description>
  </item>`;
    })
    .join("\n");

  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">
<channel>
  <title>${escapeXml(settings.siteTitle)} - ${escapeXml(settings.siteSubtitle)}</title>
  <link>${escapeXml(origin)}</link>
  <description>${escapeXml(settings.siteDescription)}</description>
  <language>zh-CN</language>
  <atom:link href="${escapeXml(origin)}/rss.xml" rel="self" type="application/rss+xml" />
${itemsXml}
</channel>
</rss>`;

  return new Response(xml, {
    headers: {
      "Content-Type": "application/rss+xml; charset=utf-8",
      "Cache-Control": "public, max-age=300",
    },
  });
});
