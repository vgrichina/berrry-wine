'use strict';
// Photo/document delivery to the paired owner chat, with the same receipt rules as
// inbox replies (telegram-delivery.js): every acknowledged message id is persisted,
// a repeat of identical content is a no-op, an API rejection stays resumable, and a
// network ambiguity is never blindly resent. Native Node only (fetch, FormData, Blob).
const fs=require('node:fs/promises'),path=require('node:path'),os=require('node:os');
const {createHash}=require('node:crypto');
const {execFile}=require('node:child_process');
// Bot API limits: sendPhoto 10 MB, width+height <= 10000, aspect ratio <= 20;
// sendDocument 50 MB; captions 1024 characters; messages 4096 (we split at 4000).
const PHOTO_MAX=10*1024*1024,DOCUMENT_MAX=50*1024*1024,CAPTION_MAX=1024,TEXT_MAX=4000,DOWNSCALE_EDGE=2560;
const sha256=data=>createHash('sha256').update(data).digest('hex');

async function credentials(root){
 const token=(await fs.readFile(process.env.TELEGRAM_TOKEN_FILE||path.join(root,'scratch/telegram-token.txt'),'utf8')).trim();
 if(!/^\d+:[A-Za-z0-9_-]+$/.test(token))throw Error('Invalid bot token file');
 const state=JSON.parse(await fs.readFile(path.join(root,'scratch/telegram/state.json'),'utf8'));
 const chatId=state.owner&&state.owner.chatId;if(!chatId)throw Error('No owner chat in scratch/telegram/state.json');
 return {token,chatId};
}

// call(method, fields, file?) -> result. A file is {field,bytes,name,type} and makes the request multipart.
function api({token,fetchImpl=globalThis.fetch,timeoutMs=60000}){
 return async function call(method,fields,file){
  let body,headers={};
  if(file){
   body=new FormData();
   for(const [k,v] of Object.entries(fields))body.append(k,typeof v==='object'?JSON.stringify(v):String(v));
   body.append(file.field,new Blob([file.bytes],{type:file.type}),file.name);
  }else{headers['content-type']='application/json';body=JSON.stringify(fields);}
  let response;
  try{response=await fetchImpl('https://api.telegram.org/bot'+token+'/'+method,{method:'POST',headers,body,signal:AbortSignal.timeout(timeoutMs)});}
  catch{throw Error('Telegram delivery uncertain: network request failed');}
  let data;try{data=await response.json();}catch{throw Error('Telegram delivery uncertain: unreadable response ('+response.status+')');}
  if(!data.ok){const e=Error(method+' rejected ('+response.status+')');e.definitelyRejected=true;e.retryAfter=data.parameters?.retry_after;throw e;}
  return data.result;
 };
}

// Width/height from the PNG IHDR or a JPEG SOF marker; null for anything else.
function imageInfo(bytes){
 if(!bytes||bytes.length<24)return null;
 if(bytes.readUInt32BE(0)===0x89504e47&&bytes.readUInt32BE(4)===0x0d0a1a0a)return {type:'image/png',width:bytes.readUInt32BE(16),height:bytes.readUInt32BE(20)};
 if(bytes[0]===0xff&&bytes[1]===0xd8){
  for(let i=2;i+9<bytes.length;){
   if(bytes[i]!==0xff){i++;continue;}
   const marker=bytes[i+1],len=bytes.readUInt16BE(i+2);
   if(marker>=0xc0&&marker<=0xcf&&![0xc4,0xc8,0xcc].includes(marker))return {type:'image/jpeg',width:bytes.readUInt16BE(i+7),height:bytes.readUInt16BE(i+5)};
   i+=2+len;
  }
 }
 return null;
}
function photoProblem(size,info){
 if(size>PHOTO_MAX)return 'over 10 MB';
 if(!info||!info.width||!info.height)return 'not a PNG/JPEG';
 if(info.width+info.height>10000)return 'dimensions over 10000';
 if(Math.max(info.width,info.height)/Math.min(info.width,info.height)>20)return 'aspect ratio over 20';
 return null;
}
const run=(cmd,args)=>new Promise(resolve=>execFile(cmd,args,{timeout:60000},error=>resolve(!error)));
// Long edge to 2560 px as JPEG: sips on macOS, ImageMagick elsewhere. Null when neither works.
async function downscale(file,outDir){
 const out=path.join(outDir,path.basename(file).replace(/\.[^.]*$/,'')+'.jpg');
 const ok=process.platform==='darwin'
  ?await run('sips',['-Z',String(DOWNSCALE_EDGE),'-s','format','jpeg','-s','formatOptions','85',file,'--out',out])
  :await run('convert',[file+'[0]','-resize',DOWNSCALE_EDGE+'x'+DOWNSCALE_EDGE+'>','-quality','85',out]);
 return ok?out:null;
}
// -> {method,field,bytes,name,type,note?}: a photo when Telegram accepts it as one, else a
// downscaled JPEG, else the original as a document (50 MB), else an error.
async function preparePhoto(file,{downscaleImpl=downscale}={}){
 const st=await fs.lstat(file);if(!st.isFile())throw Error('not a regular file: '+path.basename(file));
 if(st.size>DOCUMENT_MAX)throw Error(path.basename(file)+' is over the 50 MB document limit');
 const bytes=await fs.readFile(file),info=imageInfo(bytes),name=path.basename(file);
 const problem=photoProblem(st.size,info);
 if(!problem)return {method:'sendPhoto',field:'photo',bytes,name,type:info.type};
 if(info){
  const dir=await fs.mkdtemp(path.join(os.tmpdir(),'telegram-media-'));
  try{
   const out=await downscaleImpl(file,dir);
   if(out){const small=await fs.readFile(out),smallInfo=imageInfo(small);
    if(!photoProblem(small.length,smallInfo))return {method:'sendPhoto',field:'photo',bytes:small,name:path.basename(out),type:smallInfo.type,note:'downscaled ('+problem+')'};}
  }finally{await fs.rm(dir,{recursive:true,force:true});}
 }
 return {method:'sendDocument',field:'document',bytes,name,type:info?.type||'application/octet-stream',note:'sent as document ('+problem+')'};
}

