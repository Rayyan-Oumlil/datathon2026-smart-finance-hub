import type { NextRequest } from 'next/server';
import { respond } from '@/lib/services/http';
import { shareReplay } from '@/lib/services/replay';
import { requestScope } from '@/lib/session';
import { strategyProblems } from '../../strategy/problems';

export const dynamic = 'force-dynamic';

// Makes one replay readable by anyone who has its link (/shared/<id>). Same body as POST /api/replay.
export const POST = (req: NextRequest) => respond(async () => strategyProblems(req, async () => ({ id: await shareReplay(await req.json(), { scope: await requestScope(req) }) })), req);
