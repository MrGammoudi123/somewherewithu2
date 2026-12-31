import { describe, expect, it } from "vitest";
import {
  applyCinema, BUILTIN_FILMS, EMPTY_PAUSE_MS, emptyCinema, idlePause, INTRO_MS, LEAD_MS, parseEnvelope, parseFilmUrl, positionAt,
  readCinema, SHELF_MAX, viewCinema, type CinemaCommand, type CinemaState,
} from "@/lib/cinema";
import type { Role } from "@/lib/activities";

const T0 = 1_800_000_000_000;
let n = 0;
const id = () => `test-command-${++n}`;
/** Apply as a client that has seen the given revision (by default: the latest one). */
function press(s: CinemaState, role: Role, cmd: CinemaCommand, now: number, baseRev = s.rev, cmdId = id()) {
  return applyCinema(s, { cmd, cmdId, baseRev }, { role, now });
}
function ok(s: CinemaState, role: Role, cmd: CinemaCommand, now: number, baseRev = s.rev): CinemaState {
  const out = press(s, role, cmd, now, baseRev);
  if (!out.ok) throw new Error(`${cmd.type}: ${out.error}`);
  return out.state;
}
const picked = () => ok(emptyCinema(), "host", { type: "select", filmId: "reel" }, T0);
const running = () => ok(picked(), "host", { type: "start", filmId: "reel" }, T0);
const playingAt = T0 + INTRO_MS;

describe("film links", () => {
  it("accepts YouTube links in their usual forms and keeps only the video id", () => {
    for (const url of [
      "https://www.youtube.com/watch?v=aqz-KE-bpKQ&t=42s&list=abc", "http://youtube.com/watch?v=aqz-KE-bpKQ", "https://youtu.be/aqz-KE-bpKQ?si=x",
      "https://m.youtube.com/watch?v=aqz-KE-bpKQ", "https://www.youtube.com/embed/aqz-KE-bpKQ", "https://youtube.com/shorts/aqz-KE-bpKQ",
      "https://www.youtube.com/live/aqz-KE-bpKQ", "https://www.youtube-nocookie.com/embed/aqz-KE-bpKQ",
    ]) expect(parseFilmUrl(url), url).toMatchObject({ id: "yt:aqz-KE-bpKQ", source: { kind: "youtube", videoId: "aqz-KE-bpKQ" } });
  });
  it("accepts direct https video files and names them", () => {
    expect(parseFilmUrl("https://media.example.org/films/our%20trip_2026.MP4?sig=1#t=3")).toMatchObject({ source: { kind: "file", url: "https://media.example.org/films/our%20trip_2026.MP4?sig=1" }, name: "our trip 2026" });
    for (const ext of ["webm", "ogv", "m4v"]) expect(parseFilmUrl(`https://cdn.example.com/a.${ext}`)?.source.kind).toBe("file");
    // the same link gets the same id, so a double add stays one film
    expect(parseFilmUrl("https://cdn.example.com/a.mp4")!.id).toBe(parseFilmUrl("https://cdn.example.com/a.mp4")!.id);
  });
  it("refuses everything else", () => {
    for (const url of [
      "http://media.example.org/a.mp4", "javascript:alert(1)", "data:video/mp4;base64,AAAA", "file:///etc/passwd", "ftp://example.org/a.mp4",
      "https://localhost/a.mp4", "https://127.0.0.1/a.mp4", "https://127.1/a.mp4", "https://192.168.1.4/a.mp4", "https://10.0.0.2/a.mp4", "https://172.20.1.1/a.mp4",
      "https://[::1]/a.mp4", "https://printer.local/a.mp4", "https://intranet/a.mp4", "https://user:pw@example.org/a.mp4",
      "https://example.org/a.m3u8", "https://example.org/page.html", "https://www.youtube.com/@channel", "https://www.youtube.com/playlist?list=PL1",
      "https://www.youtube.com/watch?v=short", "https://youtu.be/", "not a link", "https://example.org/a b.mp4", `https://example.org/${"a".repeat(1100)}.mp4`, "",
    ]) expect(parseFilmUrl(url), url).toBeNull();
    expect(parseFilmUrl(undefined)).toBeNull();
    expect(parseFilmUrl(42)).toBeNull();
  });
});

