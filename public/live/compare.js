// Four fully elapsed Monday-to-Sunday weeks in UTC.
window.mountBrandCompare = function (user, getToken) {
  const panel = document.querySelector('#brand-compare');
  if (!panel || panel.dataset.user === user) return;
  panel.dataset.user = user;
  panel.hidden = false;
  const root = panel.querySelector('section');
  root.replaceChildren();

  const week = 7 * 86400000;
  const today = new Date();
  const end = Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate() - (today.getUTCDay()+6)%7);
  const start = end - 4 * week;
  function node(tag, value) {
    const el = document.createElement(tag);
    if (value != null) el.textContent = value;
    return el;
  }
  function field(label, el) {
    const wrap = node('label', label + ' ');
    wrap.append(el);
    return wrap;
  }
  async function read(path, params, privateFeed) {
    const token = privateFeed && await getToken();
    if (panel.dataset.user !== user) throw Error('Sign in again.');
    const res = await fetch(path + '?' + new URLSearchParams(params), {headers:token ? {Authorization:'Bearer '+token} : {}});
    const data = await res.json();
    if (!res.ok) throw Error(data.error || 'Data unavailable.');
    return data;
  }
  const form = node('form'), handle = node('input'), advertiser = node('input'), go = node('button','Compare brand');
  handle.placeholder = '@brand'; advertiser.placeholder = 'Facebook Page ID';
  const report = node('div'), message = node('p');
  message.setAttribute('role','status');
  const brand=node('input'), find=node('button','Find advertiser'), matches=node('select');
  find.type='button'; matches.hidden=true;
  find.onclick=async()=>{
    matches.hidden=true; advertiser.value='';find.disabled=true;
    try{
      const result=await read('/api/advertisers',{q:brand.value.trim()},false);
      matches.replaceChildren(new Option('Select advertiser',''),...result.advertisers.map(a=>new Option(a.name,a.id)));
      matches.hidden=!result.advertisers.length;
      message.textContent=matches.hidden?'No advertiser found. You can still compare an Instagram handle.':'Choose the matching advertiser.';
    }catch(err){message.textContent=err.message;}finally{find.disabled=false;}
  };
  matches.onchange=()=>{advertiser.value=matches.value;};
  form.append(field('Brand name',brand),find,matches);
  form.append(field('Instagram handle or profile URL',handle),field('Advertiser Page ID',advertiser),go);
  root.append(node('p','Compare up to four brands over the last four complete weeks. Enter either identifier, or both for the same brand. Paid coverage: UK.'),form,message,report);
  function summarise(section, title, rows, partial, isPost) {
    const entries = [...new Map(rows.map(r=>[r.id,r])).values()];
    const dated = entries.map(r=>({r,time:Date.parse(isPost?r.timestamp:r.start)})).filter(x=>Number.isFinite(x.time));
    const recent = dated.filter(x=>x.time>=start && x.time<end);
    const buckets = Array.from({length:4},(_,i)=>recent.filter(x=>Math.floor((x.time-start)/week)===i).length);
    section.append(node('h4',title),node('p',partial?'Partial results · observed counts only':'Returned results for the selected period'));
    const table=node('table'), headings=node('tr'), counts=node('tr');
    buckets.forEach((n,i)=>{
      headings.append(node('th',new Date(start+i*week).toLocaleDateString('en-GB',{day:'numeric',month:'short',timeZone:'UTC'})));
      counts.append(node('td',String(n)));
    });
    table.append(headings,counts);
    section.append(table,node('p',(recent.length/4).toFixed(1)+' '+(isPost?'posts':'ad launches')+' per week'+(partial?' observed':'')+'.'));
    const prior=dated.filter(x=>x.time>=start-4*week && x.time<start).length;
    if(!partial)section.append(node('p','Previous four weeks: '+prior+' · Change: '+(recent.length-prior)+'.'));
    if(!isPost && dated.length){
      const ongoing=dated.filter(x=>!x.r.stop || Date.parse(x.r.stop)>=Date.now());
      section.append(node('p','Ads with an open or future end date: '+ongoing.length+(partial?' observed':'')+'.'));
      if(ongoing.length)section.append(node('p','Earliest start among these ads: '+new Date(Math.min(...ongoing.map(x=>x.time))).toISOString().slice(0,10)+'.'));
    }
    const formats = new Map();
    for(const {r} of recent){
      const group=isPost?(r.media_product_type==='REELS'?'Reel':r.media_type||'Unknown'):r.angle||'Unclassified';
      formats.set(group,1+(formats.get(group)||0));
    }
    if(formats.size)section.append(node('p',[...formats].map(([k,v])=>k+' · '+v).join(' / ')));
    if(isPost){
      const values=recent.map(({r})=>Number.isFinite(r.like_count)&&Number.isFinite(r.comments_count)?r.like_count+r.comments_count:null).filter(v=>v!==null).sort((a,b)=>a-b);
      if(values.length){const mid=Math.floor(values.length/2);section.append(node('p','Median visible likes + comments: '+(values.length%2?values[mid]:(values[mid-1]+values[mid])/2)+' across '+values.length+' posts. Includes any paid interactions.'));}
    }
    const examples=node('details'); examples.append(node('summary','View examples ('+recent.length+')'));
    for(const {r} of recent.sort((a,b)=>b.time-a.time)){
      const url=isPost?r.permalink:'https://www.facebook.com/ads/library/?id='+encodeURIComponent(r.id);
      if(!/^https:\/\//i.test(url||''))continue;
      const link=node('a',(r.caption||r.copy||'Open creative').slice(0,140));link.href=url;link.target='_blank';link.rel='noreferrer';
      const line=node('p');line.append(link);examples.append(line);
    }
    section.append(examples);
  }
  async function organic(section,name){
    try {
      const data = await read('/api/public-instagram',{handle:name},false);
      summarise(section,'Instagram posts',data.posts,data.partial,true);
      return data.posts;
    } catch (error) {
      if (!user || !error.message.includes('awaiting activation')) throw error;
    }
    let batch='', page;
    do {
      const data=await read('/api/organic',{batch},true);
      if(!data.connected)throw Error('Connect Meta under Organic content, then retry.');
      page=data.pages.find(p=>p.instagram);
      if(page)break;
      batch=data.next;
    }while(batch);
    if(!page)throw Error('Connect a Page linked to a professional Instagram account.');
    const data=await read('/api/organic',{page:page.id,batch,handle:name},true);
    summarise(section,'Instagram posts',data.posts,data.partial,true);return data.posts;
  }
  async function paid(section,id){
    let after='', rows=[];
    for(let i=0;i<4;i++){
      const data=await read('/api/ads',{page:id,status:'ALL',after},false);
      rows.push(...data.ads);after=data.nextCursor;
      if(!after)break;
    }
    summarise(section,'Meta ad launches',rows,Boolean(after),false);return rows;
  }
  form.onsubmit=async e=>{
    e.preventDefault();
    const name=handle.value.trim().replace(/^https?:\/\/(?:www\.)?instagram\.com\//i,'').replace(/\/?(?:\?.*)?$/,'').replace(/^@/,'');
    const id=advertiser.value.trim();
    if((!name&&!id)||(name&&!/^[\w.]{1,30}$/.test(name))||(id&&!/^\d{1,30}$/.test(id))){message.textContent='Enter a valid Instagram profile or numeric advertiser Page ID.';return;}
    if(report.children.length>=4){message.textContent='Remove a brand before adding another.';return;}
    const card=node('article'), remove=node('button','Remove');
    remove.onclick=()=>card.remove();
    card.append(node('h3',name?'@'+name:'Page '+id),remove);report.append(card);
    message.textContent='';
    async function load(label,fn){
      const section=node('section','Loading '+label+'…');card.append(section);
      try{section.textContent='';return await fn(section);}catch(err){section.textContent=label+' · '+err.message;}
    }
    const [posts,ads]=await Promise.all([name&&load('Instagram',s=>organic(s,name)),id&&load('Paid ads',s=>paid(s,id))]);
    if(Array.isArray(posts)&&Array.isArray(ads)){
      const norm=t=>(t||'').toLowerCase().replace(/\s+/g,' ').trim();
      const matches=posts.filter(p=>norm(p.caption).length>=30 && ads.some(a=>norm(a.copy)===norm(p.caption)));
      const box=node('details');box.append(node('summary','Identical post and ad copy ('+matches.length+')'));
      box.append(node('p','Possible creative reuse among retrieved items. A copy match alone cannot confirm a boosted post.'));
      for(const post of matches){
        const ad=ads.find(a=>norm(a.copy)===norm(post.caption));
        const line=node('p',post.caption.slice(0,100)+' · ');
        for(const [title,url] of [['Post',post.permalink],[' Ad','https://www.facebook.com/ads/library/?id='+encodeURIComponent(ad.id)]]){
          if(!/^https:\/\//i.test(url||''))continue;
          const link=node('a',title);link.href=url;link.target='_blank';link.rel='noreferrer';line.append(link);
        }
        box.append(line);
      }
      card.append(box);
    }
  };
};

window.mountBrandCompare('',null);
function openComparison() {
  if (location.hash === '#brand-compare') document.querySelector('#brand-compare')?.setAttribute('open','');
}
window.addEventListener('hashchange',openComparison);
openComparison();
