"use client";
import { useEffect, useState } from "react";
import { T } from "@/i18n/tn";
import Backdrop from "./Backdrop";

/** Short title sequence shown once, after the first invitation is accepted. */
export default function Intro({ name, onDone }: { name: string; onDone: () => void }) {
  const lines = T.intro.lines;
  const [n, setN] = useState(0);
  useEffect(() => {
    if (n >= lines.length) return;
    const t = setTimeout(() => setN((v) => v + 1), 2100);
    return () => clearTimeout(t);
  }, [n, lines.length]);
  const done = n >= lines.length;
  return (
    <Backdrop>
      <div className="max-w-md text-center">
        <p className="pixel-font mb-7 text-lg text-[#ffc4da]">{T.intro.welcome(name)}</p>
        <div className="pixel-font min-h-44 space-y-3 text-2xl leading-snug sm:text-3xl" style={{ textShadow: "0 3px 0 #2a2058" }}>
          {lines.slice(0, n + 1).map((l, i) => <p key={i} className="fadeup">{l}</p>)}
        </div>
        <div className="mt-8 flex flex-col items-center gap-3">
          <button className={`btn btn-primary !min-h-12 !px-7 text-lg transition-opacity duration-700 ${done ? "opacity-100" : "opacity-0"}`} onClick={onDone} disabled={!done}>{T.intro.go}</button>
          {!done && <button className="btn btn-sm" onClick={onDone}>{T.intro.skip}</button>}
        </div>
      </div>
    </Backdrop>
  );
}