describe("request parsing", () => {
  const good = { cmdId: "abcdef-123456", baseRev: 3, cmd: { type: "pause", filmId: "reel" } };
  it("accepts a well-formed command and nothing extra", () => {
    expect(parseEnvelope(good)).toEqual(good);
    expect(parseEnvelope({ ...good, cmd: { type: "seek", filmId: "reel", position: 12.5, resume: "yes", evil: 1 } })?.cmd).toEqual({ type: "seek", filmId: "reel", position: 12.5, resume: false });
  });
  it("refuses bad ids, revisions, types and values", () => {
    for (const body of [
      null, "x", {}, { ...good, cmdId: "short" }, { ...good, cmdId: "has spaces here!" }, { ...good, baseRev: -1 }, { ...good, baseRev: 1.5 }, { ...good, baseRev: "3" },
      { ...good, cmd: null }, { ...good, cmd: { type: "delete", filmId: "reel" } }, { ...good, cmd: { type: "pause" } }, { ...good, cmd: { type: "pause", filmId: "x".repeat(70) } },
      { ...good, cmd: { type: "seek", filmId: "reel", position: Number.NaN } }, { ...good, cmd: { type: "seek", filmId: "reel", position: "12" } },
      { ...good, cmd: { type: "add" } }, { ...good, cmd: { type: "add", url: 5 } }, { ...good, cmd: { type: "add", url: "https://a.example/x.mp4", title: {} } },
    ]) expect(parseEnvelope(body), JSON.stringify(body)).toBeNull();
  });
});

describe("server-authoritative playback", () => {
  it("opens with a shared intro, then both timelines start at the same server instant", () => {
    const s = running();
    expect(s).toMatchObject({ show: true, playing: true, position: 0, at: playingAt, startedAt: T0, showNo: 1 });
    expect(positionAt(s, T0 + 2000)).toBe(0);
    expect(positionAt(s, playingAt + 30_000)).toBeCloseTo(30);
  });
  it("pauses at the server position and resumes slightly ahead so both start together", () => {
    const paused = ok(running(), "guest", { type: "pause", filmId: "reel" }, playingAt + 10_000);
    expect(paused).toMatchObject({ playing: false, position: 10, by: "guest", action: "pause" });
    expect(positionAt(paused, playingAt + 99_000)).toBe(10);
    const again = ok(paused, "host", { type: "play", filmId: "reel" }, playingAt + 20_000);
    expect(again).toMatchObject({ playing: true, position: 10, at: playingAt + 20_000 + LEAD_MS });
    expect(positionAt(again, playingAt + 25_000)).toBeCloseTo(15 - LEAD_MS / 1000);
  });
  it("pausing during the intro keeps the film at its start", () => {
    const paused = ok(running(), "guest", { type: "pause", filmId: "reel" }, T0 + 2000);
    expect(paused.position).toBe(0);
    expect(ok(paused, "host", { type: "play", filmId: "reel" }, T0 + 3000).at).toBe(T0 + INTRO_MS);
  });
  it("seeks within bounds, can resume, and keeps the pause state otherwise", () => {
    const paused = ok(running(), "host", { type: "pause", filmId: "reel" }, playingAt + 5000);
    expect(ok(paused, "host", { type: "seek", filmId: "reel", position: -50 }, playingAt + 6000)).toMatchObject({ position: 0, playing: false });
    expect(ok(paused, "host", { type: "seek", filmId: "reel", position: 1e9 }, playingAt + 6000).position).toBe(12 * 3600);
    expect(ok(paused, "host", { type: "seek", filmId: "reel", position: 0, resume: true }, playingAt + 6000)).toMatchObject({ position: 0, playing: true });
  });
  it("lets a late arrival or a refresh compute the same position", () => {
    const s = ok(running(), "host", { type: "seek", filmId: "reel", position: 60 }, playingAt + 1000);
    const later = viewCinema(readCinema(JSON.parse(JSON.stringify(s))));
    expect(positionAt(later, playingAt + 1000 + LEAD_MS + 12_000)).toBeCloseTo(72);
  });
  it("stops back to the lobby and can start again", () => {
    const stopped = ok(running(), "guest", { type: "stop", filmId: "reel" }, playingAt);
    expect(stopped).toMatchObject({ show: false, playing: false, position: 0 });
    expect(ok(stopped, "host", { type: "start", filmId: "reel" }, playingAt + 5000).showNo).toBe(2);
  });
  it("applies a retried command only once", () => {
    const s = running();
    const first = press(s, "host", { type: "pause", filmId: "reel" }, playingAt + 3000, s.rev, "retry-me-0001");
    const again = press(first.state, "host", { type: "pause", filmId: "reel" }, playingAt + 9000, s.rev, "retry-me-0001");
    expect(again).toMatchObject({ ok: true, changed: false });
    expect(again.state.rev).toBe(first.state.rev);
    expect(again.state.position).toBe(3);
  });
});

