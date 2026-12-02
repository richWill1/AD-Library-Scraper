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
export function candidateHandles(name: string, host = '') {
  const {base} = splitBrand(name);
  const out: string[] = [];
  const add = (handle: string) => { if (handle && handle.length <= 30 && !/^\d+$/.test(handle) && !out.includes(handle)) out.push(handle); };
  if (base && base.length <= 27) add(base);
  // "John Lewis & Partners" -> johnlewis
  const leadWords = stripDomain(name).split(/\s+&\s+/)[0].trim();
  const lead = brandKey(leadWords);
  if (name.includes('&') && leadWords.split(/\s+/).length >= 2 && lead !== base) add(lead);
  // The website's own name: hammonds-uk.com -> hammondsuk, ao.com -> aocom
  const label = host.split('.')[0]?.toLowerCase().replace(/[^a-z0-9]/g, '') || '';
  if (label.length >= 2 && label !== base) add(label);
  if (label && /\.com$/.test(host) && label.length <= 4) add(label + 'com');
  if (base && base.length <= 27) add(base + 'uk');
  return out.slice(0, 5);
}

// Registrable host for comparing an Instagram profile's website with the advertiser's.
export function siteKey(url = '') {
  try {
    const host = new URL(/^https?:/i.test(url) ? url : 'https://' + url).hostname.toLowerCase().replace(/^www\./, '');
    const parts = host.split('.');
    return parts.slice(/\.(co|org|ac|gov)\.uk$/.test(host) ? -3 : -2).join('.');
  } catch { return ''; }
}
