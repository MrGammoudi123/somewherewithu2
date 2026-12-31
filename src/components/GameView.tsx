"use client";
import { formatDT } from "@/lib/bookshop";
import { gameRequest } from "@/lib/game-request";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import type { Appearance } from "@/db/schema";
import { audio } from "@/game/audio";
import { EMOJI, GameBridge, type HudState } from "@/game/bridge";
import type { Kind } from "@/game/choreography";
import { GALLERY_DOOR, inGallery, type FrameId } from "@/game/gallery";
import { NetClient, type ChatMsg, type NetStatus } from "@/game/net";
import { usePrefs } from "@/lib/prefs";
import { Away, ComfortSettings } from "./Comfort";
import { nearestFree, roomAt, ROOMS, type RoomId } from "@/game/rooms";
import { T } from "@/i18n/tn";
import { emptyWorld, other, viewFor, type Role, type WorldView } from "@/lib/activities";
import type { CinemaView } from "@/lib/cinema";
import { clockText } from "@/lib/cinema-sync";
import type { MidnightState } from "@/lib/midnight";
import { INTERACT_TTL_MS } from "@/lib/world";
import { Book, CafeStation, Deck, Decor, Dock, Fire, Garden, KeyHint } from "./Activities";
import { BookshopHud, BookshopLedgerSection, CatDock, DropCounterDock, MaramNoteModal, RegisterDock, ShelfDock, UpgradesModal, WrapDeskDock } from "./Bookshop";
import Cinema from "./cinema/Cinema";
import FilmPicker from "./cinema/FilmPicker";
import Icon, { type IconName } from "./Icon";
import Journal from "./Journal";
import { FrameCard, Surprise } from "./Memories";
import Modal, { DialogNotice } from "./Modal";
import Midnight from "./Midnight";
import M012 from "@/m012/M012";
import Relationship from "./Relationship";
import { AskCard, NowPlaying, ReactionTray, SadNudge, WaitCard } from "./Reactions";

export type Info = {
  me: { id: number; role: Role; name: string; appearance: Appearance; onboarded: boolean };
  partner: { name: string; appearance: Appearance; role: string } | null;
  position: { x: number; y: number; dir: "up" | "down" | "left" | "right" } | null;
  relationship?: { startDate: string; serverNow: number; sample?: boolean } | null;
};
type Panel = "shop" | "comfort" | "relationship" | "journal" | "deck" | "decor" | "book" | "surprise" | "films" | "upgrades" | "maram-note" | FrameId;
const FRAMES: readonly string[] = ["library", "pizza", "months"];
const IDLE: HudState = { action: null, near: false, sitting: false, bothSitting: false, linked: false, playing: null, canSit: false, star: 0 };
const noChange = () => () => {};
const isTouch = () => window.matchMedia("(pointer: coarse)").matches;
/** What the other one just did on the shared screen. */
function didText(who: string, v: CinemaView) {
  const d = T.cinema.did;
  switch (v.action) {
    case "select": return v.film ? d.select(who, v.film.title) : "";
    case "add": return d.add(who);
    case "start": return d.start(who);
    case "play": return d.play(who);
    case "pause": return d.pause(who);
    case "seek": return d.seek(who, clockText(v.position));
    case "stop": return d.stop(who);
    default: return "";
  }
}

/** The one thing you can do right here; also bound to the E key. */
function Go({ label, icon, onClick, touch }: { label: string; icon: IconName; onClick: () => void; touch: boolean }) {
  return <button className="btn btn-primary rise pointer-events-auto !min-h-12 !px-4 text-xl" data-primary="" onClick={onClick}><Icon name={icon} />{label}<KeyHint touch={touch} /></button>;
}
function Item({ icon, label, onClick }: { icon: IconName; label: string; onClick: () => void }) {
  return <button className="flex min-h-11 w-full items-center gap-3 px-3 text-left text-sm font-bold hover:bg-[#4a3d80]" onClick={onClick}><Icon name={icon} />{label}</button>;
}

