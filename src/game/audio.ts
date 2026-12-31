/**
 * Original sound, synthesized with Web Audio: no files, no licences, no downloads.
 * Music and ambience are opt-in; effects are short and quiet. Preferences stay on the device.
 */
export type Sfx =
  | "step" | "tap" | "done" | "pop" | "heart" | "water" | "door" | "bell" | "boom" | "star" | "sit" | "page" | "hiss"
  // bookshop & stationery
  | "coin" | "cash" | "wrap" | "pickup" | "purr"
  // reactions; "laugh" is his voice, "giggle" is hers
  | "hug" | "pat" | "kiss" | "whoosh" | "flower" | "sniff" | "calm" | "whisper" | "laugh" | "giggle" | "sigh" | "clap";
export type Ambience = "none" | "sea" | "fire" | "night";

const store = (k: string, v?: string) => {
  try { if (v === undefined) return localStorage.getItem(k); localStorage.setItem(k, v); } catch { /* private mode */ }
  return null;
};
const midi = (n: number) => 440 * Math.pow(2, (n - 69) / 12);
/** Slow four-bar loop: Dm9 – Bbmaj7 – Fmaj7 – C6. */
const CHORDS = [[50, 57, 60, 64, 65], [46, 53, 57, 62, 65], [41, 53, 57, 60, 64], [48, 52, 55, 60, 69]];
const SCALE = [62, 64, 65, 67, 69, 72, 74, 76, 77];

/**
 * The slow dance: an original six-bar song for a music box, 24 beats, one chord per bar.
 * It is written against the dance itself: the run up belongs to the twirl, the held note to the dip.
 */
const SONG_CHORDS = [[41, 57, 60, 64], [38, 57, 60, 65], [46, 58, 62, 65], [48, 58, 64, 67], [41, 60, 64, 69], [43, 58, 62, 65]];
const SONG_TUNE: readonly (readonly [beat: number, note: number, length: number])[] = [
  [0, 72, 1.5], [1.5, 74, 0.5], [2, 76, 1], [3, 72, 1], [4, 77, 1.5], [5.5, 76, 0.5], [6, 74, 2], [8, 74, 1.5], [9.5, 72, 0.5], [10, 70, 1], [11, 74, 1],
  [12, 76, 1], [13, 79, 0.75], [13.75, 72, 0.4], [14, 74, 0.4], [14.25, 76, 0.4], [14.5, 79, 0.4], [14.75, 81, 0.4], [15, 84, 1.2], [16, 81, 1.5], [17.5, 79, 0.5], [18, 77, 1], [19, 76, 1],
  [20, 74, 0.8], [20.8, 79, 1.8], [22.6, 76, 0.5], [23, 77, 2.4],
];
const SONG_BEAT = 0.8;

class Audio {
  music = false;
  surfaceStep?:()=>boolean;
  sfxOn = true;
  private ctx: AudioContext | null = null;
  private out!: GainNode;
  private musicBus!: GainNode;
  private ambBus!: GainNode;
  private noiseBuf!: AudioBuffer;
  private timer: ReturnType<typeof setInterval> | null = null;
  private next = 0;
  private beat = 0;
  private amb: Ambience = "none";
  private ambStop: (() => void) | null = null;
  private ducked = false;
  /** The dance song has its own switch; it only ever plays during a slow dance. */
  songOn = true;
  private songBus: GainNode | null = null;
  private songAt = 0;

  load() {
    this.songOn = store("swy-dance") !== "0";
    this.music = store("swy-music") === "1";
    this.sfxOn = store("swy-sfx") !== "0";
  }

