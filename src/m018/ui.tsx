"use client";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { audio } from "@/game/audio";
import type { GameBridge } from "@/game/bridge";
import { nearestFree } from "@/game/rooms";
import { m018, send } from "./link";
import type { LivingWorld } from "./stage";
import {
  CARD_CELLS,
  CARD_W,
  CONSTELLATIONS,
  emptyState,
  FOOD_NAMES,
  FOODS,
  indoors,
  PALETTE,
  PICNIC_REACH,
  SKY_ZONES,
  type Role,
  type State,
} from "./state";
import { FOOD_COLORS } from "./art";
import { WEATHER_NAMES } from "./weather";

type Tab = "picnic" | "stars" | "card";
const PROBLEM: Record<string, string> = {
  far: "Come closer to the blanket first.",
  taken: "That part is theirs. Draw somewhere else.",
  place: "You can't do that from here.",
  turn: "Not yet — it's their turn.",
  none: "The blanket was packed away.",
  empty: "Draw something first.",
  offline: "No connection. Try again.",
  bad: "That didn't work.",
};
/** Phones keep messages under the top bar; wide screens use the empty lower-left corner. Never over the two of you. */
const CSS = `
.game-toast{top:calc(env(safe-area-inset-top) + 3.6rem)!important;max-width:min(70vw,26rem)!important}
@media (min-width:800px) and (min-height:500px){.game-toast{top:auto!important;bottom:4.6rem;left:.6rem!important;translate:none!important}}
.m18{position:fixed;inset:0;pointer-events:none;z-index:25;font-family:var(--font-body,"Nunito Variable",ui-rounded,system-ui,sans-serif)}
.m18 button{pointer-events:auto;font-weight:800;color:#fff3f8;background:#4a3d80;border:2px solid #1b1534;box-shadow:inset 0 2px #7361ab,inset 0 -3px #33285e;min-height:44px;min-width:44px;padding:0 .75rem;font-size:.82rem;cursor:pointer}
.m18 button:disabled{opacity:.45;cursor:default}
.m18 button.hot{background:#d85a86;box-shadow:inset 0 2px #f08fb0,inset 0 -3px #a83c66}
.m18 button:focus-visible{outline:3px solid #ffd36b;outline-offset:1px}
.m18-side{position:absolute;left:max(.45rem,env(safe-area-inset-left));top:calc(env(safe-area-inset-top) + 4.3rem);display:flex;flex-direction:column;gap:.4rem;align-items:flex-start}
.m18-side .open{padding:0;width:44px;font-size:1.25rem}
.m18-veil{position:absolute;inset:0;background:rgba(16,11,34,.55);pointer-events:auto;display:flex;align-items:flex-end;justify-content:center}
@media (min-width:700px){.m18-veil{align-items:center}}
.m18-sheet{pointer-events:auto;box-sizing:border-box;width:min(100%,34rem);max-height:min(92dvh,100%);overflow:auto;background:#2b2250;border:3px solid #6f5aa6;box-shadow:0 0 0 3px #1b1534;color:#f6eeff;padding:.7rem .7rem calc(.8rem + env(safe-area-inset-bottom));overscroll-behavior:contain}
.m18-tabs{display:flex;gap:.3rem;margin-bottom:.6rem}.m18-tabs button{flex:1;padding:0 .3rem}.m18-tabs .x{flex:0}
.m18-sheet h2{font-size:1.05rem;margin:.1rem 0}.m18-sheet p{font-size:.82rem;margin:.25rem 0 .55rem;color:#cfc2f2}
.m18-row{display:flex;flex-wrap:wrap;gap:.35rem;margin:.45rem 0}
.m18-food{display:flex;align-items:center;gap:.4rem}.m18-food i{width:12px;height:12px;display:inline-block;border:2px solid #1b1534}
.m18-sky{display:block;width:100%;max-height:52dvh;background:linear-gradient(#0d0a2a,#2c2260 70%,#5a3f7a);border:2px solid #1b1534;touch-action:manipulation}
.m18-sky .hit{cursor:pointer;pointer-events:all}
@keyframes m18p{50%{opacity:.25}} .m18-next{animation:m18p 1.1s ease-in-out infinite}
.m18-card{display:block;width:100%;max-width:min(100%,60dvh);margin:0 auto;aspect-ratio:3/2;background:#fff6e8;border:3px solid #d9a14a;image-rendering:pixelated;touch-action:none;cursor:crosshair;pointer-events:auto}
.m18-sheet .ink{width:44px;padding:0}.m18-sheet .ink[aria-pressed=true]{outline:3px solid #ffd36b}
.m18-mini{width:96px;height:64px;image-rendering:pixelated;background:#fff6e8;border:2px solid #d9a14a}
.m18-note{position:absolute;left:50%;transform:translateX(-50%);bottom:calc(env(safe-area-inset-bottom) + 12.5rem);background:#2b2250;border:2px solid #6f5aa6;color:#f6eeff;padding:.4rem .8rem;font-size:.8rem;font-weight:700;width:max-content;max-width:86vw;text-align:center}
@media (min-width:800px) and (min-height:500px){.m18-note{bottom:5rem}}
@keyframes glimmer18{to{opacity:.9}}
@keyframes line18{from{stroke-dashoffset:1}}
@media (prefers-reduced-motion:no-preference){
.m18-sky rect:nth-child(3n){animation:glimmer18 2.8s alternate infinite}
.m18-sky polyline{stroke-dasharray:1;animation:line18 .65s ease-out}
}
@media (prefers-reduced-motion:reduce){.m18-next{animation:none}}
`;

