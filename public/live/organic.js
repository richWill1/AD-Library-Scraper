// Initialised by the tracker when its signed-in identity changes.
window.mountOrganicContent = function (user, getToken) {
  const panel = document.getElementById('organic-content');
  if (panel.dataset.user === user) return;
  panel.dataset.user = user;
  panel.hidden = !user;
  const body = panel.querySelector('section');
  body.replaceChildren();
  panel.ontoggle = null;
  if (!user) { panel.open = false; return; }
  let sequence = 0;
  let choices = [];
  let loaded = false;
  let nextBatch = '';
  const list = document.createElement('ol');
  const page = document.createElement('select');
  const platform = document.createElement('select');
  function element(tag, text) {
    const node = document.createElement(tag);
    node.textContent = text;
    return node;
  }
  function button(label, action) {
    const b = element('button', label);
    b.type = 'button';
    b.className = 'btn';
    b.onclick = () => run(action);
    return b;
  }
  const notice = element('p', '');
  notice.setAttribute('role','status');
  function show(...nodes) { body.replaceChildren(notice, ...nodes); }
  async function request(method, params = {}) {
    const token = await getToken();
    if (!token || panel.dataset.user !== user) throw Error('Sign in again to continue.');
    const response = await fetch('/api/organic?' + new URLSearchParams(params), {
      method, headers:{Authorization:'Bearer ' + token}, cache:'no-store'
    });
    const data = await response.json();
    if (!response.ok) throw Error(data.error || 'Could not load organic content.');
    return data;
  }
  async function run(action) {
    const seq = ++sequence;
    const current = () => panel.dataset.user === user && seq === sequence;
    notice.textContent = 'Loading…';
    try { await action(current); }
    catch (e) {
      if (current()) {
        show(button('Try again', start), button('Reconnect Meta', connect), button('Disconnect', remove));
        notice.textContent = e.message;
      }
    }
  }
  async function connect(current) {
    const data = await request('POST');
    if (current()) location.assign(data.url);
  }
  async function remove(current) {
    await request('DELETE');
    if (current()) disconnected();
  }
  function disconnected() {
    choices = [];
    list.replaceChildren();
    show(button('Connect Meta', connect));
    notice.textContent = 'Connect a Facebook Page to read its published posts and linked Instagram professional content.';
  }
  async function pages(current, batch) {
    const data = await request('GET', {batch});
    if (!current()) return;
    if (!data.connected) { disconnected(); return; }
    for (const p of data.pages) choices.push({...p, batch});
    nextBatch = data.next;
    page.replaceChildren(...choices.map((p,i) => new Option(p.name, String(i))));
    if (choices.length) {
      page.value = String(Math.max(0, choices.findIndex(p => p.batch === batch)));
      await selectPage(current);
    }
    else {
      show(button('Reconnect Meta', connect), button('Disconnect', remove));
      notice.textContent = 'No Pages are available. Reconnect and select a Page you manage.';
    }
  }
  async function start(current) { choices = []; await pages(current,''); }
  async function selectPage(current) {
    platform.replaceChildren(new Option('Facebook', 'facebook'));
    if (choices[Number(page.value)].instagram) platform.add(new Option('Instagram','instagram'));
    await posts(current,'');
  }
  function label(text, field) {
    const el = element('label', text + ' ');
    el.append(field);
    return el;
  }
  async function posts(current, after) {
    const p = choices[Number(page.value)];
    if (!after) list.replaceChildren();
    const controls = [label('Page',page), label('Channel',platform)];
    if (nextBatch) controls.push(button('More Pages', c => pages(c,nextBatch)));
    show(...controls,list);
    const data = await request('GET',{page:p.id,batch:p.batch,platform:platform.value,after});
    if (!current()) return;
    if (data.connected === false) { disconnected(); return; }
    for (const post of data.posts) {
      const item = document.createElement('li');
      const date = new Date(post.published);
      item.append(element('strong',[post.format,Number.isFinite(+date) && date.toLocaleDateString('en-GB')].filter(Boolean).join(' · ')));
      if (/^https:\/\//i.test(post.image || '')) {
        const preview = document.createElement('img');
        preview.loading = 'lazy';
        preview.alt = '';
        preview.referrerPolicy = 'no-referrer';
        preview.style.cssText = 'display:block;max-width:100%;max-height:240px;border-radius:8px;margin:8px 0';
        preview.onerror = () => preview.remove();
        preview.src = post.image;
        item.append(preview);
      }
      if (post.text) item.append(element('p',post.text));
      const metrics = [post.likes == null ? '' : post.likes + ' likes', post.comments == null ? '' : post.comments + ' comments'].filter(Boolean);
      if (metrics.length) item.append(element('small',metrics.join(' · ')));
      if (/^https:\/\//i.test(post.link || '')) {
        const link = element('a','View original post');
        link.href = post.link; link.target = '_blank'; link.rel = 'noreferrer';
        item.append(link);
      }
      list.append(item);
    }
    notice.textContent = list.children.length ? '' : 'No published posts returned for this channel.';
    if (data.next) body.append(button('Load more posts', c => posts(c,data.next)));
    body.append(button('Reconnect Meta',connect),button('Disconnect',remove));
  }
  page.onchange = () => run(selectPage);
  platform.onchange = () => run(c => posts(c,''));
  const outcome = new URLSearchParams(location.search).get('organic');
  if (outcome) panel.open = true;
  function load() {
    if (!panel.open || loaded) return;
    loaded = true;
    run(async current => {
      await start(current);
      if (!current()) return;
      const message = {failed:'Meta could not complete the connection.',cancelled:'Meta connection cancelled.','no-pages':'Meta returned no authorised Pages. Reconnect and select a Page you manage.'}[outcome];
      if (message) notice.textContent = message;
    });
  }
  panel.ontoggle = load;
  load();
};
