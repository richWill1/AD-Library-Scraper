# Organic Activity — Phase 1 progress

## Audit

- Preview already has the managed-account Organic content panel in My competitors. Its authenticated API has an Instagram Business Discovery probe via `/api/organic?page=<managed-page-id>&handle=<target-username>`. It uses that signed-in user's stored Meta connection. There is no verified public brand-dashboard provider or service-owned organic connection.
- Keep paid Ad Library credentials and routes as they are. Public organic lookup should use dedicated AdSnoop-controlled credentials and should never depend on a visitor's Meta login.
- The existing brand Facebook Page ID is a candidate for Facebook lookup. For Instagram, use a verified profile link or a user-confirmed handle. Meta restricts access to the Facebook Page's linked Instagram account field, so a third-party Page ID alone cannot be relied on to resolve the handle.

## Live proof

Run the Instagram probe with an AdSnoop app-role account and an AdSnoop-controlled Facebook Page linked to a professional Instagram account. Confirm access to the source account and use an independent professional target for the acceptance test. The current connection requests pages_show_list, pages_read_engagement, instagram_basic and instagram_manage_insights. Confirm the app's granted permissions and access level in the developer dashboard.

Record actual field presence, nulls, genuine zeros, pagination and Graph errors for AdSnoop, Rally Travel Retreats, Nike, Gymshark, Lucy & Yak and several independent businesses. No live field results have been verified. Only include fields in the default query once Meta accepts them. Probe profile metadata, media formats and public engagement individually. Treat views as unavailable unless the third-party endpoint returns them. Document how to distinguish a Reel from a generic video using fields actually returned.

Facebook Graph API documents Page Public Content Access for the published_posts edge. Check feature approval and token requirements for the exact edge and fields on an unmanaged Page before committing a provider. Validate Page profile fields, then post text/date/permalink, attachments and aggregate reaction/comment/share counts separately. App Review preparation includes the actual public lookup use case, test steps, preview URL, reproducible target, privacy and deletion links, and a recording demonstrating the requested access. The published_posts reference alone does not establish that any particular token or metric works.

References:
- https://developers.facebook.com/docs/graph-api/reference/shadow-ig-user/
- https://developers.facebook.com/docs/graph-api/reference/page/published_posts/
- https://developers.facebook.com/docs/graph-api/reference/page/
- https://developers.facebook.com/docs/resp-plat-initiatives/app-review/introduction

## Blocker and next action

Need authenticated access to the Meta developer app and an authorised professional source account to run live discovery. Once an unmanaged brand returns genuine data, wire the proven fields into the standalone Organic Activity tab on preview. Keep Facebook independent so pending approval cannot block Instagram. Use on-demand loading, bounded server caching, rate limits, pagination and platform/post ID deduplication. Compute 30-day posting rates only when pagination covers the full interval. Treat missing values separately from zero. Label visible engagement as potentially including paid promotion.

## Live verification — 2 December 2026

Meta Graph API Explorer v27.0 confirmed the AdSnoop Page is linked to @getadsnoop. AdSnoop Organic used that professional account as the source for a live Gymshark Business Discovery request. Meta returned the profile username, follower and media counts and three recent posts with timestamps, media types, likes and comments. The sample included two carousels and a video. This clears the first independent-brand data gate. Server-side credential setup, the preview tab, the wider brand test matrix and Facebook public access are still pending.

## Preview implementation

The brand dashboard now has an Organic Activity tab with manual Instagram username entry. The isolated Instagram endpoint uses META_ORGANIC_IG_ID and META_ORGANIC_ACCESS_TOKEN, with bounded in-memory caching and request throttling. Configure a dedicated, authorised Meta user token in Render Preview. Never copy it into the repository or chat. The site still needs an end-to-end live check, expanded field probes, account matching, pagination and Facebook access review.
