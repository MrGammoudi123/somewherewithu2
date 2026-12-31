/**
 * Midnight Cinema — the server-authoritative playback rules.
 *
 * Pure: no database, no wall clock, no DOM. The API route runs it inside a locked transaction,
 * the review preview runs it in memory with a synthetic partner, and Vitest runs it directly.
 * Clients only ever send intentions; this module decides what the shared screen does.
 *
 * Position at any moment = `position + (serverNow − at)` while playing, else `position`.
 */
import { T } from "@/i18n/tn";
import type { Role } from "./activities";

export const CINEMA_KEY = "m0073:cinema"; // one additive row in world_state; no migration

export const INTRO_MS = 6500; // lights, curtains, title card — then both players start
export const LEAD_MS = 800; // play and seek take effect this far ahead, so both screens start together
export const WATCH_SYNC_MS = 700; // slowest useful sync pace while a film is on screen
export const EMPTY_PAUSE_MS = 45_000; // an empty room pauses itself
export const SEEN_EVERY_MS = 10_000; // how often a watched screening is marked as watched
export const SHELF_MAX = 12, TITLE_MAX = 80, URL_MAX = 1000, MAX_POSITION = 12 * 3600;
const RECENT_MAX = 32;

export type FilmSource = { kind: "reel" } | { kind: "youtube"; videoId: string } | { kind: "file"; url: string };
/** `by: null` marks a built-in film. */
export type Film = { id: string; title: string; source: FilmSource; by: Role | null };

/** The original, generated test film: works with no network service and no personal video. */
export const REEL_SOURCES = [
  { src: "/cinema/lantern-reel.mp4", type: "video/mp4" },
  { src: "/cinema/lantern-reel.webm", type: "video/webm" },
] as const;
export const BUILTIN_FILMS: readonly Film[] = [
  { id: "reel", title: T.cinema.reelTitle, source: { kind: "reel" }, by: null },
  // Blender's open movie on its official channel, played through the official YouTube player.
  { id: "yt:aqz-KE-bpKQ", title: T.cinema.sampleTitle, source: { kind: "youtube", videoId: "aqz-KE-bpKQ" }, by: null },
];

export type CinemaAction = "none" | "select" | "add" | "remove" | "start" | "play" | "pause" | "seek" | "stop" | "idle";
export type CinemaState = {
  v: 1;
  /** Identity of the stored row; revisions are only comparable within it. */
  id: string;
  rev: number;
  film: Film | null;
  /** A screening is running: lights down, curtains open. */
  show: boolean;
  showNo: number;
  playing: boolean;
  position: number; // seconds, at server time `at`
  at: number;
  startedAt: number; // server time the screening (and its opening) began
  by: Role | null;
  action: CinemaAction;
  /** Last change that moved the timeline, to reject commands made without seeing it. */
  timelineRev: number;
  timelineBy: Role | null;
  shelf: Film[];
  recent: string[]; // command ids already applied
  seenAt: number; // last time someone was in the room while it played
};
export type CinemaView = Omit<CinemaState, "recent" | "seenAt">;

export function emptyCinema(): CinemaState {
  return {
    v: 1, id: "", rev: 0, film: null, show: false, showNo: 0, playing: false, position: 0, at: 0, startedAt: 0,
    by: null, action: "none", timelineRev: 0, timelineBy: null, shelf: [], recent: [], seenAt: 0,
  };
}
export function readCinema(value: unknown): CinemaState {
  const v = value as Partial<CinemaState> | null | undefined;
  return v && typeof v === "object" && v.v === 1 && typeof v.rev === "number" ? { ...emptyCinema(), ...v } : emptyCinema();
}
export function viewCinema(s: CinemaState): CinemaView {
  const view: Partial<CinemaState> = { ...s };
  delete view.recent;
  delete view.seenAt;
  return view as CinemaView;
}

export const positionAt = (s: Pick<CinemaState, "playing" | "position" | "at">, now: number) =>
  s.playing ? s.position + Math.max(0, now - s.at) / 1000 : s.position;

export const findFilm = (s: Pick<CinemaState, "shelf">, id: string): Film | null =>
  BUILTIN_FILMS.find((f) => f.id === id) ?? s.shelf.find((f) => f.id === id) ?? null;

/* --------------------------------------------------------------- film links */

const YT_ID = /^[A-Za-z0-9_-]{11}$/;
const YT_HOSTS = new Set(["youtube.com", "www.youtube.com", "m.youtube.com", "music.youtube.com", "youtube-nocookie.com", "www.youtube-nocookie.com"]);
const FILE_EXT = /\.(mp4|webm|ogv|m4v)$/i;
/** Links must point at a public host: never something on a player's own network. */
const PRIVATE_HOST = /^(.*\.local(host)?|localhost|0\.0\.0\.0|127\.\d+\.\d+\.\d+|10\.\d+\.\d+\.\d+|192\.168\.\d+\.\d+|172\.(1[6-9]|2\d|3[01])\.\d+\.\d+|169\.254\.\d+\.\d+|\[.*\])$/i;