// Steps are {kind:'text',text} or {kind:'photo',file,caption?}. A caption over the limit
// becomes a follow-up text; text is split into 4000-character messages.
function expandSteps(steps){
 const out=[];
 const text=t=>{t=String(t).trim();for(let i=0;i<t.length;i+=TEXT_MAX)out.push({kind:'text',text:t.slice(i,i+TEXT_MAX)});};
 for(const s of steps){
  if(s.kind==='text')text(s.text);
  else if(s.kind==='photo'){
   const caption=String(s.caption||'').trim();
   if(caption.length>CAPTION_MAX){out.push({kind:'photo',file:s.file});text(caption);}
   else out.push({kind:'photo',file:s.file,...(caption?{caption}:{})});
  }else throw Error('Unknown media step '+s.kind);
 }
 if(!out.length)throw Error('Nothing to send');
 return out;
}
// The receipt identity of a step: photo content, not its path.
async function stepRecords(steps){
 return Promise.all(steps.map(async s=>s.kind==='photo'?{kind:'photo',file:s.file,sha256:sha256(await fs.readFile(s.file)),...(s.caption?{caption:s.caption}:{})}:s));
}
const digestOf=records=>sha256(JSON.stringify(records.map(({file,...r})=>r)));
function receiptPath(dir,key){
 if(!/^[A-Za-z0-9_.-]{1,120}$/.test(key||'')||/^\./.test(key))throw Error('Invalid media receipt key');
 return path.join(dir,'deliveries','media',key+'.json');
}
async function atomic(file,value){
 const h=await fs.open(file+'.tmp','w',0o600);
 try{await h.writeFile(JSON.stringify(value,null,2)+'\n');await h.sync();}finally{await h.close();}
 await fs.rename(file+'.tmp',file);
}
// send(step) -> Telegram result with message_id (or an array of them).
async function deliverMedia({dir,key,steps,send}){
 const records=await stepRecords(expandSteps(steps)),digest=digestOf(records);
 key=key||'media-'+digest.slice(0,32);
 const file=receiptPath(dir,key),lock=file+'.lock';
 await fs.mkdir(path.dirname(file),{recursive:true,mode:0o700});
 await fs.mkdir(lock,{mode:0o700});
 try{
  let record;try{record=JSON.parse(await fs.readFile(file,'utf8'));}catch(e){if(e.code!=='ENOENT')throw e;}
  if(record){
   if(record.digest!==digest)throw Error('This media receipt already has different saved content');
   if(record.status==='delivered')return {...record,duplicate:true};
   if(['sending','uncertain'].includes(record.status))throw Object.assign(Error('Prior send has uncertain delivery; inspect Telegram before reconciling '+path.relative(dir,file)),{uncertain:true});
  }else record={key,digest,status:'pending',steps:records,messageIds:[]};
  while(record.messageIds.length<record.steps.length){
   const step=record.steps[record.messageIds.length];
   if(step.kind==='photo'&&sha256(await fs.readFile(step.file))!==step.sha256)throw Error('Photo changed since its receipt was written: '+path.basename(step.file));
   record.status='sending';await atomic(file,record);
   let result;
   try{
    result=await send(step);
    const id=Array.isArray(result)?result[0]?.message_id:result?.message_id;
    if(!Number.isSafeInteger(id))throw Error('Telegram acknowledgement missing message_id');
    record.messageIds.push(id);
    if(result.note)record.notes={...record.notes,[record.messageIds.length-1]:result.note};
   }catch(e){record.status=e.definitelyRejected?'pending':'uncertain';record.error=e.message;await atomic(file,record);if(!e.definitelyRejected)e.uncertain=true;throw e;}
   delete record.error;
   record.status=record.messageIds.length===record.steps.length?'delivered':'pending';
   record.updatedAt=new Date().toISOString();await atomic(file,record);
  }
  return record;
 }finally{await fs.rmdir(lock);}
}
// The Telegram side of one step. A 429 is a definite rejection, so one in-process wait and retry is safe.
function sender({call,chatId,prepare=preparePhoto,sleep=ms=>new Promise(r=>setTimeout(r,ms))}){
 return async function send(step){
  for(let attempt=0;;attempt++){
   try{
    if(step.kind==='text')return await call('sendMessage',{chat_id:chatId,text:step.text});
    const p=await prepare(step.file);
    const result=await call(p.method,{chat_id:chatId,...(step.caption?{caption:step.caption}:{})},{field:p.field,bytes:p.bytes,name:p.name,type:p.type});
    return p.note?{...result,note:p.note}:result;
   }catch(e){
    if(attempt||!e.definitelyRejected||!(e.retryAfter>0&&e.retryAfter<=60))throw e;
    await sleep(e.retryAfter*1000);
   }
  }
 };
}
async function sendMedia({root,key,steps,fetchImpl,prepare}){
 const {token,chatId}=await credentials(root);
 return deliverMedia({dir:path.join(root,'scratch/telegram'),key,steps,send:sender({call:api({token,fetchImpl}),chatId,prepare})});
}
module.exports={PHOTO_MAX,DOCUMENT_MAX,CAPTION_MAX,TEXT_MAX,credentials,api,imageInfo,photoProblem,preparePhoto,downscale,expandSteps,receiptPath,deliverMedia,sender,sendMedia};
