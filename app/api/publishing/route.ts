import { randomBytes } from "node:crypto";
import { type NextRequest, NextResponse } from "next/server";
import { sameSiteRequest, sessionUser } from "@/lib/clerk-auth";
import { createLoginState, seal } from "@/lib/meta-token-store";
import { OrganicError, version } from "@/lib/organic";
import {
  discoverDestinations, disconnectPublishing, finishPublishingConnection, publish, publishingConfig, publishingConnection,
  publishingCookie, publishingHistory, publishingPendingCookie, readPost,
} from "@/lib/meta-publishing";

import { publishingActivity } from "@/lib/meta-publishing-activity";
import { cancelScheduled, publishingCalendar, schedulePost, schedulingEnabled } from "@/lib/meta-publishing-schedule";

export const runtime = "nodejs";
const json = (body: unknown, status = 200) => NextResponse.json(body, { status, headers: {
  "Cache-Control": "private, no-store", Vary: "Authorization",
} });

async function command(request: Request): Promise<Record<string, unknown>> {
  if (!request.headers.get("content-type")?.startsWith("application/json")) {
    throw new OrganicError("Send a JSON publishing request.", 415);
  }
  const reader = request.body?.getReader();
  if (!reader) throw new OrganicError("Missing publishing request.", 400);
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > 64 * 1024) {
      await reader.cancel();
      throw new OrganicError("The publishing request is too large.", 413);
    }
    chunks.push(value);
  }
  try {
    const data = JSON.parse(Buffer.concat(chunks).toString("utf8"));
    if (!data || typeof data !== "object" || Array.isArray(data)) throw Error();
    return data;
  } catch {
    throw new OrganicError("Invalid publishing request.", 400);
  }
}

async function handle(request: NextRequest) {
  try {
    if (request.method !== "GET" && !sameSiteRequest(request)) return json({ error: "Open AdSnoop to change publishing settings." }, 403);
    const user = await sessionUser(request);
    if (!user) return json({ error: "Sign in to your private workspace." }, 401);
    const config = publishingConfig();
    if (!config.ready) return json({ error: "Meta publishing is awaiting setup." }, 503);

    if (request.method === "DELETE") {
      await disconnectPublishing(user);
      return json({ connected: false });
    }
    if (request.method === "POST") {
      const input = await command(request);
      if (input.action === "finish-connect") {
        const ticket = request.cookies.get(publishingPendingCookie)?.value || "";
        if (!await finishPublishingConnection(ticket, user)) return json({ error: "Return to the same AdSnoop account that started this connection, or connect again." }, 409);
        const response = json({ connected: true });
        response.cookies.set(publishingPendingCookie, "", { path: "/api/publishing", maxAge: 0 });
        return response;
      }
      if (input.action === "publish" && input.confirmed === true) return json(await publish(user, readPost(input)));
      if (input.action === "schedule" && input.confirmed === true) return json(await schedulePost(user, readPost(input), input.publishAt));
      if (input.action === "cancel-scheduled") return json(await cancelScheduled(user, input.requestId));
      if (input.action !== "connect") return json({ error: "Review and confirm your post before publishing." }, 400);
      if (request.headers.get("origin") !== config.origin) return json({ error: "Open the AdSnoop domain configured for Meta Login." }, 400);
      const state = randomBytes(32).toString("base64url");
      await createLoginState(state, Date.now());
      const params = new URLSearchParams({
        client_id: config.appId, config_id: config.configId, redirect_uri: config.callback,
        state, response_type: "code", override_default_response_type: "true", auth_type: "rerequest",
      });
      const response = json({ url: "https://www.facebook.com/" + version + "/dialog/oauth?" + params });
      response.cookies.set(publishingCookie, seal({ user, state }, publishingCookie), {
        httpOnly: true, secure: config.origin.startsWith("https:"), sameSite: "lax", maxAge: 600,
        path: "/api/publishing/callback",
      });
      return response;
    }

    const query = request.nextUrl.searchParams;
    if (query.get("view") === "calendar") return json(await publishingCalendar(user, query.get("month") || ""));
    if (["activity", "performance"].includes(query.get("view") || "")) return json(await publishingActivity(user, query));
    const [token, history] = await Promise.all([publishingConnection(user), publishingHistory(user)]);
    try {
      const discovery = token ? await discoverDestinations(token) : { channels: [], issue: null };
      const channels = discovery.channels.map(({ id, name, platform, canPublish }) => ({ id, name, platform, canPublish }));
      return json({ connected: Boolean(token), channels, issue: discovery.issue, history, scheduling: schedulingEnabled() });
    } catch (error) {
      if (error instanceof OrganicError && error.metaCode === 190) {
        return json({ connected: false, expired: true, channels: [], history, scheduling: schedulingEnabled() });
      }
      throw error;
    }
  } catch (error) {
    return error instanceof OrganicError
      ? json({ error: error.message }, error.status)
      : json({ error: "Publishing is temporarily unavailable. If you submitted a post, check Meta and your publishing history before sending it again." }, 502);
  }
}

export const GET = handle;
export const POST = handle;
export const DELETE = handle;
