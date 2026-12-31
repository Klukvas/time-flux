import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { addressProblem, checkNextDir } from './check-site-urls.mjs';

const dirs: string[] = [];

function makeNextDir(files: Record<string, string>): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'check-site-urls-'));
  dirs.push(dir);
  for (const [name, content] of Object.entries(files)) {
    const file = path.join(dir, name);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, content);
  }
  return dir;
}

function sitemap(base: string): string {
  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">
<url>
<loc>${base}</loc>
<xhtml:link rel="alternate" hreflang="x-default" href="${base}" />
<xhtml:link rel="alternate" hreflang="en" href="${base}" />
</url>
<url>
<loc>${base}/blog</loc>
</url>
</urlset>`;
}

function robots(base: string): string {
  return `User-Agent: *\nAllow: /\nDisallow: /auth/\n\nSitemap: ${base}/sitemap.xml\n`;
}

function page(base: string): string {
  return `<!DOCTYPE html><html><head>
<link rel="canonical" href="${base}/blog"/>
<link rel="alternate" hrefLang="en" href="${base}/blog"/>
<link rel="stylesheet" href="/_next/static/css/app.css"/>
<meta property="og:url" content="${base}/blog"/>
<meta property="og:image" content="${base}/opengraph-image?a=1&amp;b=2"/>
<meta name="twitter:image" content="${base}/opengraph-image"/>
<meta name="description" content="http://localhost:3000 is not an address field"/>
</head><body>
<script>var api = "http://localhost:3000/api";</script>
<script>self.__next_f.push([1,"[\\"$\\",\\"link\\",{\\"rel\\":\\"canonical\\",\\"href\\":\\"http://localhost:3000\\"}]"])</script>
</body></html>`;
}

afterEach(() => {
  for (const dir of dirs.splice(0)) fs.rmSync(dir, { recursive: true, force: true });
});

describe('addressProblem', () => {
  it('accepts https public addresses and rejects local or plain http ones', () => {
    expect(addressProblem('https://time-flux.com/blog')).toBeNull();
    expect(addressProblem('http://localhost:3000')).toBe('local address');
    expect(addressProblem('https://127.0.0.1/x')).toBe('local address');
    expect(addressProblem('http://time-flux.com')).toBe('not https');
    expect(addressProblem('/blog')).toBe('not an absolute address');
  });
});

describe('checkNextDir', () => {
  it('passes a build that uses the public https address', () => {
    const base = 'https://time-flux.com';
    const dir = makeNextDir({
      'server/app/sitemap.xml.body': sitemap(base),
      'server/app/robots.txt.body': robots(base),
      'server/app/blog.html': page(base),
    });
    const result = checkNextDir(dir);
    expect(result.problems).toEqual([]);
    expect(result.sitemaps).toBe(1);
    expect(result.robots).toBe(1);
    expect(result.pages).toBe(1);
    // 4 sitemap + 1 robots + 5 page addresses; script contents are skipped
    expect(result.checked).toBe(10);
  });

  it('fails a build that points at localhost and names file and address', () => {
    const base = 'http://localhost:3000';
    const dir = makeNextDir({
      'server/app/sitemap.xml.body': sitemap(base),
      'server/app/robots.txt.body': robots(base),
      'server/app/blog.html': page(base),
    });
    const { problems } = checkNextDir(dir);
    const kinds = new Set(problems.map((p) => p.kind));
    for (const kind of ['loc', 'hreflang', 'sitemap', 'canonical', 'og:url', 'og:image']) {
      expect(kinds.has(kind)).toBe(true);
    }
    expect(problems).toContainEqual({
      file: path.join('server', 'app', 'robots.txt.body'),
      kind: 'sitemap',
      address: 'http://localhost:3000/sitemap.xml',
      reason: 'local address',
    });
    expect(problems).toContainEqual({
      file: path.join('server', 'app', 'blog.html'),
      kind: 'og:image',
      address: 'http://localhost:3000/opengraph-image?a=1&b=2',
      reason: 'local address',
    });
    expect(problems.every((p) => p.address.startsWith('http://localhost:3000'))).toBe(true);
  });

  it('fails when no sitemap was generated', () => {
    const dir = makeNextDir({
      'server/app/robots.txt.body': robots('https://time-flux.com'),
    });
    const { problems } = checkNextDir(dir);
    expect(problems).toHaveLength(1);
    expect(problems[0].reason).toBe('no generated sitemap found');
  });
});
