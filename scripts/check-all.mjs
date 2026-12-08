import {readdir} from 'node:fs/promises';
import {spawnSync} from 'node:child_process';
const files=(await readdir(new URL('./',import.meta.url))).filter(f=>/^check-.*\.mjs$/.test(f)&&f!=='check-all.mjs'&&!f.endsWith('-browser.mjs')).sort();
for(const file of files){const r=spawnSync(process.execPath,['scripts/'+file],{stdio:'inherit',env:process.env});if(r.status!==0)process.exit(r.status||1);}
console.log(`${files.length} regression suites passed.`);
