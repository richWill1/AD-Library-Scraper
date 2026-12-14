// Private workspace input model. Only explicit, bounded fields cross the API.
export type Kind = 'ad' | 'collection' | 'competitor' | 'research' | 'brief';
export class WorkspaceError extends Error {
  constructor(public status:number, message:string, public code='INVALID_REQUEST'){super(message);}
}
export const text=(v:unknown,max=200)=>typeof v==='string'?v.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g,'').trim().slice(0,max):'';
export function required(v:unknown,max=200){const s=text(v,max);if(!s)throw new WorkspaceError(400,'Please enter a name.');return s;}
export const uuid=(v:unknown):v is string=>typeof v==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
export const pageId=(v:unknown)=>typeof v==='string'&&/^\d{1,30}$/.test(v)?v:'';
function website(v:unknown){const s=text(v,500);if(!s)return '';try{const u=new URL(s);if(u.protocol!=='https:'||u.username||u.password)throw Error();return u.origin+u.pathname;}catch{throw new WorkspaceError(400,'Use a full HTTPS website address.');}}
const count=(v:unknown)=>typeof v==='number'&&Number.isSafeInteger(v)&&v>=0?v:null;
function instagramMedia(v:unknown){const s=text(v,2000);try{const u=new URL(s);return u.protocol==='https:'&&/(?:^|\.)(?:cdninstagram\.com|fbcdn\.net)$/.test(u.hostname)?u.href:'';}catch{return '';}}
export function projectData(v:any){return {name:required(v?.name,120),website:website(v?.website),industry:text(v?.industry,120),description:text(v?.description,3000),audience:text(v?.audience,2000),positioning:text(v?.positioning,2000),logo:website(v?.logo)};}
export function entryData(kind:Kind,v:any):Record<string,unknown>{
 if(!v||typeof v!=='object'||Array.isArray(v))throw new WorkspaceError(400,'Invalid content.');
 if(kind==='ad'){
  // Organic Instagram posts share the saved-creative record. Their numeric media
  // ID and permalink identify the source; the brand's own CDN image is optional.
  if(v.platform==='instagram'){
   const id=pageId(v.id);if(!id)throw new WorkspaceError(400,'A valid Instagram post ID is required.');
   const link=text(v.sourceUrl,300);if(!/^https:\/\/www\.instagram\.com\/(?:p|reel|tv)\/[A-Za-z0-9_-]{4,40}\/?$/.test(link))throw new WorkspaceError(400,'A valid Instagram post link is required.');
   const handle=text(v.handle,30).replace(/^@/,'').toLowerCase();
   return {id,platform:'instagram',handle:/^[a-z0-9_.]{1,30}$/.test(handle)?handle:'',pageName:text(v.pageName,200),copy:text(v.copy,12000),start:text(v.start,40),format:text(v.format,40),thumbnail:instagramMedia(v.thumbnail),likes:count(v.likes),comments:count(v.comments),notes:text(v.notes,5000),sourceUrl:link};
  }
  const id=pageId(v.id);if(!id)throw new WorkspaceError(400,'A valid Meta ad ID is required.');
  const thumbnail=typeof v.thumbnail==='string'&&new RegExp('^https://media\\.adsnoop\\.co\\.uk/creatives/v1/'+id+'/[a-zA-Z0-9_.-]+$').test(v.thumbnail)?v.thumbnail:'';
  return {id,thumbnail,platform:'meta',pageId:pageId(v.pageId),pageName:text(v.pageName,200),title:text(v.title,600),copy:text(v.copy,12000),start:text(v.start,40),end:text(v.end,40),format:text(v.format,40),platforms:Array.isArray(v.platforms)?v.platforms.filter((x:unknown)=>typeof x==='string').map((x:string)=>text(x,40)).slice(0,10):[],reach:typeof v.reach==='number'&&Number.isFinite(v.reach)&&v.reach>=0?v.reach:null,notes:text(v.notes,5000),sourceUrl:`https://www.facebook.com/ads/library/?id=${id}`};
 }
 if(kind==='collection')return {name:required(v.name,120),description:text(v.description,2000)};
 if(kind==='competitor'){
  const id=pageId(v.pageId||v.id);
  const instagram=text(v.instagram,100).replace(/^@/,'').toLowerCase();
  if(instagram&&!/^[a-z0-9_.]{1,30}$/.test(instagram))throw new WorkspaceError(400,'Enter a valid Instagram handle.');
  // A competitor needs at least one confirmed source: a Meta Page (paid ads)
  // or an Instagram account (organic-only tracking).
  if(!id&&!instagram)throw new WorkspaceError(400,'Add a Meta Page or an Instagram account for this competitor.');
  const group=['direct','aspirational','reference'].includes(v.group)?v.group:'';
  return {name:required(v.name,200),pageId:id,...(instagram?{instagram}:{}),website:website(v.website),...(group?{group}:{}),relationship:'user-confirmed'};
 }
 if(kind==='research'){
  const query=required(v.query,200),id=pageId(v.pageId),area=v.area==='organic-social'?'organic-social':'paid-media';
  const section=['ads','messaging','history'].includes(v.section)?v.section:'ads';
  const coverage=v.coverage==='EU_UK'?'EU_UK':'GB';
  return {name:text(v.name,200)||query,query,pageId:id,area,section,coverage,notes:text(v.notes,5000),path:id?`/${area}/${id}/${area==='paid-media'?'meta/'+section:'instagram'}?coverage=${coverage}`:`/paid-media?q=${encodeURIComponent(query)}`};
 }
 if(kind==='brief')return {name:required(v.name,200),content:text(v.content,24000)};
 throw new WorkspaceError(400,'Unknown content type.');
}
export function kindOf(v:unknown):Kind {if(!['ad','collection','competitor','research','brief'].includes(String(v)))throw new WorkspaceError(400,'Unknown content type.');return v as Kind;}
