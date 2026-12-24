'use strict';
// Browser-side WASNAP v1 container writer. This is storage only: the caller
// must own a quiescent, complete snapshot (including Workers and host parts)
// until this Promise settles. It does not create a browser snapshot session.
// The sink must stage writes privately, publish only on close, and discard on
// abort. All three operations may be asynchronous. Limits are caller-owned.
(function (root) {
  const text = new TextEncoder();
  const u32 = n => { const b = new Uint8Array(4); new DataView(b.buffer).setUint32(0, n, true); return b; };
  const join = parts => {
    const b = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
    let at = 0;
    for (const p of parts) { b.set(p, at); at += p.length; }
    return b;
  };
  const sha = async bytes => new Uint8Array(await root.crypto.subtle.digest('SHA-256', bytes));
  const fail = message => { throw new Error('snapshot browser writer: ' + message); };
  const bound = (n, name) => {
    if (!Number.isSafeInteger(n) || n <= 0) fail(name + ' must be a positive safe integer');
  };

  // Read incrementally: Response.arrayBuffer() would allocate the entire
  // compressed payload before noticing that it exceeds the output allowance.
  async function deflate(raw, limit, check) {
    if (typeof root.CompressionStream !== 'function') fail('CompressionStream deflate is unavailable');
    const reader = new Blob([raw]).stream().pipeThrough(new root.CompressionStream('deflate')).getReader();
    const parts = [];
    let length = 0, complete = false;
    try {
      while (true) {
        check();
        const next = await reader.read();
        check();
        if (next.done) { complete = true; break; }
        if (next.value.length > limit - length) fail('output byte limit');
        length += next.value.length;
        parts.push(next.value);
      }
      return { parts, length };
    } finally {
      try { if (!complete) await reader.cancel(); }
      finally { reader.releaseLock(); }
    }
  }

  async function writeSnapshot(chunks, sink, limits) {
    // Invalid configuration has not acquired the sink and does not abort it.
    if (!sink || ['write', 'close', 'abort'].some(k => typeof sink[k] !== 'function')) fail('staged sink needs write, close and abort');
    const { maxOutputBytes, maxChunkBytes, maxChunks, signal } = limits || {};
    bound(maxOutputBytes, 'maxOutputBytes');
    bound(maxChunkBytes, 'maxChunkBytes');
    bound(maxChunks, 'maxChunks');
    if (!chunks || typeof chunks[Symbol.iterator] !== 'function') fail('chunks must be iterable');
    let written = 0, count = 0;
    const digests = [];
    const check = () => { if (signal?.aborted) throw signal.reason || new Error('snapshot browser writer: aborted'); };
    const write = async bytes => {
      check();
      if (bytes.length > maxOutputBytes - written) fail('output byte limit');
      await sink.write(bytes);
      written += bytes.length;
      check();
    };
    try {
      check();
      if (!root.crypto?.subtle) fail('WebCrypto SHA-256 is unavailable');
      await write(join([text.encode('WSNP'), u32(1)]));
      for (const c of chunks) {
        check();
        if (++count > maxChunks) fail('chunk count limit');
        const { tag, id: name, data, compress } = c || {};
        if (typeof tag !== 'string' || !/^[\x20-\x7e]{4}$/.test(tag) || tag === 'WEND') fail('invalid chunk tag');
        if (name !== undefined && typeof name !== 'string') fail('invalid chunk id');
        if (!(data instanceof Uint8Array)) fail('chunk data must be Uint8Array');
        if (data.length > maxChunkBytes) fail('raw chunk byte limit');
        // UTF-8 needs at least one byte per UTF-16 code unit. Reject an
        // impossible ID before allocating its encoded representation.
        if ((name || '').length > maxOutputBytes - written - 96) fail('output byte limit');
        const id = text.encode(name || '');
        if (id.length > 0xffffffff) fail('chunk id length');
        // Header, digest and final trailer must fit before compression starts.
        const overhead = 60 + id.length;
        if (overhead + 36 > maxOutputBytes - written) fail('output byte limit');
        // Stabilize this chunk before the first await. The caller still owns
        // cross-chunk consistency; this copy cannot quiesce a live guest.
        const raw = new Uint8Array(data);
        const digest = await sha(raw);
        check();
        const compressed = compress ? await deflate(raw, maxOutputBytes - written - overhead - 36, check) : { parts: [raw], length: raw.length };
        const lens = new Uint8Array(20), view = new DataView(lens.buffer);
        lens[0] = compress ? 2 : 0; // zlib-wrapped DEFLATE, never zstd.
        view.setUint32(4, raw.length >>> 0, true);
        view.setUint32(8, Math.floor(raw.length / 2 ** 32), true);
        view.setUint32(12, compressed.length >>> 0, true);
        view.setUint32(16, Math.floor(compressed.length / 2 ** 32), true);
        if (overhead + compressed.length + 36 > maxOutputBytes - written) fail('output byte limit');
        await write(join([text.encode(tag), u32(id.length), id, lens, digest]));
        for (const part of compressed.parts) await write(part);
        digests.push(digest);
      }
      await write(join([text.encode('WEND'), await sha(join(digests))]));
      check();
      await sink.close();
      return { bytes: written, chunks: count };
    } catch (error) {
      try { await sink.abort(error); }
      catch (cleanup) { throw new AggregateError([error, cleanup], 'snapshot browser writer: write and abort failed'); }
      throw error;
    }
  }

  const api = Object.freeze({ writeSnapshot });
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.WineSnapshotBrowserWriter = api;
})(globalThis);
