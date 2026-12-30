'use client';

import Link from 'next/link';
import { Check, X } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useFmt } from '@/components/portfolio/useFmt';
import { filterLabel } from '@/components/watchlist/format';
import { formatMoney, formatNumber } from '@/i18n/format';
import type { Sourced } from '@/lib/domain/types';
import type { Comparison, CompareSide } from '@/lib/services/compare';

/** One line per fact, one column per asset; a value nobody gave stays "not available". */
export default function CompareTable({ result }: { result: Comparison }) {
    const t = useTranslations('Compare');
    const names = useTranslations('Watchlist');
    const fmt = useFmt();
    const num = (value: number, digits = 2) => formatNumber(value, fmt.locale, { maximumFractionDigits: digits });
    const of = (sourced: Sourced | null, show: (value: number) => string) => (sourced ? show(sourced.value) : null);

    const rows: Array<[string, (side: CompareSide) => string | null]> = [
        ['price', (side) => of(side.price, (value) => formatMoney(value, side.price?.currency ?? 'USD', fmt.locale))],
        ['today', (side) => of(side.changePercent, fmt.signedPct)],
        ['return1m', (side) => side.returns['1m'] === null ? null : fmt.signedPct(side.returns['1m'])],
        ['return3m', (side) => side.returns['3m'] === null ? null : fmt.signedPct(side.returns['3m'])],
        ['return1y', (side) => side.returns['1y'] === null ? null : fmt.signedPct(side.returns['1y'])],
        ['worstFall', (side) => side.worstFall1y === null ? null : fmt.signedPct(side.worstFall1y)],
        ['volatility', (side) => of(side.facts.volatility1y, (value) => fmt.share(value * 100))],
        ['beta', (side) => of(side.facts.beta, (value) => num(value))],
        ['pe', (side) => of(side.facts.pe, (value) => num(value, 1))],
        ['growth', (side) => of(side.facts.revenueGrowthPct, fmt.signedPct)],
        ['marketCap', (side) => of(side.facts.marketCapUsd, (value) => formatMoney(value, 'USD', fmt.locale, { notation: 'compact', maximumFractionDigits: 1 }))],
    ];
    const sources = [...new Set(result.sides.flatMap((side) => [side.price, side.closes, ...Object.values(side.facts)].flatMap((sourced) => (sourced ? [fmt.sourceLine(sourced)] : []))))];

    return (
        <>
            <table className="w-full table-fixed text-[13.5px]">
                <thead>
                    <tr className="border-b border-line">
                        <td className="w-[36%] p-3" />
                        {result.sides.map((side) => (
                            <th key={side.symbol} scope="col" className="p-3 text-start align-top">
                                <Link href={`/stocks/${encodeURIComponent(side.symbol)}`} className="font-bold text-foreground underline-offset-2 hover:underline">{side.symbol}</Link>
                                <span className="block text-[12px] font-normal text-faint">{side.name}</span>
                            </th>
                        ))}
                    </tr>
                </thead>
                <tbody>
                    {rows.map(([id, show]) => (
                        <tr key={id} className="border-b border-line">
                            <th scope="row" className="p-3 text-start font-normal text-muted-foreground">{t(`rows.${id}`)}</th>
                            {result.sides.map((side) => {
                                const value = show(side);
                                return <td key={side.symbol} className={value ? 'num p-3 font-semibold text-foreground' : 'p-3 text-[12.5px] text-faint'}>{value ?? t('none')}</td>;
                            })}
                        </tr>
                    ))}
                    <tr>
                        <th scope="row" className="p-3 text-start align-top font-normal text-muted-foreground">{t('rows.profile')}</th>
                        {result.sides.map((side) => (
                            <td key={side.symbol} className="p-3 align-top">
                                <p className="font-semibold text-foreground">{t('passed', { pass: side.checks.filter((check) => check.pass).length, all: side.checks.length })}</p>
                                <ul className="mt-2 flex flex-col gap-2 text-[12.5px]">
                                    {side.checks.map((check, i) => (
                                        <li key={i} className="flex gap-1.5">
                                            {check.pass ? <Check className="mt-0.5 size-3.5 flex-none text-up" aria-label={t('pass')} /> : <X className="mt-0.5 size-3.5 flex-none text-down" aria-label={t('fail')} />}
                                            <span className="min-w-0 text-muted-foreground">{check.pass ? filterLabel(names, check.filter) : check.detail}</span>
                                        </li>
                                    ))}
                                </ul>
                            </td>
                        ))}
                    </tr>
                </tbody>
            </table>
            <div className="border-t border-line p-3 text-[12px] leading-relaxed text-faint">
                {result.correlation1y !== null && <p className="mb-1 text-[13px] text-muted-foreground">{t('together', { value: num(result.correlation1y) })}</p>}
                <p>{t('sources', { list: sources.join(' · ') })}</p>
            </div>
        </>
    );
}
