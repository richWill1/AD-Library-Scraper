import {readFile} from 'node:fs/promises';
import path from 'node:path';
import {NextRequest} from 'next/server';
import {GET as seasonalGET} from '@/app/api/seasonal/route';
import {GET as updatesGET} from '@/app/api/meta-updates/route';
export const runtime = 'nodejs';

// Server-rendered versions of the live data pages (Christmas, Black Friday,
// Meta updates). The static HTML only had a loading spinner where the ads or
// news go, so search engines saw a near-empty page. This puts the latest
// cached snapshot into that spot; the page's own script still replaces it
// with the full interactive view as soon as it loads.
const PAGES: Record<string, {file: string; event?: string}> = {
  'christmas-ads': {file: 'christmas.html', event: 'christmas'},
  'black-friday-ads': {file: 'black-friday.html', event: 'black-friday'},
  'meta-updates': {file: 'meta-updates.html'},
};
const files = new Map<string, string>();
const esc = (s: unknown) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const clip = (s: string, n: number) => (s.length <= n ? s : s.slice(0, s.lastIndexOf(' ', n) > n * 0.6 ? s.lastIndexOf(' ', n) : n).replace(/[,.;:\s]+$/, '') + '…');
const num = (n: number) => Number(n || 0).toLocaleString('en-GB');
const reach = (n: number | null) => (n == null ? '' : n >= 1e6 ? `${(n / 1e6).toFixed(1).replace(/\.0$/, '')}M` : n >= 1e3 ? `${Math.round(n / 1e3)}K` : String(n));
const ukDate = (iso: string) => new Date(iso).toLocaleDateString('en-GB', {day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Europe/London'});

async function json(res: Promise<Response>, ms = 3000): Promise<any> {
  try {
    const r = await Promise.race([res, new Promise<null>(ok => setTimeout(() => ok(null), ms))]);
    if (!r || !r.ok) return null;
    return await r.json();
  } catch { return null; }
}

type SeasonItem = {pageName: string; title: string; copy: string; days: number | null; reach: number | null; sector: string};
function seasonal(d: any): string {
  if (!d?.stats?.ads || !d.lists) return '';
  const s = d.stats, name = esc(d.name);
  const ads = (d.lists.reach as SeasonItem[]).slice(0, 12).map(a => {
    const line = clip(String(a.title || a.copy || '').trim(), 140);
    const bits = [a.days != null ? `running ${a.days} day${a.days === 1 ? '' : 's'}` : '', a.reach ? `${reach(a.reach)} UK reach` : '', a.sector].filter(Boolean).join(' · ');
    return `<li><strong>${esc(a.pageName)}</strong>${line ? `: “${esc(line)}”` : ''}${bits ? ` <span>(${esc(bits)})</span>` : ''}</li>`;
  }).join('');
  const brands = (d.advertisers || []).slice(0, 10).map((a: {name: string; ads: number}) => `<li>${esc(a.name)}: ${num(a.ads)} ads</li>`).join('');
  const tactics = (d.tactics || []).slice(0, 6).map((t: {label: string; ads: number}) => `<li>${esc(t.label)}: ${num(t.ads)} ads</li>`).join('');
  return `<div class="pg-card pg-snapshot"><p>As of ${esc(ukDate(d.updatedAt))}, AdSnoop has collected ${num(s.ads)} ${name} ads from ${num(s.advertisers)} UK advertisers this season. ${num(s.live)} are still running${s.typicalDiscount != null ? `, and the typical discount advertised is ${s.typicalDiscount}%` : ''}.</p>`
    + `<h2>Biggest ${name} ads in the UK right now</h2><ol>${ads}</ol>`
    + (brands ? `<h2>Advertisers with the most UK reach</h2><ul>${brands}</ul>` : '')
    + (tactics ? `<h2>Most-used tactics</h2><ul>${tactics}</ul>` : '')
    + `<p>Reach figures are Meta’s own UK estimates from its public Ad Library.</p></div>`;
}

type Update = {title: string; url: string; date: string | null; summary: string; source: string};
function updates(d: any): string {
  const items = (d?.items as Update[] | undefined)?.slice(0, 20) || [];
  if (!items.length) return '';
  return items.map(i => `<article class="post"><h3><a href="${esc(i.url)}" rel="noopener" target="_blank">${esc(i.title)}</a></h3>${i.summary ? `<p>${esc(i.summary)}</p>` : ''}<p class="feed-meta">${esc(i.source)}${i.date ? ` · ${esc(ukDate(i.date))}` : ''}</p></article>`).join('');
}

export async function GET(req: NextRequest, {params}: {params: Promise<{page: string}>}) {
  const page = PAGES[(await params).page];
  if (!page) return new Response('Not found', {status: 404});
  let html = files.get(page.file);
  if (!html) { html = await readFile(path.join(process.cwd(), 'public', 'live', page.file), 'utf8'); files.set(page.file, html); }

  if (page.event) {
    const url = new URL(`/api/seasonal?event=${page.event}`, req.nextUrl.origin);
    const block = seasonal(await json(seasonalGET(new NextRequest(url))));
    if (block) html = html.replace(/(<div id="content">)<div class="pg-loading">[\s\S]*?<\/span><\/div>/, `$1${block}`);
  } else {
    const block = updates(await json(updatesGET()));
    if (block) html = html.replace(/(<div class="feed" id="feed">)<div class="pg-loading">[\s\S]*?<\/span><\/div>/, `$1${block}`);
  }

  return new Response(html, {headers: {'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'public, max-age=300, stale-while-revalidate=3600'}});
}
