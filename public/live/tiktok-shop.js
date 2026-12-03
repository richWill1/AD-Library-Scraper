(() => {
  if (location.pathname.split('/')[1] !== 'tiktok-shop') return;

  const storageKey = 'adsnoop-tiktok-shop-v1';
  const types = {shop:'Shop', product:'Product', creator:'Creator', video:'Video'};
  const sections = {products:'product', creators:'creator', videos:'video'};
  const awards = {
    url:'https://newsroom.tiktok.com/tiktok-shop-awards-2025?lang=en-GB',
    label:'TikTok Shop UK Awards · Dec 2025'
  };
  const shoppingReport = {
    url:'https://newsroom.tiktok.com/tiktok-shopping-report/?lang=en-GB',
    label:'TikTok UK Shopping Report · Jul 2025'
  };
  const productExamples = [
    {title:'Wonderskin Lip Stain', category:'Beauty', note:'Explore shade reveals, wear tests and how creators demonstrate the finish.', source:shoppingReport},
    {title:'P.Louise Bad B*tch Lip Duo', category:'Beauty', note:'Compare how creators show the two products together and explain how to use them.', source:shoppingReport},
    {title:'RedHut Steam Cleaner', category:'Electronics', note:'Look for before-and-after shots and how quickly the demo shows a visible result.', source:awards},
    {title:'The Ordinary Age Support Duo', category:'Beauty', note:'See how creators explain where each product fits into a routine.', source:awards},
    {title:'STRAAME Dubai Chocolate', category:'Food', note:'Compare taste reactions, cross-section reveals and the way creators introduce the product.', source:awards},
    {title:'POP MART Labubu', category:'Collectibles', note:'Look for unboxing formats and how creators build anticipation for the reveal.', source:shoppingReport}
  ];
  const creatorExamples = [
    {title:'@fleureleanorgreen', category:'Beauty', note:'Beauty category winner at the 2025 UK awards.', source:awards},
    {title:'@officialsamanthalouise', category:'Fashion', note:'Fashion category winner at the 2025 UK awards.', source:awards},
    {title:'@todaysshoppicks', category:'Electronics', note:'Electronics category winner at the 2025 UK awards.', source:awards},
    {title:'@charzreviews', category:'LIVE shopping', note:'Recognised for live commerce at the 2025 UK awards.', source:awards}
  ];
  const topAds = 'https://ads.tiktok.com/business/creativecenter/inspiration/topads/pc/en';
  const briefFields = {audience:'Target audience', concept:'Concept', opening:'Opening line', demo:'Product demonstration', offer:'Offer', cta:'Call to action', metric:'Success metric'};
  let state = {evidence:[], briefs:[]};
  let storageAvailable = true;
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey) || 'null');
    if (Array.isArray(saved?.evidence) && Array.isArray(saved?.briefs)) state = saved;
  } catch {
    storageAvailable = false;
  }

  let section = 'overview';
  let content;
  let status;
  const date = new Intl.DateTimeFormat('en-GB', {dateStyle:'medium', timeZone:'UTC'});

  const currency = new Intl.NumberFormat('en-GB', {style:'currency', currency:'GBP'});

  function node(tag, text, className) {
    const element = document.createElement(tag);
    if (text) element.textContent = text;
    if (className) element.className = className;
    return element;
  }

  function link(text, url, className) {
    const element = node('a', text, className);
    element.href = url;
    return element;
  }

  function button(text, handler, primary = false) {
    const element = node('button', text, primary ? 'tt-button tt-primary' : 'tt-button');
    element.type = 'button';
    if (handler) element.addEventListener('click', handler);
    return element;
  }

  function analytics(event) {
    window.adsnoopWorkspaces.emit(event, {intelligence_area:'tiktok_shop', platform:'tiktok_shop', subsection:section});
  }

  function persist(next) {
    try {
      localStorage.setItem(storageKey, JSON.stringify(next));
      state = next;
      storageAvailable = true;
      return true;
    } catch {
      status.textContent = 'Your changes could not be saved. Check your browser storage and try again.';
      return false;
    }
  }

  function tiktokUrl(value) {
    try {
      const url = new URL(value);
      if (url.protocol !== 'https:' || url.username || url.password || url.port ||
          !['tiktok.com','www.tiktok.com','shop.tiktok.com','vt.tiktok.com','vm.tiktok.com'].includes(url.hostname) ||
          url.pathname === '/') return '';
      url.search = '';
      url.hash = '';
      return url.href;
    } catch {
      return '';
    }
  }

  function external(text, url) {
    const element = link(text, url, 'tt-button');
    element.target = '_blank';
    element.rel = 'noopener noreferrer';
    return element;
  }

  function block(title, copy) {
    const element = node('section', '', 'tt-section');
    element.append(node('h2', title));
    if (copy) element.append(node('p', copy));
    content.append(element);
    return element;
  }

  function field(name, label, {value = '', required = false, type = 'text', max = 120, options, wide = false} = {}) {
    const wrapper = node('label', label, wide ? 'tt-field tt-wide' : 'tt-field');
    const input = node(options ? 'select' : type === 'textarea' ? 'textarea' : 'input');
    if (options) {
      for (const [key, caption] of Object.entries(options)) {
        const option = node('option', caption);
        option.value = key;
        input.append(option);
      }
    } else {
      if (type !== 'textarea') input.type = type;
      input.maxLength = max;
    }
    input.name = name;
    input.value = value;
    input.required = required;
    wrapper.append(input);
    return wrapper;
  }

  function editor(title, fields, save) {
    content.querySelector('.tt-form')?.remove();
    const form = node('form', '', 'tt-form');
    const group = node('fieldset');
    group.append(node('legend', title), fields);
    const actions = node('div', '', 'tt-actions');
    const submit = button('Save', null, true);
    submit.type = 'submit';
    actions.append(submit, button('Cancel', () => {
      form.remove();
      content.querySelector('.tt-tools button')?.focus();
    }));
    const error = node('p', '', 'tt-error');
    error.setAttribute('role', 'alert');
    form.append(group, actions, error);
    form.addEventListener('submit', event => {
      event.preventDefault();
      error.textContent = save(new FormData(form)) || '';
    });
    content.prepend(form);
    form.querySelector('input,select,textarea')?.focus();
  }

  function evidenceEditor(entry, defaultType) {
    const fields = node('div', '', 'tt-fields');
    fields.append(
      field('title', 'Name', {required:true, value:entry?.title}),
      field('kind', 'Evidence type', {options:types, value:entry?.kind || defaultType || 'shop'}),
      field('url', 'TikTok link', {type:'url', required:true, max:512, value:entry?.url}),
      field('brand', 'Brand or shop', {value:entry?.brand}),
      field('price', 'Observed price (£)', {value:entry?.price, max:12}),
      field('observedAt', 'Observed on', {type:'date', required:true, value:entry?.observedAt.slice(0,10) || new Date().toISOString().slice(0,10)}),
      field('notes', 'Notes on the hook, offer, format or CTA', {type:'textarea', max:800, wide:true, value:entry?.notes})
    );
    editor(entry ? 'Edit evidence' : 'Save TikTok evidence', fields, data => {
      const title = data.get('title').trim();
      const url = tiktokUrl(data.get('url').trim());
      const price = data.get('price').trim();
      const observedAt = data.get('observedAt');
      if (!title || !url) return 'Enter a name and a valid HTTPS TikTok link.';
      if (!/^\d{4}-\d{2}-\d{2}$/.test(observedAt) || !Number.isFinite(Date.parse(observedAt))) return 'Choose the date you observed the evidence.';
      if (price && !/^\d{1,7}(?:\.\d{1,2})?$/.test(price)) return 'Enter a GBP price such as 19.99.';
      const next = {id:entry?.id || crypto.randomUUID(), title, url, price,
        kind:data.get('kind'), brand:data.get('brand').trim(), notes:data.get('notes').trim(),
        observedAt};
      if (persist({...state, evidence:[next, ...state.evidence.filter(item => item.id !== next.id)]})) {
        analytics('tiktok_evidence_saved');
        render(section, 'Evidence saved.');
        content.querySelector('.tt-tools button')?.focus();
      }
      return '';
    });
  }

  function briefEditor(brief) {
    const fields = node('div', '', 'tt-fields');
    fields.append(field('title', 'Brief title', {required:true, wide:true, value:brief?.title}));
    for (const [name, label] of Object.entries(briefFields)) {
      fields.append(field(name, label, {type:'textarea', max:450, value:brief?.[name]}));
    }
    const sources = node('div', '', 'tt-wide tt-checks');
    sources.append(node('strong', 'Evidence'));
    if (!state.evidence.length) sources.append(node('p', 'Save TikTok links in your watchlist to cite them here.', 'tt-meta'));
    for (const item of state.evidence) {
      const label = node('label', '', 'tt-check');
      const input = node('input');
      input.type = 'checkbox';
      input.name = 'sources';
      input.value = item.id;
      input.checked = Boolean(brief?.sources.includes(item.id));
      label.append(input, node('span', item.title));
      sources.append(label);
    }
    fields.append(sources);
    editor(brief ? 'Edit creative brief' : 'Create a creative brief', fields, data => {
      const title = data.get('title').trim();
      if (!title) return 'Enter a title for your brief.';
      const next = {id:brief?.id || crypto.randomUUID(), title, sources:data.getAll('sources')};
      for (const name of Object.keys(briefFields)) next[name] = data.get(name).trim();
      if (persist({...state, briefs:[next, ...state.briefs.filter(item => item.id !== next.id)]})) {
        analytics('tiktok_brief_saved');
        render(section, 'Creative brief saved.');
        content.querySelector('.tt-tools button')?.focus();
      }
      return '';
    });
  }

  function evidenceList(kind) {
    const area = block(kind ? 'Saved ' + types[kind].toLowerCase() + ' evidence' : 'My watchlist',
      'Save a TikTok link and note what you saw. Your watchlist and briefs are stored in this browser.');
    const tools = node('div', '', 'tt-tools');
    const search = node('input');
    const wrapper = node('label', 'Filter saved evidence', 'tt-field');
    search.type = 'search';
    search.placeholder = 'Search names, brands or notes';
    wrapper.append(search);
    tools.append(button('Add evidence', () => evidenceEditor(null, kind), true), wrapper);
    area.append(tools);
    const results = node('div', '', 'tt-grid');
    area.append(results);

    function show() {
      const term = search.value.trim().toLowerCase();
      const items = state.evidence.filter(item => (!kind || item.kind === kind) &&
        [item.title, item.brand, item.notes].some(value => value.toLowerCase().includes(term)));
      results.replaceChildren();
      if (!items.length) results.append(node('p', term ? 'No matching evidence in this browser.' : 'No evidence saved yet.', 'tt-empty'));
      for (const item of items) {
        const card = node('article', '', 'tt-card');
        const meta = [types[item.kind], item.brand, 'Observed ' + date.format(new Date(item.observedAt))].filter(Boolean).join(' · ');
        card.append(node('p', meta, 'tt-meta'), node('h3', item.title));
        if (item.price) card.append(node('p', 'Observed price £' + item.price));
        if (item.notes) card.append(node('p', item.notes));
        const actions = node('div', '', 'tt-actions');
        const source = tiktokUrl(item.url);
        if (source) actions.append(external('Open in TikTok ↗', source));
        const videoId = source && /^https:\/\/(?:www\.)?tiktok\.com\/@[^/]+\/video\/(\d{1,30})\/?$/.exec(source)?.[1];
        if (item.kind === 'video' && videoId) {
          actions.append(button('Load TikTok player', event => {
            const player = node('iframe', '', 'tt-player');
            player.title = item.title + ' · TikTok player';
            player.src = 'https://www.tiktok.com/player/v1/' + videoId;
            player.allowFullscreen = true;
            player.referrerPolicy = 'strict-origin';
            card.insertBefore(player, actions);
            event.currentTarget.disabled = true;
          }));
        }
        actions.append(button('Edit', () => evidenceEditor(item)), button('Remove', () => {
          if (!window.confirm('Remove this evidence from your watchlist and any briefs that use it?')) return;
          const updated = {...state, evidence:state.evidence.filter(entry => entry.id !== item.id),
            briefs:state.briefs.map(brief => ({...brief, sources:brief.sources.filter(id => id !== item.id)}))};
          if (persist(updated)) {
            render(section, 'Evidence removed.');
            content.querySelector('.tt-tools button')?.focus();
          }
        }));
        card.append(actions);
        results.append(card);
      }
    }
    search.addEventListener('input', show);
    show();
  }

  function researchExamples(kind, limit) {
    const isProduct = kind === 'product';
    const area = block(isProduct ? 'UK products to research' : 'UK creators to research',
      'Curated examples from TikTok’s published UK reports. The source dates show when TikTok featured them.');
    const grid = node('div', '', 'tt-grid');
    for (const example of (isProduct ? productExamples : creatorExamples).slice(0, limit)) {
      const card = node('article', '', 'tt-card');
      card.append(node('p', example.category, 'tt-meta'), node('h3', example.title), node('p', example.note));
      const destination = isProduct
        ? 'https://www.tiktok.com/search?q=' + encodeURIComponent(example.title)
        : 'https://www.tiktok.com/' + example.title;
      const actions = node('div', '', 'tt-actions');
      actions.append(external(isProduct ? 'Find on TikTok ↗' : 'Open creator ↗', destination));
      const source = external(example.source.label + ' ↗', example.source.url);
      source.className = 'tt-source';
      card.append(actions, source);
      grid.append(card);
    }
    area.append(grid);
    if (isProduct && limit) area.append(link('See all UK products', '/tiktok-shop/products', 'tt-button'));
  }

  function discovery() {
    const area = block('Start your UK research',
      'Find examples on TikTok, save the source links and note what you observe. Build a creative brief from the examples worth testing.');
    const tools = node('div', '', 'tt-tools');
    tools.append(link('Open watchlist', '/tiktok-shop/shops', 'tt-button tt-primary'),
      external('Explore TikTok Top Ads ↗', topAds),
      link('Compare observed prices', '/tiktok-shop/trends', 'tt-button'));
    const saved = state.evidence.length;
    if (saved) area.append(node('p', saved === 1 ? '1 saved example' : saved + ' saved examples'));
    area.append(tools);
    researchExamples('product', 3);
  }

  function priceTrends() {
    const area = block('Observed product prices',
      'Save a separate observation for the same product link on two or more dates to compare prices. Prices come from your watchlist.');
    const products = new Map();
    for (const item of state.evidence) {
      const url = item.kind === 'product' && item.price && tiktokUrl(item.url);
      if (!url) continue;
      if (!products.has(url)) products.set(url, new Map());
      const observations = products.get(url);
      if (!observations.has(item.observedAt)) observations.set(item.observedAt, item);
    }

    const grid = node('div', '', 'tt-grid');
    for (const [url, observations] of products) {
      if (observations.size < 2) continue;
      const ordered = [...observations.values()].sort((a, b) => b.observedAt.localeCompare(a.observedAt));
      const [latest, previous] = ordered;
      const change = Math.round((Number(latest.price) - Number(previous.price)) * 100) / 100;
      const card = node('article', '', 'tt-card');
      const movement = change === 0 ? 'Price held' : (change > 0 ? 'Up ' : 'Down ') + currency.format(Math.abs(change));
      const history = node('details');
      history.append(node('summary', 'View price history'));
      for (const item of ordered) {
        history.append(node('p', date.format(new Date(item.observedAt)) + ' · ' + currency.format(item.price)));
      }
      card.append(node('h3', latest.title),
        node('p', currency.format(latest.price) + ' · ' + movement + ' since ' + date.format(new Date(previous.observedAt))),
        history, external('Open product ↗', url));
      grid.append(card);
    }
    if (!grid.childElementCount) grid.append(node('p', 'No products have prices recorded on different dates yet.', 'tt-empty'));
    const tools = node('div', '', 'tt-tools');
    tools.append(button('Add product observation', () => evidenceEditor(null, 'product'), true));
    area.append(tools, grid);
  }

  function briefList() {
    const area = block('Creative briefs', 'Use your saved TikToks to plan the next test.');
    const tools = node('div', '', 'tt-tools');
    tools.append(button('New brief', () => briefEditor(), true));
    area.append(tools);
    if (!state.briefs.length) area.append(node('p', 'No briefs saved yet.', 'tt-empty'));
    const grid = node('div', '', 'tt-grid');
    area.append(grid);
    for (const brief of state.briefs) {
      const card = node('article', '', 'tt-card');
      const detail = node('details');
      detail.append(node('summary', 'View brief'));
      for (const [name, label] of Object.entries(briefFields)) {
        if (brief[name]) detail.append(node('strong', label), node('p', brief[name]));
      }
      for (const source of state.evidence.filter(item => brief.sources.includes(item.id) && tiktokUrl(item.url))) {
        const listRow = node('div', '', 'tt-actions');
        listRow.append(external(source.title, source.url));
        detail.append(listRow);
      }
      const actions = node('div', '', 'tt-actions');
      actions.append(button('Edit brief', () => briefEditor(brief)), button('Remove', () => {
        if (window.confirm('Remove this brief?') && persist({...state, briefs:state.briefs.filter(item => item.id !== brief.id)})) {
          render(section, 'Brief removed.');
          content.querySelector('.tt-tools button')?.focus();
        }
      }));
      card.append(node('h3', brief.title), detail, actions);
      grid.append(card);
    }
  }

  function render(nextSection, message = '') {
    section = nextSection;
    content = document.getElementById('tt-content');
    status = document.getElementById('tt-status');
    status.textContent = message || (storageAvailable ? '' : 'Browser storage is unavailable. Changes may fail to save.');
    content.replaceChildren();
    if (section === 'overview') discovery();
    else if (section === 'trends') priceTrends();
    else if (section === 'briefs') briefList();
    else {
      if (section === 'products') researchExamples('product');
      if (section === 'creators') researchExamples('creator');
      if (section === 'videos') {
        const sources = block('Find TikTok videos to study', 'Browse ad examples, then save a video link to review its hook, demo and call to action.');
        sources.append(external('Explore TikTok Top Ads ↗', topAds));
      }
      evidenceList(sections[section]);
    }
  }

  window.adsnoopTikTokShop = {render};
})();
