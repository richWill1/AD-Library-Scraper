import { NextResponse } from 'next/server';
import mappings from '@/content/organic/instagram-accounts.json';
import { directoryPage } from '@/lib/advertiser-directory';
import { websiteInstagram } from '@/lib/advertiser-discovery';
import { LookupError, handlePattern, instagramProfile } from '@/lib/instagram-discovery';
import { brandKey, candidateHandles, scopeOf, siteKey, splitBrand } from '@/lib/instagram-match';

type Mapping = {handle: string; igId?: string; evidence?: string};
const sites = new Map<string, {handle?: string; expires: number}>();
// Reads the brand's own homepage for a single linked Instagram profile.
async function siteHandle(host: string) {
  const hit = sites.get(host);
  if (hit && hit.expires > Date.now()) return hit.handle;
  const handle = await websiteInstagram(host).catch(() => undefined);
  if (sites.size >= 500) sites.delete(sites.keys().next().value as string);
  sites.set(host, {handle, expires: Date.now() + (handle ? 86400000 : 3600000)});
  return handle;
}
const pages = mappings.pages as Record<string, Mapping>;
const hosts = mappings.hosts as Record<string, Mapping>;

// Confirmed matches come from trusted sources only: the curated mapping file
// or an official-website link recorded by advertiser search. Name matches are
// verified to exist and returned as suggestions, never as confirmed matches.
export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const page = params.get('page') || '';
  const name = (params.get('name') || '').slice(0, 120);
  if (!/^\d{1,30}$/.test(page)) return NextResponse.json({error: 'Choose an advertiser first.'}, {status: 400});
  let host = '';
  try { host = new URL(params.get('website') || '').hostname.replace(/^www\./, ''); } catch {}
  const {base} = splitBrand(name);

  let confirmed: (Mapping & {source: string}) | null = null;
  if (pages[page]) confirmed = {...pages[page], source: 'curated'};
  else if (host && hosts[host]) confirmed = {...hosts[host], source: 'curated'};
  else {
    const record = await directoryPage(page).catch(() => null);
    const handle = record?.social?.instagramHandle?.toLowerCase();
    if (handle && handlePattern.test(handle)) confirmed = {handle, evidence: 'The brand’s official website links to @' + handle, source: 'website'};
    else if (host) {
      const linked = (await siteHandle(host))?.toLowerCase();
      if (linked && handlePattern.test(linked)) confirmed = {handle: linked, evidence: host + ' links to @' + linked, source: 'website'};
    }
  }

  const checks = new Set(candidateHandles(name, host));
  // A regional confirmed account never hides the global one: offer it too.
  if (confirmed && scopeOf(confirmed.handle, base).scope === 'regional') checks.add(base);
  if (confirmed) checks.delete(confirmed.handle);
  let connection = '';
  const brandSite = siteKey(host);
  const keys = [base, brandKey(name.split(/\s+&\s+/)[0])].filter(key => key.length >= 2);
  const namesBrand = (value: string) => { const key = brandKey(value); return keys.some(k => key.startsWith(k) || k.startsWith(key) && key.length >= 3); };
  let suggestions = (await Promise.all([...checks].slice(0, 5).map(async handle => {
    try {
      const profile = await instagramProfile(handle);
      return {handle: profile.username.toLowerCase(), igId: profile.id, name: profile.name, followers: profile.followers_count,
        picture: profile.profile_picture_url, linksSite: !!brandSite && siteKey(profile.website) === brandSite, ...scopeOf(profile.username, base)};
    } catch (error) {
      if (error instanceof LookupError && error.reason !== 'unsupported') connection ||= error.reason;
      return null;
    }
  }))).filter(item => item !== null)
    // A username match whose profile name isn't the brand (e.g. a person
    // called Hammonds) is not worth suggesting unless it links to the site.
    .filter(item => item.linksSite || namesBrand(item.name || item.handle))
    .map(item => namesBrand(item.name || '') ? item : {...item, scope: 'related' as const, region: undefined});
  // An Instagram profile whose own website link is the advertiser's website is
  // a verified connection. Only a global profile is confirmed this way; a
  // regional one stays a labelled suggestion.
  if (!confirmed) {
    const linked = suggestions.filter(item => item.linksSite && item.scope !== 'regional');
    if (linked.length === 1) {
      const [item] = linked;
      confirmed = {handle: item.handle, igId: item.igId, evidence: '@' + item.handle + '’s Instagram profile links to ' + brandSite, source: 'instagram'};
      suggestions = suggestions.filter(other => other !== item);
    }
  }
  return NextResponse.json({
    page, confirmed: confirmed && {...confirmed, ...scopeOf(confirmed.handle, base)}, suggestions,
    ...(connection && {connection}),
  }, {headers: {'Cache-Control': 'private, max-age=300'}});
}
