"use client";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import type { GameBridge } from "@/game/bridge";
import type { NetClient } from "@/game/net";
import { T } from "@/i18n/tn";
import { positionAt, type CinemaCommand } from "@/lib/cinema";
import { clockText, phaseAt } from "@/lib/cinema-sync";
import Icon from "../Icon";
import CinemaScreen, { NO_STATUS, type PlayerStatus, type ScreenHandle } from "./Screen";

type Props = {
  bridge: GameBridge;
  net: NetClient;
  mate: string;
  /** Slot in the bottom HUD column, so the bar lines up with chat and reactions. */
  slot: HTMLElement | null;
  covered: boolean;
  expanded: boolean;
  onExpand: (on: boolean) => void;
  onFilms: () => void;
  say: (t: string) => void;
  /** Newest chat line or reaction, shown on the bar while the screen is expanded. */
  ticker: string;
};

const readSound = () => {
  try {
    const v = JSON.parse(localStorage.getItem("swy-cinema-sound") ?? "{}") as { muted?: boolean; volume?: number };
    return { muted: !!v.muted, volume: typeof v.volume === "number" ? Math.min(1, Math.max(0, v.volume)) : 1 };
  } catch { return { muted: false, volume: 1 }; }
};
const typing = () => ["INPUT", "TEXTAREA"].includes((document.activeElement?.tagName ?? "").toUpperCase());

