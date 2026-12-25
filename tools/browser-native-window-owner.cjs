'use strict';

// X11 admission for an already active, isolated, caller-owned Chrome. This
// helper never activates windows. XTest delivery still requires DOM/guest proof.
const fs = require('node:fs');
const cp = require('node:child_process');
const assert = require('node:assert/strict');

function identity(pid, profile) {
  const dir = '/proc/' + pid;
  const stat = fs.readFileSync(dir + '/stat', 'utf8');
  const fields = stat.slice(stat.lastIndexOf(')') + 2).trim().split(/\s+/);
  const args = fs.readFileSync(dir + '/cmdline', 'utf8').split('\0').filter(Boolean);
  return {pid, parent: +fields[1], start: fields[19], uid: fs.statSync(dir).uid,
    exe: fs.readlinkSync(dir + '/exe'), profile, args, state: fields[0]};
}
const xid = s => /^0x[0-9a-f]+$/i.test(s) ? String(parseInt(s, 16)) : /^\d+$/.test(s) ? String(Number(s)) : null;
function command(file, args) {
  const r = cp.spawnSync(file, args, {encoding: 'utf8', timeout: 3000, maxBuffer: 2 << 20});
  return {file, args, status: r.status, signal: r.signal, stdout: r.stdout || '',
    stderr: r.stderr || '', error: r.error ? String(r.error) : null};
}
function parseWindow(id, info, props) {
  const text = info.stdout, p = props.stdout;
  const num = name => { const m = text.match(new RegExp('^\\s*' + name + ':\\s*(-?\\d+)', 'm')); return m ? +m[1] : null; };
  const propId = name => {const m = p.match(new RegExp('^' + name + '.*?window id # (0x[0-9a-f]+)', 'mi')); return m ? xid(m[1]) : null;};
  const pidLine = p.split('\n').find(s => s.startsWith('_NET_WM_PID('));
  const pid = pidLine?.match(/=\s*(\d+)\s*$/);
  const parent = text.match(/Parent window id:\s*(0x[0-9a-f]+)/i);
  const root = text.match(/Root window id:\s*(0x[0-9a-f]+)/i);
  return {id, parent: parent ? xid(parent[1]) : null, root: root ? xid(root[1]) : null,
    pid: pid ? +pid[1] : null, malformedPID: !!pidLine && !pid,
    viewable: /Map State:\s*IsViewable/.test(text),
    geometry: {x:num('Absolute upper-left X'), y:num('Absolute upper-left Y'), width:num('Width'), height:num('Height')},
    transientFor: propId('WM_TRANSIENT_FOR'), leader: propId('WM_CLIENT_LEADER'),
    wmClass: p.split('\n').find(s=>s.startsWith('WM_CLASS(')) || null,
    type: p.split('\n').find(s=>s.startsWith('_NET_WM_WINDOW_TYPE(')) || null};
}

