'use strict';

// Test process boundary, after every cooperative/snapshot runtime has finished.
// The process-wide heap client belongs to the domain, not an individual runtime.
module.exports = async function withTlsFixtureCleanup(run) {
  let value, failure;
  try { value = await run(); }
  catch (error) { failure = error; }
  finally {
    try { await require('../../lib/thread-manager').ThreadManager.retireNamedEventInfrastructure(); }
    catch (error) { if (!failure) failure = error; }
  }
  if (failure) throw failure;
  return value;
};
