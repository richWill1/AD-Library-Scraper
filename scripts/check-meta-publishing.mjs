import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { PGlite } from "@electric-sql/pglite";
import { NextRequest } from "next/server.js";
import { moduleLoader } from "./test-module.mjs";

const db = new PGlite();
globalThis.publishingTestQuery = async (sql, values) => {
  if (!values && sql.includes(";")) return db.exec(sql);
  const result = await db.query(sql, values);
  return { ...result, rowCount: result.affectedRows || result.rows.length };
};
const mockModule = source => "data:text/javascript;base64," + Buffer.from(source).toString("base64");
const load = moduleLoader({
  pg: mockModule("export class Pool { on() {} query(sql, values) { return globalThis.publishingTestQuery(sql, values); } }"),
  "@/lib/clerk-auth": mockModule(`
    export async function sessionUser(req) {
      const id = req.headers.get("authorization")?.slice(7);
      return ["user_Alice", "user_Bob"].includes(id) ? id : null;
    }
    export function sameSiteRequest(req) { return req.headers.get("origin") === "https://preview.adsnoop.co.uk"; }
  `),
});
const origin = "https://preview.adsnoop.co.uk";
Object.assign(process.env, {
  WORKSPACE_DATABASE_URL: "postgres://test-only", META_TOKEN_ENCRYPTION_KEY: "ab".repeat(32),
  META_APP_ID: "123", META_APP_SECRET: "fixture-app-secret", META_SITE_URL: origin,
  WORKSPACES_ENABLED: "false", META_PUBLISHING_SCHEDULER_ENABLED: "true", META_PUBLISHING_CONFIG_ID: "321", META_PUBLISHING_ENABLED: "true",
});

