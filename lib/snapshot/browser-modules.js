'use strict';
// Private byte adapter for the shared snapshot transforms. No global Buffer or
// require is installed; ordinary browser runtime modules retain their globals.
(function(root) {
  class Bytes extends Uint8Array {
    static alloc(n) { return new Bytes(n); }
    static from(value, offset, length) {
      if (typeof value === 'string') {
        if (offset === 'base64') return Bytes.from(Uint8Array.from(atob(value), c => c.charCodeAt(0)));
        return Bytes.from(new TextEncoder().encode(value));
      }
      if (value instanceof ArrayBuffer || (typeof SharedArrayBuffer !== 'undefined' && value instanceof SharedArrayBuffer))
        return new Bytes(value, offset || 0, length === undefined ? value.byteLength - (offset || 0) : length);
      return new Bytes(value);
    }
    static concat(parts) {
      const out = new Bytes(parts.reduce((n, p) => n + p.length, 0));
      let at = 0;
      for (const part of parts) { out.set(part, at); at += part.length; }
      return out;
    }
    equals(other) { return this.length === other.length && this.every((b, i) => b === other[i]); }
    readUInt32LE(at) { return new DataView(this.buffer, this.byteOffset, this.byteLength).getUint32(at, true); }
    writeUInt32LE(n, at) { new DataView(this.buffer, this.byteOffset, this.byteLength).setUint32(at, n, true); }
    toString(encoding = 'utf8', start = 0, end = this.length) {
      const bytes = this.subarray(start, end);
      if (encoding === 'base64') {
        let text = '';
        for (let at = 0; at < bytes.length; at += 8192) text += String.fromCharCode(...bytes.subarray(at, at + 8192));
        return btoa(text);
      }
      if (encoding !== 'utf8' && encoding !== 'utf-8') throw Error('snapshot bytes: unsupported encoding ' + encoding);
      return new TextDecoder().decode(bytes);
    }
  }
  root.SnapshotBytes = Bytes;
})(globalThis);
