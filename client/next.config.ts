import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  // Self-contained server build, used later for the Docker image.
  output: 'standalone',
  // Stop `next dev` from writing AGENTS.md (AI agent notes) into the project.
  agentRules: false,
  experimental: { agentUpgrade: false },
  // This app lives inside a monorepo; keep Next from guessing a parent folder as the root.
  outputFileTracingRoot: __dirname,
  turbopack: { root: __dirname },
};

export default nextConfig;
