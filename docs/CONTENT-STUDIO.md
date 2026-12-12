# Private Content Studio (beta)

Route: /workspace/content-studio. This is intentionally not linked from public navigation and does not change the existing Business Portal visibility.

## Enable for an owner

In the relevant Render service's private environment settings, set CONTENT_STUDIO_OWNER_IDS to a comma-separated list of approved Clerk user IDs (user_...). Obtain the exact ID from the Clerk dashboard, not an email address. The existing Clerk configuration must be enabled. Missing or invalid configuration denies access. The access endpoint verifies the current Clerk session using the existing server-side verifier and checks the owner allowlist. The static shell and JavaScript contain no private data; browser-only functionality is not an enforceable entitlement boundary. Do not store secrets or private assets in public files.

## Workflow

Select locally stored footage you have permission or a valid legal basis to reuse, choose a caption or enter your own, trim to a maximum of 30 seconds, preview, confirm reuse rights, then export. The scene remains centered with either contain or crop-to-fill. The official AdSnoop wordmark sits low in the frame. Output uses a 1080 x 1920 canvas and browser MediaRecorder: MP4 where the browser supports it, WebM otherwise. Original audio is optional. Export runs at playback speed; keep the tab visible. Source and output are not uploaded to the server. No additional service, API or storage is provisioned.

## Acceptance checks (before deployment to main)

- Signed-out, non-owner, missing allowlist and invalid bearer token are denied; allowed owner can open the editor.
- Test an H.264/AAC MP4 with sound on desktop Chrome and Safari; inspect output dimensions, playback, audio, trim and caption wrapping. Check the fallback container and ensure its format is clearly labelled.
- Test portrait and landscape files, long captions, cancel, another upload, sign-out and mobile layout. Files over 100 MB and trims over 30 seconds must not export.
- Check the existing homepage, workspace and hidden /portal redirect remain unchanged.
- Check npm run typecheck, npm test and npm run build on the feature branch before enabling.
- Validate real social-platform upload compatibility; MediaRecorder outputs are browser-dependent.

Not included: automatic movie downloads, paid provider integration, persistent clip library, batch export, scheduling, guaranteed H.264 MP4 encoding or public user access. These require separate testing and, for footage sourcing, suitable reuse rights. No deployment or paid resource creation is part of this branch.
