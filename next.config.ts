import type { NextConfig } from "next";
import { PUBLIC_SUPABASE_URL } from "./lib/supabase-public";

const supabaseUrl = new URL(process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() || PUBLIC_SUPABASE_URL);
const supabaseHost = supabaseUrl.hostname;

const nextConfig: NextConfig = {
  // Browser tests build a second copy wired to the mock Supabase (tests/mock-supabase).
  distDir: process.env.NEXT_DIST_DIR || ".next",
  trailingSlash: true,
  // Security headers on every response.
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          // Other sites cannot show our pages in a frame (clickjacking).
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Content-Security-Policy", value: "frame-ancestors 'none'" },
          // Browsers use the file type we send, never a guess.
          { key: "X-Content-Type-Options", value: "nosniff" },
          // Other sites see only that a visitor came from vicecityfeed.com.
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          // Device features: the microphone is for voice messages; the rest are off.
          {
            key: "Permissions-Policy",
            value: "camera=(), geolocation=(), microphone=(self), payment=(), usb=(), browsing-topics=()",
          },
        ],
      },
    ];
  },
  images: {
    remotePatterns: [
      {
        protocol: supabaseUrl.protocol === "http:" ? "http" : "https",
        hostname: supabaseHost,
        ...(supabaseUrl.port ? { port: supabaseUrl.port } : {}),
        pathname: "/storage/v1/object/public/**",
      },
    ],
  },
  experimental: {
    // Keep pages you have visited in the browser for 30s, so switching back
    // to a tab is instant instead of waiting on the server again.
    staleTimes: { dynamic: 30 },
    // Lets a link load a page's data as soon as you hover or touch it. Only
    // links with the `unstable_dynamicOnHover` prop do this (navigation tabs,
    // the account menu and the inbox's chats).
    dynamicOnHover: true,
    serverActions: {
      // Posts carry up to 4 images (resized in the browser, max 5 MB each).
      bodySizeLimit: "21mb",
    },
  },
  async redirects() {
    return [
      { source: "/settings", destination: "/settings/profile/", permanent: false },
      // Notifications and Chat moved under Social.
      { source: "/notifications", destination: "/social/notifications/", permanent: true },
      { source: "/messages", destination: "/social/messages/", permanent: true },
      { source: "/messages/:id", destination: "/social/messages/:id/", permanent: true },
      // Social is called Snapmatic; its pages stay at /social/ so shared links keep working.
      { source: "/snapmatic", destination: "/social/", permanent: false },
    ];
  },
  reactStrictMode: true,
  poweredByHeader: false,
};

export default nextConfig;
