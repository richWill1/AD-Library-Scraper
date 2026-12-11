import { randomUUID } from "node:crypto";
import { OrganicError } from "@/lib/organic";
import { destinations, publish, publishingConfig, publishingConnection, publishingStorage, type Post } from "@/lib/meta-publishing";

const uuid = /^[a-f\d]{8}-[a-f\d]{4}-4[a-f\d]{3}-[89ab][a-f\d]{3}-[a-f\d]{12}$/i;
const minute = 60_000;
const day = 24 * 60 * minute;
export const schedulingEnabled = () => process.env.META_PUBLISHING_SCHEDULER_ENABLED === "true";
const key = Symbol.for("adsnoop.publishing.scheduler");

export async function schedulePost(user: string, post: Post, date: unknown) {
  if (!schedulingEnabled()) throw new OrganicError("Scheduling is awaiting activation.", 503);
  const time = typeof date === "string" && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{3})?Z$/.test(date) ? Date.parse(date) : NaN;
  const now = Date.now();
  if (!Number.isFinite(time) || time < now + 2 * minute || time > now + 90 * day) {
    throw new OrganicError("Choose a time from two minutes to 90 days ahead.", 400);
  }
  const db = await publishingStorage();
  const token = await publishingConnection(user);
  if (!token) throw new OrganicError("Connect Meta before scheduling.", 403);
  const match = (await destinations(token)).find(item => item.id === post.destination && item.platform === post.platform && item.canPublish);
  if (!match) throw new OrganicError("This destination is unavailable for your Meta account.", 403);

  const result = await db.query(`
    INSERT INTO adsnoop_publishing_schedule(user_id,request_id,destination_name,post,publish_at,status)
    VALUES($1,$2,$3,$4,$5,'scheduled') ON CONFLICT DO NOTHING RETURNING request_id
  `, [user, post.requestId, match.name, JSON.stringify(post), new Date(time)]);
  if (!result.rowCount) {
    const { rows } = await db.query(
      "SELECT post,publish_at,status FROM adsnoop_publishing_schedule WHERE user_id=$1 AND request_id=$2",
      [user, post.requestId],
    );
    const previous = rows[0];
    if (!previous || new Date(previous.publish_at).getTime() !== time ||
        Object.entries(post).some(([field, value]) => previous.post[field] !== value) ||
        ["cancelled", "failed", "unknown"].includes(previous.status)) {
      throw new OrganicError("This scheduling request was already used. Review your calendar before retrying.", 409);
    }
  }
  return { requestId: post.requestId, publishAt: new Date(time).toISOString() };
}

export async function cancelScheduled(user: string, id: unknown) {
  if (typeof id !== "string" || !uuid.test(id)) throw new OrganicError("Invalid calendar entry.", 400);
  const db = await publishingStorage();
  const result = await db.query(
    "UPDATE adsnoop_publishing_schedule SET status='cancelled' WHERE user_id=$1 AND request_id=$2 AND status='scheduled'",
    [user, id],
  );
  if (!result.rowCount) throw new OrganicError("This post is no longer available to cancel. Refresh the calendar.", 409);
  return { cancelled: true };
}

export async function publishingCalendar(user: string, month: string) {
  if (!/^20\d{2}-(?:0[1-9]|1[0-2])$/.test(month)) throw new OrganicError("Choose a valid calendar month.", 400);
  const first = Date.parse(month + "-01T00:00:00Z");
  const end = new Date(first);
  end.setUTCMonth(end.getUTCMonth() + 1);
  // Include adjacent UTC days so the browser can group events in its timezone.
  const db = await publishingStorage();
  const { rows } = await db.query(`
    SELECT request_id,destination_name,post->>'message' AS message,post->>'platform' AS platform,publish_at,status,error,remote_id
    FROM adsnoop_publishing_schedule WHERE user_id=$1 AND publish_at >= $2 AND publish_at < $3
    UNION ALL
    SELECT request_id,destination_name,message,platform,COALESCE(published_at,created_at),status,NULL,remote_id
    FROM adsnoop_publishing_posts p WHERE user_id=$1 AND COALESCE(published_at,created_at) >= $2 AND COALESCE(published_at,created_at) < $3
      AND NOT EXISTS(SELECT 1 FROM adsnoop_publishing_schedule s WHERE s.user_id=p.user_id AND s.request_id=p.request_id)
    ORDER BY publish_at
  `, [user, new Date(first - day), new Date(end.getTime() + day)]);
  return { entries: rows };
}

export async function dispatchDuePosts() {
  const db = await publishingStorage();
  const claim = randomUUID();
  const { rows } = await db.query(`
    WITH due AS (
      SELECT user_id,request_id FROM adsnoop_publishing_schedule WHERE publish_at<=now()
        AND (status='scheduled' OR (status='processing' AND claimed_at<now()-interval '10 minutes'))
      ORDER BY publish_at FOR UPDATE SKIP LOCKED LIMIT 4
    )
    UPDATE adsnoop_publishing_schedule s SET status='processing',claimed_at=now(),claim_id=$1 FROM due
    WHERE s.user_id=due.user_id AND s.request_id=due.request_id
    RETURNING s.user_id,s.request_id,s.post,s.publish_at
  `, [claim]);
  for (const job of rows) {
    let status = "published", remoteId = null, message = null;
    try {
      // A restart can delay dispatch. Old queued posts require a new decision.
      if (Date.now() - new Date(job.publish_at).getTime() > day) {
        const previous = await db.query("SELECT status,remote_id FROM adsnoop_publishing_posts WHERE user_id=$1 AND request_id=$2", [job.user_id, job.request_id]);
        if (previous.rows[0]?.status === "published") remoteId = previous.rows[0].remote_id;
        else if (["unknown", "pending"].includes(previous.rows[0]?.status)) throw new OrganicError("Check Meta before trying this post again.", 409);
        else throw new OrganicError("This post missed its publishing time. Schedule it again.", 422);
      } else {
        remoteId = (await publish(job.user_id, job.post)).id;
      }
    } catch (error) {
      status = error instanceof OrganicError && error.status !== 409 ? "failed" : "unknown";
      message = error instanceof OrganicError ? error.message : "Publishing could not be confirmed. Check Meta before retrying.";
    }
    await db.query(
      "UPDATE adsnoop_publishing_schedule SET status=$3,remote_id=$4,error=$5 WHERE user_id=$1 AND request_id=$2 AND status='processing' AND claim_id=$6",
      [job.user_id, job.request_id, status, remoteId, message, claim],
    );
  }
}

export function startPublishingScheduler() {
  if (!schedulingEnabled() || !publishingConfig().ready || Reflect.get(globalThis, key)) return;
  Reflect.set(globalThis, key, true);
  async function tick() {
    try { await dispatchDuePosts(); }
    catch { console.error("AdSnoop publishing could not process scheduled posts."); }
    finally { setTimeout(() => { void tick(); }, 30_000).unref(); }
  }
  setTimeout(() => { void tick(); }, 5_000).unref();
}
