'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Bell } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useFmt } from '@/components/portfolio/useFmt';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { cn } from '@/lib/utils';
import { useRuleWatch } from './RuleWatch';

const SEEN_KEY = 'nsfh-rule-alerts-seen';

interface RuleAlertsProps {
    /** 'item' is a line of the side menu, 'button' the round one of the phone's top bar. */
    look: 'item' | 'button';
    className?: string;
}

/** What the visitor's rules did, and the rules whose trigger was reached without a trade, each with its reason. */
export default function RuleAlerts({ look, className }: RuleAlertsProps) {
    const t = useTranslations('Alerts');
    const fmt = useFmt();
    const { evaluation } = useRuleWatch();
    const [open, setOpen] = useState(false);
    const [seen, setSeen] = useState('');
    useEffect(() => { try { setSeen(localStorage.getItem(SEEN_KEY) ?? ''); } catch { /* storage blocked: everything counts as new */ } }, []);

    const acted = evaluation?.recent ?? [];
    const blocked = (evaluation?.checks ?? []).filter((check) => check.hit && !check.fired);
    const unseen = acted.filter((trade) => trade.at > seen).length;
    const newest = acted[0]?.at;

    // Whatever arrives while the list is open has been seen
    useEffect(() => {
        if (!open || !newest) return;
        setSeen(newest);
        try { localStorage.setItem(SEEN_KEY, newest); } catch { /* storage blocked: applies for this visit */ }
    }, [open, newest]);

    const badge = unseen > 0 && <span className="num grid h-5 min-w-5 place-items-center rounded-full bg-brand px-1.5 text-[11px] font-bold text-on-brand" aria-hidden>{unseen}</span>;
    return (
        <Popover open={open} onOpenChange={setOpen}>
            <PopoverTrigger aria-label={t('open', { count: unseen })} className={cn(look === 'item' ? 'side-item w-full text-start' : 'chrome-btn relative', className)}>
                <Bell />
                {look === 'item' ? <><span className="flex-1">{t('title')}</span>{badge}</> : badge && <span className="absolute -end-1 -top-1">{badge}</span>}
            </PopoverTrigger>
            <PopoverContent align="start" collisionPadding={12} className="max-h-[70vh] w-80 overflow-auto">
                <h2 className="text-[15px] font-bold text-foreground">{t('heading')}</h2>
                {acted.length === 0 && blocked.length === 0 && <p className="mt-2 text-[13px] text-muted-foreground">{t('empty')}</p>}
                <ul className="row-list mt-1">
                    {blocked.map((check) => (
                        <li key={check.ruleId} className="py-2.5 text-[13px]">
                            <p className="font-semibold text-foreground">{t('blocked', { symbol: check.symbol })}</p>
                            <p className="text-muted-foreground">{check.note}</p>
                        </li>
                    ))}
                    {acted.map((trade) => (
                        <li key={trade.id} className="py-2.5 text-[13px]">
                            <p className="font-semibold text-foreground">{t(`acted.${trade.side}`, { symbol: trade.symbol, amount: fmt.cad(trade.valueCad) })}</p>
                            <p className="text-muted-foreground">{trade.reason}</p>
                            <p className="text-[12px] text-faint">{fmt.when(trade.at)}</p>
                        </li>
                    ))}
                </ul>
                <Link href="/portfolio" onClick={() => setOpen(false)} className="btn btn-ghost mt-3 h-9 text-[13px]">{t('manage')}</Link>
            </PopoverContent>
        </Popover>
    );
}
