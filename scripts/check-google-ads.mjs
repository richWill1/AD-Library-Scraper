import assert from "node:assert/strict";
import { generateKeyPairSync, sign } from "node:crypto";
import { moduleLoader } from "./test-module.mjs";

const { privateKey, publicKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
const kid = "google-pilot-fixture";
const issuer = "https://fixture.clerk.accounts.dev";
process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY = "pk_test_" + Buffer.from("fixture.clerk.accounts.dev$").toString("base64");
process.env.CLERK_SECRET_KEY = "sk_test_fixture";
process.env.GOOGLE_ADS_PILOT_USERS = "user_Pilot";
delete process.env.SERPAPI_API_KEY;

function bearer(sub) {
  const encode = value => Buffer.from(JSON.stringify(value)).toString("base64url");
  const now = Math.floor(Date.now() / 1000);
  const signed = encode({ alg: "RS256", kid }) + "." +
    encode({ sub, iss: issuer, azp: "https://preview.adsnoop.co.uk", iat: now, exp: now + 60 });
  return signed + "." + sign("RSA-SHA256", Buffer.from(signed), privateKey).toString("base64url");
}

const calls = [];
globalThis.fetch = async (input, options) => {
  const url = new URL(input);
  if (url.hostname === "api.clerk.com") {
    return Response.json({ keys: [{ ...publicKey.export({ format: "jwk" }), kid }] });
  }
  assert.equal(url.origin, "https://serpapi.com");
  assert.equal(options.redirect, "error");
  assert.equal(url.searchParams.get("api_key"), "fixture-secret");
  assert.equal(url.searchParams.get("region"), "2826");
  calls.push(url.searchParams);
  if (url.searchParams.get("text") === "quota") return new Response(null, { status: 429 });
  if (url.searchParams.get("text") === "empty") {
    return Response.json({ search_metadata: { status: "Success" }, search_information: { total_results: 0 } });
  }
  return Response.json({
    ad_creatives: [
      { advertiser_id: "AR123", ad_creative_id: "CR123", advertiser: "Fixture", format: "text", first_shown: 1796083200, image: "https://tpc.googlesyndication.com/archive/simgad/123" },
      { advertiser_id: "AR123", ad_creative_id: "CR124", advertiser: "Fixture", image: "https://untrusted.example/preview" },
      { advertiser_id: "AR123", ad_creative_id: "https://untrusted.example/ad" },
    ],
    serpapi_pagination: { next_page_token: "fixture+page/2=", next: "https://serpapi.com/?api_key=fixture-secret" },
  });
};

const { GET } = await moduleLoader()("app/api/google-ads/route.ts");
const pilot = bearer("user_Pilot");
const request = (query = "", jwt = pilot) => GET(new Request("http://localhost/api/google-ads" + query, {
  headers: jwt ? { Authorization: "Bearer " + jwt } : {},
}));

assert.equal((await request()).status, 503);
process.env.SERPAPI_API_KEY = "fixture-secret";
assert.equal((await request("?q=example.org", "")).status, 401);
assert.equal((await request("?q=example.org", bearer("user_Other"))).status, 403);
assert.equal((await request("?q=example.org&platform=OTHER")).status, 400);
assert.deepEqual(await (await request()).json(), { ready: true });
assert.equal(calls.length, 0);

const response = await request("?q=example.org&platform=SEARCH&format=text");
assert.equal(response.headers.get("cache-control"), "private, no-store");
const raw = await response.text();
assert.ok(!raw.includes("fixture-secret"));
const first = JSON.parse(raw);
assert.equal(first.ads.length, 2);
assert.equal(first.ads[0].preview, "https://tpc.googlesyndication.com/archive/simgad/123");
assert.equal(first.ads[0].firstShown, "2026-12-01");
assert.equal(first.ads[0].sourceUrl, "https://adstransparency.google.com/advertiser/AR123/creative/CR123?region=GB");
assert.equal(first.ads[1].preview, null);
assert.equal(calls[0].get("text"), "example.org");
assert.equal(calls[0].get("platform"), "SEARCH");
assert.equal(calls[0].get("creative_format"), "text");

const page = new URLSearchParams({ q: "AR123", cursor: first.nextCursor });
assert.equal((await (await request("?" + page)).json()).nextCursor, null);
assert.equal(calls[1].get("advertiser_id"), "AR123");
assert.equal(calls[1].get("next_page_token"), "fixture+page/2=");
assert.deepEqual(await (await request("?q=empty")).json(), { ads: [], nextCursor: null });
assert.equal((await request("?q=quota")).status, 429);
while (calls.length < 12) assert.equal((await request("?q=empty")).status, 200);
assert.equal((await request("?q=empty")).status, 429);
assert.equal(calls.length, 12);

console.log("Google Ads checks passed: authentication, allowlist, UK filters, previews, pagination, empty results and quota.");
