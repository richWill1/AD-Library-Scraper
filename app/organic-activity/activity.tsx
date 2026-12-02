'use client';
import {useEffect,useState} from 'react';
type Post={id:string;timestamp:string;caption?:string;permalink?:string;media_product_type?:string;media_type?:string};
type Feed={posts:Post[];partial:boolean};
export default function Activity({handle}:{handle:string}){
  const [feed,setFeed]=useState<Feed|null>(null),[error,setError]=useState('');
  useEffect(()=>{const c=new AbortController();setFeed(null);setError('');
    async function load(){const r=await fetch('/api/public-instagram?handle='+encodeURIComponent(handle),{signal:c.signal});const data=await r.json();if(!r.ok||!Array.isArray(data.posts))throw Error(data.error||'Instagram activity is temporarily unavailable.');setFeed(data);}
    load().catch(e=>{if(!c.signal.aborted)setError(e.message);});return ()=>c.abort();
  },[handle]);
  const today=new Date(),week=7*86400000,end=Date.UTC(today.getUTCFullYear(),today.getUTCMonth(),today.getUTCDate()-(today.getUTCDay()+6)%7);
  return <article><h2>@{handle}</h2><a href={'https://www.instagram.com/'+handle+'/'}>Open Instagram profile ↗</a>{!feed?<p role="status">{error||'Loading public posts…'}</p>:<><h3>Posts per week</h3>{feed.partial&&<p>Partial history. Counts include only the posts returned.</p>}<ul>{Array.from({length:4},(_,i)=>{const start=end-(4-i)*week;return <li key={start}>Week of {new Date(start).toLocaleDateString('en-GB',{timeZone:'UTC',month:'short',day:'numeric'})} · {feed.posts.filter(p=>Date.parse(p.timestamp)>=start&&Date.parse(p.timestamp)<start+week).length} posts</li>;})}</ul><h3>Recent posts</h3>{!feed.posts.length&&<p>No public posts returned.</p>}{feed.posts.map(p=><p key={p.id}><strong>{p.media_product_type==='REELS'?'Reel':p.media_type}</strong> · {p.timestamp.slice(0,10)}<br/>{p.caption} {p.permalink?.startsWith('https://')&&<a href={p.permalink}>View post</a>}</p>)}</>}</article>;
}
