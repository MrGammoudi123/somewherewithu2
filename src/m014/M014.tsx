"use client";
/** M014 interface: the nearby chip, the sheets and night scenes, and the sky over the finale. */
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import type { GameBridge } from "@/game/bridge";
import { frame014, hold, m014, scene014, type Near } from "./link";
import { Constellation, FinaleSky, Island } from "./Night";
import { FlowerPlay, GiftBox, Journal, Letters, Prepare } from "./Panels";
import { finaleBell, lullaby } from "./sound";
import { revealed, type FlowerId, type GiftId, type Role } from "./state";
import css from "./m014.module.css";

type Open = { kind: "flower"; id: FlowerId } | { kind: "gift"; id: GiftId } | { kind: "journal" | "stars" | "island" | "letters" | "prepare" } | null;
const CHIP = { flower: "✿ Open the flower", gift: "🎁 A gift", summit: "✦ Our constellation", boat: "⛵ Sail to our island", teddy: "♫ Hug the teddy" } as const;

export default function M014({ bridge, role, names, hidden, slot }: { bridge: GameBridge; role: Role; names: Record<Role, string>; hidden: boolean; slot: HTMLElement | null }) {
  const view = useSyncExternalStore(m014.subscribe(bridge), () => m014.get(bridge), () => null);
  const [near, setNear] = useState<Near>(null);
  const [open, setOpen] = useState<Open>(null);
  const [finale, setFinale] = useState(false);
  const [shown, setShown] = useState(false);
  const [mail, setMail] = useState(false);
  const unmail = useCallback(() => setMail(false), []);
  const show = useRef({ start: 0, phase: "" });
  const seen = useRef({ zone: "", asked: 0, refreshed: 0 });

  useEffect(() => {
    void m014.load(bridge);
    const back = () => { if (!document.hidden) void m014.load(bridge); };
    document.addEventListener("visibilitychange", back);
    window.addEventListener("online", back);
    return () => { document.removeEventListener("visibilitychange", back); window.removeEventListener("online", back); };
  }, [bridge]);

  useEffect(() => {
    const t = setInterval(() => {
      const n = scene014.near.get(bridge) ?? null;
      setNear((o) => (o?.kind === n?.kind && o?.id === n?.id ? o : n));
      setShown(revealed(m014.get(bridge), bridge.serverNow()));
      const v = m014.get(bridge), now = performance.now(), zone = bridge.local.zone;
      // Refresh on arriving somewhere, when the sky has just opened, and (only while both stand in
      // the garden) now and then, so a flower one opens blooms for the other too.
      const due = !!v && !v.open && v.eventAt !== null && bridge.serverNow() >= v.eventAt;
      const rehearsalStarted = !!v && v.eventAt === null && bridge.midnight.nightfall;
      const shared = zone === "garden" && bridge.partner?.online && bridge.partner.zone === "garden" && v?.open;
      const wait = due || rehearsalStarted ? 1500 : shared ? 7000 : Infinity;
      if (zone !== seen.current.zone || now - seen.current.asked > wait) {
        seen.current = { ...seen.current, zone, asked: now };
        if (!document.hidden) void m014.load(bridge);
      }
      // The finale belongs to the existing component; we only watch which part it is showing.
      const phase = document.querySelector("section[data-phase]")?.getAttribute("data-phase") ?? "";
      if (phase !== show.current.phase) {
        const starting = (phase === "quiet" || phase === "fireworks") && (show.current.phase === "" || show.current.phase === "memory");
        if (starting) {
          const live = v?.eventAt ? bridge.serverNow() - v.eventAt : Infinity;
          show.current.start = now - (phase === "fireworks" ? (live < 16_000 ? live : 1500) : 0);
          finaleBell();
        }
        show.current.phase = phase;
        setFinale(phase === "quiet" || phase === "fireworks");
      }
    }, 200);
    return () => clearInterval(t);
  }, [bridge]);

  useEffect(() => {
    const v = view;
    frame014.on = !!(role === "guest" ? v?.me : v?.mate)?.gifts.frame;
  }, [view, role]);

  // While a sheet is open the avatar stands still, as with every other panel in the game.
  const busy = open !== null;
  useEffect(() => {
    if (!busy) return;
    hold(bridge, true);
    return () => hold(bridge, false);
  }, [bridge, busy]);
  const close = useCallback(() => { setOpen(null); setMail(false); }, []);
  const elapsed = useCallback(() => performance.now() - show.current.start, []);

  const touch = () => {
    if (!near) return;
    if (near.kind === "teddy") return lullaby();
    void m014.load(bridge);
    if (near.kind === "flower") setOpen({ kind: "flower", id: near.id as FlowerId });
    else if (near.kind === "gift") setOpen({ kind: "gift", id: near.id as GiftId });
    else setOpen({ kind: near.kind === "summit" ? "stars" : "island" });
  };
  const looks = { host: role === "host" ? bridge.me.appearance : bridge.partner?.appearance ?? null, guest: role === "guest" ? bridge.me.appearance : bridge.partner?.appearance ?? null };

  return (
    <>
      {slot && !hidden && !open && createPortal(
        <>
          {(role === "host" || shown) && <button className={css.chip} aria-label="Our night" title="Our night" onClick={() => { void m014.load(bridge); setOpen({ kind: "journal" }); }}>✦</button>}
          {near && shown && <button className={css.chip} data-m014-near={near.id} onClick={touch}>{CHIP[near.kind]}</button>}
        </>, slot)}
      {finale && <FinaleSky elapsed={elapsed} names={[names.host, names.guest]} />}
      {!finale && view && open && (
        open.kind === "journal" ? <Journal view={view} role={role} owner={bridge} onClose={close} go={setOpen} />
          : open.kind === "prepare" ? (role === "host" ? <Prepare view={view} owner={bridge} onClose={close} /> : null)
            : !view.open ? null
              : open.kind === "flower" ? <FlowerPlay key={open.id} id={open.id} view={view} owner={bridge} onClose={close} />
                : open.kind === "gift" ? <GiftBox key={open.id} id={open.id} view={view} role={role} owner={bridge} onClose={close} />
                  : open.kind === "stars" ? <Constellation view={view} owner={bridge} onClose={close} />
                    : open.kind === "letters" ? <Letters view={view} owner={bridge} onClose={close} />
                      : <Island view={view} owner={bridge} role={role} names={names} looks={looks} onClose={close} onLetters={() => setMail(true)} />
      )}
      {/* The mailbox opens over the island, so reading a letter never sends you back to the pier. */}
      {!finale && view?.open && mail && open?.kind === "island" && <Letters view={view} owner={bridge} onClose={unmail} />}
    </>
  );
}
