'use strict';
// Deterministic standalone build. No emulator module or snapshot is transformed.
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { compile } = require('./watx.js');
const sha = b => crypto.createHash('sha256').update(b).digest('hex');

function build() {
  const file = path.join(__dirname, 'full-memory-sha256.watx');
  const source = fs.readFileSync(file, 'utf8');
  const modules = {};
  for (const shared of [false, true]) {
    const text = shared ? source.replace('(memory 0 65536)', '(memory 0 65536 shared)') : source;
    // Omit WATX's optional region allocator and its private globals entirely.
    const result = compile(text, new Map(), { mode:'production', runtimeBuiltins:false, standardWat:true, tailCalls:false });
    if (!result.wasmBinary) throw Error('SHA WATX compilation failed: ' + result.error);
    const bytes = Buffer.from(result.wasmBinary);
    const module = new WebAssembly.Module(bytes);
    const imports = WebAssembly.Module.imports(module);
    const exports = WebAssembly.Module.exports(module);
    if (JSON.stringify(imports) !== JSON.stringify([{module:'input', name:'memory', kind:'memory'}]) ||
        JSON.stringify(exports.slice().sort((a,b)=>a.name.localeCompare(b.name))) !== JSON.stringify([
          ...Array.from({length:8}, (_,i)=>({name:'digest'+i, kind:'global'})), {name:'sha256', kind:'function'}]))
      throw Error('standalone SHA capability surface changed');
    modules[shared ? 'shared' : 'unshared'] = { bytes, sha256:sha(bytes) };
  }
  return { sourceSha256:sha(source), modules };
}
module.exports = { build };
if (require.main === module) {
  const dir = process.argv[2];
  if (!dir) throw Error('usage: node tools/full-memory-sha256-build.cjs OUTPUT_DIRECTORY');
  const result = build();
  fs.mkdirSync(dir, {recursive:true});
  const compilerFiles=['watx.js',...['compiler-parser.js','compiler-stages.js','compiler-codegen.js','compiler.js'].map(n=>'watx-src/'+n)];
  const pins = {sourceSha256:result.sourceSha256,
    compilerFiles:Object.fromEntries(compilerFiles.map(n=>[n,sha(fs.readFileSync(path.join(__dirname,n)))])), modules:{}};
  for (const [kind, m] of Object.entries(result.modules)) {
    const file = 'full-memory-sha256.' + kind + '.wasm';
    fs.writeFileSync(path.join(dir, file), m.bytes, {flag:'wx'});
    pins.modules[kind] = {file, bytes:m.bytes.length, sha256:m.sha256};
  }
  fs.writeFileSync(path.join(dir, 'module-pins.json'), JSON.stringify(pins, null, 2) + '\n', {flag:'wx'});
  console.log(JSON.stringify(pins));
}
