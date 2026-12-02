import { randomBytes } from 'node:crypto';
import { type NextRequest, NextResponse } from 'next/server';
import { sessionUser } from '@/lib/clerk-auth';
import { createLoginState, seal } from '@/lib/meta-token-store';
import { graph, connection, cookie, disconnect, feed, idPattern, OrganicError, organicConfig, pageBatch, scopes, version } from '@/lib/organic';

const json = (body: unknown, status = 200) => NextResponse.json(body, {status, headers:{'Cache-Control':'private, no-store'}});
async function handle(req: NextRequest) {
  try {
    const user = await sessionUser(req);
    if (!user) return json({error:'Sign in to view your organic content.'}, 401);
    if (req.method === 'DELETE') { await disconnect(user); return json({connected:false}); }
    const cfg = organicConfig();
    if (!cfg.ready) return json({error:'Organic connections are awaiting Meta setup.'}, 503);
    if (req.method === 'POST') {
      if (req.nextUrl.origin !== cfg.origin) return json({error:'Meta login is configured for a different AdSnoop domain.'}, 400);
      const state = randomBytes(32).toString('base64url');
      await createLoginState(state, Date.now());
      const params = new URLSearchParams({client_id:cfg.appId,redirect_uri:cfg.callback,state,scope:scopes,response_type:'code',auth_type:'rerequest'});
      const response = json({url:'https://www.facebook.com/' + version + '/dialog/oauth?' + params});
      response.cookies.set(cookie, seal({user,state}, cookie), {httpOnly:true,secure:cfg.origin.startsWith('https:'),sameSite:'lax',maxAge:600,path:'/api/organic/callback'});
      return response;
    }
    const token = await connection(user);
    if (!token) return json({connected:false});
    const q = req.nextUrl.searchParams;
    const batch = q.get('batch') || '', after = q.get('after') || '';
    const pageId = q.get('page'), platform = q.get('platform') || 'facebook';
    if (batch.length > 4000 || after.length > 4000 || (pageId !== null && !idPattern.test(pageId)) || !['facebook','instagram'].includes(platform))
      return json({error:'Invalid selection.'}, 400);
    const {pages,next} = await pageBatch(token,batch);
    if (!pageId) return json({connected:true,pages:pages.map(p=>({id:p.id,name:p.name,instagram:!!p.instagram_business_account?.id})),next});
    const page = pages.find(p=>p.id===pageId);
    if (!page) return json({error:'This Page is unavailable in your connection.'}, 403);
    if (q.has('handle')) {
      const handle = q.get('handle') || '';
      if (!/^[a-z0-9._]{1,30}$/i.test(handle)) return json({error:'Enter a valid Instagram handle.'}, 400);
      const ig = page.instagram_business_account?.id;
      if (!ig || !idPattern.test(ig)) return json({error:'Select a Page with a linked professional Instagram account.'}, 400);
      const fields = 'business_discovery.username(' + handle + '){username,media.limit(100){id,caption,timestamp,permalink,media_type,media_product_type,like_count,comments_count}}';
      const result = await graph(ig, {fields}, token);
      const media = result.business_discovery?.media;
      if (!Array.isArray(media?.data)) return json({error:'No public professional feed was available for this handle.'}, 404);
      return json({posts:media.data, partial:Boolean(media.paging?.next)});
    }
    return json(await feed(page,platform,after));
  } catch (error) {
    return error instanceof OrganicError ? json({error:error.message}, error.status) : json({error:'Organic content is temporarily unavailable.'}, 502);
  }
}
export const GET = handle;
export const POST = handle;
export const DELETE = handle;