const posts = [];
const scopes = ["pages_show_list", "pages_read_engagement", "pages_manage_posts", "instagram_basic", "instagram_content_publish"];
let transportFailure = false;
let includePages = true;
globalThis.fetch = async (input, options) => {
  const url = new URL(input);
  const path = url.pathname.replace(/^\/v26\.0\//, "");
  assert.equal(url.origin, "https://graph.facebook.com");
  const bearer = new Headers(options.headers).get("Authorization");
  if (path === "oauth/access_token") {
    assert.equal(url.searchParams.get("client_secret"), "fixture-app-secret");
    return Response.json({ access_token: url.searchParams.has("code") ? "short-lived-secret" : "long-lived-secret" });
  }
  if (path === "me/permissions") {
    assert.equal(bearer, "Bearer long-lived-secret");
    return Response.json({ data: scopes.map(permission => ({ permission, status: "granted" })) });
  }
  if (path === "me/accounts") {
    assert.equal(bearer, "Bearer long-lived-secret");
    if (!includePages) return Response.json({ data: [] });
    return Response.json({ data: [
      { id: "12345", name: "Test Page", access_token: "page-secret", tasks: ["CREATE_CONTENT"], instagram_business_account: { id: "67890", username: "testbusiness" } },
      { id: "99999", name: "Restricted Page", access_token: "restricted-secret", tasks: ["ADVERTISE"] },
    ] });
  }
  assert.equal(bearer, "Bearer page-secret");
  if (options.method !== "POST" && path === "12345/published_posts") {
    return Response.json({ data: [{ id: "12345_555", message: "A post from Meta", reactions: { summary: { total_count: 2 } } }] });
  }
  if (options.method !== "POST" && path === "12345_555/insights") {
    return Response.json({ data: [{ name: "post_media_view", values: [{ value: 0 }] }, { name: "post_total_media_view_unique", values: [{ value: 10 }] }] });
  }
  assert.equal(options.redirect, "error");
  assert.equal(options.method, "POST");
  posts.push([path, Object.fromEntries(options.body)]);
  if (transportFailure) throw Error("simulated lost response");
  return Response.json({ id: path.endsWith("/media") ? "888" : "555" });
};

delete process.env.META_DATABASE_URL;
const route = await load("app/api/publishing/route.ts");
const callback = await load("app/api/publishing/callback/route.ts");
const request = (method, user = "user_Alice", body, site = origin, query = "", cookie = "") => route[method](new NextRequest(origin + "/api/publishing" + query, {
  method, headers: { origin: site, authorization: "Bearer " + user, "content-type": "application/json", cookie },
  ...(body && { body: JSON.stringify(body) }),
}));
const input = { action: "publish", confirmed: true, platform: "facebook", destination: "12345",
  message: "Test content", requestId: randomUUID() };

try {
  assert.equal((await request("GET", "")).status, 401);
  assert.equal((await request("POST", "user_Alice", { action: "connect" }, "https://example.net")).status, 403);
  assert.equal((await request("POST", "user_Alice", input)).status, 403);
  const start = await request("POST", "user_Alice", { action: "connect" });
  assert.equal(start.status, 200);
  const authorize = new URL((await start.json()).url);
  assert.equal(authorize.searchParams.get("config_id"), "321");
  assert.equal(authorize.searchParams.get("response_type"), "code");
  const cookie = start.headers.get("set-cookie").split(";")[0];
  assert.match(start.headers.get("set-cookie"), /HttpOnly/i);
  const callbackRequest = state => new NextRequest(origin + "/api/publishing/callback?" + new URLSearchParams({
    state, code: "fixture-code",
  }), { headers: { cookie } });
  const state = authorize.searchParams.get("state");
  assert.match((await callback.GET(callbackRequest("forged"))).headers.get("location"), /meta=failed/);
  const redirect = await callback.GET(callbackRequest(state));
  assert.equal(redirect.headers.get("location"), origin + "/portal?meta=verify-account");
  const pending = redirect.cookies.get("adsnoop-publishing-pending");
  assert.ok(pending?.value);
  const pendingCookie = pending.name + "=" + pending.value;
  const complete = { action: "finish-connect" };
  assert.equal((await request("POST", "user_Bob", complete, origin, "", pendingCookie)).status, 409);
  assert.equal((await (await request("GET")).json()).connected, false);
  assert.equal((await request("POST", "user_Alice", complete, origin, "", pendingCookie)).status, 200);
  assert.equal((await request("POST", "user_Alice", complete, origin, "", pendingCookie)).status, 409);
  assert.match((await callback.GET(callbackRequest(state))).headers.get("location"), /meta=failed/);
  const { rows } = await db.query("SELECT credential FROM adsnoop_publishing_connections");
  assert.ok(!rows[0].credential.includes("long-lived-secret"));

  const connected = await (await request("GET")).text();
  assert.ok(!connected.includes("page-secret"));
  const { discoverDestinations } = await load("lib/meta-publishing.ts");
  includePages = false;
  assert.equal((await discoverDestinations("long-lived-secret")).issue, "portfolio-permission");
  scopes.push("business_management");
  assert.equal((await discoverDestinations("long-lived-secret")).issue, "no-destinations");
  includePages = true;
  assert.deepEqual(JSON.parse(connected).channels, [
    { id: "12345", name: "Test Page", platform: "facebook", canPublish: true },
    { id: "67890", name: "@testbusiness", platform: "instagram", canPublish: true },
    { id: "99999", name: "Restricted Page", platform: "facebook", canPublish: false },
  ]);
  assert.equal((await request("POST", "user_Bob", input)).status, 403);
  assert.equal((await request("POST", "user_Alice", { ...input, confirmed: false })).status, 400);
  assert.equal((await request("POST", "user_Alice", { ...input, destination: "99999" })).status, 403);
  assert.equal((await request("POST", "user_Alice", { ...input, imageUrl: "https://127.0.0.1/photo.jpg" })).status, 400);
  assert.equal(posts.length, 0);

  const repeated = await Promise.all([request("POST", "user_Alice", input), request("POST", "user_Alice", input)]);
  assert.ok(repeated.some(response => response.ok));
  assert.deepEqual(await (await request("POST", "user_Alice", input)).json(), { id: "555" });
  assert.deepEqual(posts, [["12345/feed", { message: "Test content" }]]);

  const instagram = { ...input, requestId: randomUUID(), platform: "instagram", destination: "67890",
    imageUrl: "https://example.co.uk/photo.jpg" };
  assert.equal((await request("POST", "user_Alice", instagram)).status, 200);
  assert.deepEqual(posts.slice(1), [
    ["67890/media", { image_url: instagram.imageUrl, caption: input.message }],
    ["67890/media_publish", { creation_id: "888" }],
  ]);

  const unconfirmed = { ...input, requestId: randomUUID() };
  transportFailure = true;
  assert.equal((await request("POST", "user_Alice", unconfirmed)).status, 409);
  assert.equal((await request("POST", "user_Alice", unconfirmed)).status, 409);
  assert.equal(posts.length, 4);
  const history = (await (await request("GET")).json()).history;
  assert.equal(history.length, 3);
  assert.equal(history.find(item => item.request_id === unconfirmed.requestId).status, "unknown");
  assert.deepEqual((await (await request("GET", "user_Bob")).json()).history, []);

  const activity = "?view=activity&platform=facebook&destination=12345";
  assert.equal((await request("GET", "user_Bob", undefined, origin, activity)).status, 403);
  const feed = await (await request("GET", "user_Alice", undefined, origin, activity)).json();
  assert.equal(feed.rows[0].reactions, 2);
  assert.equal(feed.rows[0].comments, null);
  const performance = await (await request("GET", "user_Alice", undefined, origin, activity.replace("activity", "performance"))).json();
  assert.equal(performance.rows[0].views, 0);
  assert.equal(performance.rows[0].reach, 10);

  transportFailure = false;
  const publishAt = new Date(Date.now() + 60 * 60_000).toISOString();
  const scheduled = { ...input, action: "schedule", requestId: randomUUID(), publishAt };
  assert.equal((await request("POST", "user_Alice", scheduled)).status, 200);
  assert.equal((await request("POST", "user_Alice", scheduled)).status, 200);
  const calendar = "?view=calendar&month=" + publishAt.slice(0, 7);
  const visits = (await (await request("GET", "user_Alice", undefined, origin, calendar)).json()).entries;
  assert.equal(visits.filter(item => item.request_id === scheduled.requestId).length, 1);
  assert.deepEqual((await (await request("GET", "user_Bob", undefined, origin, calendar)).json()).entries, []);
  const { dispatchDuePosts } = await load("lib/meta-publishing-schedule.ts");
  await dispatchDuePosts();
  assert.equal(posts.length, 4);
  await db.query("UPDATE adsnoop_publishing_schedule SET publish_at=now()-interval '1 minute' WHERE request_id=$1", [scheduled.requestId]);
  await Promise.all([dispatchDuePosts(), dispatchDuePosts()]);
  assert.equal(posts.length, 5);
  assert.equal((await db.query("SELECT status FROM adsnoop_publishing_schedule WHERE request_id=$1", [scheduled.requestId])).rows[0].status, "published");

  const cancelled = { ...scheduled, requestId: randomUUID() };
  assert.equal((await request("POST", "user_Alice", cancelled)).status, 200);
  assert.equal((await request("POST", "user_Bob", { action: "cancel-scheduled", requestId: cancelled.requestId })).status, 409);
  assert.equal((await request("POST", "user_Alice", { action: "cancel-scheduled", requestId: cancelled.requestId })).status, 200);
  await db.query("UPDATE adsnoop_publishing_schedule SET publish_at=now()-interval '1 minute' WHERE request_id=$1", [cancelled.requestId]);
  await dispatchDuePosts();
  assert.equal(posts.length, 5);

  assert.equal((await request("DELETE")).status, 200);
  assert.equal((await request("POST", "user_Alice", { ...input, requestId: randomUUID() })).status, 403);
  const disconnected = await (await request("GET")).json();
  assert.equal(disconnected.connected, false);
  assert.equal(disconnected.history.length, 4);
  console.log("Meta publishing checks passed: OAuth state and replay, encrypted connection, private destinations, confirmation, duplicate and uncertain requests, Instagram publishing and disconnect.");
} finally {
  await db.close();
}
