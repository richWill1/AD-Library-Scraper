import { NextRequest, NextResponse } from 'next/server';
import { graph, idPattern, OrganicError } from '@/lib/organic';

type Post = { id:string; caption?:string; timestamp:string; permalink:string; media_type:string; media_product_type?:string; like_count?:number; comments_count?:number };
type Feed = { posts:Post[]; partial:boolean };
const cache = new Map<string,{expires:number; feed:Feed}>();
let windowEnds = 0, requests = 0;

export async function GET(req:NextRequest) {
  const handle = (req.nextUrl.searchParams.get('handle') || '').toLowerCase();
  if (!/^[a-z0-9._]{1,30}$/.test(handle)) return NextResponse.json({error:'Enter a valid Instagram handle.'},{status:400});
  const id = process.env.ADSNOOP_PUBLIC_IG_ID || '';
  const token = process.env.ADSNOOP_PUBLIC_IG_TOKEN;
  if (!token || !idPattern.test(id)) return NextResponse.json({error:'AdSnoop’s public Instagram connection is awaiting activation.'},{status:503});
  const now = Date.now(), hit = cache.get(handle);
  if (hit && hit.expires > now) return NextResponse.json(hit.feed);
  if (now >= windowEnds) { windowEnds = now + 60000; requests = 0; }
  if (++requests > 20) return NextResponse.json({error:'Instagram lookup is busy. Try again in a minute.'},{status:429});
  try {
    const fields = 'business_discovery.username('+handle+'){media.limit(100){id,caption,timestamp,permalink,media_type,media_product_type,like_count,comments_count}}';
    const result = await graph(id,{fields},token);
    const media = result.business_discovery?.media;
    if (!Array.isArray(media?.data)) return NextResponse.json({error:'No eligible public feed was returned for this handle.'},{status:404});
    const feed:Feed = {posts:media.data.map((p:Post)=>({id:p.id,caption:p.caption,timestamp:p.timestamp,permalink:p.permalink,media_type:p.media_type,media_product_type:p.media_product_type,like_count:p.like_count,comments_count:p.comments_count})),partial:Boolean(media.paging?.next)};
    if (cache.size >= 200) cache.delete(cache.keys().next().value!);
    cache.set(handle,{expires:now+300000,feed});
    return NextResponse.json(feed);
  } catch (error) {
    const status = error instanceof OrganicError ? error.status : 502;
    return NextResponse.json({error:status===429?'Meta is limiting public lookups. Try again later.':'Meta could not return public Instagram posts for this lookup.'},{status});
  }
}
