"""Run from repository root after the isolated build. Requires Python Playwright."""
import os
from pathlib import Path
from playwright.sync_api import sync_playwright
out=Path("qa17")
out.mkdir(exist_ok=True)
def launch(pl):
    return pl.chromium.launch(executable_path=os.environ.get("CHROMIUM_BIN"),args=["--disable-webgl","--disable-gpu","--disable-dev-shm-usage"])
def load(browser,w,h):
    p=browser.new_page(viewport=dict(width=w,height=h),has_touch=w<1000)
    errors=[]
    p.on("pageerror",lambda e: errors.append(str(e)))
    p.on("request",lambda r:errors.append("network "+r.url[:80]) if r.url.startswith("http") else None)
    p.goto(Path("m017-out/rehearsal-preview/index.html").resolve().as_uri())
    p.wait_for_selector("#speed:visible")
    return p,errors
def read(p):
    return (p.locator("#review").get_attribute("data-state") or "").split(",")
def fast(p):
    assert read(p)==[""]
    assert not p.locator("#compare").is_visible()
    p.click("#speed")
    p.wait_for_selector("#compare:visible",timeout=15000)
    print("unlock",p.locator("#clock").inner_text(),read(p),flush=True)
    assert p.locator("#clock").inner_text().startswith("00:15")
def pick(p,action):
    if not p.locator("#sheet").is_visible():p.click("#tools")
    p.locator('#sheet').get_by_role("button",name=action,exact=True).click()
def check(p,expected):
    p.wait_for_function("(a)=>document.querySelector('#review').dataset.state?.startsWith(a+',')",arg=expected,timeout=7000)
    assert read(p)[4]=="0"
def run():
  with sync_playwright() as pl:
    b=launch(pl)
    for w,h in [(390,844),(844,390),(1366,768)]:
      p,errors=load(b,w,h)
      p.screenshot(path=out/f"{w}-before.png")
      fast(p)
      p.wait_for_timeout(1650)
      p.screenshot(path=out/f"{w}-hello.png")
      pick(p,"Follow")
      check(p,"Follow")
      p.wait_for_timeout(1650)
      for version in ["M017","M016"]:
        assert p.locator("#compare").inner_text()==version
        p.screenshot(path=out/f"{w}-{version}.png")
        p.click("#compare")
      p.click("#tools")
      p.screenshot(path=out/f"{w}-controls.png")
      assert p.evaluate("""()=>[...document.querySelectorAll('#review button:not([hidden])')].every(el=>el.getBoundingClientRect().height>=44)""")
      pick(p,"Iheb");pick(p,"Hug");check(p,"Hug")
      p.wait_for_timeout(1500)
      assert read(p)[6]=="host"
      p.screenshot(path=out/f"{w}-hug.png")
      pick(p,"Maram");pick(p,"Carry");check(p,"Carry")
      p.wait_for_timeout(1500)
      p.screenshot(path=out/f"{w}-carry.png")
      if w==390:
        for a in ["Hold hands","Wave","Comfort","Peekaboo","Copy me","Laugh","Shy","Rest","Nap","Bring a bloom","Explore","Catch a star"]:
          pick(p,a);check(p,a);p.wait_for_timeout(850)
          print(a,read(p),flush=True)
        pick(p,"Nap");p.wait_for_timeout(1700)
        pick(p,"Reconnect");p.wait_for_selector("#compare:visible")
        check(p,"Nap")
        pick(p,"Play as Iheb");p.wait_for_selector("#compare:visible")
        pick(p,"Follow");check(p,"Follow")
        assert read(p)[6]=="host"
        pick(p,"Solo");p.wait_for_selector("#compare:visible")
        p.wait_for_timeout(1400);p.click("#tools")
        assert not p.locator("#actions").get_by_text("Maram",exact=True).count()
        pick(p,"Hug");check(p,"Hug")
        p.screenshot(path=out/"solo.png")
      pick(p,"Follow");check(p,"Follow");p.wait_for_timeout(650)
      old=read(p)[2:4]
      if w<1000:
        rect=p.locator(".hud-joystick>div").bounding_box()
        cx,cy=rect["x"]+rect["width"]/2,rect["y"]+rect["height"]/2
        p.mouse.move(cx,cy);p.mouse.down();p.mouse.move(cx,cy+40);p.wait_for_timeout(1150);p.mouse.up()
      else:
        p.keyboard.down("ArrowDown");p.wait_for_timeout(1150);p.keyboard.up("ArrowDown")
      p.wait_for_timeout(1400)
      print(w,old,read(p),errors[:2],flush=True)
      assert old!=read(p)[2:4] and read(p)[4]=="0"
      assert not errors,errors[:4]
      p.close()
if __name__=="__main__":run()
