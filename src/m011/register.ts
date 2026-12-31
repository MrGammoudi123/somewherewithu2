// M011: the till opens when the customer has really arrived. Shared by server and screen.
import type { CustomerState } from "@/lib/bookshop";

/** Forgives a little clock difference between a screen and the server. */
export const ARRIVAL_SLACK_MS = 250;

export function atCounter(c: Pick<CustomerState, "path" | "phaseAt">, now: number): boolean {
  // The last waypoint has a fixed time, so a late or reconnected screen can never trap a customer.
  const arrives = c.path.length ? c.path[c.path.length - 1].at : c.phaseAt;
  return now + ARRIVAL_SLACK_MS >= arrives;
}