/** While a sheet is open, walking and shortcuts pause (the same flag the other panels use). */
function holdStill(bridge: GameBridge, held: boolean) {
  bridge.uiOpen = held;
  if (held) bridge.joystick.x = bridge.joystick.y = 0;
}
function drawCard(cv: HTMLCanvasElement | null, cells: string) {
  const c = cv?.getContext("2d");
  if (!c) return;
  c.clearRect(0, 0, cv!.width, cv!.height);
  for (let i = 0; i < cells.length; i++)
    if (cells[i] !== ".") {
      c.fillStyle = PALETTE[Number(cells[i])];
      c.fillRect(i % CARD_W, Math.floor(i / CARD_W), 1, 1);
    }
}
function Mini({ cells }: { cells: string }) {
  return <canvas className="m18-mini" width={24} height={16} ref={(cv) => drawCard(cv, cells)} aria-label="A finished postcard" />;
}

function Postcard({
  world,
  bridge,
  state,
  role,
  mate,
  atHome,
  run,
}: {
  world: LivingWorld;
  bridge: GameBridge;
  state: State;
  role: Role;
  mate: string;
  atHome: boolean;
  run: (p: ReturnType<typeof send>) => void;
}) {
  const [ink, setInk] = useState(2);
  const [pending, setPending] = useState<Map<number, number>>(new Map());
  const cursor = useRef<[number, number] | null>(null);
  const [undo, setUndo] = useState<{ rev: number; cells: [number, number][] } | null>(null);
  const [saving, setSaving] = useState(false);
  const stroke = useRef<Map<number, number> | null>(null);
  const cv = useRef<HTMLCanvasElement>(null);
  const mine = role[0],
    other: Role = role === "host" ? "guest" : "host";
  const shown = state.card.cells.split("");
  for (const [i, c] of pending) if (state.card.owners[i] === "." || state.card.owners[i] === mine) shown[i] = c < 0 ? "." : String(c);
  const picture = shown.join("");
  useEffect(() => drawCard(cv.current, picture), [picture]);
  const touch = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!stroke.current || !atHome) return;
    const r = e.currentTarget.getBoundingClientRect();
    const x = Math.floor(((e.clientX - r.left - 3) / (r.width - 6)) * CARD_W),
      y = Math.floor(((e.clientY - r.top - 3) / (r.height - 6)) * (CARD_CELLS / CARD_W));
    if (x < 0 || y < 0 || x >= CARD_W || y >= CARD_CELLS / CARD_W) return;
    if (!e.isPrimary) return;
    const [px, py] = cursor.current ?? [x, y];
    const steps = Math.max(1, Math.abs(x - px), Math.abs(y - py));
    for (let i = 1; i <= steps; i++) {
      const index = Math.round(py + ((y - py) * i) / steps) * CARD_W + Math.round(px + ((x - px) * i) / steps);
      if (state.card.owners[index] === "." || state.card.owners[index] === mine) stroke.current.set(index, ink);
    }
    cursor.current = [x, y];
    world.sound.effect(ink < 0 ? "rub" : "pencil");
    setPending(new Map(stroke.current));
  };
  const lift = () => {
    const s = stroke.current;
    if (!s) return;
    stroke.current = null;
    cursor.current = null;
    if (s.size) {
      const cells: [number, number][] = [...s.keys()].map((i) => [i, state.card.cells[i] === "." ? -1 : Number(state.card.cells[i])]);
      setSaving(true);
      run(
        send(bridge, { type: "card.paint", cells: [...s] })
          .then((reply) => {
            setUndo(reply.ok ? { rev: state.rev + 1, cells } : null);
            return reply;
          })
          .finally(() => {
            setSaving(false);
            setPending(new Map());
          }),
      );
    }
  };
  return (
    <>
      <h2>A postcard from the two of you</h2>
      <p>
        {atHome
          ? "Draw together. When you have both signed, it goes up on the wall at home. Neither of you can paint over the other."
          : "Go inside Home to draw on the postcard."}
      </p>
      <canvas
        ref={cv}
        width={24}
        height={16}
        className="m18-card"
        aria-label="Postcard drawing area"
        onPointerDown={(e) => {
          if (!atHome || saving || !e.isPrimary) return;
          e.currentTarget.setPointerCapture(e.pointerId);
          stroke.current = new Map();
          touch(e);
        }}
        onPointerMove={touch}
        onPointerUp={(e) => {
          if (e.isPrimary) lift();
        }}
        onPointerCancel={(e) => {
          if (e.isPrimary) lift();
        }}
      />
      <div className="m18-row">
        {PALETTE.map((c, i) => (
          <button
            key={c}
            className="ink"
            style={{ background: c }}
            aria-label={`Colour ${i + 1}`}
            aria-pressed={ink === i}
            onClick={() => setInk(i)}
          />
        ))}
        <button className="ink" aria-label="Eraser" aria-pressed={ink === -1} onClick={() => setInk(-1)}>
          ⌫
        </button>
      </div>
      <div className="m18-row">
        <button
          className="hot"
          disabled={!atHome || !!state.card.signed[role] || !state.card.owners.includes(mine)}
          onClick={() => run(send(bridge, { type: "card.sign" }))}
        >
          {state.card.signed[role]
            ? `Signed — waiting for ${mate}`
            : state.card.signed[other]
              ? `Sign and hang it (${mate} signed)`
              : "Sign my part"}
        </button>
        <button
          disabled={!atHome || saving || undo?.rev !== state.rev}
          onClick={() => {
            const last = undo;
            if (!last || last.rev !== state.rev) return;
            setUndo(null);
            run(send(bridge, { type: "card.paint", cells: last.cells }));
          }}
        >
          Undo last stroke
        </button>
        <button disabled={!atHome || !state.card.owners.includes(mine)} onClick={() => run(send(bridge, { type: "card.erase" }))}>
          Erase my strokes
        </button>
      </div>
      {!!state.wall.length && (
        <div className="m18-row">
          {state.wall.map((w) => (
            <Mini key={w.at} cells={w.cells} />
          ))}
        </div>
      )}
    </>
  );
}

