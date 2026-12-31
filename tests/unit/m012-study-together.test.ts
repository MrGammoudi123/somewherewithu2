import { describe, it, expect, vi } from "vitest";
import { apply, emptyLive, readLive, sharedStudyPhase, sharedStudyPending, observe, type Cmd, type Evidence, type Ctx, type Live, type Role } from "@/m012/state";
import { DemoServer } from "@/lib/demo-request";
const T = 1800000000000, step = 60_000, id = "shared-session-001";
const place = { online: true, zone: "gallery", x: 0, y: 0 };
const ctx = (now = T, over: Partial<Ctx> = {}): Ctx => ({ now, eligible: true, me: place, partner: place, ...over });
const run = (s: Live, cmd: Cmd, role: Role, c = ctx()) => {
  const result = apply(s, cmd, role, c);
  if (!result.ok) throw Error(result.code);
  return result;
};
const invite = { type: "study-invite", id, minutes: 25 } as const;
const join = { type: "study-join", id } as const;
const stop = { type: "study-end", id } as const;
describe("shared Study Together", () => {
  it("needs both online and unlocked before either can start", () => {
    expect(apply(emptyLive(T), invite, "host", ctx(T, {eligible: false}))).toEqual({ok:false,code:"locked"});
    expect(apply(emptyLive(T), invite, "host", ctx(T, {partner:{...place,online:false}}))).toEqual({ok:false,code:"alone"});
    expect(apply(emptyLive(T), {...invite,minutes:27}, "host", ctx())).toEqual({ok:false,code:"bad"});
    const a = run(emptyLive(T), invite, "host");
    expect(a.state.sharedStudy?.start).toBeNull();
    expect(a.event).toBe("waiting");
    expect(apply(a.state, join, "host", ctx())).toEqual({ok:false,code:"notyours"});
    expect(apply(a.state, join, "guest", ctx(T, {me:{...place,zone:"plaza"}}))).toEqual({ok:false,code:"place"});
    expect(apply(a.state, join, "guest", ctx(T + 91_000))).toEqual({ok:false,code:"missing"});
  });
  it("one deadline, duplicate invite and join do not restart, solo cannot interfere", () => {
    const a = run(emptyLive(T), invite, "host");
    expect(run(a.state, invite, "host", ctx(T+300)).state).toBe(a.state);
    expect(apply(a.state, {...invite,id:"shared-session-002"}, "guest", ctx())).toEqual({ok:false,code:"busy"});
    const b = run(a.state, join, "guest", ctx(T+5000));
    expect(b.state.sharedStudy?.start).toBe(T+5000);
    expect(run(b.state, join, "guest", ctx(T+9000)).state).toBe(b.state);
    expect(apply(b.state, {type:"study",kind:"focus",minutes:25}, "host", ctx(T+9000))).toEqual({ok:false,code:"busy"});
    expect(b.state.memories.filter(m => m.id==="study")).toHaveLength(1);
  });
  it("refresh/reconnect preserves focus, auto break and finish, without tick writes", () => {
    const a = run(emptyLive(T), invite, "host");
    const b = run(a.state, join, "guest", ctx(T+5000)).state;
    const back = readLive(JSON.parse(JSON.stringify(b)), T+step);
    expect(sharedStudyPhase(back.sharedStudy,T+5000+20*step)).toEqual({kind:"focus",end:T+5000+25*step,duration:25*step});
    expect(sharedStudyPhase(back.sharedStudy,T+5000+25*step)).toEqual({kind:"break",end:T+5000+30*step,duration:5*step});
    expect(sharedStudyPhase(back.sharedStudy,T+5000+30*step)).toBeNull();
    const e: Evidence = { now:T+step, online:{host:true,guest:false}, zone:{host:"plaza",guest:""}, eligible:true,eventAt:null,lanterns:{host:null,guest:null},treePlantedAt:null,served:null,dancingSince:null,filmSince:null,saleAt:null };
    expect(observe(back,e,"host")).toBeNull();
    expect(readLive({v:1,study:{host:null,guest:null}},T).sharedStudy).toBeNull();
  });
  it("decline, stale stop and cancellation are safe", () => {
    const a = run(emptyLive(T), invite,"host");
    const b = run(a.state,stop,"guest",ctx(T+500)).state;
    expect(sharedStudyPending(b.sharedStudy,T+1000)).toBe(false);
    expect(apply(b,join,"guest",ctx(T+1000))).toEqual({ok:false,code:"missing"});
    const c = run(b,{...invite,id:"new-session-002"},"host",ctx(T+1000)).state;
    expect(run(c,stop,"host",ctx(T+1100)).state).toBe(c);
  });
  it("solo start retry does not reset the deadline and remains independently usable", () => {
    const command = {type:"study",kind:"focus",minutes:25,id:"solo-session-01"} as const;
    const a = run(emptyLive(T),command,"host");
    expect(run(a.state,command,"host",ctx(T+5000)).state).toBe(a.state);
    expect(a.state.study.host?.at).toBe(T);
    expect(run(a.state,{...command,id:"solo-session-02"},"guest",ctx(T+5000)).state.study.guest?.at).toBe(T+5000);
  });
  it("duo preview transports both roles and recovers the same server time after reconnect", async () => {
    vi.useFakeTimers(); vi.setSystemTime(T);
    try {
      const s = new DemoServer(true);
      vi.setSystemTime(T+1000);
      const post = (r:Role,path:string,body:unknown) => s.request(r,path,{method:"POST",body:JSON.stringify(body)});
      const sync = (r:Role) => post(r,"/api/world/sync",{...place,dir:"up",moving:false,pose:"none"});
      await sync("host"); await sync("guest");
      expect((await post("host","/api/world/m012",invite)).ok).toBe(true);
      expect((await (await sync("guest")).json()).m012.sharedStudy.id).toBe(id);
      expect((await post("guest","/api/world/m012",join)).ok).toBe(true);
      const x = (await (await sync("host")).json()).m012.sharedStudy;
      vi.setSystemTime(T+20*step);
      const y = (await (await sync("guest")).json()).m012.sharedStudy;
      expect(x).toEqual(y);
      expect(sharedStudyPhase(y,T+26*step)?.kind).toBe("break");
      expect((await post("guest","/api/world/m012",stop)).ok).toBe(true);
      expect((await (await sync("host")).json()).m012.sharedStudy.cancelled).toBe(true);
    } finally { vi.useRealTimers(); }
  });
});
