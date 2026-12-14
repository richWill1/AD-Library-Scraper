(() => {
'use strict';
// Brand intelligence views for the private workspace: Home, Creative feed,
// Competitors, Saved and Insights. personal-workspace.js owns identity, the
// active brand and storage; this file reads public competitor data (Meta Ad
// Library through /api/ads and /api/media, Instagram Business Discovery through
// /api/organic-activity) and never invents a metric it cannot observe.

const W = () => window.adsnoopWorkspace;
const DAY = 86400000;
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const $ = id => document.getElementById(id);

// ---------- Icons (same stroke family as the navigation) ----------
const PATHS = {
  bookmark:'<path d="M6 3.5h12v17l-6-4.2-6 4.2z"/>',
  play:'<path d="M8 5.5v13l10.5-6.5z" fill="currentColor" stroke="none"/>',
  external:'<path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/>',
  copy:'<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V5a1 1 0 0 0-1-1H5a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h3"/>',
  note:'<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="m13.5 6.5 4 4"/>',
  brief:'<path d="m4 20 10-10M13 5l1-2 1 2 2 1-2 1-1 2-1-2-2-1z"/>',
  left:'<path d="m15 18-6-6 6-6"/>', right:'<path d="m9 18 6-6-6-6"/>',
  close:'<path d="M6 6l12 12M18 6 6 18"/>',
  filter:'<path d="M4 6h16M7 12h10M10 18h4"/>',
  comfortable:'<rect x="3.5" y="3.5" width="7" height="7" rx="1.5"/><rect x="13.5" y="3.5" width="7" height="7" rx="1.5"/><rect x="3.5" y="13.5" width="7" height="7" rx="1.5"/><rect x="13.5" y="13.5" width="7" height="7" rx="1.5"/>',
  compact:'<path d="M4 4h4v4H4zM10 4h4v4h-4zM16 4h4v4h-4zM4 10h4v4H4zM10 10h4v4h-4zM16 10h4v4h-4zM4 16h4v4H4zM10 16h4v4h-4zM16 16h4v4h-4z"/>',
  list:'<rect x="3.5" y="4" width="5" height="5" rx="1"/><rect x="3.5" y="15" width="5" height="5" rx="1"/><path d="M11.5 5.5h9M11.5 8h6M11.5 16.5h9M11.5 19h6"/>',
  refresh:'<path d="M20 11a8 8 0 0 0-14.3-4.9L4 8M4 4v4h4M4 13a8 8 0 0 0 14.3 4.9L20 16M20 20v-4h-4"/>',
  search:'<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>',
  heart:'<path d="M12 20s-7.5-4.4-7.5-10A4.3 4.3 0 0 1 12 7.5 4.3 4.3 0 0 1 19.5 10c0 5.6-7.5 10-7.5 10z"/>',
  comment:'<path d="M20 12a8 8 0 0 1-11.6 7.1L4 20l1-4.1A8 8 0 1 1 20 12z"/>',
  trend:'<path d="m3 17 6-6 4 4 8-8M15 7h6v6"/>',
  alert:'<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5v5M12 16h.01"/>',
  info:'<circle cx="12" cy="12" r="8.5"/><path d="M12 11v5M12 8h.01"/>',
  plus:'<path d="M12 5v14M5 12h14"/>',
  more:'<circle cx="5" cy="12" r="1.3"/><circle cx="12" cy="12" r="1.3"/><circle cx="19" cy="12" r="1.3"/>',
  meta:'<path d="M3.5 15c0-4 2-8 4.5-8 3.5 0 5 10 8.5 10 1.6 0 3-1.5 3-4.5 0-4-2-7.5-4.3-7.5C11.7 5 10.3 17 7 17c-2 0-3.5-.8-3.5-2z"/>',
  instagram:'<rect x="3.5" y="3.5" width="17" height="17" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="17" cy="7" r=".6"/>',
  globe:'<circle cx="12" cy="12" r="8.5"/><path d="M3.5 12h17M12 3.5c2.5 2.5 3.5 5.5 3.5 8.5s-1 6-3.5 8.5c-2.5-2.5-3.5-5.5-3.5-8.5s1-6 3.5-8.5z"/>',
};
const ic = (name, size = 18, cls = '') => `<svg class="bi-icon ${cls}" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${PATHS[name] || ''}</svg>`;

// ---------- Preferences and URL state ----------
const PREF_KEY = 'adsnoop-intel-prefs';
const prefs = (() => { try { return {layout:'comfortable', range:'7', ...JSON.parse(localStorage.getItem(PREF_KEY) || '{}')}; } catch { return {layout:'comfortable', range:'7'}; } })();
const savePrefs = () => { try { localStorage.setItem(PREF_KEY, JSON.stringify(prefs)); } catch {} };
const RANGES = [['7','Last 7 days'],['30','Last 30 days'],['90','Last 90 days'],['all','All available']];
const TABS = [['all','All'],['paid','Paid ads'],['organic','Organic'],['breakouts','Breakouts'],['saved','Saved']];
const FORMATS = [['','Any format'],['video','Video'],['image','Image'],['carousel','Carousel']];
const SORTS = {
  recent:['Most recent', () => true],
  engagement:['Highest engagement', t => t !== 'paid'],
  relative:['Highest relative engagement', t => t !== 'paid'],
  longest:['Longest running', t => t !== 'organic' && t !== 'breakouts'],
};
function readState() {
  const p = new URLSearchParams(location.search);
  const tab = TABS.some(t => t[0] === p.get('tab')) ? p.get('tab') : 'all';
  const range = RANGES.some(r => r[0] === p.get('range')) ? p.get('range') : prefs.range;
  return {
    tab, range,
    brands: (p.get('brands') || '').split(',').filter(Boolean),
    format: FORMATS.some(f => f[0] === p.get('format')) ? p.get('format') : '',
    sort: SORTS[p.get('sort')] ? p.get('sort') : (tab === 'breakouts' ? 'relative' : 'recent'),
    theme: p.get('theme') || '', offer: p.get('offer') === '1', longRunning: p.get('long') === '1',
    q: (p.get('q') || '').slice(0, 80), collection: p.get('collection') || '',
    c: p.get('c') || '', ctab: p.get('ctab') || 'overview', item: p.get('item') || '',
  };
}
// Filters replace history (so Back leaves the feed, not each chip); opening a
// creative or a competitor pushes, so Back closes it and restores the position.
function setState(patch, {push = false, view} = {}) {
  const url = new URL(location.href);
  if (view) { if (view === 'home') url.searchParams.delete('view'); else url.searchParams.set('view', view); }
  const keys = {tab:'tab', range:'range', brands:'brands', format:'format', sort:'sort', theme:'theme', offer:'offer', longRunning:'long', q:'q', collection:'collection', c:'c', ctab:'ctab', item:'item'};
  for (const [k, v] of Object.entries(patch)) {
    const key = keys[k] || k;
    const value = Array.isArray(v) ? v.join(',') : v === true ? '1' : v === false ? '' : String(v ?? '');
    const isDefault = !value || (k === 'tab' && value === 'all') || (k === 'ctab' && value === 'overview') || (k === 'sort' && value === 'recent');
    if (isDefault) url.searchParams.delete(key); else url.searchParams.set(key, value);
  }
  if ('range' in patch) { prefs.range = patch.range; savePrefs(); }
  if (url.href === location.href) return;
  if (push) { try { sessionStorage.setItem('adsnoop-scroll:' + location.search, String(scrollY)); } catch {} }
  history[push ? 'pushState' : 'replaceState'](null, '', url.pathname + url.search);
}

// ---------- Source data with cache-first loading ----------
const sources = new Map(); // 'meta:<pageId>' | 'ig:<handle>' -> {status, at, data, error, reason}
const CACHE_PREFIX = 'adsnoop-intel-v1:';
const FRESH = 20 * 60000;
function cached(key) {
  try { const raw = localStorage.getItem(CACHE_PREFIX + key); return raw ? JSON.parse(raw) : null; } catch { return null; }
}
function persist(key, value) {
  try { localStorage.setItem(CACHE_PREFIX + key, JSON.stringify(value)); }
  catch { try { for (const k of Object.keys(localStorage)) if (k.startsWith(CACHE_PREFIX)) localStorage.removeItem(k); localStorage.setItem(CACHE_PREFIX + key, JSON.stringify(value)); } catch {} }
}
function source(key) {
  if (!sources.has(key)) { const hit = cached(key); sources.set(key, hit ? {status:'cached', at:hit.at, data:hit.data} : {status:'idle'}); }
  return sources.get(key);
}
// Small per-endpoint queues keep us inside AdSnoop's own per-visitor limits
// (20 ad searches and 80 media lookups a minute).
function queue(limit) {
  let active = 0; const waiting = [];
  const next = () => { if (active >= limit || !waiting.length) return; active++; const {job, resolve, reject} = waiting.shift(); job().then(resolve, reject).finally(() => { active--; next(); }); };
  return job => new Promise((resolve, reject) => { waiting.push({job, resolve, reject}); next(); });
}
const adQueue = queue(2), igQueue = queue(3), mediaQueue = queue(2);
async function getJson(url) {
  const r = await fetch(url, {signal: AbortSignal.timeout(25000)});
  const data = await r.json().catch(() => ({}));
  if (!r.ok || data.error) throw Object.assign(Error(data.error || 'This source could not be loaded.'), {status: r.status, reason: data.reason || data.code || ''});
  return data;
}
const trimAd = a => ({id:a.id, pageId:a.pageId, pageName:a.pageName, title:a.title === 'Ad creative' ? '' : a.title, copy:a.copy === 'No ad copy provided by Meta.' ? '' : a.copy, start:a.start, stop:a.stop, platforms:a.platforms || [], reach:typeof a.reach === 'number' ? a.reach : null});
const trimPost = p => ({id:p.id, caption:p.caption || '', timestamp:p.timestamp, permalink:p.permalink, type:p.media_type, url:p.media_url || '', thumb:p.thumbnail_url || '', likes:typeof p.like_count === 'number' ? p.like_count : null, comments:typeof p.comments_count === 'number' ? p.comments_count : null, children:(p.children?.data || []).map(c => ({type:c.media_type, url:c.media_url || '', thumb:c.thumbnail_url || ''}))});
function load(key, force = false) {
  const s = source(key);
  if (s.status === 'loading') return s.promise;
  if (!force && (s.status === 'ok' || s.status === 'cached') && Date.now() - s.at < FRESH) return Promise.resolve();
  // Never retry a failed source on its own more than once a minute.
  if (!force && (s.status === 'error' || s.status === 'stale') && Date.now() - (s.tried || 0) < 60000) return Promise.resolve();
  s.tried = Date.now();
  const [kind, id] = [key.slice(0, key.indexOf(':')), key.slice(key.indexOf(':') + 1)];
  const work = kind === 'meta'
    ? adQueue(() => getJson('/api/ads?' + new URLSearchParams({page:id}))).then(d => ({ads:(d.ads || []).map(trimAd), more:!!d.nextCursor}))
    : igQueue(() => getJson('/api/organic-activity?' + new URLSearchParams({handle:id}))).then(d => ({profile:{name:d.profile?.name || '', username:d.profile?.username || id, picture:d.profile?.profile_picture_url || '', followers:d.profile?.followers_count ?? null, posts:d.profile?.media_count ?? null, website:d.profile?.website || '', bio:d.profile?.biography || ''}, posts:(d.posts || []).map(trimPost)}));
  const previous = {...s};
  s.status = 'loading';
  s.promise = work.then(data => {
    Object.assign(s, {status:'ok', at:Date.now(), data, error:'', reason:''});
    persist(key, {at:s.at, data});
    if (kind === 'ig' && typeof data.profile.followers === 'number') recordFollowers(id, data.profile.followers);
  }, error => {
    // Keep showing the last good data; only the status line reports the failure.
    Object.assign(s, {status: previous.data ? 'stale' : 'error', at: previous.at, data: previous.data, error: error.message, reason: error.reason || ''});
  }).finally(() => { delete s.promise; changed(); });
  changed();
  return s.promise;
}

// Follower counts are recorded once a day on this device, so growth appears
// after a week of visits. Server-side daily snapshots are a later phase.
function recordFollowers(handle, n) {
  try {
    const all = JSON.parse(localStorage.getItem('adsnoop-intel-followers') || '{}');
    const day = new Date().toISOString().slice(0, 10);
    const series = all[handle] || {}; series[day] = n;
    for (const d of Object.keys(series)) if (Date.now() - Date.parse(d) > 120 * DAY) delete series[d];
    all[handle] = series; localStorage.setItem('adsnoop-intel-followers', JSON.stringify(all));
  } catch {}
}
function followerGrowth(handle) {
  try {
    const series = JSON.parse(localStorage.getItem('adsnoop-intel-followers') || '{}')[handle] || {};
    const days = Object.keys(series).sort(); if (days.length < 2) return null;
    const last = days.at(-1), first = days.find(d => Date.parse(last) - Date.parse(d) >= 6 * DAY);
    if (!first) return null;
    return {change: series[last] - series[first], days: Math.round((Date.parse(last) - Date.parse(first)) / DAY)};
  } catch { return null; }
}

// Ad media: AdSnoop's own stored copies are permanent, so they are cached on
// this device; Meta CDN links expire and are only kept for this page view.
const media = new Map();
let mediaPausedUntil = 0;
const mediaCache = (() => { try { return JSON.parse(localStorage.getItem('adsnoop-intel-media') || '{}'); } catch { return {}; } })();
function adMedia(id) {
  if (media.has(id)) return media.get(id);
  if (mediaCache[id]) { const hit = Promise.resolve(mediaCache[id]); media.set(id, hit); return hit; }
  const job = mediaQueue(async () => {
    // Back off while AdSnoop's per-visitor preview limit is in effect.
    const wait = mediaPausedUntil - Date.now(); if (wait > 0) await new Promise(r => setTimeout(r, wait));
    const r = await fetch('/api/media?' + new URLSearchParams({id}), {signal: AbortSignal.timeout(30000)});
    const d = await r.json().catch(() => ({}));
    if (r.status === 429) { mediaPausedUntil = Date.now() + (Number(d.retryAfter) || 30) * 1000; return {...d, code:'RATE_LIMITED'}; }
    if (!r.ok) return {...d, code:d.code || 'UNAVAILABLE'};
    return d;
  }).then(d => {
    const value = {items:(d.items || []).filter(x => x && /^https:\/\//.test(x.url)).slice(0, 10), cta:d.cta || null, display:d.displayFormat || '', code:d.code || ''};
    if (value.items.length && value.items.every(x => x.url.startsWith('https://media.adsnoop.co.uk/'))) {
      mediaCache[id] = value; const keys = Object.keys(mediaCache); if (keys.length > 800) for (const k of keys.slice(0, 200)) delete mediaCache[k];
      try { localStorage.setItem('adsnoop-intel-media', JSON.stringify(mediaCache)); } catch {}
    }
    if (!value.items.length) media.delete(id);
    return value;
  }, () => { media.delete(id); return {items:[], cta:null, code:'UNAVAILABLE'}; });
  media.set(id, job);
  return job;
}

// ---------- Interpretation: themes, offers and breakout scores ----------
const DESTINATIONS = 'mallorca|majorca|menorca|ibiza|phuket|thailand|bali|portugal|algarve|lisbon|spain|marbella|italy|amalfi|sicily|sardinia|dolomites|greece|crete|santorini|croatia|morocco|marrakech|costa rica|japan|vietnam|iceland|alps|turkey|maldives|sri lanka|mexico|peru|patagonia|norway|scotland|egypt|jordan|kenya|tanzania|cape town|south africa|colombia|india|nepal|madeira|tenerife|lanzarote|cyprus|malta|dubai|cuba';
const THEMES = [
  ['solo', 'Solo travel', /\bsolo\b|on your own|travel(?:ling)? alone|by yourself|single travell?er/],
  ['community', 'Community', /communit|like[- ]minded|\btribe\b|belong|join us/],
  ['friendship', 'Friendship', /friend|\bmates\b|besties|lifelong/],
  ['coaching', 'Tennis coaching', /coach|\bdrills?\b|lessons?\b|clinic|technique|tennis camp|improve your game/],
  ['luxury', 'Luxury stays', /luxur|5[- ]star|five[- ]star|\bvillas?\b|boutique|\bsuites?\b/],
  ['destination', 'Destinations', new RegExp('\\b(?:' + DESTINATIONS + ')\\b')],
  ['wellness', 'Wellness', /wellness|\byoga\b|wellbeing|well-being|mindful|recharge|\bspa\b|meditat|\breset\b/],
  ['testimonial', 'Guest stories', /testimonial|\breviews?\b|what our (?:guests|travell?ers|players)|said it best|⭐|★|in their words/],
  ['bts', 'Behind the scenes', /behind the scenes|\bbts\b|meet the team|our team|day in the life|sneak peek/],
  ['educational', 'Tips & how-to', /\btips?\b|how to|\bguide\b|mistakes|did you know|step[- ]by[- ]step|\blearn\b/],
  ['offer', 'Offers', /early[- ]bird|% off|\bdiscount|save £|save \$|save up to|\bdeals?\b|promo|black friday|cyber monday|\bsale\b|£\d+ off|limited[- ]time offer|use code/],
  ['scarcity', 'Limited availability', /last (?:few|spots|places|spaces|rooms)|selling fast|only \d+ (?:spots|places|spaces)|spaces? left|almost (?:full|gone)|sold out|waitlist|limited (?:spots|places|spaces|availability)/],
  ['announcement', 'New trips & dates', /new (?:trips?|retreats?|destinations?|dates)|just (?:launched|added|dropped)|announcing|now live|coming soon|20\d\d dates/],
  ['social', 'Social experiences', /dinner|\bparty\b|drinks|night out|socials?\b|together/],
  ['adventure', 'Adventure', /\bhik(?:e|ing)\b|\btrek|kayak|cycling|\bbike\b|\bsurf|adventure|excursion|snorkel|\bdiv(?:e|ing)\b|climb|\bski(?:ing)?\b/],
];
const THEME_NAME = Object.fromEntries(THEMES.map(([k, n]) => [k, n]));
function themesOf(text) {
  const t = (text || '').toLowerCase(); const found = [];
  for (const [key, , re] of THEMES) { const m = re.exec(t); if (m) found.push({key, evidence: m[0]}); }
  return found;
}
const median = values => { const v = [...values].sort((a, b) => a - b); const m = v.length >> 1; return v.length % 2 ? v[m] : (v[m - 1] + v[m]) / 2; };
// A post is compared with the account's other posts of the same kind (video vs
// static) that are at least two days old. Fewer than eight comparable posts, or
// a tiny baseline, means no score: we say we are still collecting history.
function scoreAccount(posts) {
  const now = Date.now();
  const eng = p => p.likes == null ? null : p.likes + (p.comments || 0);
  const kindOf = p => p.type === 'VIDEO' ? 'video' : 'static';
  const mature = posts.filter(p => eng(p) != null && now - Date.parse(p.timestamp) >= 2 * DAY);
  const result = new Map();
  for (const p of posts) {
    const e = eng(p);
    if (e == null) { result.set(p.id, {reason:'hidden'}); continue; }
    if (now - Date.parse(p.timestamp) < 2 * DAY) { result.set(p.id, {reason:'young'}); continue; }
    let pool = mature.filter(o => o.id !== p.id && kindOf(o) === kindOf(p)), scope = kindOf(p) === 'video' ? 'Reels and videos' : 'photo and carousel posts';
    if (pool.length < 8) { pool = mature.filter(o => o.id !== p.id); scope = 'posts'; }
    if (pool.length < 8) { result.set(p.id, {reason:'history'}); continue; }
    const base = median(pool.map(eng));
    if (base < 10) { result.set(p.id, {reason:'history'}); continue; }
    result.set(p.id, {ratio: e / base, baseline: base, sample: pool.length, scope});
  }
  return result;
}
const tierOf = r => r >= 5 ? 'Exceptional' : r >= 3 ? 'Breakout' : r >= 2 ? 'Strong' : '';
const fmtRatio = r => (r >= 10 ? Math.round(r) : r.toFixed(1)).toString().replace(/\.0$/, '') + '×';

// ---------- Unified items ----------
let version = 0, built = {version:-1};
function competitors() {
  return (W()?.entries('competitor') || []).map(e => ({entry:e, id:e.id, name:e.data.name, pageId:e.data.pageId || '', handle:e.data.instagram || '', website:e.data.website || '', group:e.data.group || ''})).sort((a, b) => a.name.localeCompare(b.name));
}
function profileOf(c) { return c.handle ? source('ig:' + c.handle).data?.profile || null : null; }
function build() {
  const key = version + '|' + W().projectId();
  if (built.key === key) return built;
  const items = [], byComp = new Map();
  for (const c of competitors()) {
    const list = [];
    const meta = c.pageId ? source('meta:' + c.pageId).data : null;
    for (const a of meta?.ads || []) {
      const text = [a.title, a.copy].filter(Boolean).join('\n');
      const start = a.start ? Date.parse(a.start) : NaN;
      const themes = themesOf(text);
      const m = media.has(a.id) ? null : mediaCache[a.id];
      list.push({key:'meta:' + a.id, type:'paid', id:a.id, comp:c, date:start, title:a.title, copy:a.copy, themes, offer:themes.some(t => t.key === 'offer' || t.key === 'scarcity'),
        running: Number.isFinite(start) ? Math.max(1, Math.round((Date.now() - start) / DAY)) : null, platforms:a.platforms, reach:a.reach, active: !a.stop,
        format: m ? formatOfMedia(m) : '', source:`https://www.facebook.com/ads/library/?id=${a.id}`, raw:a});
    }
    const ig = c.handle ? source('ig:' + c.handle).data : null;
    const scores = ig ? scoreAccount(ig.posts) : new Map();
    for (const p of ig?.posts || []) {
      const s = scores.get(p.id) || {};
      const themes = themesOf(p.caption);
      const followers = ig.profile.followers;
      list.push({key:'ig:' + p.id, type:'organic', id:p.id, comp:c, date:Date.parse(p.timestamp), copy:p.caption, themes, offer:themes.some(t => t.key === 'offer' || t.key === 'scarcity'),
        format: p.type === 'VIDEO' ? 'video' : p.type === 'CAROUSEL_ALBUM' ? 'carousel' : 'image', likes:p.likes, comments:p.comments,
        engagement: p.likes == null ? null : p.likes + (p.comments || 0), rate: p.likes != null && followers > 0 ? (p.likes + (p.comments || 0)) / followers : null,
        ratio:s.ratio ?? null, baseline:s.baseline ?? null, sample:s.sample ?? null, scope:s.scope || '', scoreReason:s.reason || '', tier:s.ratio ? tierOf(s.ratio) : '',
        source:p.permalink, raw:p});
    }
    byComp.set(c.id, list); items.push(...list);
  }
  built = {key, items, byComp};
  return built;
}
function formatOfMedia(m) {
  if (!m?.items?.length) return '';
  if (m.items.some(x => x.kind === 'video')) return 'video';
  return m.items.length > 1 ? 'carousel' : 'image';
}
const savedEntries = () => W()?.entries('ad') || [];
function savedFor(item) {
  return savedEntries().find(e => e.data.id === item.id && (e.data.platform || 'meta') === (item.type === 'organic' ? 'instagram' : 'meta'));
}
function itemFromSaved(e) {
  const d = e.data, ig = d.platform === 'instagram';
  const comp = competitors().find(c => ig ? c.handle && c.handle === d.handle : c.pageId && c.pageId === d.pageId) || {id:'', name:d.pageName || (ig ? '@' + d.handle : 'Advertiser'), handle:d.handle || '', pageId:d.pageId || ''};
  const live = build().items.find(i => i.key === (ig ? 'ig:' : 'meta:') + d.id);
  if (live) return live;
  const date = Date.parse(d.start);
  return {key:(ig ? 'ig:' : 'meta:') + d.id, type: ig ? 'organic' : 'paid', id:d.id, comp, date, title:d.title || '', copy:d.copy || '', themes:themesOf([d.title, d.copy].join(' ')), offer:false,
    format:(d.format || '').toLowerCase().includes('video') ? 'video' : (d.format || '').toLowerCase().includes('carousel') ? 'carousel' : d.format ? 'image' : '', likes:d.likes ?? null, comments:d.comments ?? null,
    engagement: d.likes == null ? null : d.likes + (d.comments || 0), ratio:null, running:null, active:null, platforms:d.platforms || [], reach:d.reach ?? null,
    source:d.sourceUrl, savedOnly:true, thumb:d.thumbnail || '', raw:{}};
}

// ---------- Filtering ----------
function inRange(item, range) { if (range === 'all') return true; return Number.isFinite(item.date) && Date.now() - item.date <= Number(range) * DAY; }
function filtered(state, opts = {}) {
  let items = state.tab === 'saved' ? savedEntries().map(itemFromSaved) : build().items;
  const comps = opts.comp ? [opts.comp] : state.brands;
  if (comps.length) items = items.filter(i => comps.includes(i.comp.id));
  if (state.tab === 'paid') items = items.filter(i => i.type === 'paid');
  if (state.tab === 'organic') items = items.filter(i => i.type === 'organic');
  if (state.tab === 'breakouts') items = items.filter(i => i.ratio >= 2);
  if (state.tab === 'saved') {
    if (state.collection) { const ids = new Set(W().memberships().filter(m => m.collection_id === state.collection).map(m => m.ad_id)); items = items.filter(i => ids.has(savedFor(i)?.id || savedEntries().find(e => e.data.id === i.id)?.id)); }
  } else if (!opts.ignoreRange) items = items.filter(i => inRange(i, state.range));
  if (state.format) items = items.filter(i => i.format === state.format);
  if (state.theme) items = items.filter(i => i.themes.some(t => t.key === state.theme));
  if (state.offer) items = items.filter(i => i.offer);
  if (state.longRunning) items = items.filter(i => i.type === 'paid' && i.running >= 60);
  if (state.q) { const q = state.q.toLowerCase(); items = items.filter(i => [i.title, i.copy, i.comp.name, i.comp.handle].join(' ').toLowerCase().includes(q)); }
  const by = {
    recent: (a, b) => (b.date || 0) - (a.date || 0),
    engagement: (a, b) => (b.engagement ?? -1) - (a.engagement ?? -1),
    relative: (a, b) => (b.ratio ?? -1) - (a.ratio ?? -1),
    longest: (a, b) => (b.running ?? -1) - (a.running ?? -1),
  }[state.sort] || ((a, b) => (b.date || 0) - (a.date || 0));
  return [...items].sort((a, b) => by(a, b) || (b.date || 0) - (a.date || 0));
}

// ---------- Small formatting helpers ----------
const n = v => v == null ? '–' : v >= 1e6 ? (v / 1e6).toFixed(1).replace(/\.0$/, '') + 'm' : v >= 1e4 ? Math.round(v / 1e3) + 'k' : v >= 1e3 ? (v / 1e3).toFixed(1).replace(/\.0$/, '') + 'k' : String(v);
const plural = (v, one, many = one + 's') => `${v} ${v === 1 ? one : many}`;
function ago(t) {
  if (!Number.isFinite(t)) return '';
  const s = Math.max(0, (Date.now() - t) / 1000);
  if (s < 60) return 'just now'; if (s < 3600) return Math.round(s / 60) + 'm ago'; if (s < 86400) return Math.round(s / 3600) + 'h ago';
  const d = Math.round(s / 86400); if (d < 7) return d + 'd ago';
  return new Date(t).toLocaleDateString('en-GB', {day:'numeric', month:'short', ...(Date.now() - t > 300 * DAY ? {year:'numeric'} : {})});
}
const dateLabel = t => Number.isFinite(t) ? new Date(t).toLocaleDateString('en-GB', {day:'numeric', month:'short', year:'numeric'}) : 'Date unavailable';
const initials = name => esc((name || '?').split(/\s+/).map(w => w[0]).join('').slice(0, 2).toUpperCase());
function avatar(c, size = 28) {
  const p = profileOf(c);
  return `<span class="bi-avatar" style="--s:${size}px" aria-hidden="true">${p?.picture ? `<img src="${esc(p.picture)}" alt="" loading="lazy" referrerpolicy="no-referrer" onerror="this.remove()">` : ''}<i>${initials(c.name)}</i></span>`;
}
const rangeLabel = r => RANGES.find(x => x[0] === r)?.[1] || 'Last 7 days';

// ---------- Status of the sources behind the current brand ----------
function sourceKeys(comps = competitors()) { return comps.flatMap(c => [c.pageId && 'meta:' + c.pageId, c.handle && 'ig:' + c.handle].filter(Boolean)); }
function ensureLoaded(force = false) { for (const k of sourceKeys()) void load(k, force); }
function sourceSummary() {
  const keys = sourceKeys(); const list = keys.map(k => [k, source(k)]);
  const loading = list.filter(([, s]) => s.status === 'loading').length;
  const failed = list.filter(([, s]) => s.status === 'error' || s.status === 'stale');
  const times = list.map(([, s]) => s.at).filter(Boolean);
  return {total:keys.length, loading, failed, done:keys.length - loading, oldest: times.length ? Math.min(...times) : null, newest: times.length ? Math.max(...times) : null, any:list.some(([, s]) => s.data)};
}
function statusLine() {
  const s = sourceSummary(); const comps = competitors().length;
  if (!s.total) return '';
  if (s.loading) return `<span class="bi-status" role="status"><span class="bi-pulse" aria-hidden="true"></span>Checking for new creative · ${s.done} of ${s.total} sources refreshed</span>`;
  const failed = s.failed.length;
  return `<span class="bi-status" role="status">${failed ? `${ic('alert', 15)}<span>${failed === s.total ? 'Competitor data could not be refreshed' : `${s.total - failed} of ${s.total} sources refreshed`}${s.any ? '. Showing the latest available data.' : '.'}</span> <button type="button" class="bi-link" data-bi="retry-failed">Retry</button>` : `<span>Updated ${ago(s.newest)} · ${plural(comps, 'competitor')}</span>`}</span>`;
}

// ---------- Cards ----------
function badges(i, max = 3) {
  const out = [];
  if (i.tier) out.push(`<span class="bi-badge hot" title="${esc(scoreTip(i))}">${ic('trend', 12)}${fmtRatio(i.ratio)} usual</span>`);
  if (i.type === 'paid' && i.running != null && i.running <= 7) out.push('<span class="bi-badge new">New</span>');
  if (i.offer) out.push('<span class="bi-badge offer">Offer</span>');
  if (i.type === 'paid' && i.running >= 60) out.push(`<span class="bi-badge">Running ${i.running}d</span>`);
  return out.slice(0, max).join('');
}
function scoreTip(i) {
  return i.ratio ? `${n(i.engagement)} likes and comments vs a typical ${n(Math.round(i.baseline))} (median of their last ${i.sample} ${i.scope}). Visible engagement only, not reach or sales.` : '';
}
function formatTag(i) {
  const label = {video: i.type === 'organic' ? 'Reel' : 'Video', carousel:'Carousel', image:'Image'}[i.format];
  return label ? `<span class="bi-format">${label}</span>` : '';
}
function mediaShell(i) {
  // Organic media is known up front; paid media is collected lazily per card.
  const p = i.raw || {};
  if (i.type === 'organic' && !i.savedOnly) {
    const slides = p.type === 'CAROUSEL_ALBUM' && p.children?.length ? p.children : [{type:p.type, url:p.url, thumb:p.thumb}];
    return carousel(slides.map(s => s.type === 'VIDEO' ? {kind:'video', url:s.url, poster:s.thumb} : {kind:'image', url:s.url || s.thumb}), i);
  }
  if (i.savedOnly && i.type === 'organic') return carousel(i.thumb ? [{kind:'image', url:i.thumb}] : [], i);
  const hit = mediaCache[i.id];
  if (hit) return carousel(hit.items, i);
  return `<div class="bi-media-slot" data-media="${esc(i.id)}"><span class="bi-skel-media"></span></div>`;
}
function carousel(items, i) {
  if (!items.length) return `<div class="bi-media-empty">${ic(i.type === 'organic' ? 'instagram' : 'meta', 22)}<span>Preview unavailable</span></div>`;
  const slide = (m, k) => m.kind === 'video' && !m.url
    // Meta withholds some Reel files (often licensed music): play on Instagram.
    ? `<div class="bi-slide">${m.poster ? `<img src="${esc(m.poster)}" alt="" loading="lazy" referrerpolicy="no-referrer" onerror="this.parentNode.classList.add('broken')">` : ''}<a class="bi-play external" href="${esc(i.source)}" target="_blank" rel="noopener noreferrer" aria-label="Watch on Instagram">${ic('play', 22)}</a><span class="bi-play-note">Plays on Instagram</span></div>`
    : m.kind === 'video'
    ? `<div class="bi-slide video" data-video="${esc(m.url)}">${m.poster ? `<img src="${esc(m.poster)}" alt="" loading="lazy" referrerpolicy="no-referrer" onerror="this.parentNode.classList.add('broken')">` : ''}<button type="button" class="bi-play" data-bi="play" aria-label="Play video">${ic('play', 22)}</button></div>`
    : `<div class="bi-slide"><img src="${esc(m.url)}" alt="${k ? '' : esc((i.copy || i.title || i.comp.name + ' creative').slice(0, 120))}" loading="lazy" referrerpolicy="no-referrer" onerror="this.parentNode.classList.add('broken')"></div>`;
  const many = items.length > 1;
  return `<div class="bi-carousel${many ? ' many' : ''}" data-count="${items.length}"><div class="bi-track" tabindex="-1">${items.map(slide).join('')}</div>${many ? `<button type="button" class="bi-nav prev" data-bi="slide" data-dir="-1" aria-label="Previous slide">${ic('left', 16)}</button><button type="button" class="bi-nav next" data-bi="slide" data-dir="1" aria-label="Next slide">${ic('right', 16)}</button><span class="bi-dots" aria-hidden="true">${items.map((_, k) => `<i${k ? '' : ' class="on"'}></i>`).join('')}</span>` : ''}</div>`;
}
function metaLine(i) {
  if (i.type === 'paid') {
    const bits = [];
    if (Number.isFinite(i.date)) bits.push(`<span title="Started ${esc(dateLabel(i.date))}">${i.running <= 1 ? 'Launched today' : 'Launched ' + esc(ago(i.date))}</span>`);
    if (i.active) bits.push('<span>Active</span>');
    if (i.reach != null) bits.push(`<span title="UK reach reported by Meta">${n(i.reach)} UK reach</span>`);
    return bits.join('<span aria-hidden="true">·</span>');
  }
  const bits = [`<span>${esc(ago(i.date))}</span>`];
  if (i.likes != null) bits.push(`<span class="bi-num">${ic('heart', 13)}${n(i.likes)}</span>`); else if (!i.savedOnly) bits.push('<span>Likes hidden</span>');
  if (i.comments != null) bits.push(`<span class="bi-num">${ic('comment', 13)}${n(i.comments)}</span>`);
  return bits.join('');
}
function card(i, layout = prefs.layout) {
  const saved = !!savedFor(i);
  const head = `<header class="bi-card-head">${avatar(i.comp, 26)}<span class="bi-who"><b>${esc(i.comp.name)}</b><small>${ic(i.type === 'paid' ? 'meta' : 'instagram', 12)}${i.type === 'paid' ? 'Paid ad' : 'Organic'}</small></span><button type="button" class="bi-save${saved ? ' on' : ''}" data-bi="save" aria-pressed="${saved}" aria-label="${saved ? 'Saved. Remove from saved' : 'Save to brand'}">${ic('bookmark', 18)}</button></header>`;
  const text = i.title && i.type === 'paid' ? `<p class="bi-headline">${esc(i.title)}</p>` : '';
  const copy = i.copy ? `<p class="bi-copy">${esc(i.copy)}</p>` : '';
  if (layout === 'list') {
    return `<article class="bi-card list" data-key="${esc(i.key)}"><button type="button" class="bi-open" data-bi="open" aria-label="Open creative from ${esc(i.comp.name)}"></button><div class="bi-media" data-bi="open">${mediaShell(i)}${formatTag(i)}</div><div class="bi-body">${head}${text}${copy}<footer class="bi-foot">${metaLine(i)}<span class="bi-badges">${badges(i)}</span></footer></div></article>`;
  }
  return `<article class="bi-card" data-key="${esc(i.key)}">${head}<div class="bi-media" data-bi="open">${mediaShell(i)}${formatTag(i)}<span class="bi-badges over">${badges(i, 2)}</span><button type="button" class="bi-open" data-bi="open" aria-label="Open creative from ${esc(i.comp.name)}"></button></div>${layout === 'compact' ? '' : `<div class="bi-body">${text}${copy}</div>`}<footer class="bi-foot">${metaLine(i)}</footer></article>`;
}
const skeletons = (count, layout = prefs.layout) => Array.from({length:count}, () => `<div class="bi-card skel ${layout === 'list' ? 'list' : ''}" aria-hidden="true"><div class="bi-card-head"><span class="bi-avatar" style="--s:26px"></span><span class="bi-line w40"></span></div><div class="bi-media"><span class="bi-skel-media"></span></div><div class="bi-body"><span class="bi-line"></span><span class="bi-line w70"></span></div></div>`).join('');

// Progressive grid: render a page of cards, then append more near the end.
let gridItems = [], gridShown = 0, gridLayout = 'comfortable';
const PAGE = 24;
function grid(items, layout = prefs.layout, empty = '') {
  gridItems = items; gridLayout = layout; gridShown = Math.min(PAGE, items.length);
  if (!items.length) return empty;
  return `<div class="bi-grid ${layout}" id="bi-grid">${items.slice(0, gridShown).map(i => card(i, layout)).join('')}</div>${items.length > gridShown ? '<div class="bi-more" id="bi-more"><button type="button" class="bi-btn ghost" data-bi="more">Show more</button></div>' : ''}`;
}
function appendGrid() {
  const g = $('bi-grid'); if (!g || gridShown >= gridItems.length) return;
  const next = gridItems.slice(gridShown, gridShown + PAGE); gridShown += next.length; shownBy.set(renderedKey, gridShown);
  g.insertAdjacentHTML('beforeend', next.map(i => card(i, gridLayout)).join(''));
  if (gridShown >= gridItems.length) $('bi-more')?.remove();
  hydrate(g);
}
const rail = (items, label) => items.length ? `<div class="bi-rail" role="list" aria-label="${esc(label)}">${items.map(i => `<div role="listitem">${card(i, 'comfortable')}</div>`).join('')}</div>` : '';

// ---------- Hydration: lazy media, video, carousels ----------
let io, vio;
function hydrate(root = document) {
  io ||= new IntersectionObserver(entries => {
    for (const e of entries) if (e.isIntersecting) { io.unobserve(e.target); fillMedia(e.target); }
  }, {rootMargin: '250px 200px'});
  vio ||= new IntersectionObserver(entries => { for (const e of entries) if (!e.isIntersecting) { const v = e.target.querySelector('video'); if (v && !v.paused) v.pause(); } }, {threshold: .25});
  root.querySelectorAll('[data-media]').forEach(el => io.observe(el));
  root.querySelectorAll('.bi-slide.video').forEach(el => vio.observe(el));
}
async function fillMedia(slot) {
  const id = slot.dataset.media; const m = await adMedia(id);
  const item = build().items.find(i => i.key === 'meta:' + id) || {id, comp:{name:''}, type:'paid'};
  if (!m.items.length) {
    // Busy: keep the placeholder and try again shortly (at most three times).
    const tries = Number(slot.dataset.tries || 0) + 1;
    if ((m.code === 'RATE_LIMITED' || m.code === 'BUSY' || m.code === 'UNAVAILABLE') && tries <= 3) { slot.dataset.tries = tries; setTimeout(() => { if (slot.isConnected) io.observe(slot); }, Math.max(4000, mediaPausedUntil - Date.now()) + tries * 3000); return; }
    slot.outerHTML = `<div class="bi-media-empty">${ic('meta', 22)}<span>Preview unavailable</span><small>Open the original to view it</small></div>`; return;
  }
  const fmt = formatOfMedia(m);
  if (item.key && !item.format) { item.format = fmt; }
  const parent = slot.parentNode;
  slot.outerHTML = carousel(m.items, item);
  if (parent && !parent.querySelector('.bi-format')) parent.insertAdjacentHTML('beforeend', formatTag({...item, format:fmt}));
  hydrate(parent || document);
}
function stopVideos(except) { document.querySelectorAll('video').forEach(v => { if (v !== except && !v.paused) v.pause(); }); }
function playIn(slide, {muted = true, controls = true} = {}) {
  const url = slide.dataset.video; if (!url) return;
  let v = slide.querySelector('video');
  if (!v) {
    v = document.createElement('video');
    v.src = url; v.playsInline = true; v.muted = muted; v.controls = controls; v.preload = 'metadata'; v.loop = true;
    const poster = slide.querySelector('img'); if (poster?.src) v.poster = poster.src;
    v.addEventListener('play', () => stopVideos(v));
    v.addEventListener('error', () => { slide.classList.add('broken'); }, {once: true});
    slide.querySelector('.bi-play')?.remove(); slide.append(v);
  }
  stopVideos(v);
  v.play().catch(() => {});
}
function trackDots(track) {
  const car = track.closest('.bi-carousel'); if (!car) return;
  const k = Math.round(track.scrollLeft / Math.max(1, track.clientWidth));
  car.querySelectorAll('.bi-dots i').forEach((d, j) => d.classList.toggle('on', j === k));
  car.querySelectorAll('video').forEach(v => { if (!v.paused) v.pause(); });
}
document.addEventListener('scroll', e => { if (e.target?.classList?.contains('bi-track')) trackDots(e.target); }, true);

// ---------- Saving ----------
let toastTimer = 0;
function toast(message, undo) {
  let t = $('bi-toast');
  if (!t) { t = document.createElement('div'); t.id = 'bi-toast'; t.setAttribute('role', 'status'); t.setAttribute('aria-live', 'polite'); document.body.append(t); }
  t.innerHTML = `<span>${esc(message)}</span>${undo ? '<button type="button" data-bi="undo">Undo</button>' : ''}`;
  t._undo = undo; t.classList.add('show'); clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove('show'), 6000);
}
function payload(i) {
  if (i.type === 'organic') {
    const p = i.raw || {};
    return {platform:'instagram', id:i.id, sourceUrl:i.source, handle:i.comp.handle, pageName:i.comp.name, copy:i.copy || '', start:Number.isFinite(i.date) ? new Date(i.date).toISOString() : '', format:i.format, thumbnail:p.thumb || (p.type === 'IMAGE' ? p.url : p.children?.[0]?.thumb || p.children?.[0]?.url) || i.thumb || '', likes:i.likes ?? null, comments:i.comments ?? null};
  }
  const m = mediaCache[i.id];
  const thumb = m?.items?.find(x => x.kind === 'image')?.url || m?.items?.[0]?.poster || '';
  return {id:i.id, pageId:i.comp.pageId || i.raw?.pageId || '', pageName:i.comp.name, title:i.title || '', copy:i.copy || '', start:i.raw?.start || '', end:i.raw?.stop || '', format:i.format || '', platforms:i.platforms || [], reach:i.reach ?? null, thumbnail:thumb};
}
let saving = false;
async function toggleSave(i) {
  if (saving) return; saving = true;
  const project = W().projectId(), brand = W().project()?.data.name || 'this brand';
  try {
    const existing = savedFor(i);
    if (existing) {
      await W().mutate({action:'entry.delete', id:existing.id, revision:existing.revision});
      toast('Removed from ' + brand + '.', async () => { if (W().projectId() === project) await W().mutate({action:'entry.create', kind:'ad', projectId:project, data:existing.data}); });
    } else {
      if (i.type === 'paid' && !mediaCache[i.id]) await adMedia(i.id).catch(() => {});
      const result = await W().mutate({action:'entry.create', kind:'ad', projectId:project, data:payload(i)});
      toast('Saved to ' + brand + '.', async () => { const e = W().entries('ad').find(x => x.id === result.id); if (e) await W().mutate({action:'entry.delete', id:e.id, revision:e.revision}); });
    }
  } catch (e) { toast(e.message || 'That could not be saved. Try again.'); }
  finally { saving = false; refreshSaveButtons(); }
}
function refreshSaveButtons() {
  document.querySelectorAll('[data-key]').forEach(el => {
    const i = findItem(el.dataset.key); if (!i) return;
    const saved = !!savedFor(i);
    el.querySelectorAll('[data-bi="save"]').forEach(b => { b.classList.toggle('on', saved); b.setAttribute('aria-pressed', String(saved)); b.setAttribute('aria-label', saved ? 'Saved. Remove from saved' : 'Save to brand'); const t = b.querySelector('.bi-save-label'); if (t) t.textContent = saved ? 'Saved' : 'Save'; });
  });
  const d = $('bi-detail'); if (d?.open && current) renderDetailSide();
}
function findItem(key) { return gridItems.find(i => i.key === key) || build().items.find(i => i.key === key) || savedEntries().map(itemFromSaved).find(i => i.key === key); }

// ---------- Detail viewer ----------
let current = null, currentList = [], returnFocus = null, detailPushed = false;
function openDetail(key, list = gridItems, push = true) {
  const item = findItem(key); if (!item) return;
  current = item; currentList = list.some(i => i.key === key) ? list : [item];
  let d = $('bi-detail');
  if (!d) { d = document.createElement('dialog'); d.id = 'bi-detail'; d.className = 'bi-detail'; d.setAttribute('aria-label', 'Creative details'); document.body.append(d); d.addEventListener('close', onDetailClosed); d.addEventListener('cancel', e => { e.preventDefault(); closeDetail(); }); bindSwipe(d); }
  returnFocus ||= document.activeElement;
  stopVideos();
  const idx = currentList.findIndex(i => i.key === key);
  d.innerHTML = `<div class="bi-detail-bar"><button type="button" class="bi-icon-btn" data-bi="close" aria-label="Close">${ic('close', 20)}</button><span class="bi-count">${currentList.length > 1 ? `${idx + 1} of ${currentList.length}` : ''}</span><span class="bi-detail-step"><button type="button" class="bi-icon-btn" data-bi="step" data-dir="-1" aria-label="Previous creative"${idx <= 0 ? ' disabled' : ''}>${ic('left', 20)}</button><button type="button" class="bi-icon-btn" data-bi="step" data-dir="1" aria-label="Next creative"${idx >= currentList.length - 1 ? ' disabled' : ''}>${ic('right', 20)}</button></span></div><div class="bi-detail-body" data-key="${esc(item.key)}"><div class="bi-detail-media">${mediaShell(item)}</div><div class="bi-detail-side" id="bi-detail-side"></div></div>`;
  renderDetailSide();
  if (!d.open) d.showModal();
  document.documentElement.classList.add('bi-locked');
  hydrate(d);
  if (item.type === 'paid' && !item.savedOnly) adMedia(item.id).then(m => { item.cta = m.cta; if (current === item) renderDetailSide(); });
  d.querySelector('[data-bi="close"]').focus({preventScroll: true});
  if (push) { const fresh = !readState().item; setState({item:key}, {push: fresh}); if (fresh) detailPushed = true; }
}
function renderDetailSide() {
  const i = current, side = $('bi-detail-side'); if (!i || !side) return;
  const saved = savedFor(i), brand = W().project()?.data.name || 'your brand';
  const facts = [];
  if (i.type === 'paid') {
    facts.push(['Launched', dateLabel(i.date)]);
    if (i.running != null) facts.push(['Running', plural(i.running, 'day')]);
    facts.push(['Status', i.active === false ? 'Stopped' : i.active ? 'Active in the UK' : 'Unknown']);
    if (i.platforms?.length) facts.push(['Placements', i.platforms.map(p => p[0].toUpperCase() + p.slice(1).replace('_', ' ')).join(', ')]);
    if (i.reach != null) facts.push(['UK reach', n(i.reach) + ' (Meta estimate)']);
    if (i.cta?.text) facts.push(['Call to action', i.cta.text]);
  } else {
    facts.push(['Posted', dateLabel(i.date)]);
    facts.push(['Likes', i.likes == null ? 'Hidden by the account' : i.likes.toLocaleString('en-GB')]);
    if (i.comments != null) facts.push(['Comments', i.comments.toLocaleString('en-GB')]);
    if (i.rate != null) facts.push(['Engagement rate', (i.rate * 100).toFixed(2) + '% of followers']);
  }
  const perf = i.type === 'organic' ? (i.ratio
    ? `<div class="bi-perf ${i.tier ? 'hot' : ''}"><b>${fmtRatio(i.ratio)} their usual engagement</b>${i.tier ? `<span class="bi-badge hot">${i.tier}</span>` : ''}<p>${esc(scoreTip(i))}</p></div>`
    : i.scoreReason === 'history' ? '<div class="bi-perf"><p>We\'re collecting enough history to compare engagement for this account.</p></div>'
    : i.scoreReason === 'young' ? '<div class="bi-perf"><p>Posted in the last two days. We compare engagement once a post has settled.</p></div>' : '') : '';
  const themes = i.themes.length ? `<div class="bi-themes"><h3>Messaging</h3><div>${i.themes.map(t => `<button type="button" class="bi-chip" data-bi="theme" data-theme="${t.key}" title="Matched “${esc(t.evidence)}”. Show similar creative">${esc(THEME_NAME[t.key])}</button>`).join('')}</div><p class="bi-fine">Detected from the wording, not visual analysis.</p></div>` : '';
  const landing = i.cta?.url && /^https:\/\//.test(i.cta.url) ? `<a class="bi-btn ghost" href="${esc(i.cta.url)}" target="_blank" rel="noopener noreferrer">${ic('globe', 16)}Landing page</a>` : '';
  const collections = W().entries('collection');
  const member = saved ? W().memberships().filter(m => m.ad_id === saved.id).map(m => m.collection_id) : [];
  side.innerHTML = `<div class="bi-detail-who">${avatar(i.comp, 40)}<div><b>${esc(i.comp.name)}</b><small>${ic(i.type === 'paid' ? 'meta' : 'instagram', 13)}${i.type === 'paid' ? 'Paid ad · Meta Ad Library' : 'Organic · Instagram' + (i.comp.handle ? ' @' + esc(i.comp.handle) : '')}</small></div></div>
  <div class="bi-actions primary"><button type="button" class="bi-btn ${saved ? 'on' : 'primary'}" data-bi="save" aria-pressed="${!!saved}">${ic('bookmark', 16)}<span class="bi-save-label">${saved ? 'Saved' : 'Save'}</span></button><button type="button" class="bi-btn" data-bi="brief">${ic('brief', 16)}Create a brief</button><a class="bi-btn ghost" href="${esc(i.source)}" target="_blank" rel="noopener noreferrer">${ic('external', 16)}Open original</a></div>
  ${perf}
  ${i.title ? `<h2 class="bi-detail-title">${esc(i.title)}</h2>` : ''}
  ${i.copy ? `<div class="bi-detail-copy">${esc(i.copy)}</div><button type="button" class="bi-link" data-bi="copy">${ic('copy', 14)}Copy text</button>` : '<p class="bi-fine">No copy was provided with this creative.</p>'}
  <dl class="bi-facts">${facts.map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>
  ${themes}
  <div class="bi-actions">${landing}${i.comp.id ? `<button type="button" class="bi-btn ghost" data-bi="view-comp" data-id="${esc(i.comp.id)}">View ${esc(i.comp.name)}</button>` : ''}${i.themes[0] ? `<button type="button" class="bi-btn ghost" data-bi="theme" data-theme="${i.themes[0].key}">Find similar</button>` : ''}</div>
  ${saved ? `<div class="bi-notes"><label for="bi-note"><h3>Private note</h3></label><textarea id="bi-note" maxlength="5000" placeholder="What's worth remembering about this?">${esc(saved.data.notes || '')}</textarea><div class="bi-note-row">${collections.length ? `<select data-bi-collection aria-label="Add to collection"><option value="">Add to collection…</option>${collections.filter(c => !member.includes(c.id)).map(c => `<option value="${c.id}">${esc(c.data.name)}</option>`).join('')}</select>` : ''}<button type="button" class="bi-btn ghost small" data-bi="new-collection">New collection</button><button type="button" class="bi-btn small" data-bi="save-note">Save note</button></div>${member.length ? `<div class="bi-in">${collections.filter(c => member.includes(c.id)).map(c => `<button type="button" class="bi-chip on" data-bi="uncollect" data-collection="${c.id}" aria-label="Remove from ${esc(c.data.name)}">${esc(c.data.name)} ×</button>`).join('')}</div>` : ''}</div>` : `<p class="bi-fine">Saving keeps this in ${esc(brand)} with its source and attribution.</p>`}`;
}
function step(dir) {
  const idx = currentList.findIndex(i => i.key === current?.key);
  const next = currentList[idx + dir]; if (!next) return;
  openDetail(next.key, currentList, false);
  setState({item:next.key});
  // Keep the feed underneath in step, so closing lands on the last creative seen.
  if (currentList === gridItems) { while (gridShown <= idx + dir && gridShown < gridItems.length) appendGrid(); }
}
function closeDetail() {
  const d = $('bi-detail'); if (!d?.open) return;
  if (readState().item && detailPushed) { detailPushed = false; history.back(); return; }
  d.close();
}
function onDetailClosed() {
  stopVideos(); document.documentElement.classList.remove('bi-locked');
  const key = current?.key; current = null;
  if (readState().item) { if (detailPushed) { detailPushed = false; history.back(); } else setState({item:''}); }
  const el = key && document.querySelector(`#pw-main [data-key="${CSS.escape(key)}"] [data-bi="open"]`);
  (el || returnFocus)?.focus?.({preventScroll: !!el}); if (el) el.closest('[data-key]').scrollIntoView({block:'nearest'});
  returnFocus = null;
}
// Horizontal swipes move between creatives, except on carousels, videos and
// text, which keep their own gestures; vertical scrolling is never captured.
function bindSwipe(d) {
  let x0 = 0, y0 = 0, active = false;
  d.addEventListener('touchstart', e => { const t = e.target; active = e.touches.length === 1 && !t.closest('.bi-carousel.many, video, textarea, select, input, .bi-detail-copy'); x0 = e.touches[0].clientX; y0 = e.touches[0].clientY; }, {passive: true});
  d.addEventListener('touchend', e => { if (!active) return; const dx = e.changedTouches[0].clientX - x0, dy = e.changedTouches[0].clientY - y0; if (Math.abs(dx) > 70 && Math.abs(dy) < 45) step(dx < 0 ? 1 : -1); }, {passive: true});
}
document.addEventListener('keydown', e => {
  const d = $('bi-detail'); if (!d?.open) return;
  if (e.target.closest('textarea, input, select')) return;
  if (e.key === 'ArrowRight') { e.preventDefault(); step(1); }
  if (e.key === 'ArrowLeft') { e.preventDefault(); step(-1); }
});

// ---------- Briefs ----------
// A structured starting point built from the brand's own positioning and the
// observed approach (format, hook, themes). It never reuses the competitor's
// assets and is saved for the user to edit; nothing is published.
function draftBrief(i) {
  const p = W().project()?.data || {};
  const raw = (i.copy || i.title || '').split(/\n|(?<=[.!?])\s/)[0].trim();
  const firstLine = raw.length > 140 ? raw.slice(0, 140).replace(/\s+\S*$/, '') + '…' : raw;
  const themeNames = i.themes.map(t => THEME_NAME[t.key]).filter(Boolean);
  const isVideo = i.format === 'video', isCarousel = i.format === 'carousel';
  const fmt = isVideo ? (i.type === 'organic' ? 'Instagram Reel' : 'Short video ad') : isCarousel ? 'Carousel' : 'Single image';
  const dims = isVideo ? '1080 × 1920 (9:16), safe zones for captions and UI' : isCarousel ? '1080 × 1350 (4:5), 5–7 cards' : '1080 × 1350 (4:5)';
  const rally = /rally/i.test(p.name || '');
  return [
    `Brand: ${p.name || ''}`,
    `Inspired by: ${i.comp.name} (${i.type === 'paid' ? 'paid ad' : 'organic post'}, ${dateLabel(i.date)}) ${i.source}`,
    '',
    'Campaign objective', i.type === 'paid' ? 'Drive enquiries for upcoming trips.' : 'Grow reach and saves with content people want to share.',
    '',
    'Target audience', p.audience || 'Describe who this is for.',
    '',
    'What we observed', `${fmt}${themeNames.length ? ' built around ' + themeNames.join(', ').toLowerCase() : ''}.${firstLine ? ` Their opening line: "${firstLine}"` : ''}${i.ratio >= 1.5 ? ` It earned ${fmtRatio(i.ratio)} their usual visible engagement.` : ''}`,
    '',
    'Suggested hook', rally ? 'Open on a single rally between two strangers. Cut to them laughing together at dinner.' : 'Open with the moment your audience recognises, in the first second.',
    '',
    'Original concept', rally
      ? 'Rally has two meanings: a tennis rally, and people coming together. Show one guest arriving alone and leaving with a group of friends, told through the rallies they share on court and the moments off it.'
      : `Take the underlying idea (${themeNames[0]?.toLowerCase() || 'the core message'}) and express it through ${p.name || 'our brand'}'s own positioning: ${p.positioning || 'add positioning'}.`,
    '',
    'Creative format', `${fmt}. Recommended duration: ${isVideo ? '15–25 seconds' : 'n/a'}. Dimensions: ${dims}.`,
    '',
    'Scene-by-scene', isVideo ? '1. Hook (0–2s)\n2. Arrival and first impressions (2–6s)\n3. On court: coaching and play (6–12s)\n4. Off court: shared moments (12–18s)\n5. Payoff and call to action (18–22s)' : isCarousel ? '1. Hook card\n2–5. One idea per card\n6. Proof (a guest quote, in their words)\n7. Call to action' : 'One strong image with a single headline.',
    '',
    'Suggested caption', rally ? 'Came for the tennis. Stayed for the people. That\'s why we Rally.' : 'Write the caption in the brand\'s voice.',
    '',
    'Call to action', i.cta?.text || 'See dates',
    '',
    'Visual style', 'Natural light, real guests, warm and candid. Avoid stock imagery.',
    '',
    'Production guidance', 'Use our own footage and guests (with consent). Do not reuse the competitor\'s assets, music, wording or distinctive execution.',
  ].join('\n');
}
function openBrief(i) {
  const brand = W().project()?.data.name || 'Brand';
  W().dialog('Create a brief', `<p class="bi-fine">A starting point from this ${i.type === 'paid' ? 'ad' : 'post'} and ${esc(brand)}'s positioning. Edit it, then save it to ${esc(brand)}'s briefs.</p>` + W().field('name', 'Brief name', `${brand}: idea from ${i.comp.name}`) + W().field('content', 'Brief', draftBrief(i), 'textarea', 24000), async values => {
    await W().mutate({action:'entry.create', kind:'brief', projectId:W().projectId(), data:{name:values.name, content:values.content}});
    toast('Brief saved to ' + brand + '.');
  }, 'Save brief');
  const ta = document.querySelector('#pw-dialog textarea'); if (ta) ta.rows = 16;
  document.querySelector('#pw-dialog')?.classList.add('wide');
}

// ---------- Views ----------
let main = null, lastView = '';
function header(title, sub, actions = '') {
  return `<div class="bi-head"><div><h1>${title}</h1>${sub ? `<div class="bi-sub">${sub}</div>` : ''}</div><div class="bi-head-actions">${actions}</div></div>`;
}
const rangeSelect = (state, id = 'bi-range') => `<label class="bi-select"><span class="sr-only">Date range</span><select id="${id}" data-bi-set="range">${RANGES.map(([v, l]) => `<option value="${v}"${state.range === v ? ' selected' : ''}>${l}</option>`).join('')}</select></label>`;
const refreshBtn = () => `<button type="button" class="bi-icon-btn" data-bi="refresh" aria-label="Refresh competitor data" title="Refresh">${ic('refresh', 18)}</button>`;

let renderedKey = '';
const shownBy = new Map();
const stateKey = () => { const p = new URLSearchParams(location.search); p.delete('item'); return p.toString(); };
function render(el, view) {
  main = el; const state = readState();
  renderedKey = view + '|' + stateKey();
  if (view !== lastView) { gridItems = []; }
  lastView = view;
  ensureLoaded();
  document.body.dataset.intel = view;
  if (view === 'home') renderHome(state);
  else if (view === 'feed' || view === 'saved') renderFeed(state, view);
  else if (view === 'competitors') state.c ? renderProfile(state) : renderCompetitors(state);
  else if (view === 'insights') renderInsights(state);
  // Coming back to a view: show as many cards as before, then restore scroll.
  const before = shownBy.get(renderedKey); if (before) while (gridShown < before && gridShown < gridItems.length) appendGrid();
  hydrate(main);
  const restore = (() => { try { return sessionStorage.getItem('adsnoop-scroll:' + location.search); } catch { return null; } })();
  if (restore) { try { sessionStorage.removeItem('adsnoop-scroll:' + location.search); } catch {} requestAnimationFrame(() => scrollTo(0, Number(restore))); }
  // Deep link to a creative (refresh or a shared link) opens the viewer.
  if (state.item && !$('bi-detail')?.open) { const list = gridItems.length ? gridItems : build().items; if (findItem(state.item)) openDetail(state.item, list, false); }
  if (!state.item && $('bi-detail')?.open) $('bi-detail').close();
}
function emptyState(title, text, action = '') { return `<div class="bi-empty"><span class="bi-empty-eyes" aria-hidden="true"><img src="/brand/adsnoop-eyes-dark.svg" alt=""></span><h2>${title}</h2>${text ? `<p>${text}</p>` : ''}${action}</div>`; }
function noCompetitors() {
  return emptyState('Add the competitors you want to watch', 'Paste a brand name, website or Instagram handle. We\'ll find their ads and posts.', '<button type="button" class="bi-btn primary" data-bi="add-comp">Add competitor</button>');
}

function renderHome(state) {
  const brand = W().project().data.name; const comps = competitors();
  if (!comps.length) { main.innerHTML = header(esc(brand), '') + noCompetitors(); return; }
  const all = build().items, range = state.range;
  const inR = all.filter(i => inRange(i, range));
  const paidNew = inR.filter(i => i.type === 'paid'), organic = inR.filter(i => i.type === 'organic');
  const breakouts = inR.filter(i => i.ratio >= 3).sort((a, b) => b.ratio - a.ratio), offers = inR.filter(i => i.offer);
  const summary = sourceSummary(), loadingFirst = summary.loading && !summary.any;
  const metric = (value, label, patch, hint) => `<button type="button" class="bi-metric" data-bi="goto-feed" data-patch='${esc(JSON.stringify(patch))}'${hint ? ` title="${esc(hint)}"` : ''}><b>${loadingFirst ? '<span class="bi-line w40"></span>' : value}</b><span>${label}</span></button>`;
  const headActions = rangeSelect(state) + refreshBtn() + '<a class="bi-btn ghost hide-phone" href="?view=competitors" data-bi="nav" data-view="competitors">Manage competitors</a>';
  let html = header(`<span class="bi-brand-title">${esc(brand)}</span>`, statusLine(), headActions);
  html += `<div class="bi-metrics">${metric(paidNew.length + (comps.some(c => c.pageId && source('meta:' + c.pageId).data?.more && paidNew.filter(i => i.comp.id === c.id).length >= 50) ? '+' : ''), 'New ads', {tab:'paid'}, 'Active UK ads that started in this period. Meta returns up to 50 per competitor at a time.')}${metric(organic.length, 'Organic posts', {tab:'organic'})}${metric(breakouts.length, 'Breakout posts', {tab:'breakouts'}, 'Posts with 3× or more their account\'s usual visible engagement')}${metric(offers.length, 'With offers', {offer:true}, 'Ads and posts using offer or limited-availability wording')}</div>`;
  const highlights = highlightsFor(inR, comps, range);
  if (highlights.length) html += `<section class="bi-section"><h2>Highlights</h2><div class="bi-highlights">${highlights.map(h => `<button type="button" class="bi-highlight" data-bi="${h.open ? 'open' : 'goto-feed'}" ${h.open ? `data-open="${esc(h.open)}"` : `data-patch='${esc(JSON.stringify(h.patch))}'`}><span class="bi-hl-icon">${ic(h.icon, 18)}</span><span><b>${h.text}</b><small>${h.why} · View evidence</small></span></button>`).join('')}</div></section>`;
  const newest = [...paidNew].sort((a, b) => b.date - a.date).slice(0, 12);
  html += `<section class="bi-section"><div class="bi-section-head"><h2>New advertising</h2>${paidNew.length ? `<button type="button" class="bi-link" data-bi="goto-feed" data-patch='{"tab":"paid"}'>View all ${paidNew.length}</button>` : ''}</div>${loadingFirst ? `<div class="bi-rail">${skeletons(4)}</div>` : newest.length ? rail(newest, 'New advertising') : `<p class="bi-quiet">No new ads detected in this period.${range !== '30' && range !== 'all' ? ' <button type="button" class="bi-link" data-bi="set-range" data-range="30">Look at the last 30 days</button>' : ''}</p>`}</section>`;
  const standout = organic.filter(i => i.ratio >= 2).sort((a, b) => b.ratio - a.ratio).slice(0, 10);
  const scored = organic.some(i => i.ratio != null);
  html += `<section class="bi-section"><div class="bi-section-head"><h2>Standout organic</h2>${standout.length ? '<button type="button" class="bi-link" data-bi="goto-feed" data-patch=\'{"tab":"breakouts"}\'>View all</button>' : ''}</div>${loadingFirst ? `<div class="bi-rail">${skeletons(4)}</div>` : standout.length ? rail(standout, 'Standout organic') : `<p class="bi-quiet">${scored ? 'No posts above twice their usual engagement in this period.' : organic.length ? 'We\'re collecting enough history to compare engagement.' : 'No organic posts in this period.'}</p>`}</section>`;
  const latest = [...inR].sort((a, b) => b.date - a.date);
  html += `<section class="bi-section"><div class="bi-section-head"><h2>Latest activity</h2>${latest.length > 12 ? '<button type="button" class="bi-link" data-bi="goto-feed" data-patch=\'{}\'>Open the feed</button>' : ''}</div>${loadingFirst ? `<div class="bi-grid comfortable">${skeletons(8)}</div>` : grid(latest.slice(0, 12), 'comfortable', `<p class="bi-quiet">Nothing new from your competitors in this period.</p>`)}</section>`;
  main.innerHTML = html;
}
// Every highlight is a count or comparison over loaded data, and links to it.
function highlightsFor(items, comps, range) {
  const out = [], period = range === 'all' ? 'in the available data' : 'in the ' + rangeLabel(range).toLowerCase();
  const paidBy = new Map();
  for (const i of items.filter(i => i.type === 'paid')) paidBy.set(i.comp.id, (paidBy.get(i.comp.id) || 0) + 1);
  const topAds = [...paidBy].sort((a, b) => b[1] - a[1])[0];
  if (topAds && topAds[1] >= 2) { const c = comps.find(c => c.id === topAds[0]); const capped = source('meta:' + c.pageId).data?.more && topAds[1] >= 50; out.push({icon:'meta', text:`${esc(c.name)} launched ${topAds[1]}${capped ? '+' : ''} new ads`, why:'Start dates from the Meta Ad Library ' + period, patch:{tab:'paid', brands:[c.id]}}); }
  const top = items.filter(i => i.ratio >= 3).sort((a, b) => b.ratio - a.ratio)[0];
  if (top) out.push({icon:'trend', text:`${esc(top.comp.name)}'s ${top.format === 'video' ? 'Reel' : 'post'} got ${fmtRatio(top.ratio)} their usual engagement`, why:`Compared with their median of ${n(Math.round(top.baseline))}`, open:top.key});
  const themeComps = new Map();
  for (const i of items) for (const t of i.themes) { if (!themeComps.has(t.key)) themeComps.set(t.key, new Set()); themeComps.get(t.key).add(i.comp.id); }
  const theme = [...themeComps].filter(([k]) => k !== 'social').sort((a, b) => b[1].size - a[1].size)[0];
  if (theme && theme[1].size >= 3) out.push({icon:'info', text:`${theme[1].size} competitors mentioned ${esc(THEME_NAME[theme[0]].toLowerCase())}`, why:'Detected from ad copy and captions', patch:{theme:theme[0]}});
  const offerComps = new Set(items.filter(i => i.offer).map(i => i.comp.id));
  if (out.length < 3 && offerComps.size >= 2) out.push({icon:'alert', text:`${offerComps.size} competitors are promoting offers or limited availability`, why:'Offer wording in ads and captions', patch:{offer:true}});
  return out.slice(0, 3);
}

function renderFeed(state, view) {
  if (view === 'saved' && state.tab !== 'saved') state.tab = 'saved';
  const comps = competitors();
  if (!comps.length && state.tab !== 'saved') { main.innerHTML = header('Creative feed', '') + noCompetitors(); return; }
  const items = filtered(state);
  const summary = sourceSummary(), loadingFirst = summary.loading && !summary.any && state.tab !== 'saved';
  const sorts = Object.entries(SORTS).filter(([, [, ok]]) => ok(state.tab));
  const title = state.tab === 'saved' ? 'Saved' : 'Creative feed';
  let html = header(title, state.tab === 'saved' ? `<span class="bi-status">${plural(savedEntries().length, 'saved creative')} in ${esc(W().project().data.name)}</span>` : statusLine(), state.tab === 'saved' ? '' : refreshBtn());
  html += `<div class="bi-tabs" role="tablist" aria-label="Content">${TABS.map(([k, l]) => `<button type="button" role="tab" aria-selected="${state.tab === k}" data-bi="tab" data-tab="${k}">${l}${k === 'breakouts' ? '' : ''}</button>`).join('')}</div>`;
  if (state.tab === 'saved') html += collectionsBar(state);
  if (comps.length) html += `<div class="bi-brands" role="group" aria-label="Filter by competitor"><button type="button" class="bi-brand-chip${state.brands.length ? '' : ' on'}" aria-pressed="${!state.brands.length}" data-bi="brand" data-id="">All brands</button>${comps.map(c => `<button type="button" class="bi-brand-chip${state.brands.includes(c.id) ? ' on' : ''}" aria-pressed="${state.brands.includes(c.id)}" data-bi="brand" data-id="${c.id}">${avatar(c, 22)}<span>${esc(c.name)}</span></button>`).join('')}</div>`;
  html += `<div class="bi-toolbar">${state.tab === 'saved' ? `<label class="bi-search">${ic('search', 16)}<span class="sr-only">Search saved</span><input type="search" data-bi-set="q" value="${esc(state.q)}" placeholder="Search saved creative"></label>` : rangeSelect(state)}<label class="bi-select hide-phone"><span class="sr-only">Format</span><select data-bi-set="format">${FORMATS.map(([v, l]) => `<option value="${v}"${state.format === v ? ' selected' : ''}>${l}</option>`).join('')}</select></label><label class="bi-select hide-phone"><span class="sr-only">Sort</span><select data-bi-set="sort">${sorts.map(([v, [l]]) => `<option value="${v}"${state.sort === v ? ' selected' : ''}>${l}</option>`).join('')}</select></label><button type="button" class="bi-btn ghost" data-bi="filters">${ic('filter', 16)}<span>Filters</span>${activeCount(state) ? `<b class="bi-count-badge">${activeCount(state)}</b>` : ''}</button><span class="bi-spacer"></span><span class="bi-layouts hide-phone" role="group" aria-label="Layout">${['comfortable', 'compact', 'list'].map(l => `<button type="button" class="bi-icon-btn${prefs.layout === l ? ' on' : ''}" data-bi="layout" data-layout="${l}" aria-pressed="${prefs.layout === l}" aria-label="${l[0].toUpperCase() + l.slice(1)} layout">${ic(l, 18)}</button>`).join('')}</span><button type="button" class="bi-icon-btn show-phone" data-bi="layout" data-layout="${prefs.layout === 'compact' ? 'comfortable' : 'compact'}" aria-label="${prefs.layout === 'compact' ? 'Large cards' : 'Two columns'}">${ic(prefs.layout === 'compact' ? 'list' : 'comfortable', 18)}</button></div>`;
  html += activeChips(state, comps);
  const empty = state.tab === 'saved'
    ? emptyState(savedEntries().length ? 'Nothing matches these filters' : 'Nothing saved yet', savedEntries().length ? '' : 'Tap the bookmark on any creative to keep it here.', savedEntries().length ? '<button type="button" class="bi-btn" data-bi="clear">Clear filters</button>' : '<button type="button" class="bi-btn primary" data-bi="tab" data-tab="all">Browse the feed</button>')
    : emptyState(emptyTitle(state), state.range !== 'all' ? 'Try a longer date range or fewer filters.' : 'Try fewer filters.', `${activeCount(state) ? '<button type="button" class="bi-btn" data-bi="clear">Clear filters</button>' : ''}${state.range !== 'all' ? `<button type="button" class="bi-btn primary" data-bi="set-range" data-range="${state.range === '7' ? '30' : state.range === '30' ? '90' : 'all'}">Show ${state.range === '7' ? 'last 30 days' : state.range === '30' ? 'last 90 days' : 'everything'}</button>` : ''}`);
  html += `<p class="bi-result-count" aria-live="polite">${loadingFirst ? 'Loading creative…' : plural(items.length, 'creative')}</p>`;
  html += loadingFirst ? `<div class="bi-grid ${prefs.layout}">${skeletons(8)}</div>` : grid(items, prefs.layout, empty);
  main.innerHTML = html;
}
function emptyTitle(state) {
  if (state.tab === 'paid') return 'No new ads detected in this period';
  if (state.tab === 'breakouts') return 'No breakout posts in this period';
  if (state.tab === 'organic') return 'No organic posts in this period';
  return 'No creative in this period';
}
const activeCount = s => (s.format ? 1 : 0) + (s.theme ? 1 : 0) + (s.offer ? 1 : 0) + (s.longRunning ? 1 : 0) + (s.q && s.tab !== 'saved' ? 1 : 0);
function activeChips(s, comps) {
  const chips = [];
  for (const id of s.brands) { const c = comps.find(c => c.id === id); if (c) chips.push(['brand', id, c.name]); }
  if (s.format) chips.push(['format', '', FORMATS.find(f => f[0] === s.format)[1]]);
  if (s.theme) chips.push(['theme', '', THEME_NAME[s.theme] || s.theme]);
  if (s.offer) chips.push(['offer', '', 'Offers']);
  if (s.longRunning) chips.push(['longRunning', '', 'Running 60+ days']);
  if (s.q && s.tab !== 'saved') chips.push(['q', '', '“' + s.q + '”']);
  if (!chips.length) return '';
  return `<div class="bi-active" aria-label="Active filters">${chips.map(([k, v, l]) => `<button type="button" class="bi-chip on" data-bi="unset" data-k="${k}" data-v="${esc(v)}" aria-label="Remove filter ${esc(l)}">${esc(l)} <span aria-hidden="true">×</span></button>`).join('')}<button type="button" class="bi-link" data-bi="clear">Clear all</button></div>`;
}
function collectionsBar(state) {
  const cols = W().entries('collection');
  return `<div class="bi-collections" role="group" aria-label="Collections"><button type="button" class="bi-chip${state.collection ? '' : ' on'}" data-bi="collection" data-id="">All saved</button>${cols.map(c => `<button type="button" class="bi-chip${state.collection === c.id ? ' on' : ''}" data-bi="collection" data-id="${c.id}">${esc(c.data.name)} <small>${W().memberships().filter(m => m.collection_id === c.id).length}</small></button>`).join('')}<button type="button" class="bi-chip add" data-bi="new-collection">${ic('plus', 14)}Collection</button></div>`;
}
function filterSheet() {
  const s = readState();
  const themeCounts = new Map(); for (const i of filtered({...s, theme:''})) for (const t of i.themes) themeCounts.set(t.key, (themeCounts.get(t.key) || 0) + 1);
  const sorts = Object.entries(SORTS).filter(([, [, ok]]) => ok(s.tab));
  W().dialog('Filters', `<div class="bi-sheet">
   <fieldset class="show-phone-block"><legend>Format</legend><div class="bi-chiprow">${FORMATS.map(([v, l]) => `<label class="bi-check"><input type="radio" name="format" value="${v}"${s.format === v ? ' checked' : ''}><span>${l}</span></label>`).join('')}</div></fieldset>
   <fieldset class="show-phone-block"><legend>Sort</legend><div class="bi-chiprow">${sorts.map(([v, [l]]) => `<label class="bi-check"><input type="radio" name="sort" value="${v}"${s.sort === v ? ' checked' : ''}><span>${l}</span></label>`).join('')}</div></fieldset>
   <fieldset><legend>Messaging theme</legend><div class="bi-chiprow"><label class="bi-check"><input type="radio" name="theme" value=""${s.theme ? '' : ' checked'}><span>Any</span></label>${THEMES.map(([k, l]) => `<label class="bi-check"><input type="radio" name="theme" value="${k}"${s.theme === k ? ' checked' : ''}><span>${l} <small>${themeCounts.get(k) || 0}</small></span></label>`).join('')}</div></fieldset>
   <fieldset><legend>Show only</legend><label class="bi-check"><input type="checkbox" name="offer" value="1"${s.offer ? ' checked' : ''}><span>Offers and limited availability</span></label><label class="bi-check"><input type="checkbox" name="longRunning" value="1"${s.longRunning ? ' checked' : ''}><span>Ads running 60+ days</span></label></fieldset>
   ${s.tab === 'saved' ? '' : `<label for="bi-kw">Keyword</label><input id="bi-kw" name="q" type="search" value="${esc(s.q)}" placeholder="e.g. Mallorca, beginners, early bird" maxlength="80">`}
   <p class="bi-fine">Themes are detected from ad copy and captions.</p></div>`, async v => {
    setState({format:v.format || '', sort:v.sort || s.sort, theme:v.theme || '', offer:v.offer === '1', longRunning:v.longRunning === '1', ...(s.tab === 'saved' ? {} : {q:(v.q || '').trim()})});
    rerender();
  }, 'Show results');
  document.querySelector('#pw-dialog')?.classList.add('sheet');
}

// ---------- Competitors ----------
const GROUPS = [['direct', 'Direct competitors'], ['aspirational', 'Aspirational brands'], ['reference', 'Reference'], ['', 'Not grouped yet']];
function compStats(c) {
  const items = build().byComp.get(c.id) || [];
  const meta = c.pageId ? source('meta:' + c.pageId) : null, ig = c.handle ? source('ig:' + c.handle) : null;
  const week = items.filter(i => Date.now() - i.date <= 7 * DAY);
  return {
    items, meta, ig,
    activeAds: meta?.data ? meta.data.ads.length : null, more: meta?.data?.more,
    newAds: meta?.data ? week.filter(i => i.type === 'paid').length : null,
    posts: ig?.data ? week.filter(i => i.type === 'organic').length : null,
    followers: ig?.data?.profile.followers ?? null,
    growth: c.handle ? followerGrowth(c.handle) : null,
    at: Math.max(meta?.at || 0, ig?.at || 0) || null,
  };
}
function sourceState(c, st) {
  // Distinguish unverified, unavailable, connected and quiet accounts.
  const notes = [];
  if (!c.handle) notes.push(['warn', 'Instagram profile needs confirmation']);
  else if (st.ig?.status === 'error') notes.push(['warn', st.ig.reason === 'unsupported' ? 'Instagram is not a public business account' : 'Instagram unavailable right now']);
  if (!c.pageId) notes.push(['muted', 'Organic only (no Meta Page)']);
  else if (st.meta?.status === 'error') notes.push(['warn', 'Meta ads unavailable right now']);
  if ((st.meta?.status === 'loading' || st.ig?.status === 'loading') && !st.at) notes.push(['muted', 'Checking…']);
  if (!notes.length && st.items.length && !st.items.some(i => Date.now() - i.date <= 30 * DAY)) notes.push(['muted', 'No activity in 30 days']);
  if (!notes.length && st.at) notes.push(['ok', 'Updated ' + ago(st.at)]);
  return notes.map(([k, t]) => `<span class="bi-src ${k}">${k === 'warn' ? ic('alert', 13) : ''}${esc(t)}</span>`).join('');
}
function compCard(c) {
  const st = compStats(c), p = profileOf(c);
  const preview = [...st.items].sort((a, b) => b.date - a.date).slice(0, 3);
  const stat = (v, l, title = '') => `<div${title ? ` title="${esc(title)}"` : ''}><b>${v == null ? '–' : v}</b><span>${l}</span></div>`;
  return `<article class="bi-comp" data-comp="${c.id}"><button type="button" class="bi-comp-open" data-bi="view-comp" data-id="${c.id}" aria-label="Open ${esc(c.name)}"></button>
   <div class="bi-comp-top">${avatar(c, 48)}<div class="bi-comp-name"><b>${esc(c.name)}</b><small>${c.handle ? '@' + esc(c.handle) : 'No Instagram yet'}${c.group ? ' · ' + esc(GROUPS.find(g => g[0] === c.group)[1].replace(/s$/, '').replace(/ brand$/, '').replace('competitor', '').trim() || 'Direct') : ''}</small></div><button type="button" class="bi-icon-btn" data-bi="comp-menu" data-id="${c.id}" aria-label="Options for ${esc(c.name)}" aria-haspopup="menu">${ic('more', 18)}</button></div>
   <div class="bi-comp-strip">${preview.length ? preview.map(i => `<span>${thumbOf(i)}</span>`).join('') : '<span></span><span></span><span></span>'}</div>
   <div class="bi-comp-stats">${stat(st.activeAds == null ? null : st.activeAds + (st.more ? '+' : ''), 'Active ads', 'Active UK ads in the Meta Ad Library')}${stat(st.newAds, 'New ads · 7d')}${stat(st.posts, 'Posts · 7d')}${stat(st.followers == null ? null : n(st.followers) + (st.growth ? `<small class="${st.growth.change >= 0 ? 'up' : 'down'}">${st.growth.change >= 0 ? '+' : ''}${n(Math.abs(st.growth.change)).replace(/^/, st.growth.change < 0 ? '−' : '')}</small>` : ''), 'Followers', st.growth ? `Change over ${st.growth.days} days, recorded on this device` : '')}</div>
   <div class="bi-comp-foot">${sourceState(c, st)}</div></article>`;
}
function thumbOf(i) {
  if (i.type === 'organic') { const p = i.raw || {}; const u = p.thumb || (p.type === 'IMAGE' ? p.url : '') || p.children?.[0]?.thumb || p.children?.[0]?.url || i.thumb; return u ? `<img src="${esc(u)}" alt="" loading="lazy" referrerpolicy="no-referrer" onerror="this.remove()">` : ''; }
  const m = mediaCache[i.id]; const u = m?.items?.find(x => x.kind === 'image')?.url || m?.items?.[0]?.poster;
  return u ? `<img src="${esc(u)}" alt="" loading="lazy" onerror="this.remove()">` : `<span class="bi-thumb-slot" data-thumb="${esc(i.id)}"></span>`;
}
function renderCompetitors(state) {
  const comps = competitors();
  let html = header('Competitors', statusLine(), refreshBtn() + '<button type="button" class="bi-btn primary" data-bi="add-comp">' + ic('plus', 16) + 'Add competitor</button>');
  if (!comps.length) { main.innerHTML = html + noCompetitors(); return; }
  for (const [g, label] of GROUPS) {
    const list = comps.filter(c => c.group === g); if (!list.length) continue;
    html += `<section class="bi-section"><h2>${label} <small>${list.length}</small></h2>${g === '' && comps.some(c => c.group) ? '' : g === '' ? '<p class="bi-fine">Use ⋯ on a card to group competitors as direct, aspirational or reference.</p>' : ''}<div class="bi-comps">${list.map(compCard).join('')}</div></section>`;
  }
  main.innerHTML = html;
  fillThumbs();
}
function fillThumbs() {
  main.querySelectorAll('[data-thumb]').forEach(el => adMedia(el.dataset.thumb).then(m => { const u = m.items.find(x => x.kind === 'image')?.url || m.items[0]?.poster; if (u && el.isConnected) el.outerHTML = `<img src="${esc(u)}" alt="" loading="lazy">`; }));
}
function renderProfile(state) {
  const c = competitors().find(x => x.id === state.c);
  if (!c) { main.innerHTML = header('Competitor not found', '', '') + emptyState('This competitor is not in ' + esc(W().project().data.name), '', '<button type="button" class="bi-btn" data-bi="back-comps">All competitors</button>'); return; }
  const st = compStats(c), p = profileOf(c);
  const tabs = [['overview', 'Overview'], ['paid', 'Paid ads'], ['organic', 'Organic'], ['messaging', 'Messaging'], ['history', 'History']];
  const links = [c.website && [`${ic('globe', 15)}Website`, c.website], c.handle && [`${ic('instagram', 15)}@${esc(c.handle)}`, `https://www.instagram.com/${c.handle}/`], c.pageId && [`${ic('meta', 15)}Ad Library`, `https://www.facebook.com/ads/library/?active_status=active&ad_type=all&country=GB&view_all_page_id=${c.pageId}`]].filter(Boolean);
  let html = `<button type="button" class="bi-back" data-bi="back-comps">${ic('left', 16)}Competitors</button>
  <div class="bi-profile-head">${avatar(c, 64)}<div><h1>${esc(c.name)}</h1><div class="bi-sub">${links.map(([l, u]) => `<a href="${esc(u)}" target="_blank" rel="noopener noreferrer">${l}</a>`).join('')}</div>${p?.bio ? `<p class="bi-bio">${esc(p.bio)}</p>` : ''}</div><div class="bi-head-actions">${refreshBtn()}<button type="button" class="bi-btn ghost" data-bi="edit-comp" data-id="${c.id}">Edit</button></div></div>
  <div class="bi-comp-stats wide">${[[st.activeAds == null ? '–' : st.activeAds + (st.more ? '+' : ''), 'Active ads'], [st.newAds ?? '–', 'New ads · 7d'], [st.posts ?? '–', 'Posts · 7d'], [st.followers == null ? '–' : n(st.followers), 'Followers']].map(([v, l]) => `<div><b>${v}</b><span>${l}</span></div>`).join('')}</div>
  <div class="bi-foot-states">${sourceState(c, st)}</div>
  <div class="bi-tabs" role="tablist">${tabs.map(([k, l]) => `<button type="button" role="tab" aria-selected="${state.ctab === k}" data-bi="ctab" data-tab="${k}">${l}</button>`).join('')}</div>`;
  const items = [...st.items].sort((a, b) => b.date - a.date);
  if (state.ctab === 'overview') html += grid(items.slice(0, 12), 'comfortable', emptyState('No creative found yet', c.handle || c.pageId ? 'We\'ll show their ads and posts here as soon as they\'re available.' : 'Add an Instagram account or Meta Page to start tracking.', '<button type="button" class="bi-btn" data-bi="edit-comp" data-id="' + c.id + '">Edit sources</button>'));
  else if (state.ctab === 'paid') html += c.pageId ? grid(items.filter(i => i.type === 'paid'), prefs.layout, emptyState('No active UK ads right now', 'Meta lists only ads currently running in the UK.')) : emptyState('No Meta Page linked', 'This competitor is tracked for organic posts only.', `<button type="button" class="bi-btn" data-bi="edit-comp" data-id="${c.id}">Link a Meta Page</button>`);
  else if (state.ctab === 'organic') html += c.handle ? grid(items.filter(i => i.type === 'organic'), prefs.layout, emptyState('No recent posts available', '')) : emptyState('Instagram profile needs confirmation', 'Add their Instagram handle to see posts and engagement.', `<button type="button" class="bi-btn" data-bi="edit-comp" data-id="${c.id}">Add Instagram</button>`);
  else if (state.ctab === 'messaging') html += messagingFor(items, c);
  else html += historyFor(items, c);
  main.innerHTML = html;
}
function messagingFor(items, c) {
  const counts = new Map(); for (const i of items) for (const t of i.themes) { const v = counts.get(t.key) || {n:0, ex:null}; v.n++; v.ex ||= i; counts.set(t.key, v); }
  const rows = [...counts].sort((a, b) => b[1].n - a[1].n);
  if (!rows.length) return emptyState('No recurring themes detected', 'Themes appear once there is enough ad copy or caption text.');
  const max = rows[0][1].n;
  return `<div class="bi-bars">${rows.map(([k, v]) => `<button type="button" class="bi-bar" data-bi="goto-feed" data-patch='${esc(JSON.stringify({theme:k, brands:[c.id], range:'all'}))}'><span>${esc(THEME_NAME[k])}</span><i style="--w:${Math.round(v.n / max * 100)}%"></i><b>${v.n}</b></button>`).join('')}</div><p class="bi-fine">Share of ${plural(items.length, 'loaded ad and post', 'loaded ads and posts')} that mention each theme, detected from wording.</p>`;
}
function historyFor(items, c) {
  // Built from launch and publish dates we can observe today; daily snapshots
  // will extend this beyond Meta's active ads and the latest 30 posts.
  const weeks = new Map();
  for (const i of items) { if (!Number.isFinite(i.date) || Date.now() - i.date > 12 * 7 * DAY) continue; const w = Math.floor((Date.now() - i.date) / (7 * DAY)); const v = weeks.get(w) || {paid:0, organic:0}; v[i.type]++; weeks.set(w, v); }
  if (!weeks.size) return emptyState('Not enough history yet', 'History builds from ad launch dates and post dates.');
  const max = Math.max(...[...weeks.values()].map(v => v.paid + v.organic));
  const cols = Array.from({length:12}, (_, k) => 11 - k).map(w => { const v = weeks.get(w) || {paid:0, organic:0}; return `<div class="bi-week" title="${w ? w + ' weeks ago' : 'This week'}: ${v.paid} ads launched, ${v.organic} posts"><i class="p" style="--h:${v.paid / max * 100}%"></i><i class="o" style="--h:${v.organic / max * 100}%"></i><span>${w ? '−' + w + 'w' : 'Now'}</span></div>`; }).join('');
  return `<div class="bi-history">${cols}</div><p class="bi-legend"><span class="p"></span>Ads launched (still active) <span class="o"></span>Organic posts</p><p class="bi-fine">Last 12 weeks. Paid history shows active ads by launch date; stopped ads are not listed by Meta.</p>`;
}

// ---------- Insights: messaging matrix ----------
function renderInsights(state) {
  const comps = competitors();
  let html = header('Insights', `<span class="bi-status">Messaging themes across ${plural(comps.length, 'competitor')} · ${rangeLabel(state.range).toLowerCase()}</span>`, rangeSelect(state));
  if (!comps.length) { main.innerHTML = html + noCompetitors(); return; }
  const items = build().items.filter(i => inRange(i, state.range));
  const grid = new Map(); // theme -> comp -> {n, ex}
  for (const i of items) for (const t of i.themes) { if (!grid.has(t.key)) grid.set(t.key, new Map()); const m = grid.get(t.key); const v = m.get(i.comp.id) || {n:0}; v.n++; m.set(i.comp.id, v); }
  const themes = THEMES.map(([k]) => k).filter(k => grid.has(k)).sort((a, b) => grid.get(b).size - grid.get(a).size || [...grid.get(b).values()].reduce((s, v) => s + v.n, 0) - [...grid.get(a).values()].reduce((s, v) => s + v.n, 0));
  if (!themes.length) { main.innerHTML = html + emptyState('Not enough copy to read themes yet', 'Try a longer date range.', `<button type="button" class="bi-btn" data-bi="set-range" data-range="90">Last 90 days</button>`); return; }
  const max = Math.max(...themes.flatMap(k => [...grid.get(k).values()].map(v => v.n)));
  const used = new Set(themes.flatMap(k => [...grid.get(k).keys()]));
  const cols = comps.filter(c => used.has(c.id));
  html += `<div class="bi-matrix-wrap"><table class="bi-matrix"><thead><tr><th scope="col">Theme</th>${cols.map(c => `<th scope="col"><span title="${esc(c.name)}">${avatar(c, 24)}<small>${esc(c.name)}</small></span></th>`).join('')}<th scope="col">Brands</th></tr></thead><tbody>${themes.map(k => `<tr><th scope="row"><button type="button" class="bi-link" data-bi="goto-feed" data-patch='${esc(JSON.stringify({theme:k}))}'>${esc(THEME_NAME[k])}</button></th>${cols.map(c => { const v = grid.get(k).get(c.id); return `<td>${v ? `<button type="button" class="bi-cell${.15 + .85 * v.n / max < .55 ? ' light' : ''}" style="--a:${(.15 + .85 * v.n / max).toFixed(2)}" data-bi="goto-feed" data-patch='${esc(JSON.stringify({theme:k, brands:[c.id]}))}' aria-label="${esc(c.name)}: ${plural(v.n, 'item')} about ${esc(THEME_NAME[k])}">${v.n}</button>` : '<span class="bi-cell none" aria-label="None">·</span>'}</td>`; }).join('')}<td><b>${grid.get(k).size}</b></td></tr>`).join('')}</tbody></table></div>`;
  const rare = THEMES.filter(([k]) => !grid.has(k) || grid.get(k).size === 1).map(([, l]) => l);
  html += `<section class="bi-section"><h2>Less-used themes</h2><p class="bi-quiet">${rare.length ? `Used by one competitor or none ${state.range === 'all' ? 'in the loaded data' : 'in this period'}: ${rare.map(esc).join(', ')}. These may be room for ${esc(W().project().data.name)} to stand out.` : 'Every theme is used by at least two competitors.'}</p><p class="bi-fine">Counts are ads and posts whose wording mentions a theme. They show what competitors talk about, not what performs.</p></section>`;
  main.innerHTML = html;
}

// ---------- Add / edit competitor ----------
function parseInput(raw) {
  const v = raw.trim(); let url = null; try { url = new URL(/^https?:\/\//i.test(v) ? v : 'https://' + v); } catch {}
  const host = url?.hostname.replace(/^www\./, '').toLowerCase() || '';
  if (/^@?[a-z0-9_.]{1,30}$/i.test(v) && (v.startsWith('@') || /[_.]/.test(v))) return {handle:v.replace(/^@/, '').toLowerCase()};
  if (host === 'instagram.com') { const h = url.pathname.split('/').filter(Boolean)[0]; if (h && /^[a-z0-9_.]{1,30}$/i.test(h)) return {handle:h.toLowerCase()}; }
  if (/^\d{5,30}$/.test(v)) return {pageId:v};
  if (host.endsWith('facebook.com')) { const id = url.searchParams.get('view_all_page_id') || url.searchParams.get('id') || (/^\d+$/.test(url.pathname.split('/').filter(Boolean).at(-1) || '') ? url.pathname.split('/').filter(Boolean).at(-1) : ''); if (/^\d{5,30}$/.test(id) && !url.pathname.includes('/ads/library') || url.searchParams.get('view_all_page_id')) return {pageId:id}; const slug = url.pathname.split('/').filter(Boolean)[0]; if (slug) return {name:slug.replace(/[-_.]+/g, ' ')}; }
  if (url && host.includes('.') && !/\s/.test(v)) return {website:url.origin + '/', name:host.split('.')[0].replace(/[-_]+/g, ' ')};
  return {name:v};
}
const normName = s => (s || '').toLowerCase().normalize('NFKD').replace(/[^a-z0-9]/g, '');
function similarity(a, b) { a = normName(a); b = normName(b); if (!a || !b) return 0; if (a === b) return 1; if (a.includes(b) || b.includes(a)) return .8; let common = 0; for (let k = 3; k <= Math.min(a.length, 6); k++) if (b.includes(a.slice(0, k))) common = k; return common / Math.max(a.length, b.length); }
async function findPages(name) {
  if (!name) return [];
  const d = await getJson('/api/ads?' + new URLSearchParams({q:name, discover:'1'})).catch(() => ({ads:[]}));
  const pages = new Map(); for (const a of d.ads || []) { const v = pages.get(a.pageId) || {pageId:a.pageId, name:a.pageName, ads:0}; v.ads++; pages.set(a.pageId, v); }
  return [...pages.values()].map(p => ({...p, score:similarity(p.name, name)})).filter(p => p.score >= .5).sort((a, b) => b.score - a.score || b.ads - a.ads).slice(0, 4);
}
async function resolveCompetitor(raw) {
  const input = parseInput(raw); const out = {input, profile:null, pages:[], pageName:'', name:input.name || '', website:input.website || '', handle:input.handle || '', pageId:input.pageId || '', notes:[]};
  if (input.handle) {
    try { const d = await getJson('/api/organic-activity?' + new URLSearchParams({handle:input.handle})); out.profile = d.profile; out.name = (d.profile?.name || input.handle).split(/\s+[•|·–—-]\s+/)[0].trim().slice(0, 80); if (d.profile?.website && !out.website) { try { out.website = new URL(d.profile.website).origin + '/'; } catch {} } }
    catch (e) { out.notes.push(e.reason === 'unsupported' ? `@${input.handle} isn't a public business or creator account, so we can't read its posts.` : e.message); out.handle = ''; }
    out.pages = await findPages(out.name);
  } else if (input.pageId) {
    const d = await getJson('/api/ads?' + new URLSearchParams({page:input.pageId})).catch(() => ({ads:[]}));
    out.pageName = d.ads?.[0]?.pageName || ''; out.name = out.pageName || out.name;
    out.pages = [{pageId:input.pageId, name:out.pageName || 'Facebook Page ' + input.pageId, ads:d.ads?.length || 0, score:1}];
  } else {
    out.pages = await findPages(out.name);
  }
  const page = out.pageId || out.pages[0]?.pageId;
  if (!out.handle && page) {
    const m = await fetch('/api/instagram-match?' + new URLSearchParams({page, name:out.pages[0]?.name || out.name, ...(out.website ? {website:out.website} : {})}), {signal:AbortSignal.timeout(20000)}).then(r => r.ok ? r.json() : null).catch(() => null);
    const h = m?.confirmed?.handle || '';
    out.igSuggestions = [m?.confirmed && {handle:m.confirmed.handle, evidence:m.confirmed.evidence || 'Confirmed match'}, ...(m?.suggestions || []).map(s => ({handle:s.handle, evidence:s.evidence || 'Possible match'}))].filter(Boolean).slice(0, 3);
    if (h) out.suggestedHandle = h;
  }
  return out;
}
function addCompetitor(existing) {
  const c = existing; const brand = W().project().data.name;
  W().dialog(c ? 'Edit ' + c.name : 'Add a competitor', c ? compForm({name:c.name, pageId:c.pageId, handle:c.handle, website:c.website, group:c.group, pages:c.pageId ? [{pageId:c.pageId, name:c.name, ads:null, score:1}] : []}, true)
    : `<label for="bi-find">Brand name, website, Instagram or Facebook link</label><div class="bi-find"><input id="bi-find" name="find" autocomplete="off" placeholder="e.g. @flashpack or flashpack.com" required><button type="button" class="bi-btn" data-bi="find">Find</button></div><p class="bi-fine">We'll suggest a match for you to confirm. Nothing is added until you do.</p><div id="bi-match" aria-live="polite"></div>`,
  async v => {
    const data = {name:(v.name || '').trim(), pageId:v.pageId === 'none' ? '' : (v.pageId || '').trim(), instagram:(v.instagram || '').trim().replace(/^@/, ''), website:(v.website || '').trim(), group:v.group || ''};
    if (!data.name) throw Error('Find a brand first, then confirm the match.');
    if (!data.pageId && !data.instagram) throw Error('Choose a Meta Page or add an Instagram account.');
    if (data.website && !/^https:\/\//.test(data.website)) data.website = 'https://' + data.website.replace(/^http:\/\//, '');
    if (c) await W().mutate({action:'entry.update', id:c.entry.id, revision:c.entry.revision, data:{...c.entry.data, ...data}});
    else {
      if (competitors().some(x => data.pageId && x.pageId === data.pageId || data.instagram && x.handle === data.instagram)) throw Error(data.name + ' is already tracked for ' + brand + '.');
      await W().mutate({action:'entry.create', kind:'competitor', projectId:W().projectId(), data});
    }
    version++; ensureLoaded(); toast((c ? 'Updated ' : 'Now tracking ') + data.name + '.');
  }, c ? 'Save changes' : 'Track competitor');
  const d = document.querySelector('#pw-dialog'); d?.classList.add('wide');
  if (!c) { const submit = d.querySelector('[type=submit]'); submit.disabled = true; d.querySelector('#bi-find').addEventListener('keydown', e => { if (e.key === 'Enter' && !d.querySelector('#bi-match [name=name]')) { e.preventDefault(); find(); } }); d.querySelector('#bi-find').focus(); }
}
async function find() {
  const d = document.querySelector('#pw-dialog'), box = d.querySelector('#bi-match'), raw = d.querySelector('#bi-find').value;
  if (!raw.trim()) return;
  box.innerHTML = '<p class="bi-status"><span class="bi-pulse"></span>Looking for the brand on Instagram and Meta…</p>';
  const r = await resolveCompetitor(raw);
  if (!r.name && !r.pages.length && !r.handle) { box.innerHTML = `<p class="bi-warn">${ic('alert', 15)}We couldn't match “${esc(raw)}”. Try their Instagram handle (e.g. @brand) or Facebook Page link.</p>`; return; }
  box.innerHTML = (r.notes.length ? `<p class="bi-warn">${ic('alert', 15)}${r.notes.map(esc).join(' ')}</p>` : '') + compForm({name:r.name, handle:r.handle || r.suggestedHandle || '', website:r.website, pages:r.pages, pageId:r.pageId, profile:r.profile, igSuggestions:r.igSuggestions, group:''}, false);
  d.querySelector('[type=submit]').disabled = false;
}
function compForm(m, editing) {
  const pageOptions = m.pages.length
    ? m.pages.map((p, k) => `<label class="bi-option"><input type="radio" name="pageId" value="${esc(p.pageId)}"${(m.pageId ? m.pageId === p.pageId : k === 0) ? ' checked' : ''}><span><b>${esc(p.name)}</b><small>${p.ads == null ? 'Linked Facebook Page' : p.ads ? `${plural(p.ads, 'active UK ad')} found` : 'No active UK ads right now'} · <a href="https://www.facebook.com/ads/library/?active_status=active&ad_type=all&country=GB&view_all_page_id=${esc(p.pageId)}" target="_blank" rel="noopener noreferrer">Check in Ad Library</a></small></span></label>`).join('')
    : '<p class="bi-fine">No advertiser with active UK ads matched this name.</p>';
  const ig = m.profile ? `<div class="bi-match-ig">${m.profile.profile_picture_url ? `<img src="${esc(m.profile.profile_picture_url)}" alt="" referrerpolicy="no-referrer">` : ''}<span><b>@${esc(m.profile.username)}</b><small>${m.profile.followers_count != null ? n(m.profile.followers_count) + ' followers · ' : ''}Public business account</small></span></div>` : '';
  const sugg = !m.profile && m.igSuggestions?.length ? `<p class="bi-fine">Suggested: ${m.igSuggestions.map(s => `<button type="button" class="bi-chip" data-bi="use-handle" data-handle="${esc(s.handle)}" title="${esc(s.evidence)}">@${esc(s.handle)}</button>`).join(' ')}</p>` : '';
  return `<div class="bi-match">${ig}
   <label for="bi-c-name">Name</label><input id="bi-c-name" name="name" value="${esc(m.name)}" maxlength="200" required>
   <fieldset><legend>Meta Page for paid ads</legend>${pageOptions}<label class="bi-option"><input type="radio" name="pageId" value="none"${!m.pages.length || (editing && !m.pageId) ? ' checked' : ''}><span><b>No Meta Page</b><small>Track Instagram posts only</small></span></label>${editing ? '' : '<label for="bi-c-page" class="bi-fine">Or paste a Page ID</label><input id="bi-c-page" inputmode="numeric" pattern="\\d{5,30}" placeholder="Optional" data-bi-page>'}</fieldset>
   <label for="bi-c-ig">Instagram handle</label><input id="bi-c-ig" name="instagram" value="${esc(m.handle)}" placeholder="brand" maxlength="31">${sugg}
   <label for="bi-c-web">Website</label><input id="bi-c-web" name="website" value="${esc(m.website)}" placeholder="https://" maxlength="500">
   <fieldset><legend>Group</legend><div class="bi-chiprow">${GROUPS.map(([k, l]) => `<label class="bi-check"><input type="radio" name="group" value="${k}"${m.group === k ? ' checked' : ''}><span>${l.replace(' yet', '')}</span></label>`).join('')}</div></fieldset></div>`;
}
function compMenu(id, anchor) {
  const c = competitors().find(x => x.id === id); if (!c) return;
  document.querySelector('.bi-menu')?.remove();
  const r = anchor.getBoundingClientRect();
  const menu = document.createElement('div'); menu.className = 'bi-menu'; menu.setAttribute('role', 'menu');
  menu.innerHTML = `<button role="menuitem" data-bi="edit-comp" data-id="${id}">Edit sources</button>${GROUPS.filter(g => g[0] && g[0] !== c.group).map(([k, l]) => `<button role="menuitem" data-bi="group" data-id="${id}" data-group="${k}">Move to ${l.toLowerCase()}</button>`).join('')}<button role="menuitem" data-bi="feed-comp" data-id="${id}">See in feed</button><button role="menuitem" class="danger" data-bi="remove-comp" data-id="${id}">Remove</button>`;
  document.body.append(menu);
  const phone = matchMedia('(max-width:720px)').matches; menu.classList.toggle('sheet', phone);
  if (!phone) { menu.style.top = Math.min(innerHeight - menu.offsetHeight - 8, r.bottom + 4) + 'px'; menu.style.left = Math.max(8, r.right - menu.offsetWidth) + 'px'; }
  menu.querySelector('button').focus();
}

// ---------- Events ----------
let renderTimer = 0;
function changed() { version++; clearTimeout(renderTimer); renderTimer = setTimeout(softRender, 250); }
// Data that arrives in the background refreshes the view only while it is still
// loading or when nothing is playing or open, so the page never jumps under you.
function softRender() {
  if (!main?.isConnected || !W() || !['home', 'feed', 'saved', 'competitors', 'insights'].includes(W().view())) return;
  if ($('bi-detail')?.open || document.querySelector('#pw-dialog[open]') || [...document.querySelectorAll('video')].some(v => !v.paused)) { pendingRender = true; return; }
  const y = scrollY; const shown = gridShown; rerender(); if (gridShown < shown) { while (gridShown < shown && gridShown < gridItems.length) appendGrid(); }
  scrollTo(0, y);
}
let pendingRender = false;
function rerender() { if (main && W()) { render(main, W().view()); pendingRender = false; } }
function toParams(patch) {
  const keys = {longRunning:'long'}; const out = {};
  for (const [k, v] of Object.entries(patch)) { const value = Array.isArray(v) ? v.join(',') : v === true ? '1' : v === false ? '' : String(v ?? ''); if (value && !(k === 'tab' && value === 'all')) out[keys[k] || k] = value; }
  return out;
}
function patchFeed(patch) {
  const s = readState();
  const view = patch.tab === 'saved' ? 'saved' : 'feed';
  W().go(view, toParams({range: s.range, ...patch}));
}
document.addEventListener('click', async e => {
  const t = e.target.closest('[data-bi]');
  if (!e.target.closest('.bi-menu') && !e.target.closest('[data-bi="comp-menu"]')) document.querySelector('.bi-menu')?.remove();
  if (!t) return;
  const a = t.dataset.bi, s = readState();
  e.preventDefault();
  const cardEl = t.closest('[data-key]'), item = cardEl && findItem(cardEl.dataset.key);
  try {
    switch (a) {
      case 'open': { const key = t.dataset.open || cardEl?.dataset.key; const inGrid = gridItems.some(i => i.key === key); openDetail(key, inGrid ? gridItems : build().items.filter(i => i.key === key)); break; }
      case 'save': if (item) await toggleSave(item); break;
      case 'play': { const slide = t.closest('.bi-slide'); playIn(slide, {muted: !t.closest('#bi-detail'), controls: true}); break; }
      case 'slide': { const track = t.closest('.bi-carousel').querySelector('.bi-track'); track.scrollBy({left: Number(t.dataset.dir) * track.clientWidth, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth'}); break; }
      case 'close': closeDetail(); break;
      case 'step': step(Number(t.dataset.dir)); break;
      case 'copy': await navigator.clipboard.writeText(current?.copy || ''); toast('Copy copied to clipboard.'); break;
      case 'brief': if (current) openBrief(current); break;
      case 'theme': { const theme = t.dataset.theme; const d = $('bi-detail'); if (d?.open) { detailPushed = false; d.close(); } patchFeed({theme}); break; }
      case 'view-comp': { const d = $('bi-detail'); if (d?.open) { detailPushed = false; d.close(); } W().go('competitors', {c:t.dataset.id}); break; }
      case 'back-comps': if (history.state?.biFrom === 'competitors') history.back(); else W().go('competitors'); break;
      case 'ctab': setState({ctab:t.dataset.tab}); rerender(); break;
      case 'save-note': { const sv = savedFor(current); if (sv) { await W().mutate({action:'entry.update', id:sv.id, revision:sv.revision, data:{...sv.data, notes:$('bi-note').value}}); toast('Note saved.'); } break; }
      case 'uncollect': { const sv = savedFor(current); if (sv) { await W().mutate({action:'collection.remove', collectionId:t.dataset.collection, adId:sv.id}); renderDetailSide(); } break; }
      case 'new-collection': W().dialog('New collection', W().field('name', 'Collection name', '', 'text', 120) + W().field('description', 'What belongs here? (optional)', '', 'textarea', 2000), async v => { const r = await W().mutate({action:'entry.create', kind:'collection', projectId:W().projectId(), data:v}); const sv = current && savedFor(current); if (sv) await W().mutate({action:'collection.add', collectionId:r.id, adId:sv.id}); toast('Collection created.'); if ($('bi-detail')?.open) renderDetailSide(); else rerender(); }, 'Create'); break;
      case 'tab': { const tab = t.dataset.tab, from = W().view(); const keep = toParams({range:s.range, brands:s.brands, format:s.format}); if (tab === 'saved') W().go('saved', keep, from === 'feed'); else if (from !== 'feed') W().go('feed', {...keep, ...toParams({tab})}, true); else { setState({tab, sort:'', collection:''}); rerender(); } break; }
      case 'brand': { const id = t.dataset.id; let b = id ? (s.brands.includes(id) ? s.brands.filter(x => x !== id) : [...s.brands, id]) : []; setState({brands:b}); rerender(); break; }
      case 'unset': { const k = t.dataset.k; setState(k === 'brand' ? {brands:s.brands.filter(x => x !== t.dataset.v)} : {[k]: k === 'offer' || k === 'longRunning' ? false : ''}); rerender(); break; }
      case 'clear': setState({brands:[], format:'', theme:'', offer:false, longRunning:false, q:'', collection:''}); rerender(); break;
      case 'filters': filterSheet(); break;
      case 'layout': prefs.layout = t.dataset.layout; savePrefs(); rerender(); break;
      case 'more': appendGrid(); break;
      case 'refresh': ensureLoaded(true); toast('Checking for new creative.'); break;
      case 'retry-failed': for (const k of sourceKeys()) { const src = source(k); if (src.status === 'error' || src.status === 'stale') void load(k, true); } break;
      case 'goto-feed': patchFeed(JSON.parse(t.dataset.patch || '{}')); break;
      case 'set-range': setState({range:t.dataset.range}); rerender(); break;
      case 'nav': W().go(t.dataset.view); break;
      case 'collection': setState({collection:t.dataset.id}); rerender(); break;
      case 'add-comp': addCompetitor(); break;
      case 'find': await find(); break;
      case 'use-handle': { const input = document.querySelector('#bi-c-ig'); if (input) input.value = t.dataset.handle; break; }
      case 'edit-comp': { document.querySelector('.bi-menu')?.remove(); const c = competitors().find(x => x.id === t.dataset.id); if (c) addCompetitor(c); break; }
      case 'comp-menu': compMenu(t.dataset.id, t); break;
      case 'group': { document.querySelector('.bi-menu')?.remove(); const c = competitors().find(x => x.id === t.dataset.id); if (c) { await W().mutate({action:'entry.update', id:c.entry.id, revision:c.entry.revision, data:{...c.entry.data, group:t.dataset.group}}); toast(c.name + ' moved.'); } break; }
      case 'feed-comp': document.querySelector('.bi-menu')?.remove(); patchFeed({brands:[t.dataset.id]}); break;
      case 'remove-comp': { document.querySelector('.bi-menu')?.remove(); const c = competitors().find(x => x.id === t.dataset.id); if (c) W().confirmDelete('entry', c.entry.id); break; }
      case 'undo': { const toastEl = $('bi-toast'); const fn = toastEl?._undo; toastEl.classList.remove('show'); if (fn) { await fn(); toast('Undone.'); } break; }
    }
  } catch (err) { toast(err.message || 'Something went wrong. Try again.'); }
});
document.addEventListener('change', e => {
  const k = e.target.dataset?.biSet; if (k && k !== 'q') { setState({[k]: e.target.value}); rerender(); return; }
  if (e.target.matches('[data-bi-collection]') && e.target.value) { const sv = savedFor(current); if (sv) W().mutate({action:'collection.add', collectionId:e.target.value, adId:sv.id}).then(() => { toast('Added to collection.'); renderDetailSide(); }, err => toast(err.message)); }
  if (e.target.matches('[data-bi-page]')) { const v = e.target.value.trim(); if (/^\d{5,30}$/.test(v)) { const fs = e.target.closest('fieldset'); if (!fs.querySelector(`input[name=pageId][value="${v}"]`)) e.target.insertAdjacentHTML('beforebegin', `<label class="bi-option"><input type="radio" name="pageId" value="${v}" checked><span><b>Facebook Page ${v}</b><small>Added by you</small></span></label>`); } }
});
let qTimer = 0;
document.addEventListener('input', e => { if (e.target.dataset?.biSet === 'q') { clearTimeout(qTimer); const v = e.target.value; qTimer = setTimeout(() => { setState({q:v.trim()}); const pos = e.target.selectionStart; rerender(); const el = document.querySelector('[data-bi-set="q"]'); if (el) { el.focus(); el.setSelectionRange(pos, pos); } }, 250); } });
document.addEventListener('keydown', e => { if (e.key === 'Escape' && document.querySelector('.bi-menu')) { document.querySelector('.bi-menu').remove(); } });
addEventListener('adsnoop:workspace-updated', () => { built = {}; version++; if (pendingRender) return; refreshSaveButtons(); if (W()?.view() && ['competitors', 'saved'].includes(W().view()) || readState().tab === 'saved') softRender(); });
addEventListener('adsnoop:brand-changed', () => { built = {}; gridItems = []; if ($('bi-detail')?.open) $('bi-detail').close(); });
document.addEventListener('visibilitychange', () => { if (document.hidden) stopVideos(); else if (pendingRender) softRender(); });
addEventListener('pageshow', () => { if (pendingRender) softRender(); });
const dlgObserver = new MutationObserver(() => { if (pendingRender && !document.querySelector('dialog[open]')) softRender(); });
dlgObserver.observe(document.body, {subtree:true, attributes:true, attributeFilter:['open']});

function route() {
  const s = readState(), key = W().view() + '|' + stateKey();
  if (key === renderedKey) {
    if (s.item && findItem(s.item)) { if (current?.key !== s.item) openDetail(s.item, currentList.length ? currentList : gridItems, false); }
    else if ($('bi-detail')?.open) { detailPushed = false; $('bi-detail').close(); }
    return;
  }
  rerender();
}
window.adsnoopIntel = {render, route, _test: {scoreAccount, themesOf, parseInput, similarity, tierOf, sources}};
// personal-workspace.js may have rendered a placeholder before this loaded.
if (W()?.view && ['home', 'feed', 'competitors', 'saved', 'insights'].includes(W().view()) && W().project()) { const m = document.getElementById('pw-main'); if (m) render(m, W().view()); }
})();
