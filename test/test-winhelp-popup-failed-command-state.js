#!/usr/bin/env node
'use strict';
// Functional Win98 Help transaction policy, not Windows invalid-file parity.
// Authored wire data, public guest A/W and SendMessage, actual decoder/layout.
const assert=require('node:assert/strict');
const {compileSrcWasm}=require('./compile-src');
const {fixture,phraseDocument}=require('./test-winhelp-hc30-native');
const {retained,liveHeap}=require('./test-winhelp-failed-command-state');
const D=0x405000,owner=0x5151;
function target(f,hwnd,x=0){
  f.dv.setUint32(f.e.guest_to_wasm(D+16),hwnd,true);
  f.dv.setUint32(f.e.guest_to_wasm(D+20),((f.e.get_help_client_height()-10)<<16)|x,true);
}
function visible(f){
  const e=f.e,popup=e.get_help_popup_hwnd(),shadow=e.get_help_popup_shadow_hwnd();
  return {...retained(f),popup,shadow,width:e.get_help_popup_width(),height:e.get_help_popup_height(),
    popupOwner:e.wnd_get_owner(popup),shadowOwner:e.wnd_get_owner(shadow),
    popupStyle:e.wnd_get_style_export(popup),shadowStyle:e.wnd_get_style_export(shadow),
    objects:e.gdi_object_used()};
}
function primaryBytes(f,state){
  assert.deepEqual(Buffer.from(f.mem.subarray(state.get_help_view_topic_ptr,
    state.get_help_view_topic_ptr+state.get_help_view_topic_len)),state.text,'retained primary raw bytes');
  assert.deepEqual(Buffer.from(f.mem.subarray(state.get_help_view_run_ptr,
    state.get_help_view_run_ptr+state.get_help_view_run_count*40)),state.runs,'retained primary positioned runs');
  assert(f.e.test_gdi_object_record(state.font),'retained primary font remains allocated');
}
async function run(wasm){
  const cleanup=new Map();
  for(const wide of [false,true]){
    const f=await fixture(wasm,phraseDocument(null,false,true).bytes,wide,
      [[3,0,owner],[1,300,owner],['scroll',1],[2,0,owner]]);
    assert.equal(f.result,1);assert.equal(f.next(),1);target(f,f.e.get_help_window());
    assert.equal(f.next(),0);assert.equal(f.next(),1);
    cleanup.set(wide,{heap:liveHeap(f),objects:f.e.gdi_object_used()});
  }
  for(const wide of [false,true])for(const bad of ['phrase-index','truncated-code','expanded-length']){
    for(const finish of ['dismiss','navigate','quit']){
      const doc=phraseDocument(bad,false,true);
      // Earn primary history and scroll before opening a distinct valid popup.
      const calls=[[3,0,owner],[1,300,owner],['scroll',1],[8,100,owner],
        [1,0x7fffffff,owner],[0x7777,0,owner],[1,200,owner],[1,200,owner],
        [2,0,0x6161]];
      if(finish==='dismiss')calls.push(['escape'],['click'],[1,300,owner],[2,0,owner]);
      if(finish==='navigate')calls.push([1,100,owner],['click'],['click'],[2,0,owner]);
      if(finish==='quit')calls.push([2,0,owner]);
      const f=await fixture(wasm,doc.bytes,wide,calls),e=f.e;
      assert.equal(f.result,1);assert.equal(f.next(),1);
      target(f,e.get_help_window());assert.equal(f.next(),0);assert(e.get_help_scroll_y()>0);
      const primary=retained(f);assert.deepEqual(primary.text,doc.raw[2]);
      assert.equal(f.next(),1,'valid public popup');
      const before=visible(f),heap=liveHeap(f),events=f.windows.length;
      assert(before.popup&&before.shadow);assert.equal(before.get_help_session_mode,2);
      assert.equal(before.get_help_session_topic_ref,12);assert.deepEqual(before.text,doc.raw[0]);
      assert.equal(before.popupOwner,e.get_help_window());assert.equal(before.shadowOwner,e.get_help_window());
      assert.equal(before.popupStyle>>>0,0x90800000);assert.equal(before.shadowStyle>>>0,0x90000000);
      const failed=(status,error)=>{
        assert.equal(f.next(),0,'failed command returns FALSE with a live popup');
        assert.equal(e.get_help_dispatch_status(),status,'failed command diagnostic');
        assert.equal(e.get_help_last_error(),error,'decoder error is preserved');
        assert.deepEqual(visible(f),before,'failed command preserves exact visible popup and session');
        primaryBytes(f,primary);
        assert.equal(f.windows.length,events,'no popup destruction or replacement');
        assert.equal(liveHeap(f),heap,'all failed candidate allocations freed');
        assert.notEqual(e.test_help_view_font_height(0),0,'popup font remains live');
      };
      failed(4,0); // Unresolved numeric context never reaches decoding.
      failed(6,0); // Unsupported public command never publishes state.
      failed(5,13);failed(5,13); // Lazy topic rejection, including repeated refusal.
      failed(3,13); // Foreign Quit cannot retire either retained view.
      if(finish==='dismiss'){
        target(f,before.popup);assert.equal(f.next(),0,'public Escape dismisses popup');
        assert.equal(e.get_help_popup_hwnd(),0);assert.equal(e.get_help_popup_shadow_hwnd(),0);
        assert.deepEqual(retained(f),primary,'dismiss restores exact primary, scroll, fonts and history');
        target(f,e.get_help_window(),110);assert.equal(f.next(),0,'public Back after dismissal');
        assert.equal(e.get_help_session_topic_ref(),12);assert.equal(e.get_help_view_back_count(),0);
        assert.equal(f.next(),1,'valid command after dismissal');assert.equal(e.get_help_session_topic_index(),2);
      }else if(finish==='navigate'){
        assert.equal(f.next(),1,'valid primary replacement after failed candidates');
        assert.equal(e.get_help_popup_hwnd(),0);assert.equal(e.get_help_session_topic_ref(),12);
        assert.equal(e.get_help_view_back_count(),2,'history records retained primary, not popup');
        target(f,e.get_help_window(),110);assert.equal(f.next(),0);
        assert.equal(e.get_help_session_topic_index(),2);assert.equal(e.get_help_view_back_count(),1);
        const p=e.get_help_view_topic_ptr();assert.deepEqual(Buffer.from(f.mem.subarray(p,p+doc.raw[2].length)),doc.raw[2]);
        assert.equal(f.next(),0);assert.equal(e.get_help_session_topic_ref(),12);assert.equal(e.get_help_view_back_count(),0);
      }
      assert.equal(f.next(),1,'owner Quit retires both views');
      for(const k of ['get_help_popup_hwnd','get_help_popup_shadow_hwnd','get_help_file_ptr',
        'get_help_document_path_ptr','get_help_document_snapshot_count','get_help_window',
        'get_help_view_topic_ptr','get_help_view_font_count','get_help_view_bitmap_count',
        'get_help_view_back_count','get_help_session_owner'])assert.equal(e[k](),0,k);
      assert.equal(e.test_gdi_object_record(primary.font),0,'primary font released at Quit');
      assert.equal(e.test_gdi_object_record(before.font),0,'popup font released at Quit');
      assert.deepEqual({heap:liveHeap(f),objects:e.gdi_object_used()},cleanup.get(wide),
        'Quit leaves the same heap/GDI footprint as a primary-only lifetime');
      assert.equal(f.windows.filter(x=>x.name==='destroy_window'&&x.args[0]===before.popup).length,1,'popup freed once');
      assert.equal(f.windows.filter(x=>x.name==='destroy_window'&&x.args[0]===before.shadow).length,1,'shadow freed once');
      console.log('PASS live-popup failed-command',wide?'W':'A',bad,finish);
    }
  }
}
module.exports={run};
if(require.main===module)run(compileSrcWasm(undefined,{tailCalls:!process.argv.includes('--compat')}))
  .catch(e=>{console.error(e);process.exitCode=1;});
