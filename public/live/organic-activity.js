(() => {
  // Organic Instagram view for one advertiser. The Meta advertiser (Facebook
  // Page ID) and the Instagram account are separate records: a person's own
  // choice wins, then a trusted mapping, then the brand's official website link.
  // Name matches are only ever offered as suggestions to confirm.
  const feeds = new Map();
  const pending = new Map();
  const matches = new Map();
  let selectedSection = 'overview';
  let rangeDays = 30;
  const RANGES = [7, 30, 90];
  const DAY = 86400000;

  function readFeed(handle) {
    const hit = feeds.get(handle);
    if (hit && hit.expires > Date.now()) return Promise.resolve(hit.data);
    if (pending.has(handle)) return pending.get(handle);
    const job = fetch('/api/organic-activity?' + new URLSearchParams({handle}), {signal: AbortSignal.timeout(20000)})
      .then(async response => {
        const data = await response.json().catch(() => ({}));
        if (!response.ok) throw Object.assign(Error(data.error || 'Instagram posts could not be loaded.'), {status: response.status, reason: data.reason || ''});
        if (feeds.size >= 10) feeds.delete(feeds.keys().next().value);
        feeds.set(handle, {data, expires: Date.now() + 300000});
        return data;
      }, error => { throw Object.assign(error, {reason: 'unavailable'}); })
      .finally(() => pending.delete(handle));
    pending.set(handle, job);
    return job;
  }
  function readMatch(page, brand, website, category) {
    const key = [page, brand, website || '', category || ''].join('|');
    if (matches.has(key)) return matches.get(key);
    const job = fetch('/api/instagram-match?' + new URLSearchParams({page, name: brand, ...(website && {website}), ...(category && {category})}), {signal: AbortSignal.timeout(20000)})
      .then(response => response.ok ? response.json() : null).catch(() => null);
    if (matches.size >= 20) matches.delete(matches.keys().next().value);
    matches.set(key, job);
    job.then(value => { if (!value) matches.delete(key); });
    return job;
  }

  // A person's override is stored in this browser, keyed by their account (if
  // signed in) and the advertiser's Page ID, so it never changes the match for
  // anyone else.
  const storeKey = key => 'adsnoop-ig-account:' + key;
  function savedOverride(key, page, userId) {
    try {
      const raw = localStorage.getItem(storeKey(key));
      if (raw) {
        if (raw.startsWith('{')) { const value = JSON.parse(raw); if (value?.handle) return value; }
        else return {handle: raw};
      }
      if (!userId) {
        const legacy = JSON.parse(sessionStorage.getItem('adsnoop-instagram-confirmations') || '{}')[page];
        if (legacy) return {handle: legacy};
      }
    } catch {}
    return null;
  }
  function saveOverride(key, value) {
    try { localStorage.setItem(storeKey(key), JSON.stringify({...value, at: Date.now()})); } catch {}
  }
  function clearOverride(key) {
    try { localStorage.removeItem(storeKey(key)); } catch {}
  }

  function track(name, parameters = {}) {
    window.adsnoopWorkspaces.emit(name, {intelligence_area: 'organic_social', platform: 'instagram', subsection: selectedSection, ...parameters});
  }

  const format = {IMAGE: 'Image', VIDEO: 'Video', CAROUSEL_ALBUM: 'Carousel'};
  const fmtClass = {IMAGE: 'static', VIDEO: 'video', CAROUSEL_ALBUM: 'carousel'};
  const number = n => Number.isFinite(n) ? n.toLocaleString('en-GB') : 'Unavailable';
  const compact = n => Number.isFinite(n) ? new Intl.NumberFormat('en-GB', {notation: 'compact', maximumFractionDigits: 1}).format(n) : '–';
  const shortDate = d => new Date(d).toLocaleDateString('en-GB', {day: 'numeric', month: 'short', year: 'numeric'});
  const https = value => typeof value === 'string' && /^https:\/\//i.test(value);
  const reducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  function node(tag, text, className) {
    const el = document.createElement(tag);
    if (text != null) el.textContent = text;
    if (className) el.className = className;
    return el;
  }
  function external(label, url, className) {
    const link = node('a', label, className);
    link.href = url; link.target = '_blank'; link.rel = 'noopener noreferrer';
    return link;
  }
  const profileUrl = handle => 'https://www.instagram.com/' + encodeURIComponent(handle) + '/';

  // Accepts @handle, handle or an instagram.com profile link.
  function parseHandle(value) {
    let text = String(value || '').trim();
    if (/instagram\.com/i.test(text)) {
      try {
        const url = new URL(/^https?:/i.test(text) ? text : 'https://' + text);
        if (!/(^|\.)instagram\.com$/i.test(url.hostname)) return '';
        const first = url.pathname.split('/').filter(Boolean)[0] || '';
        if (['p', 'reel', 'reels', 'stories', 'explore', 'tv', 'accounts'].includes(first.toLowerCase())) return '';
        text = first;
      } catch { return ''; }
    }
    text = text.replace(/^@/, '').toLowerCase();
    return /^[a-z0-9._]{1,30}$/.test(text) ? text : '';
  }

  function scopeLabel(item) {
    if (item?.scope === 'regional') return 'Regional' + (item.region ? ' · ' + item.region : '');
    if (item?.scope === 'global') return 'Global';
    return '';
  }

  const slidesOf = post => Array.isArray(post.children?.data) ? post.children.data.filter(slide => https(slide.media_url) || https(slide.thumbnail_url)) : [];
  // Carousel cover, video poster or image: one still per post for the grid.
  const coverOf = post => {
    if (post.media_type === 'VIDEO') return https(post.thumbnail_url) ? post.thumbnail_url : '';
    if (https(post.media_url)) return post.media_url;
    const first = slidesOf(post)[0];
    return first ? (first.media_type === 'VIDEO' ? first.thumbnail_url : first.media_url) || '' : '';
  };
  function badge(post) {
    return node('span', format[post.media_type] || 'Post', 'fmtbadge fmt-' + (fmtClass[post.media_type] || 'static'));
  }

  // Videos in the grid play muted and inline while they are on screen, unless
  // the visitor prefers reduced motion. Anything that cannot play falls back to
  // its poster and the link to the original post.
  let videoObserver;
  function watchVideo(video) {
    if (reducedMotion() || !('IntersectionObserver' in window)) return;
    videoObserver ||= new IntersectionObserver(entries => {
      for (const entry of entries) {
        const el = entry.target;
        if (entry.isIntersecting && entry.intersectionRatio >= .5) {
          if (!el.src && el.dataset.src) el.src = el.dataset.src;
          el.play().catch(() => {});
        } else el.pause();
      }
    }, {threshold: [0, .5]});
    videoObserver.observe(video);
  }
  function postTile(post, open) {
    const card = node('article', null, 'oa-card');
    const visual = node('div', null, 'oa-visual');
    const cover = coverOf(post);
    const fallback = () => {
      visual.querySelector('video')?.remove();
      if (!visual.querySelector('img') && cover) {
        const image = node('img'); image.src = cover; image.alt = ''; image.referrerPolicy = 'no-referrer';
        image.onerror = () => image.remove(); visual.prepend(image);
      } else if (!cover) visual.prepend(node('span', 'Preview unavailable'));
    };
    if (post.media_type === 'VIDEO' && https(post.media_url)) {
      const video = node('video');
      video.muted = true; video.defaultMuted = true; video.loop = true; video.playsInline = true; video.preload = 'none';
      video.setAttribute('muted', ''); video.setAttribute('playsinline', '');
      video.dataset.src = post.media_url;
      if (cover) video.poster = cover;
      video.setAttribute('aria-hidden', 'true'); video.tabIndex = -1;
      video.onerror = fallback;
      visual.append(video);
      if (reducedMotion()) { const play = node('span', '▶', 'oa-play'); play.setAttribute('aria-hidden', 'true'); visual.append(play); }
      else { const live = node('span', 'Muted', 'oa-muted'); live.setAttribute('aria-hidden', 'true'); visual.append(live); }
      watchVideo(video);
    } else if (cover) {
      const image = node('img'); image.src = cover; image.alt = ''; image.loading = 'lazy'; image.referrerPolicy = 'no-referrer';
      image.onerror = () => { image.remove(); visual.prepend(node('span', 'Preview unavailable')); };
      visual.append(image);
      // Instagram withholds some video files (for example reels with licensed
      // music): show the poster and point to the original post.
      if (post.media_type === 'VIDEO') { const play = node('span', '▶', 'oa-play'); play.setAttribute('aria-hidden', 'true'); visual.append(play); visual.append(node('span', 'Plays on Instagram', 'oa-muted')); }
    } else visual.append(node('span', 'Preview unavailable'));
    visual.append(badge(post));
    const slides = slidesOf(post).length;
    if (post.media_type === 'CAROUSEL_ALBUM' && slides > 1) {
      const count = node('span', '1/' + slides, 'oa-count'); count.setAttribute('aria-label', slides + ' slides'); visual.append(count);
    }
    const body = node('div', null, 'oa-body');
    const meta = node('div', null, 'admeta');
    const when = node('time', shortDate(post.timestamp)); when.dateTime = post.timestamp;
    meta.append(when);
    if (https(post.permalink)) {
      const link = external('Instagram ↗', post.permalink, 'oa-permalink');
      link.setAttribute('aria-label', 'Open this post on Instagram');
      link.onclick = () => track('organic_post_view', {entity_type: 'post'});
      meta.append(link);
    }
    const caption = node('p', post.caption || 'No caption.', 'adcopy oa-caption');
    const stats = node('div', null, 'metadata oa-stats');
    const likes = node('span', '♥ ' + compact(post.like_count)); likes.title = number(post.like_count) + ' likes';
    const comments = node('span', '💬 ' + compact(post.comments_count)); comments.title = number(post.comments_count) + ' comments';
    if (!Number.isFinite(post.like_count)) likes.title = 'Likes hidden or unavailable';
    if (!Number.isFinite(post.comments_count)) comments.title = 'Comments unavailable';
    stats.append(likes, comments);
    const view = node('button', 'View post', 'linkbutton'); view.type = 'button';
    view.setAttribute('aria-label', 'View ' + (format[post.media_type] || 'post').toLowerCase() + ' from ' + shortDate(post.timestamp));
    view.onclick = open;
    stats.append(view);
    body.append(meta, caption, stats);
    card.append(visual, body);
    card.onclick = event => { if (!event.target.closest('a,button')) open(); };
    return card;
  }

  // https://www.instagram.com/reel/ABC/ -> https://www.instagram.com/reel/ABC/embed/
  function embedUrl(permalink) {
    try {
      const url = new URL(permalink);
      if (url.protocol !== 'https:' || !/(^|\.)instagram\.com$/.test(url.hostname)) return '';
      const match = url.pathname.match(/^\/(p|reel|tv)\/([A-Za-z0-9_-]+)/);
      return match ? 'https://www.instagram.com/' + match[1] + '/' + match[2] + '/embed/' : '';
    } catch { return ''; }
  }
  let viewer;
  function openViewer(post) {
    viewer?.remove();
    viewer = node('dialog', null, 'oa-viewer');
    viewer.setAttribute('aria-label', (format[post.media_type] || 'Post') + ' from ' + shortDate(post.timestamp));
    const stage = node('div', null, 'oa-stage');
    const items = post.media_type === 'CAROUSEL_ALBUM' && slidesOf(post).length ? slidesOf(post) : [post];
    const track_ = node('div', null, 'oa-track'); track_.tabIndex = 0;
    track_.setAttribute('aria-label', items.length > 1 ? 'Carousel slides. Swipe or use the arrow keys.' : 'Post media');
    items.forEach((item, index) => {
      const slide = node('div', null, 'oa-slide');
      if (items.length > 1) { slide.setAttribute('role', 'group'); slide.setAttribute('aria-label', 'Slide ' + (index + 1) + ' of ' + items.length); }
      const still = () => {
        const src = item.media_type === 'VIDEO' ? item.thumbnail_url : (https(item.media_url) ? item.media_url : coverOf(item));
        if (https(src)) { const image = node('img'); image.src = src; image.alt = index ? '' : 'Post media'; image.referrerPolicy = 'no-referrer'; slide.append(image); }
        else slide.append(node('span', 'Preview unavailable'));
      };
      if (item.media_type === 'VIDEO' && https(item.media_url)) {
        const video = node('video'); video.src = item.media_url; video.controls = true; video.playsInline = true; video.preload = 'metadata';
        video.muted = true; video.loop = true;
        if (https(item.thumbnail_url)) video.poster = item.thumbnail_url;
        if (index === 0 && !reducedMotion()) video.autoplay = true;
        video.onerror = () => { video.remove(); still(); slide.append(node('small', 'This video can only be played on Instagram.')); };
        slide.append(video);
      } else if (item.media_type === 'VIDEO' && embedUrl(post.permalink) && items.length === 1) {
        // Instagram leaves out the video file for many reels (often ones with
        // licensed music). Its own embed plays them here instead of sending
        // people away to Instagram.
        const frame = node('iframe', null, 'oa-embed');
        frame.src = embedUrl(post.permalink); frame.title = 'Instagram video player';
        frame.loading = 'eager'; frame.allow = 'autoplay; encrypted-media; picture-in-picture; fullscreen'; frame.setAttribute('allowfullscreen', '');
        frame.referrerPolicy = 'strict-origin-when-cross-origin';
        slide.classList.add('oa-slide-embed'); slide.append(frame);
      } else {
        still();
        if (item.media_type === 'VIDEO') slide.append(node('small', 'This video can only be played on Instagram.'));
      }
      track_.append(slide);
    });
    stage.append(track_);
    let current = 0;
    const dots = node('div', null, 'oa-dots');
    const go = index => { current = Math.max(0, Math.min(items.length - 1, index)); track_.scrollTo({left: current * track_.clientWidth, behavior: 'smooth'}); };
    if (items.length > 1) {
      const prev = node('button', '‹', 'oa-nav oa-prev'), next = node('button', '›', 'oa-nav oa-next');
      prev.type = next.type = 'button';
      prev.setAttribute('aria-label', 'Previous slide'); next.setAttribute('aria-label', 'Next slide');
      prev.onclick = () => go(current - 1); next.onclick = () => go(current + 1);
      items.forEach(() => dots.append(node('span')));
      const sync = () => {
        current = Math.round(track_.scrollLeft / Math.max(1, track_.clientWidth));
        [...dots.children].forEach((dot, index) => dot.classList.toggle('on', index === current));
        prev.disabled = current === 0; next.disabled = current === items.length - 1;
        [...track_.children].forEach((slide, index) => {
          const video = slide.querySelector('video');
          if (!video) return;
          if (index === current && !reducedMotion()) video.play().catch(() => {}); else video.pause();
        });
      };
      track_.onscroll = () => { clearTimeout(track_.settle); track_.settle = setTimeout(sync, 80); };
      track_.onkeydown = event => {
        if (event.key === 'ArrowRight') { event.preventDefault(); go(current + 1); }
        if (event.key === 'ArrowLeft') { event.preventDefault(); go(current - 1); }
      };
      stage.append(prev, next, dots); sync();
    }
    const side = node('div', null, 'oa-side');
    const head = node('div', null, 'modalhead');
    const title = node('div');
    title.append(node('p', (format[post.media_type] || 'Post') + (items.length > 1 ? ' · ' + items.length + ' slides' : ''), 'eyebrow'), node('h2', shortDate(post.timestamp)));
    const close = node('button', '×', 'close'); close.type = 'button'; close.setAttribute('aria-label', 'Close post');
    close.onclick = () => viewer.close();
    head.append(title, close);
    side.append(head, node('div', post.caption || 'No caption.', 'modalquote adtext oa-full-caption'));
    for (const [label, value] of [['Likes', number(post.like_count)], ['Comments', number(post.comments_count)], ['Posted', new Date(post.timestamp).toLocaleString('en-GB', {dateStyle: 'long', timeStyle: 'short'})]]) {
      const row = node('div', null, 'modal-row'); row.append(node('span', label), node('strong', value)); side.append(row);
    }
    side.append(node('p', 'Likes and comments are the counts Instagram shows publicly. Some accounts hide like counts. The post may also have been promoted.', 'notice'));
    if (https(post.permalink)) {
      const actions = node('div', null, 'modal-acts');
      const link = external('View on Instagram ↗', post.permalink, 'ghost');
      link.onclick = () => track('organic_post_view', {entity_type: 'post'});
      actions.append(link); side.append(actions);
    }
    viewer.append(stage, side);
    viewer.onclick = event => { if (event.target === viewer) viewer.close(); };
    viewer.onclose = () => { for (const video of viewer.querySelectorAll('video')) video.pause(); viewer.remove(); };
    document.body.append(viewer);
    viewer.showModal();
    close.focus();
    // Start the first video once the viewer is on screen; some browsers ignore
    // the autoplay attribute on media added inside a dialog.
    const first = track_.querySelector('.oa-slide video');
    if (first && !reducedMotion()) first.play().catch(() => {});
    track('organic_post_open', {entity_type: 'post'});
  }

  // Summary over the posts fetched for the selected period.
  function summarise(data, days) {
    const now = Date.now();
    const start = now - days * DAY;
    const posts = (Array.isArray(data.posts) ? data.posts : []).filter(post => Number.isFinite(Date.parse(post.timestamp)))
      .sort((a, b) => Date.parse(b.timestamp) - Date.parse(a.timestamp));
    const oldest = posts.length ? Date.parse(posts.at(-1).timestamp) : now;
    const limited = data.hasMore || posts.length >= (data.limit || 30);
    const partial = limited && oldest > start;
    const inRange = posts.filter(post => Date.parse(post.timestamp) >= start);
    const coveredDays = partial ? Math.max(1, (now - oldest) / DAY) : days;
    const mix = Object.keys(format).map(type => ({type, count: inRange.filter(post => post.media_type === type).length}));
    const other = inRange.length - mix.reduce((sum, item) => sum + item.count, 0);
    if (other) mix.push({type: 'OTHER', count: other});
    const average = field => {
      const values = inRange.map(post => post[field]).filter(Number.isFinite);
      return {value: values.length ? values.reduce((a, b) => a + b, 0) / values.length : NaN, missing: inRange.length - values.length};
    };
    return {posts, inRange, start, oldest, partial, perWeek: inRange.length * 7 / coveredDays, mix, likes: average('like_count'), comments: average('comments_count'), latest: posts[0]};
  }

  function statCard(value, label, note) {
    const card = node('div', null, 'oa-stat');
    card.append(node('b', value), node('span', label));
    if (note) card.append(node('small', note));
    return card;
  }

  window.renderOrganicActivity = (panel, brand, page, website, officialHandle, section, userId = '', category = '') => {
    selectedSection = section;
    const accountKey = JSON.stringify([userId, page]);
    const watched = window.adsnoopPrivate?.watchFor?.(userId,page);
    const watchedHandle = watched?.instagram || '';
    if(watched?.name) brand=watched.name;
    const key = [accountKey, brand, website, officialHandle, section, watchedHandle].join('|');
    if (panel.dataset.brand === key && panel.childElementCount) return;
    panel.dataset.brand = key;
    panel.replaceChildren();
    const alive = () => panel.dataset.brand === key;

    // Profile bar: who we matched, why, and a visible way to change it.
    const bar = node('div', null, 'oa-match');
    const identity = node('div', null, 'oa-match-id');
    const changeButton = node('button', 'Change profile', 'filter oa-change-btn'); changeButton.type = 'button';
    changeButton.setAttribute('aria-expanded', 'false'); changeButton.setAttribute('aria-controls', 'oa-change');
    bar.append(identity, changeButton);

    const change = node('div', null, 'oa-change'); change.id = 'oa-change'; change.hidden = true;
    const form = node('form');
    const label = node('label', 'Instagram @handle or profile link');
    const input = node('input'); input.name = 'instagram'; input.placeholder = '@brand or instagram.com/brand'; input.maxLength = 200;
    input.autocomplete = 'off'; input.spellcheck = false; input.setAttribute('autocapitalize', 'none');
    label.htmlFor = input.id = 'oa-handle-input';
    const submit = node('button', 'Use this profile', 'pill'); submit.type = 'submit';
    const formRow = node('div', null, 'oa-form-row'); formRow.append(input, submit);
    form.append(label, formRow);
    const suggestionsBox = node('div', null, 'oa-suggestions');
    // Examples of what can be entered, plus free ways to find the handle.
    const slug = brand.toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/&/g, ' ').trim().split(/[^a-z0-9]+/).filter(Boolean);
    const guess = slug.slice(0, 3).join('_') || 'brand';
    input.placeholder = 'e.g. @' + guess + ' or instagram.com/' + guess;
    const examples = node('p', null, 'oa-help oa-examples');
    examples.append(node('span', 'You can enter '), node('strong', '@' + guess), node('span', ', ' + guess + ' or a link like '), node('strong', 'instagram.com/' + guess), node('span', '. Not sure? '),
      external('Search Instagram for ' + brand + ' ↗', 'https://www.instagram.com/explore/search/keyword/?' + new URLSearchParams({q: brand})), node('span', ' or '),
      external('search the web ↗', 'https://www.google.com/search?' + new URLSearchParams({q: brand + ' instagram'})), node('span', ', then paste the profile link here.'));
    const help = node('p', 'Only public Instagram business and creator profiles can be shown. Your choice is saved in this browser for ' + brand + '.', 'oa-help');
    const reset = node('button', 'Reset to AdSnoop’s match', 'linkbutton'); reset.type = 'button'; reset.hidden = true;
    change.append(form, examples, suggestionsBox, help, reset);

    const status = node('div', null, 'oa-status'); status.setAttribute('role', 'status');
    const results = node('div', null, 'oa-results');
    panel.append(bar, status, change, results);

    const setChange = open => {
      change.hidden = !open;
      changeButton.setAttribute('aria-expanded', String(open));
      changeButton.textContent = open ? 'Close' : 'Change profile';
    };
    changeButton.onclick = () => { setChange(change.hidden); if (!change.hidden) input.focus(); };

    let baseSuggestions = null; // suggestions to restore when the search box is cleared
    let match = null;          // trusted match from the server, if any
    let active = null;         // {handle, igId, source, scope, region, evidence}
    let override = savedOverride(accountKey, page, userId) || (watchedHandle ? {handle:watchedHandle,workspace:true} : null);

    function showIdentity(profile) {
      identity.replaceChildren();
      if (!active) {
        identity.append(node('strong', 'No Instagram profile matched yet'));
        changeButton.textContent = change.hidden ? 'Add profile' : 'Close';
        return;
      }
      if (profile && https(profile.profile_picture_url)) {
        const avatar = node('img'); avatar.src = profile.profile_picture_url; avatar.alt = ''; avatar.referrerPolicy = 'no-referrer';
        avatar.onerror = () => avatar.remove(); identity.append(avatar);
      }
      const text = node('div');
      const line = node('div', null, 'oa-handle-line');
      line.append(external('@' + active.handle + ' ↗', profileUrl(active.handle), 'oa-handle'));
      const scope = scopeLabel(active);
      if (active.scope === 'regional') line.append(node('span', scope, 'oa-tag oa-tag-region'));
      const source = {workspace:'Saved in your workspace',user: 'Chosen by you', curated: 'Confirmed match', website: 'Linked from the brand’s website', instagram: 'Profile links to the brand’s website', page: 'Linked to their Facebook Page', suggestion: 'Suggested match'}[active.source] || '';
      if (source) line.append(node('span', source, 'oa-tag' + (active.source === 'user' ? ' oa-tag-user' : '')));
      text.append(line);
      if (profile) text.append(node('small', (profile.name || profile.username) + ' · ' + number(profile.followers_count) + ' followers · ' + number(profile.media_count) + ' posts'));
      else if (active.evidence) text.append(node('small', active.evidence));
      identity.append(text);
      if (change.hidden) changeButton.textContent = 'Change profile';
    }

    function renderSuggestions(list, heading) {
      if (heading !== 'Matching Instagram profiles') baseSuggestions = {list, heading};
      suggestionsBox.replaceChildren();
      const items = (list || []).filter(item => item.handle !== active?.handle);
      if (!items.length) return;
      suggestionsBox.append(node('p', heading || 'Possible profiles. Choose the right one.', 'oa-suggest-head'));
      const grid = node('div', null, 'oa-suggest-grid');
      for (const item of items) {
        const button = node('button', null, 'oa-suggest'); button.type = 'button';
        if (https(item.picture)) { const img = node('img'); img.src = item.picture; img.alt = ''; img.referrerPolicy = 'no-referrer'; img.onerror = () => img.remove(); button.append(img); }
        const text = node('span');
        text.append(node('strong', '@' + item.handle));
        const detail = [item.name, Number.isFinite(item.followers) ? compact(item.followers) + ' followers' : ''].filter(Boolean).join(' · ');
        if (detail) text.append(node('small', detail));
        button.append(text);
        const scope = scopeLabel(item);
        const tags = node('span', null, 'oa-tags');
        if (scope) tags.append(node('span', scope, 'oa-tag' + (item.scope === 'regional' ? ' oa-tag-region' : '')));
        if (item.linksSite) tags.append(node('span', 'Links to their website', 'oa-tag oa-tag-user'));
        else if (item.onSite) tags.append(node('span', 'On their website', 'oa-tag oa-tag-user'));
        else if (item.found) tags.append(node('span', 'Found in web search', 'oa-tag oa-tag-user'));
        if (item.nameMatches === false && !item.linksSite && !item.onSite && !item.found) tags.append(node('span', 'Different name', 'oa-tag oa-tag-warn'));
        if (tags.childElementCount) button.append(tags);
        button.setAttribute('aria-label', 'Use @' + item.handle + (scope ? ', ' + scope.replace(' · ', ' ') + ' profile' : ''));
        button.onclick = () => choose({handle: item.handle, igId: item.igId, scope: item.scope, region: item.region}, 'suggestion');
        grid.append(button);
      }
      suggestionsBox.append(grid);
    }

    function choose(value, method) {
      override = {handle: value.handle, ...(value.igId && {igId: value.igId})};
      saveOverride(accountKey, override);
      active = {...value, source: 'user'};
      reset.hidden = !match?.confirmed;
      setChange(false);
      track('brand_match_confirmed', {match_method: method, match_confidence_band: 'user_confirmed'});
      void load();
    }
    form.onsubmit = event => {
      event.preventDefault();
      const handle = parseHandle(input.value);
      if (!handle) { status.textContent = 'Enter an Instagram @handle or a link to an Instagram profile.'; input.focus(); return; }
      choose({handle, ...scopeOfLocal(handle)}, /instagram\.com/i.test(input.value) ? 'profile_url' : 'manual_entry');
    };
    // Type-ahead: as the person types, show matching public profiles to pick from.
    let typeTimer = 0, typeJob = null;
    input.addEventListener('input', () => {
      clearTimeout(typeTimer); typeJob?.abort();
      const text = input.value.trim();
      if (/instagram\.com/i.test(text) || text.replace(/^@/, '').length < 2) {
        if (baseSuggestions) renderSuggestions(baseSuggestions.list, baseSuggestions.heading); else suggestionsBox.replaceChildren();
        return;
      }
      typeTimer = setTimeout(async () => {
        const controller = typeJob = new AbortController();
        suggestionsBox.replaceChildren(node('p', 'Searching Instagram for “' + text + '”…', 'oa-suggest-head'));
        try {
          const response = await fetch('/api/instagram-search?' + new URLSearchParams({q: text, name: brand}), {signal: controller.signal});
          const data = await response.json();
          if (controller.signal.aborted || !alive()) return;
          if (data.results?.length) renderSuggestions(data.results, 'Matching Instagram profiles');
          else suggestionsBox.replaceChildren(node('p', data.connection ? 'Instagram search is busy right now. You can still enter the exact @handle.' : 'No public business or creator profile found for “' + text + '”. Check the spelling, or paste their profile link.', 'oa-suggest-head'));
          track('instagram_profile_search', {results: data.results?.length || 0});
        } catch (error) {
          if (!controller.signal.aborted && alive()) suggestionsBox.replaceChildren(node('p', 'Couldn’t search Instagram just now. You can still enter the exact @handle.', 'oa-suggest-head'));
        }
      }, 700);
    });
    reset.onclick = () => {
      clearOverride(accountKey); override = null;
      active = match?.confirmed ? {...match.confirmed} : null;
      reset.hidden = true; setChange(false);
      if (active) void load(); else showUnmatched();
    };

    // Regional label for a handle the person typed, using the brand's base name.
    function scopeOfLocal(handle) {
      const base = brand.trim().replace(/\.(?:co\.uk|org\.uk|com|co|uk|net|org|ie|io|shop|store|eu)$/i, '').replaceAll('&', ' and ').normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase()
        .replace(/\b(uk|gb|ireland|london|europe|usa|us)\b/g, '').replace(/[^a-z0-9]/g, '');
      const flat = handle.replace(/[._]/g, '');
      if (!base || !flat.startsWith(base)) return {};
      const rest = flat.slice(base.length);
      const regions = {uk: 'UK', gb: 'UK', london: 'London', ireland: 'Ireland', ie: 'Ireland', us: 'US', usa: 'US', eu: 'Europe', europe: 'Europe', fr: 'France', de: 'Germany', es: 'Spain', it: 'Italy', au: 'Australia', ca: 'Canada'};
      if (!rest || ['official', 'global'].includes(rest)) return {scope: 'global'};
      return regions[rest] ? {scope: 'regional', region: regions[rest]} : {};
    }

    function showUnmatched() {
      results.replaceChildren();
      showIdentity();
      const suggestions = match?.suggestions || [];
      status.replaceChildren();
      if (suggestions.length) {
        status.append(node('p', 'We couldn’t confirm the Instagram profile for ' + brand + '. These existing profiles might be theirs: choose the right one, or enter their @handle.'));
        renderSuggestions(suggestions, 'Possible Instagram profiles for ' + brand);
      } else if (match?.connection && ['renewal', 'permission', 'setup'].includes(match.connection)) {
        status.append(unavailableNotice());
      } else {
        status.append(node('p', 'We couldn’t match an Instagram profile to ' + brand + '. If you know it, enter their @handle or profile link.'));
      }
      setChange(true);
      track('brand_match_failed', {match_method: 'automatic'});
    }

    function unavailableNotice() {
      const box = node('div', null, 'oa-notice');
      box.append(node('strong', 'Instagram posts are temporarily unavailable'), node('p', 'We’re restoring the connection. Paid Ads for ' + brand + ' are unaffected. Please check back later.'));
      return box;
    }

    async function load() {
      if (!active) return showUnmatched();
      showIdentity();
      if (!override) renderSuggestions(match?.suggestions, active.scope === 'regional' ? 'Other profiles for ' + brand + '. The global profile is not replaced automatically.' : 'Other possible profiles');
      status.replaceChildren(node('p', 'Loading Instagram posts…'));
      results.replaceChildren();
      submit.disabled = true;
      const handle = active.handle;
      try {
        const data = await readFeed(handle);
        if (!alive() || active?.handle !== handle) return;
        status.replaceChildren();
        const profile = data.profile || {};
        // Keep the stable account ID next to the handle; warn if the handle now
        // points at a different account than the one that was confirmed.
        const expected = active.igId;
        if (profile.id && active.source === 'user' && !override?.igId) { override = {...override, igId: profile.id}; saveOverride(accountKey, override); }
        if (expected && profile.id && expected !== profile.id) {
          status.append(node('p', '@' + handle + ' now belongs to a different Instagram account than the one confirmed. Check the profile before relying on these posts.', 'oa-warning'));
        }
        showIdentity(profile);
        renderFeed(data);
      } catch (error) {
        if (!alive() || active?.handle !== handle) return;
        status.replaceChildren();
        if (['renewal', 'permission', 'setup'].includes(error.reason)) {
          status.append(unavailableNotice());
          track('feature_unavailable', {match_method: active.source});
        } else if (error.reason === 'unsupported' || error.status === 404) {
          status.append(node('p', '@' + handle + ' isn’t available. Instagram only shares posts from public business and creator profiles, so this one may be personal, private or misspelt. Choose another profile.'));
          setChange(true);
          track('brand_match_failed', {match_method: active.source});
        } else {
          const retry = node('button', 'Try again', 'linkbutton'); retry.type = 'button';
          retry.onclick = () => { feeds.delete(handle); void load(); };
          const p = node('p', (error.message || 'Instagram posts could not be loaded.') + ' ');
          p.append(retry); status.append(p);
          track('feature_unavailable', {match_method: active.source});
        }
      } finally { submit.disabled = false; }
    }

    function renderFeed(data) {
      results.replaceChildren();
      const controls = node('div', null, 'oa-range');
      const rangeLabel = node('span', 'Period', 'oa-range-label'); rangeLabel.id = 'oa-range-label';
      const chips = node('div', null, 'filters'); chips.setAttribute('role', 'group'); chips.setAttribute('aria-labelledby', 'oa-range-label');
      for (const days of RANGES) {
        const chip = node('button', 'Last ' + days + ' days', 'filter' + (days === rangeDays ? ' active' : '')); chip.type = 'button';
        chip.setAttribute('aria-pressed', String(days === rangeDays));
        chip.onclick = () => { if (rangeDays === days) return; rangeDays = days; track('filter_applied', {filter_type: 'date_range'}); renderFeed(data); results.querySelector('.oa-range .active')?.focus(); };
        chips.append(chip);
      }
      controls.append(rangeLabel, chips);
      results.append(controls);

      const s = summarise(data, rangeDays);
      const fromDate = shortDate(s.partial ? s.oldest : s.start), toDate = shortDate(Date.now());
      const coverage = node('p', null, 'oa-coverage');
      coverage.append(node('strong', fromDate + ' – ' + toDate + '. '));
      coverage.append(document.createTextNode(s.partial
        ? 'Partial: Instagram returned the latest ' + s.posts.length + ' posts, which only reach back to ' + shortDate(s.oldest) + '. Earlier posts in this period aren’t included.'
        : 'Based on ' + s.inRange.length + ' post' + (s.inRange.length === 1 ? '' : 's') + ' published in the last ' + rangeDays + ' days.'));
      if (s.partial) coverage.classList.add('partial');
      results.append(coverage);

      if (!s.inRange.length) {
        const empty = node('div', null, 'empty');
        empty.append(node('h3', 'No posts in the last ' + rangeDays + ' days'));
        empty.append(node('p', s.latest ? 'Their most recent post was on ' + shortDate(s.latest.timestamp) + '.' : 'This profile has no public posts yet.'));
        const wider = RANGES.find(days => days > rangeDays);
        if (wider && s.latest) {
          const button = node('button', 'Show the last ' + wider + ' days', 'ghost'); button.type = 'button';
          button.onclick = () => { rangeDays = wider; renderFeed(data); };
          empty.append(button);
        }
        results.append(empty);
        return;
      }

      const stats = node('div', null, 'oa-stats-row');
      stats.append(statCard(String(s.inRange.length), 'posts', s.partial ? 'since ' + shortDate(s.oldest) : 'last ' + rangeDays + ' days'));
      stats.append(statCard(s.perWeek.toFixed(1), 'posts per week'));
      const likeNote = s.likes.missing ? (s.likes.missing === s.inRange.length ? 'hidden on every post' : 'hidden on ' + s.likes.missing + ' post' + (s.likes.missing === 1 ? '' : 's')) : 'public count';
      stats.append(statCard(Number.isFinite(s.likes.value) ? compact(Math.round(s.likes.value)) : 'Unavailable', 'avg likes per post', likeNote));
      stats.append(statCard(Number.isFinite(s.comments.value) ? compact(Math.round(s.comments.value)) : 'Unavailable', 'avg comments per post', s.comments.missing ? 'unavailable on ' + s.comments.missing : 'public count'));
      results.append(stats);

      const mixCard = node('div', null, 'oa-mix');
      mixCard.append(node('h3', 'Format mix'));
      const barEl = node('div', null, 'oa-mix-bar'); barEl.setAttribute('role', 'img');
      const legend = node('ul', null, 'oa-mix-legend');
      const parts = [];
      for (const {type, count} of s.mix) {
        if (!count) continue;
        const pct = Math.round(count / s.inRange.length * 100);
        const name = format[type] || 'Other';
        const seg = node('span', null, 'mix-' + (fmtClass[type] || 'other')); seg.style.flexGrow = String(count);
        barEl.append(seg);
        const li = node('li'); li.append(node('i', null, 'mix-' + (fmtClass[type] || 'other')), node('span', name + ' ' + pct + '%'), node('small', ' (' + count + ')'));
        legend.append(li);
        parts.push(name + ' ' + pct + '%');
      }
      barEl.setAttribute('aria-label', 'Format mix: ' + parts.join(', '));
      mixCard.append(barEl, legend);
      results.append(mixCard);

      const toolbar = node('div', null, 'toolbar oa-toolbar');
      const filters = node('div', null, 'filters'); filters.setAttribute('role', 'group'); filters.setAttribute('aria-label', 'Post format');
      let formatFilter = '';
      for (const [value, name] of [['', 'All posts'], ...Object.entries(format)]) {
        const count = value ? s.inRange.filter(post => post.media_type === value).length : s.inRange.length;
        if (value && !count) continue;
        const chip = node('button', name + ' · ' + count, 'filter' + (value === formatFilter ? ' active' : '')); chip.type = 'button';
        chip.setAttribute('aria-pressed', String(value === formatFilter)); chip.dataset.format = value;
        chip.onclick = () => {
          formatFilter = value;
          for (const other of filters.children) { const on = other.dataset.format === value; other.classList.toggle('active', on); other.setAttribute('aria-pressed', String(on)); }
          track('filter_applied', {filter_type: 'format'}); render();
        };
        filters.append(chip);
      }
      const sortLabel = node('label', 'Sort by ', 'sortwrap');
      const sort = node('select');
      sort.add(new Option('Newest', 'date'));
      sort.add(new Option('Most visible engagement', 'engagement'));
      if (selectedSection === 'engagement') sort.value = 'engagement';
      sortLabel.append(sort); toolbar.append(filters, sortLabel);
      const grid = node('div', null, 'organic-activity-grid');
      results.append(toolbar, grid, node('p', 'Likes and comments are public counts from Instagram. Posts may also have been promoted.', 'oa-help'));
      const engagement = post => [post.like_count, post.comments_count].some(Number.isFinite) ? (post.like_count || 0) + (post.comments_count || 0) : -1;
      function render() {
        const visible = s.inRange.filter(post => !formatFilter || formatFilter === post.media_type);
        visible.sort((a, b) => (sort.value === 'engagement' ? engagement(b) - engagement(a) : 0) || Date.parse(b.timestamp) - Date.parse(a.timestamp));
        grid.replaceChildren(...visible.map(post => postTile(post, () => openViewer(post))));
        if (!visible.length) grid.append(node('p', 'No posts to show.'));
      }
      sort.onchange = () => { track('filter_applied', {filter_type: 'sort'}); render(); };
      render();
    }

    async function resolve() {
      status.replaceChildren(node('p', 'Finding ' + brand + '’s Instagram profile…'));
      identity.replaceChildren(node('span', 'Instagram profile', 'oa-muted-text'));
      // A person's own choice loads straight away; the trusted match arrives
      // alongside it for the reset option and suggestions.
      if (override) { active = {...override, ...scopeOfLocal(override.handle), source: override.workspace ? 'workspace' : 'user'}; void load(); }
      match = await readMatch(page, brand, website, category);
      if (!alive()) return;
      if (!match) {
        // Match service unreachable: fall back to the website link advertiser search found.
        const handle = parseHandle(officialHandle);
        match = handle ? {confirmed: {handle, source: 'website', evidence: 'The brand’s official website links to @' + handle, ...scopeOfLocal(handle)}, suggestions: []} : {suggestions: []};
      } else if (!match.confirmed && parseHandle(officialHandle)) {
        const handle = parseHandle(officialHandle);
        match.confirmed = {handle, source: 'website', evidence: 'The brand’s official website links to @' + handle, ...scopeOfLocal(handle)};
      }
      reset.hidden = !(override && match.confirmed && match.confirmed.handle !== override.handle);
      if (override) {
        if (override.handle === match.confirmed?.handle) active.source = match.confirmed.source;
        showIdentity(feeds.get(active.handle)?.data?.profile);
        renderSuggestions(match.confirmed ? [match.confirmed, ...(match.suggestions || [])] : match.suggestions, 'Other possible profiles');
        return;
      }
      active = match.confirmed ? {...match.confirmed} : null;
      void load();
    }
    void resolve();
  };
})();
