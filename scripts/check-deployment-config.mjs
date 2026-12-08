import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {moduleLoader} from './test-module.mjs';
const original={service:process.env.RENDER_SERVICE_ID,token:process.env.META_ACCESS_TOKEN};
try{
 const {default:config}=await moduleLoader()('next.config.ts');
 delete process.env.META_ACCESS_TOKEN;process.env.RENDER_SERVICE_ID='srv-dc8rlcjrjlhs73fc6fpg';
 let rules=await config.rewrites();assert.ok(!rules.beforeFiles.some(r=>r.source==='/api/ads'));assert.ok(rules.beforeFiles.some(r=>r.source==='/workspace'&&r.destination==='/live/personal-workspace.html'));
 process.env.RENDER_SERVICE_ID='srv-dc8rlhmk1f9s73bcldgg';rules=await config.rewrites();assert.equal(rules.beforeFiles.find(r=>r.source==='/api/health').destination,'https://adsnoop-web.onrender.com/api/health');
 const stub='data:text/javascript;base64,'+Buffer.from("export function collectorConfiguration(){return {ready:globalThis.collectorConfigured,url:'https://adsnoop-collector.onrender.com'}}").toString('base64');
 const route=await moduleLoader({'@/lib/meta-creative':stub})('app/api/collector-status/route.ts');
 globalThis.collectorConfigured=false;assert.equal((await (await route.GET()).json()).code,'NOT_CONFIGURED');
 const oldFetch=globalThis.fetch;let target='';try{globalThis.fetch=async url=>{target=String(url);return new Response('{}',{status:200})};globalThis.collectorConfigured=true;assert.equal((await (await route.GET()).json()).status,'reachable');assert.equal(target,'https://adsnoop-collector.onrender.com/health');}finally{globalThis.fetch=oldFetch;}
 for(const file of ['app/api/seasonal/route.ts','instrumentation.ts'])assert.match(readFileSync(file,'utf8'),/SEASONAL_BACKGROUND_ENABLED/);
 console.log('Deployment configuration checks passed: migrated main routing, preview origin, workspace rewrite, configured collector health, fail-closed collector setup and opt-in background collection.');
}finally{if(original.service===undefined)delete process.env.RENDER_SERVICE_ID;else process.env.RENDER_SERVICE_ID=original.service;if(original.token===undefined)delete process.env.META_ACCESS_TOKEN;else process.env.META_ACCESS_TOKEN=original.token;delete globalThis.collectorConfigured;}
