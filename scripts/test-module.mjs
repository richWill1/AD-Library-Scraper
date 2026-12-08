import fs from 'node:fs';
import path from 'node:path';
import ts from 'typescript';
let namespace=0;
export function moduleLoader(mocks={}){
 const id=++namespace,cached=new Map();
 function url(filename){
  if(mocks[filename])return mocks[filename];
  if(cached.has(filename))return cached.get(filename);
  const source=fs.readFileSync(filename,'utf8');
  let compiled=filename.endsWith('.json')?`export default ${JSON.stringify(JSON.parse(source))};`:ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022}}).outputText;
  compiled=compiled.replace(/(\bfrom\s+|\bimport\s+)['"]([^'"]+)['"]/g,(full,prefix,name)=>{
   if(mocks[name])return `${prefix}${JSON.stringify(mocks[name])}`;
   if(name.startsWith('@/')||name.startsWith('.')){
    const target=name.startsWith('@/')?name.slice(2):path.join(path.dirname(filename),name);
    const resolved=fs.existsSync(target)?target:`${target}.ts`;
    return `${prefix}${JSON.stringify(url(resolved))}`;
   }
   if(name.startsWith('node:'))return full;
   return `${prefix}${JSON.stringify(import.meta.resolve(name==='next/server'?'next/server.js':name))}`;
  });
  const value='data:text/javascript;base64,'+Buffer.from(compiled+`\n// test namespace ${id}`).toString('base64');cached.set(filename,value);return value;
 }
 return filename=>import(url(filename));
}