function fingerprint(s: string) {
  let a = 2166136261, b = 5381;
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    a = Math.imul(a ^ c, 16777619) >>> 0;
    b = (Math.imul(b, 33) ^ c) >>> 0;
  }
  return a.toString(36) + b.toString(36);
}

/** A YouTube video link, or a direct https video file. Anything else is refused. */
export function parseFilmUrl(raw: unknown): { id: string; source: FilmSource; name: string } | null {
  if (typeof raw !== "string") return null;
  const text = raw.trim();
  if (!text || text.length > URL_MAX || /\s/.test(text)) return null;
  let u: URL;
  try { u = new URL(text); } catch { return null; }
  if ((u.protocol !== "https:" && u.protocol !== "http:") || u.username || u.password) return null;
  const host = u.hostname.toLowerCase();
  let videoId: string | null = null;
  if (host === "youtu.be") videoId = u.pathname.split("/")[1] ?? "";
  else if (YT_HOSTS.has(host)) {
    const [, first, second] = u.pathname.split("/");
    if (u.pathname === "/watch") videoId = u.searchParams.get("v") ?? "";
    else if (first === "embed" || first === "shorts" || first === "live") videoId = second ?? "";
    else return null; // channels, playlists and searches are not films
  }
  if (videoId !== null) return YT_ID.test(videoId) ? { id: `yt:${videoId}`, source: { kind: "youtube", videoId }, name: "" } : null;
  if (u.protocol !== "https:" || !host.includes(".") || PRIVATE_HOST.test(host) || !FILE_EXT.test(u.pathname)) return null;
  u.hash = "";
  let name = u.pathname.split("/").pop() ?? "";
  try { name = decodeURIComponent(name); } catch { /* keep the raw name */ }
  return { id: `url:${fingerprint(u.href)}`, source: { kind: "file", url: u.href }, name: name.replace(FILE_EXT, "").replace(/[_-]+/g, " ").trim() };
}

const cleanTitle = (raw: unknown, fallback: string) =>
  (typeof raw === "string" ? raw.replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim() : "").slice(0, TITLE_MAX) || fallback.slice(0, TITLE_MAX);

/* ----------------------------------------------------------------- commands */

export type CinemaCommand =
  | { type: "select"; filmId: string }
  | { type: "add"; url: string; title?: string }
  | { type: "remove"; filmId: string }
  | { type: "start"; filmId: string }
  | { type: "play"; filmId: string }
  | { type: "pause"; filmId: string }
  | { type: "seek"; filmId: string; position: number; resume?: boolean }
  | { type: "stop"; filmId: string };
/** `cmdId` makes a retry harmless; `baseRev` is what the sender had seen. */
export type Envelope = { cmd: CinemaCommand; cmdId: string; baseRev: number };

const CMD_ID = /^[A-Za-z0-9-]{8,64}$/;
/** Strict parsing of the request body: anything unexpected is refused. */
export function parseEnvelope(body: unknown): Envelope | null {
  if (!body || typeof body !== "object") return null;
  const { cmd, cmdId, baseRev } = body as Record<string, unknown>;
  if (typeof cmdId !== "string" || !CMD_ID.test(cmdId)) return null;
  if (typeof baseRev !== "number" || !Number.isSafeInteger(baseRev) || baseRev < 0) return null;
  if (!cmd || typeof cmd !== "object") return null;
  const c = cmd as Record<string, unknown>;
  const filmId = typeof c.filmId === "string" && c.filmId.length > 0 && c.filmId.length <= 64 ? c.filmId : null;
  const wrap = (out: CinemaCommand): Envelope => ({ cmd: out, cmdId, baseRev });
  switch (c.type) {
    case "add":
      if (typeof c.url !== "string" || c.url.length > 4000) return null;
      if (c.title !== undefined && (typeof c.title !== "string" || c.title.length > 400)) return null;
      return wrap({ type: "add", url: c.url, title: c.title as string | undefined });
    case "seek":
      return filmId && typeof c.position === "number" && Number.isFinite(c.position) ? wrap({ type: "seek", filmId, position: c.position, resume: c.resume === true }) : null;
    case "select": case "remove": case "start": case "play": case "pause": case "stop":
      return filmId ? wrap({ type: c.type, filmId }) : null;
    default:
      return null;
  }
}

export type CinemaError = "cinemaStale" | "cinemaNoFilm" | "cinemaLink" | "cinemaFull" | "cinemaIdle" | "cinemaInUse";
export type CinemaOutcome = { ok: true; state: CinemaState; changed: boolean } | { ok: false; error: CinemaError; state: CinemaState };

