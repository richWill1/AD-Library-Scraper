import { sessionUser, sameSiteRequest } from '@/lib/clerk-auth';
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export async function GET(req: Request) {
  const headers = { 'Cache-Control': 'private, no-store', 'Vary': 'Authorization', 'X-Content-Type-Options': 'nosniff' };
  const owners = (process.env.CONTENT_STUDIO_OWNER_IDS || '').split(',').map(s => s.trim()).filter(s => /^user_[A-Za-z0-9]+$/.test(s));
  if (!owners.length || !sameSiteRequest(req)) return Response.json({ allowed: false }, { status: 403, headers });
  const user = await sessionUser(req);
  return Response.json({ allowed: !!user && owners.includes(user) }, { status: !user ? 401 : owners.includes(user) ? 200 : 403, headers });
}
