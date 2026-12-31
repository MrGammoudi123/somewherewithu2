"use client";
import { useState, useSyncExternalStore } from "react";
import type { GameBridge } from "@/game/bridge";
import type { NetClient } from "@/game/net";
import { T } from "@/i18n/tn";
import type { Role } from "@/lib/activities";
import { BUILTIN_FILMS, TITLE_MAX, URL_MAX, type CinemaCommand, type Film } from "@/lib/cinema";
import Icon from "../Icon";
import Modal from "../Modal";

type Props = { bridge: GameBridge; net: NetClient; names: Record<Role, string>; say: (t: string) => void; onClose: () => void };

const badge = (f: Film) => (f.source.kind === "youtube" ? T.cinema.youtube : f.source.kind === "file" ? T.cinema.fileLink : null);

/** Choosing together: both see the same shelf and the same "tonight". */
export default function FilmPicker({ bridge, net, names, say, onClose }: Props) {
  const view = useSyncExternalStore(bridge.cinema.subscribe, bridge.cinema.getView, () => null);
  const [url, setUrl] = useState("");
  const [title, setTitle] = useState("");
  const [busy, setBusy] = useState(false);
  const films = [...BUILTIN_FILMS, ...(view?.shelf ?? [])];

  async function run(cmd: CinemaCommand) {
    if (busy) return false;
    setBusy(true);
    const r = await net.cinema(cmd);
    setBusy(false);
    if (!r.ok && r.error) say(r.error);
    return r.ok;
  }
  async function add(e: React.FormEvent) {
    e.preventDefault();
    let link = url.trim();
    if (!link) return;
    if (!/^[a-z][a-z0-9+.-]*:/i.test(link)) link = `https://${link}`;
    if (await run({ type: "add", url: link, title: title.trim() || undefined })) { setUrl(""); setTitle(""); }
  }

  return (
    <Modal title={T.cinema.films} icon="film" onClose={onClose} wide>
      {view?.show && <p className="mb-2 text-xs font-bold text-[#ffd27a]">{T.cinema.endsShow}</p>}
      <ul className="space-y-1.5">
        {films.map((f) => {
          const chosen = view?.film?.id === f.id;
          return (
            <li key={f.id} className="flex items-center gap-2 bg-[#18122f] px-2 py-1.5" style={chosen ? { boxShadow: "inset 4px 0 0 0 #ffd27a" } : undefined}>
              <Icon name="film" size={22} />
              <div className="min-w-0 flex-1">
                <p className="text-sm font-bold [overflow-wrap:anywhere]">{f.title}</p>
                <p className="text-xs text-[#ffeedd]/65">{[badge(f), f.by ? T.cinema.addedBy(names[f.by]) : T.cinema.builtIn].filter(Boolean).join(" · ")}</p>
              </div>
              <button className={`btn btn-sm ${chosen ? "btn-on" : "btn-primary"}`} disabled={busy} onClick={async () => { if (await run({ type: "select", filmId: f.id })) onClose(); }}>
                {chosen ? T.cinema.picked : T.cinema.pick}
              </button>
              {f.by && <button className="btn btn-icon btn-sm" aria-label={T.cinema.remove(f.title)} disabled={busy} onClick={() => void run({ type: "remove", filmId: f.id })}><Icon name="close" size={12} /></button>}
            </li>
          );
        })}
      </ul>
      <form onSubmit={add} className="mt-3 space-y-1.5">
        <label className="block text-xs font-bold">
          {T.cinema.addUrl}
          <input className="input mt-1 !py-2" inputMode="url" autoComplete="off" spellCheck={false} placeholder={T.cinema.addUrlPh} maxLength={URL_MAX} value={url} onChange={(e) => setUrl(e.target.value)} />
        </label>
        <label className="block text-xs font-bold">
          {T.cinema.addTitle}
          <input className="input mt-1 !py-2" maxLength={TITLE_MAX} value={title} onChange={(e) => setTitle(e.target.value)} />
        </label>
        <button className="btn btn-primary w-full" disabled={busy || !url.trim()}>{T.cinema.add}</button>
      </form>
      <p className="mt-2 text-xs text-[#ffeedd]/65">{T.cinema.rights}</p>
    </Modal>
  );
}
