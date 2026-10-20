import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Foto tipe subsidi perumahan tambahan admin dimuat langsung dari SiKumbang.
  images: { remotePatterns: [{ protocol: "https", hostname: "sikumbang.tapera.go.id" }] },
};

export default nextConfig;
