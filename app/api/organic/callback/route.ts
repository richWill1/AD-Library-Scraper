import { type NextRequest, NextResponse } from 'next/server';
import { consumeLoginState, unseal } from '@/lib/meta-token-store';
import { cookie, graph, organicConfig, pageBatch, saveConnection } from '@/lib/organic';

export async function GET(req: NextRequest) {
  const cfg = organicConfig();
  let outcome = 'failed';
  try {
    if (!cfg.ready) throw Error();
    const ticket = unseal<{user:string;state:string}>(req.cookies.get(cookie)?.value || '', cookie);
    const params = req.nextUrl.searchParams;
    if (params.get('state') !== ticket.state || !await consumeLoginState(ticket.state)) throw Error();
    if (params.get('error') === 'access_denied') outcome = 'cancelled';
    else {
      const code = params.get('code');
      if (!code || code.length > 4096) throw Error();
      const client = {client_id:cfg.appId,client_secret:cfg.secret};
      const short = await graph('oauth/access_token', {...client,redirect_uri:cfg.callback,code});
      if (!short.access_token) throw Error();
      const long = await graph('oauth/access_token', {...client,grant_type:'fb_exchange_token',fb_exchange_token:short.access_token});
      if (typeof long.access_token !== 'string' || !long.access_token) throw Error();
      const batch = await pageBatch(long.access_token,'');
      if (!batch.pages.length) outcome = 'no-pages';
      else { await saveConnection(ticket.user,long.access_token); outcome = 'connected'; }
    }
  } catch {}
  const dest = new URL('/tracker', req.url);
  dest.searchParams.set('organic',outcome);
  dest.hash = 'organic-content';
  const response = NextResponse.redirect(dest);
  response.headers.set('Cache-Control','no-store');
  response.headers.set('Referrer-Policy','no-referrer');
  response.cookies.set(cookie,'',{path:'/api/organic/callback',maxAge:0});
  return response;
}
