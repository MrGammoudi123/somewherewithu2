"use client";
import { useEffect, useRef, useState } from "react";
import { drawBouquet, drawCrown, drawFlower, drawGift, drawTeddy } from "./art";
import { m014 } from "./link";
import { bloomSound, lullaby, unwrap } from "./sound";
import { CAPSULE_IDS, count, FLOWER_IDS, GIFT_IDS, islandOpen, roseReady, STAR_IDS, type FlowerId, type GiftId, type Role, type Words } from "./state";
import type { View } from "./view";
import css from "./m014.module.css";

export const CAPSULE_NAMES = { newyear: "1 January", valentine: "14 February", anniversary: "Our anniversary", birthday: "Birthday", yearend: "31 December" } as const;
const when = (at: number | null) => (at === null ? "date not set yet" : new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long", timeZone: "Africa/Tunis" }).format(at));

export function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
  const close = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    close.current?.focus({ preventScroll: true });
    const key = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [onClose]);
  return (
    <div className={css.shade} onClick={(e) => e.target === e.currentTarget && onClose()}>
      <section className={css.sheet} role="dialog" aria-modal="true" aria-label={title}>
        <h2 className="pixel-font">{title}</h2>
        {children}
        <button ref={close} className={css.act} onClick={onClose}>Close</button>
      </section>
    </div>
  );
}

export function Pixel({ w, h, draw, className }: { w: number; h: number; draw: (c: CanvasRenderingContext2D) => void; className?: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => { const c = ref.current?.getContext("2d"); if (c) { c.clearRect(0, 0, w, h); draw(c); } });
  return <canvas ref={ref} width={w} height={h} className={`${css.art} ${className ?? ""}`} aria-hidden="true" />;
}

/* ------------------------------------------------------------------ flowers */

