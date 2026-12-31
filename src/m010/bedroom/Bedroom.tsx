"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { audio } from "@/game/audio";
import type { BedroomLink, Press, Snapshot } from "./link";
import { BedroomScene, CAT, H, W } from "./scene";
import { BREW_MS, isHere, type ActKind, type Role } from "./state";
import { LABEL, line, REFUSED } from "./words";
import css from "./bedroom.module.css";

const TABS = ["Together", "Play", "Breakfast", "Rest"] as const;
type Tab = (typeof TABS)[number];
const TOGETHER: ActKind[] = ["cuddle", "hug", "kiss", "forehead", "hands", "goodnight", "morning", "private"];
const PLAY: ActKind[] = ["pillowfight", "pillowtalk", "hair", "wake"];
const LITE_KEY = "swy-m010-lite";
export const readLite = () => typeof window !== "undefined" && (localStorage.getItem(LITE_KEY) === "1" || (localStorage.getItem(LITE_KEY) === null && window.matchMedia("(prefers-reduced-motion: reduce)").matches));

export default function Bedroom({ link, onClose, embedded = false }: { link: BedroomLink; onClose?: () => void; embedded?: boolean }) {
  const [snap, setSnap] = useState<Snapshot | null>(null);
  const [tab, setTab] = useState<Tab>("Together");
  const [lite, setLite] = useState(readLite);
  const [toast, setToast] = useState("");
  const [clock, setClock] = useState(0);
  const latest = useRef<Snapshot | null>(null);
  const liteRef = useRef(lite);
  const stage = useRef<HTMLDivElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const bubble = useRef<HTMLDivElement>(null);
  const scene = useRef<BedroomScene | null>(null);
  const seen = useRef("");

  useEffect(() => { liteRef.current = lite; }, [lite]);

  useEffect(() => link.open((s) => {
    latest.current = s;
    setSnap(s);
    const key = `${s.state.ask?.id ?? ""}|${s.state.act?.id ?? ""}`;
    if (key !== seen.current) {
      if (s.state.act && !seen.current.endsWith(s.state.act.id)) audio.play(["kiss", "forehead", "cuddle", "hug", "morning"].includes(s.state.act.kind) ? "heart" : "pop");
      else if (s.state.ask && s.state.ask.by !== s.role) audio.play("pop");
      seen.current = key;
    }
  }), [link]);

  // whole device pixels per art pixel, whatever the screen
  useEffect(() => {
    const el = stage.current!;
    const fit = () => {
      const dpr = window.devicePixelRatio || 1;
      const k = Math.max(1, Math.floor(Math.min((el.clientWidth * dpr) / W, (el.clientHeight * dpr) / H)));
      box.current!.style.width = `${(W * k) / dpr}px`;
      box.current!.style.height = `${(H * k) / dpr}px`;
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // the picture: its own loop, no React renders per frame
  useEffect(() => {
    const c = canvasRef.current!.getContext("2d", { alpha: false })!;
    const s = (scene.current = new BedroomScene());
    let raf = 0, last = 0, shown = "";
    const stats = ((window as unknown as { __m010?: { frames: number; drawMs: number } }).__m010 ??= { frames: 0, drawMs: 0 });
    const loop = (t: number) => {
      raf = requestAnimationFrame(loop);
      // never more than 60 a second (30 in performance mode), even on 120 Hz screens
      const step = liteRef.current ? 33.3 : 16.6;
      if (t - last < step - 2) return;
      last = t;
      const v = latest.current;
      if (!v) return;
      const started = performance.now();
      const now = Date.now() + link.offset();
      const d = new Date();
      s.draw(c, { state: { ...v.state, ops: [] }, people: v.people, now, hour: d.getHours() + d.getMinutes() / 60, lite: liteRef.current }, t);
      stats.frames++;
      stats.drawMs += performance.now() - started;
      const said = line(v.state, now);
      const el = bubble.current!;
      const head = said ? s.heads[said.who] : undefined;
      if (!said || !head) { if (shown) { el.hidden = true; shown = ""; } return; }
      const text = said.text + said.who;
      if (text !== shown) { el.textContent = said.text; el.hidden = false; el.dataset.who = said.who; shown = text; }
      el.style.left = `${Math.max(30, Math.min(70, (head[0] / W) * 100))}%`;
      el.style.top = `${(Math.max(24, head[1] - 1) / H) * 100}%`;
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [link]);

  // labels that depend on time (brewing, expiry) refresh twice a second
  useEffect(() => { const i = setInterval(() => setClock(Date.now() + link.offset()), 500); return () => clearInterval(i); }, [link]);
  useEffect(() => { if (!toast) return; const i = setTimeout(() => setToast(""), 3200); return () => clearTimeout(i); }, [toast]);

  const send = useCallback(async (press: Press) => {
    audio.unlock();
    const err = await link.send(press);
    if (err && err !== "gone") setToast(REFUSED[err]);
  }, [link]);

  const toggleLite = () => setLite((v) => { localStorage.setItem(LITE_KEY, v ? "0" : "1"); return !v; });

  const s = snap?.state;
  const role: Role = snap?.role ?? "guest";
  const them: Role = role === "host" ? "guest" : "host";
  const mate = snap?.people[them]?.name ?? "your partner";
  const now = clock || snap?.now || 0;
  const together = !!s && isHere({ ...s, ops: [] }, them, Math.max(now, snap!.now));
  const me = s?.p[role];
  const ask = s?.ask && now - s.ask.at < 25_000 ? s.ask : null;
  const act = s?.act && now < s.act.until ? s.act : null;
  const brewed = !!s?.tray && now - s.tray.at >= BREW_MS;

  const btn = ({ label, on, press, off, hint }: { label: string; on?: boolean; press: Press; off?: boolean; hint?: string }) => (
    <button key={label} type="button" className={on ? css.on : undefined} aria-pressed={on} disabled={off} onClick={() => void send(press)}>
      <span>{label}</span>
      {hint ? <small>{hint}</small> : null}
    </button>
  );
  const shared = (kind: ActKind) => (
    btn({ label: LABEL[kind], press: { type: "ask", kind }, on: act?.kind === kind, off: !together || act?.kind === kind || (kind === "wake" && !s?.p[them].asleep) })
  );

  return (
    <div className={`${css.root} ${embedded ? css.embedded : ""}`} role="dialog" aria-label="Bedroom" data-testid={`bedroom-${role}`}>
      <header>
        <strong>Bedroom</strong>
        <span className={together ? css.here : css.away} data-testid="presence">{!snap ? "Opening…" : snap.offline ? "Offline, retrying…" : together ? `${mate} is here${s?.p[them].asleep ? ", asleep" : ""}` : `${mate} is away`}</span>
        <button type="button" onClick={toggleLite} aria-pressed={lite} title="Fewer particles, 30 frames per second">{lite ? "Lite: on" : "Lite: off"}</button>
        {onClose ? <button type="button" onClick={onClose} data-testid="leave">Leave</button> : null}
      </header>

      <div className={css.stage} ref={stage}>
        <div className={css.box} ref={box}>
          <canvas
            ref={canvasRef}
            width={W}
            height={H}
            aria-label="Your shared bedroom"
            onPointerDown={(e) => {
              const r = e.currentTarget.getBoundingClientRect();
              const x = ((e.clientX - r.left) / r.width) * W, y = ((e.clientY - r.top) / r.height) * H;
              if (x >= CAT.x - 2 && x <= CAT.x + CAT.w && y >= CAT.y - 3 && y <= CAT.y + CAT.h + 3) { scene.current?.purr(performance.now()); audio.play("pop"); }
            }}
          />
          <div ref={bubble} className={css.bubble} hidden data-testid="line" />
          {act?.kind === "private" && now - act.at > 1800 ? <p className={css.private}>Lahdha lina a7na zouz…</p> : null}
        </div>
        {toast ? <p className={css.toast} role="status">{toast}</p> : null}
      </div>

      <footer>
        {ask && ask.by !== role ? (
          <div className={css.card} data-testid="ask">
            <p><b>{mate}</b> would like: <b>{LABEL[ask.kind]}</b></p>
            <button type="button" className={css.yes} onClick={() => void send({ type: "accept", id: ask.id })}>Accept</button>
            <button type="button" onClick={() => void send({ type: "decline", id: ask.id })}>{ask.kind === "wake" ? "5 more minutes" : "Not now"}</button>
          </div>
        ) : ask ? (
          <div className={css.card} data-testid="waiting">
            <p>{LABEL[ask.kind]}: waiting for <b>{mate}</b>…</p>
            <button type="button" onClick={() => void send({ type: "cancel", id: ask.id })}>Cancel</button>
          </div>
        ) : act ? (
          <div className={css.card} data-testid="doing">
            <p><b>{LABEL[act.kind]}</b></p>
            <button type="button" onClick={() => void send({ type: "stop" })}>Stop</button>
          </div>
        ) : null}

        <nav aria-label="Bedroom actions">
          {TABS.map((t) => (
            <button type="button" key={t} aria-current={tab === t} onClick={() => setTab(t)}>{t}</button>
          ))}
        </nav>
        <div className={css.grid}>
          {tab === "Together" && TOGETHER.map(shared)}
          {tab === "Play" && PLAY.map(shared)}
          {tab === "Breakfast" && (
            <>
              {btn({ label: "Make coffee", press: { type: "brew", item: "coffee" }, off: !!s?.tray || !!act })}
              {btn({ label: "Make breakfast", press: { type: "brew", item: "breakfast" }, off: !!s?.tray || !!act })}
              {btn({ label: `Bring it to ${mate}`, press: { type: "ask", kind: "breakfast" }, off: !together || !brewed || s?.tray?.by !== role || !!act, hint: s?.tray ? (!brewed ? "Brewing…" : s.tray.by === role ? "Ready" : `${mate} made it`) : undefined })}
            </>
          )}
          {tab === "Rest" && (
            <>
              {btn({ label: "Lie down", press: { type: "lie" }, on: me?.place === "bed" && !me.asleep })}
              {btn({ label: "Sit up", press: { type: "sit" }, on: me?.place === "sit" })}
              {btn({ label: "Get up", press: { type: "getUp" }, on: me?.place === "floor" })}
              {me?.asleep ? btn({ label: "Wake up", press: { type: "wakeUp" } }) : btn({ label: "Go to sleep", press: { type: "sleep" } })}
              {btn({ label: "Lights", hint: ["Warm", "Dim", "Off"][s?.lights ?? 0], press: { type: "lights" } })}
              {btn({ label: "Rain", hint: s?.rain ? "On" : "Off", press: { type: "rain" } })}
              {btn({ label: "Curtains", hint: s?.curtains ? "Open" : "Closed", press: { type: "curtains" } })}
            </>
          )}
        </div>
      </footer>
    </div>
  );
}
