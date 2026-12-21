#!/usr/bin/env node
'use strict';
// Functional emulator navigation policy, authored HLPs and public guest APIs.
const assert=require('node:assert/strict');
const {compileSrcWasm}=require('./compile-src');
const {fixture,phraseDocument}=require('./test-winhelp-hc30-native');
const {retained,liveHeap}=require('./test-winhelp-failed-command-state');
const D=0x405000,owner=0x5151;
function external(popup,hash=200,window=null){
  const file=Buffer.from('HC30-B.HLP\0'+(window===null?'':window+'\0'));
  const b=Buffer.alloc(8+file.length);b[0]=popup?0xea:0xeb;
  b.writeUInt16LE(5+file.length,1);b[3]=window===null?4:6;b.writeUInt32LE(hash,4);file.copy(b,8);return b;
}
function target(f,hwnd,x,y){
  f.dv.setUint32(f.e.guest_to_wasm(D+16),hwnd,true);
  f.dv.setUint32(f.e.guest_to_wasm(D+20),(y<<16)|(x&0xffff),true);
}
function link(f){
  for(let i=0;i<f.e.get_help_view_run_count();i++){
    const p=f.e.get_help_view_run_ptr()+i*40;
    if(f.dv.getUint32(p+36,true)&&f.dv.getInt32(p+12,true)>0&&f.dv.getInt32(p+16,true)>0){
      target(f,f.e.get_help_window(),f.dv.getInt32(p+4,true)+1,f.dv.getInt32(p+8,true)+1);return;
    }
  }
  assert.fail('authored source has a visible external hotspot');
}
function path(f){const p=f.e.get_help_document_path_ptr();return Buffer.from(f.mem.subarray(p,p+f.e.get_help_document_path_len())).toString('latin1');}
function missingHash(bytes){
  bytes=Buffer.from(bytes);let p=bytes.readUInt32LE(4)+9+46;
  for(;;){const end=bytes.indexOf(0,p),name=bytes.toString('latin1',p,end),off=bytes.readUInt32LE(end+1);
    if(name==='|CONTEXT'){bytes.writeUInt32LE(201,off+9+54);return bytes;}p=end+5;}
}
async function normal(wasm){
  const cleanup=new Map();
  for(const wide of [false,true]){
    const f=await fixture(wasm,phraseDocument(null,false,true).bytes,wide,[[3,0,owner],[1,300,owner],[2,0,owner]]);
    assert.equal(f.result,1);assert.equal(f.next(),1);assert.equal(f.next(),1);
    cleanup.set(wide,{heap:liveHeap(f),objects:f.e.gdi_object_used()});
  }
  for(const wide of [false,true])for(const bad of ['unresolved','unsupported','phrase-index','truncated-code','expanded-length','invalid-file']){
    const a=phraseDocument(null,false,true),b=phraseDocument(['unresolved','unsupported','invalid-file'].includes(bad)?null:bad,false,true);
    if(bad==='invalid-file')b.bytes[0]=0;
    const command=bad==='unsupported'?0x7777:1,data=bad==='unresolved'?999:200,guestPath=D+0x2000;
    const f=await fixture(wasm,a.bytes,wide,[[3,0,owner],[1,300,owner],
      ...Array.from({length:6},()=>[command,data,owner,guestPath]),
      [1,300,owner,guestPath],[2,0,0x6161],[2,0,owner]],{files:[['c:\\hc30-b.hlp',b.bytes]]});
    f.mem.set(Buffer.from('C:/HC30-B.HLP\0',wide?'utf16le':'latin1'),f.e.guest_to_wasm(guestPath));
    assert.equal(f.result,1);assert.equal(f.next(),1);const old=retained(f);let peak=0;
    for(let i=0;i<6;i++){
      assert.equal(f.next(),0,'explicit rejected B returns FALSE');
      assert.equal(f.e.get_help_dispatch_status(),bad==='invalid-file'?7:bad==='unresolved'?4:bad==='unsupported'?6:5);
      assert.equal(f.e.get_help_last_error(),bad==='invalid-file'?3:['unresolved','unsupported'].includes(bad)?0:13);
      // Explicit filename calls start a fresh session; they do not earn a
      // cross-file Back entry. A parsed B remains owned even if its topic fails.
      assert.equal(f.e.get_help_document_snapshot_count(),0);
      assert.equal(f.e.get_help_session_owner(),0);assert.equal(f.e.get_help_view_back_count(),0);
      if(bad==='invalid-file')assert.equal(f.e.get_help_window(),0);
      else{
        assert.equal(path(f),'C:/HC30-B.HLP','public path copy preserves spelling while VFS resolves it');
        const p=f.e.get_help_file_ptr();assert.deepEqual(Buffer.from(f.mem.subarray(p,p+b.bytes.length)),b.bytes,'B owns its exact bytes');
        assert.equal(f.e.get_help_view_topic_ptr(),old.get_help_view_topic_ptr,'old visible view remains until valid candidate');
        assert(f.e.test_gdi_object_record(old.font),'visible old font remains owned');
      }
      // Reuse may give an owned block an unsplittable allocator tail. Compare
      // settled requests to the observed warm-up peak, with no leak allowance.
      const footprint=liveHeap(f);
      if(i<4)peak=Math.max(peak,footprint);
      else assert(footprint<=peak,'fresh-session refusals have bounded owned storage');
    }
    const good=phraseDocument(null,false,true);f.vfs.files.get('c:\\hc30-b.hlp').data=new Uint8Array(good.bytes);
    assert.equal(f.next(),1,'next valid explicit B succeeds');assert.deepEqual(retained(f).text,good.raw[2]);
    const valid=retained(f);assert.equal(f.next(),0,'foreign Quit rejected');assert.deepEqual(retained(f),valid);
    assert.equal(f.next(),1,'owner Quit releases fresh B');
    assert.equal(f.e.get_help_file_ptr(),0);assert.equal(f.e.get_help_window(),0);assert.equal(f.e.get_help_session_owner(),0);
    assert.equal(f.e.test_gdi_object_record(valid.font),0,'B font retired');
    assert.deepEqual({heap:liveHeap(f),objects:f.e.gdi_object_used()},cleanup.get(wide),'fresh-session Quit has exact source-only resource footprint');
    console.log('PASS explicit document refusal',wide?'W':'A',bad);
  }
  return cleanup;
}
async function run(wasm){
  const cleanup=await normal(wasm);
  for(const wide of [false,true])for(const popup of [false,true])for(const bad of ['phrase-index','truncated-code','expanded-length','unresolved','window','invalid-file']){
    const quitLive=popup&&bad==='expanded-length';
    const a=phraseDocument(null,false,true,{hotspot:external(popup,200,bad==='window'?'NO-SUCH-WINDOW':null)});
    const b=phraseDocument(['unresolved','window','invalid-file'].includes(bad)?null:bad,false,true,{hashes:true});
    if(bad==='invalid-file')b.bytes[0]=0;
    const calls=[[3,0,owner],[1,300,owner],[1,100,owner],['click'],['click'],['click']];
    if(bad!=='window'){calls.push(['click']);if(!quitLive)calls.push([popup?'escape':'click']);}
    calls.push([2,0,0x6161],[2,0,owner]);
    const f=await fixture(wasm,a.bytes,wide,calls,{files:[['c:\\hc30-b.hlp',bad==='unresolved'?missingHash(b.bytes):b.bytes]]});
    assert.equal(f.result,1,'valid source public A/W');assert.equal(f.next(),1);assert.equal(f.next(),1);
    assert.equal(f.e.get_help_view_back_count(),2,'source has earned history before cross-file request');link(f);
    const before=retained(f),heap=liveHeap(f),objects=f.e.gdi_object_used(),events=f.windows.length;let settledHeap;
    for(let i=0;i<3;i++){
      assert.equal(f.next(),0,'SendMessage handled');
      assert.deepEqual(retained(f),before,'failed cross-document request retains exact source view/session/history');
      assert.equal(f.e.get_help_dispatch_status(),bad==='invalid-file'?7:['unresolved','window'].includes(bad)?4:5,'failure diagnostic');
      assert.equal(f.e.get_help_last_error(),bad==='invalid-file'?3:['unresolved','window'].includes(bad)?0:13,'candidate decoder diagnostic');
      if(i===0){assert(liveHeap(f)<=heap,'failed request owns no extra live allocation');settledHeap=liveHeap(f);}
      else assert.equal(liveHeap(f),settledHeap,'repeated failed request frees transient allocations');
      assert.equal(f.e.gdi_object_used(),objects,'failed request retains resource lifetime');
      assert.equal(f.e.get_help_popup_hwnd(),0,'failed popup not published');
      assert.equal(f.windows.length,events,'failed target creates or destroys no host window');
    }
    if(bad!=='window'){
      const good=phraseDocument(null,false,true,{hashes:true});
      f.vfs.files.get('c:\\hc30-b.hlp').data=new Uint8Array(good.bytes);
      assert.equal(f.next(),0,'later valid cross-file navigation');
      assert.equal(path(f).toLowerCase(),'c:\\hc30-b.hlp','target file identity');
      assert.equal(f.e.get_help_session_topic_index(),1);assert.equal(f.e.get_help_document_snapshot_count(),1);
      assert.deepEqual(retained(f).text,good.raw[1],'actual target body');
      if(!quitLive){
      if(popup){assert(f.e.get_help_popup_hwnd());target(f,f.e.get_help_popup_hwnd(),0,0);}
      else target(f,f.e.get_help_window(),110,f.e.get_help_client_height()-10);
      assert.equal(f.next(),0,'dismiss/Back returns across files');
      assert.equal(path(f),'c:\\hc30.hlp','source file restored');
      assert.equal(f.e.get_help_document_snapshot_count(),0,'one Back consumes one cross-file source');
      assert.deepEqual(retained(f).text,a.raw[0],'Back source body is from A');
      assert.equal(f.e.get_help_session_topic_index(),0);
      assert.equal(f.e.get_help_view_back_count(),2,'cross-file return restores source history');
      if(popup)assert.deepEqual(retained(f),before,'popup dismissal restores exact source roots');
      }else assert(f.e.get_help_popup_hwnd(),'owner Quit will retire a live external popup');
    }
    const valid=retained(f);assert.equal(f.next(),0,'foreign Quit rejected');assert.deepEqual(retained(f),valid);
    assert.equal(f.next(),1,'owner Quit');assert.equal(f.e.get_help_file_ptr(),0);
    assert.equal(f.e.get_help_document_snapshot_count(),0);assert.equal(f.e.get_help_window(),0);
    assert.equal(f.e.test_gdi_object_record(before.font),0,'source font released by owner Quit');
    assert.equal(f.e.test_gdi_object_record(valid.font),0,'active font released by owner Quit');
    assert.deepEqual({heap:liveHeap(f),objects:f.e.gdi_object_used()},cleanup.get(wide),'cross-file Quit has exact source-only resource footprint');
    console.log('PASS cross-document refusal',wide?'W':'A',popup?'popup':'primary',bad);
  }
}
module.exports={run,normal,external,link,target,path};
if(require.main===module)run(compileSrcWasm(undefined,{tailCalls:!process.argv.includes('--compat')}))
  .catch(e=>{console.error(e);process.exitCode=1;});
