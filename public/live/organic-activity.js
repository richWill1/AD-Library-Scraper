(() => {
  const handles = new Map();
  // Official Instagram accounts published on these brands' websites.
  const knownHandles = new Map([['careco.co.uk','careco_mobility']]);
  const brandKey = value => value.normalize("NFKD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/[^a-z0-9]/g,"");
  const format = {IMAGE:'Image',VIDEO:'Video',CAROUSEL_ALBUM:'Carousel'};
  const number = n => Number.isFinite(n) ? n.toLocaleString('en-GB') : 'Unavailable';
  const date = d => new Date(d).toLocaleDateString('en-GB');
  const https = value => typeof value === 'string' && /^https:\/\//i.test(value);
  function node(tag,text) {
    const el=document.createElement(tag);
    if(text!=null)el.textContent=text;
    return el;
  }
  window.renderOrganicActivity = (panel, brand, page, website, officialHandle) => {
    if (panel.dataset.brand===page && panel.childElementCount) return;
    panel.dataset.brand=page;
    panel.replaceChildren();
    const form=node('form');
    const settings=node('details');
    settings.className='oa-settings';
    settings.append(node('summary','Change Instagram account'));
    let host='';
    try { host=new URL(website).hostname.replace(/^www\./,''); } catch {}
    const verified=officialHandle || knownHandles.get(host);
    const label=node('label','Instagram username ');
    const input=node('input');
    input.placeholder='@username';
    input.required=true;
    input.maxLength=31;
    const suggested=brandKey(brand).slice(0,30);
    const confirmed=handles.get(page);
    input.value=confirmed||verified||suggested;
    label.append(input);
    const submit=node('button','Load Instagram posts');
    submit.className='filter';
    form.append(label,submit);
    const status=node('p','Check or change the Instagram username for '+brand+'.');
    status.setAttribute('role','status');
    const results=node('div');
    settings.append(form);
    panel.append(status,settings,results);
    async function load(automatic){
      const handle=input.value.trim();
      if(!handle)return;
      submit.disabled=true;
      status.textContent='Loading Instagram posts…';
      results.replaceChildren();
      try {
        const response=await fetch('/api/organic-activity?'+new URLSearchParams({handle}),{signal:AbortSignal.timeout(15000)});
        const data=await response.json();
        if(!response.ok)throw Error(data.error);
        const p=data.profile;
        if(automatic&&!confirmed&&!verified&&brandKey(p.name||'')!==brandKey(brand)){
          settings.open=true;
          status.textContent='Found @'+p.username+'. Check the username and click Load Instagram posts to confirm.';
          return;
        }
        handles.set(page,handle);
        status.textContent='Instagram · @'+p.username;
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
            if(https(post.permalink)){const link=node('a','View on Instagram');link.href=post.permalink;link.target='_blank';link.rel='noopener noreferrer';card.append(link);}
            return card;
          }));
          if(!visible.length)grid.append(node('p','No posts to show.'));
        }
        filter.onchange=render;sort.onchange=render;render();
      }catch(error){settings.open=true;status.textContent=automatic&&!error.message?.includes('Meta connection')?'Could not match '+brand+' automatically. Check the Instagram username and try again.':(error.message||'Instagram posts could not be loaded.');}
      finally{submit.disabled=false;}
    }
    form.onsubmit=event=>{event.preventDefault();void load(false);};
    if(input.value)void load(true);
    else settings.open=true;
  };
})();
