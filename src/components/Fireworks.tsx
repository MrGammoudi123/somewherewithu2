"use client";
import { useEffect, useRef } from "react";
import { audio } from "@/game/audio";
import { hash2 } from "@/game/map";
import { QUIET_MS, SHOW_MS } from "@/lib/midnight";

type Shape = "ball" | "ring" | "heart" | "willow" | "year";
type Shell = { t: number; x: number; y: number; s: Shape; c: number; r: number };
const PALETTES = [["#fff6d0", "#ffd27a", "#e8903f"], ["#ffe3ee", "#ff8fb4", "#c0436f"], ["#e2f5ff", "#7fc8ff", "#3a6fc0"], ["#f0e6ff", "#b9a0ff", "#6a4cc2"], ["#eaffe6", "#9be59a", "#3a9c6a"]];

/** One fixed programme. Everybody who opens the page at any moment sees the same second of it. */
const SHOW: Shell[] = [
  { t: 1.6, x: 0.5, y: 0.3, s: "ball", c: 0, r: 1.1 },
  { t: 2.5, x: 0.24, y: 0.36, s: "ball", c: 1, r: 0.9 }, { t: 2.8, x: 0.76, y: 0.34, s: "ball", c: 2, r: 0.9 },
  { t: 3.9, x: 0.38, y: 0.22, s: "ring", c: 3, r: 0.9 }, { t: 4.2, x: 0.63, y: 0.24, s: "ring", c: 4, r: 0.9 },
  { t: 5.3, x: 0.5, y: 0.3, s: "heart", c: 1, r: 1.25 },
  { t: 6.6, x: 0.2, y: 0.26, s: "willow", c: 0, r: 1.05 }, { t: 6.9, x: 0.8, y: 0.26, s: "willow", c: 0, r: 1.05 },
  { t: 8.0, x: 0.35, y: 0.4, s: "ball", c: 4, r: 0.8 }, { t: 8.3, x: 0.65, y: 0.4, s: "ball", c: 3, r: 0.8 }, { t: 8.6, x: 0.5, y: 0.2, s: "ring", c: 2, r: 1 },
  { t: 9.8, x: 0.5, y: 0.3, s: "year", c: 0, r: 1 },
  { t: 11.6, x: 0.16, y: 0.32, s: "ball", c: 1, r: 1 }, { t: 11.8, x: 0.84, y: 0.32, s: "ball", c: 2, r: 1 },
  { t: 12.5, x: 0.32, y: 0.24, s: "willow", c: 1, r: 1.1 }, { t: 12.8, x: 0.68, y: 0.24, s: "willow", c: 3, r: 1.1 },
  { t: 13.6, x: 0.5, y: 0.28, s: "heart", c: 1, r: 1.5 }, { t: 13.9, x: 0.26, y: 0.42, s: "ring", c: 0, r: 0.8 }, { t: 14.1, x: 0.74, y: 0.42, s: "ring", c: 0, r: 0.8 },
];
/** After the show, a few quiet shells keep the sky alive behind the memory card. */
const CODA: Shell[] = [{ t: 1, x: 0.14, y: 0.24, s: "ball", c: 0, r: 0.8 }, { t: 4.2, x: 0.86, y: 0.2, s: "ring", c: 1, r: 0.8 }, { t: 7.6, x: 0.2, y: 0.14, s: "willow", c: 0, r: 0.8 }, { t: 10.4, x: 0.82, y: 0.3, s: "heart", c: 1, r: 0.7 }];
const CODA_S = 13;
const DIGITS: Record<string, string[]> = { "2": ["111", "001", "111", "100", "111"], "0": ["111", "101", "101", "101", "111"], "7": ["111", "001", "010", "010", "010"] };
const YEAR = [..."2027"].flatMap((d, k) => DIGITS[d].flatMap((row, y) => [...row].flatMap((b, x) => (b === "1" ? [[k * 4 + x - 7, y - 2], [k * 4 + x - 6.5, y - 2], [k * 4 + x - 7, y - 1.5], [k * 4 + x - 6.5, y - 1.5]] : []))));

