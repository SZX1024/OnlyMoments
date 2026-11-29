import { getCookie } from "hono/cookie";
import { createMiddleware } from "hono/factory";
import { resolveSessionSecret, verifySessionToken } from "../lib/crypto";
import { getTokenVersion } from "../lib/settings";
import type { AppEnv } from "../types";

export const SESSION_COOKIE_NAME = "om_session";

export const optionalAuth = createMiddleware<AppEnv>(async (c, next) => {
  const token = getCookie(c, SESSION_COOKIE_NAME);
  let isAdmin = false;
  if (token) {
    try {
      const [tokenVersion, secret] = await Promise.all([
        getTokenVersion(c.env.DB),
        resolveSessionSecret(c.env.DB, c.env),
      ]);
      const payload = await verifySessionToken(token, secret, tokenVersion);
      isAdmin = payload !== null;
    } catch {
      isAdmin = false;
    }
  }
  c.set("isAdmin", isAdmin);
  await next();
});

export const requireAdmin = createMiddleware<AppEnv>(async (c, next) => {
  if (!c.get("isAdmin")) {
    return c.json({ error: "Unauthorized" }, 401);
  }
  await next();
});
