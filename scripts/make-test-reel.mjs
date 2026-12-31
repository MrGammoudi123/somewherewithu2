// Renders the cinema's built-in test film: original pixel art and synthesized music, no
// third-party material. A big timecode makes sync between two screens visible by eye.
//   node scripts/make-test-reel.mjs   (needs ffmpeg with libx264, libvpx-vp9, aac, libopus)
import { spawn } from "node:child_process";
import { mkdirSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

const W = 192, H = 108, FPS = 15, SECONDS = 120, SCALE = 4;
const out = path.resolve(import.meta.dirname, "../public/cinema");
mkdirSync(out, { recursive: true });

/* ------------------------------------------------------------- drawing */
const buf = Buffer.alloc(W * H * 3);
const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
function px(x, y, c, a = 1) {
  x = Math.round(x); y = Math.round(y);
  if (x < 0 || y < 0 || x >= W || y >= H) return;
  const o = (y * W + x) * 3, [r, g, b] = typeof c === "string" ? hex(c) : c;
  buf[o] = buf[o] * (1 - a) + r * a; buf[o + 1] = buf[o + 1] * (1 - a) + g * a; buf[o + 2] = buf[o + 2] * (1 - a) + b * a;
}
const rect = (x, y, w, h, c, a) => { for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) px(x + i, y + j, c, a); };
const disc = (cx, cy, r, c, a) => { for (let y = -r; y <= r; y++) for (let x = -r; x <= r; x++) if (x * x + y * y <= r * r + r * 0.6) px(cx + x, cy + y, c, a); };
const rand = (i, k = 1) => { const s = Math.sin(i * 127.1 + k * 311.7) * 43758.5453; return s - Math.floor(s); };
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
const dither = (x, y) => BAYER[(y & 3) * 4 + (x & 3)] / 16 - 0.47;