/** Seven flowers, seven different little gestures. */
export function FlowerPlay({ id, view, owner, onClose }: { id: FlowerId; view: View; owner: object; onClose: () => void }) {
  const had = !!view.me?.flowers[id];
  const [step, setStep] = useState(0);
  const [holding, setHolding] = useState(false);
  const [failed, setFailed] = useState("");
  const sent = useRef(false);
  const early = id === "rose" && !had && view.me && !roseReady(view.me);
  const text = view.text.flowers[id];
  const goal = id === "coffee" ? 20 : id === "pizza" ? 4 : id === "bookshop" ? 3 : id === "study" ? 25 : id === "rose" ? 18 : 1;
  const complete = had || step >= goal;

  // Holding pours; studying and the rose only ask you to stay.
  const passive = id === "study" || id === "rose";
  useEffect(() => {
    if (complete || early || !(passive || (id === "coffee" && holding))) return;
    const t = setInterval(() => setStep((s) => s + 1), id === "coffee" ? 75 : 200);
    return () => clearInterval(t);
  }, [complete, early, passive, holding, id]);
  useEffect(() => {
    if (!complete || early || had || sent.current) return;
    sent.current = true;
    bloomSound(id);
    void m014.send(owner, { type: "flower", id }).then((r) => { if (!r.ok) { sent.current = false; setFailed("The garden could not save that. Check the connection."); } });
  }, [complete, early, had, id, owner]);

  const open = had ? 3 : Math.min(3, Math.floor((step / goal) * 4));
  return (
    <Sheet title={had && text ? text.title : "A flower in the garden"} onClose={onClose}>
      <Pixel w={18} h={22} draw={(c) => drawFlower(c, id, early ? 0 : open)} />
      {early ? <p>Mazelt msakra… testanna e-setta lo5rin.</p> : !complete ? (
        <>
          {id === "arrived" && <><p>Wsolt? 🤍</p><button className={`${css.act} ${css.gold}`} onClick={() => setStep(1)}>Ey, wsolt</button></>}
          {id === "coffee" && (
            <>
              <p>Sobb el 9ahwa… (hold)</p>
              <button className={`${css.act} ${css.gold}`} onContextMenu={(e) => e.preventDefault()}
                onPointerDown={() => setHolding(true)} onPointerUp={() => setHolding(false)} onPointerLeave={() => setHolding(false)} onPointerCancel={() => setHolding(false)}
                onKeyDown={(e) => (e.key === " " || e.key === "Enter") && setHolding(true)} onKeyUp={() => setHolding(false)} onBlur={() => setHolding(false)}>☕ Hold to pour</button>
              <div className={css.meter}><span style={{ width: `${(step / goal) * 100}%` }} /></div>
            </>
          )}
          {id === "pizza" && <><p>9asemha… 9at3a 9at3a.</p><div className={css.row}>{[0, 1, 2, 3].map((n) => <button key={n} className={css.act} aria-label={`Slice ${n + 1}`} disabled={n < step} onClick={() => setStep((s) => s + 1)}>{n < step ? "🤍" : "🍕"}</button>)}</div></>}
          {id === "bookshop" && <><p className={css.paper}>{["Saf7a 1: warda sghira fel ktab…", "Saf7a 2: farachaa t9allab el wra9…", "Saf7a 3: …"][step]}</p><button className={`${css.act} ${css.gold}`} onClick={() => setStep((s) => s + 1)}>Turn the page</button></>}
          {id === "study" && <><p>Ma ta3mel chay. Ab9a 7dheha chwaya, bel chwaya…</p><div className={css.meter}><span style={{ width: `${(step / goal) * 100}%` }} /></div></>}
          {id === "film" && <><p>Film el lila: chnowa najibou?</p><div className={css.row}><button className={css.act} onClick={() => setStep(1)}>🍿 Popcorn</button><button className={css.act} onClick={() => setStep(1)}>🧣 Couverture</button></div></>}
          {id === "rose" && <><p>Ab9a 3andha… famma chkoun jey.</p><p aria-hidden="true" style={{ fontSize: "1.6rem", transform: `translate(${(1 - step / goal) * 7}rem, ${Math.sin(step) * 0.5 - (1 - step / goal)}rem)` }}>🦋</p></>}
        </>
      ) : (
        <>
          {text && <p className={css.paper}>{text.line}</p>}
          {id === "rose" && view.text.motif && <p className={css.paper}>{view.text.motif}</p>}
          {id === "rose" && <p className={css.small}>The garden is awake. Flowers will follow your steps here.</p>}
          {!text && !failed && <p className={css.small} role="status">Opening…</p>}
        </>
      )}
      {failed && <p role="alert">{failed} <button className={css.act} onClick={() => { setFailed(""); setStep(0); }}>Try again</button></p>}
    </Sheet>
  );
}

/* -------------------------------------------------------------------- gifts */

export function GiftArt({ id }: { id: GiftId }) {
  if (id === "teddy") return <Pixel w={16} h={20} draw={drawTeddy} />;
  if (id === "bouquet") return <Pixel w={16} h={18} draw={drawBouquet} />;
  if (id === "crown") return <Pixel w={14} h={5} draw={drawCrown} />;
  return <p aria-hidden="true" style={{ fontSize: "3.5rem", lineHeight: 1.1 }}>{id === "butterfly" ? "🦋" : id === "frame" ? "🖼️" : id === "letter" ? "💌" : "🗝️"}</p>;
}

