import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import Compare from '@/components/compare/Compare';
import { getEntry } from '@/lib/universe';

export async function generateMetadata(): Promise<Metadata> {
    const t = await getTranslations('Compare');
    return { title: t('title') };
}

const asset = (value: string | string[] | undefined) => {
    const entry = typeof value === 'string' ? getEntry(value) : undefined;
    return entry ? { symbol: entry.symbol, name: entry.name } : null;
};

// /compare?a=AAPL&b=MSFT: either side may be missing, the visitor picks it on the page
export default async function ComparePage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
    const params = await searchParams;
    return <Compare initial={[asset(params.a), asset(params.b)]} />;
}
