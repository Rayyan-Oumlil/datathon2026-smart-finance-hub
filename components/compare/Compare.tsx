'use client';

import { useEffect, useState } from 'react';
import { useTranslations } from 'next-intl';
import Panel from '@/components/Panel';
import AssetSearch, { type Asset } from '@/components/portfolio/xray/AssetSearch';
import { api } from '@/components/portfolio/logic';
import { useFmt } from '@/components/portfolio/useFmt';
import type { Comparison } from '@/lib/services/compare';
import CompareChart from './CompareChart';
import CompareTable from './CompareTable';

const EXAMPLES: Asset[] = [{ symbol: 'AAPL', name: 'Apple' }, { symbol: 'MSFT', name: 'Microsoft' }, { symbol: 'RY.TO', name: 'Royal Bank of Canada' }, { symbol: 'XIU.TO', name: 'iShares S&P/TSX 60' }];
type Pair = [Asset | null, Asset | null];

/** Two assets side by side. Facts from their sources and the visitor's own checks, never a ranking. */
export default function Compare({ initial }: { initial: Pair }) {
    const t = useTranslations('Compare');
    const fmt = useFmt();
    const [pair, setPair] = useState<Pair>(initial);
    const [result, setResult] = useState<Comparison | null>(null);
    const [failure, setFailure] = useState<{ error: unknown } | null>(null);
    const [a, b] = pair.map((asset) => asset?.symbol);
    const same = a !== undefined && a === b;

    useEffect(() => {
        setResult(null);
        setFailure(null);
        const query = new URLSearchParams({ ...(a ? { a } : {}), ...(b ? { b } : {}) }).toString();
        window.history.replaceState(null, '', query ? `/compare?${query}` : '/compare');
        if (!a || !b || a === b) return;
        let gone = false;
        api<Comparison>(`/api/compare?${query}`)
            .then((answer) => { if (!gone) setResult(answer); })
            .catch((error: unknown) => { if (!gone) setFailure({ error }); });
        return () => { gone = true; };
    }, [a, b]);

    const suggestions = (other: string | undefined) => EXAMPLES.filter((asset) => asset.symbol !== other);
    return (
        <>
            <header className="page-head"><div><h1 className="page-title">{t('title')}</h1><p className="page-sub">{t('sub')}</p></div></header>
            <Panel title={t('pick')} bodyClassName="grid gap-4 p-4 sm:grid-cols-2">
                <AssetSearch value={pair[0]} onChange={(asset) => setPair([asset, pair[1]])} held={suggestions(b)} />
                <AssetSearch value={pair[1]} onChange={(asset) => setPair([pair[0], asset])} held={suggestions(a)} />
            </Panel>
            {same && <p role="status" className="px-1 text-[13.5px] text-muted-foreground">{t('same')}</p>}
            {failure && <p role="alert" className="px-1 text-[13.5px] text-down">{t('failed', { error: fmt.error(failure.error) })}</p>}
            {a && b && !same && !result && !failure && <div className="hatch" aria-busy="true"><div className="card p-5 text-[13.5px] text-faint">{t('loading')}</div></div>}
            {result && (
                <>
                    {result.lines && <Panel title={t('chart.title')} sub={t('chart.sub')} bodyClassName="p-4"><CompareChart lines={result.lines} symbols={[result.sides[0].symbol, result.sides[1].symbol]} /></Panel>}
                    <Panel title={t('table.title')} sub={t('table.sub')} bodyClassName="overflow-hidden"><CompareTable result={result} /></Panel>
                </>
            )}
        </>
    );
}
