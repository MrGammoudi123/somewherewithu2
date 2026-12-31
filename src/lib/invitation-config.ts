import { createHash } from "node:crypto";

export const normalizeInvitation = (code: string) => code.trim().toUpperCase();

const exampleCodes = new Set([
  "SWY-HOST-2026", "SWY-GUEST-2026",
  "CHOOSE-A-LONG-CODE-FOR-HIM", "CHOOSE-A-LONG-CODE-FOR-HER",
]);

function validCode(code: string | undefined): boolean {
  if (!code) return false;
  const normalized = normalizeInvitation(code);
  return normalized.length >= 4 && normalized.length <= 80 && !exampleCodes.has(normalized);
}

function validSecret(secret: string | undefined): boolean {
  return Boolean(secret?.trim() && secret.trim() !== "dev-only-pepper-change-me" &&
    secret.trim() !== "change-me-to-64-random-hex-chars");
}

/** Safe metadata only: never contains any secret, hash, or code fragment. */
export function invitationDiagnostics(env: Readonly<Record<string, string | undefined>> = process.env) {
  const host = env.INVITE_CODE_HOST;
  const guest = env.INVITE_CODE_GUEST;
  const secret = env.SESSION_SECRET;
  return {
    host: { configured: Boolean(host?.trim()), valid: validCode(host) },
    guest: { configured: Boolean(guest?.trim()), valid: validCode(guest) },
    sessionSecret: { configured: Boolean(secret?.trim()), valid: validSecret(secret) },
    distinct: Boolean(host && guest && normalizeInvitation(host) !== normalizeInvitation(guest)),
  };
}

export function sessionSecret(env: Readonly<Record<string, string | undefined>> = process.env): string {
  const secret = env.SESSION_SECRET;
  if (!validSecret(secret)) throw new Error("SESSION_SECRET must be explicitly configured");
  return secret!;
}

/** Preserve the existing hash format for both invitations and existing sessions. */
export function hashWithSecret(value: string, secret: string): string {
  return createHash("sha256").update(secret + ":" + normalizeInvitation(value)).digest("hex");
}

export function readInvitationConfig(env: Readonly<Record<string, string | undefined>> = process.env) {
  const status = invitationDiagnostics(env);
  if (!status.host.valid || !status.guest.valid || !status.sessionSecret.valid || !status.distinct) {
    throw new Error("Invalid invitation configuration; check server environment");
  }
  const secret = sessionSecret(env);
  return {
    host: {
      name: env.PLAYER_HOST_NAME ?? "Him",
      hash: hashWithSecret(env.INVITE_CODE_HOST!, secret),
    },
    guest: {
      name: env.PLAYER_GUEST_NAME ?? "Her",
      hash: hashWithSecret(env.INVITE_CODE_GUEST!, secret),
    },
  };
}

/** Codes short enough to be worth replacing. They keep working: nobody is locked out by surprise. */
export function weakInvitations(env: Readonly<Record<string, string | undefined>> = process.env): ("host" | "guest")[] {
  return (["host", "guest"] as const).filter((r) => normalizeInvitation(env[r === "host" ? "INVITE_CODE_HOST" : "INVITE_CODE_GUEST"] ?? "").length < 12);
}
