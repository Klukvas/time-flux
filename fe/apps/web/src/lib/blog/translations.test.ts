import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import type { BlogPost } from './types';

const WEB_ROOT = path.resolve(__dirname, '../../..');

let posts: BlogPost[];
let getTranslatedSlugs: (slug: string) => string[];
let getPostHreflangAlternates: (
  slug: string,
  allPosts: BlogPost[],
) => Record<string, string>;

beforeAll(async () => {
  // get-posts.ts resolves content/blog from process.cwd() at import time.
  vi.spyOn(process, 'cwd').mockReturnValue(WEB_ROOT);
  vi.stubEnv('NEXT_PUBLIC_APP_URL', 'https://time-flux.com');
  const { getAllPosts } = await import('./get-posts');
  const translations = await import('./translations');
  posts = getAllPosts();
  getTranslatedSlugs = translations.getTranslatedSlugs;
  getPostHreflangAlternates = translations.getPostHreflangAlternates;
});

afterAll(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
});

describe('blog translation groups', () => {
  it('points every translated slug at an existing post in another language', () => {
    for (const post of posts) {
      for (const sibling of getTranslatedSlugs(post.slug)) {
        const match = posts.find((p) => p.slug === sibling);
        expect(match, `${post.slug} -> ${sibling}`).toBeDefined();
        expect(match?.frontmatter.language).not.toBe(post.frontmatter.language);
      }
    }
  });

  it('links the 2027 journal app comparison in English and Ukrainian', () => {
    const en = getPostHreflangAlternates('best-journal-app-2027', posts);
    const uk = getPostHreflangAlternates(
      'naikrashchyi-dodatok-dlia-shchodennyka-2027',
      posts,
    );

    expect(en).toEqual({
      en: 'https://time-flux.com/blog/best-journal-app-2027',
      'x-default': 'https://time-flux.com/blog/best-journal-app-2027',
      uk: 'https://time-flux.com/blog/naikrashchyi-dodatok-dlia-shchodennyka-2027',
    });
    expect(uk.en).toBe('https://time-flux.com/blog/best-journal-app-2027');
    expect(uk.uk).toBe(
      'https://time-flux.com/blog/naikrashchyi-dodatok-dlia-shchodennyka-2027',
    );
  });

  it('dates the 2027 comparison posts 2026-12-31', () => {
    for (const slug of [
      'best-journal-app-2027',
      'naikrashchyi-dodatok-dlia-shchodennyka-2027',
    ]) {
      expect(posts.find((p) => p.slug === slug)?.frontmatter.date).toBe(
        '2026-12-31',
      );
    }
  });
});
