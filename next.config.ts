import type { NextConfig } from "next";

// Isolated review builds are explicitly gated on both supported hosts.
const review = process.env.VERCEL_ENV !== "production" && process.env.CONTEXT !== "production" && (process.env.CONTEXT === "deploy-preview" || process.env.SWY_VISUAL_PREVIEW === "true");

const nextConfig: NextConfig = {
  env: { SWY_REVIEW_BUILD: review ? "true" : "false" },
  async headers() {
    const common = [
      { key: "X-Content-Type-Options", value: "nosniff" },
      // Origin only: enough for YouTube's player, nothing about the page for anyone else.
      { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
      { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
      // The review build is shown inside a frame by its host; the real world never is.
      ...(review ? [] : [{ key: "X-Frame-Options", value: "SAMEORIGIN" }]),
    ];
    return [
      { source: "/:path*", headers: common },
      // The film reel is large and never changes within a release.
      { source: "/cinema/:file*", headers: [{ key: "Cache-Control", value: "public, max-age=604800" }] },
    ];
  },
};

export default nextConfig;
