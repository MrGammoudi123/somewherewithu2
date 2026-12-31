/**
 * M018 ambience, synthesised live with WebAudio: no files, no downloads, no licences. It follows the
 * existing effects mute, and starts only after the player has touched the screen.
 */
import { audio } from "@/game/audio";
import type { Weather } from "./weather";

type Mix = { zone: string; night: number; weather: Weather; strength: number; indoors: boolean; on: boolean };

export class Ambient {
  private ctx: AudioContext | null = null;
  private out: GainNode | null = null;
  private layers: Record<"rain" | "wind" | "water" | "fire", GainNode> | null = null;
  private next = 0;
  private unlocked = false;
  private noise?: AudioBuffer;
  private voices = 0;
  private cooldown = new Map<string, number>();
  private visibility = () => {
    if (document.hidden || !audio.sfxOn) void this.ctx?.suspend();
    else if (this.unlocked) void this.ctx?.resume();
  };
  private unlock = () => {
    this.unlocked = true;
    if (!this.ctx && audio.sfxOn && typeof AudioContext !== "undefined") this.build();
    this.visibility();
  };

  constructor() {
    document.addEventListener("visibilitychange", this.visibility);
    window.addEventListener("pointerdown", this.unlock);
    window.addEventListener("keydown", this.unlock);
  }

