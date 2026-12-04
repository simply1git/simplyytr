import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  experimental: {
    cpus: 1,
    workerThreads: false,
    agentUpgrade: "security"
  } as any
};

export default nextConfig;
