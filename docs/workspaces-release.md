# AdSnoop personal workspaces — first increment

Implemented against production main `d44c42d` on 8 December 2026 in an isolated checkout. The original local checkout contains earlier uncommitted organic/spend work and was preserved.

## Functionality

`/workspace` provides personal projects with website, industry, description, optional logo URL, target audience and positioning. Each project has saved Meta ads and private notes, collections with membership controls, tracked competitors, saved research with safe resume links and editable/exportable text briefs. Projects and all content support editing and confirmed deletion. Search spans all personal projects. Existing ad-card Save and competitor actions and the research context bar use the selected project when enabled. Free workspaces have no project or competitor-list plan cap; the existing comparison dashboard retains its separate concurrent-comparison behaviour.

A responsive sidebar preserves the AdSnoop eye wordmark and colour palette, has desktop collapse and a mobile menu, and links only to existing destinations. Workspaces refresh after saves, when the browser regains focus, or on explicit Refresh; this is not realtime collaboration. Creative thumbnails reuse already available permanent public media URLs; opening workspaces does not start bulk media collection. Research resume re-runs the query; it does not pretend the original live results remain unchanged.

Browser saves from the current and older research board can be explicitly imported in batches. Imports are transactional, retry-safe and deduplicated per project; device originals remain. Private workspace content stays in memory, with only the selected project identifier in tab storage. Export is a user-requested download.

## Security and storage

`GET/POST /api/workspace` requires a signed Clerk JWT. Verification checks the RSA signature, issuer derived from the configured publishable key, authorised party, expiry, issue time and subject. Mutations reject cross-origin requests, bound streamed JSON input and rate-limit verified users. Ownership is derived only from the verified user, never an incoming workspace ID. Every transaction locks that user's personal workspace; all project/entry lookups include that workspace. Composite foreign keys prevent cross-workspace references. Edits and deletes require the observed revision to avoid stale-device overwrites. Errors are fixed safe messages and private responses use `private, no-store` and `Vary: Authorization`.

Postgres tables separate workspaces, membership roles, projects, typed content, collection membership and completed imports. The structure can represent future team/agency workspaces, but those features are not exposed. Schema initialization is atomic and guarded by a transaction advisory lock. The pool is bounded to three connections. Private data never uses the public R2 creative/snapshot helpers. Missing reach remains null.

## Activation gate — no resources provisioned

Accounts already work in production. Private workspaces remain hidden unless **both** `WORKSPACES_ENABLED=true` and a private `WORKSPACE_DATABASE_URL` (or existing `META_DATABASE_URL`) are configured. Storage failure never falls back to public R2 or silently marks local changes as synced. No Postgres exists in the AdSnoop Render workspace at audit time; Clerk metadata is limited to 8 KB and is not suitable for this content.

Recommended next activation, subject to cost approval: one Frankfurt Postgres `0.1c-256mb` with 1 GB, approximately $6 compute + $0.30 storage/month, no storage autoscaling or compute upgrade. Connect `adsnoop-web` using its internal URL; retain all existing environment variables. The target baseline becomes approximately $20.30/month before existing variable R2 usage. Confirm final Dashboard pricing before creation. Nothing has been purchased or upgraded.

After approval: create storage, configure the two private flags, wait for deployment, test with real Clerk accounts on two devices and a second account, then expose the private workspace navigation. Existing automated browser tests use synthetic Clerk sessions and a real embedded Postgres engine; real customer sign-up, email delivery and live database provisioning are not claimed as verified.

## Other changes

Migrated production references now target `adsnoop-web` and its service ID. Collector health uses the configured allowlisted collector URL. Seasonal startup and periodic work require explicit `SEASONAL_BACKGROUND_ENABLED=true`; fixing migration IDs does not automatically start previously disabled collection. Existing on-demand seasonal research remains available.

Next.js is patched from 16.3.8 to 16.5.1; npm audit reports zero vulnerabilities. Existing test module loading handles relative TypeScript and JSON files; the archived media fixture is tested at its capture time and checked for later expiry.

## Verification commands

```sh
npm ci
npm test
npm run typecheck
npm run build
# In a separate terminal: npm start
npx playwright install chromium
npm run test:browser
npm audit
```

The API suite exercises real RSA JWTs, anonymous and forged access, personal provisioning, CRUD, cross-user and cross-project attempts, duplicate saves, private notes, stale revisions, rollback, idempotent imports, cascade deletion, restart persistence and disabled storage. Browser checks exercise the actual workspace route/SQL with only authentication and public advertising sources stubbed, plus desktop/mobile layout, project creation/deletion, ad-card saves, collections, notes, competitor saves, saved research, brief export, another device, sign-out/account switching and natural registration prompts.

## Remaining increments

Owner Data Centre, budgeted reusable collection jobs, the three-sector catalogue pilot, unified catalogue/source adapters, AI Creative Discovery and persistent change-based Radar have not been released in this increment. Google research is recorded separately. They must not be advertised as available. Current R2 object/byte usage could not be independently inventoried with the connected tools; configuration and existing code paths were audited, without exposing credentials or scanning public storage.
