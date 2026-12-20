import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  images: { unoptimized: true },
  // the coin-image composer reads the brand backdrop from disk
  outputFileTracingIncludes: { "/api/studio/portrait": ["./public/art/brand/portrait-backdrop.webp"] },
  serverExternalPackages: ["sharp"],
};

export default nextConfig;