  private build() {
    const ctx = new AudioContext(),
      out = ctx.createGain();
    out.gain.value = 0.5;
    out.connect(ctx.destination);
    const noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate),
      data = noise.getChannelData(0);
    for (let i = 0, last = 0; i < data.length; i++) {
      last = last * 0.6 + (Math.random() * 2 - 1) * 0.4;
      data[i] = last;
    }
    const layer = (type: BiquadFilterType, freq: number, swell = 0) => {
      const src = ctx.createBufferSource(),
        filter = ctx.createBiquadFilter(),
        gain = ctx.createGain(),
        pre = ctx.createGain();
      src.buffer = noise;
      src.loop = true;
      filter.type = type;
      filter.frequency.value = freq;
      gain.gain.value = 0;
      if (swell) {
        const lfo = ctx.createOscillator(),
          depth = ctx.createGain();
        lfo.frequency.value = swell;
        depth.gain.value = 0.55;
        lfo.connect(depth).connect(pre.gain);
        lfo.start();
      }
      src.connect(filter).connect(pre).connect(gain).connect(out);
      src.start(0, Math.random());
      return gain;
    };
    this.noise = noise;
    this.ctx = ctx;
    this.out = out;
    this.layers = {
      rain: layer("highpass", 1400),
      wind: layer("lowpass", 340, 0.13),
      water: layer("bandpass", 620, 0.21),
      fire: layer("bandpass", 2100, 7.3),
    };
  }

  private tone(freq: number, to: number, at: number, len: number, vol: number) {
    const ctx = this.ctx!,
      o = ctx.createOscillator(),
      g = ctx.createGain();
    o.frequency.setValueAtTime(freq, at);
    o.frequency.exponentialRampToValueAtTime(to, at + len);
    g.gain.setValueAtTime(0, at);
    g.gain.linearRampToValueAtTime(vol, at + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, at + len);
    o.connect(g).connect(this.out!);
    o.start(at);
    o.stop(at + len + 0.02);
  }

  set(m: Mix) {
    if (!this.unlocked || typeof AudioContext === "undefined") return;
    if (!m.on) {
      if (this.ctx?.state === "running") void this.ctx.suspend();
      return;
    }
    if (!this.ctx) this.build();
    const ctx = this.ctx!;
    if (ctx.state !== "running") {
      void ctx.resume();
      return;
    }
    const t = ctx.currentTime,
      to = (g: GainNode, v: number) => g.gain.setTargetAtTime(v, t, 1.2);
    const wet = (m.weather === "rain" ? 1 : m.weather === "drizzle" ? 0.45 : 0) * m.strength;
    to(this.layers!.rain, wet * (m.indoors ? 0.02 : 0.075));
    to(this.layers!.wind, m.indoors ? 0 : m.weather === "breeze" ? 0.11 : 0.025);
    to(this.layers!.water, ["arrival", "pier", "vista"].includes(m.zone) ? 0.07 : m.zone === "garden" ? 0.02 : 0);
    to(this.layers!.fire, m.zone === "home-in" ? 0.012 : 0);
    if (m.indoors || wet > 0.3 || t < this.next) return;
    if (m.night > 0.6) {
      // crickets
      for (let i = 0; i < 4; i++) this.tone(4300, 4200, t + i * 0.07, 0.04, 0.012);
      this.next = t + 1.4 + Math.random() * 2.6;
    } else {
      // birdsong
      const base = 2100 + Math.random() * 1200;
      for (let i = 0; i < 2 + Math.floor(Math.random() * 3); i++)
        this.tone(base, base * (1.15 + Math.random() * 0.3), t + i * 0.13, 0.09, 0.018);
      this.next = t + (m.zone === "garden" ? 2 : 4.5) + Math.random() * 5;
    }
  }

  effect(name: keyof typeof cues, dx = 0, dy = 0) {
    const c = this.ctx;
    if (!audio.sfxOn || document.hidden || !c || c.state !== "running" || this.voices >= 8) return false;
    const d = Math.hypot(dx, dy),
      t = c.currentTime;
    if (d > 160 || t < (this.cooldown.get(name) ?? 0)) return false;
    const [freq, len, level, gap] = cues[name];
    this.cooldown.set(name, t + gap);
    const src = c.createBufferSource(),
      bp = c.createBiquadFilter(),
      gain = c.createGain();
    src.buffer = this.noise!;
    bp.type = "bandpass";
    bp.Q.value = name === "purr" ? 3 : 1.2;
    bp.frequency.setValueAtTime(freq * (0.88 + Math.random() * 0.24), t);
    bp.frequency.exponentialRampToValueAtTime(freq * (name === "open" ? 2 : 0.48), t + len);
    const vol = level / (1 + (d / 52) ** 2);
    gain.gain.setValueAtTime(0, t);
    gain.gain.linearRampToValueAtTime(vol, t + 0.009);
    if (name === "purr" || name === "wing") {
      const beats = name === "purr" ? 24 : 5;
      for (let i = 1; i < beats; i++) gain.gain.linearRampToValueAtTime(vol * (i % 2 ? 0.24 : 1), t + (i * len) / beats);
    }
    gain.gain.exponentialRampToValueAtTime(0.0001, t + len);
    if (name === "meow" || name === "duck") {
      // A breathy resonant layer with a short vowel-like pitch contour.
      const throat = c.createOscillator(),
        mix = c.createGain();
      throat.type = name === "meow" ? "triangle" : "sawtooth";
      const base = name === "meow" ? 485 : 182;
      throat.frequency.setValueAtTime(base, t);
      throat.frequency.linearRampToValueAtTime(base * 1.35, t + len * 0.28);
      throat.frequency.exponentialRampToValueAtTime(base * 0.72, t + len);
      mix.gain.value = 0.35;
      throat.connect(mix).connect(bp);
      throat.onended = () => {
        throat.disconnect();
        mix.disconnect();
      };
      throat.start(t);
      throat.stop(t + len);
    }
    src.connect(bp).connect(gain);
    const pan = c.createStereoPanner?.();
    if (pan) {
      pan.pan.value = Math.max(-0.8, Math.min(0.8, dx / 95));
      gain.connect(pan).connect(this.out!);
    } else gain.connect(this.out!);
    this.voices++;
    src.onended = () => {
      this.voices--;
      src.disconnect();
      bp.disconnect();
      gain.disconnect();
      pan?.disconnect();
    };
    src.start(t, Math.random() * 0.5, len);
    return true;
  }

  close() {
    document.removeEventListener("visibilitychange", this.visibility);
    window.removeEventListener("pointerdown", this.unlock);
    window.removeEventListener("keydown", this.unlock);
    void this.ctx?.close();
    this.ctx = null;
  }
}

// Band centre, envelope length, gain and minimum interval in seconds.
const cues = {
  wing: [880, 0.34, 0.38, 0.55],
  meow: [850, 0.45, 0.48, 8],
  duck: [560, 0.26, 0.53, 5],
  rustle: [1900, 0.3, 0.23, 0.45],
  purr: [138, 1.35, 1.7, 2],
  paw: [470, 0.08, 0.23, 0.29],
  grass: [2100, 0.13, 0.26, 0.16],
  sand: [3400, 0.17, 0.31, 0.16],
  stone: [650, 0.075, 0.49, 0.16],
  wood: [320, 0.14, 0.68, 0.16],
  water: [1580, 0.19, 0.44, 0.23],
  open: [720, 0.38, 0.56, 0.5],
  fold: [1700, 0.35, 0.46, 0.5],
  fabric: [810, 0.06, 0.28, 0.13],
  leaf: [3500, 0.06, 0.23, 0.18],
  roof: [380, 0.09, 0.27, 0.24],
  pencil: [2900, 0.12, 0.24, 0.075],
  rub: [1150, 0.19, 0.35, 0.12],
  basket: [490, 0.22, 0.62, 0.4],
  plate: [3800, 0.08, 0.4, 0.16],
} as const;
