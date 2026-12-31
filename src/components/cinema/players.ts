/**
 * The two kinds of screen: a plain <video> (the test reel and direct links) and YouTube's
 * official IFrame Player API. Neither touches DRM, ads or embedding limits.
 */
import { T } from "@/i18n/tn";
import type { Snapshot } from "@/lib/cinema-sync";

export type PlayResult = "ok" | "muted" | "blocked";
export type PlayerHooks = {
  /** A play or pause this app did not ask for: a tap inside the player, the OS, a headset. */
  native(state: "playing" | "paused"): void;
  error(message: string): void;
};
export interface ScreenPlayer {
  readonly kind: "file" | "youtube";
  snapshot(): Snapshot & { ready: boolean };
  play(): Promise<PlayResult>;
  pause(): void;
  seek(t: number): void;
  setRate(rate: number): void;
  setSound(muted: boolean, volume: number): void;
  /** Call from a tap once, so later synced playback may start with sound. */
  unlock(): void;
  element(): Element | null;
  destroy(): void;
}

export function filePlayer(host: HTMLElement, sources: readonly { src: string; type?: string }[], hooks: PlayerHooks, pixelArt: boolean): ScreenPlayer {
  const v = document.createElement("video");
  v.playsInline = true;
  v.setAttribute("playsinline", "");
  v.preload = "auto";
  v.controls = false;
  v.disablePictureInPicture = true;
  v.className = `h-full w-full bg-black object-contain ${pixelArt ? "[image-rendering:pixelated]" : ""}`;
  let asked = 0, wanted = false, unlocked = false, waiting = false;
  let pending: Promise<PlayResult> | null = null;
  const ours = () => performance.now() - asked < 800;
  for (const s of sources) {
    const el = document.createElement("source");
    el.src = s.src;
    if (s.type) el.type = s.type;
    v.appendChild(el);
  }
  const fail = () => hooks.error(T.cinema.errPlay);
  v.lastElementChild?.addEventListener("error", fail); // none of the sources could be used
  v.addEventListener("error", fail);
  v.addEventListener("waiting", () => (waiting = true));
  for (const e of ["playing", "canplay", "seeked", "pause"]) v.addEventListener(e, () => (waiting = false));
  v.addEventListener("pause", () => { if (wanted && !ours() && !v.ended) { wanted = false; hooks.native("paused"); } });
  v.addEventListener("play", () => { if (!wanted && !ours()) { wanted = true; hooks.native("playing"); } });
  host.appendChild(v);

  return {
    kind: "file",
    snapshot: () => ({
      ready: v.readyState >= 1,
      time: v.currentTime,
      duration: Number.isFinite(v.duration) ? v.duration : 0,
      paused: v.paused,
      buffering: v.seeking || (!v.paused && (waiting || v.readyState < 3)),
      ended: v.ended,
      rate: v.playbackRate,
    }),
    play() {
      wanted = true;
      if (pending) return pending;
      asked = performance.now();
      pending = v
        .play()
        .then((): PlayResult => "ok")
        .catch(async (e: DOMException): Promise<PlayResult> => {
          if (e?.name !== "NotAllowedError") return "ok"; // interrupted by a newer command
          v.muted = true; // muted playback is always allowed; sound needs one tap
          asked = performance.now();
          try { await v.play(); return "muted"; } catch { v.muted = false; return "blocked"; }
        })
        .finally(() => (pending = null));
      return pending;
    },
    pause() { wanted = false; asked = performance.now(); v.pause(); },
    seek(t) { if (v.readyState >= 1) v.currentTime = t; },
    setRate(rate) { v.playbackRate = rate; },
    setSound(muted, volume) { v.muted = muted; v.volume = volume; },
    unlock() {
      if (unlocked) return;
      unlocked = true;
      if (!v.paused) return;
      asked = performance.now();
      v.play().then(() => { if (!wanted) { asked = performance.now(); v.pause(); } }).catch(() => (unlocked = false));
    },
    element: () => v,
    destroy() {
      wanted = false;
      v.pause();
      v.replaceChildren();
      v.removeAttribute("src");
      v.load();
      v.remove();
    },
  };
}

/* ------------------------------------------------------------------ YouTube */

type YTPlayer = {
  playVideo(): void; pauseVideo(): void; seekTo(s: number, allowSeekAhead: boolean): void;
  cueVideoById(v: { videoId: string; startSeconds: number }): void;
  getCurrentTime(): number; getDuration(): number; getPlayerState(): number;
  mute(): void; unMute(): void; setVolume(v: number): void; destroy(): void; getIframe(): HTMLIFrameElement;
};
type YTNamespace = { Player: new (el: HTMLElement, options: object) => YTPlayer };
type YTWindow = Window & { YT?: YTNamespace; onYouTubeIframeAPIReady?: () => void };

