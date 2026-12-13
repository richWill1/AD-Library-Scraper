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
const channels=[['Instagram Reels','https://www.instagram.com/'],['Instagram Stories','https://www.instagram.com/'],['Instagram Feed','https://www.instagram.com/'],['Facebook Reels','https://business.facebook.com/'],['TikTok','https://www.tiktok.com/upload'],['LinkedIn','https://www.linkedin.com/'],['YouTube Shorts','https://studio.youtube.com/']];
let owner='',db=null,generation=0, batch=0,savedOnly=false,seen=new Set(),selected=new Set(),urls=[], currentIdea=null, request=null;
const el=(tag,txt)=>{const e=document.createElement(tag);if(txt!==undefined)e.textContent=txt;return e;};
function btn(label,fn){const e=el('button',label);e.type='button';e.onclick=()=>{if(owner)Promise.resolve().then(fn).catch(err=>alert(err.message||'Action failed.'));};return e;}
function link(label,url){const e=el('a',label);e.href=url;e.target='_blank';e.rel='noopener noreferrer';return e;}
function card(){const e=el('article');e.className='studio-card';return e;}
function get(key,fallback){try{return JSON.parse(localStorage.getItem('adsnoop-studio:'+owner+':'+key)||'null')??fallback;}catch{return fallback;}}
function save(key,value){localStorage.setItem('adsnoop-studio:'+owner+':'+key,JSON.stringify(value));}
const tabSlugs={planner:'planner',bank:'ideas',finder:'discover',daily:'captions',editor:'editor',library:'videos',queue:'publishing'};
function tabFromUrl(){const slug=new URL(location.href).searchParams.get('tab');return Object.keys(tabSlugs).find(id=>tabSlugs[id]===slug)||'planner';}
function updateTabUrl(id,mode='push'){const u=new URL(location.href);u.searchParams.set('tab',tabSlugs[id]);if(u.href!==location.href)history[mode==='replace'?'replaceState':'pushState'](null,'',u.href);}
function closeMobileMenu(restoreFocus=false){$('mobile-more-panel').hidden=true;$('mobile-more').setAttribute('aria-expanded','false');if(restoreFocus)$('mobile-more').focus();}
function toggleMobileMenu(){if(!owner||$('clip').disabled)return;const open=$('mobile-more-panel').hidden;$('mobile-more-panel').hidden=!open;$('mobile-more').setAttribute('aria-expanded',String(open));}
$('mobile-more').onclick=toggleMobileMenu;
$('mobile-menu-close').onclick=()=>closeMobileMenu(true);
$('mobile-new-content').onclick=()=>{closeMobileMenu();newMeme();};
document.addEventListener('pointerdown',e=>{if(!$('mobile-more-panel').hidden&&!$('mobile-studio-nav').contains(e.target))closeMobileMenu();});
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!$('mobile-more-panel').hidden)closeMobileMenu(true);});
window.matchMedia('(max-width:760px)').addEventListener('change',()=>closeMobileMenu());
function tab(id,mode='push'){if(!owner||!Object.hasOwn(tabSlugs,id))return;if($('clip').disabled&&id!=='editor'){updateTabUrl('editor','replace');return;}closeMobileMenu();$('mobile-more').dataset.sectionActive=String(['bank','daily','queue'].includes(id));updateTabUrl(id,mode);document.querySelectorAll('.studio-tab').forEach(x=>x.hidden=x.id!==id);document.querySelectorAll('[data-tab]').forEach(x=>x.setAttribute('aria-current',x.dataset.tab===id?'page':'false'));if(id==='finder')showFinder();if(id==='planner')renderPlanner();if(id==='bank')renderBank();if(id==='editor')syncEditor();if(id==='library'||id==='queue')void refresh().catch(e=>alert(e.message));window.scrollTo({top:0,behavior:'instant'});const nav=$('studio-tabs'),active=nav.querySelector('[aria-current=page]');if(active&&nav.scrollWidth>nav.clientWidth){nav.scrollLeft+=active.getBoundingClientRect().left-nav.getBoundingClientRect().left-(nav.clientWidth-active.offsetWidth)/2;}}
window.addEventListener('popstate',()=>{if(owner)tab(tabFromUrl(),'replace');});
document.querySelectorAll('[data-tab]').forEach(e=>e.onclick=()=>{if(e.dataset.tab==='planner'&&window.matchMedia('(max-width:760px)').matches&&!$('clip').disabled)planToday();tab(e.dataset.tab);});
function apply(j){if($('clip').disabled)return;currentIdea=j;$('caption').value=j.caption;$('post-copy').value=j.caption+' 👀';if(!$('clip').files?.length)$('source-link').value='';$('caption').dispatchEvent(new Event('input'));tab('editor');}
function searchFor(j){if($('clip').disabled)return;currentIdea=j;$('caption').value=j.caption;$('post-copy').value=j.caption+' 👀';$('caption').dispatchEvent(new Event('input'));$('scene-filter').value='all';$('scene-search').value='';onlySaved=false;tab('finder');}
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
const cafeScenes=[
  {
    "reaction": 2,
    "type": "panic",
    "title": "The Office",
    "url": "https://clip.cafe/the-office-2005/hi-mi-no-god/",
    "description": "Michael's alarmed refusal; isolate his reaction after the greeting.",
    "caption": "When someone edits your perfectly optimised campaign.",
    "provider": "Clip.Cafe",
    "cut": "review",
    "evidence": "indexed scene transcript/title"
  },
  {
    "reaction": 1,
    "type": "waiting",
    "title": "Titanic",
    "url": "https://clip.cafe/titanic-1997/tell-us-rose/",
    "description": "Find Rose's remark about the decades that have passed; end after her reaction.",
    "caption": "Waiting for the client to approve the creative.",
    "provider": "Clip.Cafe",
    "cut": "review",
    "evidence": "indexed scene transcript/title"
  },
  {
    "reaction": 3,
    "type": "confidence",
    "title": "The Wolf of Wall Street",
    "url": "https://clip.cafe/the-wolf-of-wall-street-2013/you-gotta-stay-relax/",
    "description": "Use the moment the experienced broker dismisses the other man's numbers as too low.",
    "caption": "When the client sees 5x ROAS and asks for 10x.",
    "provider": "Clip.Cafe",
    "cut": "review",
    "evidence": "indexed scene transcript/title"
  },
  {
    "reaction": 5,
    "type": "frustration",
    "title": "The Green Mile",
    "url": "https://clip.cafe/the-green-mile-1999/im-tired-boss-s1/",
    "description": "Focus on John's exhausted opening response, not the longer emotional monologue.",
    "caption": "Me explaining attribution for the fifth time.",
    "provider": "Clip.Cafe",
    "cut": "review",
    "evidence": "indexed scene transcript/title"
  },
  {
    "reaction": 8,
    "type": "confidence",
    "title": "Anchorman",
    "url": "https://clip.cafe/anchorman-the-legend-of-ron-burgundy-2004/im-very-happy-you/",
    "description": "Find Ron's boast about his importance in the conversation.",
    "caption": "Me after one campaign finally exits the learning phase.",
    "provider": "Clip.Cafe",
    "cut": "review",
    "evidence": "indexed scene transcript/title"
  },
  {
    "reaction": -1,
    "type": "frustration",
    "title": "The IT Crowd",
    "url": "https://clip.cafe/the-it-crowd-20062013/hello-i-t-have-tried-turning-off-on-again/",
    "description": "Keep Roy's familiar troubleshooting question.",
    "caption": "Every Google Ads support call when performance drops.",
    "provider": "Clip.Cafe",
    "cut": "review",
    "evidence": "indexed scene transcript/title"
  },
  {
    "reaction": -1,
    "type": "frustration",
    "title": "The Devil Wears Prada",
    "url": "https://clip.cafe/the-devil-wears-prada-2006/thats-all-s30/",
    "description": "Miranda's dismissal; transcript locates the line at 1.000–2.292s. Review the complete three-second clip.",
    "caption": "When the client asks for six concepts by tomorrow.",
    "duration": 3,
    "provider": "Clip.Cafe",
    "cut": "review",
    "evidence": "indexed scene transcript/title"
  },
  {
    "reaction": 0,
    "type": "confusion",
    "title": "The Office — no idea",
    "url": "https://clip.cafe/the-office-2005/has-been-on-the-entire-time/",
    "description": "Find the speaker's admission that they have no idea; cut around that response.",
    "caption": "Me trying to reconcile Google and Meta revenue.",
    "provider": "Clip.Cafe",
    "cut": "review",
    "evidence": "indexed scene transcript/title"
  },
  {
    "reaction": 6,
    "type": "confusion",
    "title": "The Office — what is happening?",
    "url": "https://clip.cafe/the-office-2005/good-game-meredith/",
    "description": "Find the bewildered question about what is happening in the room.",
    "caption": "Me checking the search terms after a broad match test.",
    "provider": "Clip.Cafe",
    "cut": "review",
    "evidence": "indexed scene transcript/title"
  },
  {
    "reaction": 4,
    "type": "frustration",
    "title": "The Green Mile — exhausted",
    "url": "https://clip.cafe/the-green-mile-1999/awful-tired-now-boss/",
    "description": "Isolate the exhausted response.",
    "caption": "Me after the fifth urgent request on Friday.",
    "provider": "Clip.Cafe",
    "cut": "review",
    "evidence": "indexed scene transcript/title"
  },
  {
    "reaction": -1,
    "type": "celebration",
    "title": "The Simpsons",
    "url": "https://clip.cafe/the-simpsons-1989/its-excellent/",
    "description": "Find Burns' satisfied response; preview before choosing the cut.",
    "caption": "When the cheap ad beats the expensive creative.",
    "provider": "Clip.Cafe",
    "cut": "review",
    "evidence": "indexed scene transcript/title"
  }
];
const allFilmScenes=[...cafeScenes,...filmScenes];
function sourceSafe(url){try{const u=new URL(url);return u.protocol==='https:'&&['tenor.com','www.tenor.com','www.pexels.com','pexels.com','clip.cafe','www.clip.cafe','pixabay.com','www.pixabay.com','commons.wikimedia.org'].includes(u.hostname);}catch{return false;}}
function saveSource(s){const old=get('sources',[]);if(!old.some(x=>x.url===s.url))save('sources',[...old,s].slice(-100));savedSources();}
function useSource(s,caption){if(!sourceSafe(s.url))return;setCreationMode('video');if($('clip').disabled)throw Error('Finish the current export first.');if($('clip').files?.length&&$('source-link').value!==s.url){if(!confirm('Switch to this scene reference? Your currently loaded clip will be removed.'))return;$('clip').value='';$('clip').dispatchEvent(new Event('change'));}$('source-link').value=s.url;const copy=caption||s.caption||currentIdea?.caption||$('caption').value;$('caption').value=copy;$('post-copy').value=copy+' 👀';$('caption').dispatchEvent(new Event('input'));tab('editor');$('status').textContent='Upload footage you have permission to reuse.';}
function savedSources(){const h=$('saved-sources');h.replaceChildren();const sources=get('sources',[]).filter(s=>sourceSafe(s.url));if(!sources.length)h.append(el('p','Save your favourite examples here.'));for(const s of sources){const a=card();a.append(el('h3',s.title));if(s.caption)a.append(el('p',s.caption));a.append(link('Watch saved reference ↗',s.url),btn('Use example',()=>useSource(s)),btn('Remove',()=>{save('sources',get('sources',[]).filter(x=>x.url!==s.url));savedSources();}));h.append(a);}}
let onlySaved=false;
const glyph={panic:'!',confusion:'?',waiting:'…',confidence:'↗',frustration:'×',celebration:'✳'};
function cutInfo(s){const n=el('div');n.className='reaction-cut';if(s.provider==='Clip.Cafe'){n.append(el('strong',s.duration?s.duration.toFixed(1)+'s · Source duration':'Scene · Review cut'),el('small',s.description),el('small','Scene reference indexed; playback and cut must be checked.'));return n;}n.append(el('strong',s.duration.toFixed(1)+'s · Full reaction'),el('small',s.duration<2.5?'Very short — allow enough reading time; consider a longer licensed version.':'Use the whole matching clip. No extra trimming needed.'),el('small','Source description and duration checked; preview before using.'));return n;}
function sceneVisual(s,copy){const v=el('div');v.className='scene-example';v.dataset.reaction=s.type;v.append(el('p',copy));const tile=link('',s.url);tile.className='scene-title-tile';tile.setAttribute('aria-label','Watch scene from '+s.title);tile.append(el('span',glyph[s.type]||'▶'),el('strong',s.title),el('small',(s.duration?s.duration.toFixed(1)+' SEC':'SCENE')+' · '+(s.provider||'TENOR').toUpperCase()));v.append(tile);const eyes=el('div','◉ ◉');eyes.className='sample-eyes';v.append(eyes);return v;}
function actionsFor(s,copy){const a=el('div');a.className='scene-actions';const watch=link('▶ Watch exact reaction',s.url);watch.className='scene-watch';const saved=get('sources',[]).some(x=>x.url===s.url);const bookmark=btn(saved?'✓ Saved':'＋ Save',()=>{if(saved)save('sources',get('sources',[]).filter(x=>x.url!==s.url));else saveSource({...s,caption:copy});savedSources();showFilms();});bookmark.setAttribute('aria-pressed',String(saved));a.append(watch,btn('Create meme →',()=>useSource(s,copy)),bookmark);return a;}
function showFilms(){
 if(!owner)return;const h=$('film-cards'),feature=$('featured-scene');h.replaceChildren();feature.replaceChildren();
 const matched=currentIdea?.reaction,filter=$('scene-filter').value,q=$('scene-search').value.trim().toLowerCase(),saved=get('sources',[]);
 $('scene-saved').setAttribute('aria-pressed',String(onlySaved));$('reaction-pills').querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.filter===filter)));
 const rows=(q||onlySaved?allFilmScenes:cafeScenes).filter(s=>(filter==='all'||s.type===filter)&&(!onlySaved||saved.some(x=>x.url===s.url))&&(!q||[s.title,s.caption,s.description,s.type].join(' ').toLowerCase().includes(q))).sort((a,b)=>Number(b.reaction===matched)-Number(a.reaction===matched));
 const top=matched!==undefined?rows.find(s=>s.reaction===matched):(()=>{const best=rows.filter(s=>!s.duration||s.duration>=2.5);return best[Math.floor(Date.now()/86400000)%Math.max(1,best.length)]||rows[0];})();
 feature.hidden=!!q||filter!=='all'||onlySaved||!top;
 if(!feature.hidden){const copy=currentIdea?.caption||top.caption;const intro=el('div');intro.className='feature-copy';intro.append(el('small','TODAY’S INSPIRATION'),el('h2',copy),el('p',top.title+' · '+top.description),cutInfo(top),actionsFor(top,copy));feature.append(intro,sceneVisual(top,copy));}
 for(const s of rows){const a=card(),copy=currentIdea?.caption||s.caption;const details=el('div');details.className='scene-details';details.append(el('small',(s.provider||'Tenor')+' · '+(s.reaction===matched?'MATCHED':s.type.toUpperCase())),el('h3',s.title),el('p',s.description),cutInfo(s),actionsFor(s,copy));a.append(sceneVisual(s,copy),details);h.append(a);}
 const search=el('div');search.className='scene-actions';const query=q||({panic:'no god please no',confusion:'what is going on',waiting:'how long',confidence:'rookie numbers',frustration:'tired boss',celebration:'we did it'}[filter==='all'?clipMood(currentIdea?.caption||'', ''):filter]);search.append(link('Search more on Clip.Cafe ↗','https://clip.cafe/s/'+encodeURIComponent(query)+'/'));h.append(search);if(!rows.length){const empty=el('div');empty.className='empty-state';empty.append(el('h3','No examples found'),el('p','Try a different search or reset the filters.'),btn('Clear filters',()=>{$('scene-search').value='';$('scene-filter').value='all';onlySaved=false;showFilms();}));h.append(empty);}
}
function showFinder(){if(!owner)return;const chosen=$('chosen-idea');chosen.hidden=!currentIdea;chosen.textContent=currentIdea?'Your selected caption: '+currentIdea.caption:'';showFilms();}
for(const opt of $('scene-filter').options){const b=btn(opt.textContent,()=>{$('scene-filter').value=opt.value;showFilms();});b.dataset.filter=opt.value;$('reaction-pills').append(b);}
$('scene-filter').onchange=showFilms;$('scene-search').oninput=showFilms;$('scene-saved').onclick=()=>{onlySaved=!onlySaved;showFilms();};
let aiRequest=null,aiEnabled=false;
async function aiFetch(method,body,signal){const token=await window.Clerk.session?.getToken();if(!token)throw Error('Sign in again to use ChatGPT.');const res=await fetch('/api/content-studio/generate',{method,headers:{Authorization:'Bearer '+token,...(body?{'Content-Type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{}),cache:'no-store',signal});const data=await res.json();if(!res.ok)throw Error(data.error||'Generation unavailable.');return data;}
async function initAI(){const gen=generation;try{const data=await aiFetch('GET');if(gen!==generation||!owner)return;aiEnabled=data.enabled===true;$('ai-state').textContent=aiEnabled?'Ready':'Not connected';$('ai-status').textContent=aiEnabled?'One creative match per request. Live scene search is optional and incurs API search charges.':'Connect an OpenAI API key and enable generation in Render. Your existing ideas still work without it.';$('ai-generate').disabled=!aiEnabled;}catch{if(gen===generation){$('ai-state').textContent='Unavailable';$('ai-status').textContent='Generation unavailable. Your curated library still works.';}}}

const recentKey='creative-usage-v1';
function recentCreative(){const rows=get(recentKey,[]);return (Array.isArray(rows)?rows:[]).filter(x=>x&&typeof x.source==='string'&&typeof x.caption==='string').slice(0,40);}
function sourceFamily(url){try{const u=new URL(url);if(u.hostname==='imgflip.com')return u.pathname;const s=allFilmScenes.find(x=>x.url===url);if(s)return s.title.toLowerCase().split(' — ')[0].replace(/[^a-z0-9]+/g,'-');if(u.hostname.replace(/^www\./,'')==='clip.cafe')return (u.pathname.split('/')[1]||'').replace(/-\d{4,8}$/,'');return url;}catch{return url||'';}}
function creativeUsed(s,history){return history.some(x=>x.source&&s.url&&(x.source===s.url||sourceFamily(x.source)===sourceFamily(s.url)));}
function rememberCreative(item){const hist=recentCreative();const entry={source:String(item.source||'').slice(0,350),caption:String(item.caption||'').slice(0,180),kind:item.kind==='image'?'meme':'video',date:new Date().toISOString()};try{save(recentKey,[entry,...hist].slice(0,40));}catch{}}

const memeFallback=[
 ['181913649','Drake Hotline Bling','30b1gx.jpg'],['112126428','Distracted Boyfriend','1ur9b0.jpg'],['87743020','Two Buttons','1g8my4.jpg'],['97984','Disaster Girl','23ls.jpg'],['4087833','Waiting Skeleton','2fm6x.jpg'],['80707627','Sad Pablo Escobar','1c1uej.jpg'],['101470','Ancient Aliens','26am.jpg'],['505705955','Absolute Cinema','8d317n.png'],['188390779','Woman Yelling At Cat','345v97.jpg'],['177682295','You Guys are Getting Paid','2xscjb.png'],['102156234','Mocking Spongebob','1otk96.jpg'],['67452763','Squidward window','145qvv.jpg'],['129242436','Change My Mind','24y43o.jpg'],['61579','One Does Not Simply','1bij.jpg'],['135256802','Epic Handshake','28j0te.jpg']
].map(([id,title,file])=>({id:'meme-'+id,title,image:'https://i.imgflip.com/'+file,url:'https://imgflip.com/memegenerator/'+id,description:title+' meme template',kind:'meme'}));
let memeTemplates=memeFallback,memeLoaded=false,memeLoading=null,memeLimit=8,memeRanked=[];
function validTemplate(x){return x&&typeof x.id==='string'&&/^\d{1,15}$/.test(x.id)&&typeof x.name==='string'&&x.name.length<=100&&typeof x.url==='string'&&/^https:\/\/i\.imgflip\.com\/[a-z0-9]+\.(?:jpg|jpeg|png|webp)$/i.test(x.url)&&!/(9\/11|hitler|nazi)/i.test(x.name);}
async function loadMemeTemplates(){if(memeLoaded)return memeTemplates;if(memeLoading)return memeLoading;memeLoading=(async()=>{try{const res=await fetch('https://api.imgflip.com/get_memes?type=image',{credentials:'omit',signal:AbortSignal.timeout(7000)});if(!res.ok)throw Error('Template service unavailable');const data=await res.json();const rows=(Array.isArray(data?.data?.memes)?data.data.memes:[]).filter(validTemplate).slice(0,100).map(x=>({id:'meme-'+x.id,title:x.name,image:x.url,url:'https://imgflip.com/memegenerator/'+x.id,description:x.name+' meme template ('+Math.min(20,Math.max(1,Number(x.box_count)||1))+' caption boxes)',kind:'meme'}));if(rows.length){memeTemplates=rows;memeLoaded=true;}}catch{}finally{memeLoading=null;}return memeTemplates;})();return memeLoading;}
function memeCard(s,caption,reason,choose){const a=el('article');a.className='meme-template-card';const image=el('img');image.src=s.image;image.alt=s.title;image.loading='lazy';image.referrerPolicy='no-referrer';const preview=link('',s.url);preview.className='meme-template-image';preview.append(image);a.append(preview,el('strong',s.title));if(reason)a.append(el('p',reason));a.append(btn('Use this meme',choose),link('Imgflip source ↗',s.url));return a;}
function renderMemePicker(){if(!owner)return;const h=$('meme-template-results'),q=$('meme-template-search').value.trim().toLowerCase();h.replaceChildren();const rows=[...memeRanked.map(x=>x.template),...memeTemplates].filter((x,i,a)=>a.findIndex(y=>y.id===x.id)===i).filter(x=>!q||x.title.toLowerCase().includes(q));for(const s of rows.slice(0,memeLimit)){const ranked=memeRanked.find(x=>x.template.id===s.id);h.append(memeCard(s,$('still-headline').value,ranked?.reason,()=>chooseMemeTemplate(s)));}$('meme-template-more').hidden=rows.length<=memeLimit;$('meme-template-status').textContent=rows.length?rows.length+' templates · '+(memeLoaded?'Current Imgflip catalogue':'Starter catalogue'):'No matching templates.';}
async function refreshMemePicker(){const gen=generation;await loadMemeTemplates();if(owner&&gen===generation)renderMemePicker();}
$('meme-template-search').oninput=()=>{memeLimit=8;renderMemePicker();};$('meme-template-more').onclick=()=>{memeLimit+=12;renderMemePicker();};
function matchPool(){const core=[...cafeScenes.map((s,i)=>({...s,id:'cafe-'+i,kind:'film'})),...filmScenes.map((s,i)=>({...s,id:'reaction-'+i,kind:'reaction'})),...stockClips.map((s,i)=>({...s,id:'stock-'+i,kind:'stock'}))];return [...core,...memeTemplates,...discoveredScenes().filter(s=>!core.some(x=>x.url===s.url)).slice(0,10).map((s,i)=>({...s,id:'found-'+i,kind:s.provider==='Pexels'?'stock':s.provider==='Tenor'?'reaction':'film'}))];}
function matchSearch(q){return 'https://clip.cafe/s/'+encodeURIComponent(q||'reaction')+'/';}
function discoveredScenes(){const rows=get('discovered-scenes-v1',[]);return (Array.isArray(rows)?rows:[]).filter(s=>s&&sourceSafe(s.url)).slice(0,40);}
function keepDiscovered(s){try{save('discovered-scenes-v1',[s,...discoveredScenes().filter(x=>x.url!==s.url)].slice(0,40));}catch{}}
function openMatchVideo(s,caption){setCreationMode('video');useSource(s,caption);}
function renderCreativeMatch(m,pool,history){
 const holder=$('ai-results');holder.replaceChildren();const lead=el('div');lead.className='match-lead';lead.append(el('small','ONE PUNCHLINE · TWO FORMATS'),el('h3',m.caption),el('p','Recommended format: '+(m.format==='meme'?'Meme image':'Video reaction')),el('p',m.reason));holder.append(lead);
 const ranked=(m.memeOptions||[]).map(o=>({template:pool.find(s=>s.id===o.id&&s.kind==='meme'),reason:o.reason})).filter(x=>x.template);
 const extras=pool.filter(s=>s.kind==='meme'&&!ranked.some(x=>x.template.id===s.id)).sort((a,b)=>Number(creativeUsed(a,history))-Number(creativeUsed(b,history))).slice(0,Math.max(0,3-ranked.length)).map(template=>({template,reason:'Browse alternative · not AI ranked'}));
 const memeRows=[...ranked,...extras].sort((a,b)=>Number(creativeUsed(a.template,history))-Number(creativeUsed(b.template,history)));memeRanked=memeRows;
 const memes=el('section');memes.className='match-lead';memes.append(el('h3','Meme images · '+memeRows.length+' options'),el('p','Choose a matching image for the same joke.'));const grid=el('div');grid.className='meme-template-grid';for(const x of memeRows)grid.append(memeCard(x.template,m.caption,x.reason,()=>{openStill(m.caption,x.reason,x.template.url);chooseMemeTemplate(x.template);}));if(!memeRows.length)memes.append(el('p','No meme templates available.'));memes.append(grid,btn('Browse more meme templates →',()=>openStill(m.caption)));
 const fresh=(m.discovered||[]).filter(s=>sourceSafe(s.url)).map(s=>({title:s.title,url:s.url,description:s.moment,reason:s.reason,provider:s.url.includes('clip.cafe')?'Clip.Cafe':s.url.includes('pexels')?'Pexels':'Tenor',type:clipMood(m.caption,''),cut:'review',caption:m.caption}));
 const known=(m.options||[]).map(o=>{const s=pool.find(x=>x.id===o.id&&x.kind!=='meme');return s?{...s,reason:o.reason}:null;}).filter(Boolean);
 let rows=[...fresh,...known].filter((s,i,a)=>a.findIndex(x=>x.url===s.url)===i);
 const fallback=pool.filter(s=>s.kind!=='meme'&&!rows.some(x=>x.url===s.url)).sort((a,b)=>Number(b.type===clipMood(m.caption,''))-Number(a.type===clipMood(m.caption,''))||Number(creativeUsed(a,history))-Number(creativeUsed(b,history))).slice(0,Math.max(0,3-rows.length)).map(s=>({...s,reason:'Browse alternative · not AI ranked'}));
 rows=[...rows,...fallback].sort((a,b)=>Number(creativeUsed(a,history))-Number(creativeUsed(b,history)));
 const videos=el('section');videos.className='match-lead';videos.append(el('h3','Video scenes · '+rows.length+' options'),el('p','Clip.Cafe film and TV scenes first, with other reactions as alternatives.'));const videoGrid=el('div');videoGrid.className='match-video-grid';
 for(const [i,s] of rows.entries()){const a=card();a.className='match-option';const wasUsed=creativeUsed(s,history),isFresh=fresh.some(x=>x.url===s.url);a.append(el('small',(i===0&&m.format==='video'?'TOP VIDEO · ':'')+(s.provider||(s.kind==='stock'?'Pexels':'Tenor'))+' · '+(wasUsed?'RECENTLY USED':isFresh?'SEARCH-SOURCED':'LIBRARY OPTION')),el('h3',s.title),el('p',s.reason||s.description),el('p',s.description),link('Watch scene ↗',s.url),btn('Use video →',()=>{if(isFresh)keepDiscovered(s);openMatchVideo(s,m.caption);}));videoGrid.append(a);}
 videos.append(videoGrid,link('Find more on Clip.Cafe ↗',matchSearch(m.searchQuery)));if(m.format==='video')holder.append(videos,memes);else holder.append(memes,videos);
 const original=el('details');original.className='match-lead';original.append(el('summary','Optional text-only alternative'),el('p',m.original.headline),btn('Create text graphic',()=>{openStill(m.original.headline,m.original.visual);$('still-style').value='type';paintStill();}));holder.append(original);holder.append(el('p','Review footage and reuse rights before exporting. Search references are not verified playback.'));holder.hidden=false;
}
$('ai-generate').onclick=async()=>{if(!owner||!aiEnabled||aiRequest)return;const brief=$('ai-brief').value.trim()||$('ai-topic').value;const gen=generation,controller=new AbortController();aiRequest=controller;$('ai-generate').disabled=true;$('ai-status').textContent='Finding the best creative and checking recent usage…';$('ai-results').hidden=true;$('ai-results').replaceChildren();
 try{await loadMemeTemplates();if(gen!==generation||!owner)return;const pool=matchPool();let history=recentCreative();if(db){const assets=await all('videos');history=[...history,...assets.map(x=>({source:x.source||'',caption:x.caption||'',kind:x.kind==='image'?'meme':'video'}))].slice(0,40);}if(gen!==generation||!owner)return;
 const data=await aiFetch('POST',{mode:'match',brief:brief.slice(0,280),preference:'auto',live:$('match-live').checked,candidates:pool.map(s=>({id:s.id,title:s.title.slice(0,100),description:s.description.slice(0,250),kind:s.kind})),recent:history.slice(0,20).map(x=>[sourceFamily(x.source),x.caption].filter(Boolean).join(' — ').slice(0,250))},controller.signal);
 if(gen!==generation||!owner)return;if(!data.match)throw Error('No creative match returned.');renderCreativeMatch(data.match,pool,history);$('ai-status').textContent='Compare both formats below and choose your favourite. Recently used references are moved down the list.';
 }catch(err){if(gen===generation)$('ai-status').textContent=err.message;}finally{if(aiRequest===controller){aiRequest=null;$('ai-generate').disabled=!aiEnabled;}}};
const stockClips=[
 {title:'Shocked at the laptop',type:'panic',url:'https://www.pexels.com/video/man-looking-at-laptop-with-shocked-expression-8457701/',description:'A sudden shocked reaction at a desk · 5s'},
 {title:'Upset at the laptop',type:'confusion',url:'https://www.pexels.com/video/upset-man-looking-at-his-laptop-7262251/',description:'Man reacting to his laptop with concern.'},
 {title:'Tired at the screen',type:'frustration',url:'https://www.pexels.com/video/tired-man-using-laptop-7578620/',description:'A tired analyst looking at a screen.'},
 {title:'Thinking at the laptop',type:'waiting',url:'https://www.pexels.com/video/woman-looking-at-the-screen-of-a-laptop-8632782/',description:'Thoughtful reaction while working.'},
 {title:'Celebrating at the laptop',type:'celebration',url:'https://www.pexels.com/video/a-man-celebrating-while-using-his-laptop-5125949/',description:'A cheerful success reaction · 13s'},
 {title:'Celebrating in the office',type:'confidence',url:'https://www.pexels.com/video/happy-man-using-laptop-7792311/',description:'Excited fist pump at the desk.'},
 {title:'Closing the laptop',type:'frustration',url:'https://www.pexels.com/video/an-annoyed-woman-closing-her-laptop-8873082/',description:'Annoyed reaction and laptop close.'}
];
let clipPickerAll=false,clipPickerKey='';
function clipMood(text,source){const matched=allFilmScenes.find(s=>s.url===source);if(matched)return matched.type;
 const rules=[[/wait|approv|still|delay|years/i,'waiting'],[/calculat|attribut|work out|both.*revenue|confus|search term|where did/i,'confusion'],[/exhaust|tired|explain|support|frustrat|again/i,'frustration'],[/win|beat|celebrat|finally|success/i,'celebration'],[/roas|more budget|double|target|rookie/i,'confidence'],[/spend|budget|panic|change|reject|drop|pmax/i,'panic']];return rules.find(x=>x[0].test(text))?.[1]||'confusion';}
function clipOrder(rows,mood,src){return [...rows].sort((a,b)=>(Number(b.url===src)*3+Number(b.type===mood)*2)-(Number(a.url===src)*3+Number(a.type===mood)*2));}
function chooseClip(s){if($('clip').disabled)return;if($('clip').files?.length&&$('source-link').value!==s.url){if(!confirm('Change reaction? Your current footage will be cleared. Your caption stays the same.'))return;$('clip').value='';$('clip').dispatchEvent(new Event('change'));}
 $('source-link').value=s.url;$('source-link').dispatchEvent(new Event('input'));$('status').textContent='Reaction selected. Open the source for footage or import a direct video file.';}
function cafeSearchFor(mood){return 'https://clip.cafe/s/'+encodeURIComponent({panic:'no god please no',confusion:'what is going on',waiting:'how long',confidence:'rookie numbers',frustration:'tired boss',celebration:'we did it'}[mood]||'reaction')+'/';}
function renderClipPicker(){if(!owner)return;const src=$('source-link').value.trim(),mood=clipMood($('caption').value,src),key=[src,mood,clipPickerAll].join('|');if(key===clipPickerKey)return;clipPickerKey=key;const h=$('clip-picker-list');h.replaceChildren();$('clip-picker-more').textContent=clipPickerAll?'Show fewer':'Show all clips';
 for(const [heading,rows,stock] of [['Clip.Cafe · Film & TV scenes',cafeScenes,false],...(clipPickerAll||filmScenes.some(s=>s.url===src)?[['Tenor · Short reactions',filmScenes,false]]:[]),['Downloadable stock reactions',stockClips,true]]){const section=el('div');section.className='clip-picker-group';section.append(el('h4',heading));const list=el('div');list.className='clip-picker-grid';for(const s of clipOrder(rows,mood,src).slice(0,clipPickerAll?rows.length:stock?2:4)){const a=el('article');a.className='clip-option';a.dataset.selected=String(s.url===src);const label=el('small',(s.type||'reaction').toUpperCase()+(s.duration?' · '+s.duration.toFixed(1)+'s':''));a.append(label,el('strong',s.title),el('p',s.description));const actions=el('div');actions.className='scene-actions';actions.append(link(stock?'Watch / free download ↗':'Watch reaction ↗',s.url),btn(s.url===src?'Selected':'Choose clip',()=>chooseClip(s)));a.append(actions);list.append(a);}section.append(list);if(stock)section.append(link('Pexels licence and restrictions ↗','https://www.pexels.com/license/'));else if(heading.startsWith('Clip.Cafe'))section.append(link('Find more matching scenes on Clip.Cafe ↗',cafeSearchFor(mood)));h.append(section);}
}
$('clip-picker-more').onclick=()=>{clipPickerAll=!clipPickerAll;renderClipPicker();};
function syncEditor(){renderClipPicker();const src=$('source-link').value.trim(),r=$('editor-reference');r.replaceChildren();r.hidden=!sourceSafe(src);if(!r.hidden){const s=[...allFilmScenes,...discoveredScenes()].find(x=>x.url===src);r.append(el('strong',s?s.title+(s.duration?' · '+s.duration.toFixed(1)+'s':' · Scene'):'Selected source'),link('Watch exact reaction ↗',src));if(s){const hint=el('p',s.description+' Preview the exact moment before cutting.');hint.className='reference-note';r.append(hint);}}$('caption-count').textContent=$('caption').value.length+' / 180';$('layout-choices').querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.fit===$('fit').value)));}

let stillImage=null,stillEpoch=0,stillBusy=false,stillFile=null;
function setCreationMode(mode){if($('clip').disabled||stillBusy)return;$('still-editor').hidden=mode!=='meme';$('video-editor').hidden=mode==='meme';$('mode-video').setAttribute('aria-pressed',String(mode!=='meme'));$('mode-still').setAttribute('aria-pressed',String(mode==='meme'));if(mode==='meme'){paintStill();renderMemePicker();void refreshMemePicker();}}
function clearStill(){stillFile=null;$('still-share').hidden=true;stillEpoch++;stillImage=null;for(const id of ['still-headline','still-photo','still-source','still-direction'])$(id).value='';$('still-style').value='image';$('still-rights').checked=false;$('still-status').textContent='';paintStill();}
function openStill(caption,direction='',source=''){if($('clip').disabled||stillBusy)return;clearStill();$('still-headline').value=caption.slice(0,180);$('still-direction').value=direction.slice(0,500);$('still-source').value=source;$('still-style').value='image';setCreationMode('meme');tab('editor');}
$('find-current-match').onclick=()=>{if(!owner||$('clip').disabled||stillBusy)return;$('ai-brief').value=($('still-editor').hidden?$('caption').value:$('still-headline').value).slice(0,280);tab('finder');$('ai-brief').focus();};
$('meme-match').onclick=()=>{if(!owner||stillBusy)return;$('ai-brief').value=$('still-headline').value.slice(0,280);tab('finder');$('ai-brief').focus();};
$('mode-video').onclick=()=>setCreationMode('video');$('mode-still').onclick=()=>{if(!$('still-headline').value)$('still-headline').value=$('caption').value;setCreationMode('meme');};
$('still-share').onclick=async()=>{if(!owner||!stillFile)return;try{await navigator.share({files:[stillFile]});}catch(e){if(e.name!=='AbortError')$('still-status').textContent='Sharing unavailable. Use the downloaded PNG instead.';}};
function jumpEditor(which){const still=!$('still-editor').hidden;const target=still?(which==='preview'?document.querySelector('.still-preview'):which==='export'?$('still-export'):document.querySelector('#still-editor .controls')):$(which==='preview'?'video-monitor':which==='export'?'video-export-panel':'punchline-step');target?.scrollIntoView({block:'start',behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'});}
$('jump-caption').onclick=()=>jumpEditor('edit');$('jump-preview').onclick=()=>jumpEditor('preview');$('jump-export').onclick=()=>jumpEditor('export');
if(matchMedia('(max-width:760px)').matches)$('clip-picker-details').open=false;
function chooseMemeTemplate(s){if(!owner||stillBusy||!/^https:\/\/i\.imgflip\.com\/[a-z0-9]+\.(jpg|jpeg|png|webp)$/i.test(s.image))return;const epoch=++stillEpoch,gen=generation;stillImage=null;$('still-photo').value='';$('still-source').value=s.url;$('still-style').value='image';$('still-rights').checked=false;$('still-status').textContent='Loading '+s.title+'…';paintStill();const image=new Image();image.crossOrigin='anonymous';image.referrerPolicy='no-referrer';image.onload=()=>{if(epoch!==stillEpoch||gen!==generation||!owner)return;stillImage=image;$('still-status').textContent=s.title+' selected. Confirm image reuse rights before export.';paintStill();};image.onerror=()=>{if(epoch!==stillEpoch||gen!==generation)return;$('still-status').textContent='This image could not be imported directly. Open its Imgflip source, save the image and upload it below.';};image.src=s.image;}
function stillLines(ctx,text,max){const rows=[];let line='';for(const word of text.split(/\s+/)){if(!word)continue;if(ctx.measureText((line?line+' ':'')+word).width<=max){line=(line?line+' ':'')+word;continue;}if(line)rows.push(line);line='';for(const ch of word){if(line&&ctx.measureText(line+ch).width>max){rows.push(line);line='';}line+=ch;}}if(line)rows.push(line);return rows;}
function paintStill(){const canvas=$('still-canvas'),ctx=canvas.getContext('2d'),text=$('still-headline').value.trim()||'Your marketing punchline',image=$('still-style').value==='image';ctx.fillStyle='#111113';ctx.fillRect(0,0,1080,1350);ctx.textAlign='center';ctx.textBaseline='middle';
 let size=image?76:112,rows;do{ctx.font='500 '+size+'px Inter, Arial, sans-serif';rows=stillLines(ctx,text,900);if(rows.length*size*1.13<=(image?380:800)||size<=34)break;size-=2;}while(true);
 if(image){const top=100,lineHeight=size*1.13,y=top+rows.length*lineHeight+48,h=Math.max(500,1130-y);ctx.fillStyle='#25252a';ctx.fillRect(36,y,1008,h);if(stillImage){const scale=Math.min(1008/stillImage.naturalWidth,h/stillImage.naturalHeight);ctx.save();ctx.beginPath();ctx.rect(36,y,1008,h);ctx.clip();ctx.drawImage(stillImage,36+(1008-stillImage.naturalWidth*scale)/2,y+(h-stillImage.naturalHeight*scale)/2,stillImage.naturalWidth*scale,stillImage.naturalHeight*scale);ctx.restore();}else{ctx.fillStyle='#999';ctx.font='500 32px Inter, Arial, sans-serif';ctx.fillText('Choose a meme template below',540,y+h/2);}ctx.font='500 '+size+'px Inter, Arial, sans-serif';ctx.fillStyle='#fff';rows.forEach((line,i)=>ctx.fillText(line,540,top+(i+.5)*lineHeight,900));}
 else{ctx.fillStyle='#FF3D8C';ctx.fillRect(462,235,156,9);ctx.fillStyle='#fff';const lh=size*1.13;rows.forEach((line,i)=>ctx.fillText(line,540,675+(i-(rows.length-1)/2)*lh,900));}
 ctx.strokeStyle='#F7F7F5';ctx.fillStyle='#F7F7F5';ctx.lineWidth=3;for(const x of [522,558]){ctx.beginPath();ctx.arc(x,1220,13,0,Math.PI*2);ctx.stroke();ctx.beginPath();ctx.arc(x+3,1220,4.5,0,Math.PI*2);ctx.fill();}
 $('still-export').disabled=!owner||stillBusy||!$('still-headline').value.trim()||(image&&(!stillImage||!$('still-rights').checked));}
for(const id of ['still-headline','still-style','still-rights'])$(id).addEventListener('input',paintStill);
$('still-photo').onchange=()=>{const epoch=++stillEpoch,gen=generation,file=$('still-photo').files?.[0];stillImage=null;$('still-rights').checked=false;paintStill();if(!file)return;if(!['image/jpeg','image/png','image/webp'].includes(file.type)||file.size>20*1024*1024){$('still-status').textContent='Choose a JPG, PNG or WebP under 20 MB.';return;}const url=URL.createObjectURL(file),img=new Image();img.onload=()=>{URL.revokeObjectURL(url);if(epoch!==stillEpoch||gen!==generation||!owner)return;if(img.naturalWidth*img.naturalHeight>40000000){$('still-status').textContent='Image resolution is too large.';return;}stillImage=img;$('still-style').value='image';$('still-status').textContent='Image loaded.';paintStill();};img.onerror=()=>{URL.revokeObjectURL(url);if(epoch===stillEpoch)$('still-status').textContent='Could not open this image.';};img.src=url;};
$('still-export').onclick=async()=>{if(!owner||stillBusy||$('still-export').disabled)return;const gen=generation;stillBusy=true;paintStill();try{const caption=$('still-headline').value.trim(),source=$('still-source').value.trim(),blob=await new Promise(resolve=>$('still-canvas').toBlob(resolve,'image/png'));if(gen!==generation||!owner)return;if(!blob)throw Error('Image export failed.');const item={id:crypto.randomUUID(),kind:'image',blob,name:'adsnoop-meme-'+Date.now()+'.png',caption,post:caption,source,createdAt:new Date().toISOString()};stillFile=new File([blob],item.name,{type:'image/png'});try{$('still-share').hidden=!(navigator.share&&navigator.canShare?.({files:[stillFile]}));}catch{$('still-share').hidden=true;}download(item);if(db){await put('videos',{...item,publishing:publishingDefaults(item)});rememberCreative(item);await refresh();$('still-status').textContent='PNG exported and saved in My content.';}else{$('still-status').textContent='PNG exported. Local library unavailable.';}}catch(e){if(gen===generation)$('still-status').textContent=e.message||'Could not save the image.';}finally{stillBusy=false;paintStill();}};
const draftFields=['caption','post-copy','source-link','fit','caption-size','caption-weight','zoom','pan-x','pan-y','branding'];
const draftDefaults={'caption':'','post-copy':'','source-link':'',fit:'balanced','caption-size':'80','caption-weight':'500',zoom:'100','pan-x':'50','pan-y':'50',branding:'eyes'};
function resetDraft(){for(const key of draftFields)$(key).value=draftDefaults[key];}
function storeDraft(){if(owner){const d={};for(const key of draftFields)d[key]=$(key).value;try{save('draft',d);}catch{}}}
function restoreDraft(){const d=get('draft',null);if(d)for(const key of draftFields){if(typeof d[key]==='string')$(key).value=key==='post-copy'?stripBrandTag(d[key]):d[key];}$('caption').dispatchEvent(new Event('input'));syncEditor();}
for(const key of draftFields)$(key).addEventListener('input',()=>{syncEditor();storeDraft();});
$('layout-choices').querySelectorAll('button').forEach(b=>b.onclick=()=>{if($('clip').disabled)return;$('fit').value=b.dataset.fit;$('fit').dispatchEvent(new Event('input'));});
function newMeme(){if($('clip').disabled)return;if(($('caption').value||$('clip').files?.length)&&!confirm('Start a new meme? This replaces your current draft, but exported videos are kept.'))return;currentIdea=null;$('clip').value='';$('clip').dispatchEvent(new Event('change'));resetDraft();clearStill();setCreationMode('video');$('caption').dispatchEvent(new Event('input'));tab('editor');}
$('new-meme').onclick=newMeme;$('library-new').onclick=newMeme;$('queue-back').onclick=()=>tab('library');$('back-discover').onclick=()=>tab('finder');$('caption-ideas').onclick=()=>tab('daily');
function openDB(id){return new Promise((resolve,reject)=>{const r=indexedDB.open('adsnoop-content-studio-web-'+id,1);r.onupgradeneeded=()=>{r.result.createObjectStore('videos',{keyPath:'id'});r.result.createObjectStore('jobs',{keyPath:'id'});};r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);});}
function store(name,mode,op){return new Promise((resolve,reject)=>{if(!owner||!db){reject(Error('Local library unavailable'));return;}const tx=db.transaction(name,mode),r=op(tx.objectStore(name));tx.oncomplete=()=>resolve(r.result);tx.onerror=()=>reject(tx.error||r.error);tx.onabort=()=>reject(tx.error||Error('Storage aborted'));});}
const all=name=>store(name,'readonly',s=>s.getAll()),put=(name,obj)=>store(name,'readwrite',s=>s.put(obj)),del=(name,id)=>store(name,'readwrite',s=>s.delete(id));
async function shareContent(item){try{const file=new File([item.blob],item.name,{type:item.blob.type});if(navigator.share&&navigator.canShare?.({files:[file]})){await navigator.share({files:[file]});return;}download(item);}catch(e){if(e.name!=='AbortError')download(item);}}
function download(item){const url=URL.createObjectURL(item.blob),a=el('a');a.href=url;a.download=item.name;a.click();setTimeout(()=>URL.revokeObjectURL(url),3000);}

const topicRules=[
 [/\bpmax\b|performance max/i,'PerformanceMax','GoogleAds','PPC'],
 [/\broas\b|attribut|incremental|same sale|both.*revenue/i,'MarketingAnalytics','Attribution','PaidMedia'],
 [/\bmeta\b|facebook ads|ads manager|learning phase/i,'MetaAds','PaidSocial','MediaBuying'],
 [/google ads|\bgoogle\b|broad match|search terms|\bppc\b|cpc/i,'GoogleAds','PPC','PaidSearch'],
 [/creative|\bads? fatigue\b|hook|ugc/i,'AdCreative','CreativeStrategy','PaidMedia'],
 [/client|agency|approval|meeting|brief/i,'AgencyLife','MarketingHumour','DigitalMarketing'],
 [/budget|spend|\bcpa\b|conversion|performance/i,'PerformanceMarketing','PaidMedia','PPC'],
 [/ecommerce|e-commerce|shopping|product|margin/i,'EcommerceMarketing','PaidMedia','DigitalMarketing']
];
function cleanSocial(value){return String(value||'').replace(/#[\p{L}\p{N}_]+/gu,'').replace(/\s+/g,' ').trim();}
function stripBrandTag(value){return String(value||'').replace(/#adsnoop(?![\p{L}\p{N}_])/giu,'').replace(/[ \t]+(?=\n|$)/g,'').trim();}
function socialTags(value){return [...new Set(stripBrandTag(value).match(/#[\p{L}\p{N}_]+/gu)||[])].slice(0,5).join(' ');}
function publishingDefaults(item){
 const joke=cleanSocial(item.caption)||'A day in performance marketing.',custom=cleanSocial(item.post).replace(/\s*👀\s*$/u,''),base=custom&&custom!==joke?custom:joke;
 const match=topicRules.find(rule=>rule[0].test(joke+' '+base))||[null,'DigitalMarketing','PaidMedia','MarketingHumour'];
 const tags=[...new Set([match[1],match[2],match[3],'MarketingHumour','DigitalMarketing'])].slice(0,5).map(x=>'#'+x).join(' ');
 const shortTags=tags.split(' ').slice(0,3).join(' '),storyText=joke.length<=85?joke:'Sound familiar? 👀',storyTags=tags.split(' ').slice(0,2).join(' ');
 return {'TikTok':{caption:base,hashtags:tags},'Instagram Reels':{caption:base+'\n\nAnyone else? 👀',hashtags:tags},'Instagram Feed':{caption:base+'\n\nAnyone else? 👀',hashtags:tags},'Instagram Stories':{caption:storyText,hashtags:storyTags},'Facebook Reels':{caption:base,hashtags:shortTags},'LinkedIn':{caption:base+'\n\nWhat would you add?',hashtags:shortTags},'YouTube Shorts':{caption:base.slice(0,100),hashtags:shortTags}};
}
function publicationFor(item,channel){const defaults=publishingDefaults(item),saved=item.publishing?.[channel];return saved&&typeof saved.caption==='string'&&typeof saved.hashtags==='string'?{...saved,caption:stripBrandTag(saved.caption),hashtags:socialTags(saved.hashtags)}:defaults[channel]||{caption:stripBrandTag(item.post||item.caption||''),hashtags:''};}
function combinePublication(channel,p){return [stripBrandTag(p.caption),socialTags(p.hashtags)].filter(Boolean).join('\n\n');}
const getVideo=id=>store('videos','readonly',s=>s.get(id));
async function savePublication(itemId,channel,caption,hashtags){const latest=await getVideo(itemId);if(!latest)throw Error('Video no longer exists.');const publishing={...publishingDefaults(latest),...latest.publishing,[channel]:{caption:stripBrandTag(caption),hashtags:socialTags(hashtags)}};await put('videos',{...latest,publishing});return publishing[channel];}
function publicationPanel(item){
 const panel=el('details');panel.className='publishing-pack';panel.open=true;panel.append(el('summary','Publishing details'));
 const channel=el('select');channel.setAttribute('aria-label','Publishing platform');for(const [name] of [...channels].sort((a,b)=>(['TikTok','Instagram Stories','Instagram Reels'].includes(a[0])?['TikTok','Instagram Stories','Instagram Reels'].indexOf(a[0]):3)-(['TikTok','Instagram Stories','Instagram Reels'].includes(b[0])?['TikTok','Instagram Stories','Instagram Reels'].indexOf(b[0]):3)))channel.append(new Option(name,name));channel.value='TikTok';
 const caption=el('textarea'),hashtags=el('textarea'),hint=el('p'),status=el('p');caption.rows=4;caption.maxLength=2200;hashtags.rows=2;hashtags.maxLength=300;hint.className=status.className='hint';caption.setAttribute('aria-label','Platform caption');hashtags.setAttribute('aria-label','Platform hashtags');
 const drafts=Object.fromEntries(channels.map(([name])=>[name,publicationFor(item,name)]));let active=channel.value;
 const remember=()=>{drafts[active]={caption:caption.value,hashtags:hashtags.value};};
 const display=()=>{const p=drafts[active];caption.value=p.caption;hashtags.value=p.hashtags;hint.textContent=active==='Instagram Stories'?'Use as optional on-screen text or a sticker; keep the video clear. Hashtags are optional, not a separate Story caption.':active==='TikTok'?'Concise caption and up to five relevant niche hashtags.':active==='YouTube Shorts'?'Suggested title and separate hashtags. Review the title length before publishing.':'Channel-specific caption and relevant hashtags.';status.textContent='';};
 channel.onchange=()=>{remember();active=channel.value;display();};display();
 const capLabel=el('label','Caption / Story text');capLabel.append(caption);const tagLabel=el('label','Hashtags');tagLabel.append(hashtags);
 const actions=el('div');actions.className='scene-actions';actions.append(btn('Save details',async()=>{const target=active;remember();const p=await savePublication(item.id,target,drafts[target].caption,drafts[target].hashtags);drafts[target]=p;if(active===target){display();status.textContent='Saved.';}}),btn('Copy caption',()=>navigator.clipboard.writeText(stripBrandTag(caption.value))),btn('Copy hashtags',()=>navigator.clipboard.writeText(socialTags(hashtags.value))),btn('Copy both',()=>navigator.clipboard.writeText(combinePublication(active,{caption:caption.value,hashtags:socialTags(hashtags.value)}))));
 const refine=btn('✦ Refine with ChatGPT',async()=>{if(!aiEnabled){status.textContent='ChatGPT is not connected. Your default publishing details are ready to use.';return;}if(aiRequest){status.textContent='Another generation is in progress.';return;}if(!confirm('Generate fresh TikTok, Instagram Reels and Stories copy? This uses one AI request and replaces these three saved caption drafts.'))return;const gen=generation,controller=new AbortController();aiRequest=controller;refine.disabled=true;status.textContent='Writing platform-specific copy…';try{const latest=await getVideo(item.id);if(!latest)throw Error('Video no longer exists.');const data=await aiFetch('POST',{mode:'publishing',caption:latest.caption.slice(0,180),post:String(latest.post||'').slice(0,500)},controller.signal);if(gen!==generation||!owner)return;const current=await getVideo(item.id);if(gen!==generation||!current)return;const publishing={...publishingDefaults(current),...current.publishing};for(const name of ['TikTok','Instagram Reels','Instagram Stories']){const p=data.publishing?.[name];if(!p||typeof p.caption!=='string'||typeof p.hashtags!=='string')throw Error('Invalid publishing details.');publishing[name]=p;drafts[name]=p;}await put('videos',{...current,publishing});display();status.textContent='Fresh publishing details saved.';}catch(e){if(gen===generation)status.textContent=e.message||'Could not generate copy.';}finally{if(aiRequest===controller){aiRequest=null;refine.disabled=false;$('ai-generate').disabled=!aiEnabled;}}});panel.append(channel,hint,capLabel,tagLabel,actions,refine,status);return panel;
}
async function refresh(){if(!db||!owner)return;const gen=generation,[videos,jobs]=await Promise.all([all('videos'),all('jobs')]);if(gen!==generation)return;urls.forEach(URL.revokeObjectURL);urls=[];const library=$('library-cards'),queue=$('queue-cards');$('library-count').textContent=videos.length;$('queue-count').textContent=jobs.filter(j=>!j.posted).length;library.replaceChildren();queue.replaceChildren();if(!videos.length)library.append(el('p','No content yet. Export a video or image to start.'));if(!jobs.length)queue.append(el('p','Select content and channels in the content library.'));
 for(const item of videos){const a=card(),check=el('input');check.type='checkbox';check.checked=selected.has(item.id);check.setAttribute('aria-label','Select '+item.caption);check.onchange=()=>check.checked?selected.add(item.id):selected.delete(item.id);const video=el(item.kind==='image'?'img':'video'),url=URL.createObjectURL(item.blob);urls.push(url);video.src=url;if(item.kind==='image'){video.alt=item.caption;video.className='library-image';}else{video.controls=true;video.preload='metadata';video.playsInline=true;}a.append(check,el('h3',item.caption),video,publicationPanel(item),btn('Download',()=>download(item)),btn('Share / save',()=>shareContent(item)),btn('Delete',async()=>{if(!confirm('Delete this video and its posting tasks?'))return;for(const j of jobs.filter(j=>j.videoId===item.id))await del('jobs',j.id);await del('videos',item.id);selected.delete(item.id);await refresh();}));library.append(a);}
for(const job of jobs){const item=videos.find(x=>x.id===job.videoId);if(!item)continue;const a=card(),text=el('textarea');text.value=stripBrandTag(job.post);text.setAttribute('aria-label','Channel caption');a.append(el('h3',job.channel),el('p',item.caption),el('p',job.posted?'Marked posted':'Ready to review'),text,btn('Save caption',()=>put('jobs',{...job,post:stripBrandTag(text.value)})),btn('Copy caption',()=>navigator.clipboard.writeText(stripBrandTag(text.value))),btn(item.kind==='image'?'Download PNG':'Download video',()=>download(item)),link('Open '+job.channel,channels.find(c=>c[0]===job.channel)[1]),btn(job.posted?'Mark pending':'Mark posted',async()=>{await put('jobs',{...job,post:stripBrandTag(text.value),posted:!job.posted});await refresh();}),btn('Remove',async()=>{await del('jobs',job.id);await refresh();}));queue.append(a);}
}
for(const [name] of channels){const label=el('label'),check=el('input');check.type='checkbox';check.value=name;label.append(check,document.createTextNode(name));$('channel-options').append(label);}
$('queue-selected').onclick=async()=>{try{const dest=[...$('channel-options').querySelectorAll('input:checked')].map(x=>x.value),videos=await all('videos'),jobs=await all('jobs');if(!dest.length||!selected.size){alert('Select videos and channels first.');return;}for(const v of videos.filter(v=>selected.has(v.id)))for(const channel of dest){if(v.kind==='image'&&['Instagram Reels','Facebook Reels','YouTube Shorts'].includes(channel))continue;const id=v.id+':'+channel;if(!jobs.some(j=>j.id===id))await put('jobs',{id,videoId:v.id,channel,post:combinePublication(channel,publicationFor(v,channel)),posted:false});}if(videos.some(v=>selected.has(v.id)&&v.kind==='image')&&dest.some(ch=>['Instagram Reels','Facebook Reels','YouTube Shorts'].includes(ch)))alert('Static images were skipped for video-only channels. Use TikTok photo posts, Instagram Feed, Stories or LinkedIn.');selected.clear();tab('queue');}catch(e){alert(e.message);}};
window.addEventListener('studio:rendered',async e=>{if(!owner||!db)return;try{await put('videos',{id:crypto.randomUUID(),...e.detail,kind:'video',createdAt:new Date().toISOString(),publishing:publishingDefaults(e.detail)});rememberCreative(e.detail);await refresh();$('status').textContent+=' Saved in My videos with platform publishing details.';}catch{$('status').textContent+=' Library save failed; download the video now.';}});
const planSeeds=[["Google and Meta both claiming 100% of revenue","The ROAS illusion","Five creative angles for one product"],["The Performance Max monster eating your budget","How Meta advertising has evolved","Signs you've been in marketing too long"],["Waiting for client approval","Broad match explained visually","Why I built AdSnoop"],["Google asking for more budget","The psychology of urgency","Break down a competitor's messaging"],["The quick call at 4:55pm","Why creative fatigue happens","The Friday marketing department"],["When your worst-looking ad wins","Advertising before social media","Three interesting creative techniques"],["Sunday performance checks","Attribution in 30 seconds","Research competitors for free"],["When the tracking pixel disappears","From banner ads to social feeds","Three approaches to a product demo"],["The broad match monster","Search advertising before automation","You analyse every billboard"],["When the client asks to go viral","The evolution of audience targeting","A marketer builds a tool"],["The weekly report has 52 slides","What changed with mobile-first ads","Compare two distinct creative hooks"],["When the learning phase restarts","Why creative became a targeting signal","Dave meets automated bidding"],["The budget is approved after the sale","A short history of retargeting","What a seasonal campaign can teach us"],["When the dashboard loads forever","How measurement has changed","Inside the AdSnoop research workflow"],["When the client wants every USP in one ad","Social proof versus popularity","Three proof-led creative treatments"],["The discount monster","Scarcity without fake urgency","You critique ads at the cinema"],["When a customer says they saw it somewhere","Why emotion changes attention","Why free research matters"],["When the winning headline is boring","How framing changes perceived value","Compare problem-led and outcome-led ads"],["The fifth round of creative feedback","The difference between features and benefits","Dave pitches a perfectly ordinary bottle"],["When the ad has twelve fonts","How contrast guides the eye","What makes a great opening frame"],["The client wants to target everyone","Why specificity makes a message stronger","Build a messaging matrix"],["When AI writes the same headline ten ways","What AI can and cannot automate","Compare human-led and AI-assisted creative"],["The automated recommendations monster","How automated bidding uses signals","You ask AI to explain AI"],["When the client asks if PPC is dead","What marketers still need to own","Building tools around real marketing problems"],["When the campaign names make no sense","Why good data still matters","Three ways to test creative hypotheses"],["When the AI-generated video has six fingers","How to brief AI creative responsibly","Dave gets an AI assistant"],["The algorithm gets blamed for everything","What incrementality testing tells us","How to evaluate an ad without seeing its ROAS"],["When you open a report on holiday","What marketing skills matter next","A month of building AdSnoop"],["When the same joke wins again","How to learn from creative tests","Our favourite creative angles this month"],["The campaign finally hits target","How to build a useful testing roadmap","What we learned from 30 days of content"]];
const planTimes=['08:00','12:30','18:30'];
const themes=['The reality of performance marketing','The evolution of advertising','The psychology behind advertising','The future of marketing','Review, learn and repeat'];
const planStates=['Planned','In production','Ready','Published','Skipped'];
let planDay=0,planWeek=0;
const ukDate=()=>{const parts=new Intl.DateTimeFormat('en-GB',{timeZone:'Europe/London',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date());const p=Object.fromEntries(parts.map(x=>[x.type,x.value]));return p.year+'-'+p.month+'-'+p.day;};
function validDate(s){return typeof s==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(s)&&Number.isFinite(Date.parse(s+'T12:00:00Z'))&&new Date(s+'T12:00:00Z').toISOString().slice(0,10)===s;}
function dateAt(start,i){const d=new Date(start+'T12:00:00Z');d.setUTCDate(d.getUTCDate()+i);return d;}
function planData(){const p=get('editorial-plan-v1',null);return p&&validDate(p.start)&&p.edits&&typeof p.edits==='object'?p:{start:'2026-12-14',edits:{}};}
function planSave(p){try{save('editorial-plan-v1',p);$('plan-status').textContent='Saved on this browser.';return true;}catch{$('plan-status').textContent='Could not save changes. Export a backup before leaving.';return false;}}
const productionStyles=[["Premium Paper Engineering","Handcrafted layered paper card, precision die-cuts, folds and pop-up mechanisms. Tactile stock, real soft shadows, colour-led physical transformations; no glossy digital card look."],["Miniature Diorama","Cinematic handcrafted miniature sets, tiny props, practical-looking light and shallow depth of field. Use scale, camera moves and physical action to explain the idea."],["Psychedelic Editorial","Bold saturated screen-printed shapes, expressive silhouettes, striking visual metaphors, confident outlines and controlled grain. Colour pops while text stays readable."],["Analogue Collage","Full-colour torn paper, printed ephemera, halftones and tactile scanned textures; stop-motion-style transitions and colour-led eras. Never default to monochrome."],["Isometric Factory","Precise isometric miniature production line with colourful conveyors, cards and modular stations. Show inputs, decisions and outputs physically; no decorative machinery."]];
const productionLearning=[["A 5x ROAS doesn't mean your ads created 5x revenue.","Build a paper iceberg: above water £5,000 attributed revenue; below water existing demand, organic visits and repeat purchases. Label these possible contributors, not a measured split.","£5,000 attributed revenue ÷ £1,000 spend = 5x ROAS.","Attribution assigns credit. Incrementality asks what would not have happened without the ad.","Test what would have happened without the ads."],["From desktop ads to an automated creative factory.","Follow one pink ad through desktop Facebook, mobile feed, Stories, automated delivery and AI-assisted production. Recreate illustrative interfaces; verify dates before adding them.","From placements and manual choices to signal-based delivery and creative variations.","Automation changes the execution; the marketer still owns the message.","Make the message worth delivering."],["Broad match isn't just a longer keyword list.","Feed a kitchen-doors keyword into a search factory. Branch to relevant replacement-front searches and potentially irrelevant queries; add a negative-keyword gate.","Example: kitchen doors → replacement cupboard fronts / unrelated searches.","Broad match can reach related searches depending on signals and settings.","Review actual search terms and conversion quality."],["Urgency works when the deadline means something.","Two identical offer cards: genuine delivery cutoff and endlessly resetting countdown. Remove the artificial clock.","Real deadline vs invented pressure.","A clear genuine reason to act beats an invented deadline.","Use a real offer end date or delivery deadline."],["A winning ad won't win forever.","Repeat a colourful ad across a feed. Show hypothetical declining attention, then replace its angle rather than its colour.","Repeated exposure can reduce response.","Fatigue is a hypothesis, not a diagnosis from frequency alone.","Test a new hook and monitor response."],["Before feeds, ads still had to earn attention.","Travel through print, radio, TV and outdoor miniatures, telling the same product story differently.","Different channels. Same communication challenge.","Formats change, but the need for a memorable message remains.","Borrow a technique from an older medium."],["One sale can appear in two platform reports.","A shopper sees two ads and buys once; two reporting windows point at the same receipt.","One real order ≠ two orders.","Attribution assigns credit using rules and available signals.","Reconcile with deduplicated business outcomes."],["The web didn't always look like a feed.","Transform a desktop banner into a feed tile and vertical video; compare attention and available space.","Banner → feed → vertical video.","Format changes how a message is encountered.","Design for the placement."],["Search ads weren't always this automated.","Compare manual bid levers and keyword lists with an abstract automated auction.","Manual controls → signal-based decisions.","Automation changes execution, not accountability.","Choose meaningful conversion goals."],["Targeting went beyond demographics.","Move from audience cards to behavioural signals and privacy-aware modelling, with dotted lines for missing signals.","Audience rules → signals → modelling.","Targeting is constrained by privacy, data and platform rules.","Use clear creative and reliable measurement."],["Shrinking a desktop ad isn't mobile-first.","Compare a crowded shrunken desktop layout with a redesigned phone-first focal point.","Readable in one glance.","Design for the actual viewing context.","Preview on a real phone."],["Different messages attract different responses.","Feed distinct benefit-led ad cards into an abstract matching system; show hypothetical responses.","Creative and delivery interact.","Creative can influence response; targeting controls still matter.","Test meaningfully different angles."],["Retargeting is a reminder, not a magic sale.","A visitor views an item and sees a reminder; a second shopper would have purchased anyway.","Reminder vs incremental effect.","Audience membership doesn't establish causality.","Measure lift and manage frequency."],["More tracking isn't more certainty.","Send a receipt through consent, platform reporting and CRM; incomplete signals become dotted lines.","Signals → attribution → business outcomes.","Measurement contains gaps and assumptions.","Reconcile business data and test incrementality."],["Popular isn't the same as trustworthy.","Contrast a large like counter with a relevant verified review placeholder or independent certification.","Popularity is not proof of suitability.","Credible evidence can reduce uncertainty.","Show proof answering a real objection."],["Scarcity doesn't need a fake timer.","Compare a genuinely capacity-limited workshop with an artificial stock counter.","Only say limited when it is true.","Scarcity should reflect real constraints.","Communicate the actual limit."],["Emotion can earn attention. Relevance earns the next second.","Show the same product in neutral, joyful and problem-led treatments; label response illustrative.","Attention is not conversion.","Emotion should serve the proposition.","Test an emotional angle against an informative control."],["The same offer can feel different.","Show a transparent £5 per month for 12 months versus £60 total, with equal terms.","£5 × 12 = £60.","Framing changes interpretation, not underlying cost.","Keep full price and terms transparent."],["A feature describes it. A benefit explains why it matters.","Show a bottle lid mechanism, then a dry bag during a commute; label the example illustrative.","Feature: sealed lid. Benefit: reduced risk of spills.","Connect the mechanism to a real need.","Translate one feature into one believable outcome."],["If everything stands out, nothing stands out.","Compare a crowded graphic with one focal point and clear high-contrast headline.","Contrast creates hierarchy.","Use size, whitespace and colour deliberately.","Check the design at thumbnail scale."],["A message for everyone can mean little to anyone.","Compare generic quality copy with a specific illustrative use case: a bottle that fits a school-bag pocket.","Generic promise vs specific context.","Specificity helps people understand relevance.","Test audience needs, not more adjectives."],["AI accelerates execution, not responsibility.","Split a machine producing variants and a human reviewing evidence, taste and commercial results.","Draft → review → test.","Automation supports work; accountability remains human.","Verify output and measure what matters."],["Automated bidding needs the right goal.","Feed a valuable enquiry and irrelevant form submission into an abstract auction factory.","The wrong event can reward the wrong outcome.","Signals need to represent business value.","Audit conversion definitions and quality."],["Marketers still own the decisions that matter.","Show machines doing repetitive tasks while a person selects proposition, offer, budget and testing priorities.","Automation executes; people set direction.","Commercial judgement isn't delegated to a dashboard.","Define success before automating."],["A tidy dashboard can hide messy inputs.","A broken tracking event flows into a beautiful chart; reconciliation identifies the mismatch.","Reliable inputs before confident conclusions.","Check definitions, coverage and duplicates.","Compare events against business records."],["A good AI brief is more than a clever prompt.","A vague request produces inconsistent outputs; a precise brief yields constrained variants.","Audience + objective + format + assets + constraints.","Review rights, claims and visual accuracy.","Write the brief before generating the asset."],["What changed because of the ad?","Two comparable groups receive different exposure; hypothetical purchases are 100 and 110. Show uncertainty and potential confounding.","Illustrative difference: 10 purchases.","Incrementality estimates effect relative to a counterfactual.","Design a credible comparison with enough data."],["The next useful skill isn't another platform button.","Animate a toolkit of commercial reasoning, creative judgement, experimentation, measurement and communication.","Tools evolve. Principles persist.","Combine technical literacy with business judgement.","Practise one transferable skill this week."],["A winning variant is the start of a question.","Show a test log: hypothesis, change, metric, evidence and next question.","Result ≠ explanation.","One test rarely proves why a result occurred.","Record learning and test the next hypothesis."],["Stop testing everything at once.","Build a testing roadmap out of hypothesis, priority, control, variant, evaluation and decision cards.","Question → test → learn → decide.","A useful roadmap links every experiment to a decision.","Prioritise by impact, evidence and effort."]];
const productionEvening=[["Five angles. One product.","Use an ordinary unbranded bottle. Show problem/solution, convenience, demonstration, genuine proof placeholder and identity/lifestyle; write a distinct example hook per angle.","Different motivations, not five versions of the same headline."],["You know you've been in marketing too long when…","Dave watches a TV advert and instinctively analyses its hook, CTA and placement. He catches himself and gives the camera an exhausted look.","Keep the joke observational, not about relationships."],["Why I built a free competitor research tool.","Record the real AdSnoop brand search and actual ads; explain the frustration with marketing paywalls and one useful workflow.","No fake features or inflated results."],["What is this competitor actually saying?","Choose one public ad; note source/date, transcribe hook, primary message, proof and CTA. Separate observation from interpretation.","End with one testable hypothesis, not a performance claim."],["The Friday Marketing Department.","Dave hears quick call just before logging off; Gary arrives with a request for one more campaign change. End on Dave's frozen smile.","One setup, escalation, reaction punchline."],["Three creative techniques worth testing.","Show contrast, demonstration and problem/solution through self-made examples or attributed ads; give one example hook each.","Explain why each may earn attention, not guaranteed sales."],["Research competitors without another subscription.","Record public AdSnoop search, select a real brand, open an actual ad and explain what the message reveals.","Invite people to explore the free research experience."],["Three ways to demonstrate one product.","Compare mechanism close-up, everyday use and a truthful before/after example using illustrative mock-ups.","Match the demo to the objection."],["When you analyse every billboard.","Dave walks past a poster, critiques hierarchy and CTA, then misses its obvious joke.","Original character and fictional poster."],["A marketer building the tool they need.","Record a real research workflow and explain the pain point, what works today and one thing being tested.","No promise of unshipped functionality."],["Two hooks, two different questions.","Same product: curiosity hook vs direct benefit. Show both opening frames.","Keep product and offer constant in a proposed test."],["Dave meets automated bidding.","Dave asks a fictional system why spend changed, receives a vague answer and checks actual conversion quality.","Dry office humour, not a real platform claim."],["What a seasonal campaign teaches us.","Choose a real public seasonal campaign; compare urgency, offer clarity and landing message; cite source/date.","Separate observed messaging from unknown performance."],["Inside the research workflow.","Record actual AdSnoop search and ad inspection; explain what visible creative can tell you.","Do not disclose private account data or imply exact spend."],["Three ways to make proof visible.","Show product demonstration, verified review placeholder and substantiated specification; explain evidence needed.","Never invent testimonials, certifications or results."],["You critique ads before the film starts.","Dave grades the opening hooks in fictional cinema ads, then realises the movie started.","Original fictional ads."],["Why free research matters.","Explain subscription costs through a real useful AdSnoop workflow.","Limit claims to accessible features."],["Problem-led vs outcome-led.","Two matching ads: frustration hook and desired outcome, same ordinary product. Annotate the difference.","Change the message only; suggest a controlled test."],["Dave pitches a perfectly ordinary bottle.","Dave writes a jargon-heavy pitch, removes buzzwords and lands on a clear useful description.","Fictional product, no exaggerated claims."],["What makes a strong opening frame?","Show three mock frames: cluttered, single visual, visual plus concise hook. Reveal focal points.","Explain readability, not assumed winner."],["Build a messaging matrix.","Use a public ad example to record primary text, headline, description, CTA, angle and evidence; mark missing fields.","Separate original wording from analysis."],["Human-led vs AI-assisted creative.","Compare a human brief and AI-assisted variant under the same constraints; annotate strengths and failure points.","No unsupported performance comparison."],["You ask AI to explain AI.","Dave requests a simple explanation; diagrams multiply until he asks for one sentence.","Original characters and fictional UI."],["Build around actual marketing problems.","Founder demonstrates a real feature and the problem it solves.","Distinguish shipped features from ideas."],["Three ways to test a creative hypothesis.","Compare hook, proof mechanism and demonstration tests with controls and one isolated change each.","Define metric before seeing results."],["Dave gets an AI assistant.","A simple task becomes ten overcomplicated variants. Dave chooses the clearest one.","No real client data."],["Evaluate an ad without ROAS.","Use a real public ad to inspect attention, message, relevance, proof and CTA; mark performance unknown.","Observations are hypotheses, not revenue evidence."],["A month of building AdSnoop.","Use actual product milestones and verified notes; show genuine before/after if available.","Do not invent user counts or growth."],["Our favourite creative angles this month.","Use actual saved examples or labelled mock-ups. Explain the selection basis.","Favourite is qualitative, not winning ROAS."],["What we learned from 30 days of content.","Compare actual campaign log and available reach, shares, saves, follows and effort; mark gaps.","Do not invent results."]];
const productionComedy=["Two platforms point at one receipt; bewildered calculation reaction.","Colourful PMax monster eats campaign cards and spits out auto-generated assets; no banknotes.","Waiting skeleton or ageing reaction; approval overdue.","Confident fictional recommendation meets a disbelieving marketer.","Happy sign-off interrupted by a horrified reaction.","Polished mock ad loses to scrappy version; unexpected smug victory.","Exhausted or nervous glance at a phone on a quiet Sunday.","Empty tracking graph and sudden panic.","Broad-match monster swallows a keyword and spits out irrelevant search cards.","Incredulous reaction to a request to go viral.","Endless slide deck and weary stare.","Progress bar resets; visibly exasperated reaction.","Approval arrives next to an expired sale banner.","Endless loading spinner; patience disappears.","Mock poster becomes unreadable as every USP is added.","Colourful discount monster replaces every product message with a sale sticker.","Confused marketer reconstructs an impossible attribution trail.","Anticlimactic celebration of the plainest headline.","Forced smile as another small revision arrives.","Chaotic typographic mock ad and pained expression.","Audience expands to the whole planet; disbelief.","Ten almost identical headlines; unimpressed expression.","Recommendation monster generates endless more-budget cards.","Exhausted shrug at PPC-is-dead question.","Bewildered analyst reads absurd fictional campaign names.","Original character notices an impossible illustrated hand.","Innocent machine blamed while obvious human decisions sit nearby.","Holiday interrupted by fictional performance notification.","Confused victory as the same joke wins again.","Joyful but exhausted celebration with fictional dashboard."];

const productionBrand='BRAND: AdSnoop. Off-white #F7F7F5, near-black #111113, accents #FF3D8C #FF800D #FFC700 #1AC76B #296BFF #8C54FA. Inter or a clean equivalent; use 1–3 accent colours per scene, strong contrast, generous whitespace. Use the official supplied eyes/wordmark asset, never invent a logo. Subtle eyes on closing frame/lower safe area. Keep essential copy in central 80% width, away from social UI (top 15%, bottom 20% on vertical videos). No #AdSnoop hashtag.';
function detailedProductionBrief(item){
 const {day:d,slot:s,title,pillar,series,format}=item,custom=title!==planSeeds[d][s],style=productionStyles[(d+(s===2?2:0))%5];
 const out=['Create a production-ready AdSnoop '+series+' asset.','TOPIC: '+title,'AUDIENCE: UK paid media marketers, agency teams and creative strategists.','GOAL: '+(pillar==='Comedy'?'Relatable, shareable dry marketing humour.':pillar==='Learning'?'Teach one accurate, useful marketing lesson.':pillar==='Founder / product'?'Build trust through a real founder story and demonstration.':'Turn a creative observation into a useful, testable idea.')];
 if(s===0){
 const monster=series==='Marketing Monsters',character=series==='You’ve Been in Marketing Too Long',gag=custom?'Develop a visual punchline for the specified topic; do not switch to an unrelated joke.':productionComedy[d];
 out.push(monster?'FORMAT: 9:16, 1080 × 1920, 12–15 seconds, 30 fps MP4; optional 4:5 PNG 1080 × 1350.':character?'FORMAT: 9:16, 1080 × 1920, 12–18 seconds, 30 fps MP4.':'FORMAT: Find both a 4:5 meme image (1080 × 1350 PNG) and a 9:16 reaction video (1080 × 1920 MP4, 5–8 seconds, 30 fps). Recommend the strongest, then let me choose.',
 'STYLE: '+(monster?'Psychedelic Editorial — colourful original comic monster, clean bold outlines, platform-inspired colours, funny not frightening; no banknotes.':character?'Original dry office character comedy; consistent expressive characters and restrained AdSnoop accents.':'Balanced reaction meme: black background, medium-weight white caption above a large centred reaction image or clip; subtle eyes. No title card.'),
 'HOOK / CAPTION: '+title+'. Keep the final line natural, immediately readable and ideally under 110 characters.',
 'VISUAL PUNCHLINE: '+gag,
 monster||character?'STORYBOARD: 0–3s clear setup; 3–9s visual escalation; 9–13s punchline; hold reaction/eyes to end. Use original fictional visuals.':'STORYBOARD: show caption immediately at 0s; 1–5s matching reaction; final second hold the payoff and loop cleanly. For still image, same caption and chosen meme, no video timeline. Find 3 actual matching meme templates and 3 video scene references (Clip.Cafe preferred). Give exact verified links, reaction guidance and ranking; no invented timestamps. Confirm reuse rights.',
 'AUDIO: Use cleared dialogue only when essential to the gag; otherwise original subtle reaction effects or silence. No copyrighted music.');
 }else if(s===1){
 const l=custom?['Challenge the central assumption behind '+title+'.','Build a visual example explaining the topic; use a clearly labelled hypothetical and verify all facts.','Explain the example with accurate plain-language copy.','Reveal the key distinction and limitations.','Give a useful next action.']:productionLearning[d],carousel=format.includes('carousel');
 out.push(carousel?'FORMAT: 5-slide carousel, 4:5 portrait, 1080 × 1350 PNG per slide; optional 30-second 9:16 adaptation.':'FORMAT: 9:16 vertical, 1080 × 1920, exactly 40 seconds, 30 fps, MP4.',
 'STYLE: '+style[0]+' — '+style[1], 'HOOK: '+l[0],'VISUAL CONCEPT: '+l[1],
 carousel?'SLIDE-BY-SLIDE: 1 — Hook: '+l[0]+'\n2 — Establish the concept and visual example.\n3 — '+l[2]+'\n4 — Reveal: '+l[3]+'\n5 — Takeaway: '+l[4]:'TIMED STORYBOARD / SCRIPT: 0–4s — '+l[0]+'\n4–12s — Establish the visual metaphor: '+l[1]+'\n12–23s — '+l[2]+'\n23–33s — '+l[3]+'\n33–40s — '+l[4]+' Hold the final line for readability.',
 carousel?'COPY: Write a final headline and supporting sentence for each slide; no more than 25 words per slide. Give each slide its own image-generation prompt and consistent shared style. No audio.':'AUDIO / VO: Write a separate natural British-English 75–95 word voiceover script for ElevenLabs, matching the timings. Generate motion without voice baked in; use subtle original tactile sound design and no copyrighted music. Provide on-screen copy per beat and scene-specific generation prompts.',
 'FACT CHECK: Verify historical dates, product names, metrics and claims with credible sources before publishing. Label hypothetical figures. Never invent sources or results.');
 }else{
 const e=custom?['Open with a clear, specific hook about '+title+'.','Develop one concrete visual example or authentic workflow matching the topic.','Conclude with the most useful observation; no unsupported claims.']:productionEvening[d];
 const isComedy=pillar==='Comedy',founder=pillar==='Founder / product';
 out.push(isComedy?'FORMAT: 9:16 1080 × 1920, 15–20 seconds, 30 fps MP4.':founder?'FORMAT: 9:16 1080 × 1920, 25–35 seconds, 30 fps MP4.':'FORMAT: 5-slide 4:5 1080 × 1350 carousel; optional 25–35 second 9:16 video adaptation.',
 'STYLE: '+(isComedy?'Original dry British office character comedy. Keep Dave/Gary consistent, fictional screen designs, restrained AdSnoop accents.':founder?'Authentic real screen recording, clean cropped UI and editorial captions. No mock features.':style[0]+' — '+style[1]),
 'HOOK: '+e[0],'VISUAL / EXAMPLE: '+e[1],
 isComedy?'STORYBOARD: 0–3s hook/setup; 3–12s escalating visual gag; 12–18s punchline and reaction; finish with subtle eyes. Write final short dialogue and action beats.':founder?'STORYBOARD: 0–4s hook; 4–12s show the problem; 12–25s screen-record the real workflow; 25–35s explain benefit and soft invitation. Write a separate 60–80 word founder voiceover.':'SLIDES: 1 — hook; 2 — establish product/ad and context; 3 — show the first technique or comparison; 4 — second/third technique or annotated example; 5 — transferable lesson and practical test. For a video, use these as 0–4s, 4–10s, 10–19s, 19–27s, 27–35s beats. Write precise on-screen copy and a prompt for each visual.',
 'KEY TAKEAWAY / GUARDRAIL: '+e[2], 'AUDIO: '+(isComedy?'Original dialogue and subtle reaction effects.':founder?'Clean founder voiceover, gentle interface sounds.':'No audio for carousel; separate original sound design/VO for video.')+' No copyrighted music. Use real public ad sources with attribution where applicable; never infer ROAS from a public creative.');
 }
 out.push(productionBrand,'DELIVERABLE: Provide the final production script, exact on-screen text, shot/slide-specific prompts (including camera, material, lighting, motion and negative constraints), and export checklist. Use British English. Where a required asset or evidence is missing, label it as a placeholder rather than inventing it.','PUBLISHING: Write separate concise TikTok and Instagram captions, a short Stories overlay, a useful CTA appropriate to the post, and up to 5 relevant topic hashtags, excluding #AdSnoop. No generic viral tags.');
 return out.join('\n\n');
}
function planPost(d,s){const dow=d%7,title=planSeeds[d][s];let pillar,series,format,brief;
 if(s===0){pillar='Comedy';series=dow===1?'Marketing Monsters':dow===5?'You’ve Been in Marketing Too Long':'The Marketing Department';format=dow===1?'Original illustration / motion':'Short vertical video';brief='Hook: '+title+'. Use one clear visual punchline and large white text. Keep the setup short. For film reactions, choose an exact source in Discover and preview it; use cleared footage only.';}
 else if(s===1){pillar='Learning';series=dow%2===0?'Marketing Myths':'Marketing in Motion';format=dow%2===0?'5-slide carousel':'25–45s motion design';brief='Hook: '+title+'. Explain the misconception or context, show one concrete example, then finish with a useful takeaway. Verify any dates, statistics and claims before publishing. Use clean paper-cut or editorial motion visuals.';}
 else if([1,4].includes(dow)){pillar='Comedy';series='You’ve Been in Marketing Too Long';format='Original character comedy';brief='Develop '+title+' into a short observational sketch with a clear setup, escalation and punchline. Use original characters and a concise caption.';}
 else if([2,6].includes(dow)){pillar='Founder / product';series='Building AdSnoop';format='Screen recording / voiceover';brief='Show '+title+' through a real workflow or founder story. Explain why it matters to marketers; finish with a soft invitation to explore AdSnoop. Do not invent product features or results.';}
 else{pillar='Creative intelligence';series='Behind the Ad';format='Carousel / short analysis';brief='Explore '+title+'. Select real public ad examples where appropriate, identify the hook, message and visual technique, and explain one transferable lesson. Do not infer performance without evidence.';}
 const item={id:d+'-'+s,day:d,slot:s,title,pillar,series,format,status:'Planned',notes:''};return {...item,brief:detailedProductionBrief(item)};}
function mergedPost(p,d,s){const base=planPost(d,s),edit=p.edits[base.id]||{};const item={...base,title:typeof edit.title==='string'?edit.title:base.title,status:planStates.includes(edit.status)?edit.status:base.status,notes:typeof edit.notes==='string'?edit.notes:''};const saved=typeof edit.brief==='string'?edit.brief.trim():'';item.brief=saved.startsWith('Create a production-ready AdSnoop ')?saved:detailedProductionBrief(item)+(saved?'\n\nADDITIONAL SAVED DIRECTION: '+saved:'');return item;}
function editPost(id,key,value){const p=planData();p.edits[id]={...p.edits[id],[key]:value};planSave(p);}
function campaignDay(start,today){return Math.round((Date.parse(today+'T12:00:00Z')-Date.parse(start+'T12:00:00Z'))/86400000);}
function planToday(){const p=planData(),diff=campaignDay(p.start,ukDate());planDay=Math.max(0,Math.min(29,Number.isFinite(diff)?diff:0));planWeek=Math.floor(planDay/7);}
function planSummary(p){const all=planSeeds.flatMap((_,d)=>planTimes.map((_,s)=>mergedPost(p,d,s)));const week=all.filter(x=>Math.floor(x.day/7)===planWeek);const holder=$('plan-summary');holder.replaceChildren();for(const [label,value] of [['Campaign posts',all.length],['This week',week.length],['Ready',all.filter(x=>x.status==='Ready').length],['Published',all.filter(x=>x.status==='Published').length]]){const n=el('div');n.append(el('small',label),el('strong',String(value)));holder.append(n);}}
function planField(label,value,rows,onChange){const wrap=el('label',label),field=el(rows?'textarea':'input');field.value=value;if(rows)field.rows=rows;field.maxLength=rows?12000:180;field.onchange=()=>onChange(field.value);wrap.append(field);return wrap;}
function renderPlanner(){if(!owner)return;const p=planData();$('plan-start').value=p.start;planSummary(p);
 const w=$('plan-weeks');w.replaceChildren();for(let i=0;i<5;i++){const b=btn('Week '+(i+1),()=>{planWeek=i;planDay=i*7;renderPlanner();});b.setAttribute('aria-pressed',String(i===planWeek));w.append(b);}
 $('plan-theme').textContent=themes[planWeek];const first=planWeek*7,last=Math.min(29,first+6);const format=d=>dateAt(p.start,d).toLocaleDateString('en-GB',{day:'numeric',month:'short',timeZone:'UTC'});$('plan-dates').textContent=format(first)+' – '+format(last)+' · UK time';
 const today=campaignDay(p.start,ukDate()),selectedDate=dateAt(p.start,planDay),dateLabel=selectedDate.toLocaleDateString('en-GB',{weekday:'long',day:'numeric',month:'long',timeZone:'UTC'});$('mobile-plan-date').textContent=(planDay===today?'Today · ':planDay===today+1?'Tomorrow · ':'')+dateLabel;$('mobile-plan-day').textContent=today<0?'Campaign starts '+(today===-1?'tomorrow':'on '+dateAt(p.start,0).toLocaleDateString('en-GB',{day:'numeric',month:'long',timeZone:'UTC'}))+' · viewing day '+(planDay+1)+' of 30':today>=30?'Campaign complete · viewing day '+(planDay+1)+' of 30':'Day '+(planDay+1)+' of 30'+(planDay!==today?' · today is day '+(today+1):'');
 const days=$('plan-days');days.replaceChildren();for(let d=first;d<=last;d++){const dt=dateAt(p.start,d);const b=btn(dt.toLocaleDateString('en-GB',{weekday:'short',timeZone:'UTC'})+' '+dt.getUTCDate(),()=>{planDay=d;renderPlanner();});b.setAttribute('aria-pressed',String(d===planDay));if(d===today)b.dataset.today='true';days.append(b);}
 if(window.matchMedia('(max-width:760px)').matches){const active=days.querySelector('[aria-pressed=true]');if(active)days.scrollLeft+=active.getBoundingClientRect().left-days.getBoundingClientRect().left-(days.clientWidth-active.offsetWidth)/2;}
 const h=$('plan-posts');h.replaceChildren();for(let s=0;s<3;s++){const item=mergedPost(p,planDay,s),a=card();a.className='planner-post';a.dataset.pillar=item.pillar;const top=el('div');top.className='planner-post-head';const heading=el('div');heading.append(el('small',planTimes[s]+' · '+item.pillar.toUpperCase()),el('h3',item.series),el('p',item.format));const select=el('select');select.setAttribute('aria-label','Status for '+item.title);for(const state of planStates)select.append(new Option(state,state));select.value=item.status;select.onchange=()=>{editPost(item.id,'status',select.value);planSummary(planData());};top.append(heading,select);a.append(top,planField('Post idea',item.title,0,v=>editPost(item.id,'title',v)),planField('Production brief · copy-ready ChatGPT prompt',item.brief,7,v=>editPost(item.id,'brief',v)),planField('Notes / results',item.notes,2,v=>editPost(item.id,'notes',v)));const actions=el('div');actions.className='scene-actions';actions.append(btn('Copy ChatGPT production prompt',async()=>{const latest=mergedPost(planData(),item.day,item.slot),prompt=['SCHEDULE: '+format(item.day)+' '+planTimes[item.slot]+' UK time',latest.brief,latest.notes?'ADDITIONAL NOTES: '+latest.notes:''].filter(Boolean).join('\n\n');try{await navigator.clipboard.writeText(prompt);$('plan-status').textContent='Full production prompt copied.';}catch{const field=a.querySelector('textarea');if(field){field.focus();field.select();}$('plan-status').textContent='Clipboard unavailable. Select and copy the production brief manually.';}}));if(item.pillar==='Comedy')actions.append(btn('Find reaction / generate →',()=>{const latest=mergedPost(planData(),item.day,item.slot);currentIdea=null;$('scene-search').value='';$('scene-filter').value='all';onlySaved=false;$('ai-topic').value='General';$('ai-brief').value=latest.title.slice(0,280);tab('finder');$('ai-brief').focus();}));a.append(actions);h.append(a);}
}
$('plan-start').onchange=()=>{const p=planData(),v=$('plan-start').value;if(!validDate(v)){renderPlanner();return;}if(Object.keys(p.edits).length&&!confirm('Move the campaign dates? Existing post ideas and progress stay with their campaign day.')){renderPlanner();return;}p.start=v;planSave(p);planToday();renderPlanner();};
$('plan-today').onclick=()=>{planToday();renderPlanner();};
$('plan-export').onclick=()=>{const p=planData();const posts=planSeeds.flatMap((_,d)=>planTimes.map((time,s)=>({...mergedPost(p,d,s),date:dateAt(p.start,d).toISOString().slice(0,10),time})));const blob=new Blob([JSON.stringify({timezone:'Europe/London',start:p.start,posts},null,2)],{type:'application/json'});const u=URL.createObjectURL(blob),a=el('a');a.href=u;a.download='adsnoop-content-plan-'+p.start+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(u),1000);};


let bankEditing=null;
const bankItems=()=>{const items=get('idea-bank-v1',[]);return Array.isArray(items)?items:[];};
function bankSafeLink(value){if(!value)return '';try{const u=new URL(value);return ['https:','http:'].includes(u.protocol)&&!u.username&&!u.password?u.href:'';}catch{return '';}}
function saveBank(items){try{save('idea-bank-v1',items);return true;}catch{$('bank-status').textContent='Could not save. Browser storage may be full.';return false;}}
function bankLines(value){return value.split(/\r?\n/).map(x=>x.trim()).filter(Boolean);}
function clearBankForm(){$('bank-form').reset();bankEditing=null;$('bank-add').textContent='＋ Add to list';$('bank-cancel').hidden=true;}
$('bank-cancel').onclick=clearBankForm;
$('bank-form').onsubmit=e=>{e.preventDefault();if(!owner)return;const lines=bankLines($('bank-title').value),items=bankItems(),old=items.find(x=>x.id===bankEditing);
 if(!lines.length){$('bank-status').textContent='Write an idea first.';return;}
 if(lines.some(x=>x.length>180)){ $('bank-status').textContent='Keep each idea to 180 characters or fewer.';return;}
 if(old&&lines.length!==1){$('bank-status').textContent='Edit one idea at a time.';return;}
 if(!old&&items.length+lines.length>500){$('bank-status').textContent='List is full. Export and remove old ideas.';return;}
 const additions=lines.map(title=>({id:crypto.randomUUID(),title,pillar:'Unsorted',notes:'',ref:bankSafeLink(title),created:new Date().toISOString()}));
 if(saveBank(old?items.map(x=>x.id===old.id?{...old,title:lines[0],ref:bankSafeLink(lines[0])||old.ref||''}:x):[...additions,...items])){clearBankForm();$('bank-status').textContent=old?'Idea updated.':lines.length+' idea'+(lines.length===1?'':'s')+' added.';renderBank();$('bank-title').focus();}};
function linkedSlots(p,id){return Object.keys(p.edits).filter(key=>p.edits[key]?.bankId===id&&/^([0-9]|[12][0-9])-[0-2]$/.test(key));}
function availableSlots(p,pillar){const today=Math.max(0,Math.round((Date.parse(ukDate()+'T12:00:00Z')-Date.parse(p.start+'T12:00:00Z'))/86400000));const slots=[];for(let d=today;d<30;d++)for(let s=0;s<3;s++){const item=mergedPost(p,d,s);if((!pillar||pillar==='Unsorted'||item.pillar===pillar)&&item.status==='Planned')slots.push(item);}return slots;}
function placeBank(item,key){const p=planData();const target=availableSlots(p,item.pillar).find(x=>x.id===key);if(!target){$('bank-status').textContent='That slot is no longer available.';renderBank();return;}
 if(!confirm('Replace "'+target.title+'" in this planned slot with your idea? The original will be saved in your list.'))return;
 const original={id:crypto.randomUUID(),title:target.title,pillar:target.pillar,notes:[target.brief,target.notes].filter(Boolean).join('\n\n').slice(0,2500),ref:'',created:new Date().toISOString()};
 const items=bankItems();if(items.length>=500){$('bank-status').textContent='Export and remove an old idea before scheduling.';return;}
 if(!saveBank([original,...items]))return;
 p.edits[key]={...p.edits[key],title:item.title,brief:[item.notes||'Develop '+item.title+' using the '+target.series+' format.',item.ref?'Reference (check before use): '+item.ref:''].filter(Boolean).join('\n\n'),notes:'',status:'Planned',bankId:item.id};
 if(!planSave(p)){$('bank-status').textContent='Original idea preserved, but the calendar could not be saved.';return;}
 planDay=target.day;planWeek=Math.floor(planDay/7);tab('planner');$('plan-status').textContent='Idea scheduled. Previous idea preserved in your list.';}
function developBank(item){currentIdea=null;$('scene-search').value='';$('scene-filter').value='all';onlySaved=false;$('ai-topic').value='General';$('ai-brief').value=[item.title,item.notes].filter(Boolean).join(' — ').slice(0,280);tab('finder');$('ai-brief').focus();$('ai-status').textContent='Idea loaded from your list. Review the brief and generate when ready.';}
function renderBank(){if(!owner)return;const items=bankItems(),p=planData(),q=$('bank-search').value.trim().toLowerCase(),h=$('bank-cards');h.replaceChildren();const rows=items.filter(item=>!q||[item.title,item.notes,item.pillar,item.ref].join(' ').toLowerCase().includes(q));
 $('bank-count').textContent='('+items.length+')';
 if(!rows.length)h.append(el('p',items.length?'No matching ideas.':'Nothing on your list yet. Add an idea whenever it comes to you.'));
 for(const item of rows){const a=el('article');a.className='bank-list-row';const line=el('div');line.className='bank-line';const title=el('span',item.title);title.className='bank-line-title';const linked=linkedSlots(p,item.id);line.append(title);if(linked.length){const marker=el('small','Scheduled');marker.className='bank-scheduled';line.append(marker);}a.append(line);
 const actions=el('div');actions.className='bank-line-actions';actions.append(btn('Edit',()=>{bankEditing=item.id;$('bank-title').value=item.title;$('bank-add').textContent='Save edit';$('bank-cancel').hidden=false;$('bank-title').focus();}),btn('Remove',()=>{if(confirm('Remove this idea? Scheduled posts will stay in the calendar.')){if(saveBank(bankItems().filter(x=>x.id!==item.id))){if(bankEditing===item.id)clearBankForm();renderBank();}}}));a.append(actions);
 const details=el('details');details.className='bank-use';details.append(el('summary','Use idea'));const body=el('div');body.className='bank-use-body';if(item.notes){const note=el('p',item.notes);note.className='bank-note';body.append(note);}const ref=bankSafeLink(item.ref);if(ref)body.append(link('Open reference ↗',ref));
 if(linked.length){for(const key of linked){const [d,s]=key.split('-').map(Number);body.append(btn('View '+dateAt(p.start,d).toLocaleDateString('en-GB',{day:'numeric',month:'short',timeZone:'UTC'})+' · '+planTimes[s],()=>{planDay=d;planWeek=Math.floor(d/7);tab('planner');}));}}
 else{const slots=availableSlots(p,item.pillar),select=el('select');select.setAttribute('aria-label','Choose a publishing slot for '+item.title);for(const slot of slots){const date=dateAt(p.start,slot.day).toLocaleDateString('en-GB',{weekday:'short',day:'numeric',month:'short',timeZone:'UTC'});select.append(new Option(date+' · '+planTimes[slot.slot]+' · '+slot.pillar+' — '+slot.title,slot.id));}if(slots.length)body.append(select,btn('Add to planner →',()=>placeBank(item,select.value)));else body.append(el('p','No future planned slots available. Keep this idea for your next campaign.'));}
 if(!item.pillar||['Unsorted','Comedy'].includes(item.pillar))body.append(btn('Find a comedy reaction with ChatGPT →',()=>developBank(item)));details.append(body);a.append(details);h.append(a);}
}
$('bank-search').oninput=renderBank;
$('bank-export').onclick=()=>{if(!owner)return;const blob=new Blob([JSON.stringify({ideas:bankItems(),exported:new Date().toISOString()},null,2)],{type:'application/json'});const u=URL.createObjectURL(blob),a=el('a');a.href=u;a.download='adsnoop-idea-bank.json';a.click();setTimeout(()=>URL.revokeObjectURL(u),1000);};
function lock(){$('mobile-plan-date').textContent='';$('mobile-plan-day').textContent='';closeMobileMenu();$('mobile-more').dataset.sectionActive='false';generation++;owner='';memeRanked=[];memeLimit=8;$('meme-template-results').replaceChildren();$('meme-template-search').value='';clearStill();$('still-editor').hidden=true;$('video-editor').hidden=false;$('mode-video').setAttribute('aria-pressed','true');$('mode-still').setAttribute('aria-pressed','false');clipPickerAll=false;clipPickerKey='';$('clip-picker-list').replaceChildren();clearBankForm();$('bank-search').value='';$('bank-count').textContent='';$('bank-status').textContent='';$('bank-cards').replaceChildren();planDay=0;planWeek=0;for(const id of ['plan-summary','plan-weeks','plan-days','plan-posts'])$(id).replaceChildren();$('plan-status').textContent='';$('plan-start').value='';aiRequest?.abort();aiRequest=null;aiEnabled=false;$('ai-generate').disabled=true;$('ai-state').textContent='Checking availability';$('ai-status').textContent='Checking availability…';$('ai-brief').value='';$('ai-results').replaceChildren();$('ai-results').hidden=true;request?.abort();db?.close();db=null;selected.clear();seen.clear();urls.forEach(URL.revokeObjectURL);urls=[];for(const id of ['library-cards','queue-cards','idea-cards','saved-sources'])$(id).replaceChildren();$('film-cards').replaceChildren();$('chosen-idea').hidden=true;$('chosen-idea').textContent='';resetDraft();$('library-count').textContent='0';$('queue-count').textContent='0';currentIdea=null;onlySaved=false;$('scene-search').value='';$('scene-filter').value='all';$('featured-scene').replaceChildren();}

const refreshIndicator=$('studio-refresh-indicator');
let pullOrigin=null,pullDistance=0,refreshingStudio=false;
const standaloneStudio=()=>window.matchMedia('(display-mode: standalone)').matches||navigator.standalone===true;
const atTop=()=>Math.max(window.scrollY,document.documentElement.scrollTop,document.body.scrollTop)<=1;
function refreshGuard(){
 if($('clip').disabled||stillBusy||aiRequest||(owner&&$('import-url').disabled)){refreshIndicator.textContent='Finish your current export or generation first.';refreshIndicator.hidden=false;setTimeout(()=>{if(!refreshingStudio)refreshIndicator.hidden=true;},2200);return false;}
 if(($('clip').files?.length||stillImage||$('still-headline').value.trim())&&!confirm('Refresh Content Studio? Exported content and saved planner changes are kept. Loaded media and unfinished image edits may need to be selected again.'))return false;
 return true;
}
function refreshStudio(){if(refreshingStudio||!refreshGuard())return;refreshingStudio=true;refreshIndicator.textContent='Refreshing to the latest version…';refreshIndicator.hidden=false;document.activeElement?.blur();const u=new URL(location.href);u.searchParams.set('_studio_reload',String(Date.now()));location.replace(u.href);}
$('mobile-refresh').onclick=()=>{closeMobileMenu();refreshStudio();};
const cleanRefreshUrl=new URL(location.href);if(cleanRefreshUrl.searchParams.has('_studio_reload')){cleanRefreshUrl.searchParams.delete('_studio_reload');history.replaceState(history.state,'',cleanRefreshUrl.href);}
if(standaloneStudio()){
 document.documentElement.classList.add('studio-standalone');
 document.addEventListener('touchstart',e=>{const t=e.target;if(refreshingStudio||!atTop()||e.touches.length!==1||t.closest?.('input,textarea,select,button,a,video,canvas,[contenteditable],.mobile-studio-nav,.plan-days,.plan-weeks,.reaction-pills')){pullOrigin=null;return;}pullOrigin={x:e.touches[0].clientX,y:e.touches[0].clientY};pullDistance=0;},{passive:true});
 document.addEventListener('touchmove',e=>{if(!pullOrigin||e.touches.length!==1)return;const t=e.touches[0],dx=t.clientX-pullOrigin.x,dy=t.clientY-pullOrigin.y;if(!atTop()||dy<0||Math.abs(dx)>Math.max(18,dy*.65)){pullOrigin=null;refreshIndicator.hidden=true;return;}if(dy<12)return;if(e.cancelable)e.preventDefault();pullDistance=dy;refreshIndicator.hidden=false;refreshIndicator.textContent=dy>=85?'Release to refresh':'Pull down to refresh';},{passive:false});
 document.addEventListener('touchend',()=>{const ready=pullOrigin&&pullDistance>=85;pullOrigin=null;pullDistance=0;if(ready)refreshStudio();if(!refreshingStudio&&refreshIndicator.textContent!=='Finish your current export or generation first.')refreshIndicator.hidden=true;},{passive:true});
 document.addEventListener('touchcancel',()=>{pullOrigin=null;pullDistance=0;if(!refreshingStudio)refreshIndicator.hidden=true;},{passive:true});
}

window.addEventListener('studio:locked',lock);
window.addEventListener('studio:allowed',async e=>{lock();owner=e.detail.userId;void initAI();const gen=generation;try{const handle=await openDB(owner);if(gen!==generation){handle.close();return;}db=handle;restoreDraft();ideas(true);savedSources();planToday();tab(tabFromUrl(),'replace');await refresh();}catch(err){$('status').textContent='Local storage unavailable. You can still download individual exports.';restoreDraft();ideas(true);planToday();tab(tabFromUrl(),'replace');}});
})();
