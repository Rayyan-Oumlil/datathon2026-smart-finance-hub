'use client';

import { useTranslations } from 'next-intl';
import { useFmt } from '@/components/portfolio/useFmt';
import type { Comparison } from '@/lib/services/compare';

const W = 600;
const H = 180;
const STROKES = ['var(--brand)', 'var(--foreground)'] as const;

interface CompareChartProps {
    lines: NonNullable<Comparison['lines']>;
    symbols: [string, string];
}

export default function CompareChart({ lines, symbols }: CompareChartProps) {
    const t = useTranslations('Compare');
    const fmt = useFmt();
    const all = lines.index.flat();
    const low = Math.min(...all, 100);
    const span = Math.max(...all, 100) - low || 1;
    const y = (value: number) => H - ((value - low) / span) * H;
    const x = (i: number) => (i / (lines.dates.length - 1)) * W;
    const ends = lines.index.map((values) => values[values.length - 1] - 100);

    return (
        <figure>
            <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" className="h-44 w-full overflow-visible" role="img"
                aria-label={t('chart.label', { a: symbols[0], aChange: fmt.signedPct(ends[0]), b: symbols[1], bChange: fmt.signedPct(ends[1]) })}>
                <line x1={0} x2={W} y1={y(100)} y2={y(100)} stroke="var(--line-strong)" strokeDasharray="4 4" vectorEffect="non-scaling-stroke" />
                {lines.index.map((values, side) => (
                    <polyline key={symbols[side]} points={values.map((value, i) => `${x(i).toFixed(1)},${y(value).toFixed(1)}`).join(' ')} fill="none"
                        stroke={STROKES[side]} strokeWidth={2} strokeDasharray={side ? '6 3' : undefined} vectorEffect="non-scaling-stroke" />
                ))}
            </svg>
            <figcaption className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-[13px]">
                {symbols.map((symbol, side) => (
                    <span key={symbol} className="inline-flex items-center gap-2">
                        <svg width="22" height="4" aria-hidden><line x1="0" x2="22" y1="2" y2="2" stroke={STROKES[side]} strokeWidth="3" strokeDasharray={side ? '6 3' : undefined} /></svg>
                        <strong className="text-foreground">{symbol}</strong> <span className="num text-muted-foreground">{fmt.signedPct(ends[side])}</span>
                    </span>
                ))}
                <span className="ms-auto text-faint">{fmt.when(lines.dates[0])} – {fmt.when(lines.dates[lines.dates.length - 1])}</span>
            </figcaption>
        </figure>
    );
}
