import { networkInterfaces } from "node:os";
import type { NextConfig } from "next";

function localDevOrigins(): string[] {
  if (process.env.NODE_ENV !== "development") return [];

  try {
    return Object.values(networkInterfaces())
      .flatMap((addresses) => addresses ?? [])
      .filter(({ family, internal }) => family === "IPv4" && !internal)
      .map(({ address }) => address)
      .filter((ip) => /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(ip));
  } catch {
    // Some restricted environments do not expose network interfaces.
    return [];
  }
}

const nextConfig: NextConfig = {
  devIndicators: false,
  turbopack: { root: __dirname },
  allowedDevOrigins: [
    ...localDevOrigins(),
    ...(process.env.QR_PUBLIC_ORIGIN ? [new URL(process.env.QR_PUBLIC_ORIGIN).hostname] : []),
  ],
};

export default nextConfig;