describe("simultaneous and stale presses resolve deterministically", () => {
  const s = running(), now = playingAt + 10_000;
  it("both press pause: one change", () => {
    const a = ok(s, "host", { type: "pause", filmId: "reel" }, now);
    const b = press(a, "guest", { type: "pause", filmId: "reel" }, now + 5, s.rev);
    expect(b).toMatchObject({ ok: true, changed: false });
    expect(b.state.rev).toBe(s.rev + 1);
  });
  it("both press start: one screening, never a restart", () => {
    const p = picked();
    const a = ok(p, "guest", { type: "start", filmId: "reel" }, T0);
    const b = press(a, "host", { type: "start", filmId: "reel" }, T0 + 300, p.rev);
    expect(b).toMatchObject({ ok: true, changed: false });
    expect(b.state.startedAt).toBe(T0);
  });
  it("both seek at once: the first wins, the second is told to look again", () => {
    const a = ok(s, "host", { type: "seek", filmId: "reel", position: 40 }, now);
    const b = press(a, "guest", { type: "seek", filmId: "reel", position: 80 }, now + 5, s.rev);
    expect(b).toMatchObject({ ok: false, error: "cinemaStale" });
    expect(b.state.position).toBe(40);
    // once the guest has seen it, their seek applies
    expect(ok(a, "guest", { type: "seek", filmId: "reel", position: 80 }, now + 500).position).toBe(80);
  });
  it("your own quick seeks in a row are not stale", () => {
    const a = ok(s, "host", { type: "seek", filmId: "reel", position: 20 }, now);
    expect(ok(a, "host", { type: "seek", filmId: "reel", position: 30 }, now + 5, s.rev).position).toBe(30);
  });
  it("pause still works after a seek you had not seen: it is always safe", () => {
    const a = ok(s, "host", { type: "seek", filmId: "reel", position: 50 }, now);
    const b = ok(a, "guest", { type: "pause", filmId: "reel" }, now + LEAD_MS + 1000, s.rev);
    expect(b.playing).toBe(false);
    expect(b.position).toBeCloseTo(51);
  });
  it("an unseen stop is not undone by a seek, start or second stop", () => {
    const stopped = ok(s, "guest", { type: "stop", filmId: "reel" }, now);
    expect(press(stopped, "host", { type: "seek", filmId: "reel", position: 1 }, now, s.rev)).toMatchObject({ ok: false, error: "cinemaIdle" });
    expect(press(stopped, "host", { type: "start", filmId: "reel" }, now, s.rev)).toMatchObject({ ok: false, error: "cinemaStale" });
    expect(press(stopped, "host", { type: "stop", filmId: "reel" }, now, s.rev)).toMatchObject({ ok: true, changed: false });
  });
  it("two different picks at once: the first one stands", () => {
    const a = ok(emptyCinema(), "host", { type: "select", filmId: "reel" }, T0);
    const b = press(a, "guest", { type: "select", filmId: BUILTIN_FILMS[1].id }, T0 + 1, 0);
    expect(b).toMatchObject({ ok: false, error: "cinemaStale" });
    expect(b.state.film?.id).toBe("reel");
  });
  it("a command naming another film is stale", () => {
    expect(press(s, "guest", { type: "pause", filmId: BUILTIN_FILMS[1].id }, now)).toMatchObject({ ok: false, error: "cinemaStale" });
  });
  it("playback commands without a running show are refused", () => {
    for (const type of ["play", "pause"] as const) expect(press(picked(), "host", { type, filmId: "reel" }, T0)).toMatchObject({ ok: false, error: "cinemaIdle" });
  });
});

