"use client";
import { gameRequest } from "@/lib/game-request";
import { useEffect, useRef, useState } from "react";
import type { GameBridge } from "@/game/bridge";
import { audio } from "@/game/audio";
import type { NetClient } from "@/game/net";
import { T } from "@/i18n/tn";
import { HOME_SLOTS, other, pointsToNext, RECIPES, STAGES, TASK_STEPS, TOGETHER_MS, treeStage, tunisDay, type Act, type Recipe, type Role, type WorldView } from "@/lib/activities";
import Icon from "./Icon";
import Modal from "./Modal";

export type ActivityProps = {
  world: WorldView;
  role: Role;
  mate: string; // partner's display name
  names: Record<Role, string>;
  bridge: React.RefObject<GameBridge | null>;
  net: React.RefObject<NetClient | null>;
  say: (t: string) => void;
  now: number; // server clock, refreshed about once per second
};
/** Sends one intention at a time; repeated clicks while waiting are ignored. */
function useAct({ net, say }: Pick<ActivityProps, "net" | "say">) {
  const busyRef = useRef(false);
  const [busy, setBusy] = useState(false);
  async function run(a: Act, okText?: (event?: string) => string | undefined) {
    if (busyRef.current || !net.current) return false;
    busyRef.current = true;
    setBusy(true);
    const r = await net.current.act(a);
    busyRef.current = false;
    setBusy(false);
    const t = r.ok ? okText?.(r.event) : r.error;
    if (t) say(t);
    return r.ok;
  }
  return { busy, run };
}

/** Small card docked above the controls. The primary button also answers to the E key. */
export function Dock({ title, label, icon, children, gold }: { title: string; label?: string; icon?: React.ComponentProps<typeof Icon>["name"]; children: React.ReactNode; gold?: boolean }) {
  return (
    <section aria-label={label ?? title} className={`panel rise pointer-events-auto w-[min(92vw,21rem)] px-3 py-2.5 text-center text-sm ${gold ? "panel-gold" : ""}`}>
      <h2 className="pixel-font flex items-center justify-center gap-2 text-base font-semibold text-[#ffe0a0]">{icon && <Icon name={icon} />}{title}</h2>
      <div className="mt-1">{children}</div>
    </section>
  );
}
export const KeyHint = ({ touch }: { touch: boolean }) => (touch ? null : <kbd aria-hidden="true" className="ml-1 bg-[#1b1534]/45 px-1.5 text-xs">E</kbd>);

/* ----------------------------------------------------------------- café */

