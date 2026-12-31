import { describe, expect, it } from "vitest";
import { createHash } from "node:crypto";
import { hashWithSecret, invitationDiagnostics, normalizeInvitation, readInvitationConfig } from "@/lib/invitation-config";

const env = {
  SESSION_SECRET: "synthetic-test-pepper",
  INVITE_CODE_HOST: "test-host-1",
  INVITE_CODE_GUEST: "test-guest-2",
};

describe("invitation environment", () => {
  it("keeps legacy hash format and case/space normalization", () => {
    expect(normalizeInvitation("  test-host-1  ")).toBe("TEST-HOST-1");
    const legacy = createHash("sha256").update(env.SESSION_SECRET + ":TEST-HOST-1").digest("hex");
    expect(hashWithSecret("  test-host-1 ", env.SESSION_SECRET)).toBe(legacy);
    expect(readInvitationConfig(env).host.hash).toBe(legacy);
  });
  it("reports only presence, validity and distinctness", () => {
    const report = invitationDiagnostics(env);
    expect(report).toEqual({
      host: { configured: true, valid: true },
      guest: { configured: true, valid: true },
      sessionSecret: { configured: true, valid: true },
      distinct: true,
    });
    for (const value of Object.values(env)) expect(JSON.stringify(report)).not.toContain(value);
  });
  it.each([
    { INVITE_CODE_HOST: undefined },
    { INVITE_CODE_GUEST: " " },
    { INVITE_CODE_GUEST: " TEST-HOST-1 " },
    { INVITE_CODE_HOST: "a".repeat(81) },
    { INVITE_CODE_HOST: "SWY-HOST-2026" },
    { INVITE_CODE_GUEST: "choose-a-long-code-for-her" },
    { SESSION_SECRET: undefined },
    { SESSION_SECRET: "dev-only-pepper-change-me" },
    { SESSION_SECRET: "change-me-to-64-random-hex-chars" },
  ])("fails closed for invalid configuration %#", (bad) => {
    expect(() => readInvitationConfig({ ...env, ...bad })).toThrow("Invalid invitation configuration");
  });
});
