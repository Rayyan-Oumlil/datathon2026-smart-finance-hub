import { NextResponse, type NextRequest } from 'next/server';
import { tokenMatches } from '@/lib/agent/internal';
import { collectDailySlice } from '@/lib/sources/daily-signals';
import { getUniverse } from '@/lib/universe';

export const maxDuration = 120;

// Well under maxDuration: the last entries start just before the budget ends, and one can take half a minute
const SLICE_MS = 45_000;

// Called by the daily collector (agent/app/collect_signals.py) until it answers complete: true
export async function POST(req: NextRequest): Promise<NextResponse> {
    if (!tokenMatches(req.headers.get('x-internal-token'))) return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
    try {
        return NextResponse.json(await collectDailySlice(getUniverse(), SLICE_MS));
    } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        console.error('daily signals:', message);
        return NextResponse.json({ error: message }, { status: 502 });
    }
}
