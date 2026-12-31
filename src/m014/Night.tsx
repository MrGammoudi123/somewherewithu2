"use client";
/** The three night scenes: the sky over the finale, our constellation, and the island. */
import { useEffect, useRef, useState } from "react";
import type { Appearance } from "@/db/schema";
import { FRAME_H, FRAME_W, renderSheetFrame } from "@/game/character";
import { hash2 } from "@/game/map";
import { QUIET_MS, SHOW_MS } from "@/lib/midnight";
import { getPrefs } from "@/lib/prefs";
import { m014 } from "./link";
import { lullaby, starSound } from "./sound";
import { count, ISLAND_FRESH_MS, STAR_IDS, type Spot, type StarId } from "./state";
import type { View } from "./view";
import css from "./m014.module.css";

/* ------------------------------------------------------------------- finale */

/** A name sampled into star positions, so any name works. */
function starsOf(name: string) {
  const c = document.createElement("canvas");
  c.width = 90; c.height = 14;
  const g = c.getContext("2d", { willReadFrequently: true })!;
  g.font = "bold 12px monospace"; g.textAlign = "center"; g.fillStyle = "#fff";
  g.fillText(name.toUpperCase().slice(0, 9), 45, 11);
  const data = g.getImageData(0, 0, 90, 14).data, out: [number, number][] = [];
  for (let y = 0; y < 14; y++) for (let x = 0; x < 90; x++) if (data[(y * 90 + x) * 4 + 3] > 110) out.push([x - 45, y - 7]);
  return out;
}

/**
 * Drawn over the existing fireworks and gone before the letter appears. Timed from the show's own
 * start, so both screens see the same second. Takes no input and changes no progress.
 */
export function FinaleSky({ elapsed, names }: { elapsed: () => number; names: [string, string] }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const clock = useRef(elapsed);
  useEffect(() => { clock.current = elapsed; });
  const [a, b] = names;
  useEffect(() => {
    const cv = ref.current!, c = cv.getContext("2d")!, calm = getPrefs().calm, stars = [starsOf(a), starsOf(b)];
    let raf = 0, last = 0;
    const paint = (ts: number) => {
      raf = requestAnimationFrame(paint);
      if (ts - last < 50) return; // 20 fps is plenty for drifting petals and still stars
      last = ts;
      const w = Math.ceil(cv.clientWidth / 4), h = Math.ceil(cv.clientHeight / 4);
      if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
      c.clearRect(0, 0, w, h);
      const ms = clock.current(), t = ms / 1000, end = SHOW_MS / 1000;
      if (ms < QUIET_MS || t >= end) return;
      const out = Math.min(1, (end - t) / 0.8);
      // falling petals
      for (let i = 0; i < (calm ? 12 : 24); i++) {
        const y = ((t * (5 + (i % 5) * 2) + hash2(i, 1, 7) * h * 1.3) % (h + 10)) - 5, x = hash2(i, 2, 7) * w + (calm ? 0 : Math.sin(t + i) * 5);
        c.globalAlpha = 0.8 * out; c.fillStyle = i % 3 ? "#ff9ac0" : "#ffe3ee";
        c.fillRect(Math.round(x), Math.round(calm ? hash2(i, 3, 7) * h : y), 2, 1 + (i % 2));
      }
      // the river answers each burst with a few broken reflections
      for (let i = 0; i < 40; i++) {
        c.globalAlpha = (0.18 + (calm ? 0 : Math.sin(t * 3 + i) * 0.14)) * out;
        c.fillStyle = ["#ffd27a", "#ff8fb4", "#7fc8ff", "#b9a0ff"][(Math.floor(t / 1.4) + (i % 2)) % 4];
        c.fillRect(Math.round(hash2(i, 4, 9) * w), Math.round(h * 0.86 + hash2(i, 5, 9) * h * 0.13), 3 + (i % 4), 1);
      }
      if (t < 7) return;
      const wide = w > h * 1.15, scale = Math.max(1, Math.floor(w / (wide ? 150 : 62)));
      const spots: [number, number][] = wide ? [[w * 0.25, h * 0.64], [w * 0.75, h * 0.64]] : [[w / 2, h * 0.55], [w / 2, h * 0.76]];
      stars.forEach((points, n) => points.forEach(([x, y], i) => {
        const born = 7 + n * 1.5 + hash2(i, n, 11) * 3;
        if (t < born) return;
        const alpha = Math.min(1, t - born) * out;
        c.globalAlpha = alpha * 0.85; c.fillStyle = "#1b1534";
        c.fillRect(Math.round(spots[n][0] + x * scale) - 1, Math.round(spots[n][1] + y * scale) - 1, scale + 2, scale + 2);
      }));
      stars.forEach((points, n) => points.forEach(([x, y], i) => {
        const born = 7 + n * 1.5 + hash2(i, n, 11) * 3;
        if (t < born) return;
        c.globalAlpha = Math.min(1, t - born) * out * (calm ? 1 : 0.85 + Math.sin(t * 4 + i) * 0.15);
        c.fillStyle = i % 6 ? "#fff6d0" : "#ffd27a";
        c.fillRect(Math.round(spots[n][0] + x * scale), Math.round(spots[n][1] + y * scale), scale, scale);
      }));
      // a heart constellation between the two names, drawn line by line
      const k = Math.max(0, Math.min(1, (t - 10) / 3)), r = Math.min(w, h) * (wide ? 0.07 : 0.055), cx = w / 2, cy = wide ? h * 0.64 : h * 0.655;
      const pt = (i: number): [number, number] => { const q = (i / 12) * Math.PI * 2; return [cx + (r * 16 * Math.sin(q) ** 3) / 16, cy - (r * (13 * Math.cos(q) - 5 * Math.cos(2 * q) - 2 * Math.cos(3 * q) - Math.cos(4 * q))) / 16]; };
      c.strokeStyle = "#ff8fb4"; c.lineWidth = 1; c.globalAlpha = 0.7 * out;
      for (let i = 0; i < Math.floor(k * 12); i++) { c.beginPath(); c.moveTo(...pt(i)); c.lineTo(...pt(i + 1)); c.stroke(); }
      for (let i = 0; i <= Math.floor(k * 11); i++) if (k > 0) { const [x, y] = pt(i); c.globalAlpha = out; c.fillStyle = "#fff"; c.fillRect(Math.round(x) - 1, Math.round(y) - 1, 2, 2); }
    };
    raf = requestAnimationFrame(paint);
    return () => cancelAnimationFrame(raf);
  }, [a, b]);
  return <canvas ref={ref} className={css.finale} aria-hidden="true" data-m014-finale="" />;
}

