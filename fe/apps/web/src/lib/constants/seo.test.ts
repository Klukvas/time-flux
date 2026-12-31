import { afterEach, describe, expect, it, vi } from 'vitest';
import { buildHreflangAlternates, getBaseUrl, PRODUCTION_SITE_URL } from './seo';

describe('getBaseUrl', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('uses the public address in production without NEXT_PUBLIC_APP_URL', () => {
    vi.stubEnv('NODE_ENV', 'production');
    vi.stubEnv('NEXT_PUBLIC_APP_URL', undefined);
    expect(getBaseUrl()).toBe('https://time-flux.com');
    expect(PRODUCTION_SITE_URL).toBe('https://time-flux.com');
  });

  it('lets NEXT_PUBLIC_APP_URL override the address', () => {
    vi.stubEnv('NODE_ENV', 'production');
    vi.stubEnv('NEXT_PUBLIC_APP_URL', 'https://staging.example.com');
    expect(getBaseUrl()).toBe('https://staging.example.com');
  });

  it('treats an empty NEXT_PUBLIC_APP_URL as not set', () => {
    vi.stubEnv('NODE_ENV', 'production');
    vi.stubEnv('NEXT_PUBLIC_APP_URL', '');
    expect(getBaseUrl()).toBe('https://time-flux.com');
    vi.stubEnv('NEXT_PUBLIC_APP_URL', '   ');
    expect(getBaseUrl()).toBe('https://time-flux.com');
  });

  it('drops a trailing slash', () => {
    vi.stubEnv('NODE_ENV', 'production');
    vi.stubEnv('NEXT_PUBLIC_APP_URL', 'https://time-flux.com/');
    expect(getBaseUrl()).toBe('https://time-flux.com');
    expect(buildHreflangAlternates('/blog')).toEqual({
      'x-default': 'https://time-flux.com/blog',
      en: 'https://time-flux.com/blog',
    });
  });

  it('keeps localhost in development', () => {
    vi.stubEnv('NODE_ENV', 'development');
    vi.stubEnv('NEXT_PUBLIC_APP_URL', undefined);
    expect(getBaseUrl()).toBe('http://localhost:3000');
  });
});