const TAPS = 6;
/** One person's job. Mounted fresh for every step, so progress always starts at zero. */
function Task({ label, touch, onTap, onDone }: { label: string; touch: boolean; onTap: () => void; onDone: () => Promise<boolean> }) {
  const [taps, setTaps] = useState(0);
  function tap() {
    if (taps >= TAPS) return;
    audio.play("tap");
    onTap();
    setTaps(taps + 1);
    if (taps + 1 >= TAPS) void onDone().then((ok) => { if (!ok) setTaps(0); });
  }
  return (
    <>
      <button className="btn btn-primary !min-h-12 w-full text-xl" data-primary="" onClick={tap}>{label}<KeyHint touch={touch} /></button>
      <div className="pips mt-2">{Array.from({ length: TAPS }, (_, i) => <i key={i} className={i < taps ? "on" : ""} />)}</div>
      <p className="mt-1 text-xs text-[#ffeedd]/75">{T.cafe.tap}</p>
    </>
  );
}
export function CafeStation({ side, touch, ...p }: ActivityProps & { side: "a" | "b"; touch: boolean }) {
  const { world, role, mate, bridge, now } = p;
  const c = world.cafe, { busy, run } = useAct(p);
  const [pressed, setPressed] = useState(false);
  useEffect(() => {
    if (!pressed) return;
    const t = setTimeout(() => setPressed(false), TOGETHER_MS); // an unanswered press expires, like on the server
    return () => clearTimeout(t);
  }, [pressed]);

  if (!c.recipe)
    return (
      <Dock title={c.served ? T.cafe.again : T.cafe.pick} icon="cup">
        <p className="text-xs text-[#ffeedd]/75">{T.cafe.count(c.made.pizza, c.made.coffee)}</p>
        <div className="mt-1.5 grid grid-cols-2">
          {([...RECIPES].reverse() as Recipe[]).map((r, i) => (
            <button key={r} className={`btn ${i ? "" : "btn-primary"}`} data-primary={i ? undefined : ""} disabled={busy} onClick={() => run({ type: "cafe.start", recipe: r })}>
              <Icon name={r === "pizza" ? "pizza" : "cup"} /> {T.cafe.recipes[r]}
            </button>
          ))}
        </div>
      </Dock>
    );

  const title = T.cafe.recipes[c.recipe], icon = c.recipe === "pizza" ? "pizza" as const : "cup" as const;
  if (c.step >= TASK_STEPS) {
    const theirs = now - c.press[other(role)] < TOGETHER_MS;
    return (
      <Dock title={title} icon={icon} gold>
        <p>{T.cafe.finale[c.recipe]}</p>
        <button className="btn btn-primary mt-1.5 !min-h-12 w-full text-xl" data-primary="" disabled={busy || pressed} onClick={() => { audio.play("tap"); bridge.current?.scene?.working(true); setPressed(true); void run({ type: "cafe.together" }).then((ok) => { if (!ok) setPressed(false); }); }}>
          {T.cafe.finaleBtn[c.recipe]}<KeyHint touch={touch} />
        </button>
        <p role="status" className="min-h-5 text-xs text-[#ffe0a0]">{pressed ? T.cafe.pressed(mate) : theirs ? T.cafe.ready(mate) : ""}</p>
      </Dock>
    );
  }
  const doneBy = c[side], otherSide = side === "a" ? c.b : c.a, task = T.cafe.steps[c.recipe][c.step][side === "a" ? 0 : 1];
  return (
    <Dock title={title} icon={icon}>
      <div className="pips mb-1.5 px-6" aria-label={`${c.step + 1}/3`}>{[0, 1, 2].map((i) => <i key={i} className={i <= c.step ? "on" : ""} />)}</div>
      {doneBy === role ? <p role="status">{`${T.cafe.myDone} ${T.cafe.turn(mate)}`}</p>
        : doneBy || otherSide === role ? <p role="status">{T.cafe.otherSide(mate)}</p>
        : <Task key={`${c.recipe}-${c.step}-${side}`} label={task} touch={touch} onTap={() => bridge.current?.scene?.working(true)} onDone={() => run({ type: "cafe.task", step: c.step, side })} />}
      <button className="mt-1 min-h-8 px-3 text-xs text-[#ffeedd]/70 underline" onClick={() => run({ type: "cafe.clear" })}>{T.cafe.cancel}</button>
    </Dock>
  );
}

