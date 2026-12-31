"use client";
import { gameRequest } from "@/lib/game-request";
import { useEffect, useState } from "react";
import { useDraft, useLoaded } from "@/m011/hooks";
import { MemoryStatus } from "@/m011/ui";
import { M011 } from "@/m011/words";
import { GALLERY_FRAMES, type FrameId } from "@/game/gallery";
import { T } from "@/i18n/tn";
import Modal from "./Modal";

type Frame = { caption: string; photo: string | null };
type Memories = { unlocked: boolean; message: string; frames: Record<FrameId, Frame> };

export async function loadMemories(): Promise<Memories | null> {
  try {
    const r = await gameRequest("/api/world/memories", { cache: "no-store" });
    return r.ok ? ((await r.json()) as Memories) : null;
  } catch { return null; }
}
async function put(body: object): Promise<string | null> {
  try {
    const r = await gameRequest("/api/world/memories", { method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
    return r.ok ? null : (((await r.json().catch(() => ({}))) as { error?: string }).error ?? T.err.generic);
  } catch { return T.err.offline; }
}

/** Shrinks a chosen photo on the device. Only the small copy is sent, and only to the couple's own database. */
async function shrink(file: File): Promise<string | null> {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    for (const [max, q] of [[900, 0.82], [720, 0.76], [560, 0.7]]) {
      const k = Math.min(1, max / Math.max(img.width, img.height)), cv = document.createElement("canvas");
      cv.width = Math.round(img.width * k); cv.height = Math.round(img.height * k);
      cv.getContext("2d")!.drawImage(img, 0, 0, cv.width, cv.height);
      const out = cv.toDataURL("image/jpeg", q);
      if (out.length <= 400_000) return out;
    }
  } catch { /* not an image this browser can read */ } finally { URL.revokeObjectURL(url); }
  return null;
}

const PIXELS: Record<FrameId, string[]> = {
  library: ["............", "..GG.PPP.GG.", "..GG.PPP.GG.", ".BGGYPPPYGG.", ".BGGYPPPYGG.", ".BGGYPPPYGG.", ".BGGYPPPYGG.", "DDDDDDDDDDDD", "............"],
  pizza: ["....DDDD....", "..DDRRRRDD..", ".DRRYYYYRRD.", ".DRYYRRYYRD.", "DRYYYRRYGYRD", "DRYGYYYYYYRD", ".DRYYYRRYRD.", ".DRRYYRRRRD.", "..DDDDDDDD.."],
  months: [".PP......PP.", ".PPPPPPPPPP.", ".PPPPPPPPPP.", ".WWWWWWWWWW.", ".WBWBWBWBWW.", ".WWWWWWWWWW.", ".WBWBWBWRWW.", ".WWWWWWWWWW.", "............"],
};
const COLORS: Record<string, string> = { G: "#4f8a80", P: "#d9698f", B: "#3f6ea3", Y: "#ffd27a", D: "#94643f", R: "#d9502f", W: "#fffaf0", ".": "#efe2c4" };
function Picture({ id, photo }: { id: FrameId; photo: string | null }) {
  return (
    <div className="mx-auto w-full max-w-64 bg-[#b9813e] p-2.5" style={{ boxShadow: "inset 0 0 0 3px #f0c46e, inset 0 0 0 6px #7d5233, 0 6px 0 0 rgba(8,5,26,.4)" }}>
      {photo ? (
        // eslint-disable-next-line @next/next/no-img-element -- private data URL, never a public asset
        <img src={photo} alt={T.library.frames[id]} className="max-h-[46dvh] w-full object-contain" />
      ) : (
        <svg viewBox="0 0 12 9" shapeRendering="crispEdges" className="w-full" aria-hidden="true">{PIXELS[id].flatMap((r, y) => [...r].map((ch, x) => <rect key={`${x}-${y}`} x={x} y={y} width="1.02" height="1.02" fill={COLORS[ch]} />))}</svg>
      )}
    </div>
  );
}

function Editor({ id, value, onSaved }: { id: FrameId; value: Frame; onSaved: () => void }) {
  // Only a caption somebody actually typed is sent, so saving a photo cannot undo the other's words.
  const draft = useDraft(value.caption), caption = draft.text;
  const [photo, setPhoto] = useState<string | null | undefined>(undefined);
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  const shown = photo === undefined ? value.photo : photo;
  async function save() {
    setBusy(true);
    const e = await put({ id, ...(draft.dirty ? { caption } : {}), ...(photo === undefined ? {} : { photo }) });
    setBusy(false);
    setMsg(e ?? T.library.saved);
    if (!e) { setPhoto(undefined); draft.sent(caption); onSaved(); }
  }
  return (
    <div className="mt-3 space-y-2 text-left">
      <textarea className="input min-h-16" aria-label={T.library.edit} placeholder={T.library.captionPh} maxLength={300} value={caption} onChange={(e) => draft.type(e.target.value)} />
      <div className="flex flex-wrap">
        <label className="btn btn-sm">{T.library.photo}<input type="file" accept="image/*" className="sr-only" onChange={async (e) => { const f = e.target.files?.[0]; e.target.value = ""; if (!f) return; const s = await shrink(f); if (s) { setPhoto(s); setMsg(""); } else setMsg(T.library.tooBig); }} /></label>
        {shown && <button className="btn btn-sm" onClick={() => setPhoto(null)}>{T.library.rmPhoto}</button>}
        <button className="btn btn-sm btn-primary flex-1" disabled={busy} onClick={save}>{T.library.save}</button>
      </div>
      {photo && <Picture id={id} photo={photo} />}
      <p role="status" className="min-h-5 text-xs text-[#ffe0a0]">{msg}</p>
      <p className="text-xs text-[#ffeedd]/65">{T.library.private}</p>
    </div>
  );
}

export function FrameCard({ id, onClose }: { id: FrameId; onClose: () => void }) {
  const { data: m, failed, reload: load } = useLoaded(loadMemories);
  const [edit, setEdit] = useState(false);
  const f = m?.frames[id] ?? { caption: "", photo: null };
  return (
    <Modal title={T.library.frames[id]} onClose={onClose} closeLabel={T.library.close}>
      {!m ? <MemoryStatus failed={failed} onRetry={() => void load()} /> : (<>
      <Picture id={id} photo={f.photo} />
      <p className={`mt-4 whitespace-pre-wrap break-words text-center ${f.caption ? "text-base" : "text-sm text-[#ffeedd]/80"}`}>{f.caption || T.library.empty[id]}</p>
      </>)}
      {m && !edit && <button className="mt-3 min-h-10 w-full text-sm text-[#ffd9e6] underline" onClick={() => setEdit(true)}>{T.library.edit}</button>}
      {m && edit && <Editor id={id} value={f} onSaved={() => void load()} />}
    </Modal>
  );
}

/** Host-only preparation, before midnight. The server refuses this content to the guest until the event. */
export function Surprise({ mate, onClose }: { mate: string; onClose: () => void }) {
  const [m, setM] = useState<Memories | null>(null);
  const [text, setText] = useState("");
  const [msg, setMsg] = useState("");
  const [open, setOpen] = useState<FrameId | null>(null);
  const [tries, setTries] = useState(0);
  const load = () => loadMemories().then((d) => { if (d) setM(d); });
  useEffect(() => { void loadMemories().then((d) => { setM(d); if (d) { setText(d.message); setMsg(""); } else setMsg(T.err.generic); }); }, [tries]);
  return (
    <Modal title={T.surprise.title} icon="gift" onClose={onClose} wide>
      <p className="text-sm text-[#ffe0a0]">{T.surprise.note(mate)}</p>
      {!m && msg && <button className="btn btn-sm mt-2 !min-h-10" onClick={() => { setMsg(""); setTries((n) => n + 1); }}>{M011.tryAgain}</button>}
      <label className="pixel-font mt-3 block text-sm" htmlFor="letter">{T.surprise.message}</label>
      <textarea id="letter" className="input mt-1 min-h-32" maxLength={1200} placeholder={T.surprise.messagePh} value={text} disabled={!m} onChange={(e) => { setText(e.target.value); setMsg(""); }} />
      <div className="flex items-center gap-2"><button className="btn btn-primary" disabled={!m} onClick={async () => setMsg((await put({ id: "finale", message: text })) ?? T.surprise.saved)}>{T.surprise.save}</button><span role="status" className="text-sm text-[#ffe0a0]">{msg}</span></div>
      <h3 className="pixel-font mt-4 text-sm">{T.surprise.frames}</h3>
      {m && GALLERY_FRAMES.map((f) => (
        <div key={f.id} className="mt-1">
          <button className={`btn w-full !justify-between ${open === f.id ? "btn-on" : ""}`} aria-expanded={open === f.id} onClick={() => setOpen(open === f.id ? null : f.id)}><span>{T.library.frames[f.id]}</span><span aria-hidden="true">{m.frames[f.id].photo || m.frames[f.id].caption ? "✔" : "+"}</span></button>
          {open === f.id && <Editor id={f.id} value={m.frames[f.id]} onSaved={() => void load()} />}
        </div>
      ))}
    </Modal>
  );
}