export function GiftBox({ id, view, role, owner, onClose }: { id: GiftId; view: View; role: Role; owner: object; onClose: () => void }) {
  const [lid, setLid] = useState(0);
  const [failed, setFailed] = useState(false);
  const opened = !!(role === "guest" ? view.me : view.mate)?.gifts[id];
  const text = view.text.gifts[id];
  async function open() {
    setFailed(false); unwrap();
    for (const n of [2, 4]) { setLid(n); await new Promise((r) => setTimeout(r, 180)); }
    const r = await m014.send(owner, { type: "gift", id });
    if (!r.ok) { setLid(0); setFailed(true); } else if (id === "teddy") lullaby();
  }
  return (
    <Sheet title={opened && text ? text.title : "A gift"} onClose={onClose}>
      {!opened ? (
        <>
          <Pixel w={16} h={16} className={lid ? "" : css.shake} draw={(c) => drawGift(c, id, lid)} />
          {role === "guest"
            ? <button className={`${css.act} ${css.gold}`} disabled={lid > 0} onClick={() => void open()}>Unwrap</button>
            : <p>This one is waiting for Maram.</p>}
          {failed && <p role="alert">It did not open. Check the connection and try again.</p>}
        </>
      ) : (
        <>
          <GiftArt id={id} />
          {text && <p className={css.paper}>{text.line}</p>}
          {id === "letter" && <p className={css.paper}>{view.text.letter}</p>}
          {id === "teddy" && <><button className={css.act} onClick={lullaby}>♫ Hug (music box)</button><p className={css.small}>He now lives in Darna, by the sofa.</p></>}
          {id === "bouquet" && <p className={css.small}>Your flowers are in Darna.</p>}
          {(id === "butterfly" || id === "crown") && role === "guest" && <Toggle owner={owner} view={view} what={id === "butterfly" ? "companion" : "crown"} />}
          {id === "frame" && <p className={css.small}>The camera now adds a 2027 frame to your pictures.</p>}
          {id === "key" && <p className={css.small}>A boat is waiting at the pier.</p>}
        </>
      )}
    </Sheet>
  );
}

export function Toggle({ owner, view, what }: { owner: object; view: View; what: "companion" | "crown" | "guide" }) {
  const on = !!view.me?.[what];
  const name = what === "companion" ? "Butterfly companion" : what === "crown" ? "Flower crown" : "Guide butterfly";
  return <button className={css.act} aria-pressed={on} onClick={() => void m014.send(owner, { type: "toggle", what, on: !on })}>{name}: {on ? "on" : "off"}</button>;
}

/* ------------------------------------------------------------------ journal */

export function Journal({ view, role, owner, onClose, go }: { view: View; role: Role; owner: object; onClose: () => void; go: (to: { kind: "flower"; id: FlowerId } | { kind: "gift"; id: GiftId } | { kind: "stars" | "island" | "letters" | "prepare" }) => void }) {
  const me = view.me, mate = view.mate;
  const her = role === "guest" ? me : mate;
  return (
    <Sheet title="Our night" onClose={onClose}>
      {!view.open || !me || !mate ? <p>Sber chwaya… the sky has not opened yet.</p> : (
        <div className={css.list}>
          <p className={css.small}>There is no hurry. Everything stays here after tonight.</p>
          {!me.letterAt && <button className={`${css.act} ${css.gold}`} onClick={() => void m014.send(owner, { type: "letter-seen" }).then(onClose)}>🦋 Call the butterfly</button>}
          <p>Garden flowers: {count(me.flowers)} of 7</p>
          <div className={css.row}>{FLOWER_IDS.filter((f) => me.flowers[f]).map((f) => <button key={f} className={css.act} onClick={() => go({ kind: "flower", id: f })}>{view.text.flowers[f]?.title ?? "…"}</button>)}</div>
          {(count(me.stars) > 0 || count(me.flowers) > 0) && <button className={css.act} onClick={() => go({ kind: "stars" })}>✦ Our constellation · {count(me.stars)} of {STAR_IDS.length}</button>}
          {her && count(her.gifts) > 0 && (
            <>
              <p>{role === "guest" ? "Your gifts" : "Gifts Maram has opened"}: {count(her.gifts)} of 7</p>
              <div className={css.row}>{GIFT_IDS.filter((g) => her.gifts[g]).map((g) => <button key={g} className={css.act} onClick={() => go({ kind: "gift", id: g })}>{view.text.gifts[g]?.title ?? "…"}</button>)}</div>
            </>
          )}
          <div className={css.row}>
            <Toggle owner={owner} view={view} what="guide" />
            {me.gifts.butterfly && <Toggle owner={owner} view={view} what="companion" />}
            {me.gifts.crown && <Toggle owner={owner} view={view} what="crown" />}
          </div>
          {islandOpen(me, mate) && <button className={`${css.act} ${css.gold}`} onClick={() => go({ kind: "island" })}>⛵ Our island</button>}
          {(me.letterAt || role === "host") && <button className={css.act} onClick={() => go({ kind: "letters" })}>💌 Letters through time</button>}
        </div>
      )}
      {role === "host" && <button className={css.act} onClick={() => go({ kind: "prepare" })}>Prepare (only you)</button>}
    </Sheet>
  );
}

