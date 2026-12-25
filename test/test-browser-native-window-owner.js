'use strict';
const a=require('node:assert/strict');
const h=require('../tools/browser-native-window-owner.cjs');
const expected={pid:123,start:'98765',uid:1000,exe:'/opt/google/chrome/chrome',profile:'/tmp/owned-profile'};
const proc={...expected,args:['/opt/google/chrome/chrome','--user-data-dir='+expected.profile],state:'S'};
const win=(id,parent,pid=123)=>({id,parent,root:'1',pid,malformedPID:false,viewable:true,geometry:{x:10,y:20,width:800,height:600},transientFor:null,leader:null,wmClass:'Chrome',type:'_NET_WM_WINDOW_TYPE(ATOM) = _NET_WM_WINDOW_TYPE_NORMAL'});
function base(){return structuredClone({expected,processIdentity:{...proc,args:[...proc.args]},identityAfter:{...proc,args:[...proc.args]},root:'1',matches:['10'],active:'10',focus:'10',windows:[win('10','2'),win('2','1',null)],errors:[],raw:[]});}
let count=0;
function test(name,fn){fn();count++;console.log('PASS '+name);}
test('real proc identity preserves PID/start/UID/executable/argv',()=>{const p=h.identity(process.pid,'/unused');a.equal(p.pid,process.pid);a.equal(p.uid,process.getuid());a.equal(p.exe,require('fs').readlinkSync('/proc/self/exe'));a.match(p.start,/^\d+$/);a.equal(p.parent,process.ppid);a(p.args.some(s=>require('path').resolve(s)===__filename));});
test('one active/focused owned top-level',()=>a.equal(h.select(base()).target,'10'));
test('live S to R and R to S transitions preserve stable identity',()=>{for(const [before,after]of [['S','R'],['R','S']]){const c=base();c.processIdentity.state=before;c.identityAfter.state=after;a.equal(h.select(c).target,'10');}});
test('multiple owned X descendants collapse to proven common top-level',()=>{const c=base();c.windows.push(win('11','10'));c.matches.push('11');c.focus='11';a.equal(h.select(c).target,'10');});
test('focus descendant may inherit ownership through actual parent chain',()=>{const c=base();c.windows.push(win('11','10',null),win('12','11',null));c.focus='12';a.deepEqual(h.select(c).focusAncestry,['12','11','10','2']);});
function notice(c){const w=win('20','1');w.type='_NET_WM_WINDOW_TYPE(ATOM) = _NET_WM_WINDOW_TYPE_NOTIFICATION';w.wmClass=null;c.windows.push(w);c.matches.unshift('20');return w;}
test('typed owned inactive root notification plus unique NORMAL target',()=>{const c=base();notice(c);const s=h.select(c);a.equal(s.target,'10');a.equal(s.nonTargets[0].id,'20');});
const noticeNegatives={
  'second NORMAL remains ambiguous':(c,w)=>w.type='_NET_WM_WINDOW_TYPE(ATOM) = _NET_WM_WINDOW_TYPE_NORMAL',
  'unknown independent role':(c,w)=>w.type=null,
  'combined notification type':(c,w)=>w.type+=', _NET_WM_WINDOW_TYPE_NORMAL',
  'foreign notification PID':(c,w)=>w.pid=456,
  'active notification':c=>c.active='20',
  'focused notification':c=>c.focus='20',
  'focused descendant of notification':c=>{c.windows.push(win('21','20',null));c.focus='21';},
  'unviewable notification':(c,w)=>w.viewable=false,
  'unknown notification parent':(c,w)=>w.parent='99',
  'notification beneath target is outside root-role exception':(c,w)=>w.parent='10',
  'notification missing geometry':(c,w)=>w.geometry.x=null,
  'notification cannot be the only candidate':c=>c.matches=['20'],
  'missing NORMAL target type':c=>c.windows[0].type=null,
};
for(const [name,edit]of Object.entries(noticeNegatives))test(name,()=>{const c=base(),w=notice(c);edit(c,w);a.throws(()=>h.select(c));});
const negatives={
  'zero results':c=>c.matches=[],
  'two independent browser top-levels':c=>{c.windows.push(win('20','1'));c.matches.push('20');},
  'transient relation alone does not disambiguate independent top-level':c=>{const w=win('20','1');w.transientFor='10';c.windows.push(w);c.matches.push('20');},
  'client leader alone does not establish descendant':c=>{const w=win('20','1');w.leader='10';c.windows.push(w);c.matches.push('20');},
  'search wrong PID':c=>c.windows[0].pid=456,
  'foreign PID ancestor':c=>c.windows[1].pid=456,
  'wrong process PID':c=>c.processIdentity.pid=456,
  'wrong UID':c=>c.processIdentity.uid=1001,
  'wrong process start':c=>c.processIdentity.start='98766',
  'wrong executable':c=>c.processIdentity.exe='/foreign',
  'wrong profile':c=>c.processIdentity.args=['chrome','--user-data-dir=/tmp/owned-profile-extra'],
  'profile substring is insufficient':c=>c.processIdentity.args=['chrome','--foreign='+expected.profile],
  'duplicate profile argument':c=>c.processIdentity.args.push('--user-data-dir='+expected.profile),
  'Chrome renderer is not browser':c=>c.processIdentity.args.push('--type=renderer'),
  'stale zombie':c=>c.processIdentity.state='Z',
  'post-census zombie':c=>c.identityAfter.state='Z',
  'unknown process state':c=>delete c.identityAfter.state,
  'stopped process':c=>c.identityAfter.state='T',
  'identity changed while collecting':c=>c.identityAfter.start='98766',
  'window query error':c=>c.errors.push({error:'BadWindow'}),
  'unviewable target':c=>c.windows[0].viewable=false,
  'zero geometry':c=>c.windows[0].geometry.width=0,
  'missing geometry':c=>c.windows[0].geometry.x=null,
  'unknown parent':c=>c.windows[0].parent='99',
  'cyclic parent':c=>c.windows[0].parent='10',
  'wrong root':c=>c.windows[0].root='99',
  'missing focus':c=>c.focus=null,
  'unknown focus':c=>c.focus='99',
  'independent unowned focus':c=>{c.windows.push(win('30','1',null));c.focus='30';},
  'foreign focus descendant':c=>{c.windows.push(win('11','10',456));c.focus='11';},
  'unviewable focus descendant':c=>{const w=win('11','10',null);w.viewable=false;c.windows.push(w);c.focus='11';},
  'active descendant cannot replace top-level identity':c=>{c.windows.push(win('11','10'));c.active='11';},
  'inactive owned target':c=>c.active='30',
  'malformed PID property':c=>c.windows[0].malformedPID=true,
  'duplicate result':c=>c.matches.push('10'),
};
for(const [name,edit]of Object.entries(negatives))test(name,()=>{const c=base();edit(c);a.throws(()=>h.select(c));});
// Exercise the actual parser and collector, with self-contained X11 replies.
function adapter({matches=['10'],focuses=['10'],error=false,identityError=false,notifications=[],extraType='NOTIFICATION'}={}) {
  let round=-1,actions=0;
  const rows=[];
  const run=(file,args)=>{
    const r={file,args,status:0,signal:null,error:null,stdout:'',stderr:''};
    if(file==='xdotool')switch(args[0]){
      case 'search':round++;r.stdout=[...matches,...(notifications[Math.min(round,notifications.length-1)]?['20']:[])].join('\n');r.status=matches.length?0:1;break;
      case 'getactivewindow':r.stdout='10';break;
      case 'getwindowfocus':r.stdout=focuses[Math.min(round,focuses.length-1)];break;
      case 'mousemove_relative':actions++;break;
      case 'key':actions++;break;
      default:throw Error('unexpected command');
    }else if(file==='xprop'){
      const id=args[1];r.stdout=id==='20'?`_NET_WM_PID(CARDINAL) = 123\n_NET_WM_WINDOW_TYPE(ATOM) = _NET_WM_WINDOW_TYPE_${extraType}\n`:id==='10'?'_NET_WM_PID(CARDINAL) = 123\nWM_CLASS(STRING) = "chromium", "Chromium"\n_NET_WM_WINDOW_TYPE(ATOM) = _NET_WM_WINDOW_TYPE_NORMAL\n':'_NET_WM_PID:  not found.\n';
    }else if(file==='xwininfo'){
      if(args[0]==='-root')r.stdout='xwininfo: Window id: 0x1 (root)\n  0x2 (frame)\n    0xa (Chrome)\n      0xb (focus)\n'+(notifications[Math.min(round,notifications.length-1)]?'  0x14 (notification)\n':'');
      else {const id=args[1],parent=({1:'0',2:'1',10:'2',11:'a',20:'1'})[id];
        r.stdout=`xwininfo: Window id: 0x${(+id).toString(16)}\n Root window id: 0x1\n Parent window id: 0x${parent}\n Map State: IsViewable\n Absolute upper-left X: 10\n Absolute upper-left Y: 20\n Width: 800\n Height: 600\n`;
        if(error&&id==='10'){r.status=1;r.stderr='BadWindow';}
      }
    }else throw Error('unexpected binary');
    rows.push(r);return r;
  };
  return {run,readIdentity:()=>{if(identityError)throw Error('ENOENT');return structuredClone(proc);},actions:()=>actions,rows};
}
test('actual collector stores complete root/process/focus/geometry raw census before assertions',()=>{
  const x=adapter(),saved=[],o=h.create({expected,save:r=>saved.push(r),...x});
  const v=o.move(4,-3);a.equal(v.before.target,'10');a.equal(x.actions(),1);
  a.deepEqual(saved.map(r=>r.phase),['before','immediate-before','command','after']);
  a.equal(saved[0].census.windows.length,4);a(saved[0].census.raw.some(r=>r.args.includes('-root')));
});
for(const [name,opts]of Object.entries({'zero':{matches:[]},'query-error':{error:true},'stale-process':{identityError:true},'focus-change-before':{focuses:['10','11']},'unowned-focus':{focuses:['2']}}))
  test('persist '+name+' before rejecting without native move',()=>{const x=adapter(opts),saved=[],o=h.create({expected,save:r=>saved.push(r),...x});a.throws(()=>o.move(1,1));a(saved.length>0);a(saved[0].census.raw.length>0);a.equal(x.actions(),0);});
