'use strict';
// Small authored public-API counterexamples, no original media or private reads.
const fs=require('fs'),path=require('path'),Module=require('module'),a=require('assert/strict'),crypto=require('crypto');
const root=path.resolve(__dirname,'..'),mode=process.argv[2]||'redraw-list',enabled=process.argv[3]!=='off';
const {bootRenderHarness}=require(root+'/test/render-helper'),{checkLoadPeEntry}=require(root+'/lib/process-boot');
const sha=b=>crypto.createHash('sha256').update(b).digest('hex');
function fixture(){
 const file=root+'/test/helpers/gl-bitmap-fallback-fixture.cjs';let s=fs.readFileSync(file,'utf8');
 s=s.replace("'glFlush', 'glGetError'","'glFlush', 'glGetError', 'glRectf', 'glClear', 'glClearColor', 'glColor3f', 'glNewList', 'glEndList', 'glCallList', 'glMatrixMode', 'glLoadIdentity', 'glTranslatef'");
 const start=s.indexOf("  call('glEnableClientState'"),end=s.indexOf("  p.movEax(1); p.storeEax('done');",start);a(start>0&&end>start);
 const f=x=>{const b=Buffer.alloc(4);b.writeFloatLE(x);return b.readUInt32LE();};
 const draw=`call('glColor3f',[0,${f(1)},0]);call('glRectf',[${f(-1)},${f(-1)},${f(1)},${f(1)}]);`;
 const define=`call('glNewList',[91,0x1300]);${draw}call('glEndList');`;
 const copy=(d,t,dx=0,dy=0,w=800,h=600)=>`call('StretchBlt',['dc${d}',${dx},${dy},${w},${h},'dc${t}',0,0,${w},${h},0xcc0020]);`;
 let body=`call('glMatrixMode',[0x1700]);call('glLoadIdentity');${draw}call('glFlush');${copy(1,0)}call('glClearColor',[0,0,0,${f(1)}]);call('glClear',[0x4000]);`;
 if(mode==='before-restore')body+=define+`call('glCallList',[91]);call('glFlush');`;
 body+=copy(0,1,64,40,768,580);
 if(mode!=='before-restore'&&mode!=='no-redraw'){
  body+=define;
  if(mode==='clipped-list')body+=`call('glTranslatef',[0,0,${f(3)}]);`;
  if(mode==='outside-viewport')body+=`call('glViewport',[800,0,800,600]);`;
  if(mode!=='compile-only')body+=`call('glCallList',[91]);`;
  body+=`call('glFlush');`;
 }
 body+=copy(1,0)+copy(2,1)+`call('BitBlt',['winDC',0,0,800,600,'dc2',0,0,0xcc0020]);call('glGetError');p.storeEax('error0');`;
 s=s.slice(0,start)+body+s.slice(end);
 const m=new Module(file,module);m.filename=file;m.paths=Module._nodeModulePaths(path.dirname(file));m._compile(s,file);return m.exports();
}

