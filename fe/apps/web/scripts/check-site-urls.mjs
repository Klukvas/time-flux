#!/usr/bin/env node
// Fails the build when the generated sitemap, robots.txt or prerendered pages
// in .next point search engines at a non-public site address (localhost,
// 127.0.0.1 or anything that is not https). No dependencies.
//
// Usage: node scripts/check-site-urls.mjs [path/to/.next]

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '0.0.0.0', '[::1]', '::1']);

/** Returns null when the address is fine, otherwise the reason. */
export function addressProblem(address) {
  let url;
  try {
    url = new URL(address);
  } catch {
    return 'not an absolute address';
  }
  const host = url.hostname.toLowerCase();
  if (LOCAL_HOSTS.has(host) || host.endsWith('.localhost')) return 'local address';
  if (url.protocol !== 'https:') return 'not https';
  return null;
}

function walk(dir, out = []) {
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full, out);
    else if (entry.isFile()) out.push(full);
  }
  return out;
}

function decode(value) {
  return value
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#x27;|&#39;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .trim();
}

function attributes(tag) {
  const attrs = {};
  const re = /([\w:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g;
  let m;
  while ((m = re.exec(tag))) attrs[m[1].toLowerCase()] = decode(m[2] ?? m[3] ?? '');
  return attrs;
}

/** Site addresses in a sitemap: every <loc> and every alternate link. */
export function sitemapAddresses(xml) {
  const found = [];
  for (const m of xml.matchAll(/<loc>\s*([^<]*?)\s*<\/loc>/gi)) {
    found.push({ kind: 'loc', address: decode(m[1]) });
  }
  for (const m of xml.matchAll(/<xhtml:link\b[^>]*>/gi)) {
    const attrs = attributes(m[0]);
    if (attrs.href !== undefined) found.push({ kind: 'hreflang', address: attrs.href });
  }
  return found;
}

/** Site addresses in robots.txt: Sitemap and Host lines. */
export function robotsAddresses(text) {
  const found = [];
  for (const m of text.matchAll(/^\s*(sitemap|host)\s*:\s*(\S+)/gim)) {
    found.push({ kind: m[1].toLowerCase(), address: m[2] });
  }
  return found;
}

const META_KINDS = new Set([
  'og:url',
  'og:image',
  'og:image:url',
  'og:image:secure_url',
  'twitter:image',
]);

/**
 * Site addresses in a prerendered page: canonical, hreflang, og:url and the
 * social images. Script contents (API address, RSC payload, JSON-LD) are
 * ignored.
 */
export function pageAddresses(html) {
  const markup = html.replace(/<script\b[\s\S]*?<\/script>/gi, '');
  const found = [];
  for (const m of markup.matchAll(/<link\b[^>]*>/gi)) {
    const attrs = attributes(m[0]);
    const rel = (attrs.rel ?? '').toLowerCase().split(/\s+/);
    if (attrs.href === undefined) continue;
    if (rel.includes('canonical')) found.push({ kind: 'canonical', address: attrs.href });
    else if (rel.includes('alternate') && attrs.hreflang !== undefined) {
      found.push({ kind: 'hreflang', address: attrs.href });
    }
  }
  for (const m of markup.matchAll(/<meta\b[^>]*>/gi)) {
    const attrs = attributes(m[0]);
    const kind = (attrs.property ?? attrs.name ?? '').toLowerCase();
    if (META_KINDS.has(kind) && attrs.content !== undefined) {
      found.push({ kind, address: attrs.content });
    }
  }
  return found;
}

/** Checks a .next folder. Returns the files read and the problems found. */
export function checkNextDir(nextDir) {
  const files = [
    ...walk(path.join(nextDir, 'server', 'app')),
    ...walk(path.join(nextDir, 'server', 'pages')),
  ];
  const sitemaps = files.filter((f) => /sitemap[^/\\]*\.xml(\.body)?$/.test(path.basename(f)));
  const robots = files.filter((f) => /^robots\.txt(\.body)?$/.test(path.basename(f)));
  const pages = files.filter((f) => f.endsWith('.html'));

  const problems = [];
  let checked = 0;
  const inspect = (file, list) => {
    for (const { kind, address } of list) {
      checked += 1;
      const reason = addressProblem(address);
      if (reason) {
        problems.push({ file: path.relative(nextDir, file), kind, address, reason });
      }
    }
  };

  if (sitemaps.length === 0) {
    problems.push({
      file: path.join('server', 'app'),
      kind: 'sitemap',
      address: '',
      reason: 'no generated sitemap found',
    });
  }
  for (const f of sitemaps) {
    const list = sitemapAddresses(fs.readFileSync(f, 'utf8'));
    if (list.length === 0) {
      problems.push({ file: path.relative(nextDir, f), kind: 'sitemap', address: '', reason: 'sitemap has no <loc>' });
    }
    inspect(f, list);
  }
  for (const f of robots) inspect(f, robotsAddresses(fs.readFileSync(f, 'utf8')));
  for (const f of pages) inspect(f, pageAddresses(fs.readFileSync(f, 'utf8')));

  return { sitemaps: sitemaps.length, robots: robots.length, pages: pages.length, checked, problems };
}

function main() {
  const scriptDir = path.dirname(fileURLToPath(import.meta.url));
  const nextDir = path.resolve(process.argv[2] ?? path.join(scriptDir, '..', '.next'));
  const result = checkNextDir(nextDir);
  if (result.problems.length > 0) {
    console.error(`check-site-urls: ${result.problems.length} problem(s) in ${nextDir}`);
    for (const p of result.problems) {
      console.error(`  ${p.file}: ${p.kind} ${p.address ? `"${p.address}" ` : ''}(${p.reason})`);
    }
    console.error('Set NEXT_PUBLIC_APP_URL to the public https address or leave it unset.');
    process.exit(1);
  }
  console.log(
    `check-site-urls: ok, ${result.checked} addresses in ${result.sitemaps} sitemap(s), ` +
      `${result.robots} robots file(s) and ${result.pages} page(s)`,
  );
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  main();
}
