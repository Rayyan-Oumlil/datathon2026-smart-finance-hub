import type { NextRequest } from 'next/server';
import { requestLocale, respond } from '@/lib/services/http';
import { getToday } from '@/lib/services/today';
import { requestScope } from '@/lib/session';

export const dynamic = 'force-dynamic';

export const GET = (req: NextRequest) => respond(async () => getToday(await requestLocale(req), await requestScope(req)), req);
