import { Hono } from "hono";
import { hydrateMoments, type MomentRow } from "./lib/moments";
import { getSiteSettings } from "./lib/settings";
import { optionalAuth } from "./middleware/auth";
import { adminRoutes } from "./routes/admin";
import { authRoutes } from "./routes/auth";
import { manifestRoutes } from "./routes/manifest";
import { mediaRoutes } from "./routes/media";
import { publicRoutes } from "./routes/public";
import { rssRoutes } from "./routes/rss";
import { setupRoutes } from "./routes/setup";
import type { AppEnv } from "./types";

const app = new Hono<AppEnv>();

app.use("/api/*", optionalAuth);

app.route("/api/setup", setupRoutes);
app.route("/api/auth", authRoutes);
app.route("/api/admin", adminRoutes);
app.route("/api", publicRoutes);
app.route("/media", mediaRoutes);
app.route("/rss.xml", rssRoutes);
app.route("/manifest.webmanifest", manifestRoutes);

app.get("/m/:id", async (c) => {
  const id = c.req.param("id");
  const origin = new URL(c.req.url).origin;
  const indexRes = await c.env.ASSETS.fetch(new Request(new URL("/index.html", origin)));

  if (!indexRes.ok) {
    return indexRes;
  }

  try {
    const [settings, row] = await Promise.all([
      getSiteSettings(c.env.DB),
      c.env.DB.prepare(
        `SELECT id, content, visibility, is_pinned, allow_comment, like_count, comment_count, created_at, updated_at
         FROM moments WHERE id = ? AND visibility = 'public'`,
      )
        .bind(id)
        .first<MomentRow>(),
    ]);

    if (!row) {
      return indexRes;
    }

    const [moment] = await hydrateMoments(c.env.DB, [row]);
    const excerpt = moment.content
      .replace(/```[\s\S]*?```/g, "")
      .replace(/[#>*_`[\]()!-]+/g, " ")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, 140);

    const ogTitle = `${settings.authorName} 的瞬间 - ${settings.siteTitle}`;
    const ogDesc = excerpt || settings.siteDescription;
    const firstImg = moment.media.find((m) => m.type === "image");
    const ogImage = firstImg
      ? firstImg.url.startsWith("/")
        ? `${origin}${firstImg.url}`
        : firstImg.url
      : null;

    const escapeAttr = (v: string) =>
      v
        .replace(/&/g, "&amp;")
        .replace(/"/g, "&quot;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;");

    return new HTMLRewriter()
      .on("title", {
        element(el) {
          el.setInnerContent(ogTitle);
        },
      })
      .on("head", {
        element(el) {
          el.append(
            `<meta name="description" content="${escapeAttr(ogDesc)}" />` +
              `<meta property="og:type" content="article" />` +
              `<meta property="og:title" content="${escapeAttr(ogTitle)}" />` +
              `<meta property="og:description" content="${escapeAttr(ogDesc)}" />` +
              (ogImage ? `<meta property="og:image" content="${escapeAttr(ogImage)}" />` : ""),
            { html: true },
          );
        },
      })
      .transform(indexRes);
  } catch {
    return indexRes;
  }
});

app.all("*", (c) => {
  return c.env.ASSETS.fetch(c.req.raw);
});

app.onError((err, c) => {
  console.error("Worker error:", err);
  if (c.req.path.startsWith("/api/")) {
    return c.json({ error: "服务器内部错误" }, 500);
  }
  return c.text("Internal Server Error", 500);
});

export default app;
