(() => {
'use strict';
const $=id=>document.getElementById(id), esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const standalone=document.body.hasAttribute('data-private-workspace');
const portal=standalone&&/^\/portal\/?$/.test(location.pathname);
let pilot=false,accessVersion=0,workspaceAvailable=false, portalAuthReady=false, studioOwner=false;
const INTEL_VIEWS=['home','feed','competitors','saved','insights'];
let enabled=false,identity='',auth=null,snapshot=null,loading=false,busy=false,epoch=0,view='home',query='',collectionFilter='',noticeTimer=0,pendingAd=null,pendingCompetitor=null;
const activeKey=()=>`adsnoop-active-project-${identity}`;
let projectId='';
const project=()=>snapshot?.projects.find(p=>p.id===projectId)||null;
const entries=kind=>(snapshot?.entries||[]).filter(e=>(!projectId||e.project_id===projectId)&&(!kind||e.kind===kind));
const button=(label,action,extra='',style='secondary')=>`<button type="button" class="pw-button ${style}" data-pw="${action}" ${extra}>${esc(label)}</button>`;
const link=(label,path)=>`<a class="pw-button secondary" href="${esc(path)}">${esc(label)}</a>`;
function notify(message){let el=$('pw-notice');if(!el){el=document.createElement('div');el.id='pw-notice';el.setAttribute('role','status');el.setAttribute('aria-live','polite');document.body.append(el);}el.textContent=message;el.classList.add('visible');clearTimeout(noticeTimer);noticeTimer=setTimeout(()=>el.classList.remove('visible'),6500);}
function rememberProject(){try{sessionStorage.setItem(activeKey(),projectId);if(projectId&&standalone)localStorage.setItem(activeKey(),projectId);}catch{}}
function emitSaved(){window.dispatchEvent(new CustomEvent('adsnoop:workspace-updated',{detail:{ads:entries('ad')}}));}
function selectProject(id){projectId=snapshot?.projects.some(p=>p.id===id)?id:snapshot?.projects[0]?.id||'';rememberProject();if(standalone&&view!=='projects'){const url=new URL(location.href);url.searchParams.set('project',projectId);for(const k of ['c','item','brands','theme'])url.searchParams.delete(k);history.replaceState(null,'',url.pathname+url.search);}sidebar();context();emitSaved();window.dispatchEvent(new CustomEvent('adsnoop:brand-changed',{detail:{projectId}}));if(standalone)render();}
function readView(){if(portal){view='publishing';return;}const params=new URLSearchParams(location.search),v=params.get('view');view=v==='overview'?'home':[...INTEL_VIEWS,'projects','collections','history','briefs','publishing','settings'].includes(v)?v:'home';}
// In-workspace navigation keeps the page, the signed-in session and the selected
// brand; the URL always names the view and the brand so Back/Forward and refresh work.
// Intelligence views update themselves from 'adsnoop:workspace-updated';
// redrawing them here would reset the feed and the reader's position.
function renderSoft(){if(INTEL_VIEWS.includes(view)&&window.adsnoopIntel&&project()&&$('pw-main')?.dataset.intelReady===projectId)return;render();}
function workspaceUrl(next,extra={}){const params=new URLSearchParams();if(next&&next!=='home')params.set('view',next);if(projectId&&next!=='projects')params.set('project',projectId);for(const [k,v]of Object.entries(extra))if(v)params.set(k,v);const q=params.toString();return '/workspace'+(q?'?'+q:'');}
function go(next,extra={},replace=false){if(!standalone){location.href=workspaceUrl(next,extra);return;}try{sessionStorage.setItem('adsnoop-scroll:'+location.search,String(scrollY));}catch{}const from=view;view=next;history[replace?'replaceState':'pushState'](replace?history.state:{biFrom:from},'',workspaceUrl(next,extra));query='';collectionFilter='';sidebar();render();scrollTo(0,0);document.body.classList.remove('pw-sidebar-open');}
const ICONS={home:'<path d="M3 10.5 12 3l9 7.5"/><path d="M5 9.5V21h5v-6h4v6h5V9.5"/>',feed:'<rect x="3" y="3" width="7.5" height="9" rx="1.5"/><rect x="13.5" y="3" width="7.5" height="5.5" rx="1.5"/><rect x="3" y="15" width="7.5" height="6" rx="1.5"/><rect x="13.5" y="11.5" width="7.5" height="9.5" rx="1.5"/>',competitors:'<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c.6-3.6 3.2-5.5 6.5-5.5s5.9 1.9 6.5 5.5"/><path d="M16 4.8a3.5 3.5 0 0 1 0 6.4M18 14.8c1.9.7 3.1 2.4 3.5 5.2"/>',saved:'<path d="M6 3.5h12v17l-6-4.2-6 4.2z"/>',insights:'<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>',studio:'<path d="m4 20 10-10M13 5l1-2 1 2 2 1-2 1-1 2-1-2-2-1zM19 11l.7-1.3L21 9l-1.3-.7L19 7l-.7 1.3L17 9l1.3.7z"/>',briefs:'<path d="M14 3H6.5A1.5 1.5 0 0 0 5 4.5v15A1.5 1.5 0 0 0 6.5 21h11a1.5 1.5 0 0 0 1.5-1.5V8z"/><path d="M14 3v5h5M8.5 13h7M8.5 17h5"/>',history:'<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',settings:'<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',discover:'<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>',organic:'<rect x="3.5" y="3.5" width="17" height="17" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="17" cy="7" r=".6"/>',more:'<circle cx="5" cy="12" r="1.3"/><circle cx="12" cy="12" r="1.3"/><circle cx="19" cy="12" r="1.3"/>',chevron:'<path d="m7 10 5 5 5-5"/>',check:'<path d="m5 12.5 4.5 4.5L19 7.5"/>',plus:'<path d="M12 5v14M5 12h14"/>',panel:'<rect x="3" y="4" width="18" height="16" rx="2.5"/><path d="M9 4v16"/>'};
const icon=(name,size=18)=>`<svg class="pw-icon" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[name]||''}</svg>`;
function brandMark(p,size=''){const name=p?.data.name||'?';return `<span class="pw-mark ${size}" aria-hidden="true">${p?.data.logo?`<img src="${esc(p.data.logo)}" alt="" loading="lazy">`:esc(name.split(/\s+/).map(w=>w[0]).join('').slice(0,2).toUpperCase())}</span>`;}
function competitorCount(id){return (snapshot?.entries||[]).filter(e=>e.project_id===id&&e.kind==='competitor').length;}
function brandMenu(){
 const items=snapshot?.projects||[];
 return `<div class="pw-brand-menu" id="pw-brand-menu" role="menu" aria-label="Brands" hidden>${items.length>5?'<input class="pw-brand-search" type="search" placeholder="Search brands" aria-label="Search brands" data-brand-search>':''}<div class="pw-brand-list">${items.map(p=>`<button type="button" role="menuitemradio" aria-checked="${p.id===projectId}" data-pw="switch-brand" data-id="${p.id}" data-name="${esc(p.data.name.toLowerCase())}">${brandMark(p,'small')}<span><b>${esc(p.data.name)}</b><small>${competitorCount(p.id)} competitor${competitorCount(p.id)===1?'':'s'}</small></span>${p.id===projectId?icon('check',16):''}</button>`).join('')}</div><div class="pw-brand-actions"><button type="button" role="menuitem" data-pw="new-project">${icon('plus',16)}New brand</button><a role="menuitem" href="/workspace?view=projects" data-view="projects">Manage brands</a></div></div>`;
}
function brandButton(extra=''){const p=project();if(!p)return '';const n=competitorCount(p.id);return `<button type="button" class="pw-brand-button ${extra}" data-pw="brand-menu" aria-haspopup="menu" aria-expanded="false" aria-label="Brand: ${esc(p.data.name)}. Switch brand">${brandMark(p)}<span class="pw-brand-text"><b>${esc(p.data.name)}</b><small>${n} competitor${n===1?'':'s'} tracked</small></span>${icon('chevron',16)}</button>`;}
function sidebar(){
 // The sidebar belongs to the authenticated workspace experience.
 // Public research keeps its original header, including for signed-in users.
 const privateArea=standalone||/^\/(?:my-competitors|tracker)(?:\/|$)/.test(location.pathname);
 if(portal||!workspaceAvailable||!identity||!privateArea){
  $('pw-sidebar')?.remove();document.querySelectorAll('.pw-mobile-toggle,.pw-shade,#pw-tabbar,#pw-mobile-brand').forEach(el=>el.remove());
  document.body.classList.remove('pw-shell','pw-narrow','pw-sidebar-open');return;
 }
 let side=$('pw-sidebar');if(!side){side=document.createElement('aside');side.id='pw-sidebar';side.className='pw-sidebar';side.setAttribute('aria-label','Workspace navigation');document.body.prepend(side);document.body.classList.add('pw-shell');
  const mobile=document.createElement('button');mobile.className='pw-mobile-toggle';mobile.dataset.pw='menu';mobile.setAttribute('aria-label','Open navigation');mobile.setAttribute('aria-controls','pw-sidebar');mobile.setAttribute('aria-expanded','false');mobile.innerHTML=icon('more',20);document.body.append(mobile);
  const shade=document.createElement('button');shade.className='pw-shade';shade.dataset.pw='menu';shade.setAttribute('aria-label','Close navigation');shade.tabIndex=-1;document.body.append(shade);
  try{document.body.classList.toggle('pw-narrow',localStorage.getItem('adsnoop-sidebar-collapsed')==='true');}catch{}
 }
 const tab=new URLSearchParams(location.search).get('tab');
 const current=key=>standalone?(key===view||key==='saved'&&view==='feed'&&tab==='saved'||key==='briefs'&&view==='briefs'):false;
 const item=(name,label,key,url)=>{const internal=!url;const href=internal?workspaceUrl(key):url;const active=internal?current(key):location.pathname===url||location.pathname.startsWith(url+'/');return `<a href="${esc(href)}" title="${esc(label)}"${internal&&standalone?` data-view="${key}"`:''}${active?' aria-current="page"':''}>${icon(name)}<span class="pw-label">${esc(label)}</span></a>`;};
 side.innerHTML=`<div class="pw-brand"><a href="/workspace" aria-label="AdSnoop workspace home"><img class="pw-wordmark" src="/brand/adsnoop-wordmark-dark.svg" alt="AdSnoop"><img class="pw-eyes" src="/brand/adsnoop-eyes-dark.svg" alt=""></a><button class="pw-icon-button" data-pw="collapse" aria-label="${document.body.classList.contains('pw-narrow')?'Expand':'Collapse'} navigation" aria-expanded="${!document.body.classList.contains('pw-narrow')}">${icon('panel')}</button></div>`+
 (snapshot?.projects.length?`<div class="pw-switch">${brandButton()}</div>`:'')+
 `<nav aria-label="Workspace">${item('home','Home','home')}${item('feed','Creative feed','feed')}${item('competitors','Competitors','competitors')}${item('saved','Saved','saved')}${item('insights','Insights','insights')}</nav>`+
 `<p class="pw-section-label">Create</p><nav aria-label="Create">${studioOwner?item('studio','Content Studio','studio','/workspace/content-studio'):''}${item('briefs','Briefs','briefs')}</nav>`+
 `<p class="pw-section-label">Manage</p><nav aria-label="Manage">${item('history','Research history','history')}${item('settings','Settings','settings')}</nav>`+
 `<p class="pw-section-label">Public research</p><nav aria-label="Public research">${item('discover','Discover brands','','/paid-media')}${item('organic','Organic profiles','','/organic-social')}</nav>`;
 // Phones get a thumb-reachable tab bar and a brand switcher in the top bar.
 if(standalone){
  let bar=$('pw-tabbar');if(!bar){bar=document.createElement('nav');bar.id='pw-tabbar';bar.className='pw-tabbar';bar.setAttribute('aria-label','Workspace');document.body.append(bar);}
  const t=(name,label,key)=>`<a href="${esc(workspaceUrl(key))}" data-view="${key}"${current(key)?' aria-current="page"':''}>${icon(name,22)}<span>${label}</span></a>`;
  bar.innerHTML=t('home','Home','home')+t('feed','Feed','feed')+t('competitors','Competitors','competitors')+t('saved','Saved','saved')+`<button type="button" data-pw="menu" aria-label="More navigation" aria-controls="pw-sidebar">${icon('more',22)}<span>More</span></button>`;
  let mb=$('pw-mobile-brand');const top=document.querySelector('.pw-top');if(top&&snapshot?.projects.length){if(!mb){mb=document.createElement('div');mb.id='pw-mobile-brand';top.querySelector('.pw-public-brand')?.after(mb);}mb.innerHTML=brandButton('compact');}
  document.body.classList.add('pw-has-tabbar');
 }
 let menu=$('pw-brand-menu');const open=menu&&!menu.hidden;menu?.remove();if(snapshot?.projects.length){document.body.insertAdjacentHTML('beforeend',brandMenu());if(open)toggleBrandMenu(true);}
}
function toggleBrandMenu(force,anchor){
 const menu=$('pw-brand-menu');if(!menu)return;const show=force??menu.hidden;menu.hidden=!show;
 const buttons=document.querySelectorAll('[data-pw="brand-menu"]');buttons.forEach(b=>b.setAttribute('aria-expanded',String(show)));
 if(show){const a=anchor||[...buttons].find(b=>b.getClientRects().length);const r=a?.getBoundingClientRect();const phone=matchMedia('(max-width:720px)').matches;menu.classList.toggle('sheet',phone);if(r&&!phone){menu.style.left=Math.round(r.left)+'px';menu.style.top=Math.round(r.bottom+6)+'px';menu.style.width=Math.max(260,Math.round(r.width))+'px';}else{menu.style.left=menu.style.top=menu.style.width='';}
  (menu.querySelector('[data-brand-search]')||menu.querySelector('[aria-checked="true"]'))?.focus();}
}
function context(){
 // Signed-in users get a compact workspace menu at the top right of the header.
 // Signed-out visitors see nothing extra: the header's own Sign in button is enough.
 if(standalone)return;$('pw-context')?.remove();
 let wrap=$('pw-menu');
 if(!enabled||!identity){wrap?.remove();return;}
 if(!wrap){const acct=$('acct'),host=acct?.parentElement||document.querySelector('.topnav .nav-in');if(!host)return;wrap=document.createElement('div');wrap.id='pw-menu';wrap.className='pw-menu';if(acct)acct.before(wrap);else host.append(wrap);}
 const open=wrap.classList.contains('open'),switching=wrap.dataset.switching==='1',p=project(),brands=snapshot?.projects||[];
 const n=p?competitorCount(p.id):0,research=(()=>{try{return window.adsnoopResearchContext?.()||null;}catch{return null;}})();
 const target=research?.name||research?.query||'';
 const nav=(name,label,key)=>`<a class="pw-mi" role="menuitem" href="${esc(workspaceUrl(key))}">${icon(name,18)}<span>${esc(label)}</span></a>`;
 const head=p?`<button type="button" class="pw-mh" data-pw-switch aria-expanded="${switching}"${brands.length>1?'':' disabled'}>${brandMark(p)}<span class="pw-mh-text"><b>${esc(p.data.name)}</b><small>${n} competitor${n===1?'':'s'} tracked</small></span>${brands.length>1?`<span class="pw-mh-swap">${switching?'Done':'Switch'}</span>`:''}</button>`
  :`<div class="pw-mh"><span class="pw-mh-text"><b>Your workspace</b><small>Add a brand to start tracking</small></span></div>`;
 const list=switching?`<div class="pw-ml" role="group" aria-label="Choose brand">${brands.map(x=>`<button type="button" class="pw-mi${x.id===projectId?' on':''}" data-pw-pick="${x.id}" aria-pressed="${x.id===projectId}">${brandMark(x,'small')}<span>${esc(x.data.name)}</span>${x.id===projectId?icon('check',16):''}</button>`).join('')}</div>`:'';
 const save=!p?`<button type="button" class="pw-msave" data-pw="new-project">${icon('plus',17)}<span>Add your first brand</span></button>`
  :target?`<button type="button" class="pw-msave" data-pw="save-research">${icon('saved',17)}<span>Save “${esc(target)}” research</span></button><p class="pw-mhint">Saves to ${esc(p.data.name)}</p>`
  :`<p class="pw-mhint pw-mhint-solo">${icon('saved',15)}Search a brand to save your research.</p>`;
 wrap.innerHTML=`<button type="button" class="pw-menu-toggle" data-pw-menu aria-label="${open?'Close':'Open'} workspace menu" aria-haspopup="menu" aria-expanded="${open}" aria-controls="pw-menu-panel"><span></span><span></span><span></span></button>`+
 `<div class="pw-menu-panel" id="pw-menu-panel" role="menu">${head}${list}<nav class="pw-mnav" aria-label="Workspace">${nav('home','Workspace home','home')}${nav('feed','Creative feed','feed')}${nav('competitors','Competitors','competitors')}${nav('saved','Saved','saved')}</nav><div class="pw-mfoot">${save}</div></div>`;
}
function toggleWorkspaceMenu(force,keyboard){const wrap=$('pw-menu');if(!wrap)return;const show=force??!wrap.classList.contains('open');if(show){wrap.dataset.switching='';wrap.classList.add('open');context();if(keyboard)wrap.querySelector('.pw-menu-panel a, .pw-menu-panel button:not([disabled])')?.focus({preventScroll:true});}else{wrap.classList.remove('open');const t=wrap.querySelector('[data-pw-menu]');t?.setAttribute('aria-expanded','false');t?.setAttribute('aria-label','Open workspace menu');}}
document.addEventListener('click',e=>{
 if(e.target.closest('[data-pw-menu]')){toggleWorkspaceMenu(undefined,e.detail===0);return;}
 const wrap=$('pw-menu');if(!wrap?.classList.contains('open'))return;
 if(e.target.closest('[data-pw-switch]')){wrap.dataset.switching=wrap.dataset.switching==='1'?'':'1';context();wrap.querySelector('[data-pw-switch]')?.focus();return;}
 const pick=e.target.closest('[data-pw-pick]');if(pick){wrap.dataset.switching='';if(pick.dataset.pwPick!==projectId){selectProject(pick.dataset.pwPick);notify('Switched to '+project()?.data.name+'.');}else context();return;}
 if(!e.target.closest('#pw-menu-panel')||e.target.closest('a,[data-pw]'))toggleWorkspaceMenu(false);
});
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&$('pw-menu')?.classList.contains('open')){toggleWorkspaceMenu(false);document.querySelector('[data-pw-menu]')?.focus();}});
async function request(command){
 const token=await auth?.token();if(!token)throw Error('Sign in again to access your workspace.');
 const r=await fetch('/api/workspace',{method:command?'POST':'GET',headers:{Authorization:'Bearer '+token,...(command?{'Content-Type':'application/json'}:{})},body:command?JSON.stringify(command):undefined,cache:'no-store',signal:AbortSignal.timeout(20000)});const data=await r.json();if(!r.ok){const e=Error(data.error||'Your changes could not be saved.');e.code=data.code;throw e;}return data;
}
async function refresh(){const version=epoch;loading=true;if(standalone)renderSoft();try{const data=await request();if(version!==epoch)return;snapshot=data;if(!projectId||!snapshot.projects.some(p=>p.id===projectId)){const missing=projectId;projectId=snapshot.projects[0]?.id||'';if(missing&&projectId)notify('That brand is not in your workspace. Showing '+snapshot.projects[0].data.name+'.');}rememberProject();sidebar();context();emitSaved();}catch(e){if(version===epoch)notify(e.message);}finally{if(version===epoch){loading=false;if(standalone)renderSoft();}}}
async function mutate(command){
 if(busy)throw Error('Please wait for your previous change to finish.');const version=epoch;busy=true;
 try{const data=await request(command);if(version!==epoch)throw Error('Your signed-in account changed. Reopen the workspace.');snapshot=data;projectId=snapshot.projects.some(p=>p.id===projectId)?projectId:snapshot.projects[0]?.id||'';rememberProject();sidebar();context();if(standalone)renderSoft();window.dispatchEvent(new CustomEvent('adsnoop:workspace-updated',{detail:{ads:entries('ad')}}));return data.result;}catch(e){if(e.code==='CONFLICT')await refresh();throw e;}finally{busy=false;}
}
async function setAuth(value){
 auth=value;
 if(pilot&&!portal){
  const version=++accessVersion;
  let allowed=false;
  try{
   const token=value?.userId&&await value.token();
   if(token){
    const r=await fetch('/api/content-studio/access',{headers:{Authorization:'Bearer '+token},cache:'no-store'});
    allowed=r.ok&&(await r.json()).allowed===true;
   }
  }catch{}
  if(version!==accessVersion)return;
  enabled=workspaceAvailable=allowed;
  if(!allowed){
   epoch++;identity='';snapshot=null;projectId='';loading=false;studioOwner=false;
   $('pw-dialog')?.close();sidebar();context();emitSaved();
   if(standalone){render();if(!value?.userId)$('pw-main').innerHTML=empty('Private brand workspace','Sign in with your pilot account.')+button('Sign in','signin');}
   return;
  }
 }
 if(!enabled)return;const user=value?.userId||'';if(user===identity&&(snapshot||loading||portalAuthReady))return;
 if(portal)portalAuthReady=true;
 epoch++;identity=user;studioOwner=false;snapshot=null;loading=false;projectId='';collectionFilter='';query='';pendingAd=null;pendingCompetitor=null;emitSaved();$('pw-dialog')?.close();
 if(standalone){$('pw-main').innerHTML='<p role="status">Opening your private workspace…</p>';const el=$('pw-account');el.replaceChildren();if(user){const mount=document.createElement('div');el.append(mount);window.Clerk?.mountUserButton(mount);}else el.innerHTML=button('Sign in','signin');}
 try{projectId=(standalone&&new URLSearchParams(location.search).get('project'))||sessionStorage.getItem(activeKey())||localStorage.getItem(activeKey())||'';}catch{}
 sidebar();context();if(portal){render();return;}if(user){const studioEpoch=epoch;void (async()=>{try{const token=await value?.token();if(!token)return;const r=await fetch('/api/content-studio/access',{headers:{Authorization:'Bearer '+token},cache:'no-store'});if(studioEpoch===epoch&&r.ok&&(await r.json()).allowed===true&&studioEpoch===epoch){studioOwner=true;sidebar();}}catch{}})();await refresh();try{const pending=JSON.parse(sessionStorage.getItem('adsnoop-pending-ad')||'null');if(pending&&/^\d{1,30}$/.test(pending.id))await saveAd(pending);const comp=JSON.parse(sessionStorage.getItem('adsnoop-pending-competitor')||'null');if(comp&&/^\d{1,30}$/.test(comp.id))await saveCompetitor(comp);}catch{}}else if(standalone)render();
}
function authGate(){if(identity)return false;auth?.signup?.();notify('Create a free workspace to save inspiration, organise competitors and resume your research.');return true;}
function field(key,label,value='',type='text',max=200){return `<label for="pw-field-${key}">${esc(label)}</label>${type==='textarea'?`<textarea id="pw-field-${key}" name="${key}" maxlength="${max}">${esc(value)}</textarea>`:`<input id="pw-field-${key}" name="${key}" type="${type}" value="${esc(value)}" maxlength="${max}" ${key==='name'?'required':''}>`}`;}
function dialog(title,html,onSubmit,label='Save'){
 let d=$('pw-dialog');if(!d){d=document.createElement('dialog');d.id='pw-dialog';d.setAttribute('aria-labelledby','pw-dialog-title');document.body.append(d);}
 d.innerHTML=`<form><h2 id="pw-dialog-title">${esc(title)}</h2>${html}<p class="pw-form-error" role="alert"></p><div class="pw-actions">${button('Cancel','cancel')}<button type="submit" class="pw-button">${esc(label)}</button></div></form>`;
 d.querySelector('form').onsubmit=async e=>{e.preventDefault();const btn=d.querySelector('[type=submit]');btn.disabled=true;const form=Object.fromEntries(new FormData(e.currentTarget));try{await onSubmit(form);d.close();}catch(err){d.querySelector('.pw-form-error').textContent=err.message;}finally{btn.disabled=false;}};d.showModal();
}
function editProject(id){if(authGate())return;const p=snapshot?.projects.find(p=>p.id===id);dialog(p?'Edit project':'A home for your next great idea',field('name','Brand or client name',p?.data.name,'text',120)+field('website','Website',p?.data.website,'url',500)+field('industry','Industry',p?.data.industry,'text',120)+field('description','About the brand',p?.data.description,'textarea',3000)+field('audience','Target audience',p?.data.audience,'textarea',2000)+field('positioning','Brand positioning',p?.data.positioning,'textarea',2000)+field('logo','Logo URL (optional)',p?.data.logo,'url',500),async data=>{const result=await mutate({action:p?'project.update':'project.create',id:p?.id,revision:p?.revision,data});selectProject(result.id);if(pendingAd){const ad=pendingAd;pendingAd=null;try{await saveAd(ad);}catch(err){pendingAd=ad;notify(err.message);}}if(pendingCompetitor){const comp=pendingCompetitor;pendingCompetitor=null;try{await saveCompetitor(comp);}catch(err){pendingCompetitor=comp;notify(err.message);}}notify(p?'Project updated.':'Your project is ready.');},p?'Save changes':'Create project');}
function editEntry(kind,id){if(authGate())return;if(!project()){editProject();return;}const e=snapshot?.entries.find(e=>e.id===id),d=e?.data||{};
 const fields=kind==='competitor'?field('name','Competitor name',d.name)+field('pageId','Meta Page ID',d.pageId)+field('instagram','Instagram handle (optional)',d.instagram,'text',31)+field('website','Website (optional)',d.website,'url',500):kind==='research'?field('name','Session name',d.name)+field('query','Advertiser or research query',d.query)+field('pageId','Meta Page ID (optional)',d.pageId)+field('notes','Research notes',d.notes,'textarea',5000):kind==='ad'?field('notes','Private notes',d.notes,'textarea',5000):kind==='brief'?field('name','Brief name',d.name)+field('content','Creative brief',d.content,'textarea',24000):field('name','Collection name',d.name)+field('description','What belongs here?',d.description,'textarea',2000);
 dialog(`${e?'Edit':'New'} ${kind==='ad'?'ad notes':kind}`,fields,async values=>{await mutate({action:e?'entry.update':'entry.create',id:e?.id,revision:e?.revision,kind,projectId,data:{...d,...values}});notify('Saved to your private workspace.');});
}
function confirmDelete(type,id){const e=(type==='project'?snapshot.projects:snapshot.entries).find(e=>e.id===id);if(!e)return;dialog(`Delete ${type==='project'?'project':e.kind}?`,`<p>${type==='project'?'This deletes the project and all of its saved ads, collections, competitors, research and briefs.':'This removes this item from your workspace.'}</p><p><b>${esc(e.data.name||e.data.title||e.data.pageName||'Saved ad')}</b></p>`,async()=>{await mutate({action:type==='project'?'project.delete':'entry.delete',id,revision:e.revision});notify('Deleted.');},'Delete');}
function empty(title,description,action,label){return `<section class="pw-empty"><h2>${esc(title)}</h2><p>${esc(description)}</p><div class="pw-actions">${action?button(label,action,'',''):link('Explore advertiser ads','/paid-media')}</div></section>`;}
function projectCard(p){const ads=snapshot.entries.filter(e=>e.project_id===p.id&&e.kind==='ad').length;return `<article class="pw-project"><span class="pw-project-mark" aria-hidden="true">${p.data.logo?`<img src="${esc(p.data.logo)}" alt="" loading="lazy">`:esc(p.data.name.slice(0,2).toUpperCase())}</span><h3>${esc(p.data.name)}</h3><p>${esc(p.data.industry||'Brand project')} · ${ads} saved ad${ads===1?'':'s'}</p><div class="pw-actions">${button('Open project','open-project',`data-id="${p.id}"`,'')}${button('Edit','edit-project',`data-id="${p.id}"`)}${button('Delete','delete-project',`data-id="${p.id}"`,'danger')}</div></article>`;}
function entryCard(e){
 const d=e.data,collections=(snapshot?.entries||[]).filter(c=>c.kind==='collection'&&c.project_id===e.project_id),member=(snapshot.memberships||[]).filter(m=>m.ad_id===e.id).map(m=>m.collection_id);
 const title=d.name||d.title||d.pageName||'Saved advertisement';let content='';const thumb=d.thumbnail&&/^https:\/\/media\.adsnoop\.co\.uk\/creatives\/v1\//.test(d.thumbnail)?`<img class="pw-ad-thumb" src="${esc(d.thumbnail)}" alt="Saved ad creative" loading="lazy">`:'';
 if(e.kind==='ad')content=`<span class="pw-tag">${esc(d.pageName||'Meta advertiser')}</span><div class="pw-copy">${esc(d.copy||'Open the original ad for its creative.')}</div><p class="pw-muted">UK reach: ${d.reach==null?'Unavailable':Number(d.reach).toLocaleString('en-GB')} · ${esc(d.format||'Format unavailable')}</p>${d.notes?`<p class="pw-copy">${esc(d.notes)}</p>`:''}<div class="pw-collection-list">${collections.filter(c=>member.includes(c.id)).map(c=>`<button data-pw="collection-remove" data-id="${e.id}" data-collection="${c.id}" aria-label="Remove from ${esc(c.data.name)}">${esc(c.data.name)} ×</button>`).join('')}</div>${collections.some(c=>!member.includes(c.id))?`<label class="pw-muted">Add to collection <select data-pw-add-collection="${e.id}" aria-label="Add saved ad to collection"><option value="">Choose collection…</option>${collections.filter(c=>!member.includes(c.id)).map(c=>`<option value="${c.id}">${esc(c.data.name)}</option>`).join('')}</select></label>`:''}`;
 else if(e.kind==='collection')content=`<p class="pw-copy">${esc(d.description||'Ideas that belong together.')}</p><p class="pw-muted">${snapshot.memberships.filter(m=>m.collection_id===e.id).length} saved ads</p>`;
 else if(e.kind==='research')content=`<p class="pw-copy">${esc(d.query)}${d.notes?'\n\n'+esc(d.notes):''}</p><p class="pw-muted">Resumes a fresh search. Earlier results may have changed.</p>`;
 else if(e.kind==='competitor')content=`<p class="pw-muted">${d.pageId?'Meta Page '+esc(d.pageId):'Organic only'} · Added by you</p><p>${d.instagram?`<a href="https://www.instagram.com/${esc(d.instagram)}/" target="_blank" rel="noopener noreferrer">@${esc(d.instagram)}</a>`:""}</p>`;
 else content=`<div class="pw-copy">${esc(d.content||'Add your audience, objective, hook, proof and next step.')}</div>`;
 const href=e.kind==='ad'?d.sourceUrl:e.kind==='research'?d.path:e.kind==='competitor'&&d.pageId?`/paid-media/${d.pageId}/meta/ads`:'';
 return `<article class="pw-entry">${thumb}<time datetime="${esc(e.created_at)}">${new Date(e.created_at).toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric'})}</time><h3>${esc(title)}</h3>${content}<div class="pw-actions">${e.kind==="competitor"&&d.pageId?link("Organic Instagram",`/organic-social/${encodeURIComponent(d.name.toLowerCase().replace(/[^a-z0-9]+/g,"-"))}-${encodeURIComponent(d.pageId)}/instagram`):""}${href?`<a class="pw-button secondary" href="${esc(href)}"${e.kind==='ad'?' target="_blank" rel="noopener noreferrer"':''}>${e.kind==='research'?'Resume research':e.kind==='ad'?'View on Meta ↗':'Research ads'}</a>`:''}${e.kind==='collection'?button('Open collection','open-collection',`data-id="${e.id}"`):''}${button(e.kind==='ad'?'Notes':'Edit','edit-entry',`data-id="${e.id}"`)}${e.kind==='brief'?button('Export','export-brief',`data-id="${e.id}"`):''}${button('Remove','delete-entry',`data-id="${e.id}"`,'danger')}</div></article>`;
}
function localAds(){const rows=new Map();for(const key of ['adsnoop-live-preview-saved-v1','research-board-v2'])try{const data=JSON.parse(localStorage.getItem(key)||'[]');for(const ad of Array.isArray(data)?data:[])if(ad&&/^\d{1,30}$/.test(ad.id)&&typeof ad.copy==='string')rows.set(ad.id,ad);}catch{}return [...rows.values()];}
function render(){
 if(!standalone)return;const main=$('pw-main');delete main.dataset.intelReady;if(loading&&!snapshot){main.innerHTML='<p role="status" class="pw-body-status">Loading your private projects and saved ideas…</p>';return;}
 if(portal){
  const entry=$('portal-entry'), overview=$('portal-overview');
  const signedIn=enabled&&!!identity;
  main.hidden=!signedIn;
  overview.hidden=signedIn;
  document.body.toggleAttribute('data-portal-signed-in',signedIn);
  if(signedIn){entry.replaceChildren();window.adsnoopPublishing?.mount(main,auth,identity);}
  else if(enabled&&auth)entry.innerHTML=`<div class="pw-actions">${button('Sign in to AdSnoop','signin','','')}${button('Create an account','signup')}</div>`;
  else entry.innerHTML='<p role="status">AdSnoop sign-in is temporarily unavailable.</p>';
  return;
 }
 if(!enabled){main.innerHTML=empty('Your workspace is getting ready','Secure personal storage is being prepared. You can keep researching public advertisements.');return;}
 if(view==='publishing'&&!identity){main.innerHTML=`<h1>Business Portal</h1><p class="pw-intro">Sign in to AdSnoop, then connect your Facebook Pages and linked Instagram profiles through Meta.</p><div class="pw-actions">${button('Sign in to AdSnoop','signin','','')}${button('Create an account','signup')}</div>`;return;}
 if(!identity){main.innerHTML=`<p class="pw-eyebrow">Your free AdSnoop workspace</p><h1>Keep the ideas.<br>Make something great.</h1><p class="pw-intro">Great ads deserve a second look. Create your free AdSnoop workspace to save inspiration, organise competitors and pick up your research where you left off.</p><div class="pw-actions">${button('Create your free workspace','signup','','')}${button('Sign in','signin')}${link('Explore public ads','/paid-media')}</div>`;return;}
 if(view==='publishing'){window.adsnoopPublishing?.mount(main,auth,identity);return;}
 if(!snapshot){main.innerHTML=empty('Your workspace couldn’t be loaded','Retry to reconnect to your private workspace.','refresh','Try again');return;}
 if(INTEL_VIEWS.includes(view)){
  if(!project()){main.innerHTML=empty('Start with a brand','Create a brand to track its competitors, browse their creative and save ideas.','new-project','Create your first project');return;}
  if(window.adsnoopIntel){window.adsnoopIntel.render(main,view);main.dataset.intelReady=projectId;}else main.innerHTML='<p role="status" class="pw-body-status">Opening your brand…</p>';
  return;
 }
 const p=project(),labels={projects:'Brands',collections:'Collections',history:'Research history',briefs:'Creative briefs',settings:'Settings'};
 main.innerHTML=`<div class="pw-heading-row"><div><p class="pw-eyebrow">${esc(view==='projects'?'Your workspace':p?.data.name||'Personal workspace')}</p><h1>${esc(labels[view])}</h1>${view==='briefs'?'<p class="pw-intro">Briefs you create from competitor creative land here. Edit and export them.</p>':''}</div><div class="pw-actions">${button('Refresh','refresh')}${view==='projects'||!p?button('New project','new-project','',''):view==='collections'?button('New collection','new-collection','',''):view==='competitors'?button('Add competitor','new-competitor','',''):view==='history'?button('Save research','new-research','',''):view==='briefs'?button('New brief','new-brief','',''):view==='overview'?button('Edit project','edit-project',`data-id="${p.id}"`):''}</div></div>`;
 if(view==='settings'){main.innerHTML+=`<section class="pw-empty"><h2>Personal · Private · Free</h2><p>Your workspace is visible only to your signed-in account. Projects have no plan limit. Changes sync when you save; use Refresh to load changes made on another device. You can manage your account with the profile button above.</p><div class="pw-actions">${button('Export my workspace','export-workspace')}${button('Sign out','signout')}</div></section>`;return;}
 if(view==='projects'){main.innerHTML+=snapshot.projects.length?`<div class="pw-grid">${snapshot.projects.map(projectCard).join('')}</div>`:empty('Start with a brand','Create a project for your brand or a client. Add your audience and positioning, then collect the ideas worth testing.','new-project','Create your first project');return;}
 if(!p){main.innerHTML+=empty('Give your research a home','A project brings your saved ads, collections, competitors and briefs together.','new-project','Create your first project');return;}
 const local=localAds();if(local.length&&(view==='overview'||view==='saved'))main.innerHTML+=`<div class="pw-import"><div><b>${local.length} saved ad${local.length===1?'':'s'} on this browser</b><p>Choose whether to copy these into ${esc(p.data.name)}. Browser originals stay intact.</p></div>${button('Review import','import')}</div>`;
 if(view==='overview'){
  main.innerHTML+=`<div class="pw-stats">${[['ad','Saved ads'],['collection','Collections'],['competitor','Competitors'],['research','Research sessions']].map(([k,label])=>`<div><strong>${entries(k).length}</strong><span>${label}</span></div>`).join('')}</div><div class="pw-profile">${[['website','Website'],['audience','Audience'],['positioning','Positioning']].filter(([k])=>p.data[k]).map(([k,label])=>`<span><b>${label}</b>${esc(p.data[k])}</span>`).join('')}</div><div class="pw-actions">${link('Discover advertiser ads','/paid-media')}${link('Saved inspiration','/workspace?view=saved')}${button('New creative brief','new-brief')}</div><section class="pw-recent"><h2>Recent research & inspiration</h2>${entries().length?`<div class="pw-grid">${entries().slice(0,6).map(entryCard).join('')}</div>`:empty('Your next campaign starts with a little snooping','Search a competitor and save the ads that catch your eye. They’ll be waiting here when you need them.')}</section>`;return;
 }
 const kind={saved:'ad',collections:'collection',competitors:'competitor',history:'research',briefs:'brief'}[view];let rows=entries(kind);
 if(collectionFilter){const ids=new Set(snapshot.memberships.filter(m=>m.collection_id===collectionFilter).map(m=>m.ad_id));rows=rows.filter(e=>ids.has(e.id));main.innerHTML+=`<p class="pw-muted">Collection: ${esc(snapshot.entries.find(e=>e.id===collectionFilter)?.data.name)} ${button('Show all saved ads','clear-collection')}</p>`;}
 const filtered=rows.filter(e=>JSON.stringify(e.data).toLowerCase().includes(query.toLowerCase()));
 main.innerHTML+=`<form class="pw-search" id="pw-search"><input type="search" aria-label="Search saved content" name="q" placeholder="Search across your personal saved content…" value="${esc(query)}"><button class="pw-button secondary">Search</button></form>`;
 if(query){const matches=snapshot.entries.filter(e=>JSON.stringify(e.data).toLowerCase().includes(query.toLowerCase()));main.innerHTML+=`<p class="pw-muted">${matches.length} matching items across your workspace</p><div class="pw-grid">${matches.map(entryCard).join('')}</div>`;}
 else main.innerHTML+=filtered.length?`<div class="pw-grid">${filtered.map(entryCard).join('')}</div>`:empty(`No ${view==='saved'?'saved ads':view==='history'?'research sessions':view} yet`,view==='saved'?'Save an advertisement from an existing research card.':view==='collections'?'Collect a mood, a hook or a campaign direction. Add saved ads to your collections.':view==='history'?'Save a competitor investigation or industry query and come back to it later.':view==='competitors'?'Add competitors to this project, then research their latest ads.':'Build a creative direction with your audience, objective, hook and production notes.',view==='saved'?null:`new-${kind}`,view==='saved'?'':`Create ${kind}`);
}
async function saveAd(ad){if(!enabled)return false;if(authGate()){try{sessionStorage.setItem('adsnoop-pending-ad',JSON.stringify(ad));}catch{}return true;}
 if(!snapshot){notify('Your workspace is still loading. Please try again.');return true;}if(!project()){pendingAd=ad;editProject();return true;}
 const saved=entries('ad').find(e=>e.data.id===ad.id);if(saved){confirmDelete('entry',saved.id);return true;}await mutate({action:'entry.create',kind:'ad',projectId,data:ad});try{sessionStorage.removeItem('adsnoop-pending-ad');}catch{}notify('Saved to '+project().data.name+'.');return true;
}
async function saveCompetitor(data){if(!enabled)return false;if(authGate()){try{sessionStorage.setItem('adsnoop-pending-competitor',JSON.stringify(data));}catch{}return true;}if(!snapshot){notify('Your workspace is still loading. Please try again.');return true;}if(!project()){pendingCompetitor=data;editProject();return true;}await mutate({action:'entry.create',kind:'competitor',projectId,data:{name:data.name,pageId:data.id||data.pageId}});try{sessionStorage.removeItem('adsnoop-pending-competitor');}catch{}notify('Competitor added to '+project().data.name+'.');return true;}
async function saveResearch(data){if(authGate())return;if(!project()){notify('Create a project before saving research.');editProject();return;}const d=data||window.adsnoopResearchContext?.();if(!d?.query){notify('Search for an advertiser, then save your research.');return;}await mutate({action:'entry.create',kind:'research',projectId,data:{name:d.name||d.query,...d}});notify('Research saved. Resume it from your workspace.');}
function download(filename,value){const url=URL.createObjectURL(new Blob([value],{type:'text/plain;charset=utf-8'}));const a=document.createElement('a');a.href=url;a.download=filename;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
async function importAds(){const ads=localAds();dialog('Copy browser saves to your account?',`<p>Copy <b>${ads.length} saved ads</b> from this browser into <b>${esc(project().data.name)}</b>, in your currently signed-in account. Only continue if these saves belong to you.</p><p class="pw-muted">The originals stay on this browser. Existing ads in this project are not duplicated.</p>`,async()=>{let imported=0;for(let n=0;n<ads.length;n+=100){const batch=ads.slice(n,n+100);const digest=[...new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(projectId+JSON.stringify(batch))))].map(x=>x.toString(16).padStart(2,'0')).join('');const result=await mutate({action:'import',projectId,importKey:'browser-'+digest,ads:batch});imported+=result.imported;}notify(imported+' ads copied. Browser originals preserved.');},'Copy to my account');}
async function action(name,el){
 if(name==='menu'){const open=document.body.classList.toggle('pw-sidebar-open');document.querySelector('.pw-mobile-toggle')?.setAttribute('aria-expanded',String(open));if(open)$('pw-sidebar')?.querySelector('a')?.focus();else document.querySelector('.pw-mobile-toggle')?.focus();return;}
 if(name==='collapse'){document.body.classList.toggle('pw-narrow');try{localStorage.setItem('adsnoop-sidebar-collapsed',String(document.body.classList.contains('pw-narrow')));}catch{}sidebar();return;}
 if(name==='signup'){auth?.signup?.();return;}if(name==='signin'){auth?.signin?.();return;}if(name==='signout'){await window.Clerk?.signOut();return;}if(name==='cancel'){$('pw-dialog').close();return;}
 if(name==='brand-menu'){toggleBrandMenu(undefined,el);return;}
 if(name==='switch-brand'){toggleBrandMenu(false);if(el.dataset.id!==projectId){selectProject(el.dataset.id);notify('Switched to '+project()?.data.name+'.');}return;}
 if(name==='new-project'){toggleBrandMenu(false);editProject();return;}if(name==='edit-project'){editProject(el.dataset.id);return;}if(name==='open-project'){selectProject(el.dataset.id);go('home');return;}
 if(name==='delete-project'){confirmDelete('project',el.dataset.id);return;}if(name==='delete-entry'){confirmDelete('entry',el.dataset.id);return;}
 if(name==='edit-entry'){const e=snapshot.entries.find(e=>e.id===el.dataset.id);if(e)editEntry(e.kind,e.id);return;}
 if(name.startsWith('new-')){editEntry(name.slice(4));return;}
 if(name==='open-collection'){view='saved';query='';collectionFilter=el.dataset.id;sidebar();render();return;}if(name==='clear-collection'){collectionFilter='';render();return;}
 if(name==='collection-remove'){await mutate({action:'collection.remove',collectionId:el.dataset.collection,adId:el.dataset.id});return;}
 if(name==='save-research'){await saveResearch();return;}if(name==='refresh'){await refresh();return;}if(name==='import'){await importAds();return;}
 if(name==='export-workspace'){download('adsnoop-private-workspace.json',JSON.stringify(snapshot,null,2));return;}
 if(name==='export-brief'){const e=snapshot.entries.find(e=>e.id===el.dataset.id);if(e)download('adsnoop-creative-brief.txt',`${e.data.name}\n${project()?.data.name||''}\n\n${e.data.content||''}`);}
}
document.addEventListener('click',e=>{
 const menu=$('pw-brand-menu');if(menu&&!menu.hidden&&!e.target.closest('#pw-brand-menu,[data-pw="brand-menu"]'))toggleBrandMenu(false);
 const nav=e.target.closest('a[data-view]');if(nav&&standalone&&!e.defaultPrevented&&e.button===0&&!e.metaKey&&!e.ctrlKey&&!e.shiftKey&&!e.altKey){e.preventDefault();toggleBrandMenu(false);const v=nav.dataset.view;if(v==='saved'){go('saved');return;}go(v);return;}
 const el=e.target.closest('[data-pw]');if(el){e.preventDefault();void action(el.dataset.pw,el).catch(err=>notify(err.message));}});