  /** Must be called from a user gesture at least once; browsers keep audio locked until then. */
  unlock() {
    if (typeof window === "undefined") return;
    if (!this.ctx) {
      const Ctor = window.AudioContext;
      if (!Ctor) return;
      this.ctx = new Ctor();
      const c = this.ctx;
      this.out = c.createGain(); this.out.gain.value = 0.6; this.out.connect(c.destination);
      this.musicBus = c.createGain(); this.musicBus.gain.value = 0; this.musicBus.connect(this.out);
      this.ambBus = c.createGain(); this.ambBus.gain.value = 0; this.ambBus.connect(this.out);
      this.noiseBuf = c.createBuffer(1, c.sampleRate * 2, c.sampleRate);
      const d = this.noiseBuf.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    if (this.ctx.state === "suspended") void this.ctx.resume();
    if (this.music) this.startMusic();
  }
  dispose() {
    this.endSong();
    this.stopMusic(); this.ambStop?.(); this.ambStop = null; this.amb = "none";
    void this.ctx?.close(); this.ctx = null;
  }
  setSong(on: boolean) { this.songOn = on; store("swy-dance", on ? "1" : "0"); if (on) this.unlock(); else this.endSong(); }
  /**
   * Called every frame of a slow dance with the time inside it. Only the next moments are scheduled,
   * against the shared dance clock, so both devices play the same bar and a late arrival joins mid-song.
   */
  song(ms: number) {
    if (!this.songOn || !this.sfxOn || !this.ctx || this.ctx.state !== "running") return;
    const c = this.ctx, now = ms / 1000, until = now + 0.35;
    if (!this.songBus) { this.songBus = c.createGain(); this.songBus.gain.value = 1; this.songBus.connect(this.out); this.songAt = now; }
    if (this.songAt < now - 0.3 || this.songAt > until + 0.5) this.songAt = now; // the tab was asleep
    const bus = this.songBus, due = (beat: number) => { const t = beat * SONG_BEAT; return t >= this.songAt && t < until && t >= 0 ? c.currentTime + Math.max(0, t - now) : null; };
    for (const [beat, note, length] of SONG_TUNE) {
      const at = due(beat);
      if (at !== null) { this.tone(midi(note + 12), at, length * SONG_BEAT + 0.9, 0.04, "sine", bus); this.tone(midi(note), at, length * SONG_BEAT + 0.6, 0.036, "triangle", bus); }
    }
    SONG_CHORDS.forEach((ch, bar) => {
      const down = due(bar * 4), half = due(bar * 4 + 2);
      if (down !== null) { this.tone(midi(ch[0]), down, 2.2, 0.075, "sine", bus); for (const n of ch.slice(1)) this.tone(midi(n), down, 3.4, 0.015, "triangle", bus); }
      if (half !== null) this.tone(midi(ch[0] + 7), half, 1.5, 0.05, "sine", bus);
      [1, 1.5, 2.5, 3, 3.5].forEach((b, i) => { const at = due(bar * 4 + b); if (at !== null) this.tone(midi(ch[1 + (i % 3)] + (i > 2 ? 12 : 0)), at, 1.1, 0.024, "sine", bus); });
    });
    this.songAt = until;
  }
  endSong() {
    const bus = this.songBus;
    this.songBus = null;
    if (!bus || !this.ctx) return;
    bus.gain.setTargetAtTime(0, this.ctx.currentTime, 0.25);
    setTimeout(() => bus.disconnect(), 1500);
  }
  /** Keeps the island's music out of the way of a film or a dance. */
  duck(on: boolean) {
    if (on === this.ducked) return;
    this.ducked = on;
    if (this.ctx && this.timer) this.musicBus.gain.setTargetAtTime(on ? 0 : 0.5, this.ctx.currentTime, 0.5);
  }
  setMusic(on: boolean) { this.music = on; store("swy-music", on ? "1" : "0"); this.unlock(); if (on) this.startMusic(); else this.stopMusic(); }
  setSfx(on: boolean) { this.sfxOn = on; store("swy-sfx", on ? "1" : "0"); if (on) { this.unlock(); this.play("pop"); } }

  private tone(freq: number, at: number, dur: number, gain: number, type: OscillatorType, bus: AudioNode, slide = 0) {
    const c = this.ctx!, o = c.createOscillator(), g = c.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, at);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq * slide), at + dur);
    g.gain.setValueAtTime(0.0001, at); g.gain.exponentialRampToValueAtTime(gain, at + Math.min(0.02, dur / 4)); g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
    o.connect(g).connect(bus); o.start(at); o.stop(at + dur + 0.03);
  }
  private hiss(at: number, dur: number, gain: number, freq: number, q = 1, type: BiquadFilterType = "bandpass") {
    const c = this.ctx!, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
    s.buffer = this.noiseBuf; f.type = type; f.frequency.value = freq; f.Q.value = q;
    g.gain.setValueAtTime(0.0001, at); g.gain.exponentialRampToValueAtTime(gain, at + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
    s.connect(f).connect(g).connect(this.out); s.start(at, Math.random()); s.stop(at + dur + 0.03);
  }

  /** One syllable: a breath of air, then a small voice through two vowel resonances. */
  private syllable(pitch: number, at: number, dur: number, gain: number, bright = 1) {
    const c = this.ctx!, o = c.createOscillator(), g = c.createGain();
    o.type = "sawtooth"; o.frequency.setValueAtTime(pitch * 1.06, at + 0.03); o.frequency.exponentialRampToValueAtTime(pitch * 0.86, at + dur);
    g.gain.setValueAtTime(0.0001, at + 0.02); g.gain.exponentialRampToValueAtTime(gain, at + 0.05); g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
    for (const [f, q, level] of [[820 * bright, 7, 1], [1250 * bright, 9, 0.6]] as const) { const b = c.createBiquadFilter(), l = c.createGain(); b.type = "bandpass"; b.frequency.value = f; b.Q.value = q; l.gain.value = level; o.connect(b).connect(l).connect(g); }
    g.connect(this.out); o.start(at); o.stop(at + dur + 0.05);
    this.hiss(at, 0.05, gain * 0.16, 1700 * bright, 0.8);
  }

  play(k: Sfx) {
    if (!this.sfxOn || !this.ctx || this.ctx.state !== "running") return;
    const t = this.ctx.currentTime + 0.005, o = this.out;
    switch (k) {
      case "step": if(this.surfaceStep?.())break; this.hiss(t, 0.05, 0.035, 700 + Math.random() * 500, 1.2); break;
      case "tap": this.tone(420 + Math.random() * 80, t, 0.07, 0.1, "triangle", o); this.hiss(t, 0.04, 0.05, 1800); break;
      case "done": [72, 76, 79].forEach((n, i) => this.tone(midi(n), t + i * 0.08, 0.28, 0.11, "triangle", o)); break;
      case "pop": this.tone(520, t, 0.09, 0.09, "sine", o, 1.6); break;
      case "heart": [76, 81].forEach((n, i) => this.tone(midi(n), t + i * 0.12, 0.35, 0.09, "sine", o)); break;
      case "water": for (let i = 0; i < 5; i++) this.tone(700 + Math.random() * 700, t + i * 0.07, 0.09, 0.05, "sine", o, 1.5); this.hiss(t, 0.45, 0.05, 2400, 0.7); break;
      case "door": this.tone(150, t, 0.16, 0.12, "triangle", o, 0.7); this.hiss(t + 0.05, 0.16, 0.06, 420); break;
      case "bell": [81, 88, 93].forEach((n, i) => this.tone(midi(n), t + i * 0.02, 1.6, 0.06 / (i + 1), "sine", o)); break;
      case "boom": this.tone(110, t, 0.5, 0.2, "sine", o, 0.35); this.hiss(t, 0.9, 0.1, 900, 0.4, "lowpass"); this.hiss(t + 0.12, 0.7, 0.03, 5200, 0.8); break;
      case "star": [88, 86, 83, 81].forEach((n, i) => this.tone(midi(n), t + i * 0.07, 0.5, 0.035, "sine", o)); break;
      case "sit": this.hiss(t, 0.14, 0.05, 380); break;
      case "page": this.hiss(t, 0.18, 0.06, 3200, 0.8); break;
      case "hiss": this.hiss(t, 0.7, 0.06, 4200, 0.6); break;
      case "hug": this.hiss(t, 0.22, 0.05, 520, 0.7); [57, 64, 69, 72].forEach((n, i) => this.tone(midi(n), t + 0.08 + i * 0.05, 1.5, 0.035, "sine", o)); break;
      case "pat": this.tone(130, t, 0.09, 0.09, "sine", o, 0.7); this.hiss(t, 0.06, 0.035, 480, 0.8); break;
      case "kiss": this.hiss(t, 0.05, 0.05, 2600, 2.5); this.tone(900, t + 0.03, 0.07, 0.07, "sine", o, 1.7); [81, 85, 88].forEach((n, i) => this.tone(midi(n), t + 0.16 + i * 0.09, 0.7, 0.035, "sine", o)); break;
      case "whoosh": this.hiss(t, 0.28, 0.13, 900, 0.6); this.hiss(t + 0.08, 0.22, 0.08, 1900, 0.8); break;
      case "flower": [65, 69, 72, 76, 81, 84].forEach((n, i) => this.tone(midi(n), t + i * 0.055, 0.7, 0.045, "triangle", o)); break;
      case "sniff": this.hiss(t, 0.2, 0.08, 3000, 1.4); this.hiss(t + 0.26, 0.3, 0.09, 2500, 1.2); break;
      case "calm": [53, 60, 64, 69].forEach((n, i) => this.tone(midi(n), t + i * 0.16, 3.4, 0.03, "sine", o)); break;
      case "whisper": for (let i = 0; i < 5; i++) this.hiss(t + i * 0.12, 0.08, 0.08, 3200 + Math.random() * 1600, 2.2); break;
      case "laugh": [165, 158, 150, 141, 130].forEach((f, i) => this.syllable(f * (0.98 + Math.random() * 0.04), t + i * 0.15, 0.13, 0.1 - i * 0.012)); break;
      case "giggle": [330, 352, 338, 318, 330, 300].forEach((f, i) => this.syllable(f * (0.98 + Math.random() * 0.04), t + i * 0.115, 0.1, 0.066 - i * 0.006, 1.25)); break;
      case "sigh": this.hiss(t, 0.75, 0.12, 900, 0.7); this.hiss(t + 0.1, 0.6, 0.06, 1700, 0.9); break;
      case "clap": this.hiss(t, 0.06, 0.34, 1500, 0.7); this.hiss(t + 0.012, 0.12, 0.18, 2600, 0.6); break;
      case "coin": this.tone(1480, t, 0.09, 0.075, "sine", o, 1.06); this.tone(2220, t + 0.03, 0.16, 0.045, "triangle", o); break;
      case "cash": this.hiss(t, 0.06, 0.06, 2600, 1.2); [84, 88, 91, 96].forEach((n, i) => this.tone(midi(n), t + 0.04 + i * 0.045, 0.55, 0.065, "sine", o)); break;
      case "wrap": this.hiss(t, 0.11, 0.06, 3600, 1.1); this.tone(660, t + 0.05, 0.12, 0.05, "triangle", o, 1.25); break;
      case "pickup": this.tone(520, t, 0.08, 0.07, "triangle", o, 1.32); break;
      case "purr": for (let i = 0; i < 4; i++) this.tone(92 + (i % 2) * 8, t + i * 0.11, 0.12, 0.045, "triangle", o, 1.08); this.tone(76, t + 0.12, 0.25, 0.04, "sine", o); break;
    }
  }

  private startMusic() {
    if (this.timer || !this.ctx) return;
    this.next = this.ctx.currentTime + 0.1;
    this.musicBus.gain.cancelScheduledValues(0); this.musicBus.gain.setTargetAtTime(this.ducked ? 0 : 0.5, this.ctx.currentTime, 1.2);
    this.timer = setInterval(() => this.schedule(), 250);
  }
  private stopMusic() {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
    if (this.ctx) this.musicBus.gain.setTargetAtTime(0, this.ctx.currentTime, 0.4);
  }
  private schedule() {
    const c = this.ctx!;
    if (c.state !== "running") { this.next = c.currentTime + 0.1; return; }
    if (this.next < c.currentTime - 1) this.next = c.currentTime + 0.1; // tab was asleep
    while (this.next < c.currentTime + 0.9) {
      const B = 0.46, bar = Math.floor(this.beat / 8) % CHORDS.length, i = this.beat % 8, ch = CHORDS[bar];
      if (i === 0) { ch.slice(1).forEach((n) => this.tone(midi(n), this.next, B * 8.4, 0.028, "triangle", this.musicBus)); this.tone(midi(ch[0]), this.next, B * 5, 0.09, "sine", this.musicBus); }
      if ([0, 3, 5, 6].includes(i)) this.tone(midi(ch[1 + ((this.beat * 3) % 4)] + 12), this.next, 1.1, 0.035, "sine", this.musicBus);
      if (Math.random() < (i % 2 ? 0.2 : 0.38)) this.tone(midi(SCALE[Math.floor(Math.random() * SCALE.length)] + 12), this.next + (Math.random() * 0.02), 1.5, 0.026, "triangle", this.musicBus);
      this.next += B; this.beat++;
    }
  }

  /** Follows the player: waves by the water, embers at home, a soft night breeze elsewhere. */
  ambience(a: Ambience) {
    const want: Ambience = this.music ? a : "none";
    if (want === this.amb || !this.ctx || this.ctx.state !== "running") return;
    this.amb = want; this.ambStop?.(); this.ambStop = null;
    if (want === "none") return;
    const c = this.ctx, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(), lfo = c.createOscillator(), depth = c.createGain();
    s.buffer = this.noiseBuf; s.loop = true; f.type = "lowpass"; f.frequency.value = want === "sea" ? 620 : want === "fire" ? 1500 : 300;
    const level = want === "sea" ? 0.075 : want === "fire" ? 0.02 : 0.035;
    g.gain.value = 0; g.gain.setTargetAtTime(level, c.currentTime, 1.5); lfo.frequency.value = want === "sea" ? 0.13 : 0.07; depth.gain.value = level * 0.7;
    lfo.connect(depth).connect(g.gain); s.connect(f).connect(g).connect(this.ambBus); this.ambBus.gain.setTargetAtTime(1, c.currentTime, 0.5); s.start(); lfo.start();
    const crackle = want === "fire" ? setInterval(() => { if (Math.random() < 0.55 && c.state === "running") this.hiss(c.currentTime, 0.03, 0.03, 1600 + Math.random() * 2600, 3); }, 260) : null;
    this.ambStop = () => { if (crackle) clearInterval(crackle); g.gain.setTargetAtTime(0, c.currentTime, 0.4); s.stop(c.currentTime + 2); lfo.stop(c.currentTime + 2); };
  }
}
export const audio = new Audio();
