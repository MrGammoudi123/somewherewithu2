"use client";
import { useEffect, useImperativeHandle, useRef, useState } from "react";
import type { GameBridge } from "@/game/bridge";
import type { NetClient } from "@/game/net";
import { T } from "@/i18n/tn";
import { positionAt, REEL_SOURCES, type Film } from "@/lib/cinema";
import { newMemory, phaseAt, planSync, screenBox, targetAt, TUNING } from "@/lib/cinema-sync";
import { filePlayer, youtubePlayer, type PlayResult, type ScreenPlayer } from "./players";

export type PlayerStatus = { ready: boolean; duration: number; buffering: boolean; blocked: boolean; mutedByPolicy: boolean; interrupted: boolean; error: string };
export const NO_STATUS: PlayerStatus = { ready: false, duration: 0, buffering: false, blocked: false, mutedByPolicy: false, interrupted: false, error: "" };
/** What the controls can ask of this device's player (never of the partner's). */
export type ScreenHandle = { unlock(): void; rejoin(): void };

type Props = {
  film: Film;
  bridge: GameBridge;
  net: NetClient;
  /** A menu or dialog is open: YouTube must not be covered, so it waits out of sight. */
  covered: boolean;
  expanded: boolean;
  controls: HTMLElement | null;
  muted: boolean;
  volume: number;
  onStatus: (s: PlayerStatus) => void;
  handle: React.Ref<ScreenHandle>;
};

