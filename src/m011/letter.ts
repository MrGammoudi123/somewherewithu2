import { gameRequest } from "@/lib/game-request";

/**
 * The letter without the photographs. Same endpoint, same release checks; the header only asks for
 * less. A server that does not know the header answers in full, which still contains the letter.
 * null means "request failed"; { message: "" } means there really is no letter.
 */
export async function loadLetter(): Promise<{ message: string } | null> {
  try {
    const r = await gameRequest("/api/world/memories", { cache: "no-store", headers: { "x-swy-part": "letter" } });
    if (!r.ok) return null;
    const body = (await r.json()) as { message?: unknown };
    return typeof body.message === "string" ? { message: body.message } : null;
  } catch { return null; }
}
