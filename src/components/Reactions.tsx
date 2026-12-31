"use client";
import { useState } from "react";
import { audio } from "@/game/audio";
import type { Kind, Solo } from "@/game/choreography";
import { T } from "@/i18n/tn";
import type { Role } from "@/lib/activities";
import type { Invite } from "@/lib/reactions";
import { INTERACT_TTL_MS } from "@/lib/world";
import Icon, { type IconName } from "./Icon";

/** Needs the other person's yes. */
export const TOGETHER: readonly (readonly [Kind, IconName])[] = [["hug", "hug"], ["kiss", "kiss"], ["hands", "hands"], ["dance", "dance"], ["flower", "flower"], ["comfort", "comfort"], ["laugh", "laugh"], ["five", "five"]];
/** Plays at once, for both to see. */
export const ALONE: readonly (readonly [Solo, IconName])[] = [["wave", "wave"], ["heart", "blow"], ["laugh", "smile"], ["sparkle", "cheer"], ["flower", "petals"], ["shy", "shy"], ["sad", "sad"], ["sleepy", "sleepy"]];
const iconOf = (k: Kind) => TOGETHER.find(([x]) => x === k)![1];

/** Time running out. The browser animates it; nothing re-renders while it shrinks. */
function Drain({ since, now }: { since: number; now: number }) {
  const [late] = useState(() => Math.max(0, now - since));
  return <i aria-hidden="true" className="react-drain" style={{ animationDuration: `${INTERACT_TTL_MS}ms`, animationDelay: `-${late}ms` }} />;
}

function SongButton({ wide }: { wide?: boolean }) {
  const [on, setOn] = useState(audio.songOn), label = on ? T.react.songOn : T.react.songOff;
  return (
    <button className={`btn ${wide ? "btn-sm" : "btn-icon"} ${on ? "btn-on" : ""}`} aria-pressed={on} aria-label={label} title={label} onClick={() => { audio.setSong(!on); setOn(!on); }}>
      <Icon name={on ? "music" : "mute"} size={18} />{wide && label}
    </button>
  );
}

type TrayProps = { mate: string; near: boolean; here: boolean; touch: boolean; onInvite: (k: Kind) => void; onSolo: (k: Solo) => void; onFar: () => void; onClose: () => void };
/** Everything the two of them can do, in one place: first together, then on one's own. */
export function ReactionTray({ mate, near, here, touch, onInvite, onSolo, onFar, onClose }: TrayProps) {
  return (
    <section id="reactions" aria-label={T.react.open} className="react-tray panel rise pointer-events-auto scroll">
      <div className="react-cols">
        <div role="group" aria-label={T.react.together}>
          <header className="react-head">
            <h2 className="pixel-font">{T.react.together}</h2>
            <p role="status" className={`react-place ${near ? "is-near" : ""}`}>{near ? T.react.near(mate) : here ? T.react.walk(mate) : T.react.away(mate)}</p>
          </header>
          <div className="react-grid react-duo">
            {TOGETHER.map(([k, icon], i) => (
              <button key={k} data-react-key={i + 1} className="react-tile" aria-label={T.actions[k]} aria-disabled={!near} onClick={() => (near ? onInvite(k) : onFar())}>
                <Icon name={icon} size={30} /><span>{T.actions[k]}</span>{!touch && <kbd aria-hidden="true">{i + 1}</kbd>}
              </button>
            ))}
          </div>
        </div>
        <div role="group" aria-label={T.react.alone}>
          <header className="react-head"><h2 className="pixel-font">{T.react.alone}</h2><SongButton wide /></header>
          <div className="react-grid">
            {ALONE.map(([k, icon]) => (
              <button key={k} className="react-tile" aria-label={T.emotes[k]} onClick={() => onSolo(k)}><Icon name={icon} size={24} /><span>{T.emotes[k]}</span></button>
            ))}
          </div>
        </div>
      </div>
      <button className="react-close btn btn-icon" aria-label={T.react.close} onClick={onClose}><Icon name="close" size={16} /></button>
    </section>
  );
}

/** Somebody asks. Saying no is as easy as saying yes. */
export function AskCard({ ask, mate, mateRole, now, touch, onAnswer }: { ask: Invite; mate: string; mateRole: Role; now: number; touch: boolean; onAnswer: (yes: boolean) => void }) {
  const text = T.ask[ask.kind](mate, mateRole);
  return (
    <div role="alertdialog" aria-label={text} className="react-card panel popin">
      <div className="flex items-center gap-3">
        <span className="bob shrink-0"><Icon name={iconOf(ask.kind)} size={44} /></span>
        <div className="min-w-0 text-left">
          <p className="pixel-font text-xl leading-tight">{text}</p>
          <p className="text-sm text-[#ffeedd]/75">{T.ask.sub(mate, mateRole)}</p>
        </div>
      </div>
      <div className="mt-2.5 flex">
        <button data-react-key="n" className="btn !min-h-12 flex-1" onClick={() => onAnswer(false)}>{T.actions.no}{!touch && <kbd aria-hidden="true" className="react-key">N</kbd>}</button>
        <button data-react-key="y" className="btn btn-primary !min-h-12 flex-1" onClick={() => onAnswer(true)}>{T.actions.yes}{!touch && <kbd aria-hidden="true" className="react-key">Y</kbd>}</button>
      </div>
      <Drain since={ask.at} now={now} />
    </div>
  );
}

/** I asked, and can still take it back. */
export function WaitCard({ ask, mate, now, onCancel }: { ask: Invite; mate: string; now: number; onCancel: () => void }) {
  return (
    <div className="react-card react-wait panel rise">
      <span className="bob shrink-0"><Icon name={iconOf(ask.kind)} size={28} /></span>
      <div className="min-w-0 flex-1" role="status"><p className="pixel-font text-lg leading-tight">{T.actions[ask.kind]}</p><p className="truncate text-sm text-[#ffeedd]/75">{T.react.waiting(mate)}</p></div>
      <button className="btn btn-sm !min-h-11" onClick={onCancel}>{T.react.cancel}</button>
      <Drain since={ask.at} now={now} />
    </div>
  );
}

/** While something is being played: what it is, and a way out for either of them. */
export function NowPlaying({ kind, onStop }: { kind: Kind; onStop: () => void }) {
  return (
    <div role="group" aria-label={T.react.now} className="chip rise pointer-events-auto flex items-center gap-2 py-0.5 pl-3 pr-0.5">
      <Icon name={iconOf(kind)} size={22} /><span className="pixel-font text-lg">{T.actions[kind]}</span>
      {kind === "dance" && <SongButton />}
      <button className="btn !min-h-11" onClick={onStop}>{T.react.stop}</button>
    </div>
  );
}

/** The other one looks sad: a small nudge towards the right reaction. */
export function SadNudge({ mate, mateRole, near, onComfort, onClose }: { mate: string; mateRole: Role; near: boolean; onComfort: () => void; onClose: () => void }) {
  return (
    <div role="status" className="react-card react-wait panel rise">
      <span className="bob shrink-0"><Icon name="sad" size={28} /></span>
      <p className="min-w-0 flex-1 text-sm font-bold leading-snug">{near ? T.react.sad(mate, mateRole) : T.react.walk(mate)}</p>
      {near && <button className="btn btn-primary btn-sm !min-h-11" onClick={onComfort}><Icon name="comfort" />{T.actions.comfort}</button>}
      <button className="btn btn-icon btn-sm !min-h-11" aria-label={T.menu.close} onClick={onClose}><Icon name="close" size={14} /></button>
    </div>
  );
}
