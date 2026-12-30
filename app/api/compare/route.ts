import type { NextRequest } from 'next/server';
import { z } from 'zod';
import { compareAssets } from '@/lib/services/compare';
import { requestLocale, respond } from '@/lib/services/http';
import { requestScope } from '@/lib/session';

export const dynamic = 'force-dynamic';

const symbol = z.string().trim().min(1).max(20);

// GET /api/compare?a=AAPL&b=MSFT
export const GET = (req: NextRequest) => respond(async () => {
    const { a, b } = z.object({ a: symbol, b: symbol }).parse(Object.fromEntries(req.nextUrl.searchParams));
    return compareAssets([a, b], await requestLocale(req), await requestScope(req));
}, req);