function collect(expected, {run = command, readIdentity = identity} = {}) {
  const raw = [], errors = [];
  const call = (file, args, emptySearch = false) => {
    let r;
    try { r = run(file, args); } catch (e) { r = {file,args,status:null,error:String(e),stdout:'',stderr:''}; }
    raw.push(r);
    if (r.error || r.signal || (r.status !== 0 && !(emptySearch && r.status === 1 && !r.stdout.trim() && !r.stderr.trim()))) errors.push({file,args,error:r.error,status:r.status});
    return r;
  };
  let processIdentity;
  try { processIdentity = readIdentity(expected.pid, expected.profile); }
  catch(e) { errors.push({process:String(e)}); }
  const search = call('xdotool', ['search','--onlyvisible','--pid',String(expected.pid)], true);
  const matches = search.stdout.trim().split(/\s+/).filter(Boolean).map(xid);
  const active = xid(call('xdotool',['getactivewindow']).stdout.trim());
  const focus = xid(call('xdotool',['getwindowfocus','-f']).stdout.trim());
  const tree = call('xwininfo',['-root','-tree']);
  const root = xid(tree.stdout.match(/Window id:\s*(0x[0-9a-f]+)/i)?.[1] || '');
  // Keep the entire root tree, plus detailed process/property/geometry rows
  // for every actual window, including WM frames and focus-only descendants.
  const ids = [...new Set([root,...[...tree.stdout.matchAll(/^\s*(0x[0-9a-f]+)\s/gmi)].map(m=>xid(m[1])),...matches,active,focus].filter(Boolean))];
  const windows = [];
  for (let i=0; i<ids.length; i++) {
    if (ids.length > 512) { errors.push({error:'window census exceeds bound'}); break; }
    const id = ids[i], info = call('xwininfo',['-id',id,'-stats','-tree']);
    const props = call('xprop',['-id',id,'_NET_WM_PID','WM_CLASS','WM_CLIENT_LEADER','WM_TRANSIENT_FOR','_NET_WM_WINDOW_TYPE']);
    const w = parseWindow(id, info, props); windows.push(w);
    for (const p of [w.parent,w.root]) if(p && p !== '0' && !ids.includes(p)) ids.push(p);
  }
  let identityAfter;
  try { identityAfter = readIdentity(expected.pid, expected.profile); }
  catch(e) { errors.push({processAfter:String(e)}); }
  const processes=[];
  for(const pid of new Set(windows.map(w=>w.pid).filter(Number.isSafeInteger))) {
    try { processes.push(readIdentity(pid,pid===expected.pid?expected.profile:null)); }
    catch(e) { errors.push({pid,processCensus:String(e)}); }
  }
  return {at:new Date().toISOString(), expected, processIdentity, identityAfter, processes, root, matches, active, focus, windows, errors, raw};
}

function select(c) {
  assert.equal(c.errors.length,0,'complete error-free census required');
  const e=c.expected;
  assert(Number.isSafeInteger(e.pid)&&e.pid>1&&Number.isSafeInteger(e.uid)&&typeof e.start==='string'&&/^\d+$/.test(e.start));
  assert(typeof e.profile==='string'&&e.profile.startsWith('/')&&typeof e.exe==='string'&&e.exe.startsWith('/'));
  for(const p of [c.processIdentity,c.identityAfter]) {
    for(const k of ['pid','start','uid','exe','profile']) assert.equal(p?.[k],e[k],'Chrome '+k+' mismatch');
    assert(['R','S','D','I'].includes(p.state),'Chrome must be live and unstopped');
    assert.deepEqual(p.args.filter(s=>s.startsWith('--user-data-dir')),['--user-data-dir='+e.profile],'exact Chrome profile argument');
    assert(!p.args.some(s=>s.startsWith('--type=')),'browser process required');
  }
  for(const k of ['pid','parent','start','uid','exe','profile','args'])
    assert.deepEqual(c.processIdentity[k],c.identityAfter[k],'Chrome identity changed during census: '+k);
  assert(c.root&&c.root!=='0'&&c.active&&c.focus,'root/active/focus identities required');
  const map=new Map(c.windows.map(w=>[w.id,w]));
  assert.equal(map.size,c.windows.length,'duplicate window rows');
  function chain(id) {
    const out=[],seen=new Set();
    while(id!==c.root) {
      assert(id&&id!=='0'&&!seen.has(id),'unknown or cyclic topology');seen.add(id);
      const w=map.get(id);assert(w&&w.root===c.root&&!w.malformedPID,'incomplete topology');
      out.push(w);id=w.parent;
    }
    return out;
  }
  assert(c.matches.length&&c.matches.every(Boolean),'no visible owned window');
  assert.equal(new Set(c.matches).size,c.matches.length,'duplicate search result');
  const normal='_NET_WM_WINDOW_TYPE(ATOM) = _NET_WM_WINDOW_TYPE_NORMAL';
  const notification='_NET_WM_WINDOW_TYPE(ATOM) = _NET_WM_WINDOW_TYPE_NOTIFICATION';
  const focusPath=chain(c.focus), tops=new Set(), nonTargets=[];
  for(const id of c.matches) {
    const path=chain(id), w=path[0];
    assert.equal(w.pid,e.pid,'search PID mismatch');assert(w.viewable,'search result unviewable');
    const owned=path.filter(w=>w.pid===e.pid);
    const top=owned[owned.length-1];
    for(const w of path) assert(w.pid===null||w.pid===e.pid,'foreign process in ancestry');
    // A typed root notification is a separately evidenced non-target role,
    // never a guessed child or a reason to choose the active search result.
    // Unknown roles, combined types, notification descendants, focus and
    // activation are deliberately not admitted by this narrow exception.
    if(w.type===notification) {
      assert.equal(w.parent,c.root,'notification must be an independent root child');
      assert.equal(top.id,w.id,'notification owner topology');
      assert(w.id!==c.active&&!focusPath.some(f=>f.id===w.id),'notification is active or focused');
      assert(Object.values(w.geometry).every(Number.isFinite)&&w.geometry.width>0&&w.geometry.height>0,'notification geometry');
      nonTargets.push({id:w.id,role:'notification',geometry:w.geometry});
      continue;
    }
    assert.equal(top.type,normal,'owned application top-level must have explicit NORMAL role');
    tops.add(top.id);
  }
  assert.equal(tops.size,1,'ambiguous independent top-level candidates');
  const target=[...tops][0], w=map.get(target);
  assert.equal(c.active,target,'owned application top-level must already be active');
  assert(w.viewable&&Object.values(w.geometry).every(Number.isFinite)&&w.geometry.width>0&&w.geometry.height>0,'live viewable target geometry');
  const index=focusPath.findIndex(w=>w.id===target);
  assert(index>=0,'unowned focus');
  for(const w of focusPath.slice(0,index+1)) {
    assert(w.viewable,'unviewable focus ancestry');
    assert(w.pid===null||w.pid===e.pid,'foreign focus owner');
  }
  return {target,focus:c.focus,focusAncestry:focusPath.map(w=>w.id),
    ownershipPath:focusPath.map(({id,parent,root,pid,type,wmClass})=>({id,parent,root,pid,type,wmClass})),
    geometry:w.geometry,matches:c.matches,nonTargets};
}

