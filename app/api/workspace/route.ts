import {contentStudioOwner} from '@/lib/content-studio-auth';
import {NextResponse} from 'next/server';
import {sessionUser,clerkEnabled,sameSiteRequest} from '@/lib/clerk-auth';
import {WorkspaceError} from '@/lib/workspace-model';
import {ownerPilot,workspaceReady,withWorkspace,workspaceSnapshot,workspaceCommand} from '@/lib/workspace-store';
export const runtime='nodejs';
export const dynamic='force-dynamic';
const headers={'Cache-Control':'private, no-store','Vary':'Authorization','X-Content-Type-Options':'nosniff'};
const rates=new Map<string,{at:number;n:number}>();
async function access(req:Request){
 if(!clerkEnabled())throw new WorkspaceError(503,'Accounts are temporarily unavailable.','AUTH_OFF');
 const user=await sessionUser(req);if(!user)throw new WorkspaceError(401,'Sign in to open your private workspace.','SIGNED_OUT');
 if(!workspaceReady())throw new WorkspaceError(503,'Private workspaces are awaiting secure storage activation. Public research is available.','WORKSPACE_UNAVAILABLE');
 if(ownerPilot() && await contentStudioOwner(req)!==user)throw new WorkspaceError(403,'Private pilot access required.','OWNER_ONLY');
 const now=Date.now(),rate=rates.get(user);if(rate&&now-rate.at<60000){if(++rate.n>120)throw new WorkspaceError(429,'Please wait a minute and try again.','RATE_LIMITED');}else rates.set(user,{at:now,n:1});
 if(rates.size>5000)for(const [id,r]of rates)if(now-r.at>60000)rates.delete(id);
 return user;
}
async function body(req:Request){
 if(!req.headers.get('content-type')?.startsWith('application/json'))throw new WorkspaceError(415,'Send JSON content.');
 const reader=req.body?.getReader();if(!reader)throw new WorkspaceError(400,'Missing request.');const chunks:Uint8Array[]=[];let size=0;
 try{for(;;){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>1_500_000){await reader.cancel();throw new WorkspaceError(413,'This request is too large.');}chunks.push(value);}return JSON.parse(Buffer.concat(chunks).toString('utf8'));}catch(e){if(e instanceof WorkspaceError)throw e;throw new WorkspaceError(400,'Invalid JSON.');}
}
function failure(e:unknown){return e instanceof WorkspaceError?NextResponse.json({error:e.message,code:e.code},{status:e.status,headers}):NextResponse.json({error:'Your workspace could not be reached. Please retry. No changes were confirmed.',code:'STORAGE_UNAVAILABLE'},{status:503,headers});}
export async function GET(req:Request){try{const user=await access(req);return NextResponse.json(await withWorkspace(user,workspaceSnapshot),{headers});}catch(e){return failure(e);}}
export async function POST(req:Request){try{if(!sameSiteRequest(req))throw new WorkspaceError(403,'Cross-origin changes are not allowed.');const user=await access(req),command=await body(req);return NextResponse.json(await withWorkspace(user,async(c,w)=>({result:await workspaceCommand(c,w,command),...await workspaceSnapshot(c,w)})),{headers});}catch(e){return failure(e);}}