function Joystick({ onMove }: { onMove: (x: number, y: number) => void }) {
  const base = useRef<HTMLDivElement>(null);
  const [knob, setKnob] = useState({ x: 0, y: 0 });
  const active = useRef<number | null>(null);
  const R = 44;
  const update = (e: React.PointerEvent) => {
    const r = base.current!.getBoundingClientRect();
    let dx = e.clientX - (r.left + r.width / 2), dy = e.clientY - (r.top + r.height / 2);
    const len = Math.hypot(dx, dy);
    if (len > R) { dx = (dx / len) * R; dy = (dy / len) * R; }
    setKnob({ x: Math.round(dx / 4) * 4, y: Math.round(dy / 4) * 4 });
    onMove(dx / R, dy / R);
  };
  const end = (e: React.PointerEvent) => { if (e.pointerId !== active.current) return; active.current = null; setKnob({ x: 0, y: 0 }); onMove(0, 0); };
  return (
    <div ref={base} aria-label={T.joystick} className="chip relative h-32 w-32 touch-none select-none opacity-90"
      onPointerDown={(e) => { if (active.current !== null) return; active.current = e.pointerId; e.currentTarget.setPointerCapture(e.pointerId); update(e); }}
      onPointerMove={(e) => active.current === e.pointerId && update(e)} onPointerUp={end} onPointerCancel={end} onLostPointerCapture={end}>
      <svg aria-hidden="true" viewBox="0 0 16 16" shapeRendering="crispEdges" className="absolute inset-0 h-full w-full"><path fill="#6f5aa6" d="M7 1h2v1H7zM6 2h4v1H6zM7 14h2v1H7zM6 13h4v1H6zM1 7h1v2H1zM2 6h1v4H2zM14 7h1v2h-1zM13 6h1v4h-1z" /></svg>
      <div className="btn btn-primary !pointer-events-none !absolute left-1/2 top-1/2 !m-0 h-12 w-12" style={{ transform: `translate(calc(-50% + ${knob.x}px), calc(-50% + ${knob.y}px))` }} />
    </div>
  );
}

