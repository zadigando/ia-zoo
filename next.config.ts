import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  serverExternalPackages: ["better-sqlite3", "sharp", "pdf-parse"],
  eslint: { ignoreDuringBuilds: true },
};

export default nextConfig;
