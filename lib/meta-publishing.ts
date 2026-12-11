import { createHash } from "node:crypto";
import { isIP } from "node:net";
import { graph, idPattern, organicConfig, OrganicError, version } from "@/lib/organic";
import { metaFetch } from "@/lib/meta-api";
import { database, publishingDatabaseUrl, seal, unseal } from "@/lib/meta-token-store";

const callbackPath = "/api/publishing/callback";
export const publishingPendingCookie = "adsnoop-publishing-pending";
export const publishingCookie = "adsnoop-publishing-login";
export const publishingView = "/portal";

export const publishingConfig = () => {
  const config = organicConfig(publishingDatabaseUrl());
  const configId = process.env.META_PUBLISHING_CONFIG_ID?.trim() || "";
  return {
    ...config, configId, callback: config.origin + callbackPath,
    ready: config.ready && idPattern.test(configId) &&
      process.env.META_PUBLISHING_ENABLED === "true",
  };
};

export type Destination = { id: string; name: string; platform: "facebook" | "instagram"; token: string; canPublish: boolean };
type Page = {
  id?: string; name?: string; tasks?: string[]; access_token?: string;
  instagram_business_account?: { id?: string; username?: string };
};

const publishingTasks = new Set(["CREATE_CONTENT", "MANAGE", "PROFILE_PLUS_CREATE_CONTENT", "PROFILE_PLUS_FULL_CONTROL", "PROFILE_PLUS_MANAGE"]);

export async function discoverDestinations(token: string) {
  const permissions = await graph("me/permissions", { limit: "100" }, token);
  const granted = new Set<string>((Array.isArray(permissions.data) ? permissions.data : [])
    .filter((item: { status?: string }) => item.status === "granted")
    .map((item: { permission: string }) => item.permission));
  if (!granted.has("pages_show_list") || !granted.has("pages_read_engagement")) {
    return { channels: [], issue: "page-permissions" };
  }
  const found = new Map<string, Destination>();
  let after = "";
  let listed = 0;
  for (let batch = 0; batch < 20; batch++) {
    const result = await graph("me/accounts", {
      fields: "id,name,access_token,tasks,instagram_business_account{id,username}",
      limit: "50", ...(after && { after }),
    }, token);
    if (!Array.isArray(result.data)) throw new OrganicError("Meta returned an incomplete Page list.", 502);
    for (const page of result.data as Page[]) {
      listed++;
      if (!page?.access_token || !page.id || !idPattern.test(page.id) || typeof page.name !== "string") continue;
      const content = Array.isArray(page.tasks) && page.tasks.some(task => publishingTasks.has(task));
      found.set("facebook:" + page.id, {
        id: page.id, name: page.name, platform: "facebook", token: page.access_token,
        canPublish: content && granted.has("pages_manage_posts"),
      });
      const ig = page.instagram_business_account;
      if (granted.has("instagram_basic") && ig?.id && idPattern.test(ig.id)) found.set("instagram:" + ig.id, {
        id: ig.id, name: typeof ig.username === "string" && ig.username ? "@" + ig.username : page.name,
        platform: "instagram", token: page.access_token,
        canPublish: content && granted.has("instagram_content_publish"),
      });
    }
    const next = result.paging?.next && result.paging?.cursors?.after;
    if (typeof next !== "string" || !next || next === after || next.length > 4000) break;
    after = next;
  }
  const channels = [...found.values()];
  return { channels, issue: channels.length ? null : listed ? "page-access" : granted.has("business_management") ? "no-destinations" : "portfolio-permission" };
}

export async function destinations(token: string) {
  return (await discoverDestinations(token)).channels;
}

