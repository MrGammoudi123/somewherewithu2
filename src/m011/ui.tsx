"use client";
import Icon from "@/components/Icon";
import { M011 } from "./words";

/** A quiet card under the status bar. It never takes focus, moves anybody, or covers the world. */
export function LateInvite({ onWatch, onLater }: { onWatch: () => void; onLater: () => void }) {
  return (
    <div role="status" data-late-invite="" className="panel panel-gold pointer-events-auto w-[min(88vw,19rem)] px-3 py-2">
      <p className="pixel-font flex items-center justify-center gap-2 text-sm text-[#ffe0a0]"><Icon name="lantern" size={16} />{M011.inviteTitle}</p>
      <p lang="aeb-Latn" className="mt-1 text-xs leading-snug text-[#ffeedd]">{M011.inviteLine}</p>
      <div className="mt-2 flex justify-center">
        <button className="btn btn-gold btn-sm !min-h-10" onClick={onWatch}>{M011.inviteWatch}</button>
        <button className="btn btn-sm !min-h-10" onClick={onLater}>{M011.inviteLater}</button>
      </div>
    </div>
  );
}

export function MemoryStatus({ failed, onRetry }: { failed: boolean; onRetry: () => void }) {
  return (
    <div role="status" className="mt-4 min-h-24 text-center text-sm text-[#ffe0a0]">
      <p>{failed ? M011.memoryFailed : M011.memoryLoading}</p>
      {failed && <button className="btn btn-sm mt-2 !min-h-10" onClick={onRetry}>{M011.tryAgain}</button>}
    </div>
  );
}
