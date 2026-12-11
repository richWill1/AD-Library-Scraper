// Runs once when the server starts. On the live site, warm the seasonal trackers
// (loaded from the last saved result, then refreshed in the background).
export async function register() {
  if (process.env.NEXT_RUNTIME !== 'nodejs') return;
  if (process.env.META_PUBLISHING_SCHEDULER_ENABLED === 'true') {
    const { startPublishingScheduler } = await import('@/lib/meta-publishing-schedule');
    startPublishingScheduler();
  }
  // Instagram token: check at start-up and twice a day, warning in the logs
  // two weeks before it would expire.
  if (process.env.RENDER_SERVICE_ID && process.env.META_ORGANIC_ACCESS_TOKEN) {
    const {checkOrganicToken} = await import('@/lib/instagram-token-health');
    setTimeout(() => { void checkOrganicToken(); }, 15000);
    setInterval(() => { void checkOrganicToken(); }, 12 * 3600000).unref?.();
  }
  if (process.env.RENDER_SERVICE_ID !== 'srv-dc8rlcjrjlhs73fc6fpg' || process.env.SEASONAL_BACKGROUND_ENABLED !== 'true') return;
  const port = process.env.PORT || '10000';
  setTimeout(() => {
    for (const event of ['christmas', 'black-friday']) fetch(`http://127.0.0.1:${port}/api/seasonal?event=${event}`, {cache: 'no-store'}).catch(() => {});
  }, 8000);
}
