import type { NextRequest } from 'next/server';
import { requestLocale, respond } from '@/lib/services/http';
import { awaitWatchlist } from '@/lib/services/watchlist';
import { requestScope } from '@/lib/session';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

// Per-visitor data: never stored by a shared cache (CloudFront, proxies). The browser asks again each time
// (no max-age), so a view after a trade is never an older copy; speed comes from the server-side caches instead.
const PRIVATE = { 'Cache-Control': 'private, no-cache', Vary: 'Cookie' };
const withHeaders = (res: Response) => {
    for (const [name, value] of Object.entries(PRIVATE)) res.headers.set(name, value);
    return res;
};

// With no run for today it builds one and waits for it (a second or two); a first collection, which takes minutes,
// answers building: true after 25 s.
// Every sentence is in the request's language, re-rendered from the logged run whatever language it was computed in.
export const GET = async (req: NextRequest) => withHeaders(await respond(async () => {
    const [locale, scope] = await Promise.all([requestLocale(req), requestScope(req)]);
    return awaitWatchlist(locale, scope);
}, req));
