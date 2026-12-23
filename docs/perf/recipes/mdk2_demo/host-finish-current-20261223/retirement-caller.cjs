'use strict';
// Host state must precede any optional read of a live guest. After final Yes,
// finalOnly permanently suppresses guest observations, including during promos.
function retiredOrRetiring(s) {
 return s.stopped === true || s.runtimeRetired === true || s.memoryReleased === true || s.settings?.mainWorker === false;
}
function readyToFinish(s) {
 return s.stopped === true && s.running === false && s.exitCode === 0 &&
  s.runtimeRetired === true && s.renderRetired === true && s.memoryReleased === true &&
  s.forcedRetirement === false && s.settings?.mainWorker === false &&
  Array.isArray(s.attachedWorkers) && s.attachedWorkers.length === 0 &&
  !s.retirementError && !s.pinned;
}
async function observe({host,guest,kind,finalOnly=false}) {
 const state=await host();
 if(finalOnly || retiredOrRetiring(state)) return {hostOnly:true,state,readyToFinish:readyToFinish(state)};
 return guest(kind);
}
module.exports={observe,readyToFinish,retiredOrRetiring};
