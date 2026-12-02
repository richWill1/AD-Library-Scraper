import { NextResponse } from 'next/server';
import mappings from '@/content/organic/instagram-accounts.json';
import { directoryPage } from '@/lib/advertiser-directory';
import { LookupError, handlePattern, instagramProfile } from '@/lib/instagram-discovery';
import { candidateHandles, scopeOf, splitBrand } from '@/lib/instagram-match';

type Mapping = {handle: string; igId?: string; evidence?: string};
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
  }

  const checks = new Set(candidateHandles(name));
  // A regional confirmed account never hides the global one: offer it too.
  if (confirmed && scopeOf(confirmed.handle, base).scope === 'regional') checks.add(base);
  if (confirmed) checks.delete(confirmed.handle);
  let connection = '';
  const suggestions = (await Promise.all([...checks].slice(0, 4).map(async handle => {
    try {
      const profile = await instagramProfile(handle);
      return {handle: profile.username.toLowerCase(), igId: profile.id, name: profile.name, followers: profile.followers_count,
        picture: profile.profile_picture_url, ...scopeOf(profile.username, base)};
    } catch (error) {
      if (error instanceof LookupError && error.reason !== 'unsupported') connection ||= error.reason;
      return null;
    }
  }))).filter(Boolean);
  return NextResponse.json({
    page, confirmed: confirmed && {...confirmed, ...scopeOf(confirmed.handle, base)}, suggestions,
    ...(connection && {connection}),
  }, {headers: {'Cache-Control': 'private, max-age=300'}});
}
