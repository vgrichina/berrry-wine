'use strict';
// Read the actual binary export table, including the snapshot twin's appended
// run-depth global. Export names are identities, never global ordinals.
const S = require('./wasm-sigs.js');
const L = require('./log-format.js');

function globalExports(bytes) {
  const m = S.parse(bytes);
  if (m.imports.some(i => i.kind === 'global'))
    throw new Error('observer: imported globals require an explicit census');
  return m.globals.map(g => {
    const aliases = m.exports.filter(e => e.kind === 'global' && e.index === g.index).map(e => e.name);
    if (!aliases.length) throw new Error(`observer: global ${g.index} has no export`);
    return { ...g, name: aliases[0], aliases };
  });
}

function readRows(exports, globals) {
  return exports.map((ex, instance) => ({ instance, globals: globals.map(g => {
    const value = ex[g.name];
    if (!(value instanceof WebAssembly.Global))
      throw new Error(`observer: instance ${instance} global ${g.index} lacks ${g.name}`);
    const words = L.valueWords(g.type, value.value);
    // Engines may expose separate JS Global objects for aliases of one cell.
    // The binary table proves their identity; compare every alias's raw value.
    if (!g.aliases.every(name => ex[name] instanceof WebAssembly.Global &&
        JSON.stringify(L.valueWords(g.type, ex[name].value)) === JSON.stringify(words)))
      throw new Error(`observer: instance ${instance} global ${g.index} aliases differ`);
    return { index: g.index, type: g.type, words };
  }) }));
}

// An observation failure is still a producer failure. Start retirement at the
// synchronous throw, preserve that throw, and expose an awaited completion.
// close() must be awaited by the owner on every path (including cancellation).
function boundaries(r, { from, to, save }) {
  const mark = r.mark, close = r.close;
  let failure, completion;
  r.close = () => {
    if (!completion) completion = (async () => {
      let result;
      try { result = await close(); } catch (error) { failure ||= error; }
      if (failure) throw failure;
      return result;
    })();
    return completion;
  };
  r.mark = (kind, batch, observer) => {
    try {
      if (kind === 1 && (batch === from || batch === to)) save(batch === from ? 'START' : 'MARK', batch);
      const result = mark(kind, batch, observer);
      if (kind === 1 && batch === to) save('END', batch);
      return result;
    } catch (error) {
      failure ||= error;
      r.close().catch(() => {}); // rejection is delivered by the owner's await
      throw error;
    }
  };
  return r;
}

module.exports = { globalExports, readRows, boundaries };
