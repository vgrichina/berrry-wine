'use strict';
const a=require('node:assert/strict'),{sameSourceManifest:match}=require('../tools/perf-compressed-projection.cjs');
const hash='a'.repeat(64),manifest=[{path:'host.js',sha256:hash},{path:'../capture/config.json',sha256:hash},{path:'lib/snapshot/session.js',sha256:hash}],sources=[{path:'/repo/runtime/host.js',sha256:hash},{path:'/repo/capture/config.json',sha256:hash},{path:'/repo/runtime/lib/snapshot/session.js',sha256:hash}];
a.equal(match(sources,manifest),true);a.equal(match(sources.map(v=>({...v,path:v.path.replace('/repo/','/other/')})),manifest),true);
for(const [label,edit] of [
 ['hash',x=>{x[1].sha256='b'.repeat(64)}],['wrong external directory',x=>{x[1].path='/wrong/capture/config.json'}],['suffix impostor',x=>{x[2].path='/other/runtime/lib/snapshot/session.js'}],['relative absolute-source claim',x=>{x[1].path='../capture/config.json'}],['nonstring path',x=>{x[1].path=null}],['missing host anchor',x=>{x[0].path='/repo/runtime/other.js'}]
]){const x=structuredClone(sources);edit(x);a.equal(match(x,manifest),false,label);}
a.equal(match(sources,manifest.slice(1)),false);a.equal(match(null,manifest),false);a.equal(match(sources,null),false);a.equal(match(sources,[...manifest].reverse()),false);
const nested=structuredClone(manifest);nested[1].path='../capture/./config.json';a.equal(match(sources,nested),true);nested[1].path='../../capture/config.json';a.equal(match(sources,nested),false);
console.log('14 source manifest path checks PASS');