// 5×7 pixel letters
const GLYPHS = {
  A: "01110 10001 10001 11111 10001 10001 10001", B: "11110 10001 11110 10001 10001 10001 11110", C: "01110 10001 10000 10000 10000 10001 01110",
  D: "11110 10001 10001 10001 10001 10001 11110", E: "11111 10000 11110 10000 10000 10000 11111", F: "11111 10000 11110 10000 10000 10000 10000",
  G: "01110 10001 10000 10111 10001 10001 01110", H: "10001 10001 11111 10001 10001 10001 10001", I: "111 010 010 010 010 010 111",
  J: "00111 00010 00010 00010 10010 10010 01100", K: "10001 10010 11100 10010 10001 10001 10001", L: "10000 10000 10000 10000 10000 10000 11111",
  M: "10001 11011 10101 10101 10001 10001 10001", N: "10001 11001 10101 10011 10001 10001 10001", O: "01110 10001 10001 10001 10001 10001 01110",
  P: "11110 10001 10001 11110 10000 10000 10000", Q: "01110 10001 10001 10001 10101 10010 01101", R: "11110 10001 10001 11110 10100 10010 10001",
  S: "01111 10000 01110 00001 00001 10001 01110", T: "11111 00100 00100 00100 00100 00100 00100", U: "10001 10001 10001 10001 10001 10001 01110",
  V: "10001 10001 10001 10001 10001 01010 00100", W: "10001 10001 10101 10101 10101 11011 10001", X: "10001 01010 00100 00100 00100 01010 10001",
  Y: "10001 10001 01010 00100 00100 00100 00100", Z: "11111 00001 00010 00100 01000 10000 11111",
  0: "01110 10011 10101 10101 11001 10001 01110", 1: "010 110 010 010 010 010 111", 2: "01110 10001 00001 00110 01000 10000 11111",
  3: "11110 00001 00001 01110 00001 00001 11110", 4: "00010 00110 01010 10010 11111 00010 00010", 5: "11111 10000 11110 00001 00001 10001 01110",
  6: "01110 10000 11110 10001 10001 10001 01110", 7: "11111 00001 00010 00100 01000 01000 01000", 8: "01110 10001 01110 10001 10001 10001 01110",
  9: "01110 10001 10001 01111 00001 00001 01110", " ": "000 000 000 000 000 000 000", ":": "0 0 1 0 1 0 0", "/": "001 001 010 010 010 100 100",
  ".": "0 0 0 0 0 0 1", "!": "1 1 1 1 1 0 1", "?": "01110 10001 00010 00100 00100 00000 00100", "'": "1 1 0 0 0 0 0", "-": "000 000 000 111 000 000 000",
};
const rows = (ch) => (GLYPHS[ch] ?? GLYPHS["?"]).split(" ");
const textWidth = (s, k = 1) => [...s].reduce((n, ch) => n + (rows(ch)[0].length + 1) * k, -k);
function text(s, x, y, c, k = 1, shadow = "#140f2e", a = 1) {
  let cx = x;
  for (const ch of s) {
    const g = rows(ch);
    for (let j = 0; j < 7; j++) for (let i = 0; i < g[j].length; i++) if (g[j][i] === "1") {
      if (shadow) rect(cx + i * k + 1, y + j * k + 1, k, k, shadow, a * 0.8);
      rect(cx + i * k, y + j * k, k, k, c, a);
    }
    cx += (g[0].length + 1) * k;
  }
}
const centred = (s, y, c, k, a) => text(s, Math.round((W - textWidth(s, k)) / 2), y, c, k, "#140f2e", a);
const clock = (t) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, "0")}`;

/* ---------------------------------------------------------------- scenes */
const HORIZON = 70;
const SKY = ["#0b0f2e", "#121847", "#1d235a", "#2c2f6e", "#423f86", "#5e4a93", "#80589a", "#a9679a"].map(hex);
const SEA = ["#6f66a0", "#4b579a", "#34488a", "#29407e", "#203372", "#1a2a62"].map(hex);

function night(t) {
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    let c;
    if (y < HORIZON) c = SKY[Math.max(0, Math.min(SKY.length - 1, Math.floor(Math.pow(y / HORIZON, 1.7) * (SKY.length - 0.6) + dither(x, y) * 0.9)))];
    else c = SEA[Math.max(0, Math.min(SEA.length - 1, Math.floor(Math.pow((y - HORIZON) / (H - HORIZON), 0.6) * (SEA.length - 0.4) + dither(x, y) * 0.9)))];
    const o = (y * W + x) * 3; buf[o] = c[0]; buf[o + 1] = c[1]; buf[o + 2] = c[2];
  }
  for (let i = 0; i < 70; i++) {
    const tw = 0.55 + 0.45 * Math.sin(t * (1 + rand(i, 3) * 2) + i);
    const x = rand(i) * W, y = rand(i, 2) * (HORIZON - 22);
    px(x, y, rand(i, 4) > 0.8 ? "#ffe6c2" : "#e8ecff", tw);
    if (rand(i, 5) > 0.93 && tw > 0.8) { px(x - 1, y, "#c8d2ff", 0.6); px(x + 1, y, "#c8d2ff", 0.6); px(x, y - 1, "#c8d2ff", 0.6); px(x, y + 1, "#c8d2ff", 0.6); }
  }
  // the moon climbs slowly over the whole film
  const my = 46 - (t / SECONDS) * 30, mx = 150;
  disc(mx, my, 13, "#ffe8c4", 0.08); disc(mx, my, 10, "#ffe8c4", 0.14); disc(mx, my, 7, "#fff1d0"); disc(mx - 1, my - 1, 5, "#fffaea"); px(mx - 3, my - 2, "#e9cfa0"); px(mx + 2, my + 2, "#e9cfa0"); px(mx + 1, my - 3, "#e9cfa0");
  // moon path on the water
  for (let y = HORIZON + 2; y < H - 6; y += 2) {
    const spread = 3 + (y - HORIZON) * 0.3;
    for (let i = 0; i < 6; i++) if (rand(i, y + Math.floor(t * 3)) > 0.45) rect(mx + (rand(i, y * 3 + Math.floor(t * 2)) - 0.5) * spread * 2, y, 2, 1, "#ffe2b2", 0.85);
  }
  // the island across the water, with lit windows and a lighthouse
  for (let x = 0; x < 80; x++) { const h = 6 + Math.sin(x / 13) * 4 + rand(Math.floor(x / 6), 9) * 5 + Math.max(0, (40 - x) * 0.12); rect(x, HORIZON - h, 1, h, "#262252"); px(x, HORIZON - h, "#3d3872"); }
  for (let i = 0; i < 10; i++) { const x = 4 + i * 7 + rand(i, 11) * 3, y = HORIZON - 6 - rand(i, 12) * 8; rect(x, y, 4, 4, "#b9b3dc"); rect(x, y, 3, 1, "#d8d3f0"); px(x + 1, y + 2, i % 3 ? "#ffd27a" : "#3d5aa8"); }
  rect(72, HORIZON - 14, 2, 14, "#c6c1e2"); rect(72, HORIZON - 11, 2, 2, "#e8697e"); rect(72, HORIZON - 6, 2, 2, "#e8697e"); rect(72, HORIZON - 16, 2, 2, "#ffe9b0");
  if (Math.floor(t * 1.5) % 2 === 0) { disc(73, HORIZON - 15, 3, "#ffe9b0", 0.25); }
  rect(0, HORIZON, W, 1, "#ffd9a8", 0.6);
}

function lanterns(t) {
  for (let i = 0; i < 26; i++) {
    const born = 5 + i * 4.2 + rand(i, 20) * 2;
    if (t < born) continue;
    const age = t - born;
    const x = 10 + rand(i, 21) * 70 + Math.sin(age * 0.6 + i) * 3 + age * (0.6 + rand(i, 22));
    const y = HORIZON - 8 - age * (1.6 + rand(i, 23) * 1.4);
    if (y < -6) continue;
    disc(x, y, 3, "#ffc774", 0.18);
    rect(x - 1, y - 2, 3, 4, "#f29a4a"); rect(x - 1, y - 2, 2, 3, "#ffc774"); px(x, y, "#fff1b8"); px(x, y + 2, "#a85a34");
    if (y < HORIZON - 10) rect(x - 1, HORIZON + (HORIZON - y) * 0.25, 2, 1, "#ffb36a", 0.45);
  }
}

function pier(t) {
  rect(96, 86, 66, 3, "#ab8066"); rect(96, 89, 66, 6, "#8a6250"); for (let x = 96; x < 162; x += 9) rect(x, 89, 1, 6, "#543a3b");
  for (const x of [100, 126, 156]) rect(x, 95, 3, 10, "#2b1f33");
  rect(98, 78, 2, 9, "#3b2a35"); rect(160, 78, 2, 9, "#3b2a35"); rect(158, 74, 5, 5, "#ffd27a"); disc(160, 76, 7, "#ffd27a", 0.15);
  // two small silhouettes, seen from behind
  const breathe = Math.sin(t * 1.4) > 0 ? 0 : 1;
  rect(118, 77 + breathe, 7, 4, "#1d1634"); disc(121, 74 + breathe, 3, "#1d1634"); rect(117, 81, 9, 5, "#2f4f8f");
  rect(128, 78 - breathe, 7, 3, "#1d1634"); disc(131, 74 - breathe, 3, "#1d1634"); rect(128, 75 - breathe, 7, 7, "#1d1634"); rect(127, 82, 9, 4, "#a8456d");
}

function star(t) {
  for (const s of [22, 47, 71, 96]) {
    const k = (t - s) / 1.1;
    if (k < 0 || k > 1) continue;
    const x = 60 + (s % 40) * 2 - k * 40, y = 8 + (s % 17) + k * 18;
    for (let i = 0; i < 14; i++) px(x + i * 1.6, y - i * 0.72, i < 3 ? "#ffffff" : "#cfdcff", (1 - i / 14) * Math.sin(k * Math.PI));
  }
}

function fireworks(t) {
  const shows = [[102, 56, 24, "#ff8fb4"], [103.4, 120, 16, "#ffd27a"], [104.8, 88, 30, "#8fd3f0"], [106, 44, 18, "#b9a4ff"], [107.1, 132, 28, "#ff8fb4"],
    [108.3, 76, 14, "#ffd27a"], [109.2, 108, 24, "#8fd68c"], [110.4, 58, 28, "#ffd27a"], [111.3, 128, 18, "#ff8fb4"], [112.2, 92, 22, "#fff1b8"], [113.4, 66, 20, "#8fd3f0"], [114.1, 116, 26, "#b9a4ff"]];
  for (const [s, cx, cy, col] of shows) {
    const age = t - s;
    if (age < 0 || age > 2) continue;
    if (age < 0.35) { rect(cx, HORIZON - ((HORIZON - cy) * age) / 0.35, 1, 3, "#fff1b8", 0.8); continue; }
    const a = age - 0.35, r = 17 * (1 - Math.exp(-a * 3));
    for (let i = 0; i < 22; i++) {
      const ang = (i / 22) * Math.PI * 2, x = cx + Math.cos(ang) * r, y = cy + Math.sin(ang) * r + a * a * 5;
      px(x, y, col, Math.max(0, 1 - a / 1.6)); px(cx + Math.cos(ang) * r * 0.6, cy + Math.sin(ang) * r * 0.6 + a * a * 5, "#ffffff", Math.max(0, 0.7 - a / 1.4));
    }
  }
}

const CAPTIONS = [[8, 14, "EL FWENES BECH YOTL3OU..."], [34, 40, "EL B7AR HEDI ELLILA"], [60, 66, "CHOUF FOU9!"], [88, 94, "3AM JDID 9RIB..."], [103, 110, "3AM SA3ID!"]];

function frame(n) {
  const t = n / FPS;
  if (t < 4) {
    // the countdown leader
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) px(x, y, (x + y) % 3 ? "#17132e" : "#1b1636");
    const cx = 96, cy = 50, sweep = ((t % 1) * Math.PI * 2) - Math.PI / 2;
    for (let a = 0; a < Math.PI * 2; a += 0.01) { px(cx + Math.cos(a) * 34, cy + Math.sin(a) * 34, "#6f5aa6"); px(cx + Math.cos(a) * 29, cy + Math.sin(a) * 29, "#4a3d80"); }
    rect(cx - 44, cy, 88, 1, "#4a3d80"); rect(cx, cy - 44, 1, 88, "#4a3d80");
    for (let r = 0; r < 29; r += 0.5) px(cx + Math.cos(sweep) * r, cy + Math.sin(sweep) * r, "#ffd27a");
    if (t >= 1) centred(String(4 - Math.floor(t)), 39, "#fff3e0", 3);
    else centred("SWY", 46, "#fff3e0", 2);
    centred("SOMEWHERE WITH YOU", 96, "#ffb0cf", 1);
  } else {
    night(t);
    lanterns(t);
    pier(t);
    star(t);
    fireworks(t);
    for (const [from, to, words] of CAPTIONS) if (t >= from && t < to) centred(words, 98, "#fff3e0", 1, Math.min(1, (t - from) * 2, (to - t) * 2));
    if (t >= 115) { rect(0, 0, W, H, "#0a0d2a", Math.min(0.75, (t - 115) / 2)); centred("WFE EL FILM", 44, "#ffe9a8", 2, Math.min(1, (t - 115.5))); centred("3AWED?", 66, "#ffb0cf", 1, Math.max(0, Math.min(1, t - 117))); }
    // fade in from the leader
    if (t < 4.6) rect(0, 0, W, H, "#0a0d2a", 1 - (t - 4) / 0.6);
  }
  // timecode and progress: compare two screens at a glance
  rect(3, 3, textWidth(`${clock(t)} / ${clock(SECONDS)}`) + 5, 11, "#0a0d2a", 0.55);
  text(`${clock(t)} / ${clock(SECONDS)}`, 5, 5, "#ffd27a", 1, null);
  rect(0, H - 2, W, 2, "#0a0d2a", 0.6); rect(0, H - 2, Math.round((t / SECONDS) * W), 2, "#ff8fb4");
  return buf;
}

/* ----------------------------------------------------------------- sound */
const RATE = 44100, samples = new Float32Array(RATE * SECONDS);
const midi = (n) => 440 * Math.pow(2, (n - 69) / 12);
function note(at, freq, length, gain, shape = 0.3) {
  const start = Math.floor(at * RATE), n = Math.floor(length * RATE);
  for (let i = 0; i < n && start + i < samples.length; i++) {
    const s = i / RATE, env = Math.min(1, s / 0.008) * Math.exp((-s * 3.2) / length);
    samples[start + i] += gain * env * (Math.sin(2 * Math.PI * freq * s) + shape * Math.sin(2 * Math.PI * freq * 3 * s) * Math.exp(-s * 8));
  }
}
function boom(at, gain) {
  const start = Math.floor(at * RATE); let low = 0;
  for (let i = 0; i < RATE * 0.9 && start + i < samples.length; i++) { low += (Math.random() * 2 - 1 - low) * 0.02; samples[start + i] += gain * low * Math.exp(-i / (RATE * 0.22)) * 3; }
}
for (const s of [1, 2, 3]) note(s, 880, 0.18, 0.18, 0);
// the island's own four-bar loop: Dm9, Bbmaj7, Fmaj7, C6
const CHORDS = [[50, 57, 60, 64, 65], [46, 53, 57, 62, 65], [41, 53, 57, 60, 64], [48, 52, 55, 60, 69]], BEAT = 0.46;
for (let beat = 0; 4 + beat * BEAT < 114; beat++) {
  const at = 4 + beat * BEAT, i = beat % 8, chord = CHORDS[Math.floor(beat / 8) % 4];
  if (i === 0) { note(at, midi(chord[0]), BEAT * 6, 0.09, 0.05); chord.slice(1).forEach((n) => note(at, midi(n), BEAT * 8, 0.022, 0.1)); }
  if ([0, 3, 5, 6].includes(i)) note(at, midi(chord[1 + ((beat * 3) % 4)] + 12), 1.2, 0.07);
  if (rand(beat, 40) < 0.3) note(at, midi([62, 64, 65, 67, 69, 72, 74, 76, 77][Math.floor(rand(beat, 41) * 9)] + 12), 1.4, 0.04);
}
for (const at of [102.35, 103.75, 105.15, 106.35, 107.45, 108.65, 109.55, 110.75, 111.65, 112.55, 113.75, 114.45]) boom(at, 0.5);
[72, 76, 79, 84].forEach((n, i) => note(115 + i * 0.16, midi(n), 3.5, 0.1, 0.1));

const wav = Buffer.alloc(44 + samples.length * 2);
wav.write("RIFF", 0); wav.writeUInt32LE(36 + samples.length * 2, 4); wav.write("WAVEfmt ", 8); wav.writeUInt32LE(16, 16); wav.writeUInt16LE(1, 20); wav.writeUInt16LE(1, 22);
wav.writeUInt32LE(RATE, 24); wav.writeUInt32LE(RATE * 2, 28); wav.writeUInt16LE(2, 32); wav.writeUInt16LE(16, 34); wav.write("data", 36); wav.writeUInt32LE(samples.length * 2, 40);
for (let i = 0; i < samples.length; i++) wav.writeInt16LE(Math.max(-1, Math.min(1, samples[i] * 0.9)) * 32767, 44 + i * 2);
const audioFile = path.join(tmpdir(), "swy-reel.wav");
writeFileSync(audioFile, wav);

/* ---------------------------------------------------------------- encode */
const video = ["-vf", `scale=${W * SCALE}:${H * SCALE}:flags=neighbor`, "-pix_fmt", "yuv420p", "-g", String(FPS * 2)];
const ffmpeg = spawn("ffmpeg", [
  "-y", "-loglevel", "error", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", `${W}x${H}`, "-r", String(FPS), "-i", "pipe:0", "-i", audioFile,
  "-map", "0:v", "-map", "1:a", ...video, "-c:v", "libx264", "-preset", "veryslow", "-tune", "animation", "-crf", "27", "-profile:v", "main", "-c:a", "aac", "-b:a", "64k", "-movflags", "+faststart", "-shortest", path.join(out, "lantern-reel.mp4"),
  "-map", "0:v", "-map", "1:a", ...video, "-c:v", "libvpx-vp9", "-crf", "42", "-b:v", "0", "-row-mt", "1", "-cpu-used", "2", "-c:a", "libopus", "-b:a", "48k", "-shortest", path.join(out, "lantern-reel.webm"),
], { stdio: ["pipe", "inherit", "inherit"] });
for (let n = 0; n < FPS * SECONDS; n++) if (!ffmpeg.stdin.write(Buffer.from(frame(n)))) await new Promise((r) => ffmpeg.stdin.once("drain", r));
ffmpeg.stdin.end();
const code = await new Promise((r) => ffmpeg.on("close", r));
rmSync(audioFile, { force: true });
if (code) process.exit(code);
console.log("wrote", out);
