'use strict';
// Reuse the published reference, negative controls and BOTH actual512MiB
// fixtures, extending only the synchronous import interval under test.
require('./perf-adjacent-endpoint-consumer.cjs').main({importReturns:true})
  .catch(e=>{console.error(e);process.exitCode=1;});