/**
 * Applies one intention to the latest state. Commands are serialized by the caller, so
 * simultaneous presses resolve by arrival order, the same way on both screens.
 */
export function applyCinema(s: CinemaState, env: Envelope, ctx: { role: Role; now: number }): CinemaOutcome {
  const { cmd, cmdId, baseRev } = env;
  const { role, now } = ctx;
  const same: CinemaOutcome = { ok: true, state: s, changed: false };
  const fail = (error: CinemaError): CinemaOutcome => ({ ok: false, error, state: s });
  if (s.recent.includes(cmdId)) return same; // a retry of something already done

  /** The partner moved the timeline and the sender had not seen it yet. */
  const unseen = baseRev < s.timelineRev && s.timelineBy !== role;
  const commit = (action: CinemaAction, patch: Partial<CinemaState>, timeline = false): CinemaOutcome => {
    const rev = s.rev + 1;
    return {
      ok: true,
      changed: true,
      state: {
        ...s, ...patch, rev, by: role, action, id: s.id || now.toString(36), recent: [...s.recent, cmdId].slice(-RECENT_MAX),
        ...(timeline ? { timelineRev: rev, timelineBy: role } : {}),
      },
    };
  };
  /** Playback commands name the film they were pressed on. */
  const notOnScreen = (filmId: string): CinemaError | null => (!s.show || !s.film ? "cinemaIdle" : s.film.id !== filmId ? "cinemaStale" : null);
  /** Never before the opening is over. */
  const soon = () => Math.max(now + LEAD_MS, s.startedAt + INTRO_MS);

  switch (cmd.type) {
    case "select": {
      const film = findFilm(s, cmd.filmId);
      if (!film) return fail("cinemaNoFilm");
      if (s.film?.id === film.id) return same;
      if (unseen) return fail("cinemaStale");
      return commit("select", { film, show: false, playing: false, position: 0, at: now }, true);
    }
    case "add": {
      const found = parseFilmUrl(cmd.url);
      if (!found) return fail("cinemaLink");
      if (findFilm(s, found.id)) return same;
      if (s.shelf.length >= SHELF_MAX) return fail("cinemaFull");
      const film: Film = { id: found.id, source: found.source, by: role, title: cleanTitle(cmd.title, found.name || T.cinema.youtubeTitle) };
      return commit("add", { shelf: [...s.shelf, film] });
    }
    case "remove": {
      if (!s.shelf.some((f) => f.id === cmd.filmId)) return same;
      if (s.show && s.film?.id === cmd.filmId) return fail("cinemaInUse");
      return commit("remove", { shelf: s.shelf.filter((f) => f.id !== cmd.filmId), ...(s.film?.id === cmd.filmId ? { film: null } : {}) });
    }
    case "start": {
      if (!s.film) return fail("cinemaNoFilm");
      if (s.film.id !== cmd.filmId) return fail("cinemaStale");
      if (s.show) return same; // both pressed start: one screening, no restart
      if (unseen) return fail("cinemaStale");
      return commit("start", { show: true, showNo: s.showNo + 1, playing: true, position: 0, startedAt: now, at: now + INTRO_MS, seenAt: now }, true);
    }
    case "play": {
      const no = notOnScreen(cmd.filmId);
      if (no) return fail(no);
      if (s.playing) return same;
      return commit("play", { playing: true, at: soon(), seenAt: now });
    }
    case "pause": {
      // Pausing is always safe, so it applies even if the sender had not seen the latest change.
      const no = notOnScreen(cmd.filmId);
      if (no) return fail(no);
      if (!s.playing) return same;
      return commit("pause", { playing: false, position: positionAt(s, now), at: now });
    }
    case "seek": {
      const no = notOnScreen(cmd.filmId);
      if (no) return fail(no);
      if (unseen) return fail("cinemaStale");
      const playing = s.playing || !!cmd.resume;
      const position = Math.min(MAX_POSITION, Math.max(0, cmd.position));
      return commit("seek", { position, playing, at: playing ? soon() : now, seenAt: now }, true);
    }
    case "stop": {
      if (!s.show) return same;
      if (s.film?.id !== cmd.filmId || unseen) return fail("cinemaStale");
      return commit("stop", { show: false, playing: false, position: 0, at: now }, true);
    }
  }
}

/** Nobody has been in the room for a while: the projectionist pauses, so nothing is missed. */
export function idlePause(s: CinemaState, now: number): CinemaState | null {
  if (!s.show || !s.playing) return null;
  const last = Math.max(s.seenAt, s.at);
  if (now - last < EMPTY_PAUSE_MS) return null;
  return { ...s, rev: s.rev + 1, playing: false, position: positionAt(s, last), at: now, by: null, action: "idle" };
}
