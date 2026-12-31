"use client";
import { useRef, useState } from "react";
import type { MidnightState } from "@/lib/midnight";
import { gameRequest } from "@/lib/game-request";
import { validShowCode } from "./pin";

export default function StartShow({ started }: { started: (sample: MidnightState) => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [busy, setBusy] = useState(false);
  const [setup, setSetup] = useState<boolean | null>(null);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);
  const endpoint = "/api/world/show";
  return (
    <>
      <button
        type="button"
        className="btn btn-sm btn-gold absolute left-1/2 top-[max(3.6rem,calc(env(safe-area-inset-top)+3.4rem))] z-10 -translate-x-1/2 whitespace-nowrap sm:top-2.5"
        onClick={async () => {
          setError("");
          setSetup(null);
          setSaved(false);
          setBusy(true);
          dialog.current?.showModal();
          try {
            const r = await gameRequest(endpoint, { cache: "no-store" });
            if (!r.ok) throw Error();
            setSetup(!(await r.json()).configured);
          } catch {
            setError("Unable to check settings. Close and try again.");
          } finally {
            setBusy(false);
          }
        }}
      >
        Start New Year
      </button>
      <dialog
        ref={dialog}
        aria-labelledby="show-title"
        className="m-auto w-[min(90vw,22rem)] rounded-xl bg-[#2b2352] p-5 text-[#fff3e0] backdrop:bg-black/60"
        onCancel={(e) => {
          if (busy) e.preventDefault();
        }}
        onClose={(e) => e.currentTarget.querySelector("form")?.reset()}
      >
        {process.env.SWY_REVIEW_BUILD === "true" && <p className="text-sm text-amber-200">Review only. Use a dummy password. Reloading resets this trial.</p>}
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (busy || setup === null || saved) return;
            const form = e.currentTarget;
            const data = new FormData(form);
            const code = data.get("code");
            if (!validShowCode(code)) { setError("Use a four-digit PIN or a password of at least eight characters."); return; }
            if (setup && code !== data.get("confirm")) {
              setError("Passwords do not match.");
              return;
            }
            form.reset();
            setBusy(true);
            setError("");
            try {
              const r = await gameRequest(endpoint, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ action: setup ? "setup" : "launch", code }),
              });
              const reply = await r.json();
              if (!r.ok) {
                setError(
                  r.status === 409 ? "Password already set. Close and reopen." : (reply.error ?? "Unable to confirm."),
                );
                return;
              }
              if (setup) {
                setSaved(true);
                return;
              }
              if (!reply.eventAt) throw Error("Missing start");
              dialog.current?.close();
              started(reply);
            } catch {
              setError("Unable to confirm. Check your connection and retry.");
            } finally {
              setBusy(false);
            }
          }}
        >
          <h2 id="show-title" className="pixel-font text-2xl">
            {saved ? "Password saved" : setup ? "Set show password" : "Start New Year"}
          </h2>
          {saved ? (
            <p className="my-3">The show is still paused. Open Start New Year when you are ready.</p>
          ) : (
            setup !== null && (
              <>
                <p className="my-3 text-sm">
                  {setup
                    ? "Choose a separate four-digit PIN or a password of 8–128 characters. Saving it will not start the show."
                    : "Both players will get a five-second countdown. The show and surprises will unlock together. This cannot be undone."}
                </p>
                {["code", ...(setup ? ["confirm"] : [])].map((name) => (
                  <label key={name}>
                    {name === "code" ? "Show password" : "Confirm password"}
                    <input
                      className="my-2 block w-full rounded-lg bg-[#181332] p-3"
                      type="password"
                      name={name}
                      minLength={4}
                      maxLength={128}
                      required
                      autoComplete={setup ? "new-password" : "off"}
                      disabled={busy}
                    />
                  </label>
                ))}
              </>
            )
          )}
          <p role="alert">{error}</p>
          <div className="mt-3 flex justify-between gap-2">
            <button className="btn btn-sm" type="button" disabled={busy} onClick={() => dialog.current?.close()}>
              {saved || setup === null ? "Close" : "Cancel"}
            </button>
            {!saved && setup !== null && (
              <button className="btn btn-sm btn-gold" disabled={busy}>
                {busy ? "Checking…" : setup ? "Save password" : "Start show"}
              </button>
            )}
          </div>
        </form>
      </dialog>
    </>
  );
}
