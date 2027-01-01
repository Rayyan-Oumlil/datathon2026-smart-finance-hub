'use client';

import { Analytics, type BeforeSendEvent } from '@vercel/analytics/next';

/** Counts the page, never the query or a shared replay id: whoever has one can open the replay. */
function pageOnly(event: BeforeSendEvent): BeforeSendEvent {
  const { origin, pathname } = new URL(event.url);
  return { ...event, url: `${origin}${pathname.replace(/^\/shared\/[^/]+/, '/shared/[id]')}` };
}

export function SiteAnalytics() {
  return <Analytics beforeSend={pageOnly} />;
}
