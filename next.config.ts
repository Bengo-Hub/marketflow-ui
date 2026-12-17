import type { NextConfig } from "next";
import withPWA from "@ducanh2912/next-pwa";
import { securityHeaders } from "./src/lib/security-headers";
import { shortPathRedirects } from "./src/lib/short-paths";

const nextConfig: NextConfig = {
  output: "standalone",
  reactStrictMode: true,
  // No "X-Powered-By: Next.js" on responses.
  poweredByHeader: false,
  // src/proxy.ts does this redirect instead, so /p/{slug}/ can be served with its slash.
  skipTrailingSlashRedirect: true,
  turbopack: {},
  async headers() {
    return securityHeaders(process.env, process.env.NODE_ENV === "development");
  },
  async redirects() {
    return shortPathRedirects(process.env);
  },
  // IndexNow's key file: /{key}.txt (8 to 128 letters, digits and dashes) is answered by
  // src/app/indexnow/[key]/route.ts, which serves only the key set in marketflow-api.
  async rewrites() {
    return [{ source: "/:key([A-Za-z0-9-]{8,128}).txt", destination: "/indexnow/:key" }];
  },
  images: {
    remotePatterns: [
      { protocol: "https", hostname: "cdn.simpleicons.org" },
      { protocol: "https", hostname: "marketflowapi.codevertexafrica.com", pathname: "/media/**" },
    ],
  },
};

const pwaConfig = withPWA({
  dest: "public",
  cacheOnFrontEndNav: true,
  aggressiveFrontEndNavCaching: true,
  reloadOnOnline: true,
  disable: true,
  workboxOptions: {
    skipWaiting: false,
    clientsClaim: true,
    disableDevLogs: true,
    runtimeCaching: [
      {
        urlPattern: /^https?.*/,
        handler: "NetworkFirst",
        options: {
          cacheName: "mf-offline",
          expiration: { maxEntries: 200 },
        },
      },
    ],
  },
});

export default pwaConfig(nextConfig);
