import {describe,expect,it,vi} from "vitest";
vi.mock("@/db",()=>({db:{}}));
vi.mock("@/db/schema",()=>({worldState:{}}));
import {clientIp} from "@/lib/throttle";

describe("Vercel review compatibility",()=>{
  it("uses the Vercel client address instead of an external Netlify header",()=>{
    vi.stubEnv("VERCEL","1");
    try {
      expect(clientIp(new Request("https://unit.invalid",{headers:{
        "x-nf-client-connection-ip":"203.0.113.1",
        "x-vercel-forwarded-for":"198.51.100.1"
      }}))).toBe("198.51.100.1");
    } finally {vi.unstubAllEnvs();}
  });
  it("does not enable the simulated world on Vercel production",async()=>{
    vi.stubEnv("VERCEL_ENV","production");vi.stubEnv("SWY_VISUAL_PREVIEW","true");vi.resetModules();
    try {const {default:conf}=await import("../../next.config");expect(conf.env?.SWY_REVIEW_BUILD).toBe("false");}
    finally {vi.unstubAllEnvs();}
  });
  it("keeps the Vercel preview enabled when requested",async()=>{
    vi.stubEnv("VERCEL_ENV","preview");vi.stubEnv("CONTEXT","");vi.stubEnv("SWY_VISUAL_PREVIEW","true");vi.resetModules();
    try {const {default:conf}=await import("../../next.config");expect(conf.env?.SWY_REVIEW_BUILD).toBe("true");}
    finally {vi.unstubAllEnvs();}
  });
});
