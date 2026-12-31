"use client";
import { gameRequest } from "@/lib/game-request";
import { useEffect, useRef, useState } from "react";
import type { Appearance } from "@/db/schema";
import { renderCharacterPreview } from "@/game/character";
import { T } from "@/i18n/tn";
import Backdrop from "./Backdrop";

const SKINS = ["#fbe0c8", "#f4cfb0", "#f0c39a", "#d9a574", "#b57c52", "#8a5a3b"];
const HAIRS = ["#2a1f1f", "#3b2a2a", "#5a2e2e", "#8a5a2b", "#d9a441", "#e8d9a0", "#c24a6a", "#6a4cc2", "#3a7bd5", "#f5f5f5"];
const OUTFITS = ["#e0709a", "#4f7cd9", "#7a5cd6", "#3fb58a", "#f2a65a", "#d95a5a", "#f4f0ff", "#2f2f46"];
const STYLES = ["short", "long", "bun", "curly"] as const;
const EXTRAS = ["none", "jasmine", "glasses", "scarf"] as const;
const TURNS = ["left", "down", "up", "right"] as const;

const Label = ({ children }: { children: React.ReactNode }) => <p className="pixel-font mb-1 text-sm text-[#ffd9e6]">{children}</p>;
function Swatches({ label, colors, value, onPick }: { label: string; colors: string[]; value: string; onPick: (c: string) => void }) {
  return (
    <div>
      <Label>{label}</Label>
      <div className="flex flex-wrap gap-1.5">
        {colors.map((c, i) => <button key={c} type="button" aria-label={`${label} ${i + 1}`} aria-pressed={value === c} onClick={() => onPick(c)} className="swatch" style={{ background: c }} />)}
      </div>
    </div>
  );
}

export default function Creator({ initialName, initial, onDone, onCancel }: { initialName: string; initial: Appearance; onDone: () => void; onCancel?: () => void }) {
  const [name, setName] = useState(initialName);
  const [a, setA] = useState<Appearance>(initial);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const cv = useRef<HTMLCanvasElement>(null);
  const [dir, setDir] = useState<(typeof TURNS)[number]>("down");

  useEffect(() => {
    let t = 0;
    const paint = () => cv.current && renderCharacterPreview(cv.current, a, dir, t++);
    paint();
    const timer = setInterval(paint, 170);
    return () => clearInterval(timer);
  }, [a, dir]);

  async function save() {
    setBusy(true);
    setErr("");
    try {
      const r = await gameRequest("/api/me", { method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify({ name, appearance: a }) });
      if (r.ok) return onDone();
      setErr(((await r.json().catch(() => ({}))) as { error?: string }).error ?? T.err.generic);
    } catch {
      setErr(T.err.offline);
    }
    setBusy(false);
  }

  return (
    <Backdrop>
      <div className="panel fadeup w-full max-w-xl p-4 sm:p-5">
        <h2 className="pixel-font text-2xl font-semibold">{T.creator.title}</h2>
        <p className="mt-1 text-sm text-[#ffeedd]/80">{T.creator.sub}</p>
        <div className="mt-4 grid gap-4 sm:grid-cols-[150px_1fr]">
          <div className="flex items-center justify-center gap-3 sm:flex-col">
            <div className="grid h-40 w-32 place-items-end justify-center pb-3" style={{ background: "linear-gradient(180deg,#282c70 0 55%,#a56d9d 55% 72%,#5aa874 72%)", boxShadow: "0 0 0 3px #1b1534, inset 0 -4px 0 0 #3f8a60" }}>
              <canvas ref={cv} style={{ width: 100, height: 140 }} />
            </div>
            <div className="grid grid-cols-2 sm:flex">
              {TURNS.map((d) => <button key={d} type="button" aria-label={T.creator.turn[d]} aria-pressed={dir === d} className={`btn btn-sm !px-2.5 ${dir === d ? "btn-on" : ""}`} onClick={() => setDir(d)}>{{ left: "◀", down: "▼", up: "▲", right: "▶" }[d]}</button>)}
            </div>
          </div>
          <div className="space-y-2">
            <div><Label>{T.creator.name}</Label><input className="input" aria-label={T.creator.name} value={name} maxLength={20} onChange={(e) => setName(e.target.value)} placeholder={T.creator.namePh} /></div>
            <div><Label>{T.creator.hairStyle}</Label><div className="grid grid-cols-2 sm:grid-cols-4">{STYLES.map((s) => <button key={s} type="button" aria-pressed={a.hairStyle === s} className={`btn btn-sm ${a.hairStyle === s ? "btn-on" : ""}`} onClick={() => setA({ ...a, hairStyle: s })}>{T.creator.styles[s]}</button>)}</div></div>
            <Swatches label={T.creator.hair} colors={HAIRS} value={a.hair} onPick={(c) => setA({ ...a, hair: c })} />
            <Swatches label={T.creator.skin} colors={SKINS} value={a.skin} onPick={(c) => setA({ ...a, skin: c })} />
            <Swatches label={T.creator.outfit} colors={OUTFITS} value={a.outfit} onPick={(c) => setA({ ...a, outfit: c })} />
            <div><Label>{T.creator.accessory}</Label><div className="grid grid-cols-2 sm:grid-cols-4">{EXTRAS.map((s) => <button key={s} type="button" aria-pressed={(a.accessory ?? "none") === s} className={`btn btn-sm ${(a.accessory ?? "none") === s ? "btn-on" : ""}`} onClick={() => setA({ ...a, accessory: s })}>{T.creator.accessories[s]}</button>)}</div></div>
          </div>
        </div>
        {err && <p role="alert" className="mt-3 text-sm text-[#ffb3c4]">{err}</p>}
        <div className="mt-3 flex gap-2">
          {onCancel && <button className="btn" onClick={onCancel}>{T.creator.cancel}</button>}
          <button className="btn btn-primary !min-h-12 flex-1 text-lg" disabled={busy || !name.trim()} onClick={save}>{busy ? T.creator.saving : T.creator.save}</button>
        </div>
      </div>
    </Backdrop>
  );
}
