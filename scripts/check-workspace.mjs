import assert from 'node:assert/strict';
import {PGlite} from '@electric-sql/pglite';
import {generateKeyPairSync,sign} from 'node:crypto';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {moduleLoader} from './test-module.mjs';
const dir=await mkdtemp(join(tmpdir(),'adsnoop-workspace-'));
let db=new PGlite(dir);
globalThis.workspaceQuery=async(sql,values)=>{if(!values&&sql.includes(';')){await db.exec(sql);return {rows:[],rowCount:0};}const r=await db.query(sql,values);return {...r,rowCount:r.affectedRows||r.rows.length};};
const pg='data:text/javascript;base64,'+Buffer.from(`export class Pool {on(){} async connect(){return {query:globalThis.workspaceQuery,release(){}};}}`).toString('base64');
process.env.WORKSPACES_ENABLED='true';process.env.WORKSPACE_DATABASE_URL='postgres://test-only';
const issuer='https://test.clerk.accounts.dev';
process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY='pk_test_'+Buffer.from('test.clerk.accounts.dev$').toString('base64');process.env.CLERK_SECRET_KEY='sk_test_testonly';
const {privateKey,publicKey}=generateKeyPairSync('rsa',{modulusLength:2048});const jwk={...publicKey.export({format:'jwk'}),kid:'key1',alg:'RS256',use:'sig'};
const originalFetch=globalThis.fetch;globalThis.fetch=async()=>Response.json({keys:[jwk]});
function jwt(user='user_Alice',overrides={}){const head=Buffer.from(JSON.stringify({alg:'RS256',kid:'key1'})).toString('base64url');const body=Buffer.from(JSON.stringify({sub:user,iss:issuer,azp:'https://adsnoop.co.uk',iat:Math.floor(Date.now()/1000),exp:Math.floor(Date.now()/1000)+120,...overrides})).toString('base64url');return head+'.'+body+'.'+sign('RSA-SHA256',Buffer.from(head+'.'+body),privateKey).toString('base64url');}
const load=moduleLoader({pg});const route=await load('app/api/workspace/route.ts');
const req=(token,body)=>new Request('https://adsnoop.co.uk/api/workspace',{method:body?'POST':'GET',headers:{...(token?{Authorization:'Bearer '+token}:{}),'Content-Type':'application/json'},body:body?JSON.stringify(body):undefined});
async function get(token){const r=await route.GET(req(token));return {status:r.status,headers:r.headers,data:await r.json()};}
async function send(token,body,status=200){const r=await route.POST(req(token,body));const data=await r.json();assert.equal(r.status,status,JSON.stringify(data));return data;}
try{
 assert.equal((await get()).status,401);
 for(const claims of [{iss:'https://other.clerk.accounts.dev'},{azp:'https://evil.example'},{azp:null},{exp:0},{iat:Math.floor(Date.now()/1000)+100}])assert.equal((await get(jwt('user_Alice',claims))).status,401);
 const alice=jwt(),bob=jwt('user_Bob');let a=await get(alice),b=await get(bob);assert.equal(a.status,200);assert.notEqual(a.data.workspace.id,b.data.workspace.id);assert.match(a.headers.get('cache-control'),/no-store/);assert.equal(a.headers.get('vary'),'Authorization');
 assert.equal((await get(alice)).data.workspace.id,a.data.workspace.id);
 // Reproduce Render's HTTPS termination: the internal URL can be HTTP while
 // Origin remains the browser's public HTTPS origin.
 for(const headers of [
  {origin:'https://adsnoop.co.uk',host:'adsnoop.co.uk'},
  {origin:'https://adsnoop.co.uk',host:'localhost:10000','x-forwarded-host':'adsnoop.co.uk'},
  {origin:'https://adsnoop.co.uk',host:'adsnoop-web.onrender.com','x-forwarded-host':'adsnoop.co.uk'}
 ]){
  const r=await route.POST(new Request('http://localhost:10000/api/workspace',{method:'POST',headers:{...headers,Authorization:'Bearer '+alice,'Content-Type':'application/json'},body:JSON.stringify({action:'project.create',data:{name:'Proxy verification'}})}));
  assert.equal(r.status,200,await r.clone().text());const d=await r.json();await send(alice,{action:'project.delete',id:d.result.id,revision:1});
 }
 for(const origin of ['https://evil.example','https://preview.adsnoop.co.uk','null','not-an-origin','https://adsnoop.co.uk:444']){
  const r=await route.POST(new Request('http://localhost:10000/api/workspace',{method:'POST',headers:{origin,host:'adsnoop.co.uk','x-forwarded-host':'adsnoop.co.uk',Authorization:'Bearer '+alice,'Content-Type':'application/json'},body:JSON.stringify({action:'project.create',data:{name:'Rejected origin'}})}));assert.equal(r.status,403);
 }

 a=await send(alice,{action:'project.create',data:{name:'Alice brand',website:'https://brand.example?secret=not-saved',audience:'UK homeowners',positioning:'Helpful design'}});const p=a.result.id;assert.equal(a.projects[0].data.website,'https://brand.example/');
 b=await send(bob,{action:'project.create',data:{name:'Bob brand'}});const bp=b.result.id;
 await send(bob,{action:'project.update',id:p,revision:1,data:{name:'Stolen'}},404);
 await send(bob,{action:'project.delete',id:p,revision:1},404);
 await send(bob,{action:'entry.create',projectId:p,kind:'brief',data:{name:'Cross-account'}},404);
 a=await send(alice,{action:'entry.create',projectId:p,kind:'ad',data:{id:'123456789',pageName:'Advertiser',copy:'Try our product',reach:null,access_token:'NEVER STORE'}});const ad=a.result.id;assert.equal(a.entries[0].data.reach,null);assert.ok(!JSON.stringify(a).includes('NEVER STORE'));
 const dup=await send(alice,{action:'entry.create',projectId:p,kind:'ad',data:{id:'123456789',copy:'second'}});assert.equal(dup.result.id,ad);assert.equal(dup.entries.length,1);assert.equal(dup.entries[0].data.copy,'Try our product');
 a=await send(alice,{action:'entry.create',projectId:p,kind:'collection',data:{name:'Hooks'}});const col=a.result.id;
 a=await send(alice,{action:'collection.add',collectionId:col,adId:ad});assert.equal(a.memberships.length,1);
 await send(alice,{action:'collection.add',collectionId:col,adId:ad});assert.equal((await get(alice)).data.memberships.length,1);
 await send(bob,{action:'entry.update',id:ad,revision:1,data:{id:'123456789',copy:'stolen'}},404);
 await send(bob,{action:'entry.delete',id:ad,revision:1},404);
 await send(bob,{action:'collection.add',collectionId:col,adId:ad},404);
 b=await send(bob,{action:'entry.create',projectId:bp,kind:'collection',data:{name:'Bob collection'}});
 await send(alice,{action:'collection.add',collectionId:b.result.id,adId:ad},404);
 const second=await send(alice,{action:'project.create',data:{name:'Alice second'}});const p2=second.result.id;
 const col2=await send(alice,{action:'entry.create',projectId:p2,kind:'collection',data:{name:'Second project'}});
 await send(alice,{action:'collection.add',collectionId:col2.result.id,adId:ad},400);
 a=await send(alice,{action:'entry.update',id:ad,revision:1,data:{...a.entries.find(e=>e.id===ad).data,notes:'Private insight'}});assert.equal(a.entries.find(e=>e.id===ad).revision,2);
 await send(alice,{action:'entry.update',id:ad,revision:1,data:{id:'123456789',notes:'Stale overwrite'}},409);
 await send(alice,{action:'entry.update',id:ad,revision:2,data:{id:'999',notes:'Changed identity'}},400);
 await send(alice,{action:'entry.delete',id:ad,revision:1},409);
 for(const [kind,data]of [['research',{name:'Christmas research',query:'offers',pageId:'123456',path:'https://evil.example',coverage:'EU_UK'}],['brief',{name:'Creative direction',content:'Audience: families\nHook: better design'}],['competitor',{name:'Rival',pageId:'123456',website:'https://rival.example'}]])await send(alice,{action:'entry.create',projectId:p,kind,data});
 a=(await get(alice)).data;assert.match(a.entries.find(e=>e.kind==='research').data.path,/^\/paid-media\/123456\/meta\/ads/);assert.ok(!JSON.stringify(a).includes('evil.example'));assert.ok(!JSON.stringify((await get(bob)).data).includes('Private insight'));
 // Instagram-only competitors, competitor groups and saved organic posts.
 const igOnly=await send(alice,{action:'entry.create',projectId:p,kind:'competitor',data:{name:'Organic rival',instagram:'@Organic.Rival',group:'direct'}});
 a=igOnly;const igc=a.entries.find(e=>e.id===igOnly.result.id);assert.equal(igc.data.pageId,'');assert.equal(igc.data.instagram,'organic.rival');assert.equal(igc.data.group,'direct');
 assert.equal((await send(alice,{action:'entry.create',projectId:p,kind:'competitor',data:{name:'Organic rival again',instagram:'organic.rival'}})).result.id,igOnly.result.id);
 await send(alice,{action:'entry.create',projectId:p,kind:'competitor',data:{name:'No sources'}},400);
 a=await send(alice,{action:'entry.update',id:igc.id,revision:igc.revision,data:{...igc.data,pageId:'987654',group:'unknown'}});assert.equal(a.entries.find(e=>e.id===igc.id).data.pageId,'987654');assert.ok(!('group' in a.entries.find(e=>e.id===igc.id).data));
 const post=await send(alice,{action:'entry.create',projectId:p,kind:'ad',data:{platform:'instagram',id:'123456789',sourceUrl:'https://www.instagram.com/reel/AbC_12-x/',handle:'@Rival',copy:'Caption',likes:10,comments:-1,thumbnail:'https://evil.example/x.jpg'}});
 a=post;const saved=a.entries.find(e=>e.id===post.result.id);assert.notEqual(saved.id,ad);assert.equal(saved.data.platform,'instagram');assert.equal(saved.data.handle,'rival');assert.equal(saved.data.comments,null);assert.equal(saved.data.thumbnail,'');
 await send(alice,{action:'entry.create',projectId:p,kind:'ad',data:{platform:'instagram',id:'5',sourceUrl:'https://evil.example/p/abc/'}},400);
 await send(alice,{action:'entry.update',id:saved.id,revision:saved.revision,data:{...saved.data,platform:'meta'}},400);
 const imported=await send(alice,{action:'import',projectId:p,importKey:'browser-test-001',ads:[{id:'111',copy:'Imported'}]});assert.equal(imported.result.imported,1);
 assert.equal((await send(alice,{action:'import',projectId:p,importKey:'browser-test-001',ads:[{id:'111',copy:'Imported'}]})).result.imported,0);
 await send(alice,{action:'import',projectId:p,importKey:'browser-test-002',ads:[{id:'222',copy:'Should roll back'},{id:'invalid'}]},400);
 assert.ok(!(await get(alice)).data.entries.some(e=>e.data.id==='222'));
 await send(alice,{action:'project.create',data:{name:'bad',website:'javascript:alert(1)'}},400);
 assert.ok(!(await get(alice)).data.projects.some(p=>p.data.name==='bad'));
 a=await send(alice,{action:'collection.remove',collectionId:col,adId:ad});assert.equal(a.memberships.length,0);
 await send(alice,{action:'collection.add',collectionId:col,adId:ad});
 await db.close();db=new PGlite(dir);assert.ok((await get(alice)).data.entries.some(e=>e.data.notes==='Private insight'));
 a=await send(alice,{action:'project.update',id:p,revision:1,data:{name:'Updated'}});assert.equal(a.projects.find(x=>x.id===p).revision,2);
 await send(alice,{action:'project.delete',id:p,revision:1},409);
 a=await send(alice,{action:'project.delete',id:p,revision:2});assert.ok(!a.projects.some(x=>x.id===p));assert.ok(!a.entries.some(e=>e.project_id===p));assert.equal(a.memberships.length,0);assert.equal((await get(bob)).data.projects.length,1);
 process.env.WORKSPACES_ENABLED='false';assert.equal((await get(alice)).status,503);process.env.WORKSPACES_ENABLED='true';
 const huge=new Request('https://adsnoop.co.uk/api/workspace',{method:'POST',headers:{Authorization:'Bearer '+alice,'Content-Type':'application/json'},body:'a'.repeat(1_500_001)});assert.equal((await route.POST(huge)).status,413);
 console.log('Workspace checks passed: real RSA JWTs, issuer/origin/expiry, anonymous denial, personal provisioning, cross-user and cross-project isolation, immutable source IDs, revisions, missing metrics, atomic/idempotent imports, cascade deletion, persistence after restart and feature-off protection.');
}finally{await db.close();await rm(dir,{recursive:true,force:true});globalThis.fetch=originalFetch;delete globalThis.workspaceQuery;}
