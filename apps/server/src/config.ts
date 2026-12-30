import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { BACKUPS_DIR, gitTreeOf } from "./store/files.js";

/** The server's settings, from the environment. Each has a default that keeps the server on this machine. */

export interface Settings {
  /** The data folder. */
  data: string;
  /** The world to open; null for the only one there is. */
  world: string | null;
  /** The address and the port it listens on; port 0 is any free one. */
  host: string;
  port: number;
  /** The address its players use, when one is set: `https://` and a name, or a local one. */
  origin: string | null;
  /** That address is a secure one, so a session's cookie is sent over nothing else. */
  secure: boolean;
  /** Where the backups go. */
  backups: string;
  /** The address of the folder with the School's films and their manifest, on another host, ending with a slash; null for none. */
  videos: string | null;
}

/** A setting that can't be used, in words for the person who starts the server. */
export class SettingsError extends Error {}

export const DEFAULT_PORT = 5190;
/** Set in the one file tools/bundle.mjs makes of the server, which has the page's folder beside it. */
declare const __LANES_BUNDLE__: boolean | undefined;
const HERE = dirname(fileURLToPath(import.meta.url));
/** The folder the server is in: the repo's, or the bundle's. */
const ROOT = typeof __LANES_BUNDLE__ !== "undefined" ? HERE : join(HERE, "..", "..", "..");
/** The page's files, as its build wrote them. */
export const PAGE_DIR = typeof __LANES_BUNDLE__ !== "undefined" ? join(ROOT, "page") : join(ROOT, "apps", "web", "dist", "server-site");
/** A folder beside that one. */
const DEFAULT_DATA = join(ROOT, "..", "lanes-server-data");
const LOCAL = ["127.0.0.1", "localhost", "::1"];

/** Whether a host's name is this machine's own, with or without the brackets an address in a URL has. */
export const isLocalName = (name: string): boolean => LOCAL.includes(name.replace(/^\[(.*)\]$/, "$1").toLowerCase());
const inUrl = (host: string): string => (host.includes(":") ? `[${host}]` : host);

/** Reads the settings, and throws a SettingsError for the first that can't be used. A variable that is empty isn't set. */
export function readSettings(env: Readonly<Record<string, string | undefined>> = process.env): Settings {
  const get = (name: string): string | null => env[name]?.trim() || null;
  const data = resolve(get("LANES_DATA") ?? DEFAULT_DATA);
  const backups = resolve(get("LANES_BACKUP") ?? join(data, BACKUPS_DIR));
  for (const [name, path] of [["LANES_DATA", data], ["LANES_BACKUP", backups]] as const) {
    const tree = gitTreeOf(path);
    if (tree !== null) throw new SettingsError(`${name} is ${path}, inside the git working tree ${tree}. The server's data stays out of one.`);
  }
  const portText = get("LANES_PORT") ?? String(DEFAULT_PORT);
  const port = Number(portText);
  if (!/^\d{1,5}$/.test(portText) || port > 65_535) throw new SettingsError("LANES_PORT is a whole number from 0 to 65535.");
  const origin = originFrom(get("LANES_ORIGIN"));
  const secure = origin?.startsWith("https:") ?? false;
  const host = get("LANES_HOST") ?? "127.0.0.1";
  if (!isLocalName(host) && !secure) throw new SettingsError(`LANES_HOST is ${host}, which other machines can reach. Set LANES_ORIGIN to the secure address (https://...) the players use, or leave LANES_HOST at 127.0.0.1.`);
  return { data, world: get("LANES_WORLD"), host, port, origin, secure, backups, videos: videosFrom(get("LANES_VIDEOS")) };
}

function videosFrom(text: string | null): string | null {
  if (text === null) return null;
  const url = urlOf(text);
  if (!url || !safe(url) || url.username !== "" || url.password !== "" || url.search !== "" || url.hash !== "") {
    throw new SettingsError("LANES_VIDEOS is the address of the folder with the films and their manifest.json: https://, a name, and the folder. Only a local address may be http://.");
  }
  return url.href.replace(/\/*$/, "/");
}

/** The address a text is, or null. */
function urlOf(text: string): URL | null {
  try {
    return new URL(text);
  } catch {
    return null;
  }
}
const safe = (url: URL): boolean => url.protocol === "https:" || (url.protocol === "http:" && isLocalName(url.hostname));

function originFrom(text: string | null): string | null {
  if (text === null) return null;
  const url = urlOf(text);
  const bare = url !== null && url.username === "" && url.password === "" && url.pathname === "/" && url.search === "" && url.hash === "";
  if (!url || !bare || !safe(url)) {
    throw new SettingsError("LANES_ORIGIN is the address the players use and nothing after it: https:// and a name. Only a local address may be http://.");
  }
  return url.origin;
}

/** The address its links have: the one that is set, or the local one. `port`: the one it listens on, when that is known. */
export const originOf = (s: Settings, port = s.port): string => s.origin ?? new URL(`http://${inUrl(s.host)}:${port}`).origin;

/** The addresses its own pages come from: the one that is set, or this machine's own names. */
export const originsOf = (s: Settings, port = s.port): string[] => (s.origin !== null ? [s.origin] : LOCAL.map((h) => new URL(`http://${inUrl(h)}:${port}`).origin));

/** What it prints of them at the start. */
export const settingLines = (s: Settings): string[] => [
  `LANES_DATA    ${s.data}`,
  `LANES_BACKUP  ${s.backups}`,
  `LANES_WORLD   ${s.world ?? "(the only one there is)"}`,
  `LANES_HOST    ${s.host}`,
  `LANES_PORT    ${s.port}`,
  `LANES_ORIGIN  ${s.origin ?? "(this machine only)"}`,
  `LANES_VIDEOS  ${s.videos ?? "(none)"}`,
];
