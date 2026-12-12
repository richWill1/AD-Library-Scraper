import { contentStudioOwner } from '@/lib/content-studio-auth';
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export async function GET(req: Request) {
  const headers = { 'Cache-Control': 'private, no-store', 'Vary': 'Authorization', 'X-Content-Type-Options': 'nosniff' };
  const user = await contentStudioOwner(req);
  return Response.json({ allowed: !!user }, { status: user ? 200 : 403, headers });
}
