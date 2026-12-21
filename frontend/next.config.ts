import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // The repo root has its own package-lock.json, which makes Next treat that folder as
  // the app root and fail to resolve packages such as tailwindcss. Pin it to this folder.
  turbopack: { root: __dirname },
  // transpilePackages ensures react-speech-recognition is bundled correctly
  // (ssr:false in dynamic import is the primary guard)
  transpilePackages: ["react-speech-recognition"],
  async redirects() {
    return [
      // The business page used to be a static file embedded in a frame.
      { source: "/business-site/index.html", destination: "/business", permanent: true },
    ];
  },
  async headers() {
    return [
      {
        // Serve sw.js from root scope so it can intercept all requests
        source: "/sw.js",
        headers: [
          { key: "Service-Worker-Allowed", value: "/" },
          {
            key: "Cache-Control",
            value: "no-cache, no-store, must-revalidate",
          },
        ],
      },
      {
        source: "/manifest.webmanifest",
        headers: [
          { key: "Cache-Control", value: "public, max-age=0, must-revalidate" },
        ],
      },
    ];
  },
};

export default nextConfig;
