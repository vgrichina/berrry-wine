'use strict';

// Serializable into native JS shells. Hashes the original bytes incrementally;
// only a partial 64-byte block survives update(), regardless of stream size.
function create() {
  const k = [0x428a2f98,0x71374491,0xb5c0fbcf,0xe9b5dba5,0x3956c25b,0x59f111f1,0x923f82a4,0xab1c5ed5,0xd807aa98,0x12835b01,0x243185be,0x550c7dc3,0x72be5d74,0x80deb1fe,0x9bdc06a7,0xc19bf174,0xe49b69c1,0xefbe4786,0x0fc19dc6,0x240ca1cc,0x2de92c6f,0x4a7484aa,0x5cb0a9dc,0x76f988da,0x983e5152,0xa831c66d,0xb00327c8,0xbf597fc7,0xc6e00bf3,0xd5a79147,0x06ca6351,0x14292967,0x27b70a85,0x2e1b2138,0x4d2c6dfc,0x53380d13,0x650a7354,0x766a0abb,0x81c2c92e,0x92722c85,0xa2bfe8a1,0xa81a664b,0xc24b8b70,0xc76c51a3,0xd192e819,0xd6990624,0xf40e3585,0x106aa070,0x19a4c116,0x1e376c08,0x2748774c,0x34b0bcb5,0x391c0cb3,0x4ed8aa4a,0x5b9cca4f,0x682e6ff3,0x748f82ee,0x78a5636f,0x84c87814,0x8cc70208,0x90befffa,0xa4506ceb,0xbef9a3f7,0xc67178f2];
  const ro = (v, n) => (v >>> n) | (v << (32 - n));
  function make(h, total, tail, finish = false) {
    const w = new Uint32Array(64), pending = new Uint8Array(64);
    pending.set(tail);
    let used = tail.length;
    function block(bytes, offset) {
      for (let i=0;i<16;i++) {
        const p=offset+i*4;
        w[i]=(bytes[p]<<24)|(bytes[p+1]<<16)|(bytes[p+2]<<8)|bytes[p+3];
      }
      for (let i=16;i<64;i++) {
        const a=w[i-15],b=w[i-2];
        w[i]=w[i-16]+(ro(a,7)^ro(a,18)^(a>>>3))+w[i-7]+(ro(b,17)^ro(b,19)^(b>>>10));
      }
      let [a,b,c,d,e,f,g,z]=h;
      for (let i=0;i<64;i++) {
        const t=(z+(ro(e,6)^ro(e,11)^ro(e,25))+((e&f)^(~e&g))+k[i]+w[i])|0;
        const t2=((ro(a,2)^ro(a,13)^ro(a,22))+((a&b)^(a&c)^(b&c)))|0;
        z=g;g=f;f=e;e=(d+t)|0;d=c;c=b;b=a;a=(t+t2)|0;
      }
      [a,b,c,d,e,f,g,z].forEach((v,i)=>{h[i]=(h[i]+v)|0;});
    }
    if (finish) {
      const pad=new Uint8Array(used<56?64:128);pad.set(tail);pad[used]=128;
      const view=new DataView(pad.buffer);
      view.setUint32(pad.length-8,Math.floor(total/0x20000000),false);
      view.setUint32(pad.length-4,(total*8)>>>0,false);
      for(let at=0;at<pad.length;at+=64)block(pad,at);
      return h.map(v=>(v>>>0).toString(16).padStart(8,'0')).join('');
    }
    const api = {
      update(bytes) {
        const ascii=typeof bytes==='string';
        if (!ascii && !(bytes instanceof Uint8Array)) throw TypeError('SHA-256 requires Uint8Array or ASCII');
        if (ascii) for (let i=0;i<bytes.length;i++) if (bytes.charCodeAt(i)>127) throw TypeError('SHA-256 ASCII only');
        if (!Number.isSafeInteger(total+bytes.length) || total+bytes.length>Math.floor(Number.MAX_SAFE_INTEGER/8)) throw RangeError('SHA-256 length');
        total+=bytes.length;
        let at=0;
        // Strings are bounded-block copies too; never allocate a stream-sized
        // encoded string buffer or reinterpret Unicode as original bytes.
        while (at<bytes.length) {
          if (!ascii && used===0 && bytes.length-at>=64) {
            block(bytes,at); at+=64;
          } else {
            const n=Math.min(64-used,bytes.length-at);
            for (let i=0;i<n;i++) pending[used+i]=ascii?bytes.charCodeAt(at+i):bytes[at+i];
            used+=n;at+=n;
            if (used===64) { block(pending,0);used=0; }
          }
        }
        return api;
      },
      copy() { return make(h.slice(),total,pending.slice(0,used)); },
      hex() { return make(h.slice(),total,pending.subarray(0,used),true); }
    };
    return api;
  }
  return make([0x6a09e667,0xbb67ae85,0x3c6ef372,0xa54ff53a,0x510e527f,0x9b05688c,0x1f83d9ab,0x5be0cd19],0,new Uint8Array(0));
}
module.exports={create};
