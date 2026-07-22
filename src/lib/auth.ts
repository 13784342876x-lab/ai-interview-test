import { cookies } from "next/headers";
import { createHmac, timingSafeEqual } from "node:crypto";

const ADMIN_COOKIE = "ai_exam_admin";
const CANDIDATE_COOKIE = "ai_exam_candidate";

function secret() {
  const value = process.env.SESSION_SECRET;
  if (!value && process.env.NODE_ENV === "production") throw new Error("SESSION_SECRET 未配置");
  return value || "development-only-secret";
}

export function sessionCookieOptions(maxAge: number) {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    secure: process.env.NODE_ENV === "production",
    maxAge,
    path: "/",
  };
}

function sign(value: string) {
  return createHmac("sha256", secret()).update(value).digest("base64url");
}

function token(value: string) {
  return `${value}.${sign(value)}`;
}

function verify(signed?: string) {
  if (!signed) return null;
  const pos = signed.lastIndexOf(".");
  if (pos < 1) return null;
  const value = signed.slice(0, pos);
  const signature = signed.slice(pos + 1);
  const expected = sign(value);
  if (signature.length !== expected.length) return null;
  return timingSafeEqual(Buffer.from(signature), Buffer.from(expected)) ? value : null;
}

export function passwordMatches(input: string) {
  const expected = process.env.ADMIN_PASSWORD;
  if (!expected) return false;
  const actualBuffer = Buffer.from(input);
  const expectedBuffer = Buffer.from(expected);
  if (actualBuffer.length !== expectedBuffer.length) return false;
  return timingSafeEqual(actualBuffer, expectedBuffer);
}

export async function setAdminSession() {
  const store = await cookies();
  store.set(ADMIN_COOKIE, token(`admin:${Date.now()}`), sessionCookieOptions(8 * 3600));
}

export async function isAdmin() {
  const value = verify((await cookies()).get(ADMIN_COOKIE)?.value);
  return Boolean(value?.startsWith("admin:"));
}

export async function clearAdminSession() {
  (await cookies()).delete(ADMIN_COOKIE);
}

export async function setCandidateSession(id: string) {
  (await cookies()).set(CANDIDATE_COOKIE, token(id), sessionCookieOptions(24 * 3600));
}

export async function candidateSession() {
  return verify((await cookies()).get(CANDIDATE_COOKIE)?.value);
}
