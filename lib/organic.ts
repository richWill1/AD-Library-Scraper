import { database, seal, unseal } from '@/lib/meta-token-store';
import { metaFetch } from '@/lib/meta-api';

export const version = 'v26.0';
export const scopes = 'pages_show_list,pages_read_engagement,instagram_basic,instagram_manage_insights';
export const cookie = 'adsnoop-organic-login';
export const idPattern = /^\d{1,30}$/;

export function organicConfig(databaseUrl = process.env.META_DATABASE_URL) {
  const origin = process.env.META_SITE_URL || '';
  const appId = process.env.META_APP_ID || '';
  const secret = process.env.META_APP_SECRET || '';
  let validOrigin = false;
  try {
    const url = new URL(origin);
    validOrigin = url.origin === origin && (url.protocol === 'https:' ||
      (process.env.NODE_ENV !== 'production' && origin === 'http://localhost:3000'));
  } catch {}
  const ready = validOrigin && idPattern.test(appId) && !!secret && !!databaseUrl &&
    /^[\da-f]{64}$/i.test(process.env.META_TOKEN_ENCRYPTION_KEY || '');
  return { ready, origin, appId, secret, callback: origin + '/api/organic/callback' };
}

let schema: Promise<void> | undefined;
async function storage() {
  const db = database();
  schema ??= db.query('CREATE TABLE IF NOT EXISTS adsnoop_organic_connections (user_id text PRIMARY KEY, credential text NOT NULL)').then(() => {});
  try { await schema; } catch (error) { schema = undefined; throw error; }
  return db;
}
export async function saveConnection(user: string, token: string) {
  const db = await storage();
  await db.query('INSERT INTO adsnoop_organic_connections VALUES ($1,$2) ON CONFLICT(user_id) DO UPDATE SET credential=EXCLUDED.credential',
    [user, seal(token, 'organic:' + user)]);
}
export async function connection(user: string) {
  const db = await storage();
  const result = await db.query('SELECT credential FROM adsnoop_organic_connections WHERE user_id=$1', [user]);
  return result.rows.length ? unseal<string>(result.rows[0].credential, 'organic:' + user) : null;
}
export async function disconnect(user: string) {
  const db = await storage();
  await db.query('DELETE FROM adsnoop_organic_connections WHERE user_id=$1', [user]);
}

export class OrganicError extends Error {
  constructor(message: string, public status: number, public metaCode?: number, public metaSubcode?: number) { super(message); }
}
export async function graph(path: string, params: Record<string,string>, token = '') {
  const res = await metaFetch('https://graph.facebook.com/' + version + '/' + path + '?' + new URLSearchParams(params), {
    headers: token ? { Authorization: 'Bearer ' + token } : {}, cache: 'no-store', signal: AbortSignal.timeout(12000)
  });
  const body = await res.json();
  if (!res.ok || body.error) {
    const code = body.error?.code;
    const subcode = body.error?.error_subcode;
    if (code === 190) throw new OrganicError('Your Meta connection has expired. Reconnect to continue.', 403, code, subcode);
    if ([10, 200].includes(code)) throw new OrganicError('Meta has not granted access to this content. Check the Pages and permissions selected when connecting.', 403);
    if ([4,17,32,613].includes(code) || res.status === 429) throw new OrganicError('Meta is limiting requests. Try again later.', 429);
    throw new OrganicError('Meta could not return this content. Try again later.', 502, code, subcode);
  }
  return body;
}
export async function pageBatch(token: string, after: string) {
  const result = await graph('me/accounts', { fields:'id,name,access_token,instagram_business_account', limit:'50', ...(after && {after}) }, token);
  if (!Array.isArray(result.data)) throw new OrganicError('Meta returned an incomplete Page list.', 502);
  return { pages: result.data as {id:string;name:string;access_token:string;instagram_business_account?:{id:string}}[], next: nextCursor(result) };
}
function nextCursor(body: {paging?: {next?: string;cursors?: {after?: string}}}) {
  return body.paging?.next ? body.paging.cursors?.after || null : null;
}
export async function feed(page: Awaited<ReturnType<typeof pageBatch>>['pages'][number], platform: string, after: string) {
  const ig = platform === 'instagram';
  const id = ig ? page.instagram_business_account?.id : page.id;
  if (!id || !idPattern.test(id) || !page.access_token) throw new OrganicError('This channel is unavailable for the selected Page.', 400);
  const fields = ig ? 'id,caption,timestamp,permalink,media_type,media_product_type,media_url,thumbnail_url,like_count,comments_count' :
    'id,message,created_time,permalink_url,full_picture';
  const result = await graph(id + (ig ? '/media' : '/published_posts'), {fields, limit:'25', ...(after && {after})}, page.access_token);
  if (!Array.isArray(result.data)) throw new OrganicError('Meta returned an incomplete feed.', 502);
  return { posts:result.data.map((p:Record<string,unknown>) => ({
    id:p.id, text:(ig ? p.caption : p.message) || '', published:ig ? p.timestamp : p.created_time,
    link:ig ? p.permalink : p.permalink_url, format:ig ? (p.media_product_type === 'REELS' ? 'Reel' : p.media_type) : 'Facebook post',
    image:ig ? (p.media_type === 'VIDEO' ? p.thumbnail_url : p.media_url) : p.full_picture,
    likes:ig ? p.like_count ?? null : null, comments:ig ? p.comments_count ?? null : null
  })), next:nextCursor(result) };
}
