import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // The previous (request-time by default) rendering model: almost every app page reads the
  // signed-in user, and the landing page is static either way. See docs/ARCHITECTURE.md.
  cacheComponents: false,
  // A self-contained server (.next/standalone) to run on the owner's own server (docs/SERVER.md).
  output: "standalone",
  // Database drivers that load native or WebAssembly files at run time stay out of the bundle.
  serverExternalPackages: ["@electric-sql/pglite", "postgres"],
  poweredByHeader: false,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  // The signed-in pages used to live under /app.
  async redirects() {
    return [
      { source: "/app", destination: "/my-aim", permanent: true },
      { source: "/app/progress", destination: "/my-aim", permanent: true },
      { source: "/app/settings", destination: "/settings", permanent: true },
      { source: "/app/clips/:id", destination: "/clips/:id", permanent: true },
    ];
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
        ],
      },
    ];
  },
};

export default nextConfig;
