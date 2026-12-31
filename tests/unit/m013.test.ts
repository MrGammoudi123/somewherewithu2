import { expect, it } from "vitest";
import { qualityFor } from "@/m010/island/lite";
it("preserves the previous light effects preference", () => {
  expect(qualityFor("1", false)).toBe("Low");
  expect(qualityFor("0", false)).toBe("Balanced");
});
it("limits high effects under a power or motion constraint", () => {
  expect(qualityFor("High", true)).toBe("Low");
  expect(qualityFor("High", false)).toBe("High");
  expect(qualityFor(null, false)).toBe("Balanced");
});

import { sharedStudyPhase, type SharedStudy } from "@/m012/state";
it("keeps the same server deadline after a reconnect throughout focus and coffee", () => {
  const session: SharedStudy = { id: "demo", by: "guest", invitedAt: 500, start: 1000, minutes: 25, cancelled: false };
  const focusEnd = 1000 + 25 * 60000;
  expect(sharedStudyPhase(session, focusEnd - 1)?.kind).toBe("focus");
  expect(sharedStudyPhase(session, focusEnd)?.kind).toBe("break");
  const restored = JSON.parse(JSON.stringify(session));
  expect(sharedStudyPhase(restored, focusEnd + 120000)?.end).toBe(focusEnd + 300000);
  expect(sharedStudyPhase(restored, focusEnd + 300000)).toBeNull();
  expect(sharedStudyPhase({ ...session, cancelled: true }, focusEnd)).toBeNull();
});
