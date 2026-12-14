'use strict';
// Read-only guest timing diagnostic; the completed-return budget remains in 6016.
const operands = require('./populous-idle-operands-6016.cjs');
function create(options) { return operands.create({...options, enabled: options.enabled === true}); }
function stopCondition(state, frontend, expired = false) {
  if (state.errors?.length || state.api?.ambiguous || state.api?.errors?.length) return 'authentication-failure';
  if (state.rows?.some(r => r.predicate.eligible && r.branch?.taken && r.destination &&
      r.selection?.index === 10 && r.selection.tableDelay === 5000 && r.callback)) return 'callback-entry';
  if (state.rows?.length >= 16) return 'completed-return-cap';
  if (frontend && state.rows?.some(r => r.branch) &&
      (frontend.mode !== 7 || ![0, 1, 20].includes(frontend.screen))) return 'alternative-frontend-state';
  if (expired) return 'deadline';
  return null;
}
module.exports = {create, stopCondition};
