'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import Panel from '@/components/Panel';
import ChangePill from '@/components/ChangePill';
import { formatDateTime } from '@/i18n/format';
import type { Today } from '@/lib/services/today';
import { api } from './logic';
import { useFmt } from './useFmt';

interface TodayCardProps {
    /** Changes whenever the portfolio was read again. */
    refreshKey: string;
}

/** What moved the simulated portfolio in the session, or why nothing did, with headlines. No position and no trade: no card. */
export default function TodayCard({ refreshKey }: TodayCardProps) {
    const t = useTranslations('Today');
    const fmt = useFmt();
    const [today, setToday] = useState<Today | null>(null);
    const [failure, setFailure] = useState<{ error: unknown } | null>(null);

    useEffect(() => {
        let gone = false;
        api<Today>('/api/portfolio/today')
            .then((answer) => { if (!gone) { setToday(answer); setFailure(null); } })
            .catch((error: unknown) => { if (!gone) setFailure({ error }); });
        return () => { gone = true; };
    }, [refreshKey]);

    if (failure) return <p role="alert" className="px-1 text-[13px] text-down">{t('failed', { error: fmt.error(failure.error) })}</p>;
    if (!today || (today.movers.length === 0 && today.trades.length === 0 && !today.quiet)) return null;
    const { market, movers, quiet, trades, newsSymbol, headlines } = today;
    const day = formatDateTime(`${market.lastSession}T12:00:00Z`, fmt.locale, { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' });
    const byRules = trades.filter((trade) => trade.origin === 'rule').length;

    return (
        <Panel title={market.open ? t('title') : t('titleClosed')} sub={market.open ? t('sub') : day} bodyClassName="flex flex-col gap-4 p-4">
            {movers.length > 0 && (
                <ul className="row-list">
                    {movers.map((mover) => (
                        <li key={mover.symbol} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2.5 text-[14px]">
                            <Link href={`/stocks/${encodeURIComponent(mover.symbol)}`} className="font-bold text-foreground underline-offset-2 hover:underline">{mover.symbol}</Link>
                            <span className="min-w-0 flex-1 truncate text-muted-foreground max-sm:hidden">{mover.name}</span>
                            <span className={`num ms-auto font-bold ${mover.dayChangeCad > 0 ? 'text-up' : 'text-down'}`}>{fmt.signedCad(mover.dayChangeCad)}</span>
                            <ChangePill value={mover.dayChangePct} />
                        </li>
                    ))}
                </ul>
            )}
            {quiet && <p className="text-[13.5px] text-foreground">{t(quiet)}</p>}
            {trades.length > 0 && <p className="text-[13.5px] text-muted-foreground">{t('trades', { count: trades.length, rules: byRules })}</p>}
            {headlines === null && <p className="text-[13px] text-faint">{t('noNewsAnswer')}</p>}
            {headlines && headlines.length > 0 && (
                <div>
                    <h3 className="kicker mb-2">{t('news', { symbol: newsSymbol ?? '' })}</h3>
                    <ul className="flex flex-col gap-2">
                        {headlines.map((headline) => (
                            <li key={headline.url} className="text-[13.5px]">
                                <a href={headline.url} target="_blank" rel="noopener noreferrer" className="font-semibold text-foreground underline underline-offset-2">{headline.title}</a>
                                <span className="block text-[12px] text-faint">{headline.source} · {fmt.when(headline.at)}</span>
                            </li>
                        ))}
                    </ul>
                    <p className="mt-2 text-[12px] text-faint">{t(movers.length > 0 ? 'newsNote' : 'newsNoteHeld')}</p>
                </div>
            )}
            {movers[0]?.price && <p className="text-[12px] text-faint">{t('prices', { source: fmt.sourceLine(movers[0].price) })}</p>}
        </Panel>
    );
}