export default function CinemaScreen({ film, bridge, net, covered, expanded, controls, muted, volume, onStatus, handle }: Props) {
  const layer = useRef<HTMLDivElement>(null);
  const host = useRef<HTMLDivElement>(null);
  const player = useRef<ScreenPlayer | null>(null);
  const flags = useRef({ blocked: false, mutedByPolicy: false, interrupted: false, error: "" });
  const look = useRef({ covered, expanded, controls, muted, volume });
  const [blocked, setBlocked] = useState(false);
  useEffect(() => { look.current = { covered, expanded, controls, muted, volume }; });
  useEffect(() => { player.current?.setSound(muted || flags.current.mutedByPolicy, volume); }, [muted, volume]);

  const after = (r: PlayResult) => {
    flags.current.blocked = r === "blocked";
    if (r === "muted") flags.current.mutedByPolicy = true;
  };
  useImperativeHandle(handle, () => ({
    unlock: () => player.current?.unlock(),
    /** One tap: sound back, and in step with the shared screen again. */
    rejoin() {
      const p = player.current, f = flags.current;
      if (!p) return;
      f.blocked = f.interrupted = f.mutedByPolicy = false;
      p.setSound(look.current.muted, look.current.volume);
      const v = bridge.cinema.view;
      if (!v?.show) return;
      const t = targetAt(v, bridge.cinema.now(() => bridge.serverNow()));
      if (t.playing) { p.seek(t.position); void p.play().then(after); }
    },
  }), [bridge]);

  useEffect(() => {
    const el = host.current!;
    const press = (type: "pause" | "play") => void net.cinema({ type, filmId: film.id });
    const hooks = {
      native(state: "playing" | "paused") {
        const v = bridge.cinema.view, p = player.current;
        if (!v?.show || v.film?.id !== film.id || !p) return;
        // A tap on the YouTube player moves focus into its frame: that is a deliberate, shared press.
        if (p.kind === "youtube" && document.activeElement === p.element()) press(state === "paused" ? "pause" : "play");
        // Anything else (a call, unplugged headphones) stays on this device until resumed.
        else if (state === "paused" && !document.hidden) flags.current.interrupted = true;
      },
      error(message: string) { flags.current.error = message; },
    };
    const src = film.source;
    const p = src.kind === "youtube"
      ? youtubePlayer(el, src.videoId, hooks, film.title)
      : filePlayer(el, src.kind === "reel" ? REEL_SOURCES : [{ src: src.url }], hooks, src.kind === "reel");
    player.current = p;
    p.setSound(look.current.muted, look.current.volume);
    flags.current = { blocked: false, mutedByPolicy: false, interrupted: false, error: "" };

    // Hardware keys control the shared screen, not just this device.
    const media = src.kind !== "youtube" && "mediaSession" in navigator ? navigator.mediaSession : null;
    media?.setActionHandler("play", () => press("play"));
    media?.setActionHandler("pause", () => press("pause"));

    const memory = newMemory();
    let last = "";
    const tick = () => {
      const link = bridge.cinema, v = link.view, f = flags.current;
      const now = link.now(() => bridge.serverNow()), snap = p.snapshot();
      const onScreen = !!v?.show && v.film?.id === film.id;
      const live = onScreen && phaseAt(v, now) !== "intro";
      const target = live ? targetAt(v!, now) : { playing: false, position: 0 };
      link.ended = live && snap.duration > 0 && (snap.ended || positionAt(v!, now) >= snap.duration - 0.25);
      if (!target.playing) f.interrupted = false;
      // Nothing may sit on top of the YouTube player, so it steps aside while a dialog is open.
      const hidden = look.current.covered && p.kind === "youtube";
      if (!onScreen || hidden || f.blocked || f.interrupted) {
        if (!snap.paused) p.pause();
      } else if (snap.ready) {
        const plan = planSync(snap, target, memory, performance.now(), TUNING[p.kind]);
        if (plan.rate !== undefined) p.setRate(plan.rate);
        if (plan.seek !== undefined) p.seek(plan.seek);
        if (plan.pause) p.pause();
        if (plan.play) void p.play().then(after);
      }
      setBlocked(f.blocked);
      const status: PlayerStatus = {
        ready: snap.ready, duration: snap.duration, buffering: target.playing && snap.buffering,
        blocked: f.blocked, mutedByPolicy: f.mutedByPolicy, interrupted: f.interrupted, error: f.error,
      };
      const key = JSON.stringify(status);
      if (key !== last) { last = key; onStatus(status); }
    };
    const timer = setInterval(tick, 200);
    const unsubscribe = bridge.cinema.subscribe(tick); // react to a new state at once

    let frame = 0, placed = "";
    const place = () => {
      frame = requestAnimationFrame(place);
      const node = layer.current;
      if (!node) return;
      const link = bridge.cinema, v = link.view, now = link.now(() => bridge.serverNow()), { expanded, controls, covered } = look.current;
      const phase = phaseAt(v, now);
      const visible = !!v?.show && v.film?.id === film.id && phase !== "intro" && !flags.current.error && !(covered && p.kind === "youtube");
      const box = screenBox(link.rect, { w: window.innerWidth, h: window.innerHeight }, controls?.getBoundingClientRect().top ?? window.innerHeight, expanded, p.kind === "youtube" ? 200 : 0);
      node.style.visibility = visible && box ? "visible" : "hidden";
      node.dataset.phase = phase;
      node.dataset.expanded = String(expanded);
      if (!box) return;
      const css = `${box.x}|${box.y}|${box.w}|${box.h}`;
      if (css !== placed) { placed = css; Object.assign(node.style, { left: `${box.x}px`, top: `${box.y}px`, width: `${box.w}px`, height: `${box.h}px` }); }
    };
    place();
    const back = () => { if (!document.hidden) { flags.current.interrupted = false; tick(); } };
    document.addEventListener("visibilitychange", back);
    return () => {
      clearInterval(timer);
      cancelAnimationFrame(frame);
      unsubscribe();
      document.removeEventListener("visibilitychange", back);
      media?.setActionHandler("play", null);
      media?.setActionHandler("pause", null);
      p.destroy();
      player.current = null;
      bridge.cinema.ended = false;
      onStatus(NO_STATUS);
    };
    // One player per film; everything else is read through refs.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [film.id]);

  /** Tapping the film toggles for both (our own video only; YouTube keeps its own surface). */
  function tap() {
    const f = flags.current, v = bridge.cinema.view;
    if (!v?.show || !v.film) return;
    if (f.blocked || f.mutedByPolicy || f.interrupted) return (handle as React.RefObject<ScreenHandle | null>).current?.rejoin();
    void net.cinema({ type: v.playing ? "pause" : "play", filmId: v.film.id });
  }

  return (
    <div ref={layer} role="region" aria-label={T.cinema.screen} data-kind={film.source.kind} className="cine-screen absolute z-10" style={{ visibility: "hidden" }}>
      <div ref={host} className="absolute inset-0 overflow-hidden bg-black" />
      {film.source.kind !== "youtube" && (
        <div className="absolute inset-0 grid cursor-pointer place-items-center" onClick={tap}>
          {blocked && <button type="button" className="btn btn-primary">{T.cinema.join}</button>}
        </div>
      )}
    </div>
  );
}
