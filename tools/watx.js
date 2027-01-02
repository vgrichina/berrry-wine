// ═══════════════════════════════════════════════════════════════
// WATX compiler loader (Node).
// Loads the vendored browser-global compiler stages into one
// function scope and re-exports compile() + helpers as CommonJS.
// Source: watx.berrry.app (canvas runtime intentionally not vendored).
// ═══════════════════════════════════════════════════════════════
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const SRC = path.join(__dirname, 'watx-src');
const FILES = [
  'compiler-parser.js',   // tokenize, parseSexpr, ParseError
  'compiler-stages.js',   // resolveIncludes, expandMacros, checkTypes
  'compiler-codegen.js',  // lowerIR, generateWasm, disassembleWasm
  'compiler.js',          // compile(), formatSexpr, formatLowered
];

// Route the compiler's chatty [WATX] logs to stderr so stdout stays clean
// for test output.
const quietConsole = {
  log: (...a) => process.stderr.write('[watx] ' + a.join(' ') + '\n'),
  warn: (...a) => process.stderr.write('[watx] ' + a.join(' ') + '\n'),
  error: (...a) => process.stderr.write('[watx] ' + a.join(' ') + '\n'),
};
// The stages share one scope, as they do in a browser. That scope is an ordinary
// function, NOT a vm.createContext sandbox: a sandbox's top-level names live on
// an intercepted global, so every cross-function call in the compiler paid a
// slow global lookup (about 40% of a full runtime compile).
const EXPORTS = [
  'createFrontendReuse', 'compile', 'compileAsync', 'tokenize', 'parseSexpr',
  'parseSource', 'watxSourceTextFromBytes', 'watxNodeFile', 'watxNodeLine', 'watxNodeCol',
];
// A bundle may omit a name (test fixtures do); it then exports undefined.
const optionalExport = (name) => `${name}: typeof ${name} === 'undefined' ? undefined : ${name}`;
const bundle = FILES.map(f => fs.readFileSync(path.join(SRC, f), 'utf8')).join('\n');
const ctx = vm.runInThisContext(
  `(function (console) {${bundle}\nreturn { ${EXPORTS.map(optionalExport).join(', ')} };\n})`,
  { filename: 'watx-src-bundle.js' })(quietConsole);

module.exports = {
  createFrontendReuse: ctx.createFrontendReuse,
  compile: ctx.compile,
  compileAsync: ctx.compileAsync,
  tokenize: ctx.tokenize,
  parseSexpr: ctx.parseSexpr,
  parseSource: ctx.parseSource,
  // The byte→text boundary. A host that reads sources as bytes (every host that
  // matters: tools/watx-closure.js, lib/watx-compile-worker.js) must decode
  // through this rather than TextDecoder, or it pays two bytes of heap per
  // source character. See the comment on the function itself.
  sourceTextFromBytes(bytes) {
    // Buffer.slice() aliases its input; the compiler uses Uint8Array.slice()
    // to copy comments before normalization. Give it a plain view so the lazy
    // copy preserves the caller's source bytes, including subarray boundaries.
    const input = Buffer.isBuffer(bytes)
      ? new Uint8Array(bytes.buffer, bytes.byteOffset, bytes.byteLength)
      : bytes;
    return ctx.watxSourceTextFromBytes(input);
  },
  // Reading a node's position back out. The location is one packed integer, so
  // these are the only supported way to ask which file and line a form came
  // from — a caller that decodes the integer itself is depending on the
  // file-id/offset split, which moves.
  watxNodeFile: ctx.watxNodeFile,
  watxNodeLine: ctx.watxNodeLine,
  watxNodeCol: ctx.watxNodeCol,
};
