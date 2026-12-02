(() => {
  const handles = new Map();
  const feeds = new Map();
  const pending = new Map();
  let selectedSection = 'overview';
  function readFeed(handle) {
    const hit=feeds.get(handle);
    if(hit && hit.expires>Date.now()) return Promise.resolve(hit.data);
    if(pending.has(handle)) return pending.get(handle);
    const job=fetch('/api/organic-activity?'+new URLSearchParams({handle}),{signal:AbortSignal.timeout(15000)})
      .then(async response=>{
        const data=await response.json();
        if(!response.ok)throw Object.assign(Error(data.error),{status:response.status});
        if(feeds.size>=10)feeds.delete(feeds.keys().next().value);
        feeds.set(handle,{data,expires:Date.now()+300000});
        return data;
      }).finally(()=>pending.delete(handle));
    pending.set(handle,job);
    return job;
  }
  function confirmedAccount(key, page, userId) {
    try {
      const saved=localStorage.getItem('adsnoop-ig-account:'+key);
      if (saved) return saved;
      if (!userId) return JSON.parse(sessionStorage.getItem('adsnoop-instagram-confirmations')||'{}')[page];
    } catch {}
  }
  function rememberConfirmation(key,handle) {
    handles.set(key,handle);
    try { localStorage.setItem('adsnoop-ig-account:'+key,handle); } catch {}
  }
  function track(name,parameters={}){
    window.adsnoopWorkspaces.emit(name,{intelligence_area:'organic_social',platform:'instagram',subsection:selectedSection,...parameters});
  }
  // Official Instagram accounts published on these brands' websites.
  const knownHandles = new Map([['careco.co.uk','careco_mobility'],['gymshark.com','gymshark']]);
  const knownPages = new Map([['107666748486424','careco_mobility']]);
  const brandKey = value => value.replaceAll('&',' and ').normalize("NFKD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/[^a-z0-9]/g,"");
  const format = {IMAGE:'Image',VIDEO:'Video',CAROUSEL_ALBUM:'Carousel'};
  const number = n => Number.isFinite(n) ? n.toLocaleString('en-GB') : 'Unavailable';
  const date = d => new Date(d).toLocaleDateString('en-GB');
  const https = value => typeof value === 'string' && /^https:\/\//i.test(value);
  function node(tag,text) {
    const el=document.createElement(tag);
    if(text!=null)el.textContent=text;
    return el;
  }
  window.renderOrganicActivity = (panel, brand, page, website, officialHandle, section, userId='') => {
    selectedSection=section;
    const accountKey=JSON.stringify([userId,page]);
    const key=[accountKey,brand,website,officialHandle,section].join('|');
    if (panel.dataset.brand===key && panel.childElementCount) return;
    panel.dataset.brand=key;
    panel.replaceChildren();
    const form=node('form');
    const settings=node('details');
    settings.className='oa-settings';
    settings.append(node('summary','Change Instagram account'));
    let host='';
    try { host=new URL(website).hostname.replace(/^www\./,''); } catch {}
    const verified=officialHandle || knownPages.get(page) || knownHandles.get(host);
    const label=node('label','Instagram username ');
    const input=node('input');
    input.placeholder='@username';
    input.required=true;
    input.maxLength=31;
    const suggested=brand==='Advertiser'||brand.startsWith('Facebook Page ')?'':brandKey(brand).slice(0,30);
    const confirmed=handles.get(accountKey)||confirmedAccount(accountKey,page,userId);
    input.value=confirmed||verified||suggested;
    label.append(input);
    const submit=node('button','Confirm Instagram account');
    submit.className='filter';
    form.append(label,submit);
    const status=node('p','Check or change the Instagram username for '+brand+'.');
    status.setAttribute('role','status');
    const results=node('div');
    const links=node('div');
    links.className='oa-account-links';
    function externalLink(label, url) {
      const link=node('a',label);
      link.href=url;
      link.target='_blank';
      link.rel='noopener noreferrer';
      return link;
    }
    function showAccount(handle, matched) {
      links.replaceChildren();
      if (/^[a-z0-9._]{1,30}$/i.test(handle||'')) {
        const profile='https://www.instagram.com/'+encodeURIComponent(handle)+'/';
        links.append(externalLink((matched?'':'Possible match · ')+'@'+handle+' ↗',profile));
        if (matched) return;
      }
      const query=suggested?brand:(handle||'');
      const search='https://www.instagram.com/explore/search/keyword/';
      links.append(externalLink('Search Instagram ↗',query?search+'?'+new URLSearchParams({q:query}):'https://www.instagram.com/explore/'));
    }
    showAccount(input.value,!!(confirmed||verified));
    const confirm=node('button','Use @'+suggested);
    confirm.className='filter';
    confirm.type='button';
    confirm.hidden=!!(confirmed||verified)||!suggested;
    confirm.onclick=()=>{input.value=suggested;void load(false);};
    settings.append(form);
    panel.append(links,status,confirm,settings,results);
    async function load(automatic){
      const handle=input.value.trim().replace(/^@/,'').toLowerCase();
      if (!/^[a-z0-9._]{1,30}$/.test(handle)) {
        status.textContent='Enter a valid Instagram username.';
        return;
      }
      if (!automatic) {
        rememberConfirmation(accountKey,handle);
        showAccount(handle,true);
        confirm.hidden=true;
        settings.open=false;
        track('brand_match_confirmed',{match_method:'user_confirmation',match_confidence_band:'user_confirmed'});
      }
      submit.disabled=true;
      status.textContent='Loading Instagram posts…';
      results.replaceChildren();
      try {
        const data=await readFeed(handle.replace(/^@/,'').toLowerCase());
        if(panel.dataset.brand!==key)return;
        const p=data.profile;
        showAccount(p.username,true);
        status.textContent='';
        const profile=node('header');
        profile.className='oa-profile';
        if(https(p.profile_picture_url)){
          const avatar=node('img'); avatar.src=p.profile_picture_url; avatar.alt=''; avatar.referrerPolicy='no-referrer'; profile.append(avatar);
        }
        const account=node('div');
        account.append(node('h3',p.name||p.username),node('p',number(p.followers_count)+' followers · '+number(p.media_count)+' published posts'));
        profile.append(account);results.append(profile);
        const posts=data.posts.filter(post=>Number.isFinite(Date.parse(post.timestamp)));
        const cutoff=Date.now()-30*86400000;
        const recent=posts.filter(post=>Date.parse(post.timestamp)>=cutoff);
        if(!data.hasMore||posts.some(post=>Date.parse(post.timestamp)<cutoff))results.append(node('p',recent.length+' posts in the last 30 days · '+(recent.length*7/30).toFixed(1)+' per week'));
        results.append(node('p','Public posts may also have been promoted.'));
        const filter=node('select'), sort=node('select');
        filter.setAttribute('aria-label','Post format');
        sort.setAttribute('aria-label','Sort posts');
        filter.add(new Option('All formats',''));
        for(const [value,name] of Object.entries(format))filter.add(new Option(name,value));
        sort.add(new Option('Newest','date'));
        sort.add(new Option('Most visible engagement','engagement'));
        if(section==='engagement')sort.value='engagement';
        const grid=node('div'); grid.className='organic-activity-grid';
        results.append(filter,sort,grid);
        const engagement=post=>[post.like_count,post.comments_count].some(Number.isFinite)?(post.like_count||0)+(post.comments_count||0):-1;
        function render(){
          const visible=posts.filter(post=>!filter.value||filter.value===post.media_type);
          visible.sort((a,b)=>(sort.value==='engagement'?engagement(b)-engagement(a):0)||Date.parse(b.timestamp)-Date.parse(a.timestamp));
          grid.replaceChildren(...visible.map(post=>{
            const card=node('article');
            if(https(post.media_url)){
              const isVideo=post.media_type==='VIDEO';
              const media=node(isVideo?'video':'img');
              if(isVideo){
                media.controls=true; media.preload='none'; media.playsInline=true;
                media.setAttribute('aria-label','Instagram video');
              }else{
                media.alt=''; media.loading='lazy'; media.referrerPolicy='no-referrer';
              }
              media.addEventListener('error',()=>{
                const original=https(post.permalink)?' Open the original on Instagram.':'';
                media.replaceWith(node('p','Preview unavailable.'+original));
              },{once:true});
              media.src=post.media_url;
              card.append(media);
            }else{
              card.append(node('p','Preview unavailable from Instagram.'));
            }
            card.append(node('strong',(format[post.media_type]||'Post')+' · '+date(post.timestamp)));
            if(post.caption)card.append(node('p',post.caption));
            card.append(node('p',number(post.like_count)+' likes · '+number(post.comments_count)+' comments'));
            if(https(post.permalink)){const link=node('a','View on Instagram');link.href=post.permalink;link.target='_blank';link.rel='noopener noreferrer';link.onclick=()=>track('organic_post_view',{entity_type:'post'});card.append(link);}
            return card;
          }));
          if(!visible.length)grid.append(node('p','No posts to show.'));
        }
        filter.onchange=sort.onchange=()=>{track('filter_applied');render();};render();
      }catch(error){
        if(panel.dataset.brand!==key)return;
        if(error.status===404)settings.open=true;
        status.textContent=error.status===503?'Instagram posts are temporarily unavailable here.':automatic&&error.status===404?'No public professional Instagram feed matched this username. Check the account and try again.':(error.message||'Instagram posts could not be loaded.');
        track(error.status===404?'brand_match_failed':'feature_unavailable',{match_method:automatic?'automatic':'manual'});
      }
      finally{submit.disabled=false;}
    }
    form.onsubmit=event=>{event.preventDefault();void load(false);};
    if(confirmed||verified)void load(true);
    else if(suggested)status.textContent='Confirm the suggested account or choose another Instagram profile.';
    else settings.open=true;
  };
})();
