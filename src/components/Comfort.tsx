"use client";
import { T } from "@/i18n/tn";
import { setPrefs, usePrefs, type Prefs } from "@/lib/prefs";
import { useState } from "react";
import { graphics, selectQuality } from "@/m010/island/lite";
import Modal from "./Modal";

export function ComfortSettings({ onClose }: { onClose: () => void }) {
  const prefs = usePrefs();
  const [quality, setQuality] = useState(graphics);
  const row = (key: keyof Prefs) => (
    <button key={key} role="switch" aria-checked={prefs[key]} className="btn flex w-full !justify-between !min-h-12 text-left" onClick={() => setPrefs({ [key]: !prefs[key] })}>
      <span><b className="block">{T.comfort[key].name}</b><span className="block text-xs opacity-80">{T.comfort[key].hint}</span></span>
      <span aria-hidden="true" className="pixel-font text-lg">{prefs[key] ? T.comfort.on : T.comfort.off}</span>
    </button>
  );
  return <Modal title={T.comfort.title} icon="look" onClose={onClose}><div className="flex flex-col gap-2"><fieldset>
    <legend className="font-bold text-[#ffe0a0]">{T.graphics.title}</legend>
    <div className="flex flex-wrap gap-1">{(["Low", "Balanced", "High"] as const).map(q =>
      <button key={q} className={`btn btn-sm flex-1 ${quality === q ? "btn-on" : ""}`} aria-pressed={quality === q} onClick={() => setQuality(selectQuality(q))}>{q}</button>)}</div>
    <p className="mt-2 text-xs">{T.graphics.hint}</p>
  </fieldset>{(["largeText", "calm", "leftHanded"] as const).map(row)}</div></Modal>;
}

/** Shown when this screen has stopped talking to the server on purpose. */
export function Away({ kind, onBack }: { kind: "paused" | "elsewhere"; onBack: () => void }) {
  return (
    <div role="alertdialog" aria-modal="true" aria-label={T.away[kind].title} className="absolute inset-0 z-[60] grid place-items-center bg-[#0a0d2a]/80 p-4">
      <div className="panel popin max-w-xs px-5 py-4 text-center">
        <p className="pixel-font text-2xl text-[#ffe0a0]">{T.away[kind].title}</p>
        <p className="mt-2 text-sm">{T.away[kind].body}</p>
        <button autoFocus className="btn btn-primary mt-4 !min-h-12 w-full" onClick={onBack}>{T.away[kind].action}</button>
      </div>
    </div>
  );
}
