/** Original synthesized morning: soft chord, waves and a few birds. Follows the effects switch. */
import { audio } from "@/game/audio";

export function morningSound(seconds: number): () => void {
  const Ctor = typeof window === "undefined" ? undefined : window.AudioContext;
  if (!audio.sfxOn || !Ctor) return () => {};
  const c = new Ctor(), out = c.createGain();
  out.gain.value = 0.35; out.connect(c.destination);
  void c.resume();
  const t0 = c.currentTime;
  const tone = (f: number, at: number, dur: number, g: number, type: OscillatorType = "sine", slide = 1) => {
    const o = c.createOscillator(), a = c.createGain();
    o.type = type; o.frequency.setValueAtTime(f, t0 + at); o.frequency.exponentialRampToValueAtTime(f * slide, t0 + at + dur);
    a.gain.setValueAtTime(0.0001, t0 + at); a.gain.exponentialRampToValueAtTime(g, t0 + at + Math.min(dur / 3, 1.2)); a.gain.exponentialRampToValueAtTime(0.0001, t0 + at + dur);
    o.connect(a).connect(out); o.start(t0 + at); o.stop(t0 + at + dur + 0.05);
  };
  // Slowly rising chords, then birds as the sun clears the water.
  [[147, 220, 294], [165, 247, 330], [196, 294, 370], [220, 330, 440]].forEach((ch, i) => ch.forEach((f) => tone(f, (i * seconds) / 5, seconds / 4, 0.035, "triangle")));
  for (let i = 0; i < 26; i++) { const at = seconds * 0.35 + ((i * 7.31) % (seconds * 0.55)); tone(2100 + ((i * 397) % 900), at, 0.09, 0.025, "sine", 1.35); tone(2500 + ((i * 211) % 600), at + 0.13, 0.07, 0.02, "sine", 0.8); }
  const buf = c.createBuffer(1, c.sampleRate * 2, c.sampleRate), d = buf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  const sea = c.createBufferSource(), lp = c.createBiquadFilter(), sg = c.createGain(), lfo = c.createOscillator(), depth = c.createGain();
  sea.buffer = buf; sea.loop = true; lp.type = "lowpass"; lp.frequency.value = 420; sg.gain.value = 0.06; lfo.frequency.value = 0.16; depth.gain.value = 0.045;
  lfo.connect(depth).connect(sg.gain); sea.connect(lp).connect(sg).connect(out); sea.start(); lfo.start();
  let closed = false;
  const stop = () => { if (closed) return; closed = true; clearTimeout(timer); out.gain.setTargetAtTime(0, c.currentTime, 0.2); setTimeout(() => void c.close(), 800); };
  const timer = setTimeout(stop, seconds * 1000);
  return stop;
}
