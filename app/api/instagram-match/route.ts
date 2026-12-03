import { NextResponse } from 'next/server';
import mappings from '@/content/organic/instagram-accounts.json';
import { directoryPage } from '@/lib/advertiser-directory';
import { websiteInstagram } from '@/lib/advertiser-discovery';
import { LookupError, handlePattern, instagramProfile } from '@/lib/instagram-discovery';
import { brandKey, candidateHandles, scopeOf, siteKey, splitBrand } from '@/lib/instagram-match';
import { pageInstagram, searchInstagram } from '@/lib/instagram-web';

type Mapping = {handle: string; igId?: string; evidence?: string; scope?: 'global' | 'regional'};
const sites = new Map<string, {handles: string[]; expires: number}>();
// Reads the brand's own homepage for the Instagram profiles it links to.
async function siteHandles(host: string) {
  const hit = sites.get(host);
  if (hit && hit.expires > Date.now()) return hit.handles;
  const handles = (await websiteInstagram(host).catch(() => [] as string[])).map(handle => handle.toLowerCase()).filter(handle => handlePattern.test(handle));
  if (sites.size >= 500) sites.delete(sites.keys().next().value as string);
  sites.set(host, {handles, expires: Date.now() + (handles.length ? 86400000 : 3600000)});
  return handles;
}
const pages = mappings.pages as Record<string, Mapping>;
const hosts = mappings.hosts as Record<string, Mapping>;

// Confirmed matches come from trusted sources only: the curated mapping file,
// an official-website link, or an Instagram profile that links back to the
// brand's website. Everything else that exists is returned as an option for a
// person to confirm, never as a confirmed match.
export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const page = params.get('page') || '';
  const name = (params.get('name') || '').slice(0, 120);
  const category = (params.get('category') || '').slice(0, 80);
  if (!/^\d{1,30}$/.test(page)) return NextResponse.json({error: 'Choose an advertiser first.'}, {status: 400});
  let host = '';
  try { host = new URL(params.get('website') || '').hostname.replace(/^www\./, ''); } catch {}
  const {base} = splitBrand(name);

  let confirmed: (Mapping & {source: string}) | null = null;
  let onSite: string[] = [];
  if (pages[page]) confirmed = {...pages[page], source: 'curated'};
  else if (host && hosts[host]) confirmed = {...hosts[host], source: 'curated'};
  else {
    const record = await directoryPage(page).catch(() => null);
    const handle = record?.social?.instagramHandle?.toLowerCase();
    if (handle && handlePattern.test(handle)) confirmed = {handle, evidence: 'The brand’s official website links to @' + handle, source: 'website'};
    else if (host) {
      onSite = await siteHandles(host);
      if (onSite.length === 1) confirmed = {handle: onSite[0], evidence: host + ' links to @' + onSite[0], source: 'website'};
    }
  }

  // Real sources first: the Page's linked Instagram account and a web search
  // for the brand's Instagram. Guessed usernames fill the rest of the list.
  let linked: string[] = [], searched: string[] = [];
  if (!confirmed) {
    [linked, searched] = await Promise.all([pageInstagram(page), searchInstagram(name)]);
    if (linked.length) confirmed = {handle: linked[0], evidence: 'Linked to ' + name + '’s Facebook Page', source: 'page'};
  }
  const checks = new Set([...onSite, ...searched, ...candidateHandles(name, host, category)]);
  // A regional confirmed account never hides the global one: offer it too.
  if (confirmed && confirmed.source !== 'curated' && scopeOf(confirmed.handle, base).scope === 'regional') checks.add(base);
  if (confirmed) checks.delete(confirmed.handle);
  let connection = '';
  const brandSite = siteKey(host);
  const label = brandKey(host.split('.')[0] || '');
  const keys = [base, brandKey(name.split(/\s+&\s+/)[0]), label].filter(key => key.length >= 2);
  const namesBrand = (value: string) => { const key = brandKey(value); return keys.some(k => key.startsWith(k) || k.startsWith(key) && key.length >= 3); };
  const found = [];
  const list = [...checks].slice(0, 18);
  // Small batches keep a first visit within the lookup limits.
  for (let i = 0; i < list.length && !connection; i += 4) {
    found.push(...await Promise.all(list.slice(i, i + 4).map(async handle => {
      try {
        const profile = await instagramProfile(handle);
        const username = profile.username.toLowerCase();
        const nameMatches = namesBrand(profile.name || '') || namesBrand(username) && !profile.name;
        const linksSite = !!brandSite && siteKey(profile.website) === brandSite;
        const scope = scopeOf(username, base);
        return {handle: username, igId: profile.id, name: profile.name, followers: profile.followers_count, picture: profile.profile_picture_url,
          linksSite, onSite: onSite.includes(username), found: searched.includes(username), nameMatches,
          ...(nameMatches || linksSite || searched.includes(username) ? scope : {scope: 'related' as const})};
      } catch (error) {
        if (error instanceof LookupError && error.reason !== 'unsupported') connection ||= error.reason;
        return null;
      }
    })));
  }
  const rank = (item: {linksSite: boolean; onSite: boolean; found: boolean; nameMatches: boolean; followers?: number}) =>
    (item.linksSite ? 4 : 0) + (item.onSite ? 2 : 0) + (item.found ? 2 : 0) + (item.nameMatches ? 1 : 0);
  let suggestions = Array.from(new Map(found.filter(item => item !== null).map(item => [item.handle, item])).values())
    .sort((a, b) => rank(b) - rank(a) || (b.followers || 0) - (a.followers || 0)).slice(0, 6);
  // An Instagram profile whose own website link is the advertiser's website is
  // a verified connection. Only a global profile is confirmed this way; a
  // regional one stays a labelled option.
  if (!confirmed) {
    const linked = suggestions.filter(item => item.linksSite && item.scope !== 'regional');
    if (linked.length === 1) {
      const [item] = linked;
      confirmed = {handle: item.handle, igId: item.igId, evidence: '@' + item.handle + '’s Instagram profile links to ' + brandSite, source: 'instagram'};
      suggestions = suggestions.filter(other => other !== item);
    }
  }
  return NextResponse.json({
    page, confirmed: confirmed && {...confirmed, ...(confirmed.scope ? {scope: confirmed.scope} : scopeOf(confirmed.handle, base))}, suggestions,
    ...(connection && {connection}),
  }, {headers: {'Cache-Control': 'private, max-age=300'}});
}
