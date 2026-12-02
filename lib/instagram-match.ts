// Shared helpers for matching a Meta advertiser (Facebook Page) to an
// Instagram account. The two are separate records: a Page ID never implies an
// Instagram account without evidence from the brand or a person confirming it.

const REGIONS: Record<string, string> = {
  uk: 'UK', gb: 'UK', unitedkingdom: 'UK', london: 'London', ireland: 'Ireland', ie: 'Ireland', us: 'US', usa: 'US',
  eu: 'Europe', europe: 'Europe', fr: 'France', france: 'France', de: 'Germany', deutschland: 'Germany', es: 'Spain',
  espana: 'Spain', it: 'Italy', italia: 'Italy', nl: 'Netherlands', au: 'Australia', australia: 'Australia', ca: 'Canada',
  canada: 'Canada', in: 'India', india: 'India', jp: 'Japan', japan: 'Japan', kr: 'Korea', korea: 'Korea', mx: 'Mexico',
  mexico: 'Mexico', br: 'Brazil', brasil: 'Brazil', za: 'South Africa', nz: 'New Zealand', sg: 'Singapore', me: 'Middle East',
};
const GLOBAL_SUFFIXES = new Set(['', 'official', 'global', 'hq', 'world']);

export const brandKey = (value: string) => value.replaceAll('&', ' and ').normalize('NFKD').replace(/[̀-ͯ]/g, '')
  .toLowerCase().replace(/[^a-z0-9]/g, '');

// "Nike UK" -> {base: "nike", region: "UK"}
// Page names are often the brand's domain ("boohoo.com", "AO.com").
export const stripDomain = (name: string) => name.trim().replace(/\.(?:co\.uk|org\.uk|com|co|uk|net|org|ie|io|shop|store|eu)$/i, '');

export function splitBrand(name: string) {
  const words = stripDomain(name).normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase().split(/[^a-z0-9&]+/).filter(Boolean);
  let region = '';
  while (words.length > 1 && REGIONS[words.at(-1)!]) region ||= REGIONS[words.pop()!];
  return {base: brandKey(words.join(' ')), region};
}

export type Scope = {scope: 'global' | 'regional' | 'related'; region?: string};
export function scopeOf(handle: string, base: string): Scope {
  const flat = handle.toLowerCase().replace(/[._]/g, '');
  if (!base || !flat.startsWith(base)) return {scope: 'related'};
  const rest = flat.slice(base.length);
  if (GLOBAL_SUFFIXES.has(rest)) return {scope: 'global'};
  if (REGIONS[rest]) return {scope: 'regional', region: REGIONS[rest]};
  return {scope: 'related'};
}

// Usernames worth checking for a brand name. Name matches are only ever
// offered as suggestions for a person to confirm.
export function candidateHandles(name: string) {
  const {base} = splitBrand(name);
  if (!base || base.length > 27 || /^\d+$/.test(base)) return [];
  return [base, base + 'uk', base + '_uk', base + 'official'].filter(handle => handle.length <= 30);
}
