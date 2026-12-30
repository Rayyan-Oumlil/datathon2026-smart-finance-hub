'use client';

import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { useTranslations } from 'next-intl';
import { toast } from 'sonner';
import { api } from '@/components/portfolio/logic';
import { useDataChanged } from '@/hooks/useDataChanged';
import type { RuleEvaluation } from '@/lib/services/rules-engine';

const CHECK_EVERY_MS = 60_000;

interface RuleWatchState {
    evaluation: RuleEvaluation | null;
    failure: { error: unknown } | null;
    /** Checks now, for example after a rule was added. */
    check: () => void;
}

const Context = createContext<RuleWatchState>({ evaluation: null, failure: null, check: () => undefined });
export const useRuleWatch = (): RuleWatchState => useContext(Context);

/** The rules engine runs on the server; the open app asks it to check now, then every 60 s while it is visible, on any page. */
export function RuleWatch({ children }: { children: React.ReactNode }) {
    const t = useTranslations('Portfolio');
    const tRef = useRef(t);
    tRef.current = t;
    const [state, setState] = useState<Pick<RuleWatchState, 'evaluation' | 'failure'>>({ evaluation: null, failure: null });

    const check = useCallback(async () => {
        if (document.hidden) return;
        try {
            const evaluation = await api<RuleEvaluation>('/api/rules/evaluate', { method: 'POST' });
            setState({ evaluation, failure: null });
            if (evaluation.fired.length > 0) {
                toast.success(tRef.current('board.ruleActed', { count: evaluation.fired.length, symbols: evaluation.fired.map((trade) => trade.symbol).join(', ') }));
            }
        } catch (error) {
            setState((current) => ({ ...current, failure: { error } }));
        }
    }, []);

    useEffect(() => {
        void check();
        const timer = setInterval(check, CHECK_EVERY_MS);
        return () => clearInterval(timer);
    }, [check]);
    useDataChanged(check);

    return <Context.Provider value={{ ...state, check }}>{children}</Context.Provider>;
}
