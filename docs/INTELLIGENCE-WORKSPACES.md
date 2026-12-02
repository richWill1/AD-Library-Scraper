# AdSnoop intelligence workspaces

## Existing architecture

The public research app is HTML, CSS and browser JavaScript served by Next.js rewrites. Next.js route handlers own advertiser resolution, Meta Ads Library queries, Instagram Business Discovery, connected-account analytics, competitor comparison, creative media and seasonal data. The browser retains saved ideas, media references and observed ad changes. My Competitors keeps its existing account integration and browser fallback.

Render maps the preview service to `preview/apple-inspired-adsnoop` and the public web service and collector to `main`. The credential-free preview proxies selected public paid endpoints to the existing production API. The collector and Cloudflare R2 handle creatives and snapshots. The R2 advertiser directory stores Page observations, and optional Postgres stores Meta connection records. The sitemap, static landing pages and seasonal pages support Search Console. GA4 is consent-gated and restricted to the production hostname.

## Navigation and route migration

| Previous entry | Current entry | Behaviour |
| --- | --- | --- |
| `/` | `/` | Home retains its existing search and editorial content. Selecting an advertiser opens Paid Media. |
| `/?page=ID&name=NAME`, `/?q=TERM` | Existing links accepted | Extension actions still use the legacy parser. New navigation uses workspace URLs. |
| Discover ad grid | `/paid-media/{brand}/meta/ads` | Current ads, filters and previews. |
| Intelligence | `/paid-media/{brand}/meta` | Creative mix, estimated spend where available, activity, age and other existing Meta analysis. `/creative` is accepted under the Meta route. |
| Messaging and saved ideas | `/paid-media/{brand}/meta/messaging`, `/paid-media/saved` | Existing messaging and browser-saved ideas. |
| Current and past ads on main | `/paid-media/{brand}/meta/history`, `/my-competitors/history` | Reuses the existing archive renderer and status filters. Active benchmark data remains separate. |
| Organic Activity tab | `/organic-social/{brand}/instagram`, with `/posts` and `/engagement` | Instagram profile and recent public posts. Engagement opens the visible-engagement ranking. |
| `/tracker` | `/my-competitors` | Permanent redirect. Deep links for history, mix, activity, messaging and remix. |
| `/seasonal` | `/seasonal` | Existing event selection. Reachable from the supporting footer navigation. |
| New commerce routes | `/tiktok-shop`, `/products`, `/shops`, `/creators`, `/videos`, `/trends` under TikTok Shop | Independent navigation and clearly labelled coming-soon pages. Entity detail routes also resolve to this state. |

The first level is the intelligence area. Meta and Instagram are the supported platforms at the second level. Report sections sit below the platform. Commerce uses entity types at the second level and individual records below them. Paid and Organic have distinct server-rendered landing metadata. Preview, dynamic brand routes, My Competitors and commerce placeholders carry noindex directives. The sitemap retains existing entries and adds the two public landing routes.

## Brand identity and data

The Meta Page ID is the current stable brand key. Human-readable slugs decorate that key, so name spelling changes cannot select another Page. Server-side verified website and Instagram evidence can be stored with verification time in the existing bounded R2 advertiser-directory records. Older records remain readable. No SQL migration is required.

The browser restores recently selected identities for the session. Matching uses official website evidence from the existing resolver, then a clearly identified username candidate or manual entry. Manual confirmations stay in that browser session. A name match or verified badge does not automatically confirm a relationship. Regional Page IDs remain distinct. Cross-Page consolidation and multi-account stewardship require independently verified evidence and are future work.

Paid results are retained for up to five minutes across workspace changes in the same document, with five recent Page and coverage combinations bounded in memory. Instagram caches ten feeds for up to five minutes and deduplicates in-flight lookups. The server retains its existing API caches and rate limits. Paid search renders the first batch while collecting subsequent pages. The first-page UI deliberately marks the dataset as partial while a cursor exists.

Reused components include the shared search and advertiser picker, brand header, research tabs, ad cards and previews, comparison and history controls, the Instagram profile renderer, the cookie choice panel, seasonal pages and existing APIs.

## TikTok Shop data and entity relationships

A future authorised connector can return market-scoped records with source, source timestamp, retrieved timestamp and provenance for each metric. Represent products, shops, sellers, creators and videos independently. Model a shop’s product listing, a seller’s shop, a creator’s video and any product tagged in that video as separate relationships. Affiliate offers or attributed activity belong on explicit relationships when supported by source evidence. A brand cross-link requires an independently verified brand relationship and never follows from a creator tagging a product.

TikTok Shop describes separate seller and creator authorisation. Seller scopes cover data for a connected seller and creator scopes cover data that the creator grants. Neither proves entitlement to a UK-wide competitor feed. The workspace currently makes zero TikTok requests and shows no commerce metrics. No market-wide public feed or commercial reuse rights were established. Before activating any connector, confirm UK availability, app approval and scopes, permitted collection and redistribution, endpoint quotas, refresh cadence and any contract pricing using the actual app. Keep unauthorised, rate-limited and stale data distinguishable in the integration contract.

