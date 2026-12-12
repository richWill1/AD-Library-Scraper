import { sessionUser, sameSiteRequest } from '@/lib/clerk-auth';

// Owner access always fails closed. An explicit ID allowlist takes precedence
// over the initial verified-primary-email bootstrap.
export async function contentStudioOwner(req: Request): Promise<string|null> {
  if (!sameSiteRequest(req)) return null;
  const ids = (process.env.CONTENT_STUDIO_OWNER_IDS || '').split(',').map(s => s.trim()).filter(s => /^user_[A-Za-z0-9]+$/.test(s));
  const email = (process.env.CONTENT_STUDIO_OWNER_EMAIL || '').trim().toLowerCase();
  if (!ids.length && (!email || !process.env.CLERK_SECRET_KEY)) return null;
  const user = await sessionUser(req);
  if (!user) return null;
  if (ids.length) return ids.includes(user) ? user : null;
  try {
    const r = await fetch('https://api.clerk.com/v1/users/'+encodeURIComponent(user), {
      headers: {Authorization: 'Bearer '+process.env.CLERK_SECRET_KEY?.trim()},
      cache:'no-store', redirect:'error', signal:AbortSignal.timeout(8000)
    });
    if (!r.ok) return null;
    const record = await r.json();
    if (record.id !== user || record.banned || record.locked || typeof record.primary_email_address_id !== 'string' || !Array.isArray(record.email_addresses)) return null;
    const primary = record.email_addresses.find((a: {id?:string}) => a.id === record.primary_email_address_id);
    return primary?.verification?.status === 'verified' && typeof primary.email_address === 'string' && primary.email_address.trim().toLowerCase() === email ? user : null;
  } catch { return null; }
}
