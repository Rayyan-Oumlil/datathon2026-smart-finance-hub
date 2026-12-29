import type { NextRequest } from 'next/server';
import { requestLocale, respond } from '@/lib/services/http';
import { refreshWatchlist, waitForBuild } from '@/lib/services/watchlist';
import { requestScope } from '@/lib/session';

export const maxDuration = 60;

// Once a day: { started: false, reason } when today's run for the current profile already exists (reason in the request's language)
export const POST = (req: NextRequest) => respond(async () => {
    const [locale, scope] = await Promise.all([requestLocale(req), requestScope(req)]);
    const outcome = await refreshWatchlist(locale, scope);
    await waitForBuild(scope);
    return outcome;
}, req);
