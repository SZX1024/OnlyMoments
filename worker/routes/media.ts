import { Hono } from "hono";
import type { AppEnv } from "../types";

export const mediaRoutes = new Hono<AppEnv>();

mediaRoutes.get("/*", async (c) => {
  if (!c.env.MEDIA) {
    return c.text("R2 media storage is not configured", 404);
  }

  const rawPath = c.req.path.replace(/^\/media\//, "");
  const key = decodeURIComponent(rawPath);
  if (!key || key.includes("..") || key.startsWith("/")) {
    return c.text("Invalid key", 400);
  }

  const hasRangeHeader = Boolean(c.req.header("range"));
  const obj = await c.env.MEDIA.get(key, {
    onlyIf: c.req.raw.headers,
    ...(hasRangeHeader ? { range: c.req.raw.headers } : {}),
  });

  if (!obj) {
    return c.text("Not found", 404);
  }

  const headers = new Headers();
  obj.writeHttpMetadata(headers);
  headers.set("etag", obj.httpEtag);
  headers.set("cache-control", "public, max-age=31536000, immutable");
  headers.set("accept-ranges", "bytes");

  // When onlyIf fails (e.g. If-None-Match matches), R2 returns an object without body
  if (!("body" in obj) || !obj.body) {
    return new Response(null, { status: 304, headers });
  }

  if (hasRangeHeader && obj.range && "offset" in obj.range && "length" in obj.range) {
    const start = obj.range.offset ?? 0;
    const length = obj.range.length ?? 0;
    const end = start + length - 1;
    headers.set("content-range", `bytes ${start}-${end}/${obj.size}`);
    headers.set("content-length", String(length));
    return new Response(obj.body, { status: 206, headers });
  }

  headers.set("content-length", String(obj.size));
  return new Response(obj.body, { status: 200, headers });
});
