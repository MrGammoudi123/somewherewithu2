"use client";
import { gameRequest } from "@/lib/game-request";
import { useEffect, useRef, useState } from "react";
import { audio } from "@/game/audio";
import { getPrefs } from "@/lib/prefs";
import Modal from "@/components/Modal";
import { drawMotif } from "./art";
import { getJson } from "./link";
import type { Live, Role } from "./state";
import { BEFORE, MEMORIES, UI } from "./words";
import css from "./m012.module.css";

type Art = Parameters<typeof drawMotif>[1];
type PhotoMeta = { id: string; caption: string; by: Role; at: number };
type Section = "before" | "island" | "photos";

const when = (at: number) => new Intl.DateTimeFormat("en-GB", { timeZone: "Africa/Tunis", day: "numeric", month: "long", year: "numeric", hour: "2-digit", minute: "2-digit" }).format(at);
const readSound = () => { try { return localStorage.getItem("swy-page") !== "0"; } catch { return true; } };

function Illustration({ art }: { art: Art }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = ref.current?.getContext("2d");
    if (!c) return;
    let f = 0;
    drawMotif(c, art, f);
    if (getPrefs().calm) return;
    const t = setInterval(() => drawMotif(c, art, ++f), 420);
    return () => clearInterval(t);
  }, [art]);
  return <canvas ref={ref} width={96} height={56} className={css.art} aria-hidden="true" />;
}

function Photo({ meta, mine, names, onRemoved }: { meta: PhotoMeta; mine: boolean; names: Record<Role, string>; onRemoved: () => void }) {
  const [image, setImage] = useState<string | null | false>(null);
  const [tries, setTries] = useState(0);
  useEffect(() => {
    let live = true;
    void getJson<{ image: string }>(`/api/world/m012/photos?id=${meta.id}`).then((d) => { if (live) setImage(d?.image ?? false); });
    return () => { live = false; };
  }, [meta.id, tries]);
  const remove = async () => {
    const r = await gameRequest(`/api/world/m012/photos?id=${meta.id}`, { method: "DELETE" }).catch(() => null);
    if (r?.ok) onRemoved();
  };
  return (
    <>
      {image ? /* eslint-disable-next-line @next/next/no-img-element */
        <img src={image} alt={meta.caption || UI.photos} className={css.photo} />
        : <div className={css.art} role="status">{image === false ? <button className="btn btn-sm" onClick={() => { setImage(null); setTries((n) => n + 1); }}>{UI.failed} {UI.retry}</button> : UI.loading}</div>}
      <p className={css.date}>{when(meta.at)} · {names[meta.by]}</p>
      {meta.caption && <p className={css.caption}>{meta.caption}</p>}
      {mine && <button className={css.link} onClick={() => void remove()}>{UI.remove}</button>}
    </>
  );
}

export default function Story({ live, names, role, onClose }: { live: Live | null; names: Record<Role, string>; role: Role; onClose: () => void }) {
  const [section, setSection] = useState<Section>("before");
  const [page, setPage] = useState(0);
  const [turn, setTurn] = useState(1);
  const [sound, setSound] = useState(readSound);
  const [photos, setPhotos] = useState<PhotoMeta[] | null | false>(null);
  const [version, setVersion] = useState(0);
  const swipe = useRef<number | null>(null);

  useEffect(() => {
    if (section !== "photos") return;
    let on = true;
    void getJson<{ photos: PhotoMeta[] }>("/api/world/m012/photos").then((d) => { if (on) setPhotos(d ? d.photos : false); });
    return () => { on = false; };
  }, [section, version]);

  const memories = [...(live?.memories ?? [])].sort((a, b) => a.at - b.at);
  const count = section === "before" ? BEFORE.length : section === "island" ? memories.length : photos ? photos.length : 0;
  const at = Math.min(page, Math.max(0, count - 1));
  const rustle = () => { if (sound) audio.play("page"); };
  const go = (d: number) => {
    const next = at + d;
    if (next < 0 || next >= count) return;
    setTurn(d); setPage(next); rustle();
  };
  useEffect(() => {
    const key = (e: KeyboardEvent) => { if (e.key === "ArrowLeft") go(-1); if (e.key === "ArrowRight") go(1); };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  });

  const memory = memories[at], info = memory && MEMORIES[memory.id];
  return (
    <Modal title={UI.story} icon="journal" onClose={onClose} wide>
      <div role="tablist" aria-label={UI.story} className={css.marks}>
        {(["before", "island", "photos"] as const).map((s) => (
          <button key={s} role="tab" aria-selected={section === s} className={css.mark} onClick={() => { setSection(s); setPage(0); setTurn(1); rustle(); }}>{UI[s]}</button>
        ))}
      </div>
      <div key={`${section}-${at}`} className={`${css.paper} ${turn > 0 ? css.turnNext : css.turnPrev}`} role="tabpanel"
        onPointerDown={(e) => { swipe.current = e.clientX; }} onPointerUp={(e) => { const d = swipe.current === null ? 0 : e.clientX - swipe.current; swipe.current = null; if (Math.abs(d) > 40) go(d < 0 ? 1 : -1); }}>
        {section === "before" ? (
          <>
            <Illustration art={BEFORE[at].id} />
            <h3 className={css.title}>{BEFORE[at].title}</h3>
            <p className={css.date}>{UI.illustration}</p>
            <p className={css.caption}>{BEFORE[at].caption}</p>
          </>
        ) : section === "island" ? (
          memory ? (
            <>
              <Illustration art={info.art} />
              <h3 className={css.title}>{info.title}</h3>
              <p className={css.date}><time dateTime={new Date(memory.at).toISOString()}>{when(memory.at)}</time>{!memory.shared && ` · ${UI.solo}`}</p>
              {memory.backfill && <p className={css.date}>{UI.dated}</p>}
              {at === 0 && live && <p className={css.date}>{UI.since(when(live.since))}</p>}
              <p className={css.caption}>{info.caption}</p>
            </>
          ) : <p className={css.empty}>{UI.emptyIsland}</p>
        ) : photos && photos[at] ? (
          <Photo key={photos[at].id} meta={photos[at]} mine={photos[at].by === role} names={names} onRemoved={() => { setPage(0); setVersion((n) => n + 1); }} />
        ) : <p className={css.empty}>{photos === null ? UI.loading : photos === false ? UI.failed : UI.emptyPhotos}</p>}
      </div>
      <div className={css.turnBar}>
        <button className="btn btn-sm !min-h-11" disabled={at <= 0} onClick={() => go(-1)}>‹ {UI.prev}</button>
        <span aria-live="polite">{count ? `${at + 1} / ${count}` : ""}</span>
        <button className="btn btn-sm !min-h-11" disabled={at >= count - 1} onClick={() => go(1)}>{UI.next} ›</button>
      </div>
      <label className={css.check}><input type="checkbox" checked={sound} onChange={(e) => { setSound(e.target.checked); try { localStorage.setItem("swy-page", e.target.checked ? "1" : "0"); } catch { /* private mode */ } }} /> {UI.sound}</label>
    </Modal>
  );
}
