# Private Content Studio (beta)

Route: /workspace/content-studio. The private workspace shows a Content Studio link only after the server confirms owner access. It is intentionally not linked from public navigation and does not change the existing Business Portal visibility.

## Enable for an owner

In Render private environment settings, set CONTENT_STUDIO_OWNER_EMAIL to the owner's verified primary Clerk email, or CONTENT_STUDIO_OWNER_IDS to an explicit comma-separated list of Clerk user IDs (user_...). The ID allowlist takes precedence. The email bootstrap verifies the signed-in user's current primary email against Clerk's server-side user record and denies unverified, banned or locked accounts. Never commit the owner email or credentials. The existing Clerk configuration must be enabled. Missing or invalid configuration denies access. The access endpoint verifies the current Clerk session using the existing server-side verifier and checks the owner allowlist. The static shell and JavaScript contain no private data; browser-only functionality is not an enforceable entitlement boundary. Do not store secrets or private assets in public files.

## Workflow

Select locally stored footage you have permission or a valid legal basis to reuse, choose a caption or enter your own, trim to a maximum of 30 seconds, preview, confirm reuse rights, then export. The scene remains centered with either contain or crop-to-fill. The official AdSnoop wordmark sits low in the frame. Output uses a 1080 x 1920 canvas and browser MediaRecorder: MP4 where the browser supports it, WebM otherwise. Original audio is optional. Export runs at playback speed; keep the tab visible. Source and output are not uploaded to the server. No additional service, API or storage is provisioned.

## Acceptance checks (before deployment to main)

- Signed-out, non-owner, missing allowlist and invalid bearer token are denied; allowed owner can open the editor.
- Test an H.264/AAC MP4 with sound on desktop Chrome and Safari; inspect output dimensions, playback, audio, trim and caption wrapping. Check the fallback container and ensure its format is clearly labelled.
- Test portrait and landscape files, long captions, cancel, another upload, sign-out and mobile layout. Files over 100 MB and trims over 30 seconds must not export.
- Check the existing homepage, workspace and hidden /portal redirect remain unchanged.
- Check npm run typecheck, npm test and npm run build on the feature branch before enabling.
- Validate real social-platform upload compatibility; MediaRecorder outputs are browser-dependent.

The web adaptation includes all 60 original captions, topic filters, favourites, dismissals, reaction search links, optional live Pexels search, adjustable caption size/weight, framing, subtle eyes, an IndexedDB finished-video library and per-channel manual publishing queue. Pexels keys are supplied per request over HTTPS and are not persisted; the owner-only proxy uses a fixed upstream and rate limit. Film searches open source pages; downloading and importing footage remains manual. Browser storage is scoped to the signed-in user ID and website origin; Chrome extension storage does not migrate, videos do not sync between devices, and users should download backups. Not included: automatic movie downloads, unlimited generated jokes, cloud library, batch export, automatic publishing or scheduling, guaranteed H.264 MP4 encoding or public user access. These require separate testing and, for footage sourcing, suitable reuse rights. No deployment or paid resource creation is part of this branch.

Additional checks: verify 60 captions, daily idea rotation and filters, saved/dismissed ideas, actual Pexels search with valid key, owner denial for stock endpoint, local video and publishing queue persistence, sign-out and account switching, MP4 upload compatibility. JS syntax and control ID checks performed; full build and browser tests pending.