describe("the shared shelf", () => {
  const add = (s: CinemaState, url: string, title?: string) => press(s, "guest", { type: "add", url, title }, T0);
  it("adds, names and dedupes films, then removes them", () => {
    const a = add(emptyCinema(), "https://youtu.be/dQw4w9WgXcQ", "  Our\u0000   song  ");
    expect(a.ok && a.state.shelf).toEqual([{ id: "yt:dQw4w9WgXcQ", title: "Our song", by: "guest", source: { kind: "youtube", videoId: "dQw4w9WgXcQ" } }]);
    expect(add(a.state, "https://www.youtube.com/watch?v=dQw4w9WgXcQ")).toMatchObject({ ok: true, changed: false });
    const sel = ok(a.state, "host", { type: "select", filmId: "yt:dQw4w9WgXcQ" }, T0);
    const gone = ok(sel, "host", { type: "remove", filmId: "yt:dQw4w9WgXcQ" }, T0);
    expect(gone.shelf).toEqual([]);
    expect(gone.film).toBeNull();
  });
  it("refuses bad links, a full shelf and removing what is on screen", () => {
    expect(add(emptyCinema(), "http://example.org/a.mp4")).toMatchObject({ ok: false, error: "cinemaLink" });
    let s = emptyCinema();
    for (let i = 0; i < SHELF_MAX; i++) s = add(s, `https://cdn.example.com/${i}.mp4`).state;
    expect(add(s, "https://cdn.example.com/more.mp4")).toMatchObject({ ok: false, error: "cinemaFull" });
    const first = s.shelf[0].id;
    s = ok(ok(s, "host", { type: "select", filmId: first }, T0), "host", { type: "start", filmId: first }, T0);
    expect(press(s, "host", { type: "remove", filmId: first }, T0)).toMatchObject({ ok: false, error: "cinemaInUse" });
    expect(press(s, "host", { type: "remove", filmId: "reel" }, T0)).toMatchObject({ ok: true, changed: false }); // built-ins stay
  });
  it("cannot pick a film that does not exist", () => {
    expect(press(emptyCinema(), "host", { type: "select", filmId: "nope" }, T0)).toMatchObject({ ok: false, error: "cinemaNoFilm" });
  });
});

describe("an empty room", () => {
  it("is left alone while someone watched recently, then pauses once where they left off", () => {
    const s = { ...running(), seenAt: playingAt + 20_000 };
    expect(idlePause(s, playingAt + 20_000 + EMPTY_PAUSE_MS - 1)).toBeNull();
    const paused = idlePause(s, playingAt + 3_600_000)!;
    expect(paused).toMatchObject({ playing: false, position: 20, action: "idle", by: null, rev: s.rev + 1 });
    expect(idlePause(paused, playingAt + 7_200_000)).toBeNull();
  });
});

describe("stored state", () => {
  it("starts empty for a missing or unknown row and hides internals from clients", () => {
    for (const v of [undefined, null, 3, {}, { v: 2, rev: 1 }]) expect(readCinema(v)).toEqual(emptyCinema());
    const view = viewCinema(running());
    expect(view).not.toHaveProperty("recent");
    expect(view).not.toHaveProperty("seenAt");
  });
});
