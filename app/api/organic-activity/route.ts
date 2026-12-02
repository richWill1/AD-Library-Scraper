import { NextResponse } from 'next/server';
import { OrganicError, graph, idPattern } from '@/lib/organic';

const cache = new Map<string, { expires: number; data: unknown }>();
const pending = new Map<string, Promise<unknown>>();
let requestTimes: number[] = [];

const baseMedia = 'id,caption,timestamp,permalink,media_type,media_url,like_count,comments_count';
// Video posters and carousel slides let the grid and viewer show every format.
const richMedia = baseMedia + ',thumbnail_url,children{id,media_type,media_url,thumbnail_url}';

async function discover(source: string, token: string, handle: string) {
  const fields = (media: string) => `business_discovery.username(${handle}){username,name,profile_picture_url,biography,followers_count,media_count,media.limit(30){${media}}}`;
  let result;
  try {
    result = await graph(source, {fields: fields(richMedia)}, token);
  } catch (error) {
    // If Meta rejects the extra media fields, fall back to the basic feed.
    if (!(error instanceof OrganicError) || error.status !== 502) throw error;
    result = await graph(source, {fields: fields(baseMedia)}, token);
  }
  const { business_discovery: profile } = result;
  if (!profile?.username || !Array.isArray(profile.media?.data)) {
    throw new OrganicError('Meta returned no public professional feed for this username.', 404);
  }
  const { media, ...account } = profile;
  const posts = Array.from(new Map<string, unknown>(media.data.map((post: {id:string}) => [post.id,post])).values());
  return { profile:account, posts, hasMore:Boolean(media.paging?.next) };
}

export async function GET(request: Request) {
  const handle = (new URL(request.url).searchParams.get('handle') || '').trim().replace(/^@/, '').toLowerCase();
  if (!/^[a-z0-9._]{1,30}$/.test(handle)) return NextResponse.json({error:'Enter a valid Instagram username.'},{status:400});
  const source = process.env.META_ORGANIC_IG_ID || '';
  const token = process.env.META_ORGANIC_ACCESS_TOKEN || '';
  if (!token || !idPattern.test(source)) return NextResponse.json({error:'The Instagram connection is awaiting setup.',code:'ORGANIC_NOT_CONFIGURED'},{status:503});
  const now = Date.now();
  const cached = cache.get(handle);
  if (cached && cached.expires > now) return NextResponse.json(cached.data);
  try {
    let work = pending.get(handle);
    if (!work) {
      requestTimes = requestTimes.filter(time => now - time < 60000);
      if (requestTimes.length >= 20 || pending.size >= 4) return NextResponse.json({error:'Organic Activity is busy. Try again in a minute.'},{status:429});
      requestTimes.push(now);
      work = discover(source,token,handle).then(data => {
        if (cache.size >= 100) {
          const oldest = cache.keys().next().value;
          if (oldest !== undefined) cache.delete(oldest);
        }
        cache.set(handle,{data,expires:Date.now()+300000});
        return data;
      }).finally(() => pending.delete(handle));
      pending.set(handle,work);
    }
    return NextResponse.json(await work);
  } catch (error) {
    if (error instanceof OrganicError && error.status === 404) return NextResponse.json({error:error.message},{status:404});
    if (error instanceof OrganicError && error.status === 403) {
      const expired = error.message.includes('expired');
      return NextResponse.json({
        error: expired ? 'The Instagram connection needs renewal.' : 'The Instagram connection lacks permission to read this feed.',
        code: expired ? 'ORGANIC_CONNECTION_EXPIRED' : 'ORGANIC_PERMISSION_REQUIRED',
      }, {status:503});
    }
    const rateLimited = error instanceof OrganicError && error.status === 429;
    return NextResponse.json({error:rateLimited?'Meta is limiting organic requests. Try again shortly.':'Meta could not load this Instagram feed. Check the username or try again shortly.'},{status:rateLimited?429:502});
  }
}