function create({expected,save,run=command,readIdentity=identity}) {
  assert.equal(typeof save,'function','raw evidence sink required');
  expected=JSON.parse(JSON.stringify(expected));
  function census(phase) {
    const c=collect(expected,{run,readIdentity});
    save({phase,census:c}); // Deliberately before every admission assertion.
    return {c,selected:select(c)};
  }
  function act(file,args) {
    const first=census('before'), last=census('immediate-before');
    // Every census independently rejects unknown/ambiguous candidates. A
    // proven non-target notification may naturally appear/disappear; it is
    // not part of the target's stable delivery identity.
    const delivery = s => ({target:s.target,focus:s.focus,focusAncestry:s.focusAncestry,
      ownershipPath:s.ownershipPath,geometry:s.geometry});
    assert.deepEqual(delivery(last.selected),delivery(first.selected),'focus/topology changed before input');
    let r;
    try { r=run(file,args); }
    catch(e) { r={file,args,status:null,error:String(e)}; }
    save({phase:'command',result:r});
    assert(!r.error&&!r.signal&&r.status===0,'native command failed');
    const after=census('after');
    assert.deepEqual(delivery(after.selected),delivery(last.selected),'focus/target changed during input');
    return {before:last.selected,command:r,after:after.selected};
  }
  return {census,move(dx,dy) {
    assert([dx,dy].every(n=>Number.isInteger(n)&&Math.abs(n)<=300),'bounded relative move');
    return act('xdotool',['mousemove_relative','--',String(dx),String(dy)]);
  },key(key) {
    assert(['Escape','Return','Tab','Up','Down','Left','Right','w','a','s','d','space'].includes(key),'supported key');
    return act('xdotool',['key','--clearmodifiers',key]);
  }};
}
module.exports={identity,command,parseWindow,collect,select,create};
