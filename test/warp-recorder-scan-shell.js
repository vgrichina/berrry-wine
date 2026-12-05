// Verification only. Run directly in either engine; no CPU measurement.
var argv = typeof scriptArgs !== 'undefined' ? scriptArgs : arguments;
var dir = argv[0], root = argv[1];
function bytes(p) { return typeof readbuffer === 'function' ? new Uint8Array(readbuffer(p)) : new Uint8Array(os.file.readFile(p, 'binary')); }
function words(p) { var b = bytes(p); return new Uint32Array(b.buffer, b.byteOffset, b.byteLength / 4); }
function check(v, m) { if (!v) throw Error(m); }
load(root + '/wasm-sigs.js'); load(root + '/log-format.js'); load(root + '/replay-core.js');
var expected = (typeof read === 'function' ? read(dir + '/gameplay.warp.globals.jsonl') : os.file.readFile(dir + '/gameplay.warp.globals.jsonl')).trim().split('\n').map(JSON.parse);
var wasm = bytes(dir + '/snapshot.wasm'), sigs = WasmSigs.parse(wasm), instances = [], memories = [];
var NI = WebAssembly.Instance, NM = WebAssembly.Memory;
WebAssembly.Instance = new Proxy(NI, { construct: function(t, a) { var v = Reflect.construct(t, a, t); instances.push(v.exports); return v; } });
WebAssembly.Memory = new Proxy(NM, { construct: function(t, a) { var v = Reflect.construct(t, a, t); memories.push(v); return v; } });
var endpoints = [];
var result = WarpReplay.run({ wasm: wasm, log: words(dir + '/gameplay.warp'), segment: function(n) { return words(dir + '/gameplay.warp.s' + n); }, now: function() { return 0; }, hash: 'full', set: [], loose: [], flush: false,
  onMark: function(kind, batch) {
    if (kind !== 1) return;
    var want = expected.filter(function(e) { return e.batch === batch; })[0];
    check(!!want, 'original endpoint'); check(instances.length === want.rows.length, 'all instances');
    for (var i = 0; i < instances.length; i++) {
      var actual = sigs.globals.filter(function(g) { return g.mutable; }).map(function(g) { return { name: '__wrg' + g.index, words: WarpLog.valueWords(g.type, instances[i]['__wrg' + g.index].value) }; });
      check(JSON.stringify(actual) === JSON.stringify(want.rows[i].globals), 'every mutable global');
    }
    check(memories[0].buffer.byteLength === want.memoryBytes, 'full memory size');
    var got = WarpLog.hashWords(new Uint32Array(memories[0].buffer), 0, want.memoryBytes / 4);
    check(JSON.stringify(got) === JSON.stringify(want.memoryHash), 'all memory at boundary');
    endpoints.push({ batch: batch, memoryBytes: want.memoryBytes, instances: instances.length, globalsPerInstance: want.rows[0].globals.length });
  }
});
check(result.ok && result.hash.ok && result.hashMode === 'full' && !result.flushed, 'strict FULL');
check(endpoints.length === 2 && result.settings.length === 0 && Object.keys(result.looseMismatches).length === 0, 'both endpoints, no relaxation');
print(JSON.stringify({ status: 'STRICT_FULL_PASS', endpoints: endpoints, counts: result.counts, cpu: null }));
