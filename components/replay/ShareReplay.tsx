'use client';

import { useState } from 'react';
import { Check, Share2 } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { api } from '@/components/portfolio/logic';
import { useFmt } from '@/components/portfolio/useFmt';

interface ShareReplayProps {
    /** The body that runs this replay again. */
    body: Record<string, unknown>;
}

/** Makes a read-only link to the replay on screen. The address stays visible, so it can be copied by hand too. */
export default function ShareReplay({ body }: ShareReplayProps) {
    const t = useTranslations('Replay');
    const fmt = useFmt();
    const [link, setLink] = useState('');
    const [busy, setBusy] = useState(false);
    const [copied, setCopied] = useState(false);
    const [failure, setFailure] = useState<{ error: unknown } | null>(null);

    const share = async () => {
        setBusy(true);
        setFailure(null);
        try {
            const { id } = await api<{ id: string }>('/api/replay/share', { method: 'POST', body });
            const address = `${window.location.origin}/shared/${id}`;
            setLink(address);
            setCopied(await navigator.clipboard.writeText(address).then(() => true, () => false));
        } catch (error) {
            setFailure({ error });
        } finally {
            setBusy(false);
        }
    };

    return (
        <div className="flex flex-wrap items-center gap-2 px-1 text-[13px]">
            <button type="button" className="btn btn-ghost h-9 px-3 text-[13px]" disabled={busy} onClick={share}>
                {copied ? <Check /> : <Share2 />} {copied ? t('share.copied') : t('share.button')}
            </button>
            {link
                ? <input readOnly value={link} aria-label={t('share.link')} onFocus={(event) => event.target.select()} className="h-9 min-w-0 flex-1 basis-60 rounded-[10px] border border-line bg-card px-3 text-[13px] text-foreground" />
                : <span className="min-w-0 flex-1 basis-60 text-faint">{t('share.note')}</span>}
            {failure && <span role="alert" className="text-down">{fmt.error(failure.error)}</span>}
        </div>
    );
}
