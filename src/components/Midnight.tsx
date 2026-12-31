"use client";
import { gameRequest } from "@/lib/game-request";
import { useCallback, useEffect, useRef, useState } from "react";
import type { GameBridge } from "@/game/bridge";
import { T } from "@/i18n/tn";
import { countdownText, estimatedNow, remainingSeconds, revealPhase, skyReached, type MidnightState, type Role } from "@/lib/midnight";
import StartShow from "@/manual/StartShow";
import Fireworks from "./Fireworks";
import Icon from "./Icon";
import { laggingSample } from "@/m011/event";
import { useLateInvite, useMidnightConfirm, useSlowConfirm } from "@/m011/hooks";
import { loadLetter } from "@/m011/letter";
import { LateInvite } from "@/m011/ui";
import { M011 } from "@/m011/words";

type Sample = MidnightState & { receivedAt: number };

/**
 * Countdown, lanterns and finale. Samples of the server clock arrive with the normal sync,
 * so there is no separate polling until the last seconds, when confirmation must be prompt.
 */
export default function Midnight({ role, names, zone, bridge, source, quiet, hide, onSoon, onLastMinute }: { role: Role; names: Record<Role, string>; zone: string; bridge: React.RefObject<GameBridge | null>; source: React.RefObject<((m: MidnightState) => void) | null>; quiet?: boolean; hide?: boolean; onSoon?: (t: string) => void; onLastMinute?: (t: string) => void }) {
  const [sample, setSample] = useState<Sample | null>(null);
  const [watchEvent, setWatchEvent] = useState<number | null>(null);
  const [mono, setMono] = useState(0);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [closedEvent, setClosedEvent] = useState("");
  const [replayAt, setReplayAt] = useState<number | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [letterFailed, setLetterFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [open, setOpen] = useState<boolean | null>(null);
  const last = useRef(0);
  const held = useRef<Sample | null>(null);
  const sealed = useRef(false);
  const isSealed = useCallback(() => sealed.current, []);
  const accept = useCallback((s: MidnightState) => {
    if (held.current?.eventAt != null && s.eventAt === null && s.mode === "live") return;
    if (s.serverNow < last.current) return; // ignore an older overlapping response
    last.current = s.serverNow;
    if (s.mode === "live" && s.eventAt !== null && s.serverNow < s.eventAt + 16000) setWatchEvent(s.eventAt);
    const receivedAt = performance.now();
    // A long-delayed answer may still carry news about lanterns, but must not rewind the clock.
    if (laggingSample(held.current, s, receivedAt)) { setSample((p) => p && { ...p, lit: s.lit }); return; }
    held.current = { ...s, receivedAt };
    setSample({ ...s, receivedAt });
    setMono(receivedAt);
  }, []);
  const { check: poll, urge, retry } = useMidnightConfirm(accept, isSealed);
  useEffect(() => {
    source.current = accept;
    void poll();
    return () => { source.current = null; };
  }, [accept, poll, source]);

  const at = sample?.eventAt ?? null;
  const now = sample ? estimatedNow(sample, mono) : 0;
  const confirmed = !!sample && at !== null && sample.serverNow >= at;
  const reached = !!sample && skyReached(sample, now);
  const elapsed = reached && at !== null ? Math.max(0, now - at) : -1;
  const eventKey = sample ? sample.mode + ":" + at : "";
  const automatic = reached && (zone === "hill" || (sample?.mode === "live" && watchEvent === at && !quiet && !hide)) && closedEvent !== eventKey;
  const showing = automatic || replayAt !== null;
  const playback = replayAt !== null ? Math.max(0, mono - replayAt) : elapsed;
  const phase = revealPhase(playback);
  const left = at === null ? Infinity : at - now;
  const nightfall = left <= 60_000;
  const celebration = (reached && elapsed >= 1500) || (replayAt !== null && playback >= 1500);
  useEffect(() => { sealed.current = confirmed; }, [confirmed]);
  const slow = useSlowConfirm(!confirmed && left <= 0);
  const [invite, dismissInvite] = useLateInvite(eventKey, showing, confirmed && zone !== "hill" && !quiet && !hide);

  const lively = showing || (left < 90_000 && !confirmed);
  useEffect(() => {
    const t = setInterval(() => setMono(performance.now()), lively ? 100 : 500);
    return () => clearInterval(t);
  }, [lively]);
  // Around zero, ask directly and often; at every other moment the sync sample is enough.
  const urgent = !confirmed && left < 2500;
  useEffect(() => {
    urge(urgent);
    return () => urge(false);
  }, [urgent, urge]);
  useEffect(() => {
    const b = bridge.current;
    if (!b || !sample) return;
    b.midnight = { lit: sample.lit, celebration, nightfall };
    b.manualEventAt = sample.eventAt;
    b.galleryUnlocked = confirmed;
    b.finaleOpen = showing;
  }, [bridge, sample, celebration, nightfall, confirmed, showing]);
  // The letter: fetched when the sky opens, asked for again until it arrives, never shown as
  // "empty" just because a request failed.
  useEffect(() => {
    if (!showing || message !== null) return;
    let live = true, retry: ReturnType<typeof setTimeout> | undefined;
    void loadLetter().then((m) => {
      if (!live) return;
      if (m) { setMessage(m.message); setLetterFailed(false); }
      else { setLetterFailed(true); retry = setTimeout(() => setAttempt((n) => n + 1), Math.min(15_000, 2000 * (attempt + 1))); }
    });
    return () => { live = false; clearTimeout(retry); };
  }, [showing, message, attempt, confirmed]);

  // One soft word in the last minute for whoever is not on the hill yet.
  const lastMinute = at !== null && !reached && left > 0 && left <= 60_000 && zone !== "hill";
  const told = useRef<number | null>(null);
  useEffect(() => {
    if (!lastMinute || !onLastMinute || told.current === at) return;
    told.current = at;
    onLastMinute(T.midnight.lastMinute);
  }, [lastMinute, at, onLastMinute]);

  // Watching a film must never make anyone miss midnight: one gentle nudge in the last ten minutes.
  const soon = at !== null && !confirmed && left > 0 && left <= 600_000;
  const reminded = useRef<number | null>(null);
  useEffect(() => {
    if (!soon || !onSoon || reminded.current === at) return;
    reminded.current = at;
    onSoon(T.cinema.midnightSoon);
  }, [soon, at, onSoon]);

  async function action(action: "light" | "start") {
    setBusy(true); setError("");
    try {
      bridge.current?.wake();
      const r = await gameRequest("/api/world/midnight", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ action }) });
      const data = await r.json();
      if (r.ok) accept(data);
      else setError(data.error ?? T.err.generic);
    } catch { setError(T.err.offline); }
    finally { setBusy(false); }
  }
  function close() { setClosedEvent(eventKey); setReplayAt(null); }
  function replay() { setReplayAt(performance.now()); setMono(performance.now()); }
  if (!sample) return null;
  if (sample.mode === "live" && at === null) {
    if (role !== "host" || quiet || hide) return null;
    return <StartShow started={s => { accept(s); bridge.current?.wake(); }} />;
  }

  const seconds = at === null ? 0 : remainingSeconds(at, now), lit = sample.lit;
  // Details open by themselves where they matter; anywhere else the clock stays a small pill.
  // While a film is on, it never opens over the screen.
  const useful = !quiet && (at === null || (!confirmed && (zone === "hill" || (zone === "arrival" && !lit[role]) || seconds < 600)));
  const expanded = open ?? useful;
  const start = replayAt;
  const elapsedNow = () => (start !== null ? performance.now() - start : at === null ? 0 : estimatedNow(sample, performance.now()) - at);

  return (
    <>
      {!showing && !hide && (
        <aside className="midnight-hud pointer-events-none absolute left-1/2 top-[max(3.6rem,calc(env(safe-area-inset-top)+3.4rem))] z-10 -translate-x-1/2 text-center text-sm sm:top-2.5">
          {invite ? <LateInvite onWatch={() => { dismissInvite(); replay(); }} onLater={dismissInvite} /> : confirmed ? (
            <div className="chip pointer-events-auto flex items-center gap-2 px-2 py-1"><Icon name="star" /><span className="pixel-font text-base text-[#ffe0a0]">{T.midnight.done}</span><button className="btn btn-sm btn-gold" onClick={replay}>{T.midnight.replay}</button></div>
          ) : (
            <div className={`${expanded ? "panel panel-gold w-[min(88vw,19rem)] px-3 py-2" : "chip mx-auto w-fit px-3 py-1"} pointer-events-auto`}>
              {expanded && <p className="pixel-font text-xs text-[#ffe0a0]">{sample.mode === "rehearsal" ? T.midnight.rehearsal : T.midnight.head}</p>}
              {at !== null && (
                <button className="pixel-font flex min-h-7 w-full items-center justify-center gap-2" aria-expanded={expanded} aria-label={expanded ? T.midnight.less : T.midnight.more} onClick={() => setOpen(!expanded)}>
                  <Icon name="moon" size={16} />
                  <output aria-label={T.midnight.countdown} data-event-at={at} className={`tabular-nums ${expanded ? "text-xl" : "text-base"}`}>{countdownText(seconds)}</output>
                </button>
              )}
              {expanded && (at === null ? (
                <div className="mt-1"><p>{T.midnight.meet}</p>{role === "host" ? <button className="btn btn-gold btn-sm" disabled={busy} onClick={() => action("start")}>{T.midnight.start}</button> : <p className="text-xs">{T.midnight.startWait}</p>}</div>
              ) : (
                <>
                  <p className="text-xs leading-snug text-[#ffeedd]">{seconds === 0 ? T.midnight.confirm : zone === "hill" ? T.midnight.hill : zone === "arrival" ? T.midnight.arrival : T.midnight.follow}</p>
                  {seconds === 0 && <div role="status">{slow && <p className="mt-1 text-xs text-[#ffe0a0]">{M011.confirming}</p>}<button className="btn btn-sm mt-1 !min-h-10" onClick={retry}>{M011.retry}</button></div>}
                  <p className="mt-1 flex items-center justify-center gap-3 text-xs" aria-label={T.midnight.lanterns}>
                    {(["host", "guest"] as const).map((r) => <span key={r} className="flex items-center gap-1"><Icon name={lit[r] ? "lantern" : "lanternOff"} size={14} />{names[r]} · {lit[r] ? T.midnight.lit : T.midnight.unlit}</span>)}
                  </p>
                  {zone === "arrival" && !lit[role] && <button className="btn btn-gold btn-sm mt-1" disabled={busy} onClick={() => action("light")}><Icon name="lantern" size={16} />{T.midnight.light}</button>}
                </>
              ))}
              {error && <p role="alert" className="text-xs text-[#ffb3c4]">{error}</p>}
            </div>
          )}
        </aside>
      )}
      {showing && (
        // The sky belongs to both of them: walking, hugging and emotes keep working underneath.
        <section role="dialog" aria-label={T.midnight.dialog} data-phase={phase} className="pointer-events-none absolute inset-0 z-30 overflow-hidden text-center">
          <Fireworks elapsed={elapsedNow} />
          {phase === "quiet" && <h2 className="pixel-font fadeup absolute inset-x-0 top-[22%] text-3xl">{T.midnight.quiet}</h2>}
          {phase === "fireworks" && (
            <div className="popin absolute inset-x-3 top-[max(1rem,env(safe-area-inset-top))]">
              <p className="pixel-font text-sm text-[#ffe0a0]">{T.midnight.date}</p>
              <h2 className="pixel-font text-6xl sm:text-7xl" style={{ textShadow: "0 4px 0 #a83f68, 0 8px 0 rgba(10,13,42,.6)" }}>{T.midnight.done}</h2>
              <button className="btn btn-sm pointer-events-auto mt-2" onClick={close}>{T.midnight.back}</button>
            </div>
          )}
          {phase === "memory" && (
            <div className="grid h-full place-items-center p-4">
              <div className="panel panel-gold popin scroll pointer-events-auto max-h-[80dvh] w-full max-w-sm p-5">
                <p className="pixel-font text-sm text-[#ffe0a0]">{T.midnight.date}</p>
                <div aria-hidden="true" className="my-2 flex justify-center gap-4"><span className="flick"><Icon name="lantern" size={34} /></span><span className="flick" style={{ animationDelay: ".4s" }}><Icon name="lantern" size={34} /></span></div>
                <h2 className="pixel-font text-4xl font-semibold">{T.midnight.done}</h2>
                <p className="mt-2">{T.midnight.line}</p>
                {message === null && (
                  <div role="status" className="mt-3 text-sm text-[#ffe0a0]">
                    <p>{letterFailed ? T.midnight.letterRetry : T.midnight.letterLoading}</p>
                    {letterFailed && <button className="btn btn-sm mt-1" onClick={() => { setLetterFailed(false); setAttempt((n) => n + 1); }}>{T.midnight.retry}</button>}
                  </div>
                )}
                {message && <div className="mt-3 whitespace-pre-wrap break-words bg-[#fff3e0] p-3 text-left text-[#3a2a55]" style={{ boxShadow: "inset 0 0 0 3px #d9c39a" }}>{message}</div>}
                {message === "" && role === "host" && <p className="mt-3 text-xs text-[#ffe0a0]">{T.midnight.noMessage}</p>}
                <p className="mt-3 flex items-center justify-center gap-2 text-sm"><Icon name="key" />{T.midnight.key}</p>
                <div className="mt-4 flex justify-center"><button className="btn" onClick={replay}>{T.midnight.again}</button><button className="btn btn-primary" onClick={close}>{T.midnight.back}</button></div>
              </div>
            </div>
          )}
        </section>
      )}
    </>
  );
}
