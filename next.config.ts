import type { NextConfig } from "next";

// Main AdSnoop service config. Previews without Meta credentials forward
// research requests to the main service, which keeps credentials private.
const backend = "https://adsnoop-web.onrender.com";
const livePages = {
  "/": "index",
  "/christmas-ads": "christmas",
  "/black-friday-ads": "black-friday",
  "/meta-updates": "meta-updates",
  "/privacy": "privacy",
  "/information-security": "information-security",
  "/terms": "terms",
  "/data-deletion": "data-deletion",
  "/workspace": "personal-workspace",
};

const seoLive = new Set(["/christmas-ads", "/black-friday-ads", "/meta-updates"]);

const nextConfig: NextConfig = {
  async redirects() {
    return [
      // The Business Portal is hidden until Meta approves public connections.
      ...["/portal", "/live/business-portal.html"].map(source => ({ source, destination: "/", permanent: false })),
      { source: "/tracker", destination: "/my-competitors", permanent: true },
      ...Object.entries(livePages).map(([destination, file]) => ({
        source: `/live/${file}.html`,
        destination,
        permanent: true,
      })),
      { source: "/insights/angles", destination: "/angles", permanent: true },
      { source: "/insights/angles/:slug", destination: "/angles/:slug", permanent: true },
    ];
  },
  async headers() {
    return [
      // Private studio assets must not be served from a stale browser/CDN cache.
      ...["content-studio.js","content-studio-radar.js","content-studio.css"].flatMap(file => [
        { source: `/studio-assets/:version(v[0-9]+)/${file}`, headers: [{ key: "Cache-Control", value: "private, no-store, max-age=0, must-revalidate" }, { key: "X-Robots-Tag", value: "noindex" }] },
        { source: `/live/${file}`, headers: [{ key: "Cache-Control", value: "private, no-store, max-age=0, must-revalidate" }] },
      ]),
      { source: "/workspace/content-studio", headers: [{ key: "Cache-Control", value: "private, no-store, max-age=0, must-revalidate" }] },
      // Insights pages are rebuilt on every deploy; let browsers and the CDN
      // reuse them briefly. Versioned assets can be cached for a long time.
      {
        source: "/insights/:path*",
        headers: [{ key: "Cache-Control", value: "public, max-age=300, stale-while-revalidate=86400" }],
      },
      {
        source: "/insights",
        headers: [{ key: "Cache-Control", value: "public, max-age=300, stale-while-revalidate=86400" }],
      },
      ...["/insights-assets/:path*", "/insights-art/:path*"].map(source => ({
        source,
        headers: [{ key: "Cache-Control", value: "public, max-age=86400, stale-while-revalidate=604800" }],
      })),
      // The generated files are only meant to be reached through /insights.
      {
        source: "/insights-pages/:path*",
        headers: [{ key: "X-Robots-Tag", value: "noindex" }],
      },
      ...["/paid-media/:path+", "/organic-social/:path+", "/tiktok-shop/:path*", "/my-competitors/:path*"].map(source => ({ source, headers: [{ key: "X-Robots-Tag", value: "noindex" }] })),
      ...["/portal", "/live/business-portal.html"].map(source => ({ source, headers: [{ key: "X-Robots-Tag", value: "noindex" }] })),
      { source: "/workspace/:path*", headers: [{ key: "X-Robots-Tag", value: "noindex" }] },
      { source: "/workspace-landing/:path*", headers: [{ key: "X-Robots-Tag", value: "noindex" }] },
      { source: "/tracker", headers: [{ key: "X-Robots-Tag", value: "noindex" }] },
      ...["preview\\.adsnoop\\.co\\.uk", ".*\\.onrender\\.com"].map(value => ({
        source: "/:path*",
        has: [{ type: "host" as const, value }],
        headers: [{ key: "X-Robots-Tag", value: "noindex" }],
      })),
    ];
  },
  async rewrites() {
    // The AdSnoop research app is the homepage.
    const home = [
      // Versioned studio asset paths also defeat caches that ignore query strings.
      ...["content-studio.js","content-studio-radar.js","content-studio.css"].map(file => ({ source: `/studio-assets/:version(v[0-9]+)/${file}`, destination: `/live/${file}` })),
      ...Object.entries(livePages).map(([source, file]) => ({
        source,
        // Pages with live data get the latest snapshot rendered into the HTML.
        destination: seoLive.has(source) ? `/seo-live${source}` : `/live/${file}.html`,
      })),
      ...["paid-media", "organic-social"].map(area => ({source: "/" + area, destination: "/workspace-landing/" + area})),
      ...[
        "/paid-media/saved", "/paid-media/:brand/meta", "/paid-media/:brand/meta/:section(ads|creative|messaging|saved|history)",
        "/organic-social/:brand/instagram", "/organic-social/:brand/instagram/:section(posts|engagement)",
        "/tiktok-shop", "/tiktok-shop/:section(products|shops|creators|videos|trends|briefs)",
        "/tiktok-shop/:section(products|shops|creators|videos)/:entity",
        "/my-competitors", "/my-competitors/:section(mix|activity|messaging|remix|history)",
      ].map(source => ({ source, destination: "/live/index.html" })),
      // Insights hub: static pages generated by scripts/build-insights.mjs.
      { source: "/insights", destination: "/insights-pages/index.html" },
      { source: "/insights/feed.xml", destination: "/insights-pages/feed.xml" },
      { source: "/insights/category/:category", destination: "/insights-pages/category/:category.html" },
      { source: "/angles", destination: "/insights-pages/angles/index.html" },
      { source: "/angles/:slug", destination: "/insights-pages/angles/:slug.html" },
      { source: "/insights/:slug", destination: "/insights-pages/:slug.html" },
    ];
    // A service with its own Meta token uses its own API routes; a preview
    // without one forwards public research requests to the main service.
    if (process.env.META_ACCESS_TOKEN?.trim() || process.env.RENDER_SERVICE_ID === "srv-dc8rlcjrjlhs73fc6fpg") return { beforeFiles: home, afterFiles: [], fallback: [] };

    return {
      beforeFiles: [
        ...home,
        { source: "/api/ads", destination: "/api/preview-ads" },
        { source: "/api/health", destination: `${backend}/api/health` },
        { source: "/api/media", destination: `${backend}/api/media` },
        { source: "/api/formats", destination: `${backend}/api/formats` },
        { source: "/api/popular", destination: `${backend}/api/popular` },
      ],
      afterFiles: [],
      fallback: [],
    };
  },
};

export default nextConfig;
