import { sessionUser, sameSiteRequest } from '@/lib/clerk-auth';
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
const headers = { 'Cache-Control': 'private, no-store', 'Vary': 'Authorization', 'X-Content-Type-Options': 'nosniff' };
const response = (data: unknown, status = 200) => Response.json(data, { status, headers });
const rate = new Map<string,{at:number,n:number}>();
export async function POST(req: Request) {
  const owners = (process.env.CONTENT_STUDIO_OWNER_IDS || '').split(',').map(s => s.trim()).filter(s => /^user_[A-Za-z0-9]+$/.test(s));
  if (!owners.length || !sameSiteRequest(req) || !req.headers.get('origin')) return response({error:'Forbidden'},403);
  const user = await sessionUser(req);
  if (!user || !owners.includes(user)) return response({error:'Forbidden'},403);
  const now=Date.now(), recent=rate.get(user);
  if(recent&&now-recent.at<60000){if(++recent.n>10)return response({error:'Rate limit'},429);}
  else rate.set(user,{at:now,n:1});
  if(!req.headers.get('content-type')?.startsWith('application/json'))return response({error:'JSON required'},415);
  const reader=req.body?.getReader();if(!reader)return response({error:'Missing input'},400);
  const chunks:Uint8Array[]=[];let size=0;
  try{
    for(;;){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>2048){await reader.cancel();return response({error:'Too large'},413);}chunks.push(value);}
    const input=JSON.parse(Buffer.concat(chunks).toString('utf8'));
    if(typeof input.query!=='string'||!input.query.trim()||input.query.length>100||typeof input.key!=='string'||!/^[A-Za-z0-9_-]{16,160}$/.test(input.key))return response({error:'Invalid input'},400);
    const url=new URL('https://api.pexels.com/videos/search');url.searchParams.set('query',input.query.trim());url.searchParams.set('per_page','8');
    const r=await fetch(url,{headers:{Authorization:input.key},redirect:'error',cache:'no-store',signal:AbortSignal.timeout(10000)});
    if(!r.ok)return response({error:'Stock search unavailable'},502);
    const data=await r.json();
    const videos=(Array.isArray(data.videos)?data.videos:[]).slice(0,8).flatMap((v:{url?:unknown;id?:unknown;duration?:unknown;user?:{name?:unknown}})=>{
      try{if(typeof v.url!=='string')return [];const u=new URL(v.url);if(u.protocol!=='https:'||!['www.pexels.com','pexels.com'].includes(u.hostname))return [];return [{url:u.href,title:'Pexels video '+String(v.id)+(typeof v.user?.name==='string'?' · '+v.user.name.slice(0,100):''),duration:typeof v.duration==='number'?v.duration:0}];}catch{return [];}
    });
    return response({videos});
  }catch{return response({error:'Stock search unavailable'},502);}
}