export function Letters({ view, owner, onClose }: { view: View; owner: object; onClose: () => void }) {
  const [wish, setWish] = useState(view.wishes.mine);
  const [status, setStatus] = useState("");
  const [reading, setReading] = useState<string | null>(null);
  return (
    <Sheet title="Letters through time" onClose={onClose}>
      <div className={css.list}>
        {view.capsule.map((c) => (
          <div key={c.id}>
            <button className={css.act} style={{ width: "100%" }} disabled={!c.released || !c.text} aria-expanded={reading === c.id} onClick={() => setReading(reading === c.id ? null : c.id)}>
              {c.released ? (c.text ? "💌" : "✉️") : "🔒"} {CAPSULE_NAMES[c.id]} · {c.released ? (c.text ? "open" : "no letter yet") : when(c.at)}
            </button>
            {reading === c.id && c.text && <p className={css.paper}>{c.text}</p>}
          </div>
        ))}
        {view.wishes.theirs && <p className={css.paper}>{view.wishes.theirs}</p>}
        <label className={css.field}>A wish for 2027. The other one can read it on 31 December.
          <textarea rows={2} maxLength={300} value={wish} onChange={(e) => setWish(e.target.value)} />
        </label>
        <button className={css.act} disabled={!wish.trim()} onClick={() => void m014.send(owner, { type: "wish", text: wish }).then((r) => setStatus(r.ok ? "Sealed until 31 December." : "Not saved. Try again."))}>Seal my wish</button>
        {status && <p role="status">{status}</p>}
      </div>
    </Sheet>
  );
}

/** The owner's own words. They go to the private database, never into the code. */
export function Prepare({ view, owner, onClose }: { view: View; owner: object; onClose: () => void }) {
  const [w, setW] = useState<Words>(() => view.draft ?? {});
  const [status, setStatus] = useState("");
  const area = (label: string, value: string, set: (v: string) => void, max = 200, rows = 2) => (
    <label key={label} className={css.field}>{label}<textarea rows={rows} maxLength={max} value={value} onChange={(e) => set(e.target.value)} /></label>
  );
  return (
    <Sheet title="Prepare (only you)" onClose={onClose}>
      <p className={css.small}>Empty fields use the built-in line. The gift letter and the dated letters stay empty unless you write them.</p>
      <div className={css.list}>
        {area("The rose and butterfly line", w.motif ?? "", (motif) => setW({ ...w, motif }))}
        {area("Gift letter, in your words", w.letter ?? "", (letter) => setW({ ...w, letter }), 2000, 5)}
        {CAPSULE_IDS.map((id) => area(`Letter for ${CAPSULE_NAMES[id]}`, w.capsule?.[id] ?? "", (v) => setW((x) => ({ ...x, capsule: { ...x.capsule, [id]: v } })), 2000, 3))}
        {(["anniversary", "birthday"] as const).map((d) => (
          <label key={d} className={css.field}>{CAPSULE_NAMES[d]} (MM-DD)<input inputMode="numeric" maxLength={5} placeholder="MM-DD" value={w.dates?.[d] ?? ""} onChange={(e) => setW({ ...w, dates: { ...w.dates, [d]: e.target.value } })} /></label>
        ))}
        {FLOWER_IDS.map((id) => area(`Flower: ${id}`, w.flowers?.[id] ?? "", (v) => setW((x) => ({ ...x, flowers: { ...x.flowers, [id]: v } }))))}
        {STAR_IDS.map((id) => area(`Star: ${id}`, w.stars?.[id] ?? "", (v) => setW((x) => ({ ...x, stars: { ...x.stars, [id]: v } }))))}
      </div>
      <button className={`${css.act} ${css.gold}`} onClick={() => void m014.send(owner, { type: "words", words: w }).then((r) => setStatus(r.ok ? "Saved." : "Not saved. Try again."))}>Save</button>
      {status && <p role="status">{status}</p>}
    </Sheet>
  );
}
