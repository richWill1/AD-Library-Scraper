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
  const fmtClass = {IMAGE:'static',VIDEO:'video',CAROUSEL_ALBUM:'carousel'};
  const shortDate = d => new Date(d).toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric'});
  const compact = n => Number.isFinite(n) ? new Intl.NumberFormat('en-GB',{notation:'compact',maximumFractionDigits:1}).format(n) : '–';
  const slidesOf = post => Array.isArray(post.children?.data) ? post.children.data.filter(slide=>https(slide.media_url)||https(slide.thumbnail_url)) : [];
  // Carousel cover, video poster or image: one still per post for the grid.
  const coverOf = post => {
    if(post.media_type==='VIDEO')return https(post.thumbnail_url)?post.thumbnail_url:'';
    if(https(post.media_url))return post.media_url;
    const first=slidesOf(post)[0];
    return first?(first.media_type==='VIDEO'?first.thumbnail_url:first.media_url)||'':'';
  };
  function badge(post){
    const b=node('span',format[post.media_type]||'Post');
    b.className='fmtbadge fmt-'+(fmtClass[post.media_type]||'static');
    return b;
  }
  function postTile(post,open){
    const card=node('article'); card.className='oa-card';
    const visual=node('div'); visual.className='oa-visual';
    const cover=coverOf(post);
    if(cover){
      const image=node('img'); image.src=cover; image.alt=''; image.loading='lazy'; image.referrerPolicy='no-referrer';
      image.onerror=()=>image.remove(); visual.append(image);
    }else if(post.media_type==='VIDEO'&&https(post.media_url)){
      const poster=node('video'); poster.src=post.media_url+'#t=0.1'; poster.muted=true; poster.preload='metadata'; poster.playsInline=true;
      poster.setAttribute('aria-hidden','true'); poster.tabIndex=-1; poster.onerror=()=>poster.replaceWith(node('span','Preview unavailable')); visual.append(poster);
    }else visual.append(node('span','Preview unavailable'));
    visual.append(badge(post));
    if(post.media_type==='VIDEO'&&visual.querySelector('img,video')){const play=node('span','▶'); play.className='oa-play'; play.setAttribute('aria-hidden','true'); visual.append(play);}
    const slides=slidesOf(post).length;
    if(post.media_type==='CAROUSEL_ALBUM'&&slides>1){const count=node('span','1/'+slides); count.className='oa-count'; count.setAttribute('aria-label',slides+' slides'); visual.append(count);}
    const body=node('div'); body.className='oa-body';
    const meta=node('div'); meta.className='admeta';
    const when=node('time',shortDate(post.timestamp)); when.dateTime=post.timestamp;
    meta.append(when);
    const caption=node('p',post.caption||'No caption.'); caption.className='adcopy oa-caption';
    const stats=node('div'); stats.className='metadata oa-stats';
    const likes=node('span','♥ '+compact(post.like_count)); likes.title=number(post.like_count)+' likes';
    const comments=node('span','💬 '+compact(post.comments_count)); comments.title=number(post.comments_count)+' comments';
    stats.append(likes,comments);
    const view=node('button','View post'); view.type='button'; view.className='linkbutton';
    view.setAttribute('aria-label','View '+(format[post.media_type]||'post').toLowerCase()+' from '+shortDate(post.timestamp));
    view.onclick=open;
    meta.append(view);
    body.append(meta,caption,stats);
    card.append(visual,body);
    card.onclick=event=>{if(!event.target.closest('a,button'))open();};
    return card;
  }
  let viewer;
  function openViewer(post,track){
    viewer?.remove();
    viewer=node('dialog'); viewer.className='oa-viewer'; viewer.setAttribute('aria-label',(format[post.media_type]||'Post')+' from '+shortDate(post.timestamp));
    const stage=node('div'); stage.className='oa-stage';
    const items=post.media_type==='CAROUSEL_ALBUM'&&slidesOf(post).length?slidesOf(post):[post];
    const track_=node('div'); track_.className='oa-track'; track_.tabIndex=0;
    track_.setAttribute('aria-label',items.length>1?'Carousel slides. Swipe or use the arrow keys.':'Post media');
    items.forEach((item,index)=>{
      const slide=node('div'); slide.className='oa-slide';
      if(items.length>1){slide.setAttribute('role','group');slide.setAttribute('aria-label','Slide '+(index+1)+' of '+items.length);}
      if(item.media_type==='VIDEO'&&https(item.media_url)){
        const video=node('video'); video.src=item.media_url; video.controls=true; video.playsInline=true; video.preload='metadata';
        if(https(item.thumbnail_url))video.poster=item.thumbnail_url;
        slide.append(video);
      }else{
        const src=item.media_type==='VIDEO'?item.thumbnail_url:(https(item.media_url)?item.media_url:coverOf(item));
        if(https(src)){const image=node('img'); image.src=src; image.alt=index?'':'Post media'; image.referrerPolicy='no-referrer'; slide.append(image);}
        else slide.append(node('span','Preview unavailable'));
        if(item.media_type==='VIDEO')slide.append(node('small','This video can only be played on Instagram.'));
      }
      track_.append(slide);
    });
    stage.append(track_);
    let current=0;
    const dots=node('div'); dots.className='oa-dots';
    const go=index=>{current=Math.max(0,Math.min(items.length-1,index));track_.scrollTo({left:current*track_.clientWidth,behavior:'smooth'});};
    if(items.length>1){
      const prev=node('button','‹'), next=node('button','›');
      prev.type=next.type='button'; prev.className='oa-nav oa-prev'; next.className='oa-nav oa-next';
      prev.setAttribute('aria-label','Previous slide'); next.setAttribute('aria-label','Next slide');
      prev.onclick=()=>go(current-1); next.onclick=()=>go(current+1);
      items.forEach((_,index)=>dots.append(node('span')));
      const sync=()=>{
        current=Math.round(track_.scrollLeft/Math.max(1,track_.clientWidth));
        [...dots.children].forEach((dot,index)=>dot.classList.toggle('on',index===current));
        prev.disabled=current===0; next.disabled=current===items.length-1;
        [...track_.children].forEach((slide,index)=>{if(index!==current)slide.querySelector('video')?.pause();});
      };
      track_.onscroll=()=>{clearTimeout(track_.settle);track_.settle=setTimeout(sync,80);};
      track_.onkeydown=event=>{if(event.key==='ArrowRight'){event.preventDefault();go(current+1);}if(event.key==='ArrowLeft'){event.preventDefault();go(current-1);}};
      stage.append(prev,next,dots); sync();
    }
    const side=node('div'); side.className='oa-side';
    const head=node('div'); head.className='modalhead';
    const title=node('div');
    const eyebrow=node('p',(format[post.media_type]||'Post')+(items.length>1?' · '+items.length+' slides':'')); eyebrow.className='eyebrow';
    title.append(eyebrow,node('h2',shortDate(post.timestamp)));
    const close=node('button','×'); close.type='button'; close.className='close'; close.setAttribute('aria-label','Close post');
    close.onclick=()=>viewer.close();
    head.append(title,close);
    const caption=node('div',post.caption||'No caption.'); caption.className='modalquote adtext oa-full-caption';
    side.append(head,caption);
    for(const [label,value] of [['Likes',number(post.like_count)],['Comments',number(post.comments_count)],['Posted',new Date(post.timestamp).toLocaleString('en-GB',{dateStyle:'long',timeStyle:'short'})]]){
      const row=node('div'); row.className='modal-row'; row.append(node('span',label),node('strong',value)); side.append(row);
    }
    side.append(Object.assign(node('p','Likes and comments are the counts Instagram shows publicly. The post may also have been promoted.'),{className:'notice'}));
    if(https(post.permalink)){
      const actions=node('div'); actions.className='modal-acts';
      const link=node('a','View on Instagram ↗'); link.className='ghost'; link.href=post.permalink; link.target='_blank'; link.rel='noopener noreferrer';
      link.onclick=()=>track('organic_post_view',{entity_type:'post'});
      actions.append(link); side.append(actions);
    }
    viewer.append(stage,side);
    viewer.onclick=event=>{if(event.target===viewer)viewer.close();};
    viewer.onclose=()=>{for(const video of viewer.querySelectorAll('video'))video.pause();viewer.remove();};
    document.body.append(viewer);
    viewer.showModal();
    close.focus();
    track('organic_post_open',{entity_type:'post'});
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
        const toolbar=node('div'); toolbar.className='toolbar oa-toolbar';
        const filters=node('div'); filters.className='filters'; filters.setAttribute('role','group'); filters.setAttribute('aria-label','Post format');
        let formatFilter='';
        for(const [value,name] of [['','All posts'],...Object.entries(format)]){
          const count=value?posts.filter(post=>post.media_type===value).length:posts.length;
          if(value&&!count)continue;
          const chip=node('button',name+' · '+count); chip.type='button'; chip.className='filter'+(value===formatFilter?' active':'');
          chip.setAttribute('aria-pressed',String(value===formatFilter)); chip.dataset.format=value;
          chip.onclick=()=>{formatFilter=value;for(const other of filters.children){const on=other.dataset.format===value;other.classList.toggle('active',on);other.setAttribute('aria-pressed',String(on));}track('filter_applied');render();};
          filters.append(chip);
        }
        const sortLabel=node('label','Sort by '); sortLabel.className='sortwrap';
        const sort=node('select');
        sort.add(new Option('Newest','date'));
        sort.add(new Option('Most visible engagement','engagement'));
        if(section==='engagement')sort.value='engagement';
        sortLabel.append(sort); toolbar.append(filters,sortLabel);
        const grid=node('div'); grid.className='organic-activity-grid';
        results.append(toolbar,grid);
        const engagement=post=>[post.like_count,post.comments_count].some(Number.isFinite)?(post.like_count||0)+(post.comments_count||0):-1;
        function render(){
          const visible=posts.filter(post=>!formatFilter||formatFilter===post.media_type);
          visible.sort((a,b)=>(sort.value==='engagement'?engagement(b)-engagement(a):0)||Date.parse(b.timestamp)-Date.parse(a.timestamp));
          grid.replaceChildren(...visible.map(post=>postTile(post,()=>openViewer(post,track))));
          if(!visible.length)grid.append(node('p','No posts to show.'));
        }
        sort.onchange=()=>{track('filter_applied');render();};render();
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
