import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  async rewrites() {
    const enabled = ["true", "1", "yes", "on"].includes(process.env.FEEDBACK_AGENT_ENABLED?.toLowerCase() ?? "");
    const configured = process.env.FEEDBACK_AGENT_SIDECAR_INTERNAL_URL;
    if (!enabled || !configured) return [];
    const sidecar = new URL(configured);
    if (sidecar.protocol !== "http:" || !["127.0.0.1", "localhost", "[::1]"].includes(sidecar.hostname)) throw new Error("Feedback Agent proxy must use a private loopback HTTP origin");
    return [{ source: "/agent-native/:path*", destination: `${sidecar.origin}/agent-native/:path*` }];
  },
};

export default nextConfig;
