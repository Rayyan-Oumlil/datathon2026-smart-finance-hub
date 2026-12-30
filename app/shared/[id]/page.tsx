import type { Metadata } from 'next';
import Link from 'next/link';
import { getTranslations } from 'next-intl/server';
import SharedReplay from '@/components/replay/SharedReplay';
import { sharedReplay } from '@/lib/services/replay';

export const dynamic = 'force-dynamic';

export async function generateMetadata(): Promise<Metadata> {
    const t = await getTranslations('Replay');
    return { title: t('share.title'), description: t('page.label'), robots: { index: false } };
}

// A replay someone shared. Outside the app shell: whoever opens it needs no profile and sees nothing of the sharer's.
export default async function SharedPage({ params }: { params: Promise<{ id: string }> }) {
    const result = await sharedReplay((await params).id);
    if (result) return <SharedReplay result={result} />;
    const t = await getTranslations('Replay');
    return (
        <main className="mx-auto flex min-h-dvh max-w-md flex-col items-center justify-center gap-4 px-4 text-center">
            <h1 className="page-title">{t('share.goneTitle')}</h1>
            <p className="text-[14px] text-muted-foreground">{t('share.gone')}</p>
            <Link href="/" className="btn btn-primary">{t('share.try')}</Link>
        </main>
    );
}