let schema: Promise<unknown> | undefined;
export async function publishingStorage() {
  const db = database();
  schema ??= db.query(`
    CREATE TABLE IF NOT EXISTS adsnoop_publishing_connections (
      user_id text PRIMARY KEY, credential text NOT NULL, connected_at timestamptz NOT NULL
    );
    CREATE TABLE IF NOT EXISTS adsnoop_publishing_pending (
      ticket_hash text PRIMARY KEY, user_id text NOT NULL, credential text NOT NULL,
      started_at timestamptz NOT NULL, expires_at timestamptz NOT NULL
    );
    CREATE INDEX IF NOT EXISTS adsnoop_publishing_pending_expiry ON adsnoop_publishing_pending(expires_at);
    CREATE TABLE IF NOT EXISTS adsnoop_publishing_posts (
      user_id text NOT NULL, request_id uuid NOT NULL, fingerprint text NOT NULL,
      platform text NOT NULL, destination_name text NOT NULL, message text NOT NULL,
      status text NOT NULL CHECK (status IN ('pending','published','failed','unknown')),
      remote_id text, created_at timestamptz NOT NULL DEFAULT now(),
      PRIMARY KEY(user_id, request_id)
    );
    CREATE INDEX IF NOT EXISTS adsnoop_publishing_recent ON adsnoop_publishing_posts(user_id,created_at DESC);
    ALTER TABLE adsnoop_publishing_posts ADD COLUMN IF NOT EXISTS published_at timestamptz;
    CREATE TABLE IF NOT EXISTS adsnoop_publishing_schedule (
      user_id text NOT NULL, request_id uuid NOT NULL, destination_name text NOT NULL,
      post jsonb NOT NULL, publish_at timestamptz NOT NULL,
      status text NOT NULL CHECK(status IN ('scheduled','processing','published','cancelled','failed','unknown')),
      claimed_at timestamptz, remote_id text, error text,
      PRIMARY KEY(user_id,request_id)
    );
    ALTER TABLE adsnoop_publishing_schedule ADD COLUMN IF NOT EXISTS claim_id uuid;
    CREATE INDEX IF NOT EXISTS adsnoop_publishing_due ON adsnoop_publishing_schedule(publish_at)
      WHERE status IN ('scheduled','processing');
  `);
  try { await schema; } catch (error) { schema = undefined; throw error; }
  return db;
}

const hashTicket = (ticket: string) => createHash("sha256").update(ticket).digest("hex");

export async function stagePublishingConnection(ticket: string, user: string, token: string, startedAt: number) {
  const db = await publishingStorage();
  await db.query("DELETE FROM adsnoop_publishing_pending WHERE expires_at <= now()");
  await db.query(`
    INSERT INTO adsnoop_publishing_pending(ticket_hash,user_id,credential,started_at,expires_at)
    VALUES($1,$2,$3,$4,now()+interval '5 minutes')
  `, [hashTicket(ticket), user, seal(token, "publishing:" + user), new Date(startedAt)]);
}

export async function finishPublishingConnection(ticket: string, user: string) {
  if (!/^[a-zA-Z0-9_-]{43}$/.test(ticket)) return false;
  const db = await publishingStorage();
  const result = await db.query(`
    WITH pending AS (
      DELETE FROM adsnoop_publishing_pending WHERE ticket_hash=$1 AND user_id=$2 AND expires_at>now()
      RETURNING user_id,credential,started_at
    )
    INSERT INTO adsnoop_publishing_connections(user_id,credential,connected_at)
    SELECT user_id,credential,started_at FROM pending
    ON CONFLICT(user_id) DO UPDATE SET credential=EXCLUDED.credential, connected_at=EXCLUDED.connected_at
    WHERE adsnoop_publishing_connections.connected_at<=EXCLUDED.connected_at RETURNING user_id
  `, [hashTicket(ticket), user]);
  return result.rowCount === 1;
}

export async function publishingConnection(user: string) {
  const db = await publishingStorage();
  const { rows } = await db.query("SELECT credential FROM adsnoop_publishing_connections WHERE user_id=$1", [user]);
  return rows[0]?.credential ? unseal<string>(rows[0].credential, "publishing:" + user) : null;
}

