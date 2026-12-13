(() => {
'use strict';
const $ = id => document.getElementById(id);
const v=$('source'), c=$('canvas'), ctx=c.getContext('2d'), logo=new Image();
logo.src='/brand/adsnoop-wordmark-dark.svg';
let needsTrimReview=false,importRequest=null;
let outputFile=null;
let url='', output='', busy=false, allowed=false, cancelled=false, audioCtx, audioSource, raf=0, authEpoch=0;
const status=s=>{$('status').textContent=s;};
const fit=()=>$('fit').value;
function lines(text, width, size) {
 ctx.font=$('caption-weight').value+' '+size+'px Inter, -apple-system, BlinkMacSystemFont, Segoe UI, sans-serif';
 const result=[];let line='';
 for(const word of text.trim().split(/\s+/)){
  if(!word)continue;
  const next=line?line+' '+word:word;
  if(ctx.measureText(next).width<=width){line=next;continue;}
  if(line)result.push(line);line='';
  for(const ch of word){if(line&&ctx.measureText(line+ch).width>width){result.push(line);line='';}line+=ch;}
 }
 if(line)result.push(line);return result;
}
function round(x,y,w,h,r,fill){ctx.fillStyle=fill;ctx.beginPath();ctx.roundRect(x,y,w,h,r);ctx.fill();}
// Shared composition for preview and exported frames. Keep important content inside a central vertical safe area.
function frameLayout(mode,videoWidth,videoHeight,captionHeight){
 const safeTop=170,safeBottom=1580,gap=48,brandSpace=70;
 if(mode==='cover')return {x:0,y:0,w:1080,h:1920,textY:200,brandY:1510};
 const maxWidth=1008,ratio=videoWidth>0&&videoHeight>0?videoWidth/videoHeight:16/9;
 let w=maxWidth,h=mode==='classic'?Math.min(950,Math.round(maxWidth/ratio)):Math.min(850,Math.max(740,Math.round(maxWidth/ratio)));
 if(mode==='classic')w=Math.min(maxWidth,Math.round(h*ratio));
 h=Math.min(h,safeBottom-safeTop-captionHeight-gap-brandSpace);
 if(mode==='classic')w=Math.min(maxWidth,Math.round(h*ratio));
 const total=captionHeight+gap+h+brandSpace,top=Math.round(safeTop+(safeBottom-safeTop-total)/2),y=top+captionHeight+gap;
 return {x:(1080-w)/2,y,w,h,textY:top,brandY:y+h+28};
}
function paint(){
 ctx.fillStyle='#09090b';ctx.fillRect(0,0,1080,1920);
 ctx.textAlign='center';ctx.textBaseline='middle';
 const mode=fit(),width=900;
 let target=Number($('caption-size').value)||80,font=target,words=lines($('caption').value.trim()||'Your marketing caption',width,font);
 while(words.length*font*1.16>350&&font>36){font-=2;words=lines($('caption').value.trim()||'Your marketing caption',width,font);}
 const lineHeight=font*1.16,captionHeight=words.length*lineHeight,layout=frameLayout(mode,v.videoWidth,v.videoHeight,captionHeight),{x,y,w,h}=layout;
 $('size-value').textContent=font+' px'+(font<target?' (auto fit)':'');
 if(v.readyState>=2&&v.videoWidth&&v.videoHeight){
 const contain=mode==='classic',scale=(contain?Math.min:Math.max)(w/v.videoWidth,h/v.videoHeight)*(contain?1:Number($('zoom').value)/100),vw=v.videoWidth*scale,vh=v.videoHeight*scale;
 ctx.save();ctx.beginPath();ctx.rect(x,y,w,h);ctx.clip();ctx.drawImage(v,x+(w-vw)*(contain?.5:Number($('pan-x').value)/100),y+(h-vh)*(contain?.5:Number($('pan-y').value)/100),vw,vh);ctx.restore();
 }else{ctx.fillStyle='#17171b';ctx.fillRect(x,y,w,h);ctx.fillStyle='#999';ctx.font='500 34px sans-serif';ctx.fillText('Your reaction clip',540,y+h/2);}
 if(mode==='cover'){const shade=ctx.createLinearGradient(0,0,0,layout.textY+captionHeight+140);shade.addColorStop(0,'rgba(0,0,0,0.85)');shade.addColorStop(.65,'rgba(0,0,0,0.68)');shade.addColorStop(1,'rgba(0,0,0,0)');ctx.fillStyle=shade;ctx.fillRect(0,0,1080,layout.textY+captionHeight+140);}
 ctx.font=$('caption-weight').value+' '+font+'px Inter, -apple-system, BlinkMacSystemFont, Segoe UI, sans-serif';
 ctx.fillStyle='#fff';words.forEach((line,i)=>ctx.fillText(line,540,layout.textY+(i+.5)*lineHeight,width));
 if($('branding').value==='eyes'){const by=layout.brandY;ctx.save();ctx.globalAlpha=.82;ctx.strokeStyle='#fff';ctx.fillStyle='#fff';ctx.lineWidth=3;for(const ex of [524,556]){ctx.beginPath();ctx.arc(ex,by+15,12,0,Math.PI*2);ctx.stroke();ctx.beginPath();ctx.arc(ex+3,by+15,4,0,Math.PI*2);ctx.fill();}ctx.restore();}
}
function loop(){cancelAnimationFrame(raf);paint();if(!v.paused&&!v.ended)raf=requestAnimationFrame(loop);}
function controls(){
 const ready=allowed&&!!url&&Number.isFinite(v.duration)&&v.duration>0;
 $('clip-duration').textContent=ready?v.duration.toFixed(1)+' sec · '+v.videoWidth+' × '+v.videoHeight:'No video loaded';
 document.querySelectorAll('[data-fit]').forEach(b=>b.disabled=busy);
 document.querySelectorAll('[data-tab],#new-meme,#mobile-new-content,#mobile-more,#caption-ideas,#back-discover,#mode-video,#mode-still,#find-current-match').forEach(b=>b.disabled=busy);
 $('preview').disabled=!ready||busy;
 $('export').disabled=!ready||busy||!$('rights').checked||!$('caption').value.trim()||(needsTrimReview&&!$('trim-confirm').checked);
 for(const id of ['clip','caption','ideas','start','end','fit','audio','rights','caption-size','caption-weight','zoom','pan-x','pan-y','branding','source-link','post-copy','scrub','set-in','set-out','trim-confirm'])$(id).disabled=busy;
 $('import-video').disabled=busy||!allowed||!!importRequest;$('import-url').disabled=busy||!allowed||!!importRequest;$('cancel').hidden=!busy;$('progress').hidden=!busy;
}
function clearOutput(){outputFile=null;$('share-video').hidden=true;if(output)URL.revokeObjectURL(output);output='';$('download').hidden=true;$('download').removeAttribute('href');}
function resetCut(){needsTrimReview=false;$('trim-confirm').checked=false;$('trim-confirm-row').hidden=true;$('scrub-tools').hidden=true;$('cut-title').textContent='Recommended cut';$('cut-note').textContent='Upload a short reaction to use the full clip.';}
function clearClip(){resetCut();v.pause();if(url)URL.revokeObjectURL(url);url='';v.removeAttribute('src');v.load();$('clip').value='';$('file-label').textContent='';$('rights').checked=false;clearOutput();paint();controls();}
function trim(){
 const start=Number($('start').value),end=Number($('end').value);
 if(!Number.isFinite(start)||!Number.isFinite(end)||start<0||end<=start||end>v.duration+.001||end-start>30)throw Error('Choose a valid clip between 0 and 30 seconds, within the video duration.');
 return [start,Math.min(end,v.duration)];
}
function seek(t){if(Math.abs(v.currentTime-t)<.01&&v.readyState>=2)return Promise.resolve();return new Promise((resolve,reject)=>{
 const timeout=setTimeout(()=>finish(Error('Video seek timed out.')),10000);
 function finish(err){clearTimeout(timeout);v.removeEventListener('seeked',ok);v.removeEventListener('error',fail);err?reject(err):resolve();}
 const ok=()=>finish(),fail=()=>finish(Error('This video cannot be decoded.'));
 v.addEventListener('seeked',ok);v.addEventListener('error',fail);v.currentTime=t;
 });}
$('clip').onchange=()=>{if(busy)return;if(importRequest){importRequest.abort();importRequest=null;}resetCut();const file=$('clip').files?.[0];$('file-label').textContent=file?file.name+' · '+(file.size/1024/1024).toFixed(1)+' MB':'';clearOutput();v.pause();if(url)URL.revokeObjectURL(url);url='';$('rights').checked=false;v.removeAttribute('src');v.load();
 if(!file){paint();controls();return;}if(file.size>100*1024*1024){status('Choose a video smaller than 100 MB.');$('clip').value='';$('file-label').textContent='';controls();paint();return;}
 url=URL.createObjectURL(file);v.src=url;v.load();status('Opening clip…');controls();};

function videoImportUrl(value){const u=new URL(value);const host=u.hostname.toLowerCase();if(u.protocol!=='https:'||u.username||u.password||u.port||!host.includes('.')||/^[\d.]+$/.test(host)||host.endsWith('.local')||host.endsWith('.localhost'))throw Error('Use a public HTTPS video file URL.');return u;}
function referenceOnly(u){return !/\.(mp4|webm)$/i.test(u.pathname);}
$('import-video').onclick=async()=>{if(!allowed||busy||importRequest)return;const msg=$('import-status');let controller;
try{const u=videoImportUrl($('import-url').value.trim());if(referenceOnly(u)){$('source-link').value=u.href;$('source-link').dispatchEvent(new Event('input'));msg.textContent='Reference saved. Open the link, select MP4 if available, and paste the direct video file URL here.';return;}if(!confirm('Import this video? Only continue if you have permission or a valid legal basis to reuse the footage. This replaces any currently loaded clip.'))return;
 const epoch=authEpoch;controller=new AbortController();importRequest=controller;$('import-video').disabled=true;$('import-url').disabled=true;msg.textContent='Importing video…';status('Importing video…');const timer=setTimeout(()=>controller.abort(),30000);
 try{const res=await fetch(u.href,{mode:'cors',credentials:'omit',redirect:'error',referrerPolicy:'no-referrer',signal:controller.signal});
 if(!res.ok)throw Error('Could not retrieve the video ('+res.status+').');
 const mime=(res.headers.get('content-type')||'').split(';')[0].trim().toLowerCase();if(!['video/mp4','video/webm','application/octet-stream'].includes(mime))throw Error('The URL did not return a supported video file.');
 const limit=100*1024*1024;if(Number(res.headers.get('content-length'))>limit)throw Error('The video exceeds 100 MB.');
 const reader=res.body?.getReader();if(!reader)throw Error('Streaming download unavailable. Upload your video file instead.');
 let bytes=0;const chunks=[];for(;;){const {done,value}=await reader.read();if(done)break;bytes+=value.byteLength;if(bytes>limit){await reader.cancel();throw Error('The video exceeds 100 MB.');}chunks.push(value);}
 if(!bytes)throw Error('The video is empty.');if(epoch!==authEpoch||!allowed||controller.signal.aborted||busy)return;
 const ext=u.pathname.toLowerCase().endsWith('.webm')?'webm':'mp4';const file=new File(chunks,'imported-reaction.'+ext,{type:'video/'+ext});const dt=new DataTransfer();dt.items.add(file);importRequest=null;$('clip').files=dt.files;$('clip').dispatchEvent(new Event('change'));msg.textContent='Video imported. Preview it and confirm reuse rights before export.';
 }finally{clearTimeout(timer);}
}catch(e){if(allowed&&(!controller||importRequest===controller))msg.textContent=e.name==='AbortError'?'Import cancelled or timed out.':e instanceof TypeError?'The host may block browser downloads or redirects. Upload an authorised local copy instead.':e.message||'Import failed.';}
finally{if(!controller||importRequest===controller){importRequest=null;$('import-video').disabled=busy||!allowed;$('import-url').disabled=busy||!allowed;}}};
window.addEventListener('studio:locked',()=>{importRequest?.abort();importRequest=null;$('import-url').value='';$('import-status').textContent='Paste a direct MP4 or WebM video link.';});
const zone=$('drop-zone');
for(const event of ['dragenter','dragover'])zone.addEventListener(event,e=>{e.preventDefault();if(!busy&&allowed)zone.classList.add('dragging');});
for(const event of ['dragleave','drop'])zone.addEventListener(event,e=>{e.preventDefault();zone.classList.remove('dragging');});
zone.addEventListener('drop',e=>{if(busy||!allowed)return;const f=e.dataTransfer?.files?.[0];if(!f)return;if(f.type&&!f.type.startsWith('video/')){status('Choose a video file.');return;}try{const dt=new DataTransfer();dt.items.add(f);$('clip').files=dt.files;$('clip').dispatchEvent(new Event('change'));}catch{status('Drag and drop is unavailable in this browser. Click to choose a clip.');}});
function initialCut(duration){return {start:0,end:duration<=10?duration:8,review:duration>10};}
v.onloadedmetadata=()=>{const d=v.duration;if(!Number.isFinite(d)||d<=0){status('This video has no usable duration.');clearClip();return;}const cut=initialCut(d);$('start').value=String(cut.start);$('end').value=String(cut.end);$('end').max=String(d);$('start').max=String(d);$('scrub').max=String(d);$('scrub').value='0';$('scrub-time').textContent='0.0 s';$('scrub-tools').hidden=false;needsTrimReview=cut.review;$('trim-confirm').checked=false;$('trim-confirm-row').hidden=!cut.review;$('cut-title').textContent=cut.review?'Choose the exact reaction':'Full reaction selected';$('cut-note').textContent=cut.review?'Longer footage needs a reviewed cut. Scrub to the moment, set start and end, then confirm. The first eight seconds are only a starting selection.':'The complete '+d.toFixed(1)+'-second upload is selected. Preview to check it matches the reaction.';controls();status(cut.review?'Choose and review the cut before exporting.':'Short clip ready. Preview before exporting.');};
$('scrub').oninput=()=>{if(!url||busy||!Number.isFinite(v.duration))return;v.pause();v.currentTime=Math.max(0,Math.min(v.duration,Number($('scrub').value)));$('scrub-time').textContent=v.currentTime.toFixed(1)+' s';};
function setCutPoint(id){if(!url||busy)return;$(id).value=String(Number($('scrub').value));$(id).dispatchEvent(new Event('change'));}
$('set-in').onclick=()=>setCutPoint('start');$('set-out').onclick=()=>setCutPoint('end');
for(const id of ['start','end'])$(id).addEventListener('input',()=>{$('trim-confirm').checked=false;controls();});
for(const id of ['start','end'])$(id).addEventListener('change',()=>{$('trim-confirm').checked=false;controls();});
$('trim-confirm').onchange=controls;
v.onloadeddata=paint;v.onseeked=paint;v.onerror=()=>{if(url&&!busy){status('This browser could not open the source video. Try H.264 MP4.');clearClip();}};
logo.onload=paint;
$('ideas').onchange=()=>{if($('ideas').value)$('caption').value=$('ideas').value;paint();controls();};
for(const id of ['caption','fit','rights','audio','caption-size','caption-weight','zoom','pan-x','pan-y','branding'])$(id).addEventListener('input',()=>{paint();controls();});
$('start').onchange=()=>{if(url&&!busy){try{const [start]=trim();v.pause();void seek(start).catch(e=>status(e.message));}catch(e){status(e.message);}}};
$('preview').onclick=async()=>{try{const [start,end]=trim();v.pause();v.muted=true;await seek(start);await v.play();loop();const tick=()=>{if(busy||v.paused)return;if(v.currentTime>=end){v.pause();paint();return;}requestAnimationFrame(tick);};tick();status('Preview playing (muted). Export can include sound.');}catch(e){status(e.message);}};
$('cancel').onclick=()=>{cancelled=true;};
function mime(){
 if(!window.MediaRecorder||!c.captureStream)throw Error('This browser cannot render video. Try Safari or Chrome on a supported device. Static PNG export is still available.');
 return ['video/mp4;codecs=avc1.42001f,mp4a.40.2','video/mp4','video/webm;codecs=vp9,opus','video/webm;codecs=vp8,opus','video/webm'].find(t=>MediaRecorder.isTypeSupported(t))||'';
}
$('export').onclick=async()=>{
 if(busy||!allowed||!$('rights').checked||(needsTrimReview&&!$('trim-confirm').checked))return;
 let recorder, stream, dest, stopPromise, draw=0;
 try{
  const [start,end]=trim(), type=mime();if(!type)throw Error('No supported recording format. Try Chrome or Safari.');
  busy=true;cancelled=false;controls();clearOutput();$('progress').value=0;v.pause();cancelAnimationFrame(raf);
  const includeAudio=$('audio').checked;
  // MP4 is preferred for iPhone Photos and social apps when supported.
  if(includeAudio){
   const Audio=window.AudioContext||window.webkitAudioContext;
   if(!Audio)throw Error('Audio export is not supported in this browser. Disable original audio or try another browser.');
   audioCtx=audioCtx||new Audio();
   await audioCtx.resume();
   audioSource=audioSource||audioCtx.createMediaElementSource(v);
   dest=audioCtx.createMediaStreamDestination();audioSource.connect(dest);
  }
  await seek(start);v.muted=false;paint();
  stream=c.captureStream(30);
  if(dest)for(const track of dest.stream.getAudioTracks())stream.addTrack(track);
  // A muted media element is used for silent exports.
  if(!includeAudio)v.muted=true;
  recorder=new MediaRecorder(stream,{mimeType:type,videoBitsPerSecond:6500000,audioBitsPerSecond:128000});
  const chunks=[];
  stopPromise=new Promise((resolve,reject)=>{
   recorder.ondataavailable=e=>{if(e.data.size)chunks.push(e.data);};
   recorder.onstop=()=>resolve(new Blob(chunks,{type:recorder.mimeType||type}));
   recorder.onerror=()=>reject(Error('Recording failed.'));
  });
  // Attach a handler immediately; recording errors are handled below.
  stopPromise.catch(()=>{});
  recorder.start(250);await v.play();
  status('Rendering your video… keep this tab visible.');
  await new Promise((resolve,reject)=>{
   const deadline=performance.now()+(end-start+15)*1000;
   const frame=()=>{
    if(cancelled||!allowed||v.ended||v.currentTime>=end){resolve();return;}
    if(recorder.state==='inactive'||performance.now()>deadline){reject(Error('Recording stopped or timed out.'));return;}
    paint();$('progress').value=Math.max(0,Math.min(1,(v.currentTime-start)/(end-start)));draw=requestAnimationFrame(frame);
   };frame();
  });
  v.pause();if(recorder.state!=='inactive')recorder.stop();
  const blob=await stopPromise;
  if(cancelled||!allowed){status('Export cancelled.');return;}
  if(!blob.size)throw Error('No video data was recorded.');
  const ext=blob.type.includes('mp4')?'mp4':'webm';output=URL.createObjectURL(blob);
  const a=$('download');a.href=output;a.download='adsnoop-meme-'+Date.now()+'.'+ext;a.textContent='Download '+ext.toUpperCase();a.hidden=false;outputFile=new File([blob],a.download,{type:blob.type});try{$('share-video').hidden=!(navigator.share&&navigator.canShare?.({files:[outputFile]}));}catch{$('share-video').hidden=true;}status('Your '+ext.toUpperCase()+' video is ready.');window.dispatchEvent(new CustomEvent('studio:rendered',{detail:{blob,name:a.download,caption:$('caption').value,post:$('post-copy').value,source:$('source-link').value}}));
 }catch(e){status(e.message||'Could not export video.');}
 finally{
  cancelAnimationFrame(draw);v.pause();v.muted=true;
  if(recorder&&recorder.state!=='inactive')recorder.stop();
  if(dest&&audioSource){try{audioSource.disconnect(dest);}catch{}}
  stream?.getTracks().forEach(t=>t.stop());dest?.stream.getTracks().forEach(t=>t.stop());
  busy=false;controls();paint();
 }
};
$('share-video').onclick=async()=>{if(!allowed||busy||!outputFile)return;try{await navigator.share({files:[outputFile]});}catch(e){if(e.name!=='AbortError')status('Sharing unavailable. Use Download instead.');}};
function load(src,attrs={}){return new Promise((resolve,reject)=>{const s=document.createElement('script');s.src=src;s.crossOrigin='anonymous';for(const [k,val] of Object.entries(attrs))s.setAttribute(k,val);s.onload=resolve;s.onerror=reject;document.head.append(s);});}
async function check(){
 const epoch=++authEpoch;allowed=false;window.dispatchEvent(new Event('studio:locked'));controls();
 const gate=$('gate'), studio=$('studio'), sign=$('signin'), msg=$('gate-status');
 studio.hidden=true;gate.hidden=false;sign.hidden=true;
 try{
  const token=await window.Clerk.session?.getToken();
  if(epoch!==authEpoch)return;
  if(!token){msg.textContent='Sign in with your AdSnoop owner account.';sign.hidden=false;return;}
  const r=await fetch('/api/content-studio/access',{headers:{Authorization:'Bearer '+token},cache:'no-store'});
  if(epoch!==authEpoch)return;
  if(!r.ok||!(await r.json()).allowed){msg.textContent='Content Studio is not enabled for this account.';return;}
  if(epoch!==authEpoch)return;
  allowed=true;gate.hidden=true;studio.hidden=false;controls();paint();window.dispatchEvent(new CustomEvent('studio:allowed',{detail:{userId:window.Clerk.user.id}}));
 }catch{if(epoch===authEpoch)msg.textContent='Could not verify access. Reload to try again.';}
}
async function init(){try{
 const cfg=await fetch('/api/auth/config',{cache:'no-store'}).then(r=>r.json());
 if(!cfg.enabled)throw Error('Sign-in unavailable.');
 await load('https://'+cfg.frontendApi+'/npm/@clerk/ui@1/dist/ui.browser.js');
 await load('https://'+cfg.frontendApi+'/npm/@clerk/clerk-js@6/dist/clerk.browser.js',{'data-clerk-publishable-key':cfg.publishableKey});
 await window.Clerk.load({ui:{ClerkUI:window.__internal_ClerkUICtor}});
 $('signin').onclick=()=>window.Clerk.openSignIn({});
 let previous=window.Clerk.user?.id||'';
 window.Clerk.addListener(({user})=>{const id=user?.id||'';if(id===previous)return;previous=id;cancelled=true;clearClip();void check();});
 await check();
 }catch{$('gate-status').textContent='Sign-in is temporarily unavailable.';}}
 addEventListener('pagehide',()=>{cancelled=true;v.pause();if(url)URL.revokeObjectURL(url);if(output)URL.revokeObjectURL(output);});
 document.addEventListener('visibilitychange',()=>{if(document.hidden&&busy){cancelled=true;status('Export interrupted. Keep this page visible and try again.');}});
 paint();void init();
})();