/** Rests briefly on every new card, so two people pressing at the same time never skip one. */
function NextCard({ busy, onNext }: { busy: boolean; onNext: () => void }) {
  const [ready, setReady] = useState(false);
  useEffect(() => { const t = setTimeout(() => setReady(true), 1400); return () => clearTimeout(t); }, []);
  return <button className="btn flex-1" disabled={busy || !ready} onClick={onNext}>{T.cafe.next}</button>;
}
function Answer({ who, text, mine }: { who: string; text: string; mine: boolean }) {
  return <div className="mt-2 bg-[#fff3e0] p-2.5 text-left text-sm text-[#3a2a55]" style={{ boxShadow: `inset 4px 0 0 0 ${mine ? "#ff8fb4" : "#ffd27a"}` }}><b className="pixel-font text-base text-[#a8456d]">{who}</b><p className="break-words">{text}</p></div>;
}
export function Deck({ onClose, ...p }: ActivityProps & { onClose: () => void }) {
  const { world, role, mate, names, say } = p;
  const d = world.deck, { busy, run } = useAct(p);
  const [text, setText] = useState("");
  const [q, setQ] = useState("");
  const [editing, setEditing] = useState(false);
  const [kept, setKept] = useState(-1);
  const all = [...T.deck, ...d.custom], question = all[d.i % all.length];
  const revealed = !!d.mine && !!d.theirs;

  /** Explicit choice by whoever presses it; saved under that player's own name. */
  async function keep() {
    if (kept === d.round) return;
    setKept(d.round);
    try {
      const r = await gameRequest("/api/journal", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ title: question.slice(0, 80), body: `${names[role]}: ${d.mine}\n${names[other(role)]}: ${d.theirs}` }) });
      if (!r.ok) throw new Error();
      say(T.cafe.kept); audio.play("heart");
    } catch { setKept(-1); say(T.err.generic); }
  }
  return (
    <Modal title={T.cafe.deckTitle} icon="cards" onClose={onClose}>
      <div className="popin bg-[#fff8ea] px-4 py-5 text-center text-[#3a2a55]" key={d.round} style={{ boxShadow: "0 0 0 3px #e0668f, 0 0 0 6px #fff8ea" , margin: 6 }}>
        <p className="pixel-font text-lg leading-snug">{question}</p>
      </div>
      {d.mine && <Answer who={names[role]} text={d.mine} mine />}
      {revealed ? <Answer who={mate} text={d.theirs!} mine={false} /> : <p role="status" className="mt-2 min-h-5 text-center text-sm text-[#ffe0a0]">{d.mine ? T.cafe.waiting(mate) : d.theirsReady ? T.cafe.hidden(mate) : ""}</p>}
      {!d.mine && (
        <form className="mt-2 space-y-2" onSubmit={(e) => { e.preventDefault(); if (text.trim()) void run({ type: "deck.answer", round: d.round, text }).then((ok) => { if (ok) { setText(""); audio.play("pop"); } }); }}>
          <textarea className="input min-h-16" placeholder={T.cafe.answerPh} value={text} maxLength={200} onChange={(e) => setText(e.target.value)} />
          <button className="btn btn-primary w-full" disabled={busy || !text.trim()}>{T.cafe.answer}</button>
        </form>
      )}
      <div className="mt-2 flex">
        {revealed && <button className="btn btn-gold flex-1" disabled={kept === d.round} onClick={keep}><Icon name="heart" />{T.cafe.keep}</button>}
        <NextCard key={d.round} busy={busy} onNext={() => { audio.play("page"); void run({ type: "deck.next", round: d.round }); }} />
      </div>
      <button className="mt-3 min-h-9 w-full text-sm text-[#ffd9e6] underline" aria-expanded={editing} onClick={() => setEditing((v) => !v)}>{T.cafe.edit} ({d.custom.length})</button>
      {editing && (
        <div className="space-y-2">
          <form className="flex" onSubmit={(e) => { e.preventDefault(); if (q.trim()) void run({ type: "deck.add", text: q }).then((ok) => ok && setQ("")); }}>
            <input className="input" placeholder={T.cafe.addPh} value={q} maxLength={120} onChange={(e) => setQ(e.target.value)} />
            <button className="btn btn-sm" disabled={busy || !q.trim()}>{T.cafe.add}</button>
          </form>
          {d.custom.length === 0 && <p className="text-center text-xs text-[#ffeedd]/65">{T.cafe.noCustom}</p>}
          {d.custom.map((c) => <div key={c} className="chip flex items-center justify-between gap-2 px-2 py-1 text-sm"><span className="min-w-0 break-words">{c}</span><button className="btn btn-sm" disabled={busy} onClick={() => run({ type: "deck.remove", text: c })}>{T.cafe.remove}</button></div>)}
        </div>
      )}
    </Modal>
  );
}

/* --------------------------------------------------------------- garden */