export async function disconnectPublishing(user: string) {
  const db = await publishingStorage();
  // A tombstone invalidates consent flows that started before the disconnect.
  await db.query(`
    WITH cleared AS (
      INSERT INTO adsnoop_publishing_connections(user_id,credential,connected_at) VALUES($1,'',now())
      ON CONFLICT(user_id) DO UPDATE SET credential='',connected_at=now() RETURNING user_id
    )
    UPDATE adsnoop_publishing_schedule SET status='cancelled'
    WHERE user_id IN (SELECT user_id FROM cleared) AND status='scheduled'
  `, [user]);
}

export async function publishingHistory(user: string) {
  const db = await publishingStorage();
  const { rows } = await db.query(
    "SELECT request_id,platform,destination_name,message,status,remote_id,created_at FROM adsnoop_publishing_posts WHERE user_id=$1 ORDER BY created_at DESC LIMIT 30",
    [user],
  );
  return rows;
}

export type Post = { requestId: string; platform: Destination["platform"]; destination: string; message: string; imageUrl: string; link: string };

function publicUrl(raw: unknown) {
  if (raw === "" || raw === undefined) return "";
  if (typeof raw !== "string" || raw.length > 2048) throw new OrganicError("Enter a valid public HTTPS URL.", 400);
  try {
    const url = new URL(raw.trim());
    if (url.protocol !== "https:" || url.username || url.password || url.port || !url.hostname.includes(".") ||
        isIP(url.hostname) || /(?:^|\.)(?:localhost|local|internal|test|invalid)\.?$/i.test(url.hostname)) throw Error();
    return url.href;
  } catch {
    throw new OrganicError("Enter a valid public HTTPS URL.", 400);
  }
}

export function readPost(input: Record<string, unknown>): Post {
  const { requestId, platform, destination } = input;
  if (typeof requestId !== "string" || !/^[a-f\d]{8}-[a-f\d]{4}-4[a-f\d]{3}-[89ab][a-f\d]{3}-[a-f\d]{12}$/i.test(requestId) ||
      (platform !== "facebook" && platform !== "instagram") || typeof destination !== "string" || !idPattern.test(destination)) {
    throw new OrganicError("Choose a publishing destination and try again.", 400);
  }
  const message = typeof input.message === "string" ? input.message.trim() : "";
  const imageUrl = publicUrl(input.imageUrl);
  const link = publicUrl(input.link);
  if (message.length > (platform === "instagram" ? 2200 : 10000)) throw new OrganicError("Shorten your caption before publishing.", 400);
  if (platform === "instagram" && (!imageUrl || link)) throw new OrganicError("Instagram requires a public JPEG URL. Add any link as text in your caption.", 400);
  if ((!message && !link && !imageUrl) || (imageUrl && link)) throw new OrganicError("Add text, a link or a photo. Use one attachment type per post.", 400);
  return { requestId, platform, destination, message, imageUrl, link };
}

class UnconfirmedPublish extends Error {}

async function writeMeta(path: string, fields: Record<string, string>, token: string, publishes: boolean) {
  let response: Response;
  try {
    response = await metaFetch("https://graph.facebook.com/" + version + "/" + path, {
      method: "POST", body: new URLSearchParams(fields), headers: { Authorization: "Bearer " + token },
      cache: "no-store", redirect: "error", signal: AbortSignal.timeout(12000),
    });
  } catch {
    if (publishes) throw new UnconfirmedPublish();
    throw new OrganicError("Meta could not prepare this post.", 502);
  }
  const body = await response.json().catch(() => null);
  if (publishes && (response.status >= 500 || (!body && response.ok))) throw new UnconfirmedPublish();
  if (!response.ok || body?.error || !body) {
    if (body?.error?.code === 190) throw new OrganicError("Your Meta connection has expired. Reconnect to publish.", 403);
    if (response.status === 429 || [4, 17, 32, 613].includes(body?.error?.code)) throw new OrganicError("Meta is limiting publishing requests. Try again later.", 429);
    if ([10, 200].includes(body?.error?.code)) throw new OrganicError("Meta did not grant publishing access for this profile.", 403);
    throw new OrganicError("Meta rejected this post. Check the destination and media URL.", 422);
  }
  const id = body.post_id ?? body.id;
  if (typeof id !== "string" || !/^\d{1,30}(?:_\d{1,30})?$/.test(id)) {
    if (publishes) throw new UnconfirmedPublish();
    throw new OrganicError("Meta did not return an image container.", 502);
  }
  return id;
}

