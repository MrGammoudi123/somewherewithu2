"use client";
import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import type { GameBridge } from "@/game/bridge";
import Bedroom from "./bedroom/Bedroom";
import type { BedroomLink, Reply } from "./bedroom/link";
import type { Role } from "./bedroom/state";
import css from "./dock.module.css";

const OPEN = "swy-m010-open";
export type Where = { home: boolean; bed: boolean };
export type DockStore = {
  get: () => Where;
  subscribe: (f: () => void) => () => void;
};

/** The way into the bedroom from Darna: a button by the bed, and a note when the other one is already there. */
export default function Dock({ store, bridge, makeLink, demo, pause }: {
  store: DockStore;
  bridge: GameBridge;
  makeLink: () => BedroomLink;
  demo: boolean;
  /** Stops and restarts the island's drawing while the bedroom covers it. */
  pause: (on: boolean) => void;
}) {
  const where = useSyncExternalStore(store.subscribe, store.get, store.get);
  const [link, setLink] = useState<BedroomLink | null>(null);
  const [waiting, setWaiting] = useState("");
  const open = () => { if (!demo) sessionStorage.setItem(OPEN, "1"); setLink(makeLink()); };
  const close = useCallback(() => { sessionStorage.removeItem(OPEN); setLink(null); }, []);

  // A refresh while resting goes straight back to bed.
  useEffect(() => {
    if (demo || !sessionStorage.getItem(OPEN)) return;
    const i = setTimeout(() => setLink(makeLink()), 0);
    return () => clearTimeout(i);
  }, [demo, makeLink]);

  // Only while standing in Darna: one small read now and then. Nowhere else does this add any traffic.
  useEffect(() => {
    if (!where.home || link || demo) return;
    let stop = false;
    const look = async () => {
      if (document.visibilityState !== "visible") return;
      try {
        const r = await fetch("/api/m010/bedroom", { cache: "no-store" });
        if (!r.ok) return;
        const d = (await r.json()) as Reply;
        const them: Role = d.role === "host" ? "guest" : "host";
        if (!stop) setWaiting(d.state.p[them].place !== "out" ? (d.people?.[them]?.name ?? "Your partner") : "");
      } catch { /* offline: the button still works once back */ }
    };
    void look();
    const i = setInterval(look, 8000);
    return () => { stop = true; clearInterval(i); setWaiting(""); };
  }, [where.home, link, demo]);

  useEffect(() => {
    if (!link) return;
    pause(true);
    // Scheduled events always win: if midnight starts while resting, step out to see it.
    const began = bridge.midnight.celebration, fell = bridge.midnight.nightfall;
    const watch = setInterval(() => { if ((!began && bridge.midnight.celebration) || (!fell && bridge.midnight.nightfall)) close(); }, 1000);
    // Keys typed here must not walk the character or trigger island shortcuts underneath.
    const keys = (e: KeyboardEvent) => {
      e.stopPropagation();
      if (e.key === "Escape" && e.type === "keydown") close();
    };
    window.addEventListener("keydown", keys, true);
    return () => {
      clearInterval(watch);
      window.removeEventListener("keydown", keys, true);
      pause(false);
    };
  }, [link, bridge, pause, close]);

  if (link) return <Bedroom link={link} onClose={close} />;
  if (!where.home) return null;
  return (
    <div className={css.dock}>
      <button type="button" data-testid="open-bedroom" onClick={open}>
        {where.bed ? "Lie down together" : "Bedroom"}
        {waiting ? <small>{waiting} is in there</small> : null}
      </button>
    </div>
  );
}
