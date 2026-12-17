#!/usr/bin/env node
// Writes sitemap.xml at the repo root (Vercel serves the root as static files).
// Run after adding/removing a public page:  npm run sitemap
//
// Public routes are listed explicitly because the site is hand-written HTML
// mapped to clean URLs in vercel.json. lastmod = last git commit date of the
// page's source file.
//
// /privacy and /terms stay listed (they must be crawlable for SMS/A2P review) but
// at the lowest priority: they are not search targets.
//
// Deliberately NOT listed (and disallowed in robots.txt where private):
//   /api/*                       serverless functions
//   /fuel/agent/me               challenge participant's personal page (noindex)
//   /fuel/agent/step-challenge   ended Nov 2026 step challenge + its /rules (noindex, unlinked)
//   /manual                      internal coach manual (noindex)
//   /thank-you, /r2s-thank-you, /bootcamp-thank-you   post-signup/purchase pages
//   /dl/*, *.pdf                 paid program / internal PDFs
//   /*.html                      raw files behind the clean URLs (duplicates)
//   /flex-booking-calendar.html, /flex-facility-athlete-funnel.html,
//   /flex-merch.html             unlinked legacy copies of /book, /, /merch

import { execFileSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const ORIGIN = 'https://www.theflexfacility.com';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

const ROUTES = [
  { loc: '/', file: 'index.html', priority: '1.0' },
  { loc: '/about', file: 'about.html', priority: '0.8' },
  { loc: '/fit', file: 'index7.html', priority: '0.8' },
  { loc: '/book', file: 'book/index.html', priority: '0.9' },
  { loc: '/bootcamp', file: 'bootcamp.html', priority: '0.8' },
  { loc: '/r2s', file: 'r2s.html', priority: '0.8' },
  { loc: '/ebook', file: 'ebook-order-page.html', priority: '0.7' },
  { loc: '/fuel/agent', file: 'fuel-agent.html', priority: '0.8' },
  { loc: '/fuel/agent/rules', file: 'fuel-agent-rules.html', priority: '0.6' },
  { loc: '/reviews', file: 'reviews.html', priority: '0.7' },
  { loc: '/trainers', file: 'trainers.html', priority: '0.6' },
  { loc: '/merch', file: 'merch.html', priority: '0.6' },
  { loc: '/privacy', file: 'privacy.html', priority: '0.1' },
  { loc: '/terms', file: 'terms.html', priority: '0.1' },
];

function lastmod(file) {
  try {
    const d = execFileSync('git', ['log', '-1', '--format=%cs', '--', file], {
      cwd: ROOT,
      encoding: 'utf8',
    }).trim();
    if (d) return d;
  } catch {}
  return new Date().toISOString().slice(0, 10);
}

const urls = ROUTES.map(
  (r) =>
    `  <url>\n    <loc>${ORIGIN}${r.loc}</loc>\n    <lastmod>${lastmod(r.file)}</lastmod>\n    <priority>${r.priority}</priority>\n  </url>`,
).join('\n');

const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`;

writeFileSync(path.join(ROOT, 'sitemap.xml'), xml);
console.log(`sitemap.xml: ${ROUTES.length} URLs`);
