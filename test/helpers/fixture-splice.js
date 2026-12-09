'use strict';
// Splice a setup prefix out of another tracked test by textual anchors.
//
// Several DirectInput challenges reuse the compiler/host/RPC setup of a
// sibling test (everything before a marker) and patch a few lines of it.
// They used to pin the sibling's SHA-256, which broke on every unrelated
// edit of that sibling (issue #43). What the pin actually protected is that
// the boundary and every patch point still exist exactly once — a missing
// anchor makes String.prototype.replace a silent no-op. These helpers check
// exactly that and fail loudly otherwise.

function count(text, anchor) {
  return text.split(anchor).length - 1;
}

function requireUnique(text, anchor, what) {
  const n = count(text, anchor);
  if (n !== 1) throw Error(`${what}: anchor ${JSON.stringify(anchor)} occurs ${n} times, expected exactly 1`);
}

// Prefix of `source` before the single occurrence of `marker`.
function prefixBefore(source, marker, what = 'fixture boundary') {
  requireUnique(source, marker, what);
  return source.slice(0, source.indexOf(marker));
}

// Replace the single occurrence of `anchor` (no `$` pattern expansion).
function replaceOnce(text, anchor, replacement, what = 'fixture patch point') {
  requireUnique(text, anchor, what);
  return text.replace(anchor, () => replacement);
}

module.exports = { requireUnique, prefixBefore, replaceOnce };
