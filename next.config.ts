import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Vercel handles output automatically. Use "standalone" only for Docker/self-host.
  // output: "standalone",
  typescript: {
    ignoreBuildErrors: true,
  },
  reactStrictMode: false,
  // Allow the sandbox preview panel origin to load Next.js dev assets.
  allowedDevOrigins: ["*.space-z.ai"],
};

export default nextConfig;