document.addEventListener('change',e=>{if(['pw-project','pw-context-project'].includes(e.target.id)){selectProject(e.target.value);return;}const ad=e.target.dataset.pwAddCollection;if(ad&&e.target.value)void mutate({action:'collection.add',collectionId:e.target.value,adId:ad}).catch(err=>notify(err.message));});
document.addEventListener('submit',e=>{if(e.target.id==='pw-search'){e.preventDefault();query=new FormData(e.target).get('q')||'';render();}});
document.addEventListener('keydown',e=>{if(e.key==='Tab'&&document.body.classList.contains('pw-sidebar-open')){const items=[...$('pw-sidebar').querySelectorAll('a,button,select')].filter(el=>el.getClientRects().length),first=items[0],last=items.at(-1);if(e.shiftKey&&document.activeElement===first){e.preventDefault();last?.focus();}else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first?.focus();}}if(e.key==='Escape'&&!$('pw-brand-menu')?.hidden){toggleBrandMenu(false);document.querySelector('[data-pw="brand-menu"]')?.focus();return;}if(e.key==='Escape'&&document.body.classList.contains('pw-sidebar-open'))void action('menu',document.querySelector('.pw-mobile-toggle'));});
addEventListener('adsnoop:route-changed',sidebar);
addEventListener('popstate',()=>{if(standalone){const before=view+'|'+projectId;readView();const id=new URLSearchParams(location.search).get('project');if(id&&id!==projectId&&snapshot?.projects.some(p=>p.id===id)){projectId=id;rememberProject();}sidebar();if(before!==view+'|'+projectId||!INTEL_VIEWS.includes(view))render();else window.adsnoopIntel?.route();return;}sidebar();});
document.addEventListener('input',e=>{if(e.target.matches('[data-brand-search]')){const q=e.target.value.trim().toLowerCase();for(const b of document.querySelectorAll('#pw-brand-menu [data-pw="switch-brand"]'))b.hidden=!!q&&!b.dataset.name.includes(q);}});
addEventListener('focus',()=>{if(identity&&snapshot&&!busy&&!$('pw-dialog')?.open)void refresh();});
async function start(){
 readView();sidebar();let cfg;try{cfg=await fetch('/api/auth/config',{cache:'no-store'}).then(r=>r.json());pilot=cfg.workspacePilot===true;workspaceAvailable=cfg.workspaceEnabled===true;enabled=workspaceAvailable||(portal&&cfg.enabled===true);}catch{}sidebar();context();
 if(!standalone){if((enabled||pilot)&&auth)await setAuth(auth);return;}if(!enabled&&!pilot){render();return;}
 try{if(!cfg.enabled)throw Error();const load=(src,attrs={})=>new Promise((resolve,reject)=>{const s=document.createElement('script');s.src=src;s.crossOrigin='anonymous';for(const [k,v]of Object.entries(attrs))s.setAttribute(k,v);s.onload=resolve;s.onerror=reject;document.head.append(s);});
  if(!window.Clerk){await load(`https://${cfg.frontendApi}/npm/@clerk/ui@1/dist/ui.browser.js`);await load(`https://${cfg.frontendApi}/npm/@clerk/clerk-js@6/dist/clerk.browser.js`,{'data-clerk-publishable-key':cfg.publishableKey});await window.Clerk.load({ui:{ClerkUI:window.__internal_ClerkUICtor}});}
  const update=({user})=>setAuth({userId:user?.id||'',token:()=>window.Clerk.session?.getToken(),signup:()=>window.Clerk.openSignUp({}),signin:()=>window.Clerk.openSignIn({})});window.Clerk.addListener(update);await update({user:window.Clerk.user});
 }catch{render();notify('Sign-in is temporarily unavailable. Please try again shortly.');}
}
// The intelligence views (home, feed, competitors, saved, insights) live in
// brand-intel.js and use this module for identity, the active brand and storage.
window.adsnoopWorkspace={
 snapshot:()=>snapshot,project,projectId:()=>projectId,entries,mutate,notify,go,icon,esc,dialog,field,
 identity:()=>identity,studioOwner:()=>studioOwner,editProject,confirmDelete,editEntry,refresh,
 memberships:()=>(snapshot?.memberships||[]),view:()=>view,
};
window.adsnoopPrivate={setAuth,saveAd,saveResearch,saveCompetitor,isEnabled:()=>enabled,watchFor:(user,page)=>enabled&&identity&&identity===user&&projectId?entries("competitor").find(e=>e.data.pageId===String(page))?.data:null,tracked:()=>entries('competitor'),saved:()=>entries('ad'),getProjectId:()=>projectId};
void start();
})();
