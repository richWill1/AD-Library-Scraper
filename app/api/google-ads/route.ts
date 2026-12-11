import { sessionUser } from "@/lib/clerk-auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const headers = { "Cache-Control": "private, no-store", Vary: "Authorization" };
const platforms = new Set(["SEARCH", "SHOPPING", "YOUTUBE"]);
const formats = new Set(["text", "image", "video"]);
const advertiserId = /^AR\d{1,30}$/;
const creativeId = /^CR\d{1,30}$/;
const pageSize = 24;
const dailyLimit = 12;
let budget = { day: "", count: 0 };

function fail(status: number, error: string) {
  return Response.json({ error }, { status, headers });
}

function previewUrl(value: unknown) {
  if (typeof value !== "string") return null;
  try {
    const url = new URL(value);
    if (url.protocol === "https:" && !url.username && !url.password && !url.port &&
        ["tpc.googlesyndication.com", "i.ytimg.com"].includes(url.hostname)) {
      return url.href;
    }
  } catch {
    return null;
  }
  return null;
}

function shownDate(value: unknown) {
  if (typeof value !== "number" || !Number.isSafeInteger(value) ||
      value <= 0 || value > 253402300799) return null;
  return new Date(value * 1000).toISOString().slice(0, 10);
}

function toAd(row: unknown) {
  if (!row || typeof row !== "object") return null;
  const { advertiser_id, ad_creative_id, advertiser, format, target_domain, image, first_shown, last_shown } =
    row as Record<string, unknown>;
  if (typeof advertiser_id !== "string" || !advertiserId.test(advertiser_id) ||
      typeof ad_creative_id !== "string" || !creativeId.test(ad_creative_id)) return null;
  return {
    id: ad_creative_id,
    advertiserId: advertiser_id,
    advertiser: typeof advertiser === "string" && advertiser.trim() ? advertiser.trim().slice(0, 200) : "Advertiser",
    format: typeof format === "string" && formats.has(format) ? format : null,
    domain: typeof target_domain === "string" ? target_domain.trim().slice(0, 255) : "",
    preview: previewUrl(image),
    firstShown: shownDate(first_shown),
    lastShown: shownDate(last_shown),
    sourceUrl: `https://adstransparency.google.com/advertiser/${advertiser_id}/creative/${ad_creative_id}?region=GB`,
  };
}

function validCursor(value: unknown): value is string {
  return typeof value === "string" && /^[A-Za-z0-9_+/=-]{1,1024}$/.test(value);
}

export async function GET(request: Request) {
  const key = process.env.SERPAPI_API_KEY?.trim();
  const pilotUsers = process.env.GOOGLE_ADS_PILOT_USERS?.split(",").map(id => id.trim()).filter(Boolean);
  if (!key || !pilotUsers?.length) return fail(503, "Google Ads API access is awaiting pilot setup.");

  const user = await sessionUser(request);
  if (!user) return fail(401, "Sign in to use the Google Ads pilot.");
  if (!pilotUsers.includes(user)) return fail(403, "Google Ads API access is limited to pilot accounts.");

  const { searchParams } = new URL(request.url);
  if (!searchParams.has("q")) return Response.json({ ready: true }, { headers });

  const query = (searchParams.get("q") ?? "").trim();
  const platform = searchParams.get("platform");
  const format = searchParams.get("format");
  const cursor = searchParams.get("cursor");
  if (query.length < 2 || query.length > 160 || /[\u0000-\u001F\u007F]/.test(query) ||
      (platform && !platforms.has(platform)) || (format && !formats.has(format)) ||
      (cursor && !validCursor(cursor))) {
    return fail(400, "Enter a valid advertiser or domain and choose a supported filter.");
  }

  const day = new Date().toISOString().slice(0, 10);
  if (day !== budget.day) budget = { day, count: 0 };
  if (budget.count >= dailyLimit) return fail(429, "Today’s Google Ads pilot request limit has been reached.");
  budget.count += 1;

  const url = new URL("https://serpapi.com/search.json");
  url.search = new URLSearchParams({
    engine: "google_ads_transparency_center",
    api_key: key,
    region: "2826",
    num: String(pageSize),
    [advertiserId.test(query) ? "advertiser_id" : "text"]: query,
  }).toString();
  if (platform) url.searchParams.set("platform", platform);
  if (format) url.searchParams.set("creative_format", format);
  if (cursor) url.searchParams.set("next_page_token", cursor);

  try {
    const response = await fetch(url, { cache: "no-store", redirect: "error", signal: AbortSignal.timeout(12_000) });
    if (response.status === 429) return fail(429, "The Google Ads provider’s request quota has been reached.");
    if (!response.ok) return fail(502, "Google Ads results are temporarily unavailable.");
    const data = await response.json();
    if (!data || typeof data !== "object") return fail(502, "Google Ads results are temporarily unavailable.");
    // SerpApi can return a successful HTTP response with an empty-search message.
    const empty = data.search_metadata?.status === "Success" && data.search_information?.total_results === 0;
    if ((data.error || !Array.isArray(data.ad_creatives)) && !empty) {
      return fail(502, "Google Ads results are temporarily unavailable.");
    }
    const ads = Array.isArray(data.ad_creatives) ? data.ad_creatives.slice(0, pageSize).map(toAd).filter(Boolean) : [];
    const next = data.serpapi_pagination?.next_page_token;
    return Response.json({ ads, nextCursor: validCursor(next) && next !== cursor ? next : null }, { headers });
  } catch {
    return fail(502, "Google Ads results are temporarily unavailable. Try again shortly.");
  }
}
