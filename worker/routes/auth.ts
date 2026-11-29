import { Hono } from "hono";
import { deleteCookie, setCookie } from "hono/cookie";
import { z } from "zod";
import {
  resolveSessionSecret,
  signSessionToken,
  verifyAdminPassword,
} from "../lib/crypto";
import {
  bumpTokenVersion,
  getAdminPasswordHash,
  getTokenVersion,
  isSiteInitialized,
} from "../lib/settings";
import { SESSION_COOKIE_NAME } from "../middleware/auth";
import type { AppEnv } from "../types";

const loginSchema = z.object({
  password: z.string().min(1).max(200),
});

export const authRoutes = new Hono<AppEnv>();

authRoutes.post("/login", async (c) => {
  const body = await c.req.json().catch(() => null);
  const parsed = loginSchema.safeParse(body);
  if (!parsed.success) {
    return c.json({ error: "请输入密码" }, 400);
  }

  const [storedHash, initialized] = await Promise.all([
    getAdminPasswordHash(c.env.DB),
    isSiteInitialized(c.env.DB),
  ]);
  const configured = storedHash || c.env.ADMIN_PASSWORD;

  if (!configured || (!initialized && !c.env.ADMIN_PASSWORD)) {
    return c.json(
      { error: "站点尚未初始化，请先完成配置向导", code: "NOT_INITIALIZED" },
      403,
    );
  }

  const ok = await verifyAdminPassword(parsed.data.password, configured);
  if (!ok) {
    return c.json({ error: "密码错误" }, 401);
  }

  const [tokenVersion, secret] = await Promise.all([
    getTokenVersion(c.env.DB),
    resolveSessionSecret(c.env.DB, c.env),
  ]);
  const exp = Math.floor(Date.now() / 1000) + 7 * 24 * 60 * 60;
  const token = await signSessionToken({ v: tokenVersion, exp }, secret);

  const isHttps = new URL(c.req.url).protocol === "https:";
  setCookie(c, SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    path: "/",
    sameSite: "Lax",
    maxAge: 7 * 24 * 60 * 60,
    secure: isHttps,
  });

  return c.json({ ok: true, isAdmin: true });
});

authRoutes.post("/logout", async (c) => {
  const body = (await c.req.json().catch(() => ({}))) as { allDevices?: boolean };
  if (body?.allDevices && c.get("isAdmin")) {
    await bumpTokenVersion(c.env.DB);
  }
  const isHttps = new URL(c.req.url).protocol === "https:";
  deleteCookie(c, SESSION_COOKIE_NAME, {
    path: "/",
    sameSite: "Lax",
    secure: isHttps,
  });
  return c.json({ ok: true });
});

authRoutes.get("/me", (c) => {
  return c.json({
    isAdmin: c.get("isAdmin"),
    r2Enabled: Boolean(c.env.MEDIA),
  });
});