let loader: Promise<YTNamespace> | null = null;
/** The official IFrame API, loaded only when a YouTube film is actually picked. */
function loadYouTube(): Promise<YTNamespace> {
  const w = window as YTWindow;
  loader ??= new Promise((resolve, reject) => {
    if (w.YT?.Player) return resolve(w.YT);
    const before = w.onYouTubeIframeAPIReady;
    w.onYouTubeIframeAPIReady = () => { before?.(); resolve(w.YT!); };
    const tag = document.createElement("script");
    tag.src = "https://www.youtube.com/iframe_api";
    tag.onerror = () => { loader = null; tag.remove(); reject(new Error("youtube")); };
    document.head.appendChild(tag);
  });
  return loader;
}

export function youtubePlayer(host: HTMLElement, videoId: string, hooks: PlayerHooks, title: string): ScreenPlayer {
  const slot = document.createElement("div");
  host.appendChild(slot);
  let player: YTPlayer | null = null;
  let ready = false, dead = false, wanted = false, refused = false, asked = 0, cued = 0;
  let sound = { muted: false, volume: 1 };
  let pending: Promise<PlayResult> | null = null;
  const applySound = () => { if (!ready || !player) return; if (sound.muted) player.mute(); else player.unMute(); player.setVolume(Math.round(sound.volume * 100)); };

  loadYouTube()
    .then((YT) => {
      if (dead) return;
      player = new YT.Player(slot, {
        width: "100%",
        height: "100%",
        videoId,
        host: "https://www.youtube-nocookie.com",
        playerVars: { controls: 0, disablekb: 1, playsinline: 1, rel: 0, fs: 0, iv_load_policy: 3, origin: window.location.origin },
        events: {
          onReady: () => {
            ready = true;
            const frame = player!.getIframe();
            frame.title = title;
            frame.classList.add("h-full", "w-full");
            applySound();
          },
          onStateChange: (e: { data: number }) => {
            if (performance.now() - asked < 1500) return; // the answer to our own command
            if (e.data === 2 && wanted) { wanted = false; hooks.native("paused"); }
            else if (e.data === 1 && !wanted) { wanted = true; hooks.native("playing"); }
          },
          onError: (e: { data: number }) => hooks.error(e.data === 101 || e.data === 150 ? T.cinema.errEmbed : e.data === 100 ? T.cinema.errGone : T.cinema.errPlay),
          onAutoplayBlocked: () => (refused = true),
        },
      });
    })
    .catch(() => hooks.error(T.cinema.errPlay));

  const state = () => (ready && player ? player.getPlayerState() : -1);
  const settle = () => new Promise<void>((r) => setTimeout(r, 1800));

  return {
    kind: "youtube",
    snapshot() {
      const s = state(), idle = s === -1 || s === 5;
      return {
        ready,
        time: !ready ? 0 : idle ? cued : player!.getCurrentTime(),
        duration: ready ? player!.getDuration() || 0 : 0,
        paused: s !== 1 && s !== 3,
        buffering: s === 3,
        ended: s === 0,
        rate: 1,
      };
    },
    play() {
      wanted = true;
      if (!ready || !player) return Promise.resolve("ok");
      if (pending) return pending;
      const p = player;
      const running = () => state() === 1 || state() === 3;
      pending = (async (): Promise<PlayResult> => {
        refused = false;
        asked = performance.now();
        p.playVideo();
        await settle();
        if (!wanted || running()) return "ok";
        if (!refused && state() !== -1 && state() !== 5 && state() !== 2) return "ok";
        p.mute();
        asked = performance.now();
        p.playVideo();
        await settle();
        if (!wanted || running()) return "muted";
        applySound();
        return "blocked";
      })().finally(() => (pending = null));
      return pending;
    },
    pause() { wanted = false; asked = performance.now(); if (ready) player!.pauseVideo(); },
    seek(t) {
      if (!ready || !player) return;
      asked = performance.now();
      cued = t;
      const s = state();
      // Seeking a video that has not started yet would start it: cue it there instead.
      if ((s === -1 || s === 5) && !wanted) player.cueVideoById({ videoId, startSeconds: t });
      else player.seekTo(t, true);
    },
    setRate() { /* YouTube offers only coarse speeds: drift is corrected by seeking. */ },
    setSound(muted, volume) { sound = { muted, volume }; applySound(); },
    unlock() { /* the iframe is allowed to autoplay once the page has been tapped */ },
    element: () => (ready && player ? player.getIframe() : null),
    destroy() {
      dead = true;
      try { player?.destroy(); } catch { /* already gone */ }
      host.replaceChildren();
    },
  };
}
