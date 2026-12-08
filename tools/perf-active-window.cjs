'use strict';
// Explicit corpus window policy; the legacy 8..12s check remains the default.
const POLICY='active-100-presentations-v1';
function validate({guestMilliseconds,presentedFrames},policy){
  if(!Number.isSafeInteger(guestMilliseconds)||guestMilliseconds<=0||
    !Number.isSafeInteger(presentedFrames)||presentedFrames<=0)throw Error('invalid measured window');
  if(policy===undefined){
    if(guestMilliseconds<8000||guestMilliseconds>12000)throw Error('original 8..12 second window required');
  }else if(policy!==POLICY||presentedFrames<100)throw Error('ACTIVE window requires >=100 authentic presentations');
  return {policy:policy||'legacy-8..12-seconds',legacyDurationPassed:guestMilliseconds>=8000&&guestMilliseconds<=12000};
}
module.exports={POLICY,validate};
