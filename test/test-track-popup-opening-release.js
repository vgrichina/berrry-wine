'use strict';
// Original-game compatibility: a public NE's synchronous popup must service
// its opening click's release, including a release queued before publication.
// The production renderer retains its normal press/empty-poll/time barrier.
const a=require('node:assert/strict'),fs=require('node:fs'),crypto=require('node:crypto');
const {bootRenderHarness}=require('./render-helper');
const {image}=require('./test-win16-track-popup-menu');
async function main(){
 const bytes=process.env.WINE_TEST_WASM?fs.readFileSync(process.env.WINE_TEST_WASM):require('./compile-src').compileSrcWasm();
 const module=new WebAssembly.Module(bytes),results=[];
 for(const scenario of [
  {name:'release queued before popup',before:true,msg:514},
  {name:'release queued after popup',before:false,msg:514},
  {name:'release waits for unchanged press barrier',before:true,msg:514,barrier:true},
  {name:'guarded release retained for USER',before:true,msg:514,token:71,retained:true},
  {name:'guarded down retained for USER',before:false,msg:513,token:72,retained:true},
  {name:'key retained for USER',before:false,msg:257,token:73,retained:true},
  {name:'unaddressed release retained for USER',before:false,msg:514,unaddressed:true,retained:true},
  {name:'right release retained for USER',before:false,msg:517,retained:true},
 ]){
  let h,last=null,now=100,polls=0;const receipts=[];
  h=await bootRenderHarness({fonts:'none',prebuiltModule:module,extraHostOverrides:{
   check_input:()=>{polls++;last=h.renderer.takeInput(()=>true);return last?((last.wParam<<16)|(last.msg&65535)):0;},
   check_input_token:()=>last?.guardToken||0,check_input_hwnd:()=>last?.hwnd||0,
   check_input_lparam:()=>last?.lParam||0,check_input_wparam:()=>last?.wParam||0,
   input_validate:()=>1,input_consumed:(...args)=>{receipts.push(args);return 1;},
  }});
  try{
   const e=h.exports,fixture=image({peekMessage:scenario.msg});
   new Uint8Array(h.memory.buffer).set(fixture.b,e.get_staging());a(e.load_ne(fixture.b.length));
   const data=e.win16_seg_base_of(3),get=o=>e.guest_read8(data+0x200+o)|(e.guest_read8(data+0x201+o)<<8);
   for(let i=0;i<3000&&!get(2);i++){e.clear_yield();e.run(1);}
   const owner=e.get_main_hwnd();a(owner&&get(2));a.equal(e.menu_track_parked(),0);
   const event={type:scenario.msg<512?'key':'mouse',hwnd:scenario.unaddressed?0:owner,msg:scenario.msg,
    wParam:scenario.msg===513?1:scenario.msg===257?65:0,lParam:786444,
    mouseX:55,mouseY:322,mouseButtons:scenario.msg===513?1:0,cursorWarpSerial:0,
    guardToken:scenario.token||0};
   h.renderer._inputNowMs=()=>now;
   if(scenario.barrier){
    const down={...event,msg:513,wParam:1,mouseButtons:1};
    h.renderer.inputQueue.push(down);a.equal(h.renderer.takeInput(null),down);
   }
   if(scenario.before)h.renderer.inputQueue.push(event);
   for(let i=0;i<40&&!e.menu_track_parked();i++){e.clear_yield();e.run(500);}
   a.equal(e.menu_track_parked(),1);a.equal(e.menu_open_hwnd(),owner);
   if(!scenario.before)h.renderer.inputQueue.push(event);
   const sp=e.get_esp(),start=polls;
   if(scenario.barrier){
    e.clear_yield();e.run(500);
    a.equal(h.renderer.inputQueue[0],event,'opening release must still obey the renderer hold');
   }
   for(let i=0;i<41;i++){now+=35;e.clear_yield();e.run(500);a.equal(e.get_esp(),sp);a.equal(e.get_yield_reason(),8);}
   a(polls>start,'parked tracker must actually poll queued host input');
   a.equal(h.renderer.inputQueue.length,0,'opening release must drain naturally through the native tracker');
   a.equal(get(0x7e),0);a.equal(get(6),0,'public caller/menu lifetime retained');
   a.equal(e.menu_open_hwnd(),owner,'opening release neither selects nor dismisses');
   a.equal(receipts.length,0,'internal tracker must not forge a successful USER return');
   e.menu_handle_key_open(27);
   for(let i=0;i<40&&!get(0x7e);i++){e.clear_yield();e.run(500);}
   a.equal(get(0x7e),0x600d);a.equal(get(6),1);a.equal(get(0x20),get(0x22));
   for(const[x,y]of[[0x24,0x26],[0x28,0x2a],[0x34,0x36],[0x38,0x3a]])a.equal(get(x),get(y));
   a.deepEqual([0x2c,0x2e,0x30,0x32].map(get),[0x4d4d,0x5a5a,0x6b6b,0x7c7c]);
   a.equal(get(0xe),scenario.retained?1:0,'only unrelated/guarded input remains for the real public PeekMessage');
   if(scenario.retained){
    a.equal(get(0x102),event.msg);a.equal(get(0x104),event.wParam);
    a.equal((get(0x106)|(get(0x108)<<16))>>>0,event.lParam>>>0,'retained exact packet');
    a.equal(receipts.length,scenario.token?1:0);
    if(scenario.token){a.equal(receipts[0][0],scenario.token);
     a.equal(receipts[0][3],2,'receipt is the actual PeekMessage return after popup completion');}
   }else a.equal(receipts.length,0);
   results.push({name:scenario.name,pass:true,pollsDuringTracker:polls-start,retained:!!scenario.retained});
  }finally{h.hostCtx.stopAudio?.();}
 }
 console.log(JSON.stringify({pass:true,moduleSHA256:crypto.createHash('sha256').update(bytes).digest('hex'),cases:results}));
}
if(require.main===module)main().catch(e=>{console.error(e.stack||e);process.exitCode=1;});
module.exports={main};
