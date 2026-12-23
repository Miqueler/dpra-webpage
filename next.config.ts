import type { NextConfig } from "next";
import createNextIntlPlugin from "next-intl/plugin";
import { initOpenNextCloudflareForDev } from "@opennextjs/cloudflare";

const withNextIntl = createNextIntlPlugin("./src/i18n/request.ts");

const nextConfig: NextConfig = {
  agentRules: false,
  experimental: {
    // Otherwise every `next dev`/`next build` writes an AGENTS.md reminder block.
    agentUpgrade: false,
  },
  images: {
    remotePatterns: [
      { protocol: "https", hostname: "lh3.googleusercontent.com" },
      { protocol: "https", hostname: "*.supabase.co" },
    ],
  },
  async redirects() {
    return [
      // The achievements were called stickers, and lived here.
      {
        source: "/:locale(ca|es|en)/games/stickers",
        destination: "/:locale/games/achievements",
        permanent: true,
      },
      { source: "/games/stickers", destination: "/games/achievements", permanent: true },
    ];
  },
};

// Gives `next dev` access to Cloudflare bindings (none used today, but
// this is what the Cloudflare preview/deploy tooling expects present).
initOpenNextCloudflareForDev();

export default withNextIntl(nextConfig);
