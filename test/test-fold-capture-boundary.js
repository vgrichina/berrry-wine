'use strict';
// Regression for an original recorder retaining an old cooperative instance
// after its guest thread acquires a replacement. No retained run dependencies.
const assert=require('node:assert/strict');
const {nativeBoundary}=require('../tools/fold-capture.cjs');
const work=[
 {instance:0,guestTid:1,presents:4482},
 {instance:1,guestTid:2,presents:0},
 {instance:2,guestTid:3,presents:0},
 {instance:3,guestTid:3,presents:0},
];
const before=structuredClone(work),prefix='[replay-boundary] ';
const initial=nativeBoundary({batch:29400,guestMilliseconds:1374503731,work});
assert(initial.startsWith(prefix)&&initial.endsWith('\n'));
const a=JSON.parse(initial.slice(prefix.length));
assert.deepEqual(Object.values(a.presentation.rows).map(row=>row.frameEnds),[4482,0,0,0]);
assert.equal(a.presentation.guestMs,a.guestMilliseconds);
assert.equal(a.batch,29400);
assert.deepEqual(work,before,'observation does not alter source endpoint rows');
const next=structuredClone(work);next[0].presents+=2;
const b=JSON.parse(nativeBoundary({batch:29405,guestMilliseconds:1375145545,work:next}).slice(prefix.length));
assert.equal(Object.values(b.presentation.rows).reduce((sum,row,i)=>sum+row.frameEnds-Object.values(a.presentation.rows)[i].frameEnds,0),2);
assert.equal(b.guestMilliseconds-a.guestMilliseconds,641814);
for(const bad of [[],[work[1]],work.slice().reverse(),[work[0],,work[2]],
 [{instance:0,presents:-1}],[{instance:0,presents:2**32}]])
 assert.throws(()=>nativeBoundary({batch:29400,guestMilliseconds:1,work:bad}));
for(const guestMilliseconds of [-1,NaN,Infinity,0.5])
 assert.throws(()=>nativeBoundary({batch:1,guestMilliseconds,work}));
assert.throws(()=>nativeBoundary({batch:-1,guestMilliseconds:1,work}));
const tiers=require('../tools/test-tiers.js');
assert(tiers.discoverTests().includes('test/test-fold-capture-boundary.js'));
assert.equal(tiers.classifyTest('test/test-fold-capture-boundary.js'),'unit');
console.log('PASS original native presentation boundaries retain all four recorder instances, including retired duplicate guest TID; exact work, purity and refusal checks');
