import {readDirectoryObject,writeDirectoryObject,readSnapshot,storeReady} from './creative-store';
import {knownAdvertisers} from './brand-search';
import brandsFile from '@/content/seasonal/brands.json';
const idOK = (s:unknown) => typeof s==='string' && /^\d{1,30}$/.test(s);

// The UK brands the seasonal collections track (content/seasonal/brands.json): pinned Page IDs,
// plus the IDs production has since verified for the rest (R2 snapshot seasonal-brand-pages).
// These are Pages already checked by hand or by a verified lookup, so search can use them by name.
type Tracked={id:string;name:string;alias:string};
const pinned:Tracked[]=((brandsFile as {brands?:{name:string;id?:string;pageName?:string}[]}).brands||[])
 .filter(b=>idOK(b.id)).map(b=>({id:b.id!,name:b.pageName||b.name,alias:b.name}));
let tracked:Tracked[]=pinned,trackedAt=0;
async function trackedBrands(){
 if(Date.now()-trackedAt<6*3600e3)return tracked;
 trackedAt=Date.now();
 try{
  const saved=JSON.parse((await readSnapshot('seasonal-brand-pages'))||'null');
  const lookups:Record<string,{id?:string;pageName?:string}>=saved?.lookups||{};
  const extra=Object.entries(lookups).filter(([,v])=>idOK(v?.id)).map(([name,v])=>({id:v.id!,name:v.pageName||name,alias:name}));
  const ids=new Set(pinned.map(b=>b.id));
  tracked=[...pinned,...extra.filter(b=>!ids.has(b.id))];
 }catch{tracked=pinned;}
 return tracked;
}

type SocialEvidence = {website?:string;instagramHandle?:string;verifiedAt:number};
type Page = {social?:SocialEvidence;id:string; name:string; alias?:string; category?:string; seen:string[]; lastSeen:number};
const LIMIT = 1500, SAMPLE = 100;
let pages = new Map<string,Page>(), pending = new Map<string,Page>();
let refreshed = 0, task:Promise<void>|undefined, timer:ReturnType<typeof setTimeout>|undefined;

function merge(map:Map<string,Page>, p:Page) {
 const old=map.get(p.id);
 const latest=old && old.lastSeen>p.lastSeen ? old : p;
 const social = (old?.social?.verifiedAt ?? 0) > (p.social?.verifiedAt ?? 0) ? old?.social : p.social;
 map.set(p.id,{...latest, social, alias:latest.alias||old?.alias||p.alias, category:latest.category||old?.category||p.category,
  seen:[...new Set([...(old?.seen||[]),...p.seen])].slice(-SAMPLE)});
 if(map.size>LIMIT){
  const oldest=[...map.values()].sort((a,b)=>a.lastSeen-b.lastSeen)[0];
  map.delete(oldest.id);
 }
}
async function sync() {
 const response=await readDirectoryObject();
 if(!response.ok && response.status!==404)throw Error('Directory unavailable');
 const etag=response.headers.get('etag');
 if(response.ok&&!etag)throw Error('Missing directory revision');
 const saved:Page[]=response.ok?await response.json():[];
 if(!Array.isArray(saved))throw Error('Invalid directory');
 const merged=new Map<string,Page>();
 for(const p of saved.slice(0,LIMIT))if(p&&idOK(p.id)&&typeof p.name==='string'&&Array.isArray(p.seen))merge(merged,p);
 const batch=new Map(pending);
 for(const p of batch.values())merge(merged,p);
 if(batch.size){
  const result=await writeDirectoryObject(JSON.stringify([...merged.values()]),etag);
  if(!result.ok)throw Error('Directory update deferred');
  for(const [id,p] of batch)if(pending.get(id)===p)pending.delete(id);
 }
 for(const p of pending.values())merge(merged,p);
 pages=merged;refreshed=Date.now();
}
function schedule(delay:number){
 if(!storeReady||timer)return;
 timer=setTimeout(()=>{timer=undefined;void refresh();},delay);
 timer.unref();
}
function refresh(){
 if(!storeReady)return Promise.resolve();
 if(!task)task=sync().catch(()=>{}).finally(()=>{task=undefined;if(pending.size)schedule(5000);});
 return task;
}
export function observePage(id:string,name:string,seen:string[]=[],alias?:string,category?:string,social?:SocialEvidence){
 if(!idOK(id)||!name||name.length>160)return;
 const p={id,name,alias,category,social,seen:seen.filter(idOK).slice(0,SAMPLE),lastSeen:Date.now()};
 merge(pages,p);
 if(storeReady){merge(pending,p);schedule(1000);}
}
export function observeAds(rows:{id:string;page_id:string;page_name:string}[]){
 const grouped=new Map<string,{name:string;ids:string[]}>();
 for(const row of rows){
  if(!idOK(row.page_id)||!row.page_name)continue;
  const group=grouped.get(row.page_id)||{name:row.page_name,ids:[]};
  group.ids.push(String(row.id));grouped.set(row.page_id,group);
 }
 for(const [id,g] of grouped)observePage(id,g.name,g.ids);
}
const words=(s:string)=>s.toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
function score(input:string,name:string){
 const q=words(input),n=words(name);if(!q||!n)return 0;
 if(n===q)return 5;
 if((' '+n+' ').includes(' '+q+' '))return 4;
 const a=q.replace(/ /g,''),b=n.replace(/ /g,'');if(a===b)return 3;
 // One insertion, deletion or substitution, restricted to longer names.
 if(a.length<5||Math.abs(a.length-b.length)>1)return 0;
 let i=0,j=0,errors=0;
 while(i<a.length&&j<b.length){if(a[i]===b[j]){i++;j++;continue;}if(++errors>1)return 0;if(a.length>=b.length)i++;if(b.length>=a.length)j++;}
 return errors+a.length-i+b.length-j<=1?1:0;
}
async function directoryPages(){
 if(Date.now()-refreshed>60000)await refresh();
 const combined=new Map(pages);
 for(const p of knownAdvertisers)if(!combined.has(p.pageId))combined.set(p.pageId,{id:p.pageId,name:p.pageName,lastSeen:0,seen:[]});
 const curated=new Map<string,string>();
 for(const b of await trackedBrands()){
  curated.set(b.id,b.alias);
  const cur=combined.get(b.id);
  if(!cur)combined.set(b.id,{id:b.id,name:b.name,alias:b.alias,lastSeen:0,seen:[]});
  else if(!cur.alias)combined.set(b.id,{...cur,alias:b.alias});
 }
 return {combined,curated};
}
export async function directoryIdentity(id:string){
 if(!idOK(id))return undefined;
 const {combined}=await directoryPages();
 const page=combined.get(id);
 if(!page)return undefined;
 const social=page.social;
 const current=social && Date.now()-social.verifiedAt<30*86400000;
 return {id:page.id,name:page.name,category:page.category,website:current?social.website:undefined,
  instagramHandle:current?social.instagramHandle:undefined};
}
export async function directorySearch(q:string,handle=false){
 const {combined,curated}=await directoryPages();
 return [...combined.values()].map(p=>({id:p.id,name:p.name,alias:p.alias,curated:curated.get(p.id),category:p.category,adCount:p.seen.length,lastSeen:p.lastSeen,
  score:handle?Number(p.alias?.toLowerCase()===q.toLowerCase()):Math.max(score(q,p.name),p.alias?score(q,p.alias):0)}))
 .filter(p=>p.score).sort((a,b)=>b.score-a.score||b.lastSeen-a.lastSeen).slice(0,12);
}
