import { graph } from '@/lib/organic';
import { handlePattern } from '@/lib/instagram-discovery';

// Finds Instagram usernames a brand really uses, from sources that list them:
// a web search for the brand's Instagram, and the Instagram account linked to
// its Facebook Page. Results are only candidates: every one is still checked
// with Business Discovery before it is offered.
const memo = new Map<string, {handles: string[]; expires: number}>();
const RESERVED = new Set(['p', 'reel', 'reels', 'tv', 'stories', 'explore', 'accounts', 'about', 'developer', 'legal', 'direct', 'web', 'popular', 'tags', 'locations']);
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36';

async function remember(key: string, work: () => Promise<string[]>) {
  const hit = memo.get(key);
  if (hit && hit.expires > Date.now()) return hit.handles;
  const handles = await work().catch(() => [] as string[]);
  if (memo.size >= 500) memo.delete(memo.keys().next().value as string);
  memo.set(key, {handles, expires: Date.now() + (handles.length ? 86400000 : 1800000)});
  return handles;
}

export function instagramHandlesIn(text: string) {
  const out: string[] = [];
  const decoded = text.replace(/%2F/gi, '/').replace(/%3A/gi, ':').replace(/\\\//g, '/');
  // Plain links, and search-result breadcrumbs such as "instagram.com › brand".
  for (const match of decoded.matchAll(/instagram\.com(?:\/|\s*(?:›|&#8250;|&rsaquo;|&#x203a;)\s*)([A-Za-z0-9._]{1,30})(?=[/?"'&<\s#›]|$)/gi)) {
    const handle = match[1].toLowerCase().replace(/\.+$/, '');
    if (handlePattern.test(handle) && !RESERVED.has(handle) && !out.includes(handle)) out.push(handle);
  }
  return out;
}

async function page(url: string) {
  const res = await fetch(url, {headers: {'User-Agent': UA, 'Accept': 'text/html', 'Accept-Language': 'en-GB,en;q=0.9'}, signal: AbortSignal.timeout(6000), cache: 'no-store'});
  if (!res.ok) throw new Error('search ' + res.status);
  return (await res.text()).slice(0, 600000);
}

// Free web search (no API key): DuckDuckGo's HTML page, then Bing as a fallback.
export function searchInstagram(query: string) {
  const q = query.trim().slice(0, 100);
  if (q.length < 3) return Promise.resolve([] as string[]);
  return remember('search:' + q.toLowerCase(), async () => {
    const terms = q + ' instagram';
    const sources: [string, string][] = [
      ['duckduckgo', 'https://html.duckduckgo.com/html/?' + new URLSearchParams({q: terms, kl: 'uk-en'})],
      ['duckduckgo-lite', 'https://lite.duckduckgo.com/lite/?' + new URLSearchParams({q: terms, kl: 'uk-en'})],
      ['bing', 'https://www.bing.com/search?' + new URLSearchParams({q: terms, cc: 'GB', setlang: 'en-GB'})],
      ['mojeek', 'https://www.mojeek.com/search?' + new URLSearchParams({q: terms})],
      ['brave', 'https://search.brave.com/search?' + new URLSearchParams({q: terms})],
    ];
    const notes: string[] = [];
    for (const [name, url] of sources) {
      try {
        const found = instagramHandlesIn(await page(url));
        if (found.length) return found.slice(0, 6);
        notes.push(name + ':none');
      } catch (error) { notes.push(name + ':' + (error instanceof Error ? error.message : 'error')); }
    }
    console.warn('[instagram-web] no Instagram results for a search', notes.join(' '));
    return [];
  });
}

// The Instagram account connected to a Facebook Page, where Meta shares it.
export function pageInstagram(pageId: string) {
  const token = process.env.META_ORGANIC_ACCESS_TOKEN || '';
  if (!token || !/^\d{1,30}$/.test(pageId)) return Promise.resolve([] as string[]);
  return remember('page:' + pageId, async () => {
    const body = await graph(pageId, {fields: 'instagram_business_account{username},connected_instagram_account{username}'}, token);
    return [body.instagram_business_account?.username, body.connected_instagram_account?.username]
      .filter((value): value is string => typeof value === 'string').map(value => value.toLowerCase()).filter(value => handlePattern.test(value));
  });
}
