import { describe, expect, it } from "vitest";
import { galleryCollides, SHOP_WAYPOINTS as W } from "@/game/gallery";
import { buildPath } from "@/lib/bookshop";
describe("continuous NPC routes", () => {
  it("reaches every shop waypoint without crossing solids", () => {
    const points = [W.door,W.entry,...Object.values(W.browse),...W.wait,...W.register];
    for(const a of points) for(const b of points) {
      const path=buildPath([a,b],0);
      expect(path.at(-1)).toMatchObject(b);
      for(let j=1;j<path.length;j++){
        const p=path[j-1],q=path[j],n=Math.max(1,Math.ceil(Math.hypot(p.x-q.x,p.y-q.y)*2));
        for(let i=0;i<=n;i++){
          if(galleryCollides({x:p.x+(q.x-p.x)*i/n,y:p.y+(q.y-p.y)*i/n})) throw Error("Path crosses furniture");
        }
      }
    }
  });
});
