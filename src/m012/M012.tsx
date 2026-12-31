"use client";
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import Modal from "@/components/Modal";
import Icon from "@/components/Icon";
import { audio } from "@/game/audio";
import type { GameBridge } from "@/game/bridge";
import type { NetClient } from "@/game/net";
import { ROOMS } from "@/game/rooms";
import Preview from "./Camera";
import { getJson, m012, newId, send } from "./link";
import { morningSound } from "./sound";
import { stageFor } from "./registry";
import type { Scene012 } from "./stage";
import { HOME_TABLE, mate, NOTE_MAX, READY_TTL, sharedStudyPending, sharedStudyPhase, studying, SUNRISE_MS, type Cmd, type Gift, type GiftKind, type Role } from "./state";
import Story from "./Story";
import { ERRORS, giftLine, SAY, UI } from "./words";
import css from "./m012.module.css";
import M014 from "@/m014/M014";

type Lines = { flower: string; answer: string; sunrise: string };
type Panel = null | "study" | "story" | "camera" | "prepare" | { note: Gift; text: string };
type Here = Scene012 & { zone: string; sitting: boolean; table: boolean; desk: boolean; finale: boolean; unlocked: boolean; online: boolean; mateZone: string; now: number; asked: boolean };

const NOWHERE: Here = { nearFlower: false, mateNearFlower: false, moment: "none", dawn: null, zone: "", sitting: false, table: false, desk: false, finale: false, unlocked: false, online: false, mateZone: "", now: 0, asked: false };
const clock = (ms: number) => { const seconds = Math.max(0, Math.ceil(ms / 1000)); return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`; };

/** While a dialog is open this player neither walks nor triggers shortcuts. */
function holdStill(bridge: GameBridge) {
  bridge.uiOpen = true; bridge.joystick = { x: 0, y: 0 };
  return () => { bridge.uiOpen = false; };
}

/** M012 with M014 beside it: M014 stays mounted while M012 hides itself for the finale or a panel. */
export default function M012(props: Omit<Parameters<typeof M012Panel>[0], "onSlot">) {
  const [slot, setSlot] = useState<HTMLDivElement | null>(null);
  return (
    <>
      <M012Panel {...props} onSlot={setSlot} />
      <M014 bridge={props.bridge} role={props.role} names={props.names} hidden={props.hidden} slot={slot} />
    </>
  );
}

function M012Panel({ bridge, net, role, names, say, hidden, onSlot }: {
  onSlot: (el: HTMLDivElement | null) => void;
  bridge: GameBridge; net: NetClient; role: Role; names: Record<Role, string>; say: (t: string) => void;
  /** Another dialog or the cinema is open: stay out of the way. */
  hidden: boolean;
}) {
  const live = useSyncExternalStore(useMemo(() => m012.subscribe(bridge), [bridge]), () => m012.get(bridge), () => null);
  const [here, setHere] = useState<Here>(NOWHERE);
  const [panel, setPanel] = useState<Panel>(null);
  const [lines, setLines] = useState<Lines | null>(null);
  const [kind, setKind] = useState<GiftKind>("coffee");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [quiet, setQuiet] = useState(false);
  const [studyMode, setStudyMode] = useState<"solo" | "together">("together");
  const [studyBusy, setStudyBusy] = useState(false);
  const studyLock = useRef(false);
  const [timer, setTimer] = useState(true);
  const [count, setCount] = useState(0);
  const [shot, setShot] = useState<HTMLImageElement | null>(null);
  const [dawnSeen, setDawnSeen] = useState(false);
  const [dawnOver, setDawnOver] = useState(false);
  const [below, setBelow] = useState(0);
  const opId = useRef("");
  const them = names[mate(role)];

  const fail = useCallback((code?: string) => say(ERRORS[(code ?? "offline") as keyof typeof ERRORS] ?? ERRORS.bad), [say]);

  // What the scene and the bridge know, a few times a second. Re-rendered only when it changes.
  useEffect(() => {
    let last = "";
    const t = setInterval(() => {
      const l = bridge.local, p = bridge.partner, v = stageFor(bridge)?.view ?? NOWHERE;
      const next: Here = {
        nearFlower: v.nearFlower, mateNearFlower: v.mateNearFlower, moment: v.moment,
        dawn: v.dawn === null ? null : Math.floor(v.dawn * 80) / 80,
        zone: l.zone, sitting: l.pose === "sit",
        table: l.zone === "home-in" && Math.hypot(l.x - HOME_TABLE.standX, l.y - HOME_TABLE.standY) < 40,
        desk: l.zone === "gallery" && ROOMS.gallery.seats.some((s) => Math.hypot(l.x - s.x, l.y - s.y) < 34),
        finale: bridge.finaleOpen, unlocked: bridge.galleryUnlocked,
        online: !!p?.online, mateZone: p?.online ? p.zone : "", now: Math.floor(bridge.now() / 1000) * 1000,
        asked: !!bridge.reaction.view?.ask || !!bridge.reaction.duet,
      };
      // On a narrow screen the midnight card reaches the right edge: start underneath it, never over it.
      const card = document.querySelector(".midnight-hud")?.getBoundingClientRect();
      setBelow(card && card.right > window.innerWidth - 120 && card.bottom < window.innerHeight * 0.45 ? Math.ceil(card.bottom) + 8 : 0);
      const key = JSON.stringify(next);
      if (key !== last) { last = key; setHere(next); }
    }, 250);
    return () => clearInterval(t);
  }, [bridge]);

  // Arriving: tell the server once, and be welcomed only after a real absence.
  useEffect(() => {
    let on = true;
    const t = setTimeout(async () => {
      const r = await send(bridge, { type: "arrive" });
      if (!on || !r.ok || !r.awayMs || r.awayMs < 4 * 3_600_000) return;
      const waiting = m012.get(bridge)?.gifts.some((g) => g.collected === null && g.from !== role);
      say(waiting ? `${SAY.welcome} ${SAY.coffee}` : SAY.welcome);
      audio.play("bell");
    }, 1500);
    return () => { on = false; clearTimeout(t); };
  }, [bridge, role, say]);

  useEffect(() => {
    let on = true;
    void getJson<{ lines: Lines }>("/api/world/m012?part=lines").then((d) => { if (on && d) setLines(d.lines); });
    return () => { on = false; };
  }, [here.unlocked]);

  // A thank-you reaches the one who prepared it, once on this device.
  useEffect(() => {
    for (const g of live?.gifts ?? []) {
      if (g.from !== role || g.thanked === null) continue;
      try { if (localStorage.getItem("swy-thanked-" + g.id)) continue; localStorage.setItem("swy-thanked-" + g.id, "1"); } catch { /* private mode */ }
      say(UI.thanks(them));
      audio.play("heart");
    }
  }, [live, role, them, say]);

  // Both by the flower: the butterfly is asked to come home, once per visit.
  const armed = useRef(true);
  useEffect(() => {
    if (!here.nearFlower) { armed.current = true; return; }
    if (armed.current && here.mateNearFlower && !panel && !hidden) {
      armed.current = false;
      void send(bridge, { type: "flower" });
    }
  }, [bridge, here.nearFlower, here.mateNearFlower, panel, hidden]);

  const inDawn = here.dawn !== null;
  useEffect(() => {
    if (!inDawn) return;
    const stop = morningSound(SUNRISE_MS / 1000);
    return () => { stop(); setDawnOver(true); };
  }, [inDawn]);

  // Dialogs pause walking for this player only.
  const open = panel !== null || !!shot;
  useEffect(() => {
    if (!open) return;
    return holdStill(bridge);
  }, [bridge, open]);

  // Anything that needs to be seen wakes the picture again: an invitation, a dialog elsewhere, midnight.
  const resting = quiet && here.zone === "gallery" && !hidden && !here.finale && !here.asked;
  useEffect(() => {
    if (!resting) return;
    stageFor(bridge)?.rest(true);
    return () => stageFor(bridge)?.rest(false);
  }, [bridge, resting]);

  useEffect(() => {
    if (count <= 0) return;
    const t = setTimeout(() => {
      if (count > 1) { audio.play("tap"); setCount(count - 1); return; }
      setCount(0);
      void stageFor(bridge)?.capture().then((img) => {
        if (!img) return say(UI.notCaptured);
        setShot(img);
        void send(bridge, { type: "photo-taken" });
      });
    }, count > 1 ? 1000 : timer ? 1000 : 60);
    return () => clearTimeout(t);
  }, [count, bridge, say, timer]);

  const gifts = live?.gifts ?? [];
  const forMe = gifts.filter((g) => g.from !== role && g.collected === null);
  const toThank = gifts.find((g) => g.from !== role && g.collected !== null && g.thanked === null);
  const mine = gifts.filter((g) => g.from === role && g.collected === null);
  const thankedMe = gifts.some((g) => g.from === role && g.thanked !== null);

  async function leave() {
    if (busy) return;
    setBusy(true);
    opId.current ||= newId(); // the same id until it succeeds: a retry never leaves two
    const r = await send(bridge, { type: "gift", id: opId.current, kind, noted: !!note.trim(), note });
    if (r.ok) {
      opId.current = ""; setNote(""); setPanel(null);
      audio.play(kind === "coffee" ? "hiss" : kind === "pizza" ? "done" : "page");
      say(here.mateZone === here.zone ? giftLine(kind) : UI.waiting(them));
    } else fail(r.code);
    setBusy(false);
  }
  async function collect(g: Gift) {
    if (busy) return;
    setBusy(true);
    const r = await send(bridge, { type: "collect", id: g.id });
    if (r.ok) {
      audio.play("pickup");
      const d = g.noted ? await getJson<{ note: string }>(`/api/world/m012?part=note&id=${g.id}`) : { note: "" };
      setPanel({ note: g, text: d ? d.note : UI.failed });
    } else fail(r.code);
    setBusy(false);
  }
  async function thank(g: Gift) {
    const r = await send(bridge, { type: "thank", id: g.id });
    if (r.ok) say(UI.thanked); else fail(r.code);
    setPanel(null);
  }
  async function reread(g: Gift) {
    const d = g.noted ? await getJson<{ note: string }>(`/api/world/m012?part=note&id=${g.id}`) : { note: "" };
    setPanel({ note: g, text: d ? d.note : UI.failed });
  }
  async function studyAction(cmd: Cmd) {
    if (studyLock.current) return;
    studyLock.current = true; setStudyBusy(true);
    try {
      const r = await send(bridge, cmd);
      if (!r.ok) return fail(r.code);
      if (cmd.type === "study-end" || cmd.type === "study-stop") setQuiet(false);
      if (cmd.type === "study" || cmd.type === "study-join") { audio.play("page"); say(SAY.study); }
    } finally { studyLock.current = false; setStudyBusy(false); }
  }
  const study = (minutes: number, kind: "focus" | "break") => studyAction({ type: "study", minutes, kind, id: newId() });
  async function sunrise(together: boolean) {
    setDawnSeen(true); setDawnOver(false);
    if (together) {
      const r = await send(bridge, { type: "sunrise-ready" });
      if (!r.ok) fail(r.code);
      return;
    }
    void send(bridge, { type: "sunrise-solo" });
    stageFor(bridge)?.playDawn();
  }

  // --- study timer: the server's start time, counted down here; nothing is written while it runs
  const myStudy = live?.study[role] ?? null, theirStudy = live?.study[mate(role)] ?? null;
  const now = here.now;
  const running = studying(myStudy, now), left = running && myStudy ? Math.min(myStudy.minutes * 60_000, myStudy.at + myStudy.minutes * 60_000 - now) : 0;
  const shared = live?.sharedStudy ?? null;
  const pendingStudy = sharedStudyPending(shared, now);
  const phase = sharedStudyPhase(shared, now);
  const sharedLeft = phase ? Math.max(0, Math.min(phase.duration, phase.end - now)) : 0;
  const progress = phase ? Math.min(100, Math.max(0, (1 - sharedLeft / phase.duration) * 100)) : 0;
  const sharedBell = useRef("");
  useEffect(() => {
    if (!shared || shared.cancelled || shared.start === null || !now) return;
    const focusEnd = shared.start + shared.minutes * 60_000;
    const doneAt = focusEnd + 5 * 60_000;
    const stamp = now >= doneAt && now - doneAt < 60_000 ? "done" : now >= focusEnd && now - focusEnd < 60_000 ? "break" : "";
    if (!stamp || sharedBell.current === shared.id + stamp) return;
    sharedBell.current = shared.id + stamp; audio.play("bell");
    say(stamp === "done" ? UI.studyBreakDone : UI.studyBreakStart); setQuiet(false);
  }, [shared, now, say]);
  useEffect(() => {
    if (!quiet || ((running || phase) && here.zone === "gallery")) return;
    const reset = setTimeout(() => setQuiet(false), 0);
    return () => clearTimeout(reset);
  }, [quiet, running, phase, here.zone]);
  const rang = useRef(0);
  useEffect(() => {
    if (!myStudy || running || !now || rang.current === myStudy.at || now - (myStudy.at + myStudy.minutes * 60_000) > 60_000) return;
    rang.current = myStudy.at;
    audio.play("bell"); say(UI.done); setQuiet(false);
  }, [myStudy, running, now, say]);

  const readyAt = live?.sunrise.ready[role], theirReady = live?.sunrise.ready[mate(role)];
  const waitingSun = !!readyAt && now - readyAt < READY_TTL && !inDawn;
  const askedSun = !!theirReady && now - theirReady < READY_TTL && !waitingSun;
  const arrivedHome = here.online && now - (live?.arrived[mate(role)] ?? 0) < 60_000;

  if (here.finale || hidden || !here.zone) return null;
  const flowerT = here.moment === "shared" && live?.flower ? now - live.flower.at : -1;

  return (
    <div className={css.layer}>
      {count > 0 && timer && <div className={css.count} role="status">{count}<button className="btn btn-sm" onClick={() => setCount(0)}>{UI.cancel}</button></div>}

      {!count && !inDawn && !open && (
        <div className={css.column} data-gallery={here.zone === "gallery" || undefined} style={below ? { top: below } : undefined}>
          <div className={css.tools}>
            <div ref={onSlot} className={css.slot} />
            <button className="btn btn-icon pointer-events-auto" aria-label={UI.story} title={UI.story} onClick={() => { audio.play("page"); setPanel("story"); }}><Icon name="journal" /></button>
            <button className="btn btn-icon pointer-events-auto" aria-label={UI.camera} title={UI.camera} onClick={() => setPanel("camera")}>
              <svg viewBox="0 0 16 16" width="20" height="20" shapeRendering="crispEdges" aria-hidden="true"><path fill="currentColor" d="M5 2h6v2h4v10H1V4h4zM6 6H5v1H4v4h1v1h1v1h4v-1h1v-1h1V7h-1V6h-1V5H6z" /></svg>
            </button>
          </div>

          {here.zone === "cafe-in" && <button className={css.chip} onClick={() => { setKind("coffee"); setPanel("prepare"); }}>{here.mateZone === "cafe-in" ? UI.serve(them) : UI.prepare(them)}</button>}

          {here.nearFlower && here.moment === "none" && (
            <button className={css.chip} onClick={() => {
              if (here.mateNearFlower) return void send(bridge, { type: "flower" });
              stageFor(bridge)?.playSolo(); audio.play("flower");
              say(role === "guest" ? SAY.flowerAlone : SAY.butterflyAlone);
            }}>{here.mateNearFlower ? UI.flower : UI.flowerAlone}</button>
          )}

          {here.table && (
            <div className={css.card}>
              <p className={css.head}>{UI.table}</p>
              {forMe.map((g) => (
                <div key={g.id} className={css.gift}>
                  <span><small>{UI.islandSays}</small>{giftLine(g.kind)}</span>
                  <button className="btn btn-sm btn-gold !min-h-11" disabled={busy} onClick={() => void collect(g)}>{UI.collect}</button>
                </div>
              ))}
              {toThank && <div className={css.gift}><span>{toThank.noted && <button className={css.link} onClick={() => void reread(toThank)}>{UI.writtenBy(them)}</button>}</span><button className="btn btn-sm !min-h-11" onClick={() => void thank(toThank)}>{UI.thank}</button></div>}
              {thankedMe && <p className={css.small}>🌼 {UI.thanks(them)}</p>}
              {!forMe.length && !toThank && !thankedMe && <p className={css.small}>{mine.length ? UI.waiting(them) : "—"}</p>}
              <button className="btn btn-sm !min-h-11" onClick={() => { setKind("note"); setPanel("prepare"); }}>{UI.note}</button>
            </div>
          )}

          {here.zone === "gallery" && here.unlocked && (here.desk || running || pendingStudy || phase) && (
            <button className={css.chip} aria-label={UI.study} aria-haspopup="dialog" onClick={() => setPanel("study")}>
              {pendingStudy ? (shared?.by === role ? UI.sentInvite : UI.joinStudy) : UI.study}
              {(phase || running) && <> · <output>{phase?.kind === "break" ? "☕ " : ""}{clock(phase ? sharedLeft : left)}</output></>}
            </button>
          )}

          {here.zone === "vista" && here.unlocked && (askedSun || waitingSun || !dawnSeen ? (
            <div className={css.card}>
              <p className={css.head}>{UI.sunriseTitle}</p>
              <p className={css.small}>{askedSun ? UI.sunriseAsked(them) : waitingSun ? UI.sunriseWaiting(them) : UI.sunriseAbout}</p>
              <div className={css.row}>
                {waitingSun ? <button className="btn btn-sm !min-h-11" onClick={() => void send(bridge, { type: "sunrise-cancel" })}>{UI.cancel}</button> : (
                  <>
                    {here.mateZone === "vista" && <button className="btn btn-sm btn-gold !min-h-11" onClick={() => void sunrise(true)}>{UI.sunriseTogether}</button>}
                    <button className="btn btn-sm !min-h-11" onClick={() => void sunrise(false)}>{UI.sunriseAlone}</button>
                    <button className={css.link} onClick={() => setDawnSeen(true)}>{UI.later}</button>
                  </>
                )}
              </div>
            </div>
          ) : <button className={css.chip} onClick={() => setDawnSeen(false)}>{dawnOver ? UI.replay : UI.sunriseTitle}</button>)}

          {arrivedHome && (
            <div className={css.card}>
              <p className={css.small}>{UI.home(them)}</p>
              <button className="btn btn-sm !min-h-11" onClick={() => { bridge.scene?.localEmote("wave"); net.sendEmote("wave"); }}>{UI.wave}</button>
            </div>
          )}
        </div>
      )}

      {inDawn && (
        <div className={css.sky}>
          <style>{".midnight-hud{display:none}"}</style>
          {here.dawn! > 0.72 && lines?.sunrise && <p className={css.line}>{lines.sunrise}</p>}
          {here.dawn! > 0.8 && <p className={`pixel-font ${css.line}`}>Chapter 2027 — Our story continues.</p>}
          <div className={css.row}>
            <button className="btn btn-sm !min-h-11" onClick={() => stageFor(bridge)?.stopDawn()}>{UI.skip}</button>
          </div>
        </div>
      )}

      {flowerT > 7600 && (
        <div className={css.cinema} role="status">
          <p className={css.line}>{lines?.flower}</p>
          {flowerT > 10_500 && <p className={css.line}>{lines?.answer}</p>}
          <button className="btn btn-sm !min-h-11" onClick={() => stageFor(bridge)?.skip()}>{UI.skip}</button>
        </div>
      )}

      {panel === "study" && (
        <Modal title={UI.study} icon="journal" onClose={() => setPanel(null)}>
          <div className={css.studySheet}>
              {phase && shared ? (
                <>
                  <p className={css.studyLabel}>{phase.kind === "focus" ? UI.sharedFocus : UI.sharedBreak}</p>
                  <output className={css.timer}>{phase.kind === "break" ? "☕ " : ""}{clock(sharedLeft)}</output>
                  <div className={css.studyProgress} role="progressbar" aria-label="Session progress" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(progress)}><span style={{width: `${progress}%`}} /></div>
                  <p className={css.small}>{here.mateZone === "gallery" ? `${them} · ${UI.studySync}` : UI.studyAway}</p>
                  <div className={css.row}>
                    <button className="btn btn-sm !min-h-11" disabled={studyBusy} onClick={() => void studyAction({ type: "study-end", id: shared.id })}>{UI.stop}</button>
                    <button className="btn btn-sm !min-h-11" aria-pressed={quiet} onClick={() => setQuiet(!quiet)}>{quiet ? UI.awake : UI.quiet}</button>
                  </div>
                </>
              ) : pendingStudy && shared ? (
                <>
                  <p className={css.small} role="status">{shared.by === role ? UI.studyWait(them) : UI.studyInvite(them, shared.minutes)}</p>
                  <div className={css.row}>
                    {shared.by !== role && <button className="btn btn-sm btn-gold !min-h-11" disabled={studyBusy || here.mateZone !== "gallery"} onClick={() => void studyAction({ type: "study-join", id: shared.id })}>{UI.joinStudy}</button>}
                    <button className="btn btn-sm !min-h-11" disabled={studyBusy} onClick={() => void studyAction({ type: "study-end", id: shared.id })}>{shared.by === role ? UI.cancel : UI.declineStudy}</button>
                  </div>
                </>
              ) : running && myStudy ? (
                <>
                  <p className={css.studyLabel}>{myStudy.kind === "break" ? UI.break : UI.studySolo}</p>
                  <output className={css.timer}>{myStudy.kind === "break" ? "☕ " : ""}{clock(left)}</output>
                  <div className={css.row}>
                    {myStudy.kind === "focus" && <button className="btn btn-sm !min-h-11" disabled={studyBusy} onClick={() => void study(5, "break")}>{UI.break}</button>}
                    <button className="btn btn-sm !min-h-11" disabled={studyBusy} onClick={() => void studyAction({ type: "study-stop" })}>{UI.stop}</button>
                    <button className="btn btn-sm !min-h-11" aria-pressed={quiet} onClick={() => setQuiet(!quiet)}>{quiet ? UI.awake : UI.quiet}</button>
                  </div>
                </>
              ) : (
                <>
                  {!here.sitting && <button className="btn btn-sm btn-gold !min-h-11" onClick={() => bridge.scene?.toggleSit()}>{UI.sit}</button>}
                  <div className={css.studyModes}>
                    <button className="btn btn-sm !min-h-11" aria-pressed={studyMode === "together"} onClick={() => setStudyMode("together")}>{UI.together}</button>
                    <button className="btn btn-sm !min-h-11" aria-pressed={studyMode === "solo"} onClick={() => setStudyMode("solo")}>{UI.studySolo}</button>
                  </div>
                  {studyMode === "together" && <p className={css.small}>{here.mateZone === "gallery" ? UI.studySync : "Your partner needs to be in the study corner."}</p>}
                  <div className={css.row}>
                    {[25, 45].map((m) => <button key={m} className="btn btn-sm !min-h-11" disabled={studyBusy || (studyMode === "together" && (here.mateZone !== "gallery" || studying(theirStudy, now)))} onClick={() => void (studyMode === "together" ? studyAction({ type: "study-invite", id: newId(), minutes: m }) : study(m, "focus"))}>{studyMode === "together" ? `Invite · ${m} min` : UI.focus(m)}</button>)}
                  </div>
                </>
              )}
              {quiet && <p className={css.small}>{UI.quietHint}</p>}
              {!phase && studying(theirStudy, now) && <p className={css.small}>{UI.studying(them)}</p>}
              <button className={css.link} onClick={() => { setKind("note"); setPanel("prepare"); }}>{UI.cheer}</button>
          </div>
        </Modal>
      )}
      {panel === "story" && <Story live={live} names={names} role={role} onClose={() => setPanel(null)} />}
      {panel === "camera" && (
        <Modal title={UI.camera} icon="star" onClose={() => setPanel(null)}>
          <label className={css.check}><input type="checkbox" checked={timer} onChange={(e) => setTimer(e.target.checked)} /> {UI.countdown}</label>
          <div className={css.row}>
            {(["wave", "heart", "laugh"] as const).map((e) => <button key={e} className="btn btn-sm !min-h-11 capitalize" onClick={() => { setPanel(null); bridge.scene?.localEmote(e); net.sendEmote(e); setCount(timer ? 2 : 1); }}>{e}</button>)}
          </div>
          <button className="btn btn-primary mt-2 w-full !min-h-11" onClick={() => { setPanel(null); setCount(timer ? 3 : 1); }}>{UI.take}</button>
        </Modal>
      )}
      {shot && <Preview image={shot} say={say} onClose={() => setShot(null)} />}
      {panel === "prepare" && (
        <Modal title={UI.prepare(them)} icon="gift" onClose={() => setPanel(null)}>
          {here.zone === "cafe-in" && (
            <div className={css.row} role="radiogroup">
              {(["coffee", "pizza", "note"] as const).map((k) => <button key={k} role="radio" aria-checked={kind === k} className={`btn btn-sm !min-h-11 ${kind === k ? "btn-gold" : ""}`} onClick={() => setKind(k)}>{k === "note" ? UI.note : UI[k]}</button>)}
            </div>
          )}
          <label className={css.small}>{kind === "note" ? UI.noteOnly(them) : UI.noteFor(them)}
            <textarea className={css.input} rows={3} maxLength={NOTE_MAX} value={note} onChange={(e) => setNote(e.target.value)} />
          </label>
          <button className="btn btn-primary w-full !min-h-11" disabled={busy || (kind === "note" && !note.trim())} onClick={() => void leave()}>{busy ? UI.preparing : UI.put}</button>
        </Modal>
      )}
      {panel && typeof panel === "object" && (
        <Modal title={panel.note.kind === "note" ? UI.note : UI[panel.note.kind]} icon="note" onClose={() => setPanel(null)}>
          {panel.text && <figure className={css.paper}><blockquote className={css.caption}>{panel.text}</blockquote><figcaption className={css.date}>{UI.writtenBy(them)}</figcaption></figure>}
          <p className={css.small}><strong>{UI.islandSays}:</strong> {giftLine(panel.note.kind)}</p>
          {panel.note.thanked === null && <button className="btn btn-primary w-full !min-h-11" onClick={() => void thank(panel.note)}>{UI.thank}</button>}
        </Modal>
      )}
    </div>
  );
}
