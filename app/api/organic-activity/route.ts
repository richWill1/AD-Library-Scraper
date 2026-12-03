import { NextResponse } from 'next/server';
import { LookupError, instagramFeed, normaliseHandle } from '@/lib/instagram-discovery';

export async function GET(request: Request) {
  const handle = normaliseHandle(new URL(request.url).searchParams.get('handle') || '');
  try {
    return NextResponse.json(await instagramFeed(handle));
  } catch (error) {
    const failure = error instanceof LookupError ? error : new LookupError('Meta could not load this Instagram feed. Try again shortly.', 502, 'unavailable');
    return NextResponse.json({error: failure.message, reason: failure.reason}, {status: failure.status});
  }
}