function paint(c: CanvasRenderingContext2D, w: number, h: number, shells: Shell[], t: number) {
  const unit = Math.min(w, h * 1.1);
  shells.forEach((f, i) => {
    const age = t - f.t, x0 = Math.round(f.x * w), y0 = Math.round(f.y * h), pal = PALETTES[f.c];
    if (age > -0.85 && age < 0) {
      // rising shell with a short ember tail
      const k = 1 + age / 0.85, e = 1 - (1 - k) ** 2;
      for (let j = 0; j < 9; j++) { const y = h - (h - y0) * e + j * 2; c.globalAlpha = 1 - j / 9; c.fillStyle = j < 2 ? "#fff6d0" : "#e8903f"; c.fillRect(x0 + Math.round(Math.sin((y + i * 9) / 7)), Math.round(y), 1, j < 2 ? 2 : 1); }
      return;
    }
    const life = f.s === "year" ? 3.4 : f.s === "willow" ? 3.1 : 2.4;
    if (age < 0 || age > life) return;
    const spread = 1 - Math.exp(-age * 3.1), fade = age / life, size = unit * 0.2 * f.r;
    if (age < 0.12) { c.globalAlpha = 0.5; c.fillStyle = pal[0]; const q = Math.round(size * 0.35); c.fillRect(x0 - q / 2, y0 - q / 2, q, q); }
    const dot = (dx: number, dy: number, j: number) => {
      if (hash2(j, i, 501) < (fade - 0.45) * 1.9) return; // sparks go out one by one instead of blurring away
      const drop = age * age * (f.s === "willow" ? 9 : f.s === "year" ? 1.2 : 4.5);
      const tw = fade > 0.45 && (Math.floor(age * 14) + j) % 3 === 0;
      if (f.s === "year") {
        // solid digits that form, hold, then crumble
        const cell = Math.ceil(size / 10.4) + 1;
        c.globalAlpha = 1 - Math.max(0, fade - 0.6);
        c.fillStyle = tw ? "#ffffff" : pal[(Math.floor(dy * 5.2) + 9) % 3 === 2 ? 1 : 0];
        c.fillRect(Math.round(x0 + dx * spread * size), Math.round(y0 + dy * spread * size + drop), cell, cell);
        return;
      }
      for (let q = 0; q < (f.s === "willow" ? 6 : 4); q++) {
        const b = spread - q * (f.s === "willow" ? 0.075 : 0.045) * (1 - fade);
        if (b <= 0) break;
        c.globalAlpha = (1 - q * 0.24) * (1 - fade * 0.45);
        c.fillStyle = tw ? "#ffffff" : pal[Math.min(2, (q > 0 ? 1 : 0) + (fade > 0.55 ? 1 : 0))];
        const s = q === 0 && fade < 0.7 ? 2 : 1;
        c.fillRect(Math.round(x0 + dx * b * size), Math.round(y0 + dy * b * size + drop), s, s);
      }
    };
    if (f.s === "year") YEAR.forEach(([x, y], j) => dot(x / 5.2, y / 5.2, j));
    else if (f.s === "heart") for (let j = 0; j < 84; j++) { const a = (j / 84) * Math.PI * 2, k = j % 2 ? 1 : 0.62; dot((16 * Math.sin(a) ** 3 * k) / 17, (-(13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a)) * k) / 17, j); }
    else { const n = f.s === "ring" ? 56 : 96; for (let j = 0; j < n; j++) { const a = (j / n) * Math.PI * 2 * (f.s === "ring" ? 1 : 7.03), k = f.s === "ring" ? (j % 2 ? 1 : 0.55) : Math.sqrt((j + 0.5) / n); dot(Math.cos(a) * k, Math.sin(a) * k * 0.94, j); } }
  });
  c.globalAlpha = 1;
}

/** The night comes down over the upper half of the view: dark, starry, and open enough for the light show. */
function curtain(c: CanvasRenderingContext2D, w: number, h: number, t: number) {
  const k = Math.min(1, t / 1.4), end = Math.round(h * (w < h ? 0.58 : 0.66));
  for (let y = 0; y < end; y++) {
    const v = y / end, a = k * (v < 0.5 ? 0.95 : 0.95 * (1 - (v - 0.5) / 0.5) ** 1.3);
    c.fillStyle = `rgba(${10 + v * 34},${13 + v * 26},${42 + v * 62},${a.toFixed(3)})`;
    c.fillRect(0, y, w, 1);
  }
  for (let i = 0; i < 90; i++) {
    const y = hash2(i, 2, 502) * end * 0.72, tw = 0.35 + 0.65 * Math.abs(Math.sin(t * (0.6 + hash2(i, 3, 502)) + i));
    c.globalAlpha = k * tw * (1 - (y / end) * 0.7);
    c.fillStyle = i % 6 ? "#ffffff" : "#ffe6c2";
    c.fillRect(Math.floor(hash2(i, 1, 502) * w), Math.floor(y), 1, 1);
  }
  c.globalAlpha = 1;
}

/** Low-resolution canvas over the island. `elapsed` is derived from the server event, never from the device clock. */
export default function Fireworks({ elapsed }: { elapsed: () => number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const read = useRef(elapsed);
  useEffect(() => { read.current = elapsed; });
  useEffect(() => {
    const cv = ref.current!, c = cv.getContext("2d")!;
    let raf = 0, last = read.current() / 1000, frame = 0;
    const loop = () => {
      raf = requestAnimationFrame(loop);
      if (frame++ % 2) return; // 30 fps suits the pixel look and saves batteries
      const px = window.innerWidth < 700 ? 2 : 3, w = Math.ceil(window.innerWidth / px), h = Math.ceil(window.innerHeight / px);
      if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
      c.clearRect(0, 0, w, h);
      const ms = read.current(), t = ms / 1000;
      curtain(c, w, h, t);
      if (ms < QUIET_MS) { last = t; return; }
      paint(c, w, h, SHOW, t);
      for (const f of SHOW) if (last < f.t && t >= f.t && t - f.t < 0.5) audio.play("boom");
      if (ms > SHOW_MS) paint(c, w, h, CODA, (t - SHOW_MS / 1000) % CODA_S);
      last = t;
    };
    loop();
    return () => cancelAnimationFrame(raf);
  }, []);
  return <canvas ref={ref} aria-hidden="true" className="absolute inset-0 h-full w-full" />;
}
