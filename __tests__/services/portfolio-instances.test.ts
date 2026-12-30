// The site runs as several server instances that share only the decision log.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { TEST_SCOPE } from '@/__tests__/test-user';
import { getPortfolio, getPortfolioState, simulateTrade } from '@/lib/services/portfolio';
import { appendDecision } from '@/lib/store';
import { freshWorld } from './helpers';

vi.mock('@/lib/services/quotes', async (original) => (await import('./market-stub')).quotesMock(await original()));

beforeEach(() => freshWorld());

describe('several server instances', () => {
    it('sees a sale that another instance logged, in the cash and in the valued view', async () => {
        const bought = await simulateTrade({ symbol: 'RY.TO', side: 'buy', amountCad: 1000, origin: 'card', acknowledgeConflict: true }, 'en', TEST_SCOPE);
        if (bought.status !== 'filled') throw new Error('expected a fill');
        expect((await getPortfolio('en', TEST_SCOPE)).cashCad).toBe(9000);

        const at = new Date(Date.parse(bought.trade.at) + 1000).toISOString();
        const sale = { ...bought.trade, id: 'trade_other', at, side: 'sell' as const, quantity: 10, valueCad: 500 };
        await appendDecision({ userId: TEST_SCOPE.portfolioUserId, kind: 'simulated_trade', symbol: 'RY.TO', at, payload: { trade: sale } });

        expect((await getPortfolioState(TEST_SCOPE)).cashCad).toBe(9500);
        expect((await getPortfolio('en', TEST_SCOPE)).cashCad).toBe(9500);
    });
});
