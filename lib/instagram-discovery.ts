import { OrganicError, graph, idPattern } from '@/lib/organic';

// Instagram Business Discovery reads public business and creator accounts by
// exact username through AdSnoop's own connected account. It cannot search for
// accounts, so every lookup here starts from a handle.

export const FEED_LIMIT = 30;
export const handlePattern = /^[a-z0-9._]{1,30}$/;

export type LookupReason = 'invalid' | 'setup' | 'unsupported' | 'renewal' | 'permission' | 'rate_limited' | 'busy' | 'unavailable';
export class LookupError extends Error {
  constructor(message: string, public status: number, public reason: LookupReason) { super(message); }
}

const baseMedia = 'id,caption,timestamp,permalink,media_type,media_url,like_count,comments_count';
// Video posters and carousel slides let the grid and viewer show every format.
const richMedia = baseMedia + ',thumbnail_url,children{id,media_type,media_url,thumbnail_url}';
const profileFields = 'id,username,name,profile_picture_url,followers_count,media_count,website';

export type Profile = {id?: string; username: string; name?: string; website?: string; profile_picture_url?: string; biography?: string; followers_count?: number; media_count?: number};
export type Feed = {profile: Profile; posts: unknown[]; hasMore: boolean; limit: number; fetchedAt: string};

const cache = new Map<string, {expires: number; data: unknown}>();
const pending = new Map<string, Promise<unknown>>();
let requestTimes: number[] = [];
let lastAlert = 0;

export function normaliseHandle(value: string) {
  return value.trim().replace(/^@/, '').toLowerCase();
}

function credentials() {
  const source = process.env.META_ORGANIC_IG_ID || '';
  const token = process.env.META_ORGANIC_ACCESS_TOKEN || '';
  if (!token || !idPattern.test(source)) throw new LookupError('The Instagram connection is awaiting setup.', 503, 'setup');
  return {source, token};
}

// Connection problems are not the visitor's to fix: say so to them and leave
// the actionable detail in the service logs for whoever looks after the token.
function alert(message: string) {
  if (Date.now() - lastAlert < 600000) return;
  lastAlert = Date.now();
  console.error('[organic-activity] ACTION NEEDED: ' + message);
}

function classify(error: unknown): LookupError {
  if (error instanceof LookupError) return error;
  if (error instanceof OrganicError) {
    if (error.status === 404) return new LookupError(error.message, 404, 'unsupported');
    if (error.status === 403 && error.metaCode === 190) {
      alert('META_ORGANIC_ACCESS_TOKEN has expired or was revoked. Renew it to restore Organic Instagram.');
      return new LookupError('Instagram posts are temporarily unavailable.', 503, 'renewal');
    }
    if (error.status === 403) {
      alert('META_ORGANIC_ACCESS_TOKEN lacks permission for Business Discovery (Meta code ' + error.metaCode + ').');
      return new LookupError('Instagram posts are temporarily unavailable.', 503, 'permission');
    }
    if (error.status === 429) return new LookupError('Meta is limiting Instagram requests. Try again shortly.', 429, 'rate_limited');
    // Business Discovery answers an unknown, private or personal username with
    // "Invalid user id" (code 110, subcode 2207013).
    if (error.metaCode === 110 || error.metaSubcode === 2207013) {
      return new LookupError('This profile is not a public business or creator account.', 404, 'unsupported');
    }
    console.warn('[organic-activity] Meta error', error.metaCode, error.metaSubcode);
  }
  return new LookupError('Meta could not load this Instagram profile. Try again shortly.', 502, 'unavailable');
}

async function cached<T>(key: string, ttl: number, work: () => Promise<T>): Promise<T> {
  const now = Date.now();
  const hit = cache.get(key);
  if (hit && hit.expires > now) {
    if (hit.data instanceof LookupError) throw hit.data;
    return hit.data as T;
  }
  let job = pending.get(key) as Promise<T> | undefined;
  if (!job) {
    requestTimes = requestTimes.filter(time => now - time < 60000);
    if (requestTimes.length >= 90 || pending.size >= 12) throw new LookupError('Organic Instagram is busy. Try again in a minute.', 429, 'busy');
    requestTimes.push(now);
    const store = (data: unknown, life: number) => {
      if (cache.size >= 300) cache.delete(cache.keys().next().value as string);
      cache.set(key, {data, expires: Date.now() + life});
    };
    job = work().then(data => { store(data, ttl); return data; }, error => {
      const failure = classify(error);
      // Remember unsupported usernames briefly so suggestions stay cheap.
      if (failure.reason === 'unsupported') store(failure, 3600000);
      throw failure;
    }).finally(() => pending.delete(key));
    pending.set(key, job);
  }
  return job;
}

export async function instagramFeed(handle: string): Promise<Feed> {
  if (!handlePattern.test(handle)) throw new LookupError('Enter a valid Instagram username or profile link.', 400, 'invalid');
  const {source, token} = credentials();
  return cached('feed:' + handle, 300000, async () => {
    const fields = (media: string) => `business_discovery.username(${handle}){${profileFields},biography,media.limit(${FEED_LIMIT}){${media}}}`;
    let result;
    try {
      result = await graph(source, {fields: fields(richMedia)}, token);
    } catch (error) {
      // If Meta rejects the extra media fields, fall back to the basic feed.
      if (!(error instanceof OrganicError) || error.status !== 502 || error.metaCode === 110 || error.metaSubcode === 2207013) throw error;
      result = await graph(source, {fields: fields(baseMedia)}, token);
    }
    const {business_discovery: profile} = result;
    if (!profile?.username || !Array.isArray(profile.media?.data)) {
      throw new LookupError('This profile is not a public business or creator account.', 404, 'unsupported');
    }
    const {media, ...account} = profile;
    const posts = Array.from(new Map<string, unknown>(media.data.map((post: {id: string}) => [post.id, post])).values());
    return {profile: account, posts, hasMore: Boolean(media.paging?.next), limit: FEED_LIMIT, fetchedAt: new Date().toISOString()};
  });
}

// Profile only: used to check suggested usernames exist before offering them.
export async function instagramProfile(handle: string): Promise<Profile> {
  if (!handlePattern.test(handle)) throw new LookupError('Enter a valid Instagram username.', 400, 'invalid');
  const {source, token} = credentials();
  return cached('profile:' + handle, 86400000, async () => {
    let result;
    try {
      result = await graph(source, {fields: `business_discovery.username(${handle}){${profileFields}}`}, token);
    } catch (error) {
      // If Meta rejects the website field, check the profile without it.
      if (!(error instanceof OrganicError) || error.status !== 502 || error.metaCode === 110 || error.metaSubcode === 2207013) throw error;
      result = await graph(source, {fields: `business_discovery.username(${handle}){${profileFields.replace(',website', '')}}`}, token);
    }
    const profile = result.business_discovery;
    if (!profile?.username) throw new LookupError('This profile is not a public business or creator account.', 404, 'unsupported');
    return profile as Profile;
  });
}