const hm = (m: number) => [Math.floor(m / 60), m % 60] as const;
export function Garden({ touch, ...p }: ActivityProps & { touch: boolean }) {
  const { world, role, mate, now } = p;
  const g = world.garden, { busy, run } = useAct(p), stage = treeStage(g), next = pointsToNext(g);
  const today = g.day === tunisDay(now) ? g.today : {};
  const main = (label: string, icon: "drop" | "tree", act: Act, ok: (e?: string) => string | undefined) => (
    <button className="btn btn-primary mt-1.5 w-full !min-h-12 text-xl" data-primary="" disabled={busy} onClick={() => run(act, ok)}><Icon name={icon} />{label}<KeyHint touch={touch} /></button>
  );
  return (
    <Dock title={T.garden.title} icon="tree">
      <p className="font-bold">{T.garden.stages[stage]}</p>
      {!g.plantedAt ? (
        <>
          <p className="text-xs text-[#ffeedd]/80">{g.dug === role ? T.garden.digFor(mate) : T.garden.needBoth}</p>
          {!g.dug && main(T.garden.dig, "tree", { type: "garden.dig" }, () => T.garden.dug)}
          {g.dug && g.dug !== role && main(T.garden.seed, "tree", { type: "garden.seed" }, () => T.garden.planted)}
        </>
      ) : (
        <>
          <div className="pips mt-1 px-4" aria-hidden="true">{STAGES.slice(1).map((_, i) => <i key={i} className={i < stage ? "on" : ""} />)}</div>
          <p className="mt-1 text-xs text-[#ffeedd]/80">{next ? T.garden.toNext(next) : T.garden.full}</p>
          {today[role] ? <p role="status" className="mt-1 text-[#ffe0a0]">{today[other(role)] ? T.garden.both : `${T.garden.watered} ${T.garden.waitWater(mate)}`}</p>
            : main(T.garden.water, "drop", { type: "garden.water" }, (e) => (e === "both" ? T.garden.both : T.garden.watered))}
          <p className="mt-1.5 text-xs text-[#ffc4da]">{T.garden.time(...hm(world.together.minutes))}</p>
          <p className="hidden text-xs text-[#ffeedd]/65 sm:block">{T.garden.flowers}</p>
        </>
      )}
    </Dock>
  );
}

/* ----------------------------------------------------------------- home */

export function Decor({ onClose, ...p }: ActivityProps & { onClose: () => void }) {
  const { busy, run } = useAct(p), h = p.world.home;
  return (
    <Modal title={T.home.decorTitle} icon="gift" onClose={onClose}>
      <p className="text-sm text-[#ffeedd]/80">{T.home.decorNote}</p>
      {HOME_SLOTS.map((slot) => (
        <fieldset key={slot} className="mt-3">
          <legend className="pixel-font text-sm text-[#ffd9e6]">{T.home.slots[slot]}</legend>
          <div className="grid grid-cols-3">
            {T.home.options[slot].map((name, i) => <button key={name} aria-pressed={h[slot] === i} className={`btn btn-sm !px-1 ${h[slot] === i ? "btn-on" : ""}`} disabled={busy} onClick={() => { audio.play("pop"); void run({ type: "home.set", slot, value: i }); }}>{name}</button>)}
          </div>
        </fieldset>
      ))}
    </Modal>
  );
}
export function Fire({ touch, ...p }: ActivityProps & { touch: boolean }) {
  const { busy, run } = useAct(p), on = p.world.home.fire;
  return <button className="btn btn-gold rise pointer-events-auto !min-h-12" data-primary="" disabled={busy} onClick={() => run({ type: "home.fire", on: !on })}><Icon name="lantern" />{on ? T.home.fireOff : T.home.fireOn}<KeyHint touch={touch} /></button>;
}

export function Book({ world, extra, onClose }: { world: WorldView; extra?: React.ReactNode; onClose: () => void }) {
  const s = T.library.bookStats;
  const rows = [s.time(...hm(world.together.minutes)), s.pizza(world.cafe.made.pizza), s.coffee(world.cafe.made.coffee), s.water(world.garden.waterings), s.flowers(world.flowers.n)];
  return (
    <Modal title={T.library.bookTitle} icon="journal" onClose={onClose}>
      <div className="bg-[#fff3e0] p-4 text-[#3a2a55]" style={{ boxShadow: "inset 0 0 0 3px #d9c39a" }}>
        <ul>{rows.map((r) => <li key={r} className="pixel-font border-b border-dashed border-[#c9b590] py-2 text-base last:border-0">{r}</li>)}</ul>
        {extra}
      </div>
      <p className="mt-3 text-center text-xs text-[#ffeedd]/75">{T.library.bookFoot}</p>
    </Modal>
  );
}
