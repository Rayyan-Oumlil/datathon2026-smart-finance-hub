import type { NextConfig } from "next";
import createNextIntlPlugin from "next-intl/plugin";

const withNextIntl = createNextIntlPlugin("./i18n/request.ts");

// The charts are TradingView's: its loader script comes from s3, its widgets run in its own frames. Next.js puts small
// inline scripts and styles in every page. The voice feature, when on, opens a socket to Amazon Transcribe.
const CONTENT_SECURITY_POLICY = [
    "default-src 'self'",
    `script-src 'self' 'unsafe-inline' https://s3.tradingview.com${process.env.NODE_ENV === 'development' ? " 'unsafe-eval'" : ''}`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob:",
    "media-src 'self' blob:",
    "connect-src 'self' wss://*.amazonaws.com:8443",
    "worker-src 'self' blob:",
    'frame-src https://*.tradingview.com https://*.tradingview-widget.com',
    "frame-ancestors 'none'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
].join('; ');

const SECURITY_HEADERS = [
    { key: 'Content-Security-Policy', value: CONTENT_SECURITY_POLICY },
    { key: 'X-Content-Type-Options', value: 'nosniff' },
    { key: 'X-Frame-Options', value: 'DENY' },
    { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
    { key: 'Permissions-Policy', value: 'camera=(), geolocation=(), payment=(), microphone=(self)' },
];

const nextConfig: NextConfig = {
    devIndicators: false,
    poweredByHeader: false,
    // One self-contained server folder, so the container image carries only what the app needs
    output: 'standalone',
    // Read at runtime by the watchlist pipeline, the stores and the translation loader (i18n/messages.ts);
    // keep them in the standalone trace
    outputFileTracingIncludes: { '/**': ['./rules/**', './data/**', './messages/**'] },
    // Files under public/assets are not fingerprinted: a day of caching, then served while refetched for a week.
    // (/_next/static is fingerprinted and already immutable; the logo route sets its own headers.)
    async headers() {
        return [{ source: '/:path*', headers: SECURITY_HEADERS }, {
            source: '/assets/:path*',
            headers: [{ key: 'Cache-Control', value: 'public, max-age=86400, stale-while-revalidate=604800' }],
        }];
    },
    async redirects() {
        return [{ source: '/dashboard', destination: '/overview', permanent: false }];
    },
    turbopack: {
        root: process.cwd(),
    },
    // No remote images: every next/image src is a local file. Allowing a public upload host here (i.ibb.co was)
    // lets anyone feed files to the image optimizer on self-hosted servers.
    eslint: {
        ignoreDuringBuilds: true,
    },
    typescript: {
        ignoreBuildErrors: true,
    }
};

export default withNextIntl(nextConfig);
