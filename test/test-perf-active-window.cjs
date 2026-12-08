'use strict';
const a=require('node:assert/strict'),P=require('../tools/perf-active-window.cjs');
a.throws(()=>P.validate({guestMilliseconds:136722873,presentedFrames:137}),/8..12/);
a.deepEqual(P.validate({guestMilliseconds:136722873,presentedFrames:137},P.POLICY),{policy:P.POLICY,legacyDurationPassed:false});
for(const presentedFrames of [0,1,99,NaN])a.throws(()=>P.validate({guestMilliseconds:136722873,presentedFrames},P.POLICY));
for(const guestMilliseconds of [0,-1,NaN,Infinity,1.5])a.throws(()=>P.validate({guestMilliseconds,presentedFrames:137},P.POLICY));
a.throws(()=>P.validate({guestMilliseconds:10000,presentedFrames:137},'unknown'));
a.equal(P.validate({guestMilliseconds:10000,presentedFrames:1}).legacyDurationPassed,true);
console.log('ACTIVE policy: explicit opt-in, authentic count, exact duration and unchanged default checks pass');
