(() => {
  const paid = {meta:'intel', ads:'discover', creative:'intel', messaging:'insights', history:'history', saved:'saved'};
  const paidPath = {discover:'/ads', intel:'', insights:'/messaging', history:'/history', saved:'/saved'};
  const commerce = new Map([
    ['products', 'Products'], ['shops', 'Shops and sellers'],
    ['creators', 'Creators and affiliates'], ['videos', 'Shoppable videos'], ['trends', 'Trends'], ['briefs', 'Creative briefs']
  ]);
  const labels = {home:'Home', 'paid-media':'Paid Media', 'google-ads':'Google Ads', 'organic-social':'Organic Social', 'tiktok-shop':'TikTok Shop', 'my-competitors':'My Competitors'};
  function read(path = location.pathname) {
    const [first, brand, platform, subsection] = path.split('/').slice(1);
    const area = first === 'tracker' ? 'my-competitors' : Object.hasOwn(labels, first) ? first : 'home';
    const id = /^(?:[a-z0-9-]+-)?(\d{1,30})$/.exec(brand || '')?.[1] || '';
    const view = area === 'paid-media' ? (Object.hasOwn(paid, subsection || platform) ? paid[subsection || platform] : 'discover')
      : area === 'organic-social' && id ? 'organic'
      : area === 'my-competitors' ? 'tracker' : 'discover';
    return {area, id, view, platform: area === 'paid-media' ? 'meta' : area === 'google-ads' ? 'google' : area === 'organic-social' ? platform || 'instagram' : area === 'tiktok-shop' ? 'tiktok_shop' : undefined,
      subsection: area === 'tiktok-shop' ? (commerce.has(brand) ? brand : 'overview') : area === 'my-competitors' ? brand || 'overview' : (subsection || (view === 'intel' ? 'overview' : view === 'discover' && id ? 'ads' : view === 'saved' ? 'saved' : 'overview'))};
  }
  function brandPath(area, identity, view) {
    if (!identity?.id) return area === 'paid-media' && view === 'saved' ? '/paid-media/saved' : '/' + area;
    const slug = identity.name.toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'').slice(0,80).replace(/-$/,'');
    const key = slug ? slug + '-' + identity.id : identity.id;
    return '/' + area + '/' + key + (area === 'paid-media' ? '/meta' + (paidPath[view] ?? '/ads') : '/instagram');
  }
  let analyticsReady = false;
  let lastPath = '';
  let previousLocation = '';
  let previousArea = '';
  let lastBrandTab = '';
  function emit(name, parameters = {}) {
    window.dispatchEvent(new CustomEvent('adsnoop:analytics', {detail:{name, parameters}}));
    if (location.hostname !== 'adsnoop.co.uk' || !analyticsReady || name === 'page_view') return;
    try { if (localStorage.getItem('adsnoop-analytics-choice') !== 'allow') return; } catch { return; }
    window.dataLayer ||= [];
    (function(){window.dataLayer.push(arguments);})('event', name, parameters);
  }
  function referrerOrigin() {
    try { return new URL(document.referrer).origin; } catch { return ''; }
  }
  function measure(force = false) {
    const route = read();
    if (route.area === 'home' && location.pathname !== '/') return;
    const pathname = location.pathname;
    if (!force && lastPath === pathname) return;
    lastPath = pathname;
    const pageLabels = {'paid-media':'Paid Media Intelligence for Meta Ads', 'organic-social':'Organic Social Intelligence for Instagram'};
    const label = route.area === 'home' ? 'Meta Ads Competitor Analysis Tool' : !route.id && pageLabels[route.area] || labels[route.area];
    const subsection = route.subsection.replaceAll('-', ' ');
    const title = label + (subsection === 'overview' ? '' : ' · ' + subsection) + ' | AdSnoop';
    document.title = title;
    const canonical = document.querySelector('link[rel="canonical"]');
    if (canonical) canonical.href = 'https://adsnoop.co.uk' + (route.area === 'home' ? '/' : '/' + route.area);
    const pageLocation = location.origin + (route.id
      ? '/' + route.area + '/brand/' + route.platform + (route.subsection === 'overview' ? '' : '/' + route.subsection)
      : route.area === 'tiktok-shop' && route.subsection !== 'overview' ? '/tiktok-shop/' + route.subsection : pathname);
    const context = {intelligence_area:route.area.replaceAll('-','_'), platform:route.platform, subsection:route.subsection};
    emit('page_view', {page_location:pageLocation, page_title:title, page_referrer:previousLocation || referrerOrigin()});
    emit('intelligence_section_view', context);
    if (previousArea && previousArea !== route.area && [previousArea,route.area].every(area => ['paid-media','organic-social'].includes(area))) {
      emit('platform_switch', {...context, previous_section:previousArea.replaceAll('-','_'), destination_section:context.intelligence_area});
    }
    // One brand_tab_view per arrival at a brand's Paid Ads or Organic Instagram
    // view: direct landings, tab switches and back/forward all count; moving
    // between sections inside the same view does not. brand_id is the public
    // Facebook Page ID that every brand URL already carries.
    const tab = route.id && {'paid-media':'paid_ads', 'organic-social':'organic_instagram'}[route.area];
    const tabKey = tab ? tab + ':' + route.id : '';
    if (tab && tabKey !== lastBrandTab) emit('brand_tab_view', {tab, brand_id: route.id});
    lastBrandTab = tabKey;
    previousLocation = pageLocation;
    previousArea = route.area;
  }
  function refreshNav() {
    const {area} = read();
    document.body.dataset.workspace = area;
    for (const link of document.querySelectorAll('[data-workspace]')) {
      const current = link.dataset.workspace === area;
      link.classList.toggle('active', current);
      if (current) link.setAttribute('aria-current','page'); else link.removeAttribute('aria-current');
    }
    measure();
  }
  function renderCommerce() {
    const panel = document.getElementById('commerce-workspace');
    const {subsection} = read();
    panel.hidden = false;
    document.querySelector(".skip").href = "#commerce-workspace";
    if (panel.hasAttribute('data-commerce-paused')) {
      refreshNav();
      return;
    }
    for (const link of panel.querySelectorAll('[data-commerce]')) {
      if (link.dataset.commerce === subsection) link.setAttribute('aria-current','page'); else link.removeAttribute('aria-current');
    }
    refreshNav();
    window.adsnoopTikTokShop.render(subsection);
  }
  if (read().area === 'tiktok-shop') {
    addEventListener('popstate', renderCommerce);
    document.addEventListener('click', event => {
      const link = event.target.closest('a[data-commerce]');
      if (!link || event.button !== 0 || event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return;
      event.preventDefault();
      if (link.pathname === location.pathname) return;
      history.pushState(null, '', link.pathname);
      renderCommerce();
    });
  }
  window.adsnoopWorkspaces = {read, brandPath, emit, refreshNav, renderCommerce, consentGranted() {analyticsReady = true; previousLocation = ''; previousArea = ''; lastBrandTab = ''; measure(true);}};
})();
