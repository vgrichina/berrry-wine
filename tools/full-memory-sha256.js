'use strict';
// Node, d8 and SpiderMonkey use the same static source. No eval, source
// injection, callbacks or guest-module transformation. Build the two fixed
// modules with full-memory-sha256-build.cjs; only their exact bytes are admitted.
var FullMemorySha256 = (function () {
  const MODULE_SHA256 = Object.freeze({
    unshared:'22ba663c6a63afd1369b3238a9b64dea5b173dc52dbd3b4165588649fe730a6c',
    shared:'6434ca94c90cddf95feabc8a98e3ac8c3ddde4d5563a29f60ebb6e9d378f1c5b'
  });
  function check(v, m) { if (!v) throw Error('full-memory-sha256: ' + m); }
  function bytesFromHex(s) {
    const b = new Uint8Array(32);
    for (let i=0;i<32;i++) b[i]=parseInt(s.slice(i*2,i*2+2),16);
    return b;
  }
  // Portable fallback retained verbatim from the read-only compressed endpoint
  // consumer. Its exact source identity is recorded by the native benchmark.
  function portableSha(bytes) {
    const k = [0x428a2f98,0x71374491,0xb5c0fbcf,0xe9b5dba5,0x3956c25b,0x59f111f1,0x923f82a4,0xab1c5ed5,0xd807aa98,0x12835b01,0x243185be,0x550c7dc3,0x72be5d74,0x80deb1fe,0x9bdc06a7,0xc19bf174,0xe49b69c1,0xefbe4786,0x0fc19dc6,0x240ca1cc,0x2de92c6f,0x4a7484aa,0x5cb0a9dc,0x76f988da,0x983e5152,0xa831c66d,0xb00327c8,0xbf597fc7,0xc6e00bf3,0xd5a79147,0x06ca6351,0x14292967,0x27b70a85,0x2e1b2138,0x4d2c6dfc,0x53380d13,0x650a7354,0x766a0abb,0x81c2c92e,0x92722c85,0xa2bfe8a1,0xa81a664b,0xc24b8b70,0xc76c51a3,0xd192e819,0xd6990624,0xf40e3585,0x106aa070,0x19a4c116,0x1e376c08,0x2748774c,0x34b0bcb5,0x391c0cb3,0x4ed8aa4a,0x5b9cca4f,0x682e6ff3,0x748f82ee,0x78a5636f,0x84c87814,0x8cc70208,0x90befffa,0xa4506ceb,0xbef9a3f7,0xc67178f2];
    const h = [0x6a09e667,0xbb67ae85,0x3c6ef372,0xa54ff53a,0x510e527f,0x9b05688c,0x1f83d9ab,0x5be0cd19];
    const w = new Uint32Array(64), n = bytes.length, padded = Math.ceil((n + 9) / 64) * 64;
    const ro = (v,n) => (v >>> n) | (v << (32-n));
    function byte(i) {
      if (i < n) return bytes[i]; if (i === n) return 128;
      if (i >= padded-8) return Math.floor(n*8 / 2**((padded-1-i)*8)) & 255;
      return 0;
    }
    for (let p=0;p<padded;p+=64) {
      for(let i=0;i<16;i++)w[i]=(byte(p+i*4)<<24)|(byte(p+i*4+1)<<16)|(byte(p+i*4+2)<<8)|byte(p+i*4+3);
      for(let i=16;i<64;i++){const a=w[i-15],b=w[i-2];w[i]=w[i-16]+(ro(a,7)^ro(a,18)^(a>>>3))+w[i-7]+(ro(b,17)^ro(b,19)^(b>>>10));}
      let [a,b,c,d,e,f,g,z]=h;
      for(let i=0;i<64;i++){const t=(z+(ro(e,6)^ro(e,11)^ro(e,25))+((e&f)^(~e&g))+k[i]+w[i])|0;
        const t2=((ro(a,2)^ro(a,13)^ro(a,22))+((a&b)^(a&c)^(b&c)))|0;
        z=g;g=f;f=e;e=(d+t)|0;d=c;c=b;b=a;a=(t+t2)|0;}
      [a,b,c,d,e,f,g,z].forEach((v,i)=>{h[i]=(h[i]+v)|0;});
    }
    return h.map(v=>(v>>>0).toString(16).padStart(8,'0')).join('');
  }
  
  function create(memory, options) {
    options = options || {};
    check(typeof WebAssembly === 'object' && memory instanceof WebAssembly.Memory, 'WebAssembly.Memory required');
    const shared = typeof SharedArrayBuffer !== 'undefined' && memory.buffer instanceof SharedArrayBuffer;
    // A racing writer makes any whole-memory hash incoherent. The owner must
    // explicitly attest that all writers are parked for this synchronous call.
    check(!shared || options.quiescent === true, 'shared memory requires quiescent writers');
    check(memory.buffer.byteLength <= 0x100000000, 'memory32 required');
    const kind = shared ? 'shared' : 'unshared';
    let ex = null;
    if (options.moduleBytes !== undefined) {
      check(options.moduleBytes instanceof Uint8Array, 'module bytes required');
      // Copy before checking/compiling: caller-owned module storage can be shared.
      const code = new Uint8Array(options.moduleBytes);
      check(portableSha(code) === MODULE_SHA256[kind], 'module identity mismatch');
      ex = new WebAssembly.Instance(new WebAssembly.Module(code), {input:{memory}}).exports;
    }
    function hex(ptr, length) {
      if (ptr === undefined) ptr = 0;
      const size = memory.buffer.byteLength;
      if (length === undefined) length = size - ptr;
      check(Number.isSafeInteger(ptr) && ptr >= 0 && ptr <= size &&
        Number.isSafeInteger(length) && length >= 0 && length <= size-ptr, 'slice out of bounds');
      if (!ex) return portableSha(new Uint8Array(memory.buffer, ptr, length));
      ex.sha256(BigInt(ptr), BigInt(length));
      let out = '';
      for (let i=0;i<8;i++) out += (ex['digest'+i].value >>> 0).toString(16).padStart(8,'0');
      return out;
    }
    return Object.freeze({
      hex,
      digest:(ptr, length)=>bytesFromHex(hex(ptr, length)),
      // Re-read memory size on EVERY invocation, including after memory.grow.
      fullHex:()=>hex(0, memory.buffer.byteLength),
      fullDigest:()=>bytesFromHex(hex(0, memory.buffer.byteLength)),
      provenance:Object.freeze({algorithm:'SHA-256', implementation:ex?'wasm-scalar-v1':'portable-js-v1',
        moduleSha256:ex?MODULE_SHA256[kind]:null, memoryKind:kind, coverage:'every byte in the requested slice'})
    });
  }
  return Object.freeze({create, portableSha, moduleSha256:MODULE_SHA256});
})();
if (typeof module !== 'undefined' && module.exports) module.exports = FullMemorySha256;