const fields=["armed","limit","records","suppressed","site","detail","context","dc","bitmap","list","depth","compile","compileMode","viewportKnown","vx","vy","vw","vh","caps","sx","sy","sw","sh","colorMask","drawBuffer","colorOff","width","height","tid"];
module.exports={fixture,fields};
if(require.main===module)(async()=>{
 a.equal(process.versions.node.split('.')[0],'24');
 const bytes=fs.readFileSync(process.env.WINE_ASSEMBLY_WASM||root+'/build/wine-assembly.wasm'),rows=[],operations=[];
 let current='',seq=0;
 const h=await bootRenderHarness({fonts:'none',width:800,height:600,prebuiltModule:new WebAssembly.Module(bytes),beforeInstantiate(ctx,host){
   const log=host.log,exit=host.log_api_exit,integer=host.log_i32;
   host.log=function(p,n){current=new TextDecoder().decode(new Uint8Array(ctx.getMemory(),p,n)).replace(/\0.*$/,'');return Reflect.apply(log,this,arguments);};
   host.log_i32=function(v){if(v===0x47534c53){
     const e=ctx.exports,values=fields.map((_,i)=>e.gl_submission_field(i));
     a(rows.length<65536);rows.push({order:++seq,...Object.fromEntries(fields.map((n,i)=>[n,values[i]]))});
   }return Reflect.apply(integer,this,arguments);};
   host.log_api_exit=function(){if(/^(gl|wgl|StretchBlt|BitBlt)/.test(current))operations.push({order:++seq,name:current,records:ctx.exports.gl_submission_field(2)});
     return Reflect.apply(exit,this,arguments);};
 }});
 const e=h.exports,pe=fixture();
 a(fields.every((_,i)=>e.gl_submission_field(i)===0));
 e.gl_submission_configure(-1);e.gl_submission_configure(65537);
 a(fields.every((_,i)=>e.gl_submission_field(i)===0),'invalid caps leave observer disabled');
 if(enabled)e.gl_submission_configure(mode==='cap'?2:65536);
 new Uint8Array(h.memory.buffer).set(pe.bytes,e.get_staging());
 a(checkLoadPeEntry(e.load_pe(pe.bytes.length)));
 const tid=Number(process.env.SUBMISSION_TID||1);a(Number.isInteger(tid)&&tid>=1&&tid<=16);
 if(process.env.SUBMISSION_TID){
   const entry=e.get_eip(),esp=e.get_esp();
   e.init_thread(tid-1,e.get_image_base(),e.get_code_start(),e.get_code_end(),e.get_thunk_base(),e.get_thunk_end(),e.get_num_thunks(),0);
   e.set_eip(entry);e.set_esp(esp);
 }
 a.equal(e.get_current_thread_id(),tid);e.set_api_log(1);
 for(let i=0;i<100&&!e.guest_read32(pe.data.done);i++){e.clear_yield();e.run(10000);}
 a.equal(e.guest_read32(pe.data.done),1);a.equal(e.guest_read32(pe.data.error0),0);
 h.gdi.presentBestDxOffscreen(true);h.renderer.repaint();
 const image=h.canvas.getContext('2d').getImageData(0,0,800,600);
 const full=['redraw-list','before-restore','cap'].includes(mode);
 let green=0;
 for(let y=0;y<600;y++)for(let x=0;x<800;x++){
   const expected=full||(x>=64&&y>=40),i=(y*800+x)*4;
   a.equal(image.data[i],0);a.equal(image.data[i+1],expected?255:0,mode+' pixel '+x+','+y);
   a.equal(image.data[i+2],0);a.equal(image.data[i+3],255);if(expected)green++;
 }
 if(enabled&&mode!=='cap'){
   a.equal(rows.filter(r=>r.site===4&&r.detail===142).length,
     ['no-redraw','compile-only'].includes(mode)?1:2,'actual glRectf execution hook must precede lowering');
   const restores=operations.filter(r=>r.name==='StretchBlt');a.equal(restores.length,4);
   const restore=restores[1].order,save=restores[2].order,interval=rows.filter(r=>r.order>restore&&r.order<save);
   const primitive=rows.filter(r=>r.site===5);
   a(primitive.length>=2);
   for(const r of primitive){a.equal(r.context,e.guest_read32(pe.data.ctx0));a.equal(r.dc,e.guest_read32(pe.data.dc0));a.equal(r.bitmap,e.guest_read32(pe.data.bmp0));a.equal(r.tid,tid);a.equal(r.viewportKnown,1);a.equal(r.vw,800);a.equal(r.vh,600);a.equal(r.colorMask,15);a.equal(r.drawBuffer,0x405);a.equal(r.width,800);a.equal(r.height,600);a.equal(r.colorOff,0);}
   const captured=interval.filter(r=>r.site===1),played=interval.filter(r=>r.site===2),prims=interval.filter(r=>r.site===5);
   if(mode==='no-redraw'){a.equal(interval.length,0);}
   else if(mode==='before-restore'){a.equal(interval.length,0);a(rows.some(r=>r.site===2&&r.order<restore));}
   else {
     a(captured.length>0);a(captured.every(r=>r.compile===91&&r.compileMode===0x1300&&r.depth===0));
     if(mode==='compile-only'){a.equal(played.length,0);a.equal(prims.length,0);}
     else {a.equal(played.length,1);a.equal(played[0].list,91);a.equal(played[0].depth,1);a.equal(prims.length,2);a(prims.every(r=>r.list===91&&r.depth===1));
       if(mode==='clipped-list')a.equal(interval.filter(r=>r.site===6&&r.detail===1).length,2);
       if(mode==='outside-viewport'){a(prims.every(r=>r.vx===800));a.equal(interval.filter(r=>r.site===14&&r.detail===0).length,2);}
       if(mode==='redraw-list')a.equal(interval.filter(r=>r.site===15&&r.detail>0).length,2);
     }
   }
   a.equal(e.gl_submission_field(3),0);
 }else if(!enabled){a.equal(rows.length,0);a(fields.every((_,i)=>e.gl_submission_field(i)===0));}
 if(enabled){
   const n=e.gl_submission_field(2),drops=e.gl_submission_field(3);
   e.gl_submission_configure(65536);a.equal(e.gl_submission_field(2),n);a.equal(e.gl_submission_field(3),drops);
   if(mode==='cap'){a.equal(n,2);a(drops>0);a.equal(rows.length,2);a.equal(e.gl_submission_field(1),2);}
   e.gl_submission_configure(0);e.gl_submission_configure(100);a.equal(e.gl_submission_field(1),0);
 }
 const result={passed:true,mode,enabled,module:sha(bytes),green,pixelSha256:sha(Buffer.from(image.data)),rows,operations,bank:fields.map((_,i)=>e.gl_submission_field(i))};
 if(process.env.SUBMISSION_RESULT)fs.writeFileSync(process.env.SUBMISSION_RESULT,JSON.stringify(result,null,2));
 console.log('PASS',mode,enabled?'on':'off',green,result.pixelSha256,rows.length);
})().catch(err=>{console.error(err);process.exitCode=1;});
