import { version } from '@/lib/organic';

// Early warning for the Instagram Business Discovery token
// (META_ORGANIC_ACCESS_TOKEN). Meta's debug_token reports whether it is
// valid and when it expires; a System User token reports no expiry at all.
// Results go to the service logs so a renewal is never a surprise.

const WARN_DAYS = 14;
let last: TokenHealth | null = null;

export type TokenHealth = {checkedAt: string; state: 'never-expires' | 'ok' | 'expiring' | 'invalid' | 'unchecked'; detail: string; expiresAt?: string; daysLeft?: number};

export function lastTokenHealth() { return last; }

export async function checkOrganicToken(): Promise<TokenHealth> {
  const token = process.env.META_ORGANIC_ACCESS_TOKEN || '';
  const appId = process.env.META_APP_ID || '';
  const secret = process.env.META_APP_SECRET || '';
  const checkedAt = new Date().toISOString();
  const done = (health: TokenHealth) => {
    last = health;
    const line = '[organic-token] ' + health.state + ': ' + health.detail;
    if (health.state === 'invalid' || health.state === 'expiring') console.error('[organic-activity] ACTION NEEDED: ' + health.detail);
    else console.log(line);
    return health;
  };
  if (!token) return done({checkedAt, state: 'unchecked', detail: 'META_ORGANIC_ACCESS_TOKEN is not set.'});
  if (!appId || !secret) return done({checkedAt, state: 'unchecked', detail: 'Set META_APP_ID and META_APP_SECRET to check when the Instagram token expires.'});
  try {
    const url = 'https://graph.facebook.com/' + version + '/debug_token?' + new URLSearchParams({input_token: token, access_token: appId + '|' + secret});
    const response = await fetch(url, {cache: 'no-store', signal: AbortSignal.timeout(10000)});
    const body = await response.json();
    const data = body?.data;
    if (!response.ok || !data) return done({checkedAt, state: 'unchecked', detail: 'Meta did not answer the token check (' + (body?.error?.message || response.status) + ').'});
    if (!data.is_valid) return done({checkedAt, state: 'invalid', detail: 'META_ORGANIC_ACCESS_TOKEN is no longer valid' + (data.error?.message ? ' (' + data.error.message + ')' : '') + '. Replace it to restore Organic Instagram.'});
    const ends = [Number(data.expires_at) || 0, Number(data.data_access_expires_at) || 0].filter(time => time > 0);
    if (!ends.length) return done({checkedAt, state: 'never-expires', detail: 'Instagram token is valid and does not expire (' + (data.type || 'token') + ').'});
    const end = Math.min(...ends) * 1000;
    const daysLeft = Math.floor((end - Date.now()) / 86400000);
    const expiresAt = new Date(end).toISOString();
    if (daysLeft <= WARN_DAYS) return done({checkedAt, state: 'expiring', expiresAt, daysLeft, detail: 'META_ORGANIC_ACCESS_TOKEN expires in ' + daysLeft + ' day' + (daysLeft === 1 ? '' : 's') + ' (' + expiresAt.slice(0, 10) + '). Replace it with a System User token that does not expire.'});
    return done({checkedAt, state: 'ok', expiresAt, daysLeft, detail: 'Instagram token is valid for ' + daysLeft + ' more days (' + expiresAt.slice(0, 10) + ').'});
  } catch (error) {
    return done({checkedAt, state: 'unchecked', detail: 'Token check failed: ' + (error instanceof Error ? error.message : 'unknown error')});
  }
}