test('focus change during delivery saved then fails closed without repeating',()=>{const x=adapter({focuses:['10','10','11']}),saved=[],o=h.create({expected,save:r=>saved.push(r),...x});a.throws(()=>o.move(1,1));a.equal(x.actions(),1);a.equal(saved.at(-1).census.focus,'11');});
for(const notifications of [[true,false,false],[false,true,false],[true,true,false]])test('known notification lifetime is independent of stable target '+notifications,()=>{const x=adapter({notifications}),saved=[];h.create({expected,...x,save:r=>saved.push(r)}).move(1,1);a.equal(x.actions(),1);a(saved.filter(r=>r.census).every(r=>r.census.raw.length));});
test('new independent NORMAL candidate still prevents delivery',()=>{const x=adapter({notifications:[false,true],extraType:'NORMAL'}),saved=[];a.throws(()=>h.create({expected,...x,save:r=>saved.push(r)}).move(1,1));a.equal(x.actions(),0);});
test('native key uses the same ownership gate',()=>{const x=adapter(),saved=[];h.create({expected,save:r=>saved.push(r),...x}).key('Escape');a.equal(x.actions(),1);a.equal(saved[2].result.args[0],'key');});
test('raw sink failure prevents action',()=>{const x=adapter();a.throws(()=>h.create({expected,...x,save(){throw Error('disk write');}}).move(1,1));a.equal(x.actions(),0);});
test('thrown native command error is persisted without a second attempt',()=>{const x=adapter(),saved=[],run=(file,args)=>{if(args[0]==='mousemove_relative')throw Error('native spawn error');return x.run(file,args);};a.throws(()=>h.create({expected,...x,run,save:r=>saved.push(r)}).move(1,1));a.equal(saved.at(-1).phase,'command');a.match(saved.at(-1).result.error,/native spawn error/);});
test('bounded moves and allowed keys only',()=>{const x=adapter(),o=h.create({expected,...x,save(){}});for(const v of [[301,0],[0,NaN],[1.5,0]])a.throws(()=>o.move(...v));a.throws(()=>o.key('F99'));a.equal(x.actions(),0);});
console.log(`PASS ${count} self-contained native window ownership controls`);
