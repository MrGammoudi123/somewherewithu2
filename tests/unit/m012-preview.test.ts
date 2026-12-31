import { describe, expect, it } from "vitest";
import { DemoServer } from "@/lib/demo-request";
describe("M012 isolated preview", () => {
  it("uses one shared synthetic state, including a private note and study timer", async () => {
    const s = new DemoServer(true);
    const post = (role: "host" | "guest", path: string, body: unknown) => s.request(role,path,{method:"POST",body:JSON.stringify(body)});
    const sync = (role: "host" | "guest",zone: string) => post(role,"/api/world/sync",{x:0,y:0,dir:"down",moving:false,pose:"none",zone});
    await sync("host","cafe-in");await sync("guest","cafe-in");
    const prepared = await post("host","/api/world/m012",{type:"gift",id:"demo-test-0001",kind:"note",note:"demo only"});
    expect(prepared.ok).toBe(true);
    expect((await s.request("guest","/api/world/m012?part=note&id=demo-test-0001")).status).toBe(403);
    const state = await (await sync("guest","cafe-in")).json();expect(state.m012.gifts).toHaveLength(1);
    await sync("guest","home-in");
    const collect = await post("guest","/api/world/m012",{type:"collect",id:"demo-test-0001"});
    expect(collect.ok).toBe(true);
    expect(await (await s.request("guest","/api/world/m012?part=note&id=demo-test-0001")).json()).toEqual({note:"demo only"});
    await sync("host","gallery");await sync("guest","gallery");
    expect((await post("host","/api/world/m012",{type:"study",minutes:25,kind:"focus"})).ok).toBe(true);
    expect((await post("guest","/api/world/m012",{type:"study",minutes:25,kind:"focus"})).ok).toBe(true);
    expect((await (await sync("host","gallery")).json()).m012.study.guest.minutes).toBe(25);
    expect((await s.request("host","/api/world/m012/photos")).ok).toBe(true);
  });
});
