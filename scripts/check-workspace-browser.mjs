// Run a production server first: npm run build && npm start.
// Uses the real workspace route + embedded Postgres; only Clerk and public ad sources are fixtures.
import assert from 'node:assert/strict';
import {generateKeyPairSync,sign} from 'node:crypto';
import {mkdir,mkdtemp,rm} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {PGlite} from '@electric-sql/pglite';
import {moduleLoader} from './test-module.mjs';
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE||'playwright');
const base=process.env.TEST_BASE_URL||'http://localhost:3000';
const output=process.env.TEST_OUTPUT_DIR||'/private/tmp/adsnoop-browser-results';await mkdir(output,{recursive:true});
const dir=await mkdtemp(join(tmpdir(),'adsnoop-browser-db-'));const db=new PGlite(dir);
let tail=Promise.resolve();globalThis.workspaceConnect=async()=>{let release;const previous=tail;tail=new Promise(r=>release=r);await previous;return {release,query:async(sql,values)=>{if(!values&&sql.includes(';')){await db.exec(sql);return {rows:[],rowCount:0};}const r=await db.query(sql,values);return {...r,rowCount:r.affectedRows||r.rows.length};}};};
const pg='data:text/javascript;base64,'+Buffer.from('export class Pool {on(){} connect(){return globalThis.workspaceConnect();}}').toString('base64');
const issuer='https://fixture.clerk.accounts.dev',pk='pk_test_'+Buffer.from('fixture.clerk.accounts.dev$').toString('base64');
process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY=pk;process.env.CLERK_SECRET_KEY='sk_test_fixture';process.env.WORKSPACES_ENABLED='true';process.env.WORKSPACE_DATABASE_URL='postgres://test-only';
const {privateKey,publicKey}=generateKeyPairSync('rsa',{modulusLength:2048});const jwk={...publicKey.export({format:'jwk'}),kid:'fixture'};const realFetch=globalThis.fetch;globalThis.fetch=async()=>Response.json({keys:[jwk]});
const api=await moduleLoader({pg})('app/api/workspace/route.ts');
function token(user){const h=Buffer.from(JSON.stringify({alg:'RS256',kid:'fixture'})).toString('base64url'),b=Buffer.from(JSON.stringify({sub:user,iss:issuer,azp:'http://localhost:3000',iat:Math.floor(Date.now()/1000),exp:Math.floor(Date.now()/1000)+3600})).toString('base64url');return h+'.'+b+'.'+sign('RSA-SHA256',Buffer.from(h+'.'+b),privateKey).toString('base64url');}
const tokens={user_Alice:token('user_Alice'),user_Bob:token('user_Bob')};
const browser=await chromium.launch({headless:true});const errors=[];
async function context(user='user_Alice',workspaceEnabled=true){let workspaceRequests=0;
 const c=await browser.newContext({viewport:{width:1440,height:1050},reducedMotion:'reduce'});
 await c.addInitScript(({tokens,user})=>{
  let listeners=[];let id=sessionStorage.getItem('fixture_user')??user;
  const userFor=()=>id?{id,primaryEmailAddress:{emailAddress:'fixture@example.test'}}:null;
  window.fixtureSignIn=async(next)=>{id=next;sessionStorage.setItem('fixture_user',id);window.Clerk.user=userFor();for(const fn of listeners)await fn({user:userFor()});};
  window.Clerk={load:async()=>{},user:userFor(),session:{getToken:async()=>tokens[id]||null},addListener:fn=>{listeners.push(fn);return()=>{};},mountUserButton:el=>{el.textContent='Account';},openSignUp:()=>{window.fixtureSignupOpened=true;},openSignIn:()=>{window.fixtureSigninOpened=true;},signOut:()=>window.fixtureSignIn('')};
 },{tokens,user});
 await c.route('**/*',async route=>{
  const request=route.request(),url=new URL(request.url());if(url.origin!==base){if(url.pathname.includes('/npm/'))return route.fulfill({contentType:'application/javascript',body:''});return route.abort();}
  if(url.pathname==='/api/auth/config')return route.fulfill({json:{enabled:true,publishableKey:pk,frontendApi:'fixture.clerk.accounts.dev',workspaceEnabled}});
  if(url.pathname==='/api/workspace'){workspaceRequests++;
   const req=new Request(base+'/api/workspace',{method:request.method(),headers:request.headers(),body:request.method()==='POST'?request.postData():undefined});const r=await api[request.method()](req);return route.fulfill({status:r.status,headers:Object.fromEntries(r.headers),body:await r.text()});
  }
  const ad={id:'12345678',pageId:'123',pageName:'Fixture advertiser',title:'A better campaign',copy:'A fresh idea for your next campaign.',start:'2026-12-01',reach:null,format:'Image',platforms:['facebook']};
  if(url.pathname==='/api/account')return route.fulfill({json:{tracker:null,plan:'free'}});
  if(url.pathname==='/api/ads')return route.fulfill({json:{ads:[ad],pageId:'123',discovery:false,nextCursor:null,capturedAt:new Date().toISOString()}});
  if(url.pathname==='/api/health')return route.fulfill({json:{status:'ok',connection:{state:'connected'},mediaConfigured:false}});
  if(url.pathname==='/api/collector-status')return route.fulfill({json:{status:'reachable',code:'OK'}});
  if(url.pathname==='/api/media')return route.fulfill({json:{items:[],code:'NO_MEDIA'}});
  if(url.pathname.startsWith('/api/'))return route.fulfill({json:{advertisers:[],formats:{},items:[],ads:[],code:'NOT_CONFIGURED'}});
  return route.continue();
 });
 const page=await c.newPage();page.on('pageerror',e=>errors.push(e.message));return {c,page,requests:()=>workspaceRequests};
}
try{
 const {c,page}=await context();await page.goto(base+'/workspace');await page.getByRole('button',{name:'Create your first project',exact:true}).waitFor();
 await page.getByRole('button',{name:'Create your first project',exact:true}).click();await page.getByLabel('Brand or client name').fill('North & Co');await page.getByLabel('Website',{exact:true}).fill('https://north.example');await page.getByLabel('Industry',{exact:true}).fill('Interiors');await page.getByLabel('Target audience').fill('Design curious homeowners');await page.getByLabel('Brand positioning').fill('Thoughtful design for everyday living');await page.getByRole('button',{name:'Create project',exact:true}).click();await page.getByRole('heading',{name:'Add the competitors you want to watch',exact:true}).waitFor();
 await page.goto(base+'/paid-media/fixture-123/meta/ads');assert.equal(await page.locator('#pw-sidebar').count(),0);assert.ok(await page.locator('.topnav .toplinks').isVisible());await page.locator('[data-action="save"][data-id="12345678"]').first().click();await page.getByRole('status').filter({hasText:'Saved to North & Co'}).waitFor();
 await page.locator('[data-pw="save-research"]').click();await page.getByRole('status').filter({hasText:'Research saved'}).waitFor();
 await page.locator('#followBtn').click();await page.getByRole('status').filter({hasText:'Competitor added'}).waitFor();
 await page.goto(base+'/workspace?view=collections');await page.getByRole('button',{name:'New collection',exact:true}).click();await page.getByLabel('Collection name').fill('Opening hooks');await page.getByRole('button',{name:'Save',exact:true}).click();await page.getByRole('heading',{name:'Opening hooks',exact:true}).waitFor();
 await page.goto(base+'/workspace?view=saved');await page.getByRole('heading',{name:'Saved',exact:true}).waitFor();await page.locator('#bi-grid [data-bi="open"]').first().click();await page.locator('#bi-detail[open]').waitFor();
 await page.getByLabel('Add to collection').selectOption({label:'Opening hooks'});await page.getByRole('button',{name:'Remove from Opening hooks'}).waitFor();
 await page.getByLabel('Private note').fill('Use the opening question for our winter launch.');await page.getByRole('button',{name:'Save note',exact:true}).click();await page.locator('#bi-toast').filter({hasText:'Note saved.'}).waitFor();await page.keyboard.press('Escape');await page.locator('#bi-detail[open]').waitFor({state:'detached'}).catch(()=>{});assert.ok(!await page.locator('#bi-detail').evaluate(d=>d.open));
 await page.goto(base+'/workspace?view=history');await page.getByRole('link',{name:'Resume research',exact:true}).waitFor();assert.match(await page.getByRole('link',{name:'Resume research',exact:true}).getAttribute('href'),/^\/paid-media\/123\/meta\/ads/);
 await page.goto(base+'/workspace?view=competitors');await page.locator('.bi-comp').filter({hasText:'Fixture advertiser'}).waitFor();
 await page.goto(base+'/workspace?view=briefs');await page.getByRole('button',{name:'New brief',exact:true}).click();await page.getByLabel('Brief name').fill('Winter launch');await page.getByLabel('Creative brief',{exact:true}).fill('Hook: a brighter space\nProof: show the product in a real home\nCTA: explore the collection');await page.getByRole('button',{name:'Save',exact:true}).click();await page.getByRole('heading',{name:'Winter launch',exact:true}).waitFor();const dl=page.waitForEvent('download');await page.getByRole('button',{name:'Export',exact:true}).click();assert.equal((await dl).suggestedFilename(),'adsnoop-creative-brief.txt');
 await page.goto(base+'/workspace');await page.locator('.bi-head').waitFor();assert.ok(await page.evaluate(()=>document.querySelector('#pw-main').getBoundingClientRect().left>=document.querySelector('#pw-sidebar').getBoundingClientRect().right));await page.screenshot({path:join(output,'workspace-desktop.png'),fullPage:true});
 await page.locator('[data-pw="collapse"]').click();assert.ok(await page.locator('body').evaluate(el=>el.classList.contains('pw-narrow')));await page.locator('[data-pw="collapse"]').click();
 await page.setViewportSize({width:390,height:844});await page.waitForTimeout(250);assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));await page.screenshot({path:join(output,'workspace-mobile.png'),fullPage:true});await page.locator('#pw-tabbar').waitFor();await page.locator('#pw-tabbar [data-pw="menu"]').click();await page.getByRole('link',{name:'Research history',exact:true}).waitFor();await page.keyboard.press('Escape');assert.ok(!await page.locator('body').evaluate(el=>el.classList.contains('pw-sidebar-open')));
 await page.evaluate(()=>window.fixtureSignIn(''));await page.getByRole('heading',{name:/Keep the ideas/}).waitFor();assert.equal(await page.locator('#pw-sidebar,.pw-mobile-toggle,.pw-shade').count(),0);assert.ok(!await page.locator('body').evaluate(el=>el.classList.contains('pw-shell')));assert.ok(await page.getByRole('link',{name:'AdSnoop home',exact:true}).isVisible());assert.ok(!await page.locator('#pw-main').textContent().then(t=>t.includes('North & Co')));
 await page.evaluate(()=>window.fixtureSignIn('user_Bob'));await page.getByRole('button',{name:'Create your first project',exact:true}).waitFor();assert.ok(!await page.locator('#pw-main').textContent().then(t=>t.includes('North & Co')));
 await page.evaluate(()=>window.fixtureSignIn('user_Alice'));await page.locator('.bi-head').waitFor();
 const second=await context();await second.page.goto(base+'/workspace?view=saved');await second.page.locator('#bi-grid [data-bi="open"]').first().click();assert.equal(await second.page.getByLabel('Private note').inputValue(),'Use the opening question for our winter launch.');await second.c.close();
 await page.goto(base+'/workspace?view=projects');await page.getByRole('button',{name:'Delete',exact:true}).click();await page.getByRole('dialog').getByRole('button',{name:'Delete',exact:true}).click();await page.getByRole('button',{name:'Create your first project',exact:true}).waitFor();
 const radar=await context();await radar.page.goto(base+'/my-competitors');await radar.page.locator('#pw-sidebar').waitFor();
 for(const path of ['/my-competitors/activity','/my-competitors/messaging','/workspace?view=projects']){await radar.page.goto(base+path);await radar.page.locator('#pw-sidebar').waitFor();}
 for(const path of ['/','/paid-media','/organic-social']){await radar.page.goto(base+path);await radar.page.locator('#acct').waitFor();assert.equal(await radar.page.locator('#pw-sidebar,.pw-mobile-toggle,.pw-shade').count(),0);assert.ok(!await radar.page.locator('body').evaluate(el=>el.classList.contains('pw-shell')));assert.ok(await radar.page.locator('.topnav .toplinks').isVisible());}
 await radar.page.goto(base+'/my-competitors');await radar.page.locator('#pw-sidebar').waitFor();await radar.page.setViewportSize({width:390,height:844});await radar.page.locator('.pw-mobile-toggle').click();assert.ok(await radar.page.locator('body').evaluate(el=>el.classList.contains('pw-sidebar-open')));
 await radar.page.evaluate(()=>{history.pushState({},'','/paid-media');dispatchEvent(new Event('adsnoop:route-changed'));});assert.equal(await radar.page.locator('#pw-sidebar,.pw-mobile-toggle,.pw-shade').count(),0);assert.ok(!await radar.page.locator('body').evaluate(el=>/pw-shell|pw-narrow|pw-sidebar-open/.test(el.className)));await radar.c.close();
 const radarGuest=await context('');for(const path of ['/','/paid-media','/organic-social','/my-competitors','/workspace']){await radarGuest.page.goto(base+path);await radarGuest.page.locator('body').waitFor();assert.equal(await radarGuest.page.locator('#pw-sidebar,.pw-mobile-toggle,.pw-shade').count(),0);}await radarGuest.c.close();
 // Public journeys still work without an account, and saves open a natural registration prompt.
 const guest=await context('');await guest.page.goto(base+'/paid-media/fixture-123/meta/ads');assert.equal(await guest.page.locator('#pw-sidebar').count(),0);await guest.page.locator('[data-action="save"][data-id="12345678"]').first().click();assert.ok(await guest.page.evaluate(()=>window.fixtureSignupOpened));await guest.page.evaluate(()=>window.fixtureSignIn('user_Bob'));await guest.page.getByLabel('Brand or client name').waitFor();await guest.page.getByLabel('Brand or client name').fill('New member project');await guest.page.getByRole('button',{name:'Create project',exact:true}).click();await guest.page.getByRole('status').filter({hasText:/Your project is ready|Saved to New member project/}).waitFor();await guest.page.goto(base+'/workspace?view=saved');await guest.page.getByRole('heading',{name:'A better campaign',exact:true}).waitFor();await guest.page.goto(base+'/organic-social/fixture-123/instagram');assert.equal(await guest.page.locator('#pw-sidebar').count(),0);assert.ok(await guest.page.locator('.topnav .toplinks').isVisible());await guest.c.close();
 const disabled=await context('user_Alice',false);await disabled.page.goto(base+'/paid-media/fixture-123/meta/ads');await disabled.page.locator('[data-action="save"][data-id="12345678"]').first().click();assert.equal(disabled.requests(),0);assert.equal(await disabled.page.locator('#pw-sidebar a[href="/workspace"]').count(),0);await disabled.c.close();assert.deepEqual(errors,[]);await c.close();console.log('Browser checks passed: real workspace API + SQL, project creation/deletion, save from ad card, collections, notes, competitor save, research resume, brief export, second device, sign-out/account isolation, registration prompt, signed-in Radar/workspace-only sidebar, public header restoration, desktop/mobile and keyboard navigation. Screenshots: '+output);
}finally{await browser.close();await db.close();await rm(dir,{recursive:true,force:true});globalThis.fetch=realFetch;delete globalThis.workspaceConnect;}