- [TikTok Shop affiliate integration documentation](https://partner.tiktokshop.com/docv2/page/affiliate-integration)
- [TikTok Shop creator authorisation guide](https://partner.tiktokshop.com/docv2/page/678e3a362dccb8030ea6f98c)

## Analytics

| Event | Parameters |
| --- | --- |
| `page_view` | `page_location`, `page_title`, `page_referrer`. Brand pages use a section template. Query parameters, search text and Page IDs are omitted. |
| `intelligence_section_view` | `intelligence_area`, `platform`, `subsection`. |
| `platform_switch` | Section context plus `previous_section`, `destination_section` for Paid and Organic transitions. |
| `brand_search`, `brand_search_success`, `brand_search_no_results` | Section context plus `search_status` and, for no results, `result_count`. |
| `brand_tab_view` | `tab` (`paid_ads` or `organic_instagram`) and `brand_id` (the public Facebook Page ID in the brand URL). Sent once per arrival at a brand's Paid Ads or Organic Instagram view: direct landings, tab switches and back/forward count; sections inside a view do not. |
| `brand_match_confirmed`, `brand_match_failed` | Organic context plus `match_method` and `match_confidence_band` when known. |
| `competitor_added`, `competitor_comparison_started`, `ad_detail_view`, `organic_post_view` | Section context plus `entity_type`. |
| `filter_applied`, `feature_unavailable` | Section context and an applicable status or match method. |

The existing advertiser-search event and article attribution remain. The live site keeps the existing Google page-view configuration. Consent gates Google dispatch, and route changes emit `intelligence_section_view` independently. Local `adsnoop:analytics` events exercise route transitions without sending manual page views to production. GA4 DebugView and the web stream’s Enhanced Measurement history setting still need verification. Product, creator and shop detail events are reserved until those views have data.

- [Google’s manual page view guidance](https://developers.google.com/analytics/devguides/collection/ga4/views)

## Cost, rollback and follow-up

The implementation uses existing Render, Meta and R2 resources. There are no new paid services, runtime dependencies or database migration. The verified directory record is a few extra fields per existing advertiser. TikTok Shop has no external API or storage cost in its current state.

Rollback by reverting the preview implementation commit on the preview branch, or redeploying its prior Render deployment. The original preview head is `9b59f9580a99c900fa3db4c3b761708cecdf1b64`. The directory change is additive and the previous implementation can read it.

1. Validate live Meta history and Instagram coverage across known, ambiguous and regional brands. Add a stable Instagram account ID and verified multiple-account relationships where the data supports them.
2. Confirm production GA4 history settings and test the event stream in a consented DebugView session before any production release.
3. Benchmark representative warm and cold live searches against the 10-second target, including multi-page advertisers and Render cold starts.
4. Validate the TikTok Shop partner app in the UK and document scopes, endpoint quotas and data terms before implementing the first connector.
5. Promote Creative Mix and Instagram Posts to more granular report modules when the underlying data supports distinct analysis views. Add wider shareable filter state and verified cross-workspace links.

## Verification

- Next.js production build and TypeScript checks passed.
- Existing brand search, advertiser discovery, tracker, spend, messaging and research regression scripts passed.
- Local Chromium with fixture API responses passed workspace switching, URL and active-state changes, deep links, reload, back and forward, ad history, Instagram feed reuse, TikTok isolation, legacy links, seasonal redirect, sitemap and route measurement. Keyboard focus and viewport width were checked at 320 px and 390 px.
- Fixture test with a 150 ms first Meta response and a 450 ms second response. Three fresh-browser runs per revision measured from submitting Sharps to the first visible ad card. Baseline was 818, 836 and 2,016 ms. Upgrade was 239, 216 and 220 ms. Median moved from 836 ms to 220 ms. These are fixture timings and do not establish the live 10-second target.
- The local route sequence issued two paid calls for two pages, one Instagram feed call across its sections, and no repeat calls when revisiting either workspace. Nine page-view events were emitted for nine visited route states, with brand identifiers redacted from analytics payloads. Production-property DebugView remains a pre-release check.

## Paid Ads and Organic Instagram tabs

Every brand page shows two tabs directly under the brand header: **Paid Ads** (`/paid-media/{slug}-{pageId}/meta/ads`, plus `/meta`, `/meta/messaging`, `/meta/history`) and **Organic Instagram** (`/organic-social/{slug}-{pageId}/instagram`, plus `/posts` and `/engagement`). They are links to those URLs, so refresh, deep links, back and forward and new tabs all restore the same brand and view. Organic data is only requested when the Organic Instagram view opens.

Instagram matching keeps the advertiser (Page ID) and the Instagram account separate. Order: the visitor's own choice (stored in this browser, keyed by their account and the Page ID, with the Instagram account ID once known), then `content/organic/instagram-accounts.json` (trusted shared mappings, edited by hand like `content/seasonal/brands.json`), then the official-website link found by advertiser search. Name matches from `/api/instagram-match` are checked to exist and shown as suggestions to confirm, labelled Global or Regional; a regional profile never replaces the global one silently. Business Discovery only looks up exact usernames, so there is no account search; people can type an @handle or paste a profile link.

Connection problems (expired token, missing permission, setup) show visitors a temporary-unavailability message and log `[organic-activity] ACTION NEEDED: …` in the service logs.
