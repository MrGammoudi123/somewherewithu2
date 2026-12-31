import {describe, expect, it, vi, afterEach} from "vitest";
import {GALLERY,GALLERY_DOOR,GALLERY_EXIT,GALLERY_FRAMES,galleryActionAt,galleryCollides,gallerySpawn,inGallery} from "@/game/gallery";
import {buildMap, collides, reachable, SPAWNS, TILE} from "@/game/map";
import {galleryUnlocked, rehearsal, eventTime} from "@/lib/midnight-server";
import {RELEASE} from "@/manual/release";
import {MIDNIGHT_AT} from "@/lib/midnight";

describe("M007.1 gallery geometry",()=>{
  it("has an accessible door and an intact solid castle facade",()=>{
    const m=buildMap();
    expect(collides(m,GALLERY_DOOR.x,GALLERY_DOOR.y)).toBe(false);
    expect(reachable(m,SPAWNS.guest).has(`${Math.floor(GALLERY_DOOR.x/TILE)},${Math.floor(GALLERY_DOOR.y/TILE)}`)).toBe(true);
    expect(collides(m,GALLERY_DOOR.x,96)).toBe(true);
    expect(galleryActionAt(GALLERY_DOOR)).toBe("enter");
    expect(galleryActionAt({x:472,y:150})).toBeNull();
  });
  it("provides separate walkable spawns and disjoint bounds",()=>{
    expect(gallerySpawn("host")).not.toEqual(gallerySpawn("guest"));
    for(const role of ["host","guest"] as const){
      expect(inGallery(gallerySpawn(role))).toBe(true);
      expect(galleryCollides(gallerySpawn(role))).toBe(false);
    }
    expect(inGallery(GALLERY_DOOR)).toBe(false);
    expect(galleryActionAt(GALLERY_EXIT)).toBe("exit");
    expect(galleryCollides({x:GALLERY.x+136,y:120})).toBe(true);
    expect(galleryCollides({x:GALLERY.x+5,y:120})).toBe(true);
    for(const f of GALLERY_FRAMES){
      expect(galleryActionAt(f)).toBe(f.id);
      expect(galleryCollides(f)).toBe(false);
    }
  });
});
describe("M007.1 server gate",()=>{
  afterEach(()=>{vi.unstubAllEnvs();vi.useRealTimers();rehearsal().at=null;});
  it("stays locked past Tunis midnight until the host schedules a release",()=>{
    vi.stubEnv("MIDNIGHT_REHEARSAL","false");
    vi.useFakeTimers();const req=new Request("http://127.0.0.1:3000/api/world/sync");
    vi.setSystemTime(MIDNIGHT_AT-1);expect(galleryUnlocked(req)).toBe(false);
    vi.setSystemTime(MIDNIGHT_AT+86400000);expect(galleryUnlocked(req)).toBe(false);
    const at=Date.now()+5000;
    const rows=[{key:RELEASE,value:at}];
    expect(galleryUnlocked(req,rows)).toBe(false);
    vi.setSystemTime(at);expect(galleryUnlocked(req,rows)).toBe(true);
    expect(galleryUnlocked(req,[{key:RELEASE,value:"invalid"}])).toBe(false);
  });
  it("shares the isolated rehearsal time and refuses remote requests and unstarted rehearsal",()=>{
    vi.stubEnv("MIDNIGHT_REHEARSAL","true");vi.stubEnv("DATABASE_URL","postgresql://127.0.0.1/arena_test");
    vi.useFakeTimers();vi.setSystemTime(MIDNIGHT_AT-100000);
    const req=new Request("http://127.0.0.1:3000/api/world/sync");
    expect(galleryUnlocked(req)).toBe(false);
    rehearsal().at=Date.now()+60000;expect(galleryUnlocked(req)).toBe(false);
    vi.setSystemTime(rehearsal().at!);expect(galleryUnlocked(req)).toBe(true);
    expect(eventTime(new Request("https://example.com/api/world/sync"))).toBeNull();
  });
});
