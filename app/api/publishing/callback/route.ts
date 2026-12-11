import { randomBytes } from "node:crypto";
import { type NextRequest, NextResponse } from "next/server";
import { consumeLoginState, unseal } from "@/lib/meta-token-store";
import { graph } from "@/lib/organic";
import {
  discoverDestinations, publishingConfig, publishingCookie, publishingPendingCookie, publishingView, stagePublishingConnection,
} from "@/lib/meta-publishing";

export const runtime = "nodejs";

export async function GET(request: NextRequest) {
  const config = publishingConfig();
  const params = request.nextUrl.searchParams;
  let outcome = "failed";
  let pending = "";
  try {
    if (!config.ready) throw Error();
    const ticket = unseal<{ user: string; state: string }>(request.cookies.get(publishingCookie)?.value || "", publishingCookie);
    if (params.get("state") !== ticket.state || !/^user_[A-Za-z0-9]+$/.test(ticket.user)) throw Error();
    const startedAt = await consumeLoginState(ticket.state);
    if (startedAt === null) throw Error();

    if (params.get("error") === "access_denied") outcome = "cancelled";
    else {
      const code = params.get("code");
      if (!code || code.length > 4096 || params.has("error")) throw Error();
      const client = { client_id: config.appId, client_secret: config.secret };
      const short = await graph("oauth/access_token", { ...client, redirect_uri: config.callback, code });
      if (typeof short.access_token !== "string" || !short.access_token) throw Error();
      const long = await graph("oauth/access_token", {
        ...client, grant_type: "fb_exchange_token", fb_exchange_token: short.access_token,
      });
      if (typeof long.access_token !== "string" || !long.access_token) throw Error();
      const discovery = await discoverDestinations(long.access_token);
      if (!discovery.channels.length) outcome = discovery.issue || "no-destinations";
      else {
        const next = randomBytes(32).toString("base64url");
        await stagePublishingConnection(next, ticket.user, long.access_token, startedAt);
        pending = next;
        outcome = "verify-account";
      }
    }
  } catch {
    // OAuth details stay on the server. The previous connection remains available.
  }
  const redirect = new URL(publishingView, config.ready ? config.origin : request.nextUrl.origin);
  redirect.searchParams.set("meta", outcome);
  const response = NextResponse.redirect(redirect);
  response.headers.set("Cache-Control", "no-store");
  response.headers.set("Referrer-Policy", "no-referrer");
  response.cookies.set(publishingCookie, "", { path: "/api/publishing/callback", maxAge: 0 });
  if (pending) response.cookies.set(publishingPendingCookie, pending, {
    httpOnly: true, secure: config.origin.startsWith("https:"), sameSite: "lax", maxAge: 300, path: "/api/publishing",
  });
  return response;
}
