import { NextResponse } from 'next/server';
import { LookupError, handlePattern, instagramProfile } from '@/lib/instagram-discovery';
import { candidateHandles, scopeOf, splitBrand } from '@/lib/instagram-match';
import { searchInstagram } from '@/lib/instagram-web';

// Type-ahead for the "Change profile" box. Instagram has no public profile
// search, so we check the handle the person typed plus its likely variants
// (with and without separators, UK and official forms) and return the ones
// that are public business or creator profiles.
export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const raw = (params.get('q') || '').trim().slice(0, 60);
  const brand = (params.get('name') || '').slice(0, 120);
  const typed = raw.replace(/^@/, '').toLowerCase();
  if (typed.length < 2) return NextResponse.json({query: raw, results: []});
  const checks: string[] = [];
  const add = (value: string) => { const v = value.replace(/^[._]+|[._]+$/g, ''); if (handlePattern.test(v) && !checks.includes(v)) checks.push(v); };
  if (/^[a-z0-9._]+$/.test(typed)) add(typed);
  // Usernames a web search finds for what was typed, then likely variants.
  const searched = typed.length >= 3 ? await searchInstagram(raw) : [];
  for (const handle of searched.slice(0, 5)) add(handle);
  for (const handle of candidateHandles(raw)) add(handle);
  const list = checks.slice(0, 10);
  const {base} = splitBrand(brand || raw);
  let connection = '';
  const found = await Promise.all(list.map(async handle => {
    try {
      const profile = await instagramProfile(handle);
      const username = profile.username.toLowerCase();
      return {handle: username, igId: profile.id, name: profile.name, followers: profile.followers_count, picture: profile.profile_picture_url,
        exact: username === typed, found: searched.includes(username), ...scopeOf(username, base)};
    } catch (error) {
      if (error instanceof LookupError && error.reason !== 'unsupported' && error.reason !== 'invalid') connection ||= error.reason;
      return null;
    }
  }));
  const results = Array.from(new Map(found.filter(item => item !== null).map(item => [item.handle, item])).values())
    .sort((a, b) => Number(b.exact) - Number(a.exact) || Number(b.found) - Number(a.found) || (b.followers || 0) - (a.followers || 0)).slice(0, 6);
  return NextResponse.json({query: raw, results, ...(connection && {connection})}, {headers: {'Cache-Control': 'private, max-age=300'}});
}