async function sendPost(post: Post, destination: Destination) {
  if (post.platform === "instagram") {
    const container = await writeMeta(destination.id + "/media", { image_url: post.imageUrl, caption: post.message }, destination.token, false);
    return writeMeta(destination.id + "/media_publish", { creation_id: container }, destination.token, true);
  }
  return post.imageUrl
    ? writeMeta(destination.id + "/photos", { url: post.imageUrl, caption: post.message, published: "true" }, destination.token, true)
    : writeMeta(destination.id + "/feed", { message: post.message, ...(post.link && { link: post.link }) }, destination.token, true);
}

const uncertain = () => new OrganicError("Publishing could not be confirmed. Check Meta before attempting another post.", 409);

export async function publish(user: string, post: Post) {
  const db = await publishingStorage();
  const fingerprint = createHash("sha256").update(JSON.stringify(post)).digest("hex");
  const existing = async () => {
    const { rows } = await db.query("SELECT fingerprint,status,remote_id FROM adsnoop_publishing_posts WHERE user_id=$1 AND request_id=$2", [user, post.requestId]);
    const previous = rows[0];
    if (!previous) return null;
    if (previous.fingerprint !== fingerprint) throw new OrganicError("This publishing request has already been used.", 409);
    if (previous.status === "published") return { id: previous.remote_id };
    if (previous.status === "failed") throw new OrganicError("Meta rejected this request. Review the post before starting a new attempt.", 422);
    throw uncertain();
  };
  const repeat = await existing();
  if (repeat) return repeat;
  const token = await publishingConnection(user);
  if (!token) throw new OrganicError("Connect Meta before publishing.", 403);
  const match = (await destinations(token)).find(item => item.id === post.destination && item.platform === post.platform && item.canPublish);
  if (!match) throw new OrganicError("This destination is unavailable for your Meta account.", 403);

  // Reserve the operation before the external write. Duplicate requests cannot
  // reach Meta, even if the first response is interrupted after publishing.
  const claim = await db.query(`
    INSERT INTO adsnoop_publishing_posts(user_id,request_id,fingerprint,platform,destination_name,message,status)
    VALUES($1,$2,$3,$4,$5,$6,'pending') ON CONFLICT DO NOTHING RETURNING request_id
  `, [user, post.requestId, fingerprint, post.platform, match.name, post.message]);
  if (!claim.rowCount) {
    const result = await existing();
    if (result) return result;
    throw uncertain();
  }
  try {
    if (await publishingConnection(user) !== token) throw new OrganicError("The Meta connection changed. Confirm the destination again.", 409);
    const id = await sendPost(post, match);
    try {
      await db.query("UPDATE adsnoop_publishing_posts SET status='published',remote_id=$3,published_at=now() WHERE user_id=$1 AND request_id=$2", [user, post.requestId, id]);
    } catch {
      throw new UnconfirmedPublish();
    }
    return { id };
  } catch (error) {
    const unknown = error instanceof UnconfirmedPublish;
    await db.query("UPDATE adsnoop_publishing_posts SET status=$3 WHERE user_id=$1 AND request_id=$2 AND status='pending'",
      [user, post.requestId, unknown ? "unknown" : "failed"]).catch(() => {});
    if (unknown) throw uncertain();
    throw error;
  }
}
