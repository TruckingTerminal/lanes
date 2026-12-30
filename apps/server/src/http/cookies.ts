import { SESSION_DAYS } from "../accounts/accounts.js";

/**
 * A session's token in the browser: a cookie that the page's scripts can't read, and that goes only with the site's own
 * requests. At a secure address the browser takes it only from that very address, and sends it over nothing else.
 */

const nameOf = (secure: boolean): string => (secure ? "__Host-lanes" : "lanes");
const cookie = (value: string, seconds: number, secure: boolean): string => `${nameOf(secure)}=${value}; Path=/; Max-Age=${seconds}; HttpOnly; SameSite=Strict${secure ? "; Secure" : ""}`;

/** The token a request's Cookie header brings, as it is; null for none. */
export function tokenIn(header: string | undefined, secure: boolean): string | null {
  const start = `${nameOf(secure)}=`;
  for (const part of (header ?? "").split(";")) {
    const c = part.trim();
    if (c.startsWith(start)) return c.slice(start.length) || null;
  }
  return null;
}

/** The Set-Cookie header that keeps a token for as long as a session lasts from now, and the one that drops it. */
export const keepToken = (token: string, secure: boolean): string => cookie(token, SESSION_DAYS * 86_400, secure);
export const dropToken = (secure: boolean): string => cookie("", 0, secure);
