import type { Context } from "hono";
import type { AppEnv } from "../types";

const encoder = new TextEncoder();
const decoder = new TextDecoder();

const ID_ALPHABET = "0123456789abcdefghijklmnopqrstuvwxyz";

export function generateId(prefix = "", length = 10): string {
  const bytes = new Uint8Array(length);
  crypto.getRandomValues(bytes);
  let out = "";
  for (let i = 0; i < length; i++) {
    out += ID_ALPHABET[bytes[i] % ID_ALPHABET.length];
  }
  return prefix ? `${prefix}${out}` : out;
}

export function randomHex(byteLength = 32): string {
  const bytes = new Uint8Array(byteLength);
  crypto.getRandomValues(bytes);
  return bytesToHex(bytes);
}

function bytesToHex(bytes: ArrayBuffer | Uint8Array): string {
  const view = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  let hex = "";
  for (let i = 0; i < view.length; i++) {
    hex += view[i].toString(16).padStart(2, "0");
  }
  return hex;
}

function hexToBytes(hex: string): Uint8Array | null {
  if (hex.length % 2 !== 0 || !/^[0-9a-fA-F]*$/.test(hex)) return null;
  const out = new Uint8Array(hex.length / 2);
  for (let i = 0; i < out.length; i++) {
    out[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

function toBase64Url(data: Uint8Array): string {
  let binary = "";
  for (let i = 0; i < data.length; i++) {
    binary += String.fromCharCode(data[i]);
  }
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

function fromBase64Url(input: string): Uint8Array | null {
  try {
    const padded = input.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((input.length + 3) % 4);
    const binary = atob(padded);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    return bytes;
  } catch {
    return null;
  }
}

export async function sha256Hex(input: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", encoder.encode(input));
  return bytesToHex(digest);
}

/**
 * Constant-time string comparison using an ephemeral HMAC key so length mismatches do not leak timing.
 */
export async function constantTimeEqual(a: string, b: string): Promise<boolean> {
  const key = (await crypto.subtle.generateKey(
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  )) as CryptoKey;
  const [sigA, sigB] = await Promise.all([
    crypto.subtle.sign("HMAC", key, encoder.encode(a)),
    crypto.subtle.sign("HMAC", key, encoder.encode(b)),
  ]);
  const viewA = new Uint8Array(sigA);
  const viewB = new Uint8Array(sigB);
  let diff = 0;
  for (let i = 0; i < viewA.length; i++) {
    diff |= viewA[i] ^ viewB[i];
  }
  return diff === 0;
}

export async function hashPasswordPbkdf2(password: string, iterations = 100_000): Promise<string> {
  const salt = new Uint8Array(16);
  crypto.getRandomValues(salt);
  const baseKey = await crypto.subtle.importKey(
    "raw",
    encoder.encode(password),
    "PBKDF2",
    false,
    ["deriveBits"],
  );
  const bits = await crypto.subtle.deriveBits(
    { name: "PBKDF2", hash: "SHA-256", salt, iterations },
    baseKey,
    256,
  );
  return `pbkdf2$${iterations}$${bytesToHex(salt)}$${bytesToHex(bits)}`;
}

/**
 * Verifies admin password against either a `pbkdf2$<iterations>$<saltHex>$<hashHex>` digest
 * or a plaintext secret via constant-time comparison.
 */
export async function verifyAdminPassword(input: string, configured: string): Promise<boolean> {
  if (!configured) return false;
  if (configured.startsWith("pbkdf2$")) {
    const parts = configured.split("$");
    if (parts.length !== 4) return false;
    const iterations = Number(parts[1]);
    const saltBytes = hexToBytes(parts[2]);
    const expectedHex = parts[3].toLowerCase();
    if (!Number.isInteger(iterations) || iterations < 10_000 || iterations > 500_000 || !saltBytes) {
      return false;
    }
    const baseKey = await crypto.subtle.importKey(
      "raw",
      encoder.encode(input),
      "PBKDF2",
      false,
      ["deriveBits"],
    );
    const bits = await crypto.subtle.deriveBits(
      { name: "PBKDF2", hash: "SHA-256", salt: saltBytes, iterations },
      baseKey,
      256,
    );
    const derivedHex = bytesToHex(bits);
    return constantTimeEqual(derivedHex, expectedHex);
  }
  return constantTimeEqual(input, configured);
}

export interface SessionPayload {
  v: number;
  exp: number;
}

async function importHmacKey(secret: string): Promise<CryptoKey> {
  return crypto.subtle.importKey(
    "raw",
    encoder.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign", "verify"],
  );
}

export async function signSessionToken(payload: SessionPayload, secret: string): Promise<string> {
  const payloadBytes = encoder.encode(JSON.stringify(payload));
  const payloadB64 = toBase64Url(payloadBytes);
  const key = await importHmacKey(secret);
  const signature = await crypto.subtle.sign("HMAC", key, encoder.encode(payloadB64));
  const sigB64 = toBase64Url(new Uint8Array(signature));
  return `${payloadB64}.${sigB64}`;
}

export async function verifySessionToken(
  token: string,
  secret: string,
  expectedVersion: number,
): Promise<SessionPayload | null> {
  if (!token || !secret) return null;
  const dotIdx = token.indexOf(".");
  if (dotIdx <= 0) return null;
  const payloadB64 = token.slice(0, dotIdx);
  const sigB64 = token.slice(dotIdx + 1);
  const sigBytes = fromBase64Url(sigB64);
  const payloadBytes = fromBase64Url(payloadB64);
  if (!sigBytes || !payloadBytes) return null;

  const key = await importHmacKey(secret);
  const valid = await crypto.subtle.verify("HMAC", key, sigBytes, encoder.encode(payloadB64));
  if (!valid) return null;

  try {
    const parsed = JSON.parse(decoder.decode(payloadBytes)) as Partial<SessionPayload>;
    if (typeof parsed.v !== "number" || typeof parsed.exp !== "number") return null;
    if (parsed.v !== expectedVersion) return null;
    if (parsed.exp <= Math.floor(Date.now() / 1000)) return null;
    return { v: parsed.v, exp: parsed.exp };
  } catch {
    return null;
  }
}

export async function getVisitorIpHash(c: Context<AppEnv>): Promise<string> {
  const cfIp = c.req.header("CF-Connecting-IP");
  const xff = c.req.header("X-Forwarded-For")?.split(",")[0]?.trim();
  const ip = cfIp || xff || "local";
  let salt = c.env.IP_HASH_SALT;
  if (!salt) {
    const row = await c.env.DB.prepare("SELECT value FROM settings WHERE key = ?")
      .bind("ip_hash_salt")
      .first<{ value: string }>();
    salt = row?.value || "only-moments-default-salt";
  }
  return sha256Hex(`${salt}:${ip}`);
}

export async function resolveSessionSecret(
  db: D1Database,
  env: { SESSION_SECRET?: string; ADMIN_PASSWORD?: string },
): Promise<string> {
  if (env.SESSION_SECRET) return env.SESSION_SECRET;
  const row = await db
    .prepare("SELECT value FROM settings WHERE key = ?")
    .bind("session_secret")
    .first<{ value: string }>();
  if (row?.value) return row.value;
  return env.ADMIN_PASSWORD || "only-moments-dev-secret";
}
