(() => {
'use strict';
const $=id=>document.getElementById(id);
const reactions=[
 ['The Hangover — counting cards','counting cards','confused person looking at computer'],
 ['Titanic — elderly Rose','tell us rose','person waiting looking at clock'],
 ['The Office — Michael Scott','no god please no','surprised person looking at laptop'],
 ['The Wolf of Wall Street — celebration','rookie numbers','office worker celebrating success'],
 ['Parks and Recreation — Ron Swanson','Ron Swanson','person unimpressed office meeting'],
 ['The Green Mile — tired','I am tired boss','tired person at desk'],
 ['Pulp Fiction — confused Vincent','Vincent Vega','person looking around confused'],
 ['Parks and Recreation — office meeting','Ron Swanson meeting','people talking office meeting'],
 ['Anchorman — Ron Burgundy','I am kind of a big deal','confident person presenting in office'],
 ['Interstellar — watching messages','Cooper messages','disappointed person looking at screen']
];
const groups=[
 ['Attribution',[[0,'Google and Meta both taking credit for the same sale.'],[0,'When the ROAS looks amazing but the bank balance disagrees.'],[6,'Me looking for the incremental revenue.'],[7,'When every channel reports that it drove the same customer.'],[3,'When GA4 finally agrees with the client’s spreadsheet.'],[5,'The agency explaining why three dashboards have three different answers.']]],
 ['Google Ads',[[4,'Google recommending a bigger budget as the solution to everything.'],[2,'When broad match discovers a whole new meaning for your keyword.'],[0,'Me checking the search terms after a broad match test.'],[9,'When the optimisation score goes up but performance goes down.'],[4,'When the exact match keyword is anything but exact.'],[2,'When your competitor starts bidding on your brand.']]],
 ['Meta Ads',[[3,'When the ad that took five minutes outperforms the six-week production.'],[4,'Meta giving the entire budget to the one creative you hate.'],[5,'When the learning phase starts again.'],[2,'Me opening Ads Manager after a bank holiday.'],[0,'When the winning ad has been rejected for no obvious reason.'],[2,'When a campaign finally stabilises and someone edits the budget.']]],
 ['Performance Max',[[8,'Performance Max finding the brand campaign.'],[2,'When PMax has spent your daily budget before your first coffee.'],[0,'Me trying to explain where Performance Max actually spent the money.'],[4,'When PMax makes its own video from your product images.'],[3,'When the brand exclusions finally work.'],[6,'Me checking the asset combinations after launch.']]],
 ['Budgets',[[7,'Every marketing department when the budget gets cut.'],[0,'When the client wants twice the revenue on half the spend.'],[3,'When the testing budget finally gets approved.'],[4,'When there’s £12 left and Google recommends another £500.'],[7,'The budget meeting after everyone has presented their wish list.'],[1,'When the budget gets approved the day the campaign ends.']]],
 ['Approvals',[[1,'Waiting for feedback on the creative we sent three weeks ago.'],[2,'When the client says the creative is approved, apart from a few minor changes.'],[1,'Waiting for the Black Friday creative to be approved. It’s January.'],[7,'When eight stakeholders have eight different versions of the headline.'],[5,'When the client approves version one after 14 rounds of feedback.'],[9,'When the final sign-off arrives at 4:59pm.']]],
 ['Creative testing',[[4,'When the ugly ad beats the beautifully designed one.'],[0,'When the client asks which ad won after 17 impressions.'],[9,'When everyone loves the creative except the target audience.'],[3,'When the first test actually produces a clear winner.'],[0,'When a creative test changes the hook, offer, audience and landing page.'],[2,'The creative team watching the performance team crop their masterpiece.']]],
 ['Reporting',[[5,'When the client asks for a report on the report.'],[1,'When the weekly report becomes a 47-slide presentation.'],[6,'Me looking for the conversions the platform says it generated.'],[4,'When the CEO asks why revenue is down compared with Black Friday.'],[0,'When the client wants an explanation for a 2% change in hourly ROAS.'],[2,'When the spreadsheet formula was wrong all along.']]],
 ['Agency life',[[5,'When the client asks for a quick catch-up at 4:55pm on Friday.'],[4,'When someone says the campaign just needs a little more awareness.'],[1,'Every marketing meeting that could have been an email.'],[8,'When the brief says make it go viral.'],[4,'When the client says their nephew can do it cheaper.'],[2,'When the campaign launches and nobody has tested the checkout.']]],
 ['E-commerce',[[0,'When traffic doubles and the conversion rate halves.'],[2,'When your best-selling product goes out of stock during the sale.'],[2,'When the feed disapproves half the catalogue overnight.'],[6,'When the sale ends but the old promo is still live.'],[3,'When the client finally fixes the mobile checkout.'],[0,'When the product with the highest ROAS has the lowest margin.']]]
];
const deck=Array.from({length:6},(_,j)=>groups.map((_,k)=>{const i=(k+j*3)%10;return {id:i+'-'+j,topic:groups[i][0],reaction:groups[i][1][j][0],caption:groups[i][1][j][1]};})).flat();
const channels=[['Instagram Reels','https://www.instagram.com/'],['Facebook Reels','https://business.facebook.com/'],['TikTok','https://www.tiktok.com/upload'],['LinkedIn','https://www.linkedin.com/'],['YouTube Shorts','https://studio.youtube.com/']];
let owner='',db=null,generation=0, batch=0,savedOnly=false,seen=new Set(),selected=new Set(),urls=[], currentIdea=null, request=null;
const el=(tag,txt)=>{const e=document.createElement(tag);if(txt!==undefined)e.textContent=txt;return e;};
function btn(label,fn){const e=el('button',label);e.type='button';e.onclick=()=>{if(owner)Promise.resolve().then(fn).catch(err=>alert(err.message||'Action failed.'));};return e;}
function link(label,url){const e=el('a',label);e.href=url;e.target='_blank';e.rel='noopener noreferrer';return e;}
function card(){const e=el('article');e.className='studio-card';return e;}
function get(key,fallback){try{return JSON.parse(localStorage.getItem('adsnoop-studio:'+owner+':'+key)||'null')??fallback;}catch{return fallback;}}
function save(key,value){localStorage.setItem('adsnoop-studio:'+owner+':'+key,JSON.stringify(value));}
function tab(id){if(!owner)return;if($('clip').disabled&&id!=='editor')return;document.querySelectorAll('.studio-tab').forEach(x=>x.hidden=x.id!==id);document.querySelectorAll('[data-tab]').forEach(x=>x.setAttribute('aria-current',x.dataset.tab===id?'page':'false'));if(id==='finder')showFinder();if(id==='editor')syncEditor();if(id==='library'||id==='queue')void refresh().catch(e=>alert(e.message));window.scrollTo({top:0,behavior:'instant'});}
document.querySelectorAll('[data-tab]').forEach(e=>e.onclick=()=>tab(e.dataset.tab));
function apply(j){if($('clip').disabled)return;currentIdea=j;$('caption').value=j.caption;$('post-copy').value=j.caption+' 👀 #AdSnoop';if(!$('clip').files?.length)$('source-link').value='';$('caption').dispatchEvent(new Event('input'));tab('editor');}
function searchFor(j){if($('clip').disabled)return;currentIdea=j;$('caption').value=j.caption;$('post-copy').value=j.caption+' 👀 #AdSnoop';$('caption').dispatchEvent(new Event('input'));$('scene-filter').value='all';$('scene-search').value='';onlySaved=false;tab('finder');}
function ideas(advance=false){
 if(!owner)return;const holder=$('idea-cards');holder.replaceChildren();
 const fav=new Set(get('favorites',[])),dismissed=new Set(get('dismissed',[]));
 const topic=$('topic').value, pool=deck.filter(j=>(topic==='all'||j.topic===topic)&&(savedOnly?fav.has(j.id):!dismissed.has(j.id)));
 if(!pool.length){holder.append(el('p','No matching ideas.'));return;}
 const day=new Date(),index=Math.floor(Date.UTC(day.getFullYear(),day.getMonth(),day.getDate())/86400000);
 const offset=(index*6+batch*6)%pool.length;
 let rotated=pool.slice(offset).concat(pool.slice(0,offset));
 if(!savedOnly&&advance){if(rotated.every(j=>seen.has(j.id)))seen.clear();rotated=rotated.filter(j=>!seen.has(j.id));}
 const rows=rotated.slice(0,6);if(advance)rows.forEach(j=>seen.add(j.id));
 for(const j of rows){const a=card();a.append(el('small',j.topic),el('h3',j.caption),el('p',reactions[j.reaction][0]),btn('Use caption',()=>apply(j)),btn('Find matching clips',()=>searchFor(j)),btn(fav.has(j.id)?'Unsave':'Save idea',()=>{fav.has(j.id)?fav.delete(j.id):fav.add(j.id);save('favorites',[...fav]);seen.clear();ideas();}),btn('Dismiss',()=>{dismissed.add(j.id);save('dismissed',[...dismissed]);seen.clear();ideas();}));holder.append(a);}
}
$('topic').append(new Option('All topics','all'),...groups.map(g=>new Option(g[0],g[0])));
$('topic').onchange=()=>{batch=0;seen.clear();ideas(true);};
$('more-ideas').onclick=()=>{batch++;ideas(true);};
$('show-saved').onclick=()=>{savedOnly=!savedOnly;seen.clear();$('show-saved').textContent=savedOnly?'All ideas':'Saved ideas';ideas();};
const filmScenes=[
  {
    "reaction": 0,
    "type": "confusion",
    "title": "The Hangover",
    "description": "Alan at the casino with equations around his face. Not the car conversation.",
    "caption": "Me trying to work out how Google and Meta both generated 100% of our revenue.",
    "url": "https://tenor.com/view/gambling-counting-cards-the-hangover-gif-7486319",
    "duration": 3,
    "cut": "whole",
    "evidence": "source-metadata",
    "reviewed": "2026-12-12"
  },
  {
    "reaction": 1,
    "type": "waiting",
    "title": "Titanic",
    "description": "Elderly Rose looking back, with the 84 years reaction.",
    "caption": "Waiting for the client to approve the Black Friday creative.",
    "url": "https://tenor.com/view/titanic-rose-it%27s-been-84-years-gif-7566571575645429423",
    "duration": 2.3,
    "cut": "whole",
    "evidence": "source-metadata",
    "reviewed": "2026-12-12"
  },
  {
    "reaction": 2,
    "type": "panic",
    "title": "The Office",
    "description": "Michael Scott's emphatic refusal; the short reaction has subtitles.",
    "caption": "When the client makes changes to your perfectly optimised campaign.",
    "url": "https://tenor.com/view/please-no-michael-scott-the-office-no-god-please-no-steve-carell-gif-3532257",
    "duration": 2.6,
    "cut": "whole",
    "evidence": "source-metadata",
    "reviewed": "2026-12-12"
  },
  {
    "reaction": 3,
    "type": "confidence",
    "title": "The Wolf of Wall Street",
    "description": "Mark Hanna insisting the numbers are too low.",
    "caption": "When the client sees a 5x ROAS and asks for 10x next month.",
    "url": "https://tenor.com/view/worlf-wall-street-pump-those-numbers-pump-those-numbers-up-rookie-numbers-those-are-rookie-numbers-gif-27568304",
    "duration": 3.9,
    "cut": "whole",
    "evidence": "source-metadata",
    "reviewed": "2026-12-12"
  },
  {
    "reaction": 5,
    "type": "frustration",
    "title": "The Green Mile",
    "description": "John Coffey looking exhausted behind bars.",
    "caption": "Me after explaining the difference between attributed and incremental revenue for the fifth time.",
    "url": "https://tenor.com/view/the-green-mile-john-coffey-i%27s-tired-boss-pestilence-gif-13545187948785856511",
    "duration": 4.2,
    "cut": "whole",
    "evidence": "source-metadata",
    "reviewed": "2026-12-12"
  },
  {
    "reaction": 8,
    "type": "confidence",
    "title": "Anchorman",
    "description": "Ron Burgundy boasting about his importance.",
    "caption": "Me after one campaign finally exits the learning phase.",
    "url": "https://tenor.com/view/anchorman-the-legend-of-ron-burgundy-will-ferrell-im-kind-of-a-big-deal-big-deal-gif-4382849",
    "duration": 1.8,
    "cut": "whole",
    "evidence": "source-metadata",
    "reviewed": "2026-12-12"
  },
  {
    "reaction": -1,
    "type": "confusion",
    "title": "The IT Crowd",
    "description": "Roy on the phone giving his usual technical advice.",
    "caption": "Every Google Ads support call when your performance drops.",
    "url": "https://tenor.com/view/it-crowd-chris-o-dowd-roy-have-you-tried-turning-it-off-and-on-again-off-gif-4711577",
    "duration": 1,
    "cut": "whole",
    "evidence": "source-metadata",
    "reviewed": "2026-12-12"
  },
  {
    "reaction": -1,
    "type": "frustration",
    "title": "The Devil Wears Prada",
    "description": "Miranda at her desk dismissing the conversation.",
    "caption": "When the client asks for six new creative concepts by tomorrow. Nothing else.",
    "url": "https://tenor.com/view/devil-wears-prada-meryl-streep-thats-all-bye-shoo-gif-4672616",
    "duration": 1.6,
    "cut": "whole",
    "evidence": "source-metadata",
    "reviewed": "2026-12-12"
  },
  {
    "reaction": -1,
    "type": "celebration",
    "title": "The Simpsons",
    "description": "Mr Burns holding his hands together in satisfaction.",
    "caption": "When the ad you made in five minutes beats the £10k creative.",
    "url": "https://tenor.com/view/excellent-gif-9818412599941093183",
    "duration": 1,
    "cut": "whole",
    "evidence": "source-metadata",
    "reviewed": "2026-12-12"
  }
];
function sourceSafe(url){try{const u=new URL(url);return u.protocol==='https:'&&['tenor.com','www.tenor.com','www.pexels.com','pexels.com','clip.cafe','www.clip.cafe','pixabay.com','www.pixabay.com','commons.wikimedia.org'].includes(u.hostname);}catch{return false;}}
function saveSource(s){const old=get('sources',[]);if(!old.some(x=>x.url===s.url))save('sources',[...old,s].slice(-100));savedSources();}
function useSource(s,caption){if(!sourceSafe(s.url))return;if($('clip').disabled)throw Error('Finish the current export first.');if($('clip').files?.length&&$('source-link').value!==s.url){if(!confirm('Switch to this scene reference? Your currently loaded clip will be removed.'))return;$('clip').value='';$('clip').dispatchEvent(new Event('change'));}$('source-link').value=s.url;const copy=caption||s.caption||currentIdea?.caption||$('caption').value;$('caption').value=copy;$('post-copy').value=copy+' 👀 #AdSnoop';$('caption').dispatchEvent(new Event('input'));tab('editor');$('status').textContent='Upload footage you have permission to reuse.';}
function savedSources(){const h=$('saved-sources');h.replaceChildren();const sources=get('sources',[]).filter(s=>sourceSafe(s.url));if(!sources.length)h.append(el('p','Save your favourite examples here.'));for(const s of sources){const a=card();a.append(el('h3',s.title));if(s.caption)a.append(el('p',s.caption));a.append(link('Watch saved reference ↗',s.url),btn('Use example',()=>useSource(s)),btn('Remove',()=>{save('sources',get('sources',[]).filter(x=>x.url!==s.url));savedSources();}));h.append(a);}}
let onlySaved=false;
const glyph={panic:'!',confusion:'?',waiting:'…',confidence:'↗',frustration:'×',celebration:'✳'};
function cutInfo(s){const n=el('div');n.className='reaction-cut';n.append(el('strong',s.duration.toFixed(1)+'s · Full reaction'),el('small',s.duration<2.5?'Very short — allow enough reading time; consider a longer licensed version.':'Use the whole matching clip. No extra trimming needed.'),el('small','Source description and duration checked; preview before using.'));return n;}
function sceneVisual(s,copy){const v=el('div');v.className='scene-example';v.dataset.reaction=s.type;v.append(el('p',copy));const tile=link('',s.url);tile.className='scene-title-tile';tile.setAttribute('aria-label','Watch scene from '+s.title);tile.append(el('span',glyph[s.type]||'▶'),el('strong',s.title),el('small',s.duration.toFixed(1)+' SEC · OPEN TO WATCH'));v.append(tile);const eyes=el('div','◉ ◉');eyes.className='sample-eyes';v.append(eyes);return v;}
function actionsFor(s,copy){const a=el('div');a.className='scene-actions';const watch=link('▶ Watch exact reaction',s.url);watch.className='scene-watch';const saved=get('sources',[]).some(x=>x.url===s.url);const bookmark=btn(saved?'✓ Saved':'＋ Save',()=>{if(saved)save('sources',get('sources',[]).filter(x=>x.url!==s.url));else saveSource({...s,caption:copy});savedSources();showFilms();});bookmark.setAttribute('aria-pressed',String(saved));a.append(watch,btn('Create meme →',()=>useSource(s,copy)),bookmark);return a;}
function showFilms(){
 if(!owner)return;const h=$('film-cards'),feature=$('featured-scene');h.replaceChildren();feature.replaceChildren();
 const matched=currentIdea?.reaction,filter=$('scene-filter').value,q=$('scene-search').value.trim().toLowerCase(),saved=get('sources',[]);
 $('scene-saved').setAttribute('aria-pressed',String(onlySaved));$('reaction-pills').querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.filter===filter)));
 const rows=filmScenes.filter(s=>(filter==='all'||s.type===filter)&&(!onlySaved||saved.some(x=>x.url===s.url))&&(!q||[s.title,s.caption,s.description,s.type].join(' ').toLowerCase().includes(q))).sort((a,b)=>Number(b.reaction===matched)-Number(a.reaction===matched));
 const top=matched!==undefined?rows.find(s=>s.reaction===matched):(()=>{const best=rows.filter(s=>s.duration>=2.5);return best[Math.floor(Date.now()/86400000)%Math.max(1,best.length)]||rows[0];})();
 feature.hidden=!!q||filter!=='all'||onlySaved||!top;
 if(!feature.hidden){const copy=top.reaction===matched?currentIdea.caption:top.caption;const intro=el('div');intro.className='feature-copy';intro.append(el('small','TODAY’S INSPIRATION'),el('h2',copy),el('p',top.title+' · '+top.description),cutInfo(top),actionsFor(top,copy));feature.append(intro,sceneVisual(top,copy));}
 for(const s of rows){const a=card(),copy=s.reaction===matched?currentIdea.caption:s.caption;const details=el('div');details.className='scene-details';details.append(el('small',s.reaction===matched?'MATCHED TO YOUR IDEA':s.type.toUpperCase()),el('h3',s.title),el('p',s.description),cutInfo(s),actionsFor(s,copy));a.append(sceneVisual(s,copy),details);h.append(a);}
 if(!rows.length){const empty=el('div');empty.className='empty-state';empty.append(el('h3','No examples found'),el('p','Try a different search or reset the filters.'),btn('Clear filters',()=>{$('scene-search').value='';$('scene-filter').value='all';onlySaved=false;showFilms();}));h.append(empty);}
}
function showFinder(){if(!owner)return;const chosen=$('chosen-idea');chosen.hidden=!currentIdea;chosen.textContent=currentIdea?'Your selected caption: '+currentIdea.caption:'';showFilms();}
for(const opt of $('scene-filter').options){const b=btn(opt.textContent,()=>{$('scene-filter').value=opt.value;showFilms();});b.dataset.filter=opt.value;$('reaction-pills').append(b);}
$('scene-filter').onchange=showFilms;$('scene-search').oninput=showFilms;$('scene-saved').onclick=()=>{onlySaved=!onlySaved;showFilms();};
let aiRequest=null,aiEnabled=false;
async function aiFetch(method,body,signal){const token=await window.Clerk.session?.getToken();if(!token)throw Error('Sign in again to use ChatGPT.');const res=await fetch('/api/content-studio/generate',{method,headers:{Authorization:'Bearer '+token,...(body?{'Content-Type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{}),cache:'no-store',signal});const data=await res.json();if(!res.ok)throw Error(data.error||'Generation unavailable.');return data;}
async function initAI(){const gen=generation;try{const data=await aiFetch('GET');if(gen!==generation||!owner)return;aiEnabled=data.enabled===true;$('ai-state').textContent=aiEnabled?'Ready':'Not connected';$('ai-status').textContent=aiEnabled?'Three ideas per request. Your brief is sent to OpenAI only when you generate.':'Connect an OpenAI API key and enable generation in Render. Your existing ideas still work without it.';$('ai-generate').disabled=!aiEnabled;}catch{if(gen===generation){$('ai-state').textContent='Unavailable';$('ai-status').textContent='Generation unavailable. Your curated library still works.';}}}
$('ai-generate').onclick=async()=>{if(!owner||!aiEnabled||aiRequest)return;const gen=generation,controller=new AbortController();aiRequest=controller;$('ai-generate').disabled=true;$('ai-status').textContent='Writing captions and matching reactions…';$('ai-results').hidden=true;$('ai-results').replaceChildren();
try{const data=await aiFetch('POST',{topic:$('ai-topic').value,brief:$('ai-brief').value.trim()},controller.signal);if(gen!==generation||!owner)return;for(const idea of data.ideas||[]){const s=filmScenes.find(x=>x.url.split('-').at(-1)===idea.reactionId);if(!s||typeof idea.caption!=='string'||idea.caption.length>110)continue;const a=card(),d=el('div');d.className='scene-details';d.append(el('small','GENERATED IDEA'),el('h3',s.title),el('p',idea.reason),cutInfo(s),actionsFor(s,idea.caption));a.append(sceneVisual(s,idea.caption),d);$('ai-results').append(a);}$('ai-results').hidden=false;$('ai-status').textContent='Review the suggested reaction and save or create your favourite.';}catch(err){if(gen===generation)$('ai-status').textContent=err.message;}finally{if(aiRequest===controller){aiRequest=null;$('ai-generate').disabled=!aiEnabled;}}};
function syncEditor(){const src=$('source-link').value.trim(),r=$('editor-reference');r.replaceChildren();r.hidden=!sourceSafe(src);if(!r.hidden){const s=filmScenes.find(x=>x.url===src);r.append(el('strong',s?s.title+' · '+s.duration.toFixed(1)+'s':'Selected source'),link('Watch exact reaction ↗',src));if(s){const hint=el('p',s.description+' Use the full matching MP4 if you have reuse rights.');hint.className='reference-note';r.append(hint);}}$('caption-count').textContent=$('caption').value.length+' / 180';$('layout-choices').querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.fit===$('fit').value)));}
const draftFields=['caption','post-copy','source-link','fit','caption-size','caption-weight','zoom','pan-x','pan-y','branding'];
const draftDefaults={'caption':'','post-copy':'','source-link':'',fit:'classic','caption-size':'100','caption-weight':'500',zoom:'100','pan-x':'50','pan-y':'50',branding:'eyes'};
function resetDraft(){for(const key of draftFields)$(key).value=draftDefaults[key];}
function storeDraft(){if(owner){const d={};for(const key of draftFields)d[key]=$(key).value;try{save('draft',d);}catch{}}}
function restoreDraft(){const d=get('draft',null);if(d)for(const key of draftFields){if(typeof d[key]==='string')$(key).value=d[key];}$('caption').dispatchEvent(new Event('input'));syncEditor();}
for(const key of draftFields)$(key).addEventListener('input',()=>{syncEditor();storeDraft();});
$('layout-choices').querySelectorAll('button').forEach(b=>b.onclick=()=>{if($('clip').disabled)return;$('fit').value=b.dataset.fit;$('fit').dispatchEvent(new Event('input'));});
function newMeme(){if($('clip').disabled)return;if(($('caption').value||$('clip').files?.length)&&!confirm('Start a new meme? This replaces your current draft, but exported videos are kept.'))return;currentIdea=null;$('clip').value='';$('clip').dispatchEvent(new Event('change'));resetDraft();$('caption').dispatchEvent(new Event('input'));tab('editor');}
$('new-meme').onclick=newMeme;$('library-new').onclick=newMeme;$('queue-back').onclick=()=>tab('library');$('back-discover').onclick=()=>tab('finder');$('caption-ideas').onclick=()=>tab('daily');
function openDB(id){return new Promise((resolve,reject)=>{const r=indexedDB.open('adsnoop-content-studio-web-'+id,1);r.onupgradeneeded=()=>{r.result.createObjectStore('videos',{keyPath:'id'});r.result.createObjectStore('jobs',{keyPath:'id'});};r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);});}
function store(name,mode,op){return new Promise((resolve,reject)=>{if(!owner||!db){reject(Error('Local library unavailable'));return;}const tx=db.transaction(name,mode),r=op(tx.objectStore(name));tx.oncomplete=()=>resolve(r.result);tx.onerror=()=>reject(tx.error||r.error);tx.onabort=()=>reject(tx.error||Error('Storage aborted'));});}
const all=name=>store(name,'readonly',s=>s.getAll()),put=(name,obj)=>store(name,'readwrite',s=>s.put(obj)),del=(name,id)=>store(name,'readwrite',s=>s.delete(id));
function download(item){const url=URL.createObjectURL(item.blob),a=el('a');a.href=url;a.download=item.name;a.click();setTimeout(()=>URL.revokeObjectURL(url),3000);}
async function refresh(){if(!db||!owner)return;const gen=generation,[videos,jobs]=await Promise.all([all('videos'),all('jobs')]);if(gen!==generation)return;urls.forEach(URL.revokeObjectURL);urls=[];const library=$('library-cards'),queue=$('queue-cards');$('library-count').textContent=videos.length;$('queue-count').textContent=jobs.filter(j=>!j.posted).length;library.replaceChildren();queue.replaceChildren();if(!videos.length)library.append(el('p','No videos yet. Render a meme to start.'));if(!jobs.length)queue.append(el('p','Select videos and channels in the content library.'));
 for(const item of videos){const a=card(),check=el('input');check.type='checkbox';check.checked=selected.has(item.id);check.setAttribute('aria-label','Select '+item.caption);check.onchange=()=>check.checked?selected.add(item.id):selected.delete(item.id);const video=el('video'),url=URL.createObjectURL(item.blob);urls.push(url);video.src=url;video.controls=true;video.preload='metadata';video.playsInline=true;const text=el('textarea');text.value=item.post||'';text.setAttribute('aria-label','Social caption');a.append(check,el('h3',item.caption),video,text,btn('Save caption',()=>put('videos',{...item,post:text.value})),btn('Download',()=>download(item)),btn('Delete',async()=>{if(!confirm('Delete this video and its posting tasks?'))return;for(const j of jobs.filter(j=>j.videoId===item.id))await del('jobs',j.id);await del('videos',item.id);selected.delete(item.id);await refresh();}));library.append(a);}
 for(const job of jobs){const item=videos.find(x=>x.id===job.videoId);if(!item)continue;const a=card(),text=el('textarea');text.value=job.post||'';text.setAttribute('aria-label','Channel caption');a.append(el('h3',job.channel),el('p',item.caption),el('p',job.posted?'Marked posted':'Ready to review'),text,btn('Save caption',()=>put('jobs',{...job,post:text.value})),btn('Copy caption',()=>navigator.clipboard.writeText(text.value)),btn('Download video',()=>download(item)),link('Open '+job.channel,channels.find(c=>c[0]===job.channel)[1]),btn(job.posted?'Mark pending':'Mark posted',async()=>{await put('jobs',{...job,post:text.value,posted:!job.posted});await refresh();}),btn('Remove',async()=>{await del('jobs',job.id);await refresh();}));queue.append(a);}
}
for(const [name] of channels){const label=el('label'),check=el('input');check.type='checkbox';check.value=name;label.append(check,document.createTextNode(name));$('channel-options').append(label);}
$('queue-selected').onclick=async()=>{try{const dest=[...$('channel-options').querySelectorAll('input:checked')].map(x=>x.value),videos=await all('videos'),jobs=await all('jobs');if(!dest.length||!selected.size){alert('Select videos and channels first.');return;}for(const v of videos.filter(v=>selected.has(v.id)))for(const channel of dest){const id=v.id+':'+channel;if(!jobs.some(j=>j.id===id))await put('jobs',{id,videoId:v.id,channel,post:v.post,posted:false});}selected.clear();tab('queue');}catch(e){alert(e.message);}};
window.addEventListener('studio:rendered',async e=>{if(!owner||!db)return;try{await put('videos',{id:crypto.randomUUID(),...e.detail});await refresh();$('status').textContent+=' Saved in your content library.';}catch{$('status').textContent+=' Library save failed; download the video now.';}});
function lock(){generation++;owner='';aiRequest?.abort();aiRequest=null;aiEnabled=false;$('ai-generate').disabled=true;$('ai-state').textContent='Checking availability';$('ai-status').textContent='Checking availability…';$('ai-brief').value='';$('ai-results').replaceChildren();$('ai-results').hidden=true;request?.abort();db?.close();db=null;selected.clear();seen.clear();urls.forEach(URL.revokeObjectURL);urls=[];for(const id of ['library-cards','queue-cards','idea-cards','saved-sources'])$(id).replaceChildren();$('film-cards').replaceChildren();$('chosen-idea').hidden=true;$('chosen-idea').textContent='';resetDraft();$('library-count').textContent='0';$('queue-count').textContent='0';currentIdea=null;onlySaved=false;$('scene-search').value='';$('scene-filter').value='all';$('featured-scene').replaceChildren();}
window.addEventListener('studio:locked',lock);
window.addEventListener('studio:allowed',async e=>{lock();owner=e.detail.userId;void initAI();const gen=generation;try{const handle=await openDB(owner);if(gen!==generation){handle.close();return;}db=handle;restoreDraft();ideas(true);savedSources();tab('finder');await refresh();}catch(err){$('status').textContent='Local storage unavailable. You can still download individual exports.';restoreDraft();ideas(true);tab('finder');}});
})();
