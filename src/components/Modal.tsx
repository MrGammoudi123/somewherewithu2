"use client";
import { createContext, useContext, useEffect, useRef } from "react";
import { T } from "@/i18n/tn";
import Icon, { type IconName } from "./Icon";

export const DialogNotice = createContext<string | undefined>(undefined);

/** Shared dialog frame: labelled, focus-aware, closes with Escape, the backdrop or a large button. */
export default function Modal({ title, icon, onClose, children, closeLabel = T.menu.close, wide }: { title: string; icon?: IconName; onClose: () => void; children: React.ReactNode; closeLabel?: string; wide?: boolean }) {
  const notice = useContext(DialogNotice);
  const close = useRef<HTMLButtonElement>(null);
  const latest = useRef(onClose);
  const box = useRef<HTMLElement>(null);
  useEffect(() => { latest.current = onClose; });
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    close.current?.focus({ preventScroll: true });
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") return latest.current();
      // Keyboard focus stays inside the dialog while it is open.
      if (e.key !== "Tab" || !box.current) return;
      const all = [...box.current.querySelectorAll<HTMLElement>("button,a[href],input,textarea,select,[tabindex]:not([tabindex='-1'])")].filter((el) => !el.hasAttribute("disabled") && el.offsetParent !== null);
      if (!all.length) return;
      const first = all[0], last = all[all.length - 1], at = document.activeElement;
      if (!box.current.contains(at) || (e.shiftKey && at === first)) { e.preventDefault(); (e.shiftKey ? last : first).focus(); }
      else if (!e.shiftKey && at === last) { e.preventDefault(); first.focus(); }
    };
    window.addEventListener("keydown", key);
    return () => { window.removeEventListener("keydown", key); before?.focus?.({ preventScroll: true }); };
  }, []);
  return (
    <div className="dialog-shade absolute inset-0 z-40 grid place-items-center bg-[#0a0d2a]/65 p-3" onClick={(e) => { e.stopPropagation(); if (e.target === e.currentTarget) onClose(); }}>
      <section ref={box} role="dialog" aria-modal="true" aria-label={title} className={`panel popin flex max-h-[88dvh] w-full flex-col p-4 ${wide ? "max-w-lg" : "max-w-sm"}`} onClick={(e) => e.stopPropagation()}>
        <header className="flex items-center justify-between gap-3">
          <h2 className="pixel-font flex min-w-0 items-center gap-2 text-xl font-semibold">{icon && <Icon name={icon} size={24} />}<span>{title}</span></h2>
          <button ref={close} className="btn btn-icon" aria-label={closeLabel} onClick={onClose}><Icon name="close" size={16} /></button>
        </header>
        {notice && <div role="status" className="scroll max-h-[18cqh] shrink-0 px-1 py-1 text-center text-sm text-[#ffe0a0]">{notice}</div>}
        <div className="scroll mt-3 min-h-0 px-1 pb-1">{children}</div>
      </section>
    </div>
  );
}
