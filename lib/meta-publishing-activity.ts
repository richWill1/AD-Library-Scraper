import { graph, idPattern, OrganicError } from "@/lib/organic";
import { destinations, publishingConnection } from "@/lib/meta-publishing";

type MetaPost = {
  id?: string; caption?: string; message?: string; timestamp?: string; created_time?: string;
  permalink?: string; permalink_url?: string; media_type?: string; media_product_type?: string;
  like_count?: number; comments_count?: number; reactions?: { summary?: { total_count?: number } };
  comments?: { summary?: { total_count?: number } }; shares?: { count?: number };
};

const count = (value: unknown) => typeof value === "number" && Number.isFinite(value) && value >= 0 ? value : null;
function sourceLink(value: unknown) {
  try {
    const url = new URL(String(value));
    return url.protocol === "https:" && /(^|\.)(facebook\.com|instagram\.com)$/.test(url.hostname) ? url.href : null;
  } catch {
    return null;
  }
}

export async function publishingActivity(user: string, query: URLSearchParams) {
  const platform = query.get("platform");
  const id = query.get("destination") || "";
  const after = query.get("after") || "";
  const insights = query.get("view") === "performance";
  if (!idPattern.test(id) || !["facebook", "instagram"].includes(platform || "") || after.length > 4000) {
    throw new OrganicError("Choose a connected profile.", 400);
  }
  const token = await publishingConnection(user);
  const selected = token && (await destinations(token)).find(item => item.id === id && item.platform === platform);
  if (!selected) throw new OrganicError("This profile is unavailable for your Meta account.", 403);

  const instagram = platform === "instagram";
  const fields = instagram ? "id,caption,timestamp,permalink,media_type,media_product_type,like_count,comments_count"
    : "id,message,created_time,permalink_url,reactions.limit(0).summary(true),comments.limit(0).summary(true),shares";
  const result = await graph(id + (instagram ? "/media" : "/published_posts"), {
    fields, limit: insights ? "8" : "20", ...(after && { after }),
  }, selected.token);
  if (!Array.isArray(result.data)) throw new OrganicError("Meta returned an incomplete post list.", 502);

  const rows = (result.data as MetaPost[]).flatMap(row => {
    if (typeof row?.id !== "string" || !/^\d{1,30}(?:_\d{1,30})?$/.test(row.id)) return [];
    return [{
      id: row.id,
      text: String((instagram ? row.caption : row.message) || ""),
      date: String((instagram ? row.timestamp : row.created_time) || ""),
      link: sourceLink(instagram ? row.permalink : row.permalink_url),
      format: instagram ? (row.media_product_type === "REELS" ? "Reel" : String(row.media_type || "Post")) : "Page post",
      reactions: count(instagram ? row.like_count : row.reactions?.summary?.total_count),
      comments: count(instagram ? row.comments_count : row.comments?.summary?.total_count),
      shares: instagram ? null : count(row.shares?.count),
      views: null as number | null,
      reach: null as number | null,
    }];
  });

  const views = instagram ? "views" : "post_media_view";
  const reach = instagram ? "reach" : "post_total_media_view_unique";
  if (insights) {
    for (let index = 0; index < rows.length; index += 4) {
      await Promise.all(rows.slice(index, index + 4).map(async post => {
        try {
          const response = await graph(post.id + "/insights", { metric: views + "," + reach }, selected.token);
          for (const metric of response.data || []) {
            const value = count(metric.values?.at(-1)?.value ?? metric.total_value?.value);
            if (metric.name === views) post.views = value;
            if (metric.name === reach) post.reach = value;
          }
        } catch {
          // Post-level metrics can be unavailable even when the feed is readable.
        }
      }));
    }
  }
  const next = result.paging?.next && result.paging?.cursors?.after;
  return { rows, next: typeof next === "string" && next !== after && next.length <= 4000 ? next : null };
}
