import './style.css';
import Activity from './activity';

type Entity = {id:string; label:string; description?:string};
type Claim = {rank?:string; mainsnak?:{datavalue?:{value?:unknown}}};
async function directory(params:Record<string,string>) {
  const res=await fetch('https://www.wikidata.org/w/api.php?'+new URLSearchParams({format:'json',...params}),{next:{revalidate:3600},signal:AbortSignal.timeout(6500),headers:{'User-Agent':'AdSnoop/1.0 (https://adsnoop.co.uk)'}});
  if(!res.ok)throw Error();
  const result=await res.json();
  if(result.error)throw Error();
  return result;
}
async function brands(q:string) {
  const search=await directory({action:'wbsearchentities',search:q,language:'en',limit:'10'});
  const entities:Entity[]=search.search;
  if(!entities.length)return [];
  const details=await directory({action:'wbgetentities',ids:entities.map(e=>e.id).join('|'),props:'claims'});
  return entities.flatMap(e=>{
    const claims:Claim[]=details.entities[e.id]?.claims?.P2003||[];
    const handles=new Set(claims.filter(c=>c.rank!=='deprecated').map(c=>c.mainsnak?.datavalue?.value).filter((v):v is string=>typeof v==='string' && /^[a-z0-9._]{1,30}$/i.test(v)));
    return [...handles].map(handle=>({...e,handle}));
  });
}
export const metadata={title:'Organic activity · AdSnoop'};
export default async function Page({searchParams}:{searchParams:Promise<{q?:string;handle?:string}>}){
  const params=await searchParams;
  const q=typeof params.q==='string'?params.q.trim().slice(0,120):'';
  const handle=typeof params.handle==='string' && /^[a-z0-9._]{1,30}$/i.test(params.handle)?params.handle:'';
  let choices:Awaited<ReturnType<typeof brands>>=[], failed=false;
  if(q&&!handle){try{choices=await brands(q);}catch{failed=true;}}
  return <main className="oa"><nav><a href="/">AdSnoop</a><a href="/">Discover ads</a><a aria-current="page" href="/organic-activity">Organic activity</a></nav><section><h1>Organic activity</h1><form><label htmlFor="brand">Search for a brand</label><div><input id="brand" name="q" defaultValue={q} required maxLength={120} placeholder="Brand name" /><button>Search</button></div></form>
  {handle?<Activity handle={handle}/>:q?<><h2>Instagram profiles for {q}</h2>{choices.length?<ul>{choices.map(c=><li key={c.id+c.handle}><a href={'?'+new URLSearchParams({q,handle:c.handle})}>{c.label} · @{c.handle}</a><p>{c.description}</p></li>)}</ul>:<p>{failed?'The brand directory is temporarily unavailable.':'No Instagram profile was found for this name in the brand directory.'}</p>}
  <details><summary>Know the Instagram handle?</summary><form><input type="hidden" name="q" value={q}/><label htmlFor="handle">Instagram username without @</label><div><input id="handle" name="handle" pattern="[A-Za-z0-9._]{1,30}" required/><button>View activity</button></div></form></details></>:null}</section></main>;
}
