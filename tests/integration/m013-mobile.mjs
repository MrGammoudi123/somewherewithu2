// Run a SWY_VISUAL_PREVIEW=true build on localhost. Requires an external Playwright installation.
import { createRequire } from "node:module";
import assert from "node:assert/strict";
const { chromium } = createRequire(import.meta.url)(process.env.SWY_PLAYWRIGHT_MODULE || "playwright");
const browser = await chromium.launch({ headless: true });
try {
  const page = await browser.newPage({ isMobile: true, hasTouch: true, viewport: { width: 320, height: 568 } });
  const blocked = [], errors = [];
  page.on("pageerror", error => errors.push(error.message));
  await page.route("**/*", route => {
    const url = new URL(route.request().url());
    if (url.hostname === "127.0.0.1" && !url.pathname.startsWith("/api/")) return route.continue();
    blocked.push(url.pathname);
    return route.abort();
  });
  const base = "http://127.0.0.1:3433/rehearsal-preview?";
  const tap = (screen, name) => screen.getByRole("button", { name, exact: true }).first().tap();
  await page.goto(base + "place=study&frame");
  await page.getByRole("button", { name: "Study corner" }).waitFor();
  for (const [width,height] of [[320,568],[360,800],[390,844],[430,932],[568,320],[844,390],[768,1024],[1366,768]]) {
    await page.setViewportSize({ width, height });
    await page.waitForTimeout(500);
    const failures = await page.evaluate(() => {
      const buttons = [...document.querySelectorAll("button,input,.hud-joystick > div")].filter(b => b.checkVisibility({visibilityProperty:true}));
      return buttons.filter(b => {
        const r = b.getBoundingClientRect();
        if (r.width < 44 || r.height < 44 || r.x < 0 || r.right > innerWidth || r.y < 0 || r.bottom > innerHeight) return true;
        if (!b.contains(document.elementFromPoint(r.x + r.width/2, r.y + r.height/2))) return true;
        return buttons.some(other => {
          if (other === b) return false;
          const a = other.getBoundingClientRect();
          return Math.min(a.right,r.right) > Math.max(a.x,r.x) && Math.min(a.bottom,r.bottom) > Math.max(a.y,r.y);
        });
      }).map(b => b.ariaLabel || b.innerText || b.tagName);
    });
    assert.deepEqual(failures, [], width + "px");
    await tap(page, "Study corner");
    const dialog = page.getByRole("dialog", { name: "Study corner" });
    await dialog.waitFor();
    assert(await dialog.evaluate(el => el.scrollWidth <= el.clientWidth));
    await page.keyboard.press("Escape");
    await dialog.waitFor({ state: "hidden" });
    console.log("PASS study targets and dialog", width, height);
  }
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(base + "place=study&duo");
  const guest = page.frameLocator("iframe").first(), host = page.frameLocator("iframe").last();
  await tap(guest, "Study corner");
  await tap(host, "Study corner");
  await tap(host, "Invite · 25 min");
  await tap(guest, "Join session");
  for (const screen of [guest,host]) await screen.locator("output").first().waitFor();
  const seconds = async screen => (await screen.locator("output").first().innerText()).split(":").map(Number).reduce((a,b) => a*60+b,0);
  assert(Math.abs(await seconds(guest) - await seconds(host)) <= 1);
  await tap(guest, "Stop timer");
  await host.locator("output").first().waitFor({ state: "hidden" });
  console.log("PASS shared invitation, matched timers and stop");
  assert.deepEqual(blocked, []);
  assert.deepEqual(errors, []);
} finally { await browser.close(); }