export default function Cinema({ bridge, net, mate, slot, covered, expanded, onExpand, onFilms, say, ticker }: Props) {
  const link = bridge.cinema;
  const view = useSyncExternalStore(link.subscribe, link.getView, () => null);
  const [status, setStatus] = useState<PlayerStatus>(NO_STATUS);
  const [live, setLive] = useState({ now: 0, seated: false, mateInside: false, mateSeated: false, ended: false });
  const [scrub, setScrub] = useState<number | null>(null);
  const [starting, setStarting] = useState(false);
  const [sound, setSound] = useState(readSound);
  const [full, setFull] = useState(false);
  const screen = useRef<ScreenHandle | null>(null);
  const canFull = typeof document !== "undefined" && !!document.fullscreenEnabled;

  useEffect(() => {
    const read = () => setLive({ now: link.now(() => bridge.serverNow()), seated: link.seated, mateInside: link.mateInside, mateSeated: link.mateSeated, ended: link.ended });
    read();
    const timer = setInterval(read, 250);
    return () => clearInterval(timer);
  }, [bridge, link]);
  useEffect(() => { try { localStorage.setItem("swy-cinema-sound", JSON.stringify(sound)); } catch { /* private mode */ } }, [sound]);
  // The first tap anywhere lets this device play the film with sound later.
  useEffect(() => {
    const unlock = () => screen.current?.unlock();
    window.addEventListener("pointerdown", unlock, true);
    window.addEventListener("keydown", unlock, true);
    return () => { window.removeEventListener("pointerdown", unlock, true); window.removeEventListener("keydown", unlock, true); };
  }, []);
  useEffect(() => {
    const changed = () => {
      const on = !!document.fullscreenElement;
      setFull(on);
      if (!on) onExpand(false);
    };
    document.addEventListener("fullscreenchange", changed);
    return () => {
      document.removeEventListener("fullscreenchange", changed);
      if (document.fullscreenElement) void document.exitFullscreen().catch(() => undefined);
    };
  }, [onExpand]);

  // A phone held sideways has no room for both a small screen and the seats: fill it.
  const showNo = view?.show ? view.showNo : 0;
  useEffect(() => { if (showNo && window.innerHeight < 520) onExpand(true); }, [showNo, onExpand]);

  const send = useCallback(async (cmd: CinemaCommand) => {
    const r = await net.cinema(cmd);
    if (!r.ok && r.error) say(r.error);
    return r.ok;
  }, [net, say]);

  const film = view?.film ?? null;
  const show = !!view?.show && !!film;
  const phase = phaseAt(view, live.now);
  const length = status.duration > 0 ? status.duration : 0;
  const at = view?.show ? Math.min(positionAt(view, live.now), length || Infinity) : 0;
  const ended = show && live.ended;

  function toggle() {
    if (!show || !film) return;
    if (ended) void send({ type: "seek", filmId: film.id, position: 0, resume: true });
    else void send({ type: view!.playing ? "pause" : "play", filmId: film.id });
  }
  function skip(by: number) {
    if (!show || !film) return;
    const to = Math.max(0, positionAt(view!, link.now(() => bridge.serverNow())) + by);
    void send({ type: "seek", filmId: film.id, position: length ? Math.min(to, Math.max(0, length - 1)) : to });
  }
  function commitScrub() {
    if (scrub === null || !film) return;
    const position = scrub;
    void send({ type: "seek", filmId: film.id, position }).then(() => setScrub(null));
    (document.activeElement as HTMLElement | null)?.blur?.(); // arrows belong to walking again
  }
  async function start() {
    if (!film || starting) return;
    screen.current?.unlock();
    setStarting(true);
    await send({ type: "start", filmId: film.id });
    setStarting(false);
  }
  const mute = () => setSound((s) => ({ ...s, muted: !s.muted }));
  function fullscreen() {
    if (document.fullscreenElement) return void document.exitFullscreen();
    onExpand(true);
    document.documentElement.requestFullscreen().catch(() => undefined);
  }
  function expand() {
    if (expanded && document.fullscreenElement) void document.exitFullscreen();
    onExpand(!expanded);
  }
  const leave = () => { onExpand(false); bridge.scene?.leaveRoom("cinema-in"); };

  const actions = useRef({ toggle, skip, mute, expand, fullscreen });
  useEffect(() => { actions.current = { toggle, skip, mute, expand, fullscreen }; });
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.repeat || e.metaKey || e.ctrlKey || e.altKey || typing() || bridge.uiOpen) return;
      const k = e.key.toLowerCase(), a = actions.current;
      if (k === "k" || (k === " " && document.activeElement?.tagName !== "BUTTON")) { e.preventDefault(); a.toggle(); }
      else if (k === "j") a.skip(-10);
      else if (k === "l") a.skip(10);
      else if (k === "m") a.mute();
      else if (k === "t") a.expand();
      else if (k === "f" && canFull) a.fullscreen();
      else if (k === "escape") onExpand(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [bridge, canFull, onExpand]);

  const line = !show
    ? (film ? `${T.cinema.picked}: ${film.title}` : T.cinema.noFilm)
    : status.error ? status.error
    : phase === "intro" ? T.cinema.starting
    : ended ? T.cinema.ended
    : !status.ready ? T.cinema.loading
    : status.buffering ? T.cinema.ad
    : view!.playing ? T.cinema.playing : T.cinema.paused;
  const mateLine = !live.mateInside ? T.cinema.mateAway(mate) : live.mateSeated ? T.cinema.mateSeated(mate) : T.cinema.mateStanding(mate);
  const icon = (name: React.ComponentProps<typeof Icon>["name"]) => <Icon name={name} size={18} />;

  const bar = (
    <section aria-label={T.cinema.controls} data-phase={phase} className="panel cine-bar pointer-events-auto w-[min(96vw,38rem)] px-2 py-1.5 text-center">
      <div className="flex flex-wrap items-center justify-between gap-x-3 px-1 text-xs">
        <p role="status" className="min-w-0 flex-1 truncate text-left font-bold text-[#ffe0a0]">{line}</p>
        <p className="truncate text-[#ffeedd]/75">{mateLine}</p>
      </div>
      {!show ? (
        <div className="mt-1 flex flex-wrap items-center justify-center">
          <button className="btn btn-sm" onClick={onFilms}>{icon("film")}{T.cinema.films}</button>
          <button className="btn btn-sm btn-primary" data-primary="" disabled={!film || !live.seated || starting} onClick={() => void start()}>
            {icon("play")}{!film ? T.cinema.start : !live.seated ? T.cinema.sitFirst : live.mateInside && !live.mateSeated ? T.cinema.startAnyway : T.cinema.start}
          </button>
          <button className="btn btn-sm" onClick={leave}>{icon("door")}{T.cinema.leave}</button>
        </div>
      ) : (
        <>
          {(status.blocked || status.mutedByPolicy || status.interrupted) && !status.error && (
            <div className="my-1 flex flex-wrap items-center justify-center gap-1">
              {status.interrupted && <span className="text-xs">{T.cinema.localPause}</span>}
              <button className="btn btn-sm btn-gold" onClick={() => screen.current?.rejoin()}>{icon(status.mutedByPolicy && !status.blocked ? "sound" : "play")}{status.blocked ? T.cinema.join : status.interrupted ? T.cinema.resume : T.cinema.sound}</button>
              {status.interrupted && <button className="btn btn-sm" onClick={() => void send({ type: "pause", filmId: film!.id })}>{T.cinema.pauseBoth}</button>}
            </div>
          )}
          {!status.error && (
            <div className="mt-1 flex items-center gap-1">
              <button className="btn btn-icon btn-sm" aria-label={T.cinema.back} title={T.cinema.back} disabled={phase === "intro"} onClick={() => skip(-10)}>{icon("back")}</button>
              <button className="btn btn-icon btn-primary" data-primary="" aria-label={ended ? T.cinema.again : view!.playing ? T.cinema.pause : T.cinema.play} title={ended ? T.cinema.again : view!.playing ? T.cinema.pause : T.cinema.play} onClick={toggle}>{icon(ended || !view!.playing ? "play" : "pause")}</button>
              <button className="btn btn-icon btn-sm" aria-label={T.cinema.forward} title={T.cinema.forward} disabled={phase === "intro"} onClick={() => skip(10)}>{icon("forward")}</button>
              <input type="range" aria-label={T.cinema.seek} aria-valuetext={T.cinema.time(clockText(scrub ?? at), clockText(length))} className="cine-seek min-w-0 flex-1" min={0} max={Math.max(1, Math.floor(length))} step={1}
                value={Math.floor(scrub ?? at)} disabled={!length || phase === "intro"} onChange={(e) => setScrub(Number(e.target.value))} onPointerUp={commitScrub} onKeyUp={commitScrub} onBlur={commitScrub} />
              <output className="shrink-0 text-xs tabular-nums">{clockText(scrub ?? at)}{length ? ` / ${clockText(length)}` : ""}</output>
            </div>
          )}
          <div className="mt-0.5 flex flex-wrap items-center justify-center">
            <button className={`btn btn-icon btn-sm ${sound.muted ? "btn-on" : ""}`} aria-label={sound.muted ? T.cinema.unmute : T.cinema.mute} title={sound.muted ? T.cinema.unmute : T.cinema.mute} aria-pressed={sound.muted} onClick={mute}>{icon(sound.muted ? "mute" : "sound")}</button>
            <input type="range" aria-label={T.cinema.volume} className="cine-volume hidden w-20 sm:block" min={0} max={1} step={0.05} value={sound.volume} onChange={(e) => setSound({ muted: false, volume: Number(e.target.value) })} onPointerUp={(e) => e.currentTarget.blur()} />
            <button className={`btn btn-icon btn-sm ${expanded ? "btn-on" : ""}`} aria-label={expanded ? T.cinema.shrink : T.cinema.expand} title={expanded ? T.cinema.shrink : T.cinema.expand} aria-pressed={expanded} onClick={expand}>{icon(expanded ? "shrink" : "expand")}</button>
            {canFull && <button className="btn btn-icon btn-sm" aria-label={full ? T.cinema.exitFullscreen : T.cinema.fullscreen} title={full ? T.cinema.exitFullscreen : T.cinema.fullscreen} onClick={fullscreen}>{icon("screen")}</button>}
            {(ended || status.error) && <button className="btn btn-sm" onClick={onFilms}>{icon("film")}{T.cinema.another}</button>}
            <button className="btn btn-sm" onClick={() => { onExpand(false); void send({ type: "stop", filmId: film!.id }); }}>{T.cinema.end}</button>
            <button className="btn btn-sm" onClick={leave}>{icon("door")}{T.cinema.leave}</button>
          </div>
        </>
      )}
      {expanded && ticker && <p aria-live="polite" className="mt-0.5 truncate px-1 text-left text-sm">{ticker}</p>}
    </section>
  );

  return (
    <>
      {film && (
        <CinemaScreen key={film.id} film={film} bridge={bridge} net={net} covered={covered} expanded={expanded} controls={slot}
          muted={sound.muted} volume={sound.volume} onStatus={setStatus} handle={screen} />
      )}
      {slot && createPortal(bar, slot)}
    </>
  );
}