/* ------------------------------------------------------------ constellation */

const AT: Record<StarId, [number, number]> = { care: [50, 30], brave: [28, 17], laugh: [12, 42], night: [50, 84], together: [88, 42], quiet: [72, 17], next: [50, 56] };
const RING: [StarId, StarId][] = [["care", "brave"], ["brave", "laugh"], ["laugh", "night"], ["night", "together"], ["together", "quiet"], ["quiet", "care"], ["care", "next"], ["next", "night"]];
const ICON: Record<StarId, string> = { care: "🥛", brave: "🌱", laugh: "😄", night: "🌙", together: "🫶", quiet: "🕯️", next: "🦋" };

export function Constellation({ view, owner, onClose }: { view: View; owner: object; onClose: () => void }) {
  const [sel, setSel] = useState<StarId | null>(null);
  const [failed, setFailed] = useState(false);
  const seen = view.me?.stars ?? {}, done = count(seen) === STAR_IDS.length;
  useEffect(() => {
    const key = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [onClose]);
  function pick(id: StarId) {
    setSel(id); setFailed(false); starSound(STAR_IDS.indexOf(id));
    // Replaying a visited star only reads it again; nothing is counted twice.
    if (!seen[id]) void m014.send(owner, { type: "star", id }).then((r) => setFailed(!r.ok));
  }
  return (
    <section className={css.night} role="dialog" aria-modal="true" aria-label="Our constellation">
      <header><h2 className="pixel-font">Our constellation · {count(seen)}/7</h2><button className={css.act} onClick={onClose}>Close</button></header>
      <div className={css.sky}>
        <div className={css.square}>
        <svg viewBox="0 0 100 100" aria-hidden="true">
          {Array.from({ length: 50 }, (_, i) => <rect key={i} x={hash2(i, 1, 21) * 100} y={hash2(i, 2, 21) * 100} width="0.5" height="0.5" fill="#dfe8ff" opacity={0.25 + hash2(i, 3, 21) * 0.5} />)}
          {RING.filter(([p, q]) => seen[p] && seen[q]).map(([p, q]) => <line key={p + q} className={css.line} x1={AT[p][0]} y1={AT[p][1]} x2={AT[q][0]} y2={AT[q][1]} pathLength={100} />)}
          {done && (
            <g>
              <path className={css.line} pathLength={100} d="M50 30 C42 6 8 14 12 42 C15 62 36 74 50 84 C64 74 85 62 88 42 C92 14 58 6 50 30Z" style={{ stroke: "#ff8fb4" }} />
              <path className={css.line} pathLength={100} d="M50 56 C40 38 24 36 27 48 C29 56 42 58 50 56 C42 58 34 66 40 70 C46 72 50 62 50 56 C50 62 54 72 60 70 C66 66 58 58 50 56 C58 58 71 56 73 48 C76 36 60 38 50 56Z" style={{ stroke: "#b9a0ff" }} />
              <text x="30" y="96" fontSize="6" fill="#ffe0a0" textAnchor="middle">I</text><text x="70" y="96" fontSize="6" fill="#ffe0a0" textAnchor="middle">E</text><text x="50" y="96" fontSize="6" fill="#ff8fb4" textAnchor="middle">♥</text>
            </g>
          )}
        </svg>
        {STAR_IDS.map((id, i) => <button key={id} className={`${css.star} ${seen[id] ? css.lit : ""}`} style={{ left: `${AT[id][0]}%`, top: `${AT[id][1]}%` }} aria-label={`Star ${i + 1}${seen[id] ? ", visited" : ""}`} aria-pressed={sel === id} onClick={() => pick(id)}>{seen[id] ? "★" : "✦"}</button>)}
        </div>
      </div>
      <div className={css.memory} aria-live="polite">
        {sel && view.text.stars[sel] ? <><span aria-hidden="true" style={{ fontSize: "1.5rem" }}>{ICON[sel]}</span><p className={css.paper}>{view.text.stars[sel]}</p></>
          : done ? <p className={css.paper}>Farachaa w 9alb. Hekka nchoufna.</p> : <p>Ekhtar nejma.</p>}
        {failed && <p role="alert">That star did not save. Tap it again.</p>}
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------- island */

const W = 240, H = 190;
const PLACE: Record<Spot, { label: string; host: [number, number]; guest: [number, number] }> = {
  shore: { label: "Shore", host: [52, 140], guest: [74, 140] },
  table: { label: "Table", host: [103, 163], guest: [139, 163] },
  swing: { label: "Swing", host: [164, 156], guest: [184, 148] },
  dance: { label: "Dance", host: [55, 176], guest: [67, 176] },
  mailbox: { label: "Mailbox", host: [204, 178], guest: [222, 178] },
};

function spriteOf(look: Appearance) {
  const cache = new Map<string, HTMLCanvasElement>();
  return (frame: string) => {
    let c = cache.get(frame);
    if (!c) {
      c = document.createElement("canvas"); c.width = FRAME_W; c.height = FRAME_H;
      renderSheetFrame(c.getContext("2d", { willReadFrequently: true })!, 0, frame, look);
      cache.set(frame, c);
    }
    return c;
  };
}

function scenery(c: CanvasRenderingContext2D, t: number, calm: boolean, swinging: boolean) {
  const R = (col: string, x: number, y: number, w: number, h: number) => { c.fillStyle = col; c.fillRect(Math.round(x), Math.round(y), w, h); };
  const s = calm ? 0 : t;
  R("#0d1233", 0, 0, W, 30); R("#141a45", 0, 30, W, 25); R("#1d2558", 0, 55, W, 21);
  for (let i = 0; i < 60; i++) { c.globalAlpha = 0.35 + Math.abs(Math.sin(s * 0.8 + i)) * 0.5; R("#dfe8ff", hash2(i, 1, 33) * W, hash2(i, 2, 33) * 70, 1, 1); }
  c.globalAlpha = 1;
  for (let y = -9; y <= 9; y++) { const w = Math.round(Math.sqrt(81 - y * y)); R("#fff1c4", 44 - w, 26 + y, w * 2, 1); }
  R("#e8d59a", 40, 22, 3, 3); R("#e8d59a", 47, 29, 2, 2);
  R("#1f3a6e", 0, 76, W, 50);
  for (let i = 0; i < 46; i++) { const y = 79 + hash2(i, 3, 33) * 44, x = (hash2(i, 4, 33) * W + Math.sin(s * 0.7 + i) * 6 + W) % W; R(Math.abs(x - 44) < 16 ? "#f5e2a0" : "#4d74b8", x, y, 4 + (i % 5), 1); }
  R("#d9bd8c", 0, 126, W, 64); R("#c9a877", 0, 126, W, 3);
  for (let i = 0; i < 90; i++) R(i % 2 ? "#c9a877" : "#e8d2a6", hash2(i, 5, 33) * W, 132 + hash2(i, 6, 33) * 56, 2, 1);
  // gentle waves and a glowing shoreline
  for (let x = 0; x < W; x += 2) {
    const y = 125 + Math.sin(x / 17 + s * 1.2) * 2.2;
    R("#bfe8ff", x, y, 2, 2); c.globalAlpha = 0.45 + Math.sin(x / 9 - s * 2) * 0.4; R("#7fffe0", x, y + 2, 2, 1); c.globalAlpha = 1;
  }
  // sakura and its swing
  R("#4a2c3c", 208, 62, 9, 96); R("#6b4352", 210, 64, 3, 92); R("#4a2c3c", 162, 74, 50, 5);
  for (let i = 0; i < 110; i++) { const a = hash2(i, 7, 33) * Math.PI * 2, r = Math.sqrt(hash2(i, 8, 33)); R(["#e0668f", "#ff9ac0", "#ffc6d4"][i % 3], 200 + Math.cos(a) * r * 38 + Math.sin(s + i) * 0.7, 56 + Math.sin(a) * r * 22, 5, 4); }
  const sway = swinging && !calm ? Math.sin(t * 1.8) * 7 : Math.sin(s) * 1;
  for (const dx of [-7, 7]) { c.strokeStyle = "#d9c39a"; c.lineWidth = 1; c.beginPath(); c.moveTo(174 + dx, 78); c.lineTo(174 + dx + sway, 140); c.stroke(); }
  for (let i = 0; i < 12; i++) R("#ffc6d4", (hash2(i, 9, 33) * W + s * 6) % W, (hash2(i, 10, 33) * H + s * 9) % H, 2, 2);
  // dinner for two
  for (const x of [96, 134]) { R("#6b4329", x, 140, 11, 3); R("#6b4329", x + (x < 120 ? 0 : 8), 140, 3, 20); R("#8a5a3a", x, 152, 11, 3); }
  R("#2a1f3d", 108, 147, 26, 4); R("#fff3e0", 109, 147, 24, 7); R("#c2365a", 109, 154, 24, 1); R("#6b4329", 119, 155, 4, 10);
  R("#c2365a", 119, 141, 4, 6); R("#ff8fb4", 119, 139, 4, 3);
  for (const x of [112, 129]) { R("#fff6d0", x, 142, 2, 5); R(Math.floor(s * 8 + x) % 3 ? "#ffd27a" : "#e8903f", x, 139 - (Math.floor(s * 6 + x) % 2), 2, 3); }
  // lanterns with their warm pools
  for (const [x, y] of [[22, 132], [92, 130], [150, 176], [232, 140]]) {
    c.globalAlpha = 0.14 + Math.sin(s * 5 + x) * 0.02; for (let r = 14; r > 4; r -= 5) R("#ffb45e", x - r, y - r / 2, r * 2 + 4, r); c.globalAlpha = 1;
    R("#2a1f3d", x, y - 5, 5, 8); R("#ffd27a", x + 1, y - 3, 3, 4); R("#2a1f3d", x + 2, y + 3, 1, 7);
  }
  // dance circle and mailbox
  for (let i = 0; i < 20; i++) { const a = (i / 20) * Math.PI * 2; R(i % 2 ? "#ff9ac0" : "#ffffff", 62 + Math.cos(a) * 20, 175 + Math.sin(a) * 7, 2, 2); }
  R("#6b4329", 212, 165, 3, 14); R("#3f86b8", 207, 155, 14, 11); R("#7fc8ff", 207, 155, 14, 3); R("#2a1f3d", 210, 160, 8, 1); R("#c2365a", 221, 153, 2, 7);
  return sway;
}

export function Island({ view, owner, role, names, looks, onClose, onLetters }: { view: View; owner: object; role: "host" | "guest"; names: Record<"host" | "guest", string>; looks: Record<"host" | "guest", Appearance | null>; onClose: () => void; onLetters: () => void }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const [spot, setSpot] = useState<Spot>("shore");
  const [arriving, setArriving] = useState(() => !getPrefs().calm);
  const [offline, setOffline] = useState(false);
  const other = role === "host" ? "guest" : "host";
  const together = !!view.mate?.island && view.serverNow - view.mate.island.at < ISLAND_FRESH_MS;
  const mateSpot = together ? view.mate!.island!.spot : null;
  useEffect(() => {
    // An open letter closes first; a second Escape sails home.
    const key = (e: KeyboardEvent) => e.key === "Escape" && !document.querySelector('[aria-label="Letters through time"]') && onClose();
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [onClose]);
  const live = useRef({ spot, mateSpot, arriving });
  useEffect(() => { live.current = { spot, mateSpot, arriving }; });
  // Every sync hands over a new partner object; only a real change of look may restart the scene.
  const lookKey = JSON.stringify(looks);

  useEffect(() => { if (!arriving) return; const t = setTimeout(() => setArriving(false), 4500); return () => clearTimeout(t); }, [arriving]);
  // A heartbeat while this view is open and visible: how each one knows the other really is here.
  useEffect(() => {
    const beat = () => { if (!document.hidden) void m014.send(owner, { type: "island", spot }).then((r) => setOffline(!r.ok)); };
    beat();
    const t = setInterval(beat, 8000);
    document.addEventListener("visibilitychange", beat);
    return () => { clearInterval(t); document.removeEventListener("visibilitychange", beat); };
  }, [owner, spot]);
  useEffect(() => () => void m014.send(owner, { type: "leave-island" }), [owner]);

  useEffect(() => {
    const cv = ref.current!, c = cv.getContext("2d")!, calm = getPrefs().calm;
    // Tall phones see a narrower window that follows you, so people stay large and readable.
    let viewW = W, camX = 0;
    const fit = () => {
      const box = cv.parentElement!;
      viewW = box.clientWidth / box.clientHeight < 0.95 ? 150 : W;
      cv.width = viewW;
      const k = Math.min(box.clientWidth / viewW, box.clientHeight / H);
      cv.style.width = `${Math.floor(viewW * k)}px`; cv.style.height = `${Math.floor(H * k)}px`;
    };
    fit();
    // The controls below grow after the crossing, so watch the frame itself, not only the window.
    const watch = new ResizeObserver(fit);
    watch.observe(cv.parentElement!);
    const l = JSON.parse(lookKey) as Record<"host" | "guest", Appearance | null>;
    const sprites = { host: l.host && spriteOf(l.host), guest: l.guest && spriteOf(l.guest) };
    const pos = { host: [...PLACE.shore.host], guest: [...PLACE.shore.guest] };
    const start = performance.now();
    let raf = 0, last = start;
    const paint = (ts: number) => {
      raf = requestAnimationFrame(paint);
      if (ts - last < 33) return;
      const dt = Math.min(0.1, (ts - last) / 1000); last = ts;
      const t = ts / 1000, now = live.current;
      c.imageSmoothingEnabled = false;
      const dancing = now.spot === "dance" && now.mateSpot === "dance";
      const want = now.arriving ? 0 : Math.max(0, Math.min(W - viewW, PLACE[now.spot][role][0] - viewW / 2));
      camX = calm ? want : camX + (want - camX) * Math.min(1, dt * 2.5);
      cv.dataset.cam = String(Math.round(camX));
      c.setTransform(1, 0, 0, 1, -Math.round(camX), 0);
      const sway = scenery(c, t, calm, now.spot === "swing" || now.mateSpot === "swing");
      if (now.arriving) {
        // the little boat crosses the water toward the sand
        const k = Math.min(1, (ts - start) / 4200), x = -40 + k * 130, y = 92 + k * 26 + Math.sin(t * 3) * 1.5;
        c.fillStyle = "#8a5a3a"; c.fillRect(x, y, 34, 6); c.fillStyle = "#fff3e0"; c.fillRect(x + 10, y - 14, 10, 12); c.fillStyle = "#d9c39a"; c.fillRect(x + 20, y - 17, 1, 17);
        c.fillStyle = "#ffd27a"; c.fillRect(x + 29, y - 5, 4, 5);
        return;
      }
      for (const who of ["host", "guest"] as const) {
        const at = who === role ? now.spot : now.mateSpot, sprite = sprites[who];
        if (!at || !sprite) continue;
        let [gx, gy] = PLACE[at][who];
        if (at === "swing" && who === "guest") gx = 174 + sway;
        if (at === "dance" && dancing && !calm) { const a = t * 1.4 + (who === "host" ? Math.PI : 0); gx = 62 + Math.cos(a) * 7; gy = 175 + Math.sin(a) * 3; }
        const p = pos[who], dx = gx - p[0], dy = gy - p[1], d = Math.hypot(dx, dy), walking = d > 10;
        const step = calm || !walking ? d : Math.min(d, 55 * dt);
        if (d > 0.1) { p[0] += (dx / d) * step; p[1] += (dy / d) * step; }
        const seated = !walking && (at === "table" || (at === "swing" && who === "guest"));
        const frame = walking ? `${dx < 0 ? "left" : "right"}-walk${Math.floor(t * 8) % 4}` : seated ? `${at === "table" ? (who === "host" ? "right" : "left") : "down"}-sit0`
          : dancing && at === "dance" ? `${who === "host" ? "right" : "left"}-idle${Math.floor(t * 2) % 2}` : `down-idle${Math.floor(t * 1.5) % 2}`;
        c.fillStyle = "rgba(33,25,55,.35)"; c.fillRect(Math.round(p[0]) - 6, Math.round(p[1]) - 1, 12, 2);
        c.drawImage(sprite(frame), Math.round(p[0]) - FRAME_W / 2, Math.round(p[1]) - FRAME_H);
      }
    };
    raf = requestAnimationFrame(paint);
    return () => { cancelAnimationFrame(raf); watch.disconnect(); };
  }, [lookKey, role]);

  const nearest = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const cv = e.currentTarget, r = cv.getBoundingClientRect(), x = ((e.clientX - r.left) / r.width) * cv.width + Number(cv.dataset.cam ?? 0), y = ((e.clientY - r.top) / r.height) * H;
    const d = (s: Spot) => Math.hypot(PLACE[s][role][0] - x, PLACE[s][role][1] - 10 - y);
    setSpot((Object.keys(PLACE) as Spot[]).reduce((a, b) => (d(a) < d(b) ? a : b)));
  };

  return (
    <section className={css.night} role="dialog" aria-modal="true" aria-label="Our island">
      <header><h2 className="pixel-font">Our island</h2><button className={css.act} onClick={onClose}>Sail back</button></header>
      <div className={css.island}><canvas ref={ref} width={W} height={H} onClick={nearest} aria-label="A moonlit beach with a sakura tree, a table for two, a swing and a mailbox" /></div>
      <div className={css.memory} aria-live="polite">
        {arriving ? <button className={css.act} onClick={() => setArriving(false)}>Skip the crossing</button> : (
          <>
            <p className={css.small}>{offline ? "Reconnecting…" : together ? `${names[other]} is here with you.` : `${names[other]} is not on the island right now.`}</p>
            <div className={css.row}>{(Object.keys(PLACE) as Spot[]).map((s) => <button key={s} className={`${css.act} ${spot === s ? css.gold : ""}`} aria-pressed={spot === s} onClick={() => setSpot(s)}>{PLACE[s].label}</button>)}</div>
            {spot === "table" && <p>{together && mateSpot === "table" ? "3asha zouz, w el 7keya ma tofech." : "El kursi el le5or yestanna."}</p>}
            {spot === "dance" && <div className={css.row}><p>{together && mateSpot === "dance" ? "Chwaya chwaya… hakka." : "Khotwa wa7dek, 7atta yji."}</p><button className={css.act} onClick={lullaby}>♫ Music</button></div>}
            {spot === "mailbox" && <button className={css.act} onClick={onLetters}>💌 Open the mailbox</button>}
          </>
        )}
      </div>
    </section>
  );
}
