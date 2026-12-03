import { graph } from '@/lib/organic';
import { handlePattern } from '@/lib/instagram-discovery';

// Finds Instagram usernames a brand really uses, from sources that list them:
// a web search for the brand's Instagram (when a search key is set), and the
// Instagram account linked to its Facebook Page. Results are only candidates: every one is still checked
// with Business Discovery before it is offered.
const memo = new Map<string, {handles: string[]; expires: number}>();
const RESERVED = new Set(['p', 'reel', 'reels', 'tv', 'stories', 'explore', 'accounts', 'about', 'developer', 'legal', 'direct', 'web', 'popular', 'tags', 'locations']);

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

// Web search for the brand's Instagram profile. Uses the Brave Search API when
// BRAVE_SEARCH_API_KEY is set (free plan); without a key it returns nothing.
// Scraping search engines' own pages is blocked from our servers, so we don't.
export function searchInstagram(query: string) {
  const q = query.trim().slice(0, 100);
  const key = process.env.BRAVE_SEARCH_API_KEY || '';
  if (q.length < 3 || !key) return Promise.resolve([] as string[]);
  return remember('search:' + q.toLowerCase(), async () => {
    const res = await fetch('https://api.search.brave.com/res/v1/web/search?' + new URLSearchParams({q: q + ' site:instagram.com', country: 'gb', count: '10'}), {
      headers: {'Accept': 'application/json', 'X-Subscription-Token': key}, signal: AbortSignal.timeout(6000), cache: 'no-store'});
    if (!res.ok) { console.warn('[instagram-web] Brave search returned', res.status); return []; }
    const body = await res.json();
    const urls = (body.web?.results || []).map((result: {url?: string}) => result.url || '').join(' ');
    return instagramHandlesIn(urls).slice(0, 6);
  });
}

// The Instagram account connected to a Facebook Page, where Meta shares it.
export function pageInstagram(pageId: string) {
  const token = process.env.META_ORGANIC_ACCESS_TOKEN || '';
  if (!token || !/^\d{1,30}$/.test(pageId)) return Promise.resolve([] as string[]);
  return remember('page:' + pageId, async () => {
    const body = await graph(pageId, {fields: 'instagram_business_account{username},connected_instagram_account{username}'}, token)
      .catch(error => { console.warn('[instagram-web] Page Instagram lookup failed', error?.status, error?.metaCode); throw error; });
    return [body.instagram_business_account?.username, body.connected_instagram_account?.username]
      .filter((value): value is string => typeof value === 'string').map(value => value.toLowerCase()).filter(value => handlePattern.test(value));
  });
}