export default function GameView({ info, onLogout, onEditLook }: { info: Info; onLogout: () => void; onEditLook: () => void }) {
  const host = useRef<HTMLDivElement>(null);
  const bridge = useRef<GameBridge | null>(null);
  const net = useRef<NetClient | null>(null);
  const midnight = useRef<((m: MidnightState) => void) | null>(null);
  const chatInput = useRef<HTMLInputElement>(null);
  const role = info.me.role, mateRole = other(role);

  const [zone, setZone] = useState<{ id: string; n: number } | null>(null);
  const [status, setStatus] = useState<NetStatus>("online");
  const [partnerHere, setPartnerHere] = useState(false);
  const [mate, setMate] = useState(info.partner?.name ?? T.status.partner);
  const [log, setLog] = useState<ChatMsg[]>([]);
  const [notices, setNotices] = useState<string[]>([]);
  const toast = notices[0];
  const [hud, setHud] = useState<HudState>(IDLE);
  const [world, setWorld] = useState<WorldView>(() => viewFor(emptyWorld(), role));
  const viewport = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const view = window.visualViewport;
    const root = viewport.current;
    if (!view || !root) return;
    const sync = () => {
      if (view.scale !== 1) return;
      root.style.setProperty("--visible-height", view.height + "px");
      root.style.top = view.offsetTop + "px";
    };
    sync();
    view.addEventListener("resize", sync);
    view.addEventListener("scroll", sync);
    return () => {
      view.removeEventListener("resize", sync);
      view.removeEventListener("scroll", sync);
    };
  }, []);
  const touch = useSyncExternalStore(noChange, isTouch, () => false);
  const [menu, setMenu] = useState(false);
  const [tray, setTray] = useState(false);
  const [sadAt, setSadAt] = useState(0);
  const [ideas, setIdeas] = useState(false);
  const [panel, setPanel] = useState<Panel | null>(null);
  const [text, setText] = useState("");
  const [showLog, setShowLog] = useState(false);
  const [clock, setClock] = useState(0);
  const [sound, setSound] = useState(() => { audio.load(); return { music: audio.music, sfx: audio.sfxOn }; });
  const [wished, setWished] = useState(0);
  const [unlocked, setUnlocked] = useState(false);
  const [engine, setEngine] = useState<{ bridge: GameBridge; net: NetClient } | null>(null);
  const [slot, setSlot] = useState<HTMLDivElement | null>(null);
  const [expanded, setExpanded] = useState(false);
  const [showing, setShowing] = useState(false);
  const [reaction, setReaction] = useState({ text: "", at: 0 });
  const together = useSyncExternalStore(engine?.bridge.reaction.subscribe ?? noChange, () => engine?.bridge.reaction.view ?? null, () => null);
  const shopView = useSyncExternalStore(engine?.bridge.bookshop.subscribe ?? noChange, () => engine?.bridge.bookshop.view ?? null, () => null);
  const entering = useRef(false);
  const prefs = usePrefs();
  const [bare, setBare] = useState(false);
  const say = useCallback((t: string) => {
    setNotices(queue => queue.includes(t) ? queue : [...queue.slice(0, 2), t]);
  }, []);
  useEffect(() => {
    if (!toast || menu || tray) return;
    const timer = setTimeout(() => setNotices(queue => queue.slice(1)), 3600);
    return () => clearTimeout(timer);
  }, [toast, menu, tray]);

  useEffect(() => {
    const unlock = () => audio.unlock();
    window.addEventListener("pointerdown", unlock);
    window.addEventListener("keydown", unlock);
    return () => { window.removeEventListener("pointerdown", unlock); window.removeEventListener("keydown", unlock); audio.dispose(); };
  }, []);

  useEffect(() => {
    let disposed = false;
    let game: { destroy(removeCanvas: boolean): void } | null = null;
    const saved = info.position ?? { x: 29.5 * 16, y: 33 * 16, dir: "down" as const };
    // Someone who left while seated comes back standing next to the bench, not inside it.
    const pos = { ...nearestFree(saved), dir: saved.dir };
    const b = new GameBridge(info.me, pos, roomAt(pos)?.id ?? "arrival");
    if (info.relationship) b.syncClock(info.relationship.serverNow, 0);
    bridge.current = b;
    let counter = 0;
    // Walking on closes what belonged to the last place. The very first report is only "you are here":
    // on a slow device it arrives after somebody has already opened something.
    b.onZone = (id) => { setZone({ id, n: ++counter }); if (counter > 1) { setMenu(false); setPanel(null); setExpanded(false); } };
    // --- cinema: names for the title card, the seat to go back to, and the partner's presses
    const cinemaNames = (other: string): [string, string] => (role === "host" ? [info.me.name, other] : [other, info.me.name]);
    b.cinema.names = cinemaNames(info.partner?.name ?? T.status.partner);
    b.cinema.resume = roomAt(saved)?.id === "cinema-in" ? ROOMS["cinema-in"].seats.find((s) => Math.hypot(s.x - saved.x, s.y - saved.y) < 3)?.id ?? null : null;
    let seen: CinemaView | null = null;
    const unsubscribe = b.cinema.subscribe(() => {
      const next = b.cinema.view!, prev = seen;
      seen = next;
      setShowing(next.show);
      if (!prev || next.rev <= prev.rev) return;
      const inside = b.local.zone === "cinema-in", who = b.partner?.name ?? T.status.partner;
      if (next.action === "idle") { if (inside) say(T.cinema.did.idle); }
      else if (next.by && next.by !== role) {
        const text = inside ? didText(who, next) : next.action === "start" ? T.cinema.elsewhere(who) : "";
        if (text) say(text);
      }
    });
    b.cinema.onReaction = (mine, emote) => { if (!mine) setReaction({ text: T.cinema.reaction(b.partner?.name ?? T.status.partner, EMOJI[emote] ?? "✨"), at: b.serverNow() }); };
    // --- reactions: what became of an invitation, told once and only while it is news
    let heard: number | null = null;
    const unfollow = b.reaction.subscribe(() => {
      const last = b.reaction.view?.last ?? null, before = heard;
      heard = last?.at ?? 0;
      if (before === null || !last || last.at <= before) return;
      const who = b.partner?.name ?? T.status.partner, mine = last.by === role;
      if (last.outcome === "declined" && mine) say(T.actions.later);
      else if (last.outcome === "expired" && mine) say(T.react.expired(who));
      else if (last.outcome === "cancelled" && !mine) say(T.react.calledOff(who));
      else if (last.outcome === "lost" && last.who !== role) say(T.react.lost(who));
    });
    b.onEmote = (mine, emote) => { if (!mine) setSadAt(emote === "sad" ? b.now() : 0); };
    b.onWorld = setWorld;
    b.onMidnight = (m) => midnight.current?.(m);
    const n = new NetClient(b, {
      onStatus: setStatus,
      onMessages: (m) => setLog((old) => [...old, ...m.filter((x) => !old.some((o) => o.id === x.id))].slice(-60)),
      onUnauthorized: () => onLogout(),
    });
    net.current = n;
    (async () => {
      // A saved library position is restored only after checking this server run's event.
      if (inGallery(pos)) {
        let allowed = false;
        try {
          const r = await gameRequest("/api/world/midnight", { cache: "no-store" });
          const state: MidnightState = await r.json();
          allowed = r.ok && state.eventAt !== null && state.serverNow >= state.eventAt;
        } catch { /* fail closed */ }
        if (!allowed) b.local = { ...GALLERY_DOOR, dir: "down", zone: "hill", moving: false, pose: "none" };
        b.galleryUnlocked = allowed;
      }
      // Canvas text needs its fonts before the first label is drawn.
      const fonts = Promise.all([document.fonts.load('10px "Jersey 15"'), document.fonts.load('600 8px "Nunito Variable"')]).catch(() => undefined);
      const [{ createGame }] = await Promise.all([import("@/game/createGame"), Promise.race([fonts, new Promise((r) => setTimeout(r, 1500))])]);
      if (disposed || !host.current) return;
      game = createGame(host.current, b);
      const running = game as import("phaser").Game;
      void import("@/m012/stage").then((m) => { if (!disposed) m.attachM012(running, b); });
      n.start();
      setEngine({ bridge: b, net: n });
    })();
    let last = "", linked = false, led = false;
    const poll = setInterval(() => {
      const next = JSON.stringify(b.hud);
      if (next !== last) { if (b.hud.linked && !linked) { say(T.actions.walking); if (!led) setTimeout(() => { if (b.hud.linked) say(T.react.lead); }, 3800); led = true; } linked = b.hud.linked; last = next; setHud(b.hud); }
      setPartnerHere(!!b.partner?.online);
      if (b.partner?.name) { setMate(b.partner.name); b.cinema.names = cinemaNames(b.partner.name); }
      setUnlocked(b.galleryUnlocked);
    }, 120);
    const age = setInterval(() => setClock(b.serverNow()), 1000);
    const params = new URLSearchParams(window.location.search), hour = params.get("hour");
    if (hour) b.hourOverride = Number(hour);
    // Automated tests compare two screens at the same instant. Nothing here that this player cannot see anyway.
    if (params.has("probe")) { b.probe = { at: 0, id: 0, kind: null, phase: "free", t: 0, me: [0, 0], mate: null }; (window as Window & { __swyProbe?: () => unknown }).__swyProbe = () => b.probe; }
    return () => {
      disposed = true;
      clearInterval(poll);
      clearInterval(age);
      unsubscribe();
      unfollow();
      n.stop();
      game?.destroy(true);
      bridge.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Dialogs pause movement and shortcuts for this player only.
  useEffect(() => { if (bridge.current) { bridge.current.uiOpen = !!panel || menu; if (panel || menu) bridge.current.joystick = { x: 0, y: 0 }; } }, [panel, menu]);
  // On a phone the reaction sheet covers the lower half: tell the camera how much.
  useEffect(() => { const el = tray ? document.getElementById("reactions") : null; if (bridge.current) bridge.current.sheet = el && el.offsetWidth > window.innerWidth * 0.8 ? el.offsetHeight : 0; }, [tray]);
  const zoneId = zone?.id ?? "arrival";

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMenu(false);
      const typing = ["INPUT", "TEXTAREA"].includes((document.activeElement?.tagName ?? "").toUpperCase());
      if (e.key === "Enter" && !typing && !bridge.current?.uiOpen && (document.activeElement?.tagName !== "BUTTON")) {
        e.preventDefault();
        chatInput.current?.focus();
      } else if (e.key === "Escape" && document.activeElement === chatInput.current) chatInput.current?.blur();
      else if (!typing && !e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey && !bridge.current?.uiOpen && /^[rynRYN1-8]$|^Escape$/.test(e.key)) {
        // R opens the reactions, 1–8 pick one; Y and N answer, also under the fireworks. Never the E key: a yes must be meant.
        if (e.key.toLowerCase() === "r") { e.preventDefault(); setTray((v) => !v); }
        else if (e.key === "Escape") setTray(false);
        else document.querySelector<HTMLButtonElement>(`[data-react-key="${e.key.toLowerCase()}"]`)?.click();
      }
      else if (e.key.toLowerCase() === "e" && !e.repeat && !typing && !bridge.current?.uiOpen && !bridge.current?.finaleOpen) {
        const main = document.querySelector<HTMLButtonElement>("[data-primary]:not(:disabled)");
        if (main) { e.preventDefault(); main.click(); }
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  function emote(key: string) {
    bridge.current?.scene?.localEmote(key);
    net.current?.sendEmote(key);
    setTray(false);
  }
  const sit = () => { if (bridge.current?.scene?.toggleSit() === "busy") say(T.actions.standFirst); };

  async function invite(kind: Kind) {
    setTray(false); setSadAt(0);
    const r = await net.current?.react({ type: "invite", kind });
    if (r && !r.ok) say(r.error ?? T.err.generic);
  }
  async function answer(accept: boolean) {
    if (!asked) return;
    setTray(false);
    const r = await net.current?.react({ type: "answer", id: asked.id, accept });
    if (r && !r.ok) say(r.error ?? T.err.generic);
  }
  const letGo = () => bridge.current?.reaction.leave();
  async function send(e: React.FormEvent) {
    e.preventDefault();
    const t = text.trim();
    if (!t) return;
    setText("");
    setIdeas(false);
    chatInput.current?.blur();
    bridge.current?.scene?.showBubble(true, t);
    try {
      const r = await gameRequest("/api/world/chat", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ text: t }) });
      if (!r.ok) throw new Error();
      net.current?.wake();
    } catch { setText(t); say(T.chat.fail); }
  }

  // A gentle word when the connection comes back, and when the other one arrives.
  const lost = useRef(false), there = useRef(false), arrivedAt = useRef(0), mountedAt = useRef(0);
  useEffect(() => { mountedAt.current = Date.now(); }, []);
  useEffect(() => {
    if (status === "reconnecting") lost.current = true;
    else if (status === "online" && lost.current) { lost.current = false; say(T.status.restored); }
  }, [status, say]);
  useEffect(() => {
    if (partnerHere && !there.current && Date.now() - arrivedAt.current > 120_000) {
      arrivedAt.current = Date.now();
      // Found them already here, or they walked in while you were: two different moments.
      say(Date.now() - mountedAt.current < 8000 ? T.reunion.waitingForYou(mate) : T.reunion[mateRole](mate));
      audio.play("heart");
    }
    there.current = partnerHere;
  }, [partnerHere, mate, mateRole, say]);

  async function enter(room: RoomId) {
    const b = bridge.current;
    if (!b?.scene || entering.current) return;
    if (room !== "gallery") return b.scene.enterRoom(room);
    if (!b.galleryUnlocked) return say(T.library.locked);
    entering.current = true;
    try {
      // A fresh authenticated server confirmation, never the animation or a client clock.
      const r = await gameRequest("/api/world/midnight", { cache: "no-store" });
      const s: MidnightState = await r.json();
      if (!r.ok || s.eventAt === null || s.serverNow < s.eventAt) return say(T.library.locked);
      if (b.hud.action?.kind === "enter" && b.hud.action.room === "gallery") b.scene.enterRoom("gallery");
    } catch { say(T.err.offline); }
    finally { entering.current = false; }
  }

  // Invitations come straight from the server's state, so a refresh or a second tab shows the same card.
  const ask = together?.ask && (!clock || clock - together.ask.at < INTERACT_TTL_MS) ? together.ask : null;
  const asked = ask && ask.by !== role ? ask : null, waiting = ask && ask.by === role ? ask : null;
  const nudge = sadAt > 0 && !ask && !hud.playing && !!clock && clock - sadAt < 12_000;
  const names = { [role]: info.me.name, [mateRole]: mate } as Record<Role, string>;
  const zoneInfo = zone ? T.zones[zone.id] : null;
  const act = { world, role, mate, names, bridge, net, say, now: clock };
  const a = hud.action;
  const visible = showLog ? log.slice(-14) : log.slice(-4).filter((m) => clock - m.at < 13_000);
  const inVista = zoneId === "vista", inLibrary = zoneId === "gallery", inCinema = zoneId === "cinema-in";
  // In the cinema the lines stay short and below the screen; expanded, the newest one rides the bar.
  const lines = inCinema ? visible.slice(showLog ? -4 : -2) : visible;
  const lastLine = log.length && clock - log[log.length - 1].at < 13_000 ? log[log.length - 1] : null;
  const ticker = reaction.text && clock - reaction.at < 6000 ? reaction.text : lastLine ? `${lastLine.mine ? info.me.name : mate}: ${lastLine.text}` : "";
  const canSitHere = inVista && hud.canSit;
  let context: React.ReactNode = null;
  if (a) {
    if (a.kind === "enter" && a.room !== "gallery") context = <Go touch={touch} icon={a.room === "vista" ? "moon" : a.room === "cinema-in" ? "film" : "door"} label={a.room === "cafe-in" ? T.cafe.enter : a.room === "home-in" ? T.home.enter : a.room === "cinema-in" ? T.cinema.enter : T.vista.enter} onClick={() => void enter(a.room)} />;
    else if (a.kind === "exit" && a.room !== "gallery") context = <Go touch={touch} icon="door" label={a.room === "vista" ? T.vista.exit : T.cafe.exit} onClick={() => bridge.current?.scene?.leaveRoom(a.room)} />;
    else if (a.kind === "spot") {
      if (a.id === "station-a" || a.id === "station-b") context = <CafeStation {...act} side={a.id === "station-a" ? "a" : "b"} touch={touch} />;
      else if (a.id === "deck") context = <Go touch={touch} icon="cards" label={T.cafe.deck} onClick={() => { audio.play("page"); setPanel("deck"); }} />;
      else if (a.id === "tree") context = <Garden {...act} touch={touch} />;
      else if (a.id === "decor") context = <Go touch={touch} icon="gift" label={T.home.decor} onClick={() => setPanel("decor")} />;
      else if (a.id === "fire") context = <Fire {...act} touch={touch} />;
      else if (a.id === "vase") context = <Go touch={touch} icon="flower" label={T.home.vase} onClick={() => say(T.home.vaseText(act.world.flowers.n))} />;
      else if (a.id === "films") context = <Go touch={touch} icon="film" label={T.cinema.films} onClick={() => setPanel("films")} />;
      else if (a.id === "popcorn") context = <Go touch={touch} icon="popcorn" label={T.cinema.popcorn} onClick={() => { emote("popcorn"); say(T.cinema.popcornSay); }} />;
      else if (a.id === "book") context = <Go touch={touch} icon="journal" label={T.library.book} onClick={() => { audio.play("page"); setPanel("book"); }} />;
    }
  }
  if (inVista && !context) {
    context = hud.star && hud.star !== wished ? (
      <div className="flex flex-col items-center gap-1"><p className="chip rise px-3 py-1 text-sm">{T.vista.star}</p><Go touch={touch} icon="star" label={T.vista.wish} onClick={() => { setWished(hud.star); say(T.vista.wished); emote("sparkle"); }} /></div>
    ) : canSitHere ? <Go touch={touch} icon="sit" label={T.vista.sit} onClick={sit} /> : hud.sitting ? <p className="chip rise px-3 py-1 text-sm">{hud.bothSitting ? T.vista.both : T.vista.alone}</p> : null;
  }
  // The castle bookshop & stationery store (with preserved memory gallery frames & island book).
  const libraryDoor = a?.kind === "enter" && a.room === "gallery";
  if (libraryDoor) {
    context = (
      <Dock title={T.bookshop.title} label={T.library.controls} icon="key" gold>
        {!unlocked ? <p role="status">{T.library.locked}</p> : <Go touch={touch} icon="key" label={T.library.enter} onClick={() => void enter("gallery")} />}
      </Dock>
    );
  } else if (inLibrary) {
    const frame = a?.kind === "spot" && FRAMES.includes(a.id) ? (a.id as FrameId) : null;
    const spotId = a?.kind === "spot" ? a.id : null;
    if (a?.kind === "exit") {
      context = <Go touch={touch} icon="door" label={T.library.exit} onClick={() => bridge.current?.scene?.leaveRoom("gallery")} />;
    } else if (frame) {
      context = (
        <Dock title={T.library.frames[frame]} label={T.library.controls} icon="heart" gold>
          <Go touch={touch} icon="heart" label={T.library.open(T.library.frames[frame])} onClick={() => { audio.play("page"); setPanel(frame); }} />
          <p className="text-xs text-[#ffeedd]/75">{T.library.own}</p>
        </Dock>
      );
    } else if (spotId === "book") {
      context = <Go touch={touch} icon="journal" label={T.library.book} onClick={() => { audio.play("page"); setPanel("book"); }} />;
    } else if (spotId === "maram-note") {
      context = <Go touch={touch} icon="note" label={T.bookshop.noteOpen} onClick={() => { audio.play("heart"); void net.current?.bookshop({ type: "open_note" }); setPanel("maram-note"); }} />;
    } else if (spotId === "upgrades") {
      context = <Go touch={touch} icon="upgrade" label={T.bookshop.upgradesOpen} onClick={() => { audio.play("page"); setPanel("upgrades"); }} />;
    } else if (spotId === "shop-cat") {
      context = <CatDock net={net} say={say} touch={touch} />;
    } else if (shopView && (spotId === "shelf-novel" || spotId === "shelf-poetry" || spotId === "shelf-journal" || spotId === "stationery")) {
      context = <ShelfDock spot={spotId} view={shopView} role={role} net={net} say={say} touch={touch} />;
    } else if (shopView && spotId === "wrap-desk") {
      context = <WrapDeskDock view={shopView} role={role} net={net} say={say} touch={touch} />;
    } else if (shopView && spotId === "register-drop") {
      context = <DropCounterDock view={shopView} role={role} net={net} say={say} touch={touch} />;
    } else if (shopView && spotId === "register") {
      context = <RegisterDock view={shopView} net={net} say={say} touch={touch} />;
    }
  }

  if (hud.playing) context = <NowPlaying kind={hud.playing} onStop={letGo} />;

  return (
    <DialogNotice.Provider value={toast}>
    <div ref={viewport} className={`game-shell fixed inset-0 overflow-hidden bg-[#14122a] ${inCinema ? "in-cinema" : ""}`} data-expanded={expanded || undefined} data-bare={bare || undefined}>
      <div ref={host} className="absolute inset-0" />
      {engine && <M012 bridge={engine.bridge} net={engine.net} role={role} names={names} say={say} hidden={bare || !!panel || inCinema || tray || menu || !!hud.playing} />}
      {inCinema && engine && (
        <Cinema bridge={engine.bridge} net={engine.net} mate={mate} slot={slot} covered={!!panel || menu || !!ask || tray} expanded={expanded} onExpand={setExpanded}
          onFilms={() => setPanel("films")} say={say} ticker={ticker} />
      )}

      {(menu || tray) && <div className="absolute inset-0 z-30 touch-none bg-[#0a0d2a]/40" onClick={() => { setMenu(false); setTray(false); }} />}
      {/* top bar */}
      <div className="hud-top pointer-events-none absolute inset-x-0 top-0 z-20 flex items-start justify-between gap-3 p-2 pt-[max(0.5rem,env(safe-area-inset-top))]">
        <div className="min-w-0">
          {zoneInfo && !expanded && !(inCinema && showing) && !inLibrary && <div key={zone!.n} className={`zone-banner panel px-3 py-1.5 ${inCinema ? "mt-10" : ""}`}><p className="pixel-font text-base leading-tight text-[#ffe0a0]">{zoneInfo.name}</p><p lang="aeb-Latn" className="text-xs text-[#ffeedd]/85">{zoneInfo.blurb}</p></div>}
        </div>
        {inLibrary && shopView && (
          <button className="btn btn-sm pointer-events-auto" onClick={() => setPanel("shop")} aria-haspopup="dialog"><span className="grid gap-0.5 text-sm"><span>{T.bookshop.title}</span><span className="text-xs text-amber-200">{formatDT(shopView.cash)}</span></span></button>
        )}
        <div className="pointer-events-auto relative flex shrink-0 items-center gap-1">
          <div className="chip flex min-h-9 items-center gap-2 px-2.5 text-xs font-bold" role="status">
            <span className={`h-2 w-2 ${status === "reconnecting" ? "bg-[#ffd27a]" : partnerHere ? "bg-[#7ee0a0]" : "bg-[#8d88a8]"}`} />
            {status === "reconnecting" ? T.status.reconnecting : partnerHere ? T.status.here(mate) : T.status.waiting(mate)}
          </div>
          <button className="btn btn-icon" aria-label={T.menu.label} aria-expanded={menu} onClick={() => setMenu((v) => !v)}><Icon name="menu" size={18} /></button>
          {menu && (
            <nav className="panel rise absolute right-0 top-13 w-60 py-1">
              {info.relationship && <Item icon="heart" label={T.relationship.title} onClick={() => { setMenu(false); setPanel("relationship"); }} />}
              <Item icon="journal" label={T.menu.journal} onClick={() => { setMenu(false); setPanel("journal"); }} />
              {role === "host" && !unlocked && <Item icon="gift" label={T.menu.surprise} onClick={() => { setMenu(false); setPanel("surprise"); }} />}
              <Item icon="chat" label={showLog ? T.menu.chatOff : T.menu.chatOn} onClick={() => { setMenu(false); setShowLog((v) => !v); }} />
              <Item icon="music" label={sound.music ? T.menu.musicOff : T.menu.musicOn} onClick={() => { audio.setMusic(!audio.music); setSound({ music: audio.music, sfx: audio.sfxOn }); }} />
              <Item icon={sound.sfx ? "mute" : "sound"} label={sound.sfx ? T.menu.sfxOff : T.menu.sfxOn} onClick={() => { audio.setSfx(!audio.sfxOn); setSound({ music: audio.music, sfx: audio.sfxOn }); }} />
              <Item icon="star" label={T.menu.hide} onClick={() => { setMenu(false); setTray(false); setBare(true); }} />
              <Item icon="idea" label={T.comfort.title} onClick={() => { setMenu(false); setPanel("comfort"); }} />
              <Item icon="look" label={T.menu.look} onClick={() => { setMenu(false); onEditLook(); }} />
              <Item icon="door" label={T.menu.leave} onClick={onLogout} />
            </nav>
          )}
        </div>
      </div>

      {panel === "shop" && shopView && (
        <Modal title={T.shopTitle} onClose={() => setPanel(null)}>
          <BookshopHud view={shopView} role={role} net={net} say={say} onOpenUpgrades={() => setPanel("upgrades")} />
        </Modal>
      )}
      {toast && !panel && !inCinema && <div role="status" className="game-toast panel rise pointer-events-none absolute left-1/2 top-[11.5rem] z-50 w-max max-w-[88vw] -translate-x-1/2 px-4 py-2 text-center text-sm font-bold">{toast}</div>}

      {/* reactions: somebody asks, I am waiting, or the other one looks sad */}
      {asked ? <AskCard key={asked.id} ask={asked} mate={mate} mateRole={mateRole} now={clock || asked.at} touch={touch} onAnswer={(yes) => void answer(yes)} />
        : waiting ? <WaitCard key={waiting.id} ask={waiting} mate={mate} now={clock || waiting.at} onCancel={() => void net.current?.react({ type: "cancel", id: waiting.id })} />
        : nudge && <SadNudge mate={mate} mateRole={mateRole} near={hud.near} onComfort={() => void invite("comfort")} onClose={() => setSadAt(0)} />}
      {tray && <ReactionTray mate={mate} near={hud.near} here={partnerHere} touch={touch} onInvite={(k) => void invite(k)} onSolo={emote} onFar={() => say(partnerHere ? T.react.walk(mate) : T.react.away(mate))} onClose={() => setTray(false)} />}

      {/* bottom: context, joystick, actions, chat */}
      <div className="hud-bottom pointer-events-none absolute inset-x-0 bottom-0 z-20 flex flex-col gap-1.5 p-2 pb-[max(0.5rem,env(safe-area-inset-bottom))]">
        <div className="hud-context flex justify-center">{context}</div>
        {inCinema && toast && !panel && <div role="status" className="hud-toast chip rise mx-auto max-w-[88vw] px-3 py-1 text-center text-sm font-bold">{toast}</div>}
        {lines.length > 0 && !expanded && (
          <div className="hud-log w-[min(78vw,21rem)] space-y-1" aria-live="polite">
            {lines.map((m) => <p key={m.id} className="chip w-fit max-w-full break-words px-2.5 py-1 text-sm"><b className={m.mine ? "text-[#ffb0cf]" : "text-[#ffe0a0]"}>{m.mine ? info.me.name : mate}</b> {m.text}</p>)}
          </div>
        )}
        {inCinema && <div ref={setSlot} className="cine-slot flex justify-center" />}
        <div className="hud-row flex items-end justify-between gap-2">
          <div className="hud-joystick pointer-events-auto">{touch && <Joystick onMove={(x, y) => bridge.current && (bridge.current.joystick = { x, y })} />}</div>
          <div className="pointer-events-auto relative z-10 flex flex-col items-end gap-1">
            {hud.linked && <button className="btn btn-gold" onClick={letGo}><Icon name="release" />{T.actions.release}</button>}
            <div className="flex">
              <button className={`btn !min-h-11 ${tray ? "btn-on" : hud.near ? "btn-primary react-near" : ""}`} aria-label={T.react.open} aria-expanded={tray} aria-controls="reactions" onClick={() => setTray((v) => !v)}><Icon name="react" size={24} /><span className="hidden lg:inline">{T.react.open}</span></button>
              <button className={`btn !min-h-11 ${hud.sitting ? "btn-on" : ""}`} disabled={!!hud.playing} onClick={sit}><Icon name={hud.sitting ? "stand" : "sit"} size={22} />{hud.sitting ? T.actions.stand : T.actions.sit}</button>
            </div>
          </div>
        </div>
        {ideas && <div className="hud-ideas pointer-events-auto flex max-w-md flex-wrap">{T.chat.quick[role].map((q) => <button key={q} type="button" className="btn btn-sm" onClick={() => { setText(q); setIdeas(false); chatInput.current?.focus(); }}>{q}</button>)}</div>}
        <form onSubmit={send} className="hud-chat pointer-events-auto flex w-full max-w-[22rem] items-center">
          <button type="button" className={`btn btn-icon ${ideas ? "btn-on" : ""}`} aria-label={T.chat.ideas} aria-expanded={ideas} onClick={() => setIdeas((v) => !v)}><Icon name="idea" size={20} /></button>
          <input ref={chatInput} className="input min-w-0 !py-2.5" placeholder={touch ? T.chat.phTouch : T.chat.ph} value={text} maxLength={240} onChange={(e) => setText(e.target.value)} />
          <button className="btn btn-icon" aria-label={T.chat.send}><Icon name="send" size={20} /></button>
        </form>
      </div>

      {bare && <button className="btn btn-sm absolute right-2 top-[max(0.5rem,env(safe-area-inset-top))] z-30 !min-h-11 opacity-70" onClick={() => setBare(false)}>{T.menu.show}</button>}
      {panel === "comfort" && <ComfortSettings onClose={() => setPanel(null)} />}
      {(status === "paused" || status === "elsewhere") && <Away kind={status} onBack={() => { if (status === "elsewhere") net.current?.takeOver(); }} />}
      <Midnight role={role} names={names} zone={zoneId} bridge={bridge} source={midnight} quiet={inCinema && showing} hide={inLibrary} onSoon={inCinema ? say : undefined} onLastMinute={say} />
      {panel === "relationship" && info.relationship && <Relationship startDate={info.relationship.startDate} now={clock || info.relationship.serverNow} names={[names.host, names.guest]} sample={info.relationship.sample} onClose={() => setPanel(null)} />}
      {panel === "journal" && <Journal onClose={() => setPanel(null)} />}
      {panel === "surprise" && <Surprise mate={mate} onClose={() => setPanel(null)} />}
      {panel === "deck" && <Deck {...act} onClose={() => setPanel(null)} />}
      {panel === "decor" && <Decor {...act} onClose={() => setPanel(null)} />}
      {panel === "book" && <Book world={world} extra={shopView ? <BookshopLedgerSection view={shopView} /> : undefined} onClose={() => setPanel(null)} />}
      {panel === "upgrades" && shopView && <UpgradesModal view={shopView} net={net} say={say} onClose={() => setPanel(null)} />}
      {panel === "maram-note" && <MaramNoteModal onClose={() => setPanel(null)} />}
      {panel === "films" && engine && <FilmPicker bridge={engine.bridge} net={engine.net} names={names} say={say} onClose={() => setPanel(null)} />}
      {panel && FRAMES.includes(panel) && <FrameCard id={panel as FrameId} onClose={() => setPanel(null)} />}
    </div>
    </DialogNotice.Provider>
  );
}
