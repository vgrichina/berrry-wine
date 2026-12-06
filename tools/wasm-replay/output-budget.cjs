'use strict';

// In-memory, single-process accounting. Share the SAME object across sequential
// writers/stages. Reservations are deliberately never refunded, even when an
// open/write/fsync fails or a failed recovery removes its output directory.
class OutputBudget {
  #limit;
  #used = 0;
  constructor(bytes) {
    if (!Number.isSafeInteger(bytes) || bytes < 0)
      throw new TypeError('WARP output budget: expected nonnegative safe integer bytes');
    this.#limit = bytes;
  }
  get limit() { return this.#limit; }
  get used() { return this.#used; }
  get remaining() { return this.#limit - this.#used; }
  reserve(bytes) {
    if (!Number.isSafeInteger(bytes) || bytes < 0)
      throw new TypeError('WARP output budget: invalid reservation');
    if (bytes > this.remaining) {
      const error = new Error(`WARP output budget exceeded: need ${bytes}, remaining ${this.remaining}`);
      error.code = 'WARP_OUTPUT_BUDGET';
      throw error;
    }
    this.#used += bytes;
  }
}

function asOutputBudget(value) {
  if (value === undefined) return null;
  if (value instanceof OutputBudget) return value;
  return new OutputBudget(value);
}

module.exports = { OutputBudget, asOutputBudget };
