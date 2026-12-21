#!/usr/bin/env node
'use strict';
// Functional emulator contract: real public A/W guest calls, authored HC30
// data, actual typed decoder/layout, navigation and ownership. No game assets.
const assert=require('node:assert/strict');
const {compileSrcWasm}=require('./compile-src');
const {fixture,phraseDocument}=require('./test-winhelp-hc30-native');
const D=0x405000,owner=0x5151;
const fields=['get_help_file_ptr','get_help_file_size','get_help_document_path_ptr',
  'get_help_document_path_len','get_help_document_snapshot_count','get_help_session_owner',
  'get_help_session_topic_ref','get_help_session_topic_index','get_help_session_mode',
  'get_help_session_keyword_index','get_help_session_contents_override',
  'get_help_active_window_index','get_help_window','get_help_view_topic_index',
  'get_help_view_topic_ptr','get_help_view_topic_len','get_help_view_back_count',
  'get_help_view_run_ptr','get_help_view_run_count','get_help_view_extent_height',
  'get_help_view_layout_width','get_help_scroll_y','get_help_view_font_count',
  'get_help_view_font_hdc','get_help_view_bitmap_count'];
function retained(f){
  const state=Object.fromEntries(fields.map(k=>[k,f.e[k]() ]));
  state.font=f.e.get_help_view_font_handle(0);
  state.fontHeight=f.e.test_help_view_font_height(0);
  const p=f.e.get_help_view_topic_ptr(),n=f.e.get_help_view_topic_len();
  state.text=Buffer.from(f.mem.subarray(p,p+n));
  const r=f.e.get_help_view_run_ptr();
  // Ten 32-bit fields per retained HELP_LAYOUT_RUN_SIZE record.
  state.runs=Buffer.from(f.mem.subarray(r,r+f.e.get_help_view_run_count()*40));
  return state;
}
function liveHeap(f){
  let free=0,p=f.e.get_free_list();const seen=new Set();
  while(p){assert(!seen.has(p),'acyclic free list');seen.add(p);assert(seen.size<10000);
    free+=f.get(p);p=f.get(p+4);}
  return f.e.get_heap_ptr()-free;
}
async function run(wasm){
  for(const wide of [false,true])for(const bad of ['phrase-index','truncated-code','expanded-length']){
    const doc=phraseDocument(bad,false,true);
    const f=await fixture(wasm,doc.bytes,wide,[[3,0,owner],[1,300,owner],['scroll',1],
      [1,200,owner],[5,200,owner],[3,0,owner],[11,0,owner],['click'],
      ['click'],[1,300,owner],[2,0,0x6161],[2,0,owner]]);
    assert.equal(f.result,1);assert.equal(f.next(),1,'valid third topic');
    assert.equal(f.e.get_help_view_topic_index(),2);assert.equal(f.e.get_help_view_back_count(),1);
    assert.equal(f.e.get_help_session_topic_ref(),doc.positions[4]);assert.equal(f.e.get_help_session_topic_index(),2);
    f.dv.setUint32(f.e.guest_to_wasm(D+16),f.e.get_help_window(),true);
    assert.equal(f.next(),0,'public SendMessage scroll');assert(f.e.get_help_scroll_y()>0,'nonzero retained scroll');
    let before=retained(f);const heap=liveHeap(f);
    assert.deepEqual(before.text,doc.raw[2],'independently authored valid third body');
    const rejected=()=>{
      assert.equal(f.next(),0,'rejected public command returns FALSE');
      assert.equal(f.e.get_help_last_error(),13,'actual topic decoder diagnostic');
      assert.equal(f.e.get_help_dispatch_status(),5,'dispatcher reports BAD_DATA');
      assert.deepEqual(retained(f),before,'failed replacement preserves typed view, cursor, scroll, history and owner');
      assert.equal(liveHeap(f),heap,'all candidate allocations returned to heap');
      assert.notEqual(f.e.test_help_view_font_height(0),0,'old font remains usable');
    };
    rejected();
    assert.equal(f.next(),1,'SETCONTENTS accepts a resolved reference');
    assert.equal(f.e.get_help_session_contents_override(),doc.positions[2]);before=retained(f);
    rejected();rejected();
    f.dv.setUint32(f.e.guest_to_wasm(D+16),f.e.get_help_window(),true);
    f.dv.setUint32(f.e.guest_to_wasm(D+20),((f.e.get_help_client_height()-10)<<16)|20,true);
    rejected(); // Actual UI Contents uses the same candidate commit.
    f.dv.setUint32(f.e.guest_to_wasm(D+20),((f.e.get_help_client_height()-10)<<16)|110,true);
    assert.equal(f.next(),0,'public SendMessage Back');
    assert.equal(f.e.get_help_session_topic_ref(),12);assert.equal(f.e.get_help_view_back_count(),0);
    const p=f.e.get_help_view_topic_ptr();
    assert.deepEqual(Buffer.from(f.mem.subarray(p,p+doc.raw[0].length)),doc.raw[0],'Back reaches original valid topic');
    assert.equal(f.next(),1,'next valid context still works');
    assert.equal(f.e.get_help_view_topic_index(),2);assert.equal(f.e.get_help_view_back_count(),1);
    assert.equal(f.e.get_help_session_topic_ref(),doc.positions[4]);
    const valid=retained(f);assert.equal(f.next(),0,'foreign Quit rejected');assert.deepEqual(retained(f),valid);
    assert.equal(f.next(),1,'owner Quit');
    for(const k of ['get_help_file_ptr','get_help_window','get_help_view_topic_ptr',
      'get_help_view_font_count','get_help_view_bitmap_count','get_help_view_back_count','get_help_session_owner'])assert.equal(f.e[k](),0,k);
    console.log('PASS failed-command transaction',wide?'W':'A',bad);
  }
  for(const wide of [false,true]){
    const doc=phraseDocument('phrase-index',false,true,{keywords:true});
    const f=await fixture(wasm,doc.bytes,wide,[[3,0,owner],[1,300,owner],
      [0x101,D+0x800,owner],[0x101,D+0x840,owner],['click'],[2,0,owner]]);
    for(const [offset,key] of [[0x800,'Broken'],[0x840,'Valid']])
      f.mem.set(Buffer.from(key+'\0',wide?'utf16le':'latin1'),f.e.guest_to_wasm(D+offset));
    assert.equal(f.result,1);assert.equal(f.next(),1);
    const state=retained(f),heap=liveHeap(f);
    assert.equal(f.next(),0,'public HELP_KEY rejects prepared topic failure');
    assert.equal(f.e.get_help_last_error(),13);assert.deepEqual(retained(f),state);assert.equal(liveHeap(f),heap);
    assert.equal(f.next(),1,'valid HELP_KEY after error');assert.equal(f.e.get_help_view_topic_index(),2);
    f.dv.setUint32(f.e.guest_to_wasm(D+16),f.e.get_help_window(),true);
    f.dv.setUint32(f.e.guest_to_wasm(D+20),((f.e.get_help_client_height()-10)<<16)|110,true);
    assert.equal(f.next(),0);assert.equal(f.e.get_help_session_topic_ref(),12);assert.equal(f.e.get_help_view_back_count(),0);
    assert.equal(f.next(),1);assert.equal(f.e.get_help_file_ptr(),0);assert.equal(f.e.get_help_view_font_count(),0);
    const initial=await fixture(wasm,phraseDocument('phrase-index',false,true,{contentsIndex:1}).bytes,
      wide,[[3,0,owner],[2,0,owner]]);
    assert.equal(initial.result,0,'initial candidate refusal is FALSE');assert.equal(initial.e.get_help_last_error(),13);
    assert.equal(initial.e.get_help_session_topic_ref(),-1);assert.equal(initial.e.get_help_session_owner(),0);
    assert.equal(initial.e.get_help_window(),0);assert.equal(initial.e.get_help_view_topic_ptr(),0);
    assert.equal(initial.next(),1);assert.equal(initial.e.get_help_file_ptr(),0);
    const popup=await fixture(wasm,phraseDocument(null,false,true).bytes,wide,
      [[3,0,owner],[8,300,owner],[2,0,owner]]);
    assert.equal(popup.result,1);const primary=retained(popup);
    assert.equal(popup.next(),1,'valid popup neighbor');assert(popup.e.get_help_popup_hwnd());
    assert.equal(popup.e.test_help_popup_message(0x10,0,0),0,'ordinary popup close');
    assert.deepEqual(retained(popup),primary,'popup restores exact primary transaction');
    assert.equal(popup.next(),1);assert.equal(popup.e.get_help_popup_hwnd(),0);
    assert.equal(popup.e.get_help_view_topic_ptr(),0);assert.equal(popup.e.get_help_view_font_count(),0);
    console.log('PASS public keyword and initial-candidate failure',wide?'W':'A');
  }
}
module.exports={run,retained,liveHeap};
if(require.main===module)run(compileSrcWasm(undefined,{tailCalls:!process.argv.includes('--compat')}))
  .catch(e=>{console.error(e);process.exitCode=1;});
