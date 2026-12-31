"use client";
/** The small menu by the bed. Everything it does goes through the Director. */
import { useEffect, useState, useSyncExternalStore } from "react";
import type { GameBridge } from "@/game/bridge";
import { roomAt } from "@/game/rooms";
import { ASK_TTL_MS, BREW_MS, otherRole, type ActKind } from "../bedroom/state";
import { ASK_LINE, LABEL } from "../bedroom/words";
import css from "./darna.module.css";
import type { Director, Wish } from "./director";
import type { BedStage } from "./stage";

/** On a narrow screen the strip sits above the game's own action button (fire, vase, door), never on it. */
const RAISED = { bottom: "calc(16.5rem + env(safe-area-inset-bottom))" };
const MORE: ActKind[] = ["forehead", "hands", "pillowtalk", "pillowfight", "hair", "goodnight", "morning", "private"];

export default function Menu({ stage, director, bridge }: { stage: BedStage; director: Director; bridge: GameBridge }) {
  const view = useSyncExternalStore(stage.subscribe, () => stage.view, () => stage.view);
  useSyncExternalStore(director.subscribe, () => director.version, () => 0);
  const [more, setMore] = useState(false);
  const [, setTick] = useState(0);
  const [toast, setToast] = useState("");

  // Countdowns, brewing and panels that open elsewhere: a slow local clock, no requests.
  useEffect(() => {
    if (!view.inHome) return;
    const i = setInterval(() => setTick((n) => n + 1), 300);
    return () => clearInterval(i);
  }, [view.inHome]);
  const n = director.toast.n;
  useEffect(() => {
    if (!n) return;
    setToast(director.toast.text);
    const i = setTimeout(() => setToast(""), 3200);
    return () => clearTimeout(i);
  }, [n, director]);
  useEffect(() => {
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") setMore(false); };
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  }, []);

  if (!view.inHome || bridge.uiOpen || bridge.finaleOpen || ("hold" in bridge && bridge.hold === true)) return null;
  const role = director.role, them = otherRole(role), s = director.state, now = director.serverNow();
  const mate = bridge.partner?.name ?? director.snap?.people[them].name ?? "your partner";
  const inBed = director.inBed, walking = !!director.walk;
  const me = s?.p[role];
  const ask = s?.ask && now - s.ask.at < ASK_TTL_MS ? s.ask : null;
  const act = s?.act && now < s.act.until ? s.act : null;
  const tray = s?.tray ?? null;
  const mateThere = !!bridge.partner?.online && roomAt(bridge.partner)?.id === "home-in";
  const together = director.partnerReady || mateThere;
  // Away from the bed only the two ways in; next to it (or on it) everything.
  const close = view.near || inBed || walking;
  const go = (w: Wish, close = true) => { if (close) setMore(false); void director.press(w); };
  const touch = typeof window !== "undefined" && window.matchMedia("(pointer: coarse)").matches;

  const button = (label: string, onClick: () => void, o: { id?: string; on?: boolean; primary?: boolean; disabled?: boolean; main?: boolean } = {}) => (
    <button key={label} type="button" data-testid={o.id} data-primary={o.main ? "" : undefined} disabled={o.disabled}
      className={`btn btn-sm !min-h-11 ${o.primary ? "btn-primary" : o.on ? "btn-on" : ""}`} onClick={(e) => { e.currentTarget.blur(); onClick(); }}>{label}</button>
  );
  const shared = (kind: ActKind, label = LABEL[kind]) => button(label, () => go({ t: "ask", kind }), { id: `bed-${kind}`, disabled: !together || !!ask || act?.kind === kind, on: act?.kind === kind });

  // Beside the room if it fits there, otherwise a strip above the controls.
  const space = view.room ? window.innerWidth - view.room.r : 0;
  const side = space >= 130;
  const place = side ? { left: view.room!.r + 8, top: Math.max(72, view.room!.t + 8), width: Math.min(200, space - 14) } : undefined;

  return (
    <div className={css.layer}>
      <div className={`${css.menu} ${side ? css.side : css.sheet}`} style={place ?? (bridge.hud.action ? RAISED : undefined)} data-testid="bed-menu" aria-label="Bed actions">
        {director.snap?.offline && <p className={css.title} role="status">Reconnecting…</p>}
        {walking ? <>
          <p className={css.title} role="status">Walking over…</p>
          {button("Cancel", () => director.cancelWalk(), { id: "bed-cancel-walk" })}
        </> : <>
          {act && inBed && button(`Stop ${LABEL[act.kind].toLowerCase()}`, () => go({ t: "stop" }), { id: "bed-stop", primary: true })}
          {!inBed && <>
            {button("Lie down", () => go({ t: "lie" }), { id: "bed-lie", primary: true, main: view.near })}
            {button("Sit on bed", () => go({ t: "sit" }), { id: "bed-sit" })}
          </>}
          {inBed && me?.asleep && button("Wake up", () => go({ t: "wakeUp" }), { id: "bed-wakeup", primary: true })}
          {inBed && !me?.asleep && <>{shared("cuddle")}{shared("kiss")}{shared("hug")}</>}
          {inBed && button(me?.place === "sit" ? "Lie back" : "Sit up", () => go({ t: me?.place === "sit" ? "lie" : "sit" }), { id: "bed-posture" })}
          {inBed && button("Get up", () => go({ t: "up" }), { id: "bed-up", main: true })}
          {tray?.by === role && button(now - tray.at < BREW_MS ? "Preparing…" : `Serve ${tray.item}`, () => go({ t: "ask", kind: "breakfast" }), { id: "bed-serve", primary: true, disabled: now - tray.at < BREW_MS || !together || !!ask })}
          {close && button(more ? "Less" : "More…", () => setMore((v) => !v), { id: "bed-more", on: more })}
          {close && more && <>
            {!together && <p className={css.title}>Shared moments need {mate} in Darna.</p>}
            {!inBed && <>{shared("cuddle")}{shared("kiss")}{shared("hug")}</>}
            {MORE.map((k) => shared(k))}
            {s?.p[them].asleep && shared("wake")}
            {button("Sleep", () => go({ t: "sleep" }), { id: "bed-sleep", disabled: !!me?.asleep && inBed })}
            {!tray && button("Make coffee", () => go({ t: "brew", item: "coffee" }), { id: "bed-coffee", disabled: !!act })}
            {!tray && button("Make breakfast", () => go({ t: "brew", item: "breakfast" }), { id: "bed-breakfast", disabled: !!act })}
            {button(`Lights: ${["warm", "dim", "off"][s?.lights ?? 0]}`, () => go({ t: "lights" }, false), { id: "bed-lights" })}
            {button(s && !s.curtains ? "Open curtains" : "Close curtains", () => go({ t: "curtains" }, false), { id: "bed-curtains" })}
            {button(s?.rain ? "Stop rain" : "Rain", () => go({ t: "rain" }, false), { id: "bed-rain" })}
          </>}
        </>}
      </div>
      {ask && ask.by !== role && (
        <div className={css.card} role="alertdialog" data-testid="bed-ask">
          <p>{mate}: “{ASK_LINE[ask.kind](role)}” <span>({LABEL[ask.kind]})</span></p>
          <div>
            <button type="button" className="btn btn-primary !min-h-11" data-testid="bed-accept" data-react-key="y" disabled={walking} onClick={() => go({ t: "accept", id: ask.id })}>{walking ? "Coming…" : touch ? "Yes" : "Yes (Y)"}</button>
            <button type="button" className="btn !min-h-11" data-testid="bed-decline" data-react-key="n" onClick={() => { director.cancelWalk(); go({ t: "decline", id: ask.id }); }}>{touch ? "Not now" : "Not now (N)"}</button>
          </div>
        </div>
      )}
      {ask && ask.by === role && (
        <div className={css.card} role="status" data-testid="bed-waiting">
          <p>Waiting for {mate}… ({LABEL[ask.kind]})</p>
          <div><button type="button" className="btn btn-sm !min-h-11" data-testid="bed-cancel" onClick={() => go({ t: "cancel", id: ask.id })}>Cancel</button></div>
        </div>
      )}
      {toast && <p className={css.toast} role="status">{toast}</p>}
    </div>
  );
}