export default function Together({ bridge, world }: { bridge: GameBridge; world: LivingWorld }) {
  const subscribe = useCallback((l: () => void) => m018.subscribe(bridge, l), [bridge]);
  const state =
    useSyncExternalStore(
      subscribe,
      () => m018.get(bridge),
      () => null,
    ) ?? EMPTY;
  const [tab, setTab] = useState<Tab | null>(null);
  const [note, setNote] = useState("");
  const [, tick] = useState(0);
  const previous = useRef<State | null>(null);
  const role = bridge.me.role,
    other: Role = role === "host" ? "guest" : "host";
  const mate = bridge.partner?.name ?? "your person";

  useEffect(() => {
    const t = setInterval(() => tick((n) => n + 1), 500);
    return () => clearInterval(t);
  }, []);
  useEffect(() => {
    if (!note) return;
    const t = setTimeout(() => setNote(""), 3800);
    return () => clearTimeout(t);
  }, [note]);
  /* What changed because of the other one. */
  useEffect(() => {
    const a = previous.current,
      b = m018.get(bridge);
    previous.current = b;
    if (!a || !b) return;
    if (a.picnic?.id !== b.picnic?.id) world.sound.effect(b.picnic ? "open" : "fold");
    else if (a.picnic?.food.host !== b.picnic?.food.host || a.picnic?.food.guest !== b.picnic?.food.guest)
      world.sound.effect(b.picnic?.shared ? "plate" : "basket");
    if (b.picnic && b.picnic.shared && !a.picnic?.shared) setNote("Your picnic is ready. Enjoy it together.");
    else if (b.picnic && a.picnic?.id !== b.picnic.id && b.picnic.by === other) setNote(`${mate} laid out a picnic blanket.`);
    else if (b.picnic?.food[other] && !a.picnic?.food[other])
      setNote(`${mate} brought ${FOOD_NAMES[b.picnic.food[other]!].toLowerCase()}.`);
    else if (b.sky.done.length > a.sky.done.length) {
      setNote("A constellation is complete. It stays in your sky.");
      audio.play("done");
    } else if (b.sky.lit > a.sky.lit && b.sky.last === other) setNote(`${mate} lit a star. Your turn.`);
    else if (b.wall.at(-1)?.at !== a.wall.at(-1)?.at) {
      setNote("Your postcard is on the wall at home.");
      audio.play("done");
    } else if (b.card.signed[other] && !a.card.signed[other]) setNote(`${mate} signed the postcard.`);
  }, [state, bridge, mate, other, world]);

  const open = (t: Tab) => {
    audio.play("page");
    setTab(t);
  };
  useEffect(() => {
    if (!tab) return;
    holdStill(bridge, true);
    const esc = (e: KeyboardEvent) => {
      if (e.key === "Escape") setTab(null);
    };
    window.addEventListener("keydown", esc);
    return () => {
      window.removeEventListener("keydown", esc);
      if (!bridge.finaleOpen && !("hold" in bridge && bridge.hold === true)) holdStill(bridge, false);
    };
  }, [tab, bridge]);

  const run = (p: ReturnType<typeof send>) =>
    void p.then((r) => {
      if (!r.ok) setNote(PROBLEM[r.code ?? "bad"] ?? PROBLEM.bad);
      else bridge.wake();
    });
  const { zone, x, y } = bridge.local;
  const picnic = state.picnic,
    near = !!picnic && !indoors(zone) && Math.hypot(x - picnic.x, y - picnic.y) <= PICNIC_REACH;
  const atSky = SKY_ZONES.includes(zone),
    atHome = zone === "home-in";
  // The midnight letter always wins the screen.
  if (tab && bridge.finaleOpen) setTab(null);
  const hidden = bridge.finaleOpen || zone === "cinema-in" || (bridge.uiOpen && !tab);
  const sky = CONSTELLATIONS[state.sky.index % CONSTELLATIONS.length],
    waiting = state.sky.last === role;

  const sit = () => {
    if (!picnic || !bridge.scene) return;
    setTab(null);
    const to = nearestFree({ x: picnic.x + (role === "host" ? -10 : 10), y: picnic.y });
    if (bridge.local.pose === "none") {
      bridge.scene.teleport(to.x, to.y, "down");
      setTimeout(() => bridge.scene?.toggleSit(), 60);
    }
  };

  return (
    <div className="m18">
      <style>{CSS}</style>
      {!hidden && !tab && (
        <div className="m18-side">
          <button
            className="open"
            aria-label="Together: activities for two"
            title="Together"
            onClick={() => open(picnic ? "picnic" : atHome ? "card" : atSky ? "stars" : "picnic")}
          >
            ✿
          </button>
          {world.canPet() && <button onClick={() => world.pet()}>Pet the cat</button>}
          {near && !picnic!.food[role] && (
            <button className="hot" onClick={() => open("picnic")}>
              Join picnic
            </button>
          )}
          {atSky && (
            <button className={!waiting ? "hot" : undefined} onClick={() => open("stars")}>
              ✦ Stars
            </button>
          )}
          {atHome && <button onClick={() => open("card")}>✎ Postcard</button>}
        </div>
      )}
      {note && !tab && !hidden && (
        <div className="m18-note" role="status">
          {note}
        </div>
      )}
      {tab && !bridge.finaleOpen && (
        <div className="m18-veil" onClick={(e) => e.target === e.currentTarget && setTab(null)}>
          <div className="m18-sheet" role="dialog" aria-modal="true" aria-label="Together">
            <div className="m18-tabs">
              {(
                [
                  ["picnic", "Picnic"],
                  ["stars", "Stars"],
                  ["card", "Postcard"],
                ] as const
              ).map(([id, label]) => (
                <button key={id} className={tab === id ? "hot" : undefined} aria-pressed={tab === id} onClick={() => open(id)}>
                  {label}
                </button>
              ))}
              <button className="x" aria-label="Close" onClick={() => setTab(null)}>
                ✕
              </button>
            </div>
            {note && (
              <p role="status" style={{ color: "#ffd36b" }}>
                {note}
              </p>
            )}
            {tab === "picnic" && (
              <>
                <h2>Picnic for two</h2>
                <p>
                  {!picnic
                    ? indoors(zone)
                      ? "Walk outside, choose a spot you like, and lay the blanket there."
                      : "Lay the blanket where you're standing. You each bring one thing."
                    : picnic.shared
                      ? "Everything is shared. Sit down and stay a while."
                      : near
                        ? "Choose what you're bringing."
                        : "There is a blanket waiting outside. Walk over to it."}
                </p>
                {picnic && (
                  <p>
                    You: {picnic.food[role] ? FOOD_NAMES[picnic.food[role]!] : "nothing yet"} · {mate}:{" "}
                    {picnic.food[other] ? FOOD_NAMES[picnic.food[other]!] : "nothing yet"}
                  </p>
                )}
                {picnic && (
                  <div className="m18-row">
                    {FOODS.map((f) => (
                      <button
                        key={f}
                        className={`m18-food${picnic.food[role] === f ? " hot" : ""}`}
                        disabled={!near}
                        onClick={() => run(send(bridge, { type: "picnic.food", food: f }))}
                      >
                        <i style={{ background: FOOD_COLORS[f][0] }} />
                        {FOOD_NAMES[f]}
                      </button>
                    ))}
                  </div>
                )}
                <div className="m18-row">
                  {!picnic && (
                    <button
                      className="hot"
                      disabled={indoors(zone)}
                      onClick={() => {
                        run(send(bridge, { type: "picnic.place" }));
                        setTab(null);
                      }}
                    >
                      Lay the blanket here
                    </button>
                  )}
                  {picnic && !picnic.shared && picnic.food.host && picnic.food.guest && (
                    <button
                      className="hot"
                      disabled={!near}
                      onClick={() => run(send(bridge, { type: "picnic.food", food: picnic.food[role]! }))}
                    >
                      Share it now
                    </button>
                  )}
                  {picnic && (
                    <button className="hot" disabled={!near} onClick={sit}>
                      Sit on the blanket
                    </button>
                  )}
                  {picnic && <button onClick={() => run(send(bridge, { type: "picnic.pack" }))}>Pack up</button>}
                </div>
                {!!state.picnics && <p>Picnics shared: {state.picnics}</p>}
              </>
            )}
            {tab === "stars" && (
              <>
                <h2>{sky.name}</h2>
                <p>
                  {!atSky
                    ? "Go to Midnight Hill or the pier to trace the stars."
                    : waiting
                      ? `Your star is lit. The next one is ${mate}'s — it waits as long as it needs.`
                      : `${sky.hint}. Tap the blinking star.`}{" "}
                  ({state.sky.lit}/{sky.stars.length})
                </p>
                <svg className="m18-sky" viewBox="0 0 100 96" role="group" aria-label={`Constellation ${sky.name}`}>
                  {Array.from({ length: 60 }, (_, i) => (
                    <rect
                      key={i}
                      x={(i * 37.7) % 100}
                      y={(i * 53.3) % 92}
                      width={i % 7 ? 0.4 : 0.8}
                      height={i % 7 ? 0.4 : 0.8}
                      fill="#fff"
                      opacity={0.3 + (i % 4) * 0.15}
                    />
                  ))}
                  <polyline
                    key={state.sky.lit}
                    pathLength="1"
                    fill="none"
                    stroke="#ffd9a0"
                    strokeWidth="0.7"
                    opacity="0.8"
                    points={sky.stars
                      .slice(0, state.sky.lit)
                      .map((p) => p.join(","))
                      .join(" ")}
                  />
                  {sky.stars.map(([sx, sy], i) => {
                    const lit = i < state.sky.lit,
                      next = i === state.sky.lit;
                    return (
                      <g key={i}>
                        <path
                          className={next && !waiting && atSky ? "m18-next" : undefined}
                          d={`M${sx} ${sy - 3.4}L${sx + 1} ${sy - 1}L${sx + 3.4} ${sy}L${sx + 1} ${sy + 1}L${sx} ${sy + 3.4}L${sx - 1} ${sy + 1}L${sx - 3.4} ${sy}L${sx - 1} ${sy - 1}Z`}
                          fill={lit ? "#ffe27a" : next ? "#fff" : "#7d72b8"}
                        />
                        {next && (
                          <circle
                            className="hit"
                            data-star={i}
                            cx={sx}
                            cy={sy}
                            r="8"
                            fill="transparent"
                            role="button"
                            aria-label="Light the next star"
                            tabIndex={0}
                            onKeyDown={(e) =>
                              e.key === "Enter" && run(send(bridge, { type: "sky.star", star: i, index: state.sky.index }))
                            }
                            onClick={() => {
                              if (!atSky || waiting) return;
                              audio.play("pop");
                              run(send(bridge, { type: "sky.star", star: i, index: state.sky.index }));
                            }}
                          />
                        )}
                      </g>
                    );
                  })}
                </svg>
                {!!state.sky.done.length && (
                  <p>
                    In your sky:{" "}
                    {CONSTELLATIONS.filter((c) => state.sky.done.includes(c.id))
                      .map((c) => c.name)
                      .join(" · ")}
                  </p>
                )}
              </>
            )}
            {tab === "card" && (
              <Postcard world={world} bridge={bridge} state={state} role={role} mate={mate} atHome={atHome} run={run} />
            )}
            <p style={{ marginTop: ".7rem", marginBottom: 0 }}>Outside now: {WEATHER_NAMES[world.weather.kind]}</p>
          </div>
        </div>
      )}
    </div>
  );
}
const EMPTY = emptyState();
