'use strict';

// Caller-side admission only. The browser independently retains its limits.
const keys = new Set(['Enter', 'Escape', 'ArrowLeft', 'ArrowRight', 'ArrowUp',
  'ArrowDown', 'Space', 'Alt', 'z', 'x', 'F1', 'F2']);
function movePlanError(command) {
  if (command?.action !== 'move') return null;
  const segments = command.segments ?? [{keys: command.keys ?? [],
    steps: command.steps, until: command.until}];
  if (!Array.isArray(segments) || segments.length < 1 || segments.length > 6)
    return 'move requires 1..6 segments';
  let total = 0;
  for (const segment of segments) {
    if (!segment || !Number.isSafeInteger(segment.steps) || segment.steps < 1 || segment.steps > 60)
      return 'each move segment requires 1..60 integer steps';
    if (!Array.isArray(segment.keys) || segment.keys.some(key => !keys.has(key)))
      return 'move segment keys must be supported browser keys';
    const until = segment.until;
    if (until != null && (!['x', 'y', 'vx', 'vy', 'counter'].includes(until.field) ||
        !['lte', 'gte', 'eq'].includes(until.op) || !Number.isFinite(until.value)))
      return 'invalid move condition';
    total += segment.steps;
  }
  return total > 120 ? 'move total exceeds 120 steps' : null;
}
function createMoveSubmitter(send) {
  return async command => {
    const error = movePlanError(command);
    if (error) return {refused: error, local: true, published: false};
    return send(command);
  };
}
module.exports = {movePlanError, createMoveSubmitter};
