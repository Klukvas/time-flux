export const SEO = {
  siteName: 'TimeFlux',
  titleTemplate: '%s | TimeFlux',
  defaultTitle: 'TimeFlux – Visualize Your Life Timeline',
  description:
    'Track your life journey with an interactive visual timeline. Log daily moods, organize life chapters, capture memories, and gain insights into your personal history.',
  keywords: [
    'life timeline',
    'personal journal',
    'mood tracker',
    'life chapters',
    'visual diary',
    'life events',
    'memory journal',
    'self reflection',
    'daily mood log',
    'life organizer',
  ] as string[],
  themeColor: '#080C14',
  locale: 'en_US',
  type: 'website' as const,
  twitterHandle: '@timeflux_app',
} as const;

/** Public address of the site. The only place it is written down. */
export const PRODUCTION_SITE_URL = 'https://time-flux.com';
const DEVELOPMENT_SITE_URL = 'http://localhost:3000';

/**
 * Absolute site address without a trailing slash, used for canonical links,
 * hreflang, Open Graph, robots.txt and the sitemap.
 * NEXT_PUBLIC_APP_URL overrides it (an empty value counts as not set);
 * otherwise production builds use the public address and everything else
 * uses localhost. NEXT_PUBLIC_* values are fixed when `next build` runs.
 */
export function getBaseUrl(): string {
  const configured = process.env.NEXT_PUBLIC_APP_URL?.trim();
  const url = configured
    ? configured
    : process.env.NODE_ENV === 'production'
      ? PRODUCTION_SITE_URL
      : DEVELOPMENT_SITE_URL;
  return url.replace(/\/+$/, '');
}

export function buildHreflangAlternates(path: string): Record<string, string> {
  const baseUrl = getBaseUrl();
  const url = `${baseUrl}${path}`;
  return { 'x-default': url, en: url };
}
