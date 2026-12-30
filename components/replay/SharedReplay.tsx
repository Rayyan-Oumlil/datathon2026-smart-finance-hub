'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { Info } from 'lucide-react';
import { useTranslations } from 'next-intl';
import LanguageSwitcher from '@/components/LanguageSwitcher';
import Panel from '@/components/Panel';
import { StrategySummary } from '@/components/strategy';
import type { ReplayOrder, ReplayResult } from '@/lib/replay/engine/types';
import Comparison from './Comparison';
import EventDetail from './EventDetail';
import ReplayChart, { type BenchId } from './ReplayChart';
import { Caveats, SummaryText } from './Summary';
import { usePlayer } from './usePlayer';
import { useReplayFmt } from './useReplayFmt';

/** A replay opened from its link: read only, no profile needed. */
export default function SharedReplay({ result }: { result: ReplayResult }) {
    const t = useTranslations('Replay');
    const f = useReplayFmt();
    const player = usePlayer();
    const [benches, setBenches] = useState<BenchId[]>([]);
    const [selected, setSelected] = useState<number | null>(null);
    const orders = useMemo(() => new Map(result.orders.map((order) => [order.id, order] as [string, ReplayOrder])), [result]);
    const { reset } = player;
    useEffect(() => reset(result.dates.length), [reset, result]);
    const { strategy, portfolio, capitalCad, feePerOrderCad } = result.params;

    return (
        <main className="mx-auto flex w-full max-w-5xl flex-col gap-4 px-4 py-6">
            <header className="flex flex-wrap items-center justify-between gap-3">
                <Link href="/" className="text-[19px] font-bold tracking-[-0.03em] text-foreground">Smart <span className="text-brand-ink">Finance Hub</span></Link>
                <div className="flex items-center gap-2"><LanguageSwitcher /><Link href="/" className="btn btn-primary">{t('share.try')}</Link></div>
            </header>
            <div>
                <h1 className="page-title">{t('share.title')}</h1>
                <p className="page-sub">
                    {t('ids.window', { from: f.date(result.window.from), to: f.date(result.window.to), days: f.num(result.window.tradingDays) })}
                    {' · '}{t('ids.capital', { amount: f.money(capitalCad), fee: f.money(feePerOrderCad, 2) })}
                </p>
                <p className="mt-2 flex flex-wrap gap-1.5">{portfolio.map((line) => <span key={line.symbol} className="pill">{line.symbol} {f.num(line.weightPct, 1)} %</span>)}</p>
            </div>
            <p className="flex items-center gap-2 rounded-[12px] border border-line bg-card px-3.5 py-2.5 text-[13px] font-semibold text-foreground" role="note">
                <Info className="size-4 flex-none text-brand" aria-hidden />{t('page.label')}
            </p>
            <Panel title={t('chart.title')} sub={t('chart.sub')} bodyClassName="p-4">
                <ReplayChart result={result} player={player} benches={benches} selected={selected} onSelect={setSelected}
                    onToggleBench={(id) => setBenches((shown) => (shown.includes(id) ? shown.filter((x) => x !== id) : [...shown, id]))} />
                {selected !== null && <div className="mt-4"><EventDetail result={result} eventIndex={selected} ordersById={orders} onSelect={setSelected} /></div>}
            </Panel>
            <Panel title={t('summary.title')} sub={t('summary.sub')} bodyClassName="p-4">
                {strategy.rules.length > 0 && <div className="mb-4"><StrategySummary strategy={{ name: strategy.name || t('ids.unnamed'), rules: strategy.rules }} /></div>}
                <SummaryText result={result} />
            </Panel>
            <Panel title={t('compare.title')} sub={t('compare.sub')} bodyClassName="p-4"><Comparison result={result} /></Panel>
            <Panel title={t('caveats.title')} bodyClassName="p-4"><Caveats result={result} /></Panel>
        </main>
    );
}
