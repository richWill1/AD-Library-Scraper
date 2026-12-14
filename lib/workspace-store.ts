import {randomUUID} from 'node:crypto';
import {Pool,type PoolClient} from 'pg';
import {WorkspaceError,entryData,projectData,kindOf,uuid,text} from '@/lib/workspace-model';

export const ownerPilot=()=>process.env.WORKSPACES_ENABLED==='owner' && !!process.env.WORKSPACE_DATABASE_URL?.trim();
export const workspaceReady=()=>ownerPilot()||!!(process.env.WORKSPACE_DATABASE_URL||process.env.META_DATABASE_URL)?.trim()&&process.env.WORKSPACES_ENABLED==='true';
let pool:Pool|undefined;
export function workspaceDatabase(){
 if(!workspaceReady())throw new WorkspaceError(503,'Private workspaces are awaiting secure storage activation. Public research is available.','WORKSPACE_UNAVAILABLE');
 if(!pool){pool=new Pool({connectionString:process.env.WORKSPACE_DATABASE_URL||process.env.META_DATABASE_URL,max:3,connectionTimeoutMillis:5000,idleTimeoutMillis:10000,statement_timeout:10000,application_name:'adsnoop-workspaces'});pool.on('error',()=>{});}
 return pool;
}
export const WORKSPACE_SCHEMA=`
CREATE TABLE IF NOT EXISTS adsnoop_workspaces (
 id uuid PRIMARY KEY, personal_owner text UNIQUE, name text NOT NULL DEFAULT 'Personal workspace', kind text NOT NULL DEFAULT 'personal' CHECK(kind IN ('personal','team','agency')), CHECK ((kind='personal' AND personal_owner IS NOT NULL) OR (kind IN ('team','agency') AND personal_owner IS NULL)), created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS adsnoop_workspace_members (
 workspace_id uuid NOT NULL REFERENCES adsnoop_workspaces(id) ON DELETE CASCADE, user_id text NOT NULL, role text NOT NULL CHECK(role IN ('owner','editor','viewer')), PRIMARY KEY(workspace_id,user_id)
);
CREATE TABLE IF NOT EXISTS adsnoop_projects (
 id uuid PRIMARY KEY, workspace_id uuid NOT NULL REFERENCES adsnoop_workspaces(id) ON DELETE CASCADE, data jsonb NOT NULL, revision integer NOT NULL DEFAULT 1, created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(), UNIQUE(workspace_id,id)
);
CREATE TABLE IF NOT EXISTS adsnoop_workspace_entries (
 id uuid PRIMARY KEY, workspace_id uuid NOT NULL REFERENCES adsnoop_workspaces(id) ON DELETE CASCADE, project_id uuid NOT NULL, kind text NOT NULL CHECK(kind IN ('ad','collection','competitor','research','brief')), source_key text, data jsonb NOT NULL, revision integer NOT NULL DEFAULT 1, created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
 FOREIGN KEY(workspace_id,project_id) REFERENCES adsnoop_projects(workspace_id,id) ON DELETE CASCADE, UNIQUE(workspace_id,id), UNIQUE(project_id,kind,source_key)
);
CREATE INDEX IF NOT EXISTS adsnoop_workspace_entries_scope ON adsnoop_workspace_entries(workspace_id,project_id,kind);
CREATE TABLE IF NOT EXISTS adsnoop_collection_ads (
 workspace_id uuid NOT NULL REFERENCES adsnoop_workspaces(id) ON DELETE CASCADE, collection_id uuid NOT NULL, ad_id uuid NOT NULL,
 PRIMARY KEY(collection_id,ad_id), FOREIGN KEY(workspace_id,collection_id) REFERENCES adsnoop_workspace_entries(workspace_id,id) ON DELETE CASCADE, FOREIGN KEY(workspace_id,ad_id) REFERENCES adsnoop_workspace_entries(workspace_id,id) ON DELETE CASCADE
);
CREATE TABLE IF NOT EXISTS adsnoop_workspace_imports (
 workspace_id uuid NOT NULL REFERENCES adsnoop_workspaces(id) ON DELETE CASCADE, import_key text NOT NULL, created_at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY(workspace_id,import_key)
);`;
let prepared:Promise<void>|undefined;
export async function prepareWorkspace(){
 if(!prepared)prepared=(async()=>{const c=await workspaceDatabase().connect();try{await c.query('BEGIN');await c.query("SELECT pg_advisory_xact_lock(192837465)");await c.query(WORKSPACE_SCHEMA);await c.query('COMMIT');}catch(e){await c.query('ROLLBACK');throw e;}finally{c.release();}})();
 try{await prepared;}catch(e){prepared=undefined;throw e;}
}
// A user's personal workspace is created atomically on first authenticated access.
// Every read and mutation derives its workspace from the verified subject, never input.
export async function withWorkspace<T>(user:string,fn:(c:PoolClient,workspace:string)=>Promise<T>){
 await prepareWorkspace();const c=await workspaceDatabase().connect();
 try{
  await c.query('BEGIN');
  await c.query('INSERT INTO adsnoop_workspaces(id,personal_owner) VALUES($1,$2) ON CONFLICT(personal_owner) DO NOTHING',[randomUUID(),user]);
  const result=await c.query('SELECT id FROM adsnoop_workspaces WHERE personal_owner=$1 FOR UPDATE',[user]);const id=result.rows[0].id;
  await c.query("INSERT INTO adsnoop_workspace_members(workspace_id,user_id,role) VALUES($1,$2,'owner') ON CONFLICT DO NOTHING",[id,user]);
  const member=await c.query("SELECT role FROM adsnoop_workspace_members WHERE workspace_id=$1 AND user_id=$2 AND role='owner'",[id,user]);
  if(!member.rowCount)throw new WorkspaceError(403,'Workspace access denied.');
  const value=await fn(c,id);await c.query('COMMIT');return value;
 }catch(e){await c.query('ROLLBACK');throw e;}finally{c.release();}
}
export async function workspaceSnapshot(c:PoolClient,w:string){
 const workspace=(await c.query('SELECT id,name,kind,created_at FROM adsnoop_workspaces WHERE id=$1',[w])).rows[0];
 const projects=(await c.query('SELECT id,data,revision,created_at,updated_at FROM adsnoop_projects WHERE workspace_id=$1 ORDER BY created_at,id',[w])).rows;
 const entries=(await c.query('SELECT id,project_id,kind,data,revision,created_at,updated_at FROM adsnoop_workspace_entries WHERE workspace_id=$1 ORDER BY created_at DESC,id',[w])).rows;
 const memberships=(await c.query('SELECT collection_id,ad_id FROM adsnoop_collection_ads WHERE workspace_id=$1',[w])).rows;
 return {workspace,projects,entries,memberships};
}
async function project(c:PoolClient,w:string,id:unknown){if(!uuid(id)||(await c.query('SELECT id FROM adsnoop_projects WHERE workspace_id=$1 AND id=$2',[w,id])).rowCount!==1)throw new WorkspaceError(404,'Project not found.','NOT_FOUND');return id;}
function revision(v:unknown){if(!Number.isSafeInteger(v)||Number(v)<1)throw new WorkspaceError(400,'A revision is required.');return v;}
async function entry(c:PoolClient,w:string,id:unknown){if(!uuid(id))throw new WorkspaceError(404,'Content not found.','NOT_FOUND');const row=(await c.query('SELECT * FROM adsnoop_workspace_entries WHERE workspace_id=$1 AND id=$2',[w,id])).rows[0];if(!row)throw new WorkspaceError(404,'Content not found.','NOT_FOUND');return row;}
// Meta ad and Page IDs keep their original keys; Instagram sources are prefixed
// so they can never collide with a Meta identifier.
function sourceKey(kind:string,data:Record<string,unknown>){
 if(kind==='ad')return data.platform==='instagram'?'ig:'+data.id:String(data.id);
 if(kind==='competitor')return data.pageId?String(data.pageId):'ig:'+data.instagram;
 return null;
}
export async function workspaceCommand(c:PoolClient,w:string,b:any){
 switch(b?.action){
 case 'project.create':{const id=randomUUID();await c.query('INSERT INTO adsnoop_projects(id,workspace_id,data) VALUES($1,$2,$3)',[id,w,projectData(b.data)]);return {id};}
 case 'project.update':{const id=await project(c,w,b.id);const r=await c.query('UPDATE adsnoop_projects SET data=$3,revision=revision+1,updated_at=now() WHERE workspace_id=$1 AND id=$2 AND revision=$4 RETURNING id',[w,id,projectData(b.data),revision(b.revision)]);if(!r.rowCount)throw new WorkspaceError(409,'This project changed on another device. Reload before editing.','CONFLICT');return {id};}
 case 'project.delete':{const id=await project(c,w,b.id);const r=await c.query('DELETE FROM adsnoop_projects WHERE workspace_id=$1 AND id=$2 AND revision=$3 RETURNING id',[w,id,revision(b.revision)]);if(!r.rowCount)throw new WorkspaceError(409,'This project changed. Reload before deleting.','CONFLICT');return {id};}
 case 'entry.create':{
  const p=await project(c,w,b.projectId),kind=kindOf(b.kind),data=entryData(kind,b.data),id=randomUUID(),key=sourceKey(kind,data);
  const r=await c.query('INSERT INTO adsnoop_workspace_entries(id,workspace_id,project_id,kind,source_key,data) VALUES($1,$2,$3,$4,$5,$6) ON CONFLICT(project_id,kind,source_key) DO UPDATE SET source_key=EXCLUDED.source_key RETURNING id',[id,w,p,kind,key,data]);return {id:r.rows[0].id};
 }
 case 'entry.update':{const old=await entry(c,w,b.id),data=entryData(old.kind,b.data);if(old.kind==='ad'&&(data.id!==old.data.id||(data.platform||'meta')!==(old.data.platform||'meta'))||old.kind==='competitor'&&old.data.pageId&&data.pageId!==old.data.pageId)throw new WorkspaceError(400,'The source identifier cannot change.');const r=await c.query('UPDATE adsnoop_workspace_entries SET data=$3,revision=revision+1,updated_at=now() WHERE workspace_id=$1 AND id=$2 AND revision=$4 RETURNING id',[w,old.id,data,revision(b.revision)]);if(!r.rowCount)throw new WorkspaceError(409,'This item changed on another device. Reload before editing.','CONFLICT');return {id:old.id};}
 case 'entry.delete':{const old=await entry(c,w,b.id);const r=await c.query('DELETE FROM adsnoop_workspace_entries WHERE workspace_id=$1 AND id=$2 AND revision=$3 RETURNING id',[w,old.id,revision(b.revision)]);if(!r.rowCount)throw new WorkspaceError(409,'This item changed. Reload before deleting.','CONFLICT');return {id:old.id};}
 case 'collection.add':case 'collection.remove':{const col=await entry(c,w,b.collectionId),ad=await entry(c,w,b.adId);if(col.kind!=='collection'||ad.kind!=='ad'||col.project_id!==ad.project_id)throw new WorkspaceError(400,'Choose an ad and collection from the same project.');if(b.action==='collection.add')await c.query('INSERT INTO adsnoop_collection_ads(workspace_id,collection_id,ad_id) VALUES($1,$2,$3) ON CONFLICT DO NOTHING',[w,col.id,ad.id]);else await c.query('DELETE FROM adsnoop_collection_ads WHERE workspace_id=$1 AND collection_id=$2 AND ad_id=$3',[w,col.id,ad.id]);return {};}
 case 'import':{
  // Explicit, account-confirmed migration; source browser records are never deleted.
  const p=await project(c,w,b.projectId),key=text(b.importKey,100);if(!/^[a-z0-9-]{8,100}$/i.test(key))throw new WorkspaceError(400,'Invalid import identifier.');
  if(!Array.isArray(b.ads)||b.ads.length>100)throw new WorkspaceError(400,'Import up to 100 ads at a time.');
  const marker=await c.query('INSERT INTO adsnoop_workspace_imports(workspace_id,import_key) VALUES($1,$2) ON CONFLICT DO NOTHING RETURNING import_key',[w,key]);if(!marker.rowCount)return {imported:0};
  let n=0;for(const raw of b.ads){const data=entryData('ad',raw);const r=await c.query("INSERT INTO adsnoop_workspace_entries(id,workspace_id,project_id,kind,source_key,data) VALUES($1,$2,$3,'ad',$4,$5) ON CONFLICT(project_id,kind,source_key) DO NOTHING RETURNING id",[randomUUID(),w,p,sourceKey('ad',data),data]);n+=r.rowCount||0;}return {imported:n};
 }
 default:throw new WorkspaceError(400,'Unknown workspace action.');
 }
}
