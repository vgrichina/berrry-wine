// Byte providers — one interface for "where the bytes actually live".
//
// Phase ① of docs/design-byo-media.md. A container mount (zip, iso9660) or a
// bare imported file names its bytes through a *provider*, and the VFS stores
// a lazy entry pointing at one instead of a materialized Uint8Array. That is
// what lets a 638MB ISO be a drive letter without a 638MB allocation.
//
// A provider is the smallest thing that can answer "give me these bytes":
//
//   {
//     size: Number,                                  // total bytes
//     readRange(off, len) -> Promise<Uint8Array>,    // always present
//     readRangeSync(off, len) -> Uint8Array | null,  // optional fast path
//   }
//
// `readRangeSync` is what a Node fd or an already-resident buffer can do and a
// `fetch` cannot. Callers must treat its absence — and a null return — as
// "ask asynchronously", never as "no bytes": the guest's ReadFile is
// synchronous WAT, so a miss has to surface as a distinguishable *pending*
// result that parks the guest, not as a silent short read.
//
// `ChunkCache` is the piece that makes that affordable. It slices a provider
// into fixed 256KB chunks with an LRU bound and read-ahead, so an app reading
// a file front to back pays one async round trip per chunk rather than one per
// ReadFile. Its `tryRead` is the synchronous cache-hit path the guest takes
// almost always; `fill` is the async miss path the host runs while the guest
// is parked.
//
// Dual-environment on purpose (module.exports + window.byteProvider, same as
// lib/vfs-persistence.js): the CLI harness and the browser mount identical
// containers, which is what keeps `test/run.js --zip=`/`--iso=` honest
// coverage of the browser path.
(function () {
  'use strict';

  // 1MB range requests: one HTTP round trip per MB instead of per 64-256KB,
  // so a parked guest read waits on fewer trips. 16 chunks of 1MB = 16MB
  // resident per open container, the same bound as before. Era media reads in
  // long forward runs, so the bound is about not pinning a whole ISO, not
  // about hit rate.
  const DEFAULT_CHUNK_SIZE = 1024 * 1024;
  const DEFAULT_MAX_CHUNKS = 16;
  // Chunks fetched in the background ahead of a SEQUENTIAL read (one that
  // continues where the previous read of this cache ended). Random access
  // never prefetches.
  const DEFAULT_PREFETCH = 2;
  // Live HTTP transport promises, used only to admit browser warmup reads.
  // The CLI snapshot path mounts local providers and does not use this queue.
  const foregroundRanges = new Set();

  async function afterForegroundRanges(signal, start) {
    while (foregroundRanges.size) {
      if (signal?.aborted) throw signal.reason;
      const idle = Promise.allSettled(foregroundRanges);
      if (!signal) {
        await idle;
        continue;
      }
      await new Promise((resolve, reject) => {
        const abort = () => reject(signal.reason);
        signal.addEventListener('abort', abort, { once: true });
        idle.then(() => {
          signal.removeEventListener('abort', abort);
          resolve();
        });
      });
    }
    if (signal?.aborted) throw signal.reason;
    return start();
  }

  function safeInteger(value, label) {
    const number = Number(value);
    if (!Number.isSafeInteger(number)) {
      throw new RangeError(`${label} must be a safe integer (got ${value})`);
    }
    return number;
  }

  function safeSize(value, label) {
    const number = safeInteger(value, label);
    if (number < 0) throw new RangeError(`${label} must be non-negative (got ${value})`);
    return number;
  }

  function clampRange(size, off, len) {
    const bound = safeSize(size, 'provider size');
    const requestedStart = safeInteger(off, 'range offset');
    const requestedLength = safeInteger(len, 'range length');
    const start = Math.max(0, Math.min(bound, requestedStart));
    const count = Math.min(Math.max(0, requestedLength), bound - start);
    return { start, end: start + count, len: count };
  }

  // ---- providers ---------------------------------------------------------

  // Bytes already in memory. The degenerate provider: every read is a hit, so
  // a mount backed by one never yields. Useful for small entries (an inflated
  // zip member), for archives nested inside an already-resident buffer, and as
  // the control arm in tests.
  class BytesProvider {
    constructor(bytes, name) {
      this.bytes = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
      this.size = this.bytes.length;
      this.name = name || '<bytes>';
    }
    readRangeSync(off, len) {
      const r = clampRange(this.size, off, len);
      return this.bytes.subarray(r.start, r.end);
    }
    readRange(off, len) {
      return Promise.resolve(this.readRangeSync(off, len));
    }
    close() {}
  }

  // A sub-range of another provider, presented as a provider in its own right.
  // An ISO file is (LBA*2048, length) inside the image; a stored zip member is
  // (localHeaderEnd, compressedSize) inside the archive. Both are this.
  class SliceProvider {
    constructor(parent, offset, length, name) {
      this.parent = parent;
      const parentSize = safeSize(parent.size, 'SliceProvider parent size');
      this.offset = Math.max(0, safeInteger(offset, 'SliceProvider offset'));
      const avail = Math.max(0, parentSize - this.offset);
      this.size = length === undefined ? avail
        : Math.min(avail, Math.max(0, safeInteger(length, 'SliceProvider length')));
      this.name = name || ((parent.name || '<slice>') + '+' + this.offset);
    }
    readRangeSync(off, len) {
      if (!this.parent.readRangeSync) return null;
      const r = clampRange(this.size, off, len);
      return this.parent.readRangeSync(this.offset + r.start, r.len);
    }
    readRange(off, len) {
      const r = clampRange(this.size, off, len);
      return this.parent.readRange(this.offset + r.start, r.len);
    }
    close() {}
  }

  // Node fs, positional reads off one fd. The CLI fast path: `readRangeSync`
  // is a real `fs.readSync`, so a headless run of a lazily-mounted container
  // never parks the guest at all.
  //
  // `{sync: false}` suppresses that fast path so the *async* machinery — the
  // pending result, the IO_WAIT yield, the retried read — runs in the CLI too.
  // Without it the yield path would ship untested, since the browser is the
  // only place it would ever fire.
  class NodeFileProvider {
    constructor(path, opts) {
      const options = opts || {};
      // Required lazily so this file stays loadable in the browser, where
      // there is no fs to read from.
      const fs = require('fs');
      this._fs = fs;
      this.path = path;
      this.name = path;
      this.fd = fs.openSync(path, 'r');
      try {
        this.size = safeSize(fs.fstatSync(this.fd).size, 'Node file size');
        this._sync = options.sync !== false;
        // Async-only providers can add a delay per read, so a headless run can
        // stand in for a slow network (test/run.js --lazy-ranges=MS).
        this._latencyMs = Math.max(0, Number(options.latencyMs) || 0);
      } catch (error) {
        // A failed constructor has no caller to release its acquired fd.
        // Cleanup is best effort and must preserve the construction error.
        try { fs.closeSync(this.fd); } catch (_) {}
        this.fd = null;
        throw error;
      }
    }
    _readAt(off, len) {
      const r = clampRange(this.size, off, len);
      const out = new Uint8Array(r.len);
      let got = 0;
      while (got < r.len) {
        const n = this._fs.readSync(this.fd, out, got, r.len - got, r.start + got);
        if (n <= 0) break;
        got += n;
      }
      return got === r.len ? out : out.subarray(0, got);
    }
    readRangeSync(off, len) {
      if (!this._sync) return null;
      return this._readAt(off, len);
    }
    readRange(off, len) {
      // Still one readSync under the hood — the point of the promise is the
      // event-loop turn, which is what the yield path needs to exercise.
      return new Promise((resolve, reject) => {
        setTimeout(() => {
          try { resolve(this._readAt(off, len)); } catch (e) { reject(e); }
        }, this._latencyMs);
      });
    }
    close() {
      if (this.fd !== null && this.fd !== undefined) {
        try { this._fs.closeSync(this.fd); } catch (_) {}
        this.fd = null;
      }
    }
  }

  // A browser File/Blob. `slice()` is zero-copy until `arrayBuffer()` is
  // awaited, so a dropped 638MB ISO costs nothing until something reads it —
  // this is the "session only" import in the design doc.
  class BlobProvider {
    constructor(blob, name) {
      this.blob = blob;
      this.size = safeSize(blob.size, 'Blob size');
      this.name = name || blob.name || '<blob>';
    }
    readRangeSync() { return null; }
    readRange(off, len) {
      const r = clampRange(this.size, off, len);
      if (!r.len) return Promise.resolve(new Uint8Array(0));
      return this.blob.slice(r.start, r.end).arrayBuffer()
        .then(ab => new Uint8Array(ab));
    }
    close() {}
  }

  // Random-access VFS interface, whole HTTP bodies. Keep the historical class
  // name for callers, but never send Range or infer decoded size from HEAD.
  // Source bytes outlive chunk-cache evictions, until this provider closes.
  class HttpRangeProvider {
    constructor(url, size, opts) {
      const options = opts || {};
      this.url = url;
      this.size = safeSize(size, 'HTTP resource size');
      this.name = options.name || url.replace(/^.*\//, '') || url;
      this._fetch = options.fetch ||
        (typeof fetch !== 'undefined' ? fetch.bind(globalThis) : null);
      if (!this._fetch) throw new Error('HttpRangeProvider: no fetch available');
      this._whole = null;
      this._opening = null;
      this._split = false;
      this._parts = new Map();
      this._pendingParts = new Map();
      this._partSize = options.partSize || 0;
      this._partUrl = options.partUrl;
      this._closed = false;
      this._closeController = new AbortController();
      this._downloadOptions = options;
    }
    // Bound headers AND body consumption. Race explicitly as a custom fetch
    // may ignore AbortSignal; late completions must never populate the cache.
    static async _download(url, doFetch, options, signal, closeSignal) {
      const controller = new AbortController();
      const timeoutMs = options.timeoutMs === undefined ? 90000 : options.timeoutMs;
      let timer, rejectWait;
      const interrupted = new Promise((_, reject) => { rejectWait = reject; });
      const signals = [...new Set([signal, closeSignal].filter(Boolean))];
      const abort = event => {
        const error = event.target.reason || Object.assign(new Error('Asset loading cancelled'), { name: 'AbortError' });
        controller.abort(error); rejectWait(error);
      };
      for (const source of signals) {
        if (source.aborted) throw source.reason || Object.assign(new Error('Asset loading cancelled'), { name: 'AbortError' });
      }
      for (const source of signals) source.addEventListener('abort', abort, { once: true });
      timer = setTimeout(() => {
        const error = Object.assign(new Error(`Game data download timed out after ${timeoutMs} ms: ${url}`), { name: 'TimeoutError' });
        controller.abort(error); rejectWait(error);
      }, timeoutMs);
      const request = async fetchUrl => {
        // Each attempt owns its request and response. Retiring a spaced-name
        // 404 must not abort the replacement fetch or a caller's controller.
        const attempt = new AbortController();
        let res, bodyRetired = false;
        const retire = reason => {
          attempt.abort(reason);
          if (!res || bodyRetired) return;
          bodyRetired = true;
          // A reader may already hold the body lock (e.g. arrayBuffer). Abort
          // the owned request in that case; do not disturb another reader.
          // Cancellation is best effort: adapters may throw, reject or never
          // settle. None may replace the original error or delay the retry.
          try {
            if (res.body && !res.body.locked) Promise.resolve(res.body.cancel(reason)).catch(() => {});
          } catch (_) {}
        };
        const onAbort = () => retire(controller.signal.reason);
        controller.signal.addEventListener('abort', onAbort, { once: true });
        try {
          if (controller.signal.aborted) throw controller.signal.reason;
          const init = { signal: attempt.signal, ...(options.headers ? { headers: options.headers } : {}),
            ...(options.priority ? { priority: options.priority } : {}) };
          res = await doFetch(fetchUrl, init);
          if (controller.signal.aborted) throw controller.signal.reason;
          // berrry publishes spaced paths under a space-free name. Retry on
          // 404 only, after retiring the discarded transport.
          if (res.status === 404) {
            const match = String(fetchUrl).match(/^([^?#]*)(.*)$/);
            if (/ |%20/i.test(match[1])) {
              retire();
              return request(match[1].replace(/%20/gi, '_').replace(/ /g, '_') + match[2]);
            }
          }
          if (options.decodeResponse) return await options.decodeResponse(res, attempt.signal);
          if (res.status !== 200) throw new Error(`HttpRangeProvider: GET ${url} → ${res.status}`);
          return new Uint8Array(await res.arrayBuffer());
        } catch (error) {
          retire(error);
          throw error;
        } finally {
          controller.signal.removeEventListener('abort', onAbort);
        }
      };
      try {
        return await Promise.race([interrupted, request(url)]);
      } finally {
        clearTimeout(timer);
        for (const source of signals) source.removeEventListener('abort', abort);
      }
    }
    static async open(url, opts) {
      const options = opts || {};
      const doFetch = options.openFetch || options.fetch ||
        (typeof fetch !== 'undefined' ? fetch.bind(globalThis) : null);
      if (!doFetch) throw new Error('HttpRangeProvider: no fetch available');
      const bytes = await HttpRangeProvider._download(url, doFetch, options, options.openSignal || options.signal);
      const provider = new HttpRangeProvider(url, bytes.length, options);
      provider._whole = bytes;
      return provider;
    }
    async _body(url, size, priority) {
      if (this._closed) throw new Error('HttpRangeProvider: closed');
      const bytes = await HttpRangeProvider._download(url, this._fetch, { ...this._downloadOptions, priority },
        this._downloadOptions.signal, this._closeController.signal);
      if (bytes.length !== size) throw new Error(`HttpRangeProvider: ${url} returned ${bytes.length} decoded bytes, expected ${size}`);
      if (this._closed) throw new Error('HttpRangeProvider: closed');
      return bytes;
    }
    async _open(priority) {
      if (this._closed) throw new Error('HttpRangeProvider: closed');
      if (this._whole || this._split) return;
      if (!this._opening) {
        this._opening = this._body(this.url, this.size, priority).then(bytes => {
          if (this._closed) throw new Error('HttpRangeProvider: closed');
          this._whole = bytes;
        })
          .catch(error => {
            if (!this._closed && this._partSize && this._partUrl && /GET .* → 404$/.test(error.message)) {
              this._split = true;
            } else throw error;
          }).finally(() => { this._opening = null; });
      }
      return this._opening;
    }
    // Reuse the static provider's resident bytes and in-flight requests.
    // ChunkCache can read them synchronously without pinning a second copy.
    async warmWhole() {
      await this._open('low');
      if (this._split) {
        for (let i = 0; i * this._partSize < this.size; i++) await this._part(i, 'low');
      }
    }
    async _part(index, priority) {
      if (this._closed) throw new Error('HttpRangeProvider: closed');
      if (this._parts.has(index)) return this._parts.get(index);
      if (!this._pendingParts.has(index)) {
        const size = Math.min(this._partSize, this.size - index * this._partSize);
        const pending = this._body(this._partUrl(this.url, index), size, priority).then(bytes => {
          if (this._closed) throw new Error('HttpRangeProvider: closed');
          this._parts.set(index, bytes); return bytes;
        }).finally(() => this._pendingParts.delete(index));
        this._pendingParts.set(index, pending);
      }
      return this._pendingParts.get(index);
    }
    readRangeSync(off, len) {
      if (this._closed) return null;
      const r = clampRange(this.size, off, len);
      if (!r.len) return new Uint8Array(0);
      if (this._whole) return this._whole.slice(r.start, r.end);
      if (!this._split) return null;
      const out = new Uint8Array(r.len);
      for (let pos = r.start; pos < r.end;) {
        const index = Math.floor(pos / this._partSize), bytes = this._parts.get(index);
        if (!bytes) return null;
        const start = pos % this._partSize, count = Math.min(bytes.length - start, r.end - pos);
        out.set(bytes.subarray(start, start + count), pos - r.start); pos += count;
      }
      return out;
    }
    async readRange(off, len) {
      if (this._closed) throw new Error('HttpRangeProvider: closed');
      const r = clampRange(this.size, off, len);
      if (!r.len) return new Uint8Array(0);
      await this._open();
      if (!this._whole) {
        const pending = [];
        for (let i = Math.floor(r.start / this._partSize); i <= Math.floor((r.end - 1) / this._partSize); i++) pending.push(this._part(i));
        await Promise.all(pending);
      }
      const bytes = this.readRangeSync(r.start, r.len);
      if (!bytes) throw new Error('HttpRangeProvider: closed');
      return bytes;
    }
    close() {
      if (this._closed) return;
      this._closed = true;
      this._whole = null;
      this._parts.clear();
      this._closeController.abort(new Error('HttpRangeProvider: closed'));
    }
  }

  // Only enabled by hosts that explicitly advertise byte-range support.
  // The surrounding ChunkCache owns bounded residency; successful 206 reads
  // do not retain the entire archive. Other/static hosts keep whole-file GETs.
  class HttpByteRangeProvider extends HttpRangeProvider {
    constructor(url, size, opts) {
      super(url, size, opts);
      this._rangeReady = false;
      this._rangeProbe = null;
      this._firstRange = null;
      this._strongETag = null;
    }
    async _requestRange(r, background = false) {
      const request = HttpRangeProvider._download(this.url, this._fetch, {
        ...this._downloadOptions,
        ...(background ? { priority: 'low' } : {}),
        headers: { Range: `bytes=${r.start}-${r.end - 1}` },
        decodeResponse: async (res, signal) => {
          if (background && res.status === 200)
            throw new Error('HttpByteRangeProvider: background range requires a partial response');
          if (res.status !== 200 && res.status !== 206)
            throw new Error(`HttpByteRangeProvider: GET ${this.url} → ${res.status}`);
          if (res.status === 206) {
            const value = res.headers.get('Content-Range') || '';
            const match = /^bytes (\d+)-(\d+)\/(\d+)$/.exec(value);
            const encoding = res.headers.get('Content-Encoding');
            if (!match || Number(match[1]) !== r.start || Number(match[2]) !== r.end - 1 ||
                Number(match[3]) !== this.size || (encoding && encoding !== 'identity'))
              throw new Error(`HttpByteRangeProvider: invalid partial response for ${this.url}: ${value}`);
          }
          const bytes = new Uint8Array(await res.arrayBuffer());
          if (signal.aborted) throw signal.reason;
          if (this._closed) throw new Error('HttpByteRangeProvider: closed');
          const expected = res.status === 200 ? this.size : r.len;
          if (bytes.length !== expected)
            throw new Error(`HttpByteRangeProvider: got ${bytes.length} bytes, expected ${expected}`);
          // Same-size archives can still be different entities. Pin the first
          // valid strong ETag and compare at publication, after body awaits,
          // so concurrent responses and whole-body fallback obey the same rule.
          // Weak, missing or malformed validators cannot establish identity;
          // keep supporting hosts without validators without claiming detection.
          const etag = res.headers && res.headers.get('ETag');
          if (etag && /^"[\x21\x23-\x7e\x80-\xff]*"$/.test(etag)) {
            if (this._strongETag !== null && etag !== this._strongETag)
              throw new Error(`HttpByteRangeProvider: entity changed for ${this.url}`);
            this._strongETag = etag;
          }
          // A server ignoring Range can safely fall back only with the complete
          // decoded body. Probe once so concurrent readers share that download.
          if (res.status === 200) this._whole = bytes;
          return res.status === 200 ? bytes.slice(r.start, r.end) : bytes;
        },
      }, this._downloadOptions.signal, this._closeController.signal);
      if (background) return request;
      foregroundRanges.add(request);
      try { return await request; }
      finally { foregroundRanges.delete(request); }
    }
    readRangeSync(off, len) {
      if (this._closed) return null;
      const r = clampRange(this.size, off, len);
      if (!r.len) return new Uint8Array(0);
      if (this._whole) return this._whole.slice(r.start, r.end);
      const first = this._firstRange;
      if (first && r.start >= first.start && r.end <= first.start + first.bytes.length)
        return first.bytes.slice(r.start - first.start, r.end - first.start);
      return null;
    }
    async readRange(off, len) {
      if (this._closed) throw new Error('HttpByteRangeProvider: closed');
      const r = clampRange(this.size, off, len);
      if (!r.len) return new Uint8Array(0);
      if (!this._rangeReady) {
        if (!this._rangeProbe) {
          this._rangeProbe = this._requestRange(r).then(bytes => {
            if (this._closed) throw new Error('HttpByteRangeProvider: closed');
            if (!this._whole) this._firstRange = { start: r.start, bytes };
            this._rangeReady = true;
          }).finally(() => { this._rangeProbe = null; });
        }
        await this._rangeProbe;
      }
      const resident = this.readRangeSync(r.start, r.len);
      return resident || this._requestRange(r);
    }
    readRangeBackground(off, len) {
      if (this._closed) return Promise.reject(new Error('HttpByteRangeProvider: closed'));
      // A low-priority probe must not become the discovery barrier for a
      // foreground read of a different chunk. Same-chunk callers join in the cache.
      return this.readRangeSync(off, len) || this._requestRange(clampRange(this.size, off, len), true);
    }
    close() { super.close(); this._firstRange = null; }
  }

  // Several providers end to end as one. The release host cannot store a file
  // over 20MB, so tools/deploy-berrry.js publishes it as name.part000,
  // name.part001, ... (host.js fetchAssetBytes joins them for a whole-file
  // load); this lets a ranged mount read across those parts the same way.
  class ConcatProvider {
    constructor(parts, name) {
      if (!Array.isArray(parts) || !parts.length) throw new Error('ConcatProvider: no parts');
      this.parts = parts;
      this.starts = [];
      let size = 0;
      for (const part of parts) {
        this.starts.push(size);
        size = safeSize(size + safeSize(part.size, 'ConcatProvider part size'),
          'ConcatProvider total size');
      }
      this.size = size;
      this.name = name || parts[0].name || '<parts>';
      this._closed = false;
    }
    _pieces(off, len) {
      const r = clampRange(this.size, off, len);
      const pieces = [];
      for (let i = 0; i < this.parts.length && r.len; i++) {
        const start = this.starts[i], end = start + this.parts[i].size;
        const from = Math.max(r.start, start), to = Math.min(r.end, end);
        if (to > from) pieces.push({ part: this.parts[i], off: from - start, len: to - from });
      }
      return { r, pieces };
    }
    _join(r, pieces, chunks) {
      // Validate each part before joining: a short part shifts every later
      // part left and leaves a zero-filled tail of the expected total length,
      // hiding the truncation from consumers such as ChunkCache.
      for (let i = 0; i < pieces.length; i++) {
        if (chunks[i].length !== pieces[i].len) {
          throw new Error(`ConcatProvider: part ${pieces[i].part.name || i} returned ` +
            `${chunks[i].length} bytes for @${pieces[i].off}, expected ${pieces[i].len}`);
        }
      }
      if (chunks.length === 1) return chunks[0];
      const out = new Uint8Array(r.len);
      let at = 0;
      for (const bytes of chunks) { out.set(bytes, at); at += bytes.length; }
      return out;
    }
    readRangeSync(off, len) {
      const { r, pieces } = this._pieces(off, len);
      const chunks = [];
      for (const p of pieces) {
        const bytes = p.part.readRangeSync ? p.part.readRangeSync(p.off, p.len) : null;
        if (!bytes) return null;
        chunks.push(bytes);
      }
      return this._join(r, pieces, chunks);
    }
    readRange(off, len) {
      const { r, pieces } = this._pieces(off, len);
      if (!pieces.length) return Promise.resolve(new Uint8Array(0));
      return Promise.all(pieces.map(p => p.part.readRange(p.off, p.len)))
        .then(chunks => this._join(r, pieces, chunks.map(c => c instanceof Uint8Array ? c : new Uint8Array(c))));
    }
    close() {
      if (this._closed) return;
      this._closed = true;
      // Own each distinct part, but leave borrowed sources behind views alone.
      // Retire before calling out; cleanup failures must not skip later parts
      // or cause repeat/reentrant close to retry a partially released resource.
      let failed = false, firstError;
      for (const part of new Set(this.parts)) {
        try { if (part.close) part.close(); }
        catch (error) {
          if (!failed) { failed = true; firstError = error; }
        }
      }
      if (failed) throw firstError;
    }
  }

  // ---- chunk cache -------------------------------------------------------

  // Fixed-size chunks with an LRU bound and forward read-ahead. Presents the
  // same provider shape as what it wraps, plus the two methods the VFS read
  // path actually wants:
  //
  //   tryRead(off, len) -> Uint8Array | null    null == miss, go ask
  //   fill(off, len)    -> Promise              satisfy that miss
  //
  // `tryRead` returns a fresh Uint8Array when a read straddles two chunks, and
  // a subarray view when it does not — callers must not retain it across a
  // later `fill`, which is fine because every caller copies into guest memory
  // immediately.
  class ChunkCache {
    constructor(provider, opts) {
      const options = opts || {};
      this.provider = provider;
      this.size = safeSize(provider.size, 'ChunkCache provider size');
      this.name = provider.name;
      this.chunkSize = options.chunkSize || DEFAULT_CHUNK_SIZE;
      this.maxChunks = options.maxChunks || DEFAULT_MAX_CHUNKS;
      // How many chunks past the requested one a miss pulls in the same round
      // trip -- only while the access is sequential, so a random read fetches
      // just what it needs.
      this.readAhead = options.readAhead === undefined ? 1 : options.readAhead;
      // false = the pre-1MB behaviour (read ahead on every miss); kept for the
      // CLI's --lazy-cache=legacy measurement arm.
      this.sequentialReadAhead = options.sequentialReadAhead !== false;
      // How many chunks ahead a sequential read starts fetching in the
      // background (not awaited), so a forward scan rarely parks at all.
      // Never more than half the cache, so prefetch cannot evict what is read.
      this.prefetch = Math.min(options.prefetch === undefined ? DEFAULT_PREFETCH : options.prefetch,
        Math.max(0, Math.floor(this.maxChunks / 2)));
      this._lastEnd = -1;      // end of the previous read; -1 = none yet
      this._sequential = false;
      this._fetched = new Set(); // chunk indices ever fetched (for over-fetch)
      this._used = new Set();    // chunk indices a read has actually touched
      this._chunks = new Map();  // index → Uint8Array (Map iteration order = LRU)
      // Chunks a caller asked to keep resident for the life of the cache
      // (`preload`). They sit outside the LRU and its maxChunks bound: a range
      // the guest reads where it cannot park must never be evicted by the
      // streaming reads around it.
      this._pinned = new Map();  // index → Uint8Array
      this._inflight = new Map(); // index → Promise
      this._closed = false;
      // Empty when _inflight settles (including snapshot VFS quiescence).
      this._cancelInflight = new Set();
      this.stats = { hits: 0, misses: 0, fetches: 0, bytesFetched: 0, pinnedChunks: 0, pinnedBytes: 0,
        prefetches: 0 };
    }

    // Bytes fetched in chunks no read ever touched: the price of read-ahead
    // and prefetch.
    get overFetchBytes() {
      let bytes = 0;
      for (const idx of this._fetched) {
        if (this._used.has(idx)) continue;
        bytes += Math.min(this.chunkSize, this.size - idx * this.chunkSize);
      }
      return bytes;
    }

    // Track whether reads continue one another, and keep the next chunks
    // coming while they do. A read is sequential when it starts within one
    // chunk after (or slightly before) where the previous read ended.
    _noteRead(start, end, last) {
      const prev = this._lastEnd;
      this._sequential = prev >= 0 && start >= prev - 4096 && start <= prev + this.chunkSize;
      this._lastEnd = end;
      if (!this._sequential || !this.prefetch || !this.provider.readRange) return;
      const lastPossible = this.size ? Math.floor((this.size - 1) / this.chunkSize) : -1;
      for (let idx = last + 1; idx <= Math.min(lastPossible, last + this.prefetch); idx++) {
        if (this._has(idx) || this._inflight.has(idx)) continue;
        this.stats.prefetches++;
        // Background: a failed prefetch is not an error -- the read that
        // needs that chunk will fetch (and report) it itself.
        this._fetchChunk(idx).catch(() => {});
      }
    }

    _has(idx) { return this._pinned.has(idx) || this._chunks.has(idx); }

    _touch(idx, bytes) {
      // Re-insert to move to the young end of the Map's insertion order.
      if (this._chunks.has(idx)) this._chunks.delete(idx);
      this._chunks.set(idx, bytes);
      while (this._chunks.size > this.maxChunks) {
        const oldest = this._chunks.keys().next();
        if (oldest.done) break;
        this._chunks.delete(oldest.value);
      }
    }

    _get(idx) {
      const pinned = this._pinned.get(idx);
      if (pinned !== undefined) return pinned;
      const bytes = this._chunks.get(idx);
      if (bytes === undefined) return undefined;
      this._touch(idx, bytes);
      return bytes;
    }

    _chunkSync(idx) {
      if (!this.provider.readRangeSync) return null;
      const start = idx * this.chunkSize;
      const want = Math.min(this.chunkSize, this.size - start);
      const bytes = this.provider.readRangeSync(start, want);
      if (this._closed) return null;
      if (!bytes) return null;
      // Copy: a provider may hand back a view of a buffer it will reuse.
      const owned = new Uint8Array(bytes);
      if (owned.length !== want) {
        throw new Error(`ChunkCache: provider returned ${owned.length} bytes for ` +
          `@${start}+${want}`);
      }
      this._touch(idx, owned);
      this._fetched.add(idx);
      this.stats.fetches++;
      this.stats.bytesFetched += owned.length;
      return owned;
    }

    // Synchronous read. Returns null on a miss — never a short read, so a
    // caller can never mistake "not here yet" for "end of file".
    tryRead(off, len) {
      if (this._closed) return null;
      const r = clampRange(this.size, off, len);
      if (!r.len) return new Uint8Array(0);
      const first = Math.floor(r.start / this.chunkSize);
      const last = Math.floor((r.end - 1) / this.chunkSize);
      const parts = [];
      for (let idx = first; idx <= last; idx++) {
        let bytes = this._get(idx);
        if (bytes === undefined) bytes = this._chunkSync(idx);
        if (!bytes) {
          this.stats.misses++;
          // Sequential-ness is decided on the attempt, so the fill this miss
          // triggers knows whether to read ahead.
          const prev = this._lastEnd;
          this._sequential = prev >= 0 && r.start >= prev - 4096 && r.start <= prev + this.chunkSize;
          return null;
        }
        parts.push(bytes);
      }
      this.stats.hits++;
      for (let idx = first; idx <= last; idx++) this._used.add(idx);
      this._noteRead(r.start, r.end, last);
      if (first === last) {
        const base = first * this.chunkSize;
        return parts[0].subarray(r.start - base, r.end - base);
      }
      const out = new Uint8Array(r.len);
      let written = 0;
      for (let idx = first; idx <= last; idx++) {
        const base = idx * this.chunkSize;
        const from = Math.max(r.start, base) - base;
        const to = Math.min(r.end, base + this.chunkSize) - base;
        out.set(parts[idx - first].subarray(from, to), written);
        written += to - from;
      }
      return out;
    }

    _fetchChunk(idx, background = false) {
      if (this._closed) return Promise.reject(new Error('ChunkCache: closed'));
      const existing = this._inflight.get(idx);
      if (existing) {
        // Retry at foreground priority if a speculative transport fails.
        return !background && this._backgroundInflight?.has(idx)
          ? existing.catch(() => this._fetchChunk(idx)) : existing;
      }
      const start = idx * this.chunkSize;
      const want = Math.min(this.chunkSize, Math.max(0, this.size - start));
      const reading = Promise.resolve(background
        ? this.provider.readRangeBackground(start, want) : this.provider.readRange(start, want));
      let cancel;
      const closed = new Promise((_, reject) => {
        cancel = () => reject(new Error('ChunkCache: closed'));
        this._cancelInflight.add(cancel);
        if (this._closed) cancel();
      });
      const p = Promise.race([reading, closed]).then(bytes => {
        if (this._closed) throw new Error('ChunkCache: closed');
        const owned = bytes instanceof Uint8Array ? new Uint8Array(bytes) : new Uint8Array(bytes || 0);
        // A Range server returning fewer bytes did not satisfy this chunk.
        // Caching it as complete makes tryRead's cross-chunk copy advance by
        // the expected width and leave the missing tail zero-filled — a
        // plausible, silent corruption. The provider contract is exact bytes
        // or rejection, including the naturally shorter final chunk.
        if (owned.length !== want) {
          throw new Error(`ChunkCache: provider returned ${owned.length} bytes for ` +
            `@${start}+${want}`);
        }
        this._touch(idx, owned);
        this._fetched.add(idx);
        this.stats.fetches++;
        this.stats.bytesFetched += owned.length;
        return owned;
      }).finally(() => {
        this._cancelInflight.delete(cancel);
        this._inflight.delete(idx);
        this._backgroundInflight?.delete(idx);
      });
      this._inflight.set(idx, p);
      if (background) (this._backgroundInflight ||= new Set()).add(idx);
      return p;
    }

    // Asynchronously make `tryRead(off, len)` succeed. A sequential access
    // (see _noteRead) pulls `readAhead` extra chunks in the same turn; a
    // random one fetches only the chunks it covers.
    fill(off, len) {
      if (this._closed) return Promise.reject(new Error('ChunkCache: closed'));
      const r = clampRange(this.size, off, len);
      if (!r.len) return Promise.resolve();
      const first = Math.floor(r.start / this.chunkSize);
      const last = Math.floor((r.end - 1) / this.chunkSize);
      const lastPossible = this.size ? Math.floor((this.size - 1) / this.chunkSize) : 0;
      const ahead = (this._sequential || !this.sequentialReadAhead) ? this.readAhead : 0;
      const stop = Math.min(lastPossible, last + ahead);
      const pending = [];
      for (let idx = first; idx <= stop; idx++) {
        if (this._has(idx)) continue;
        if (idx > last && this._backgroundInflight?.has(idx)) continue;
        pending.push(this._fetchChunk(idx));
      }
      return Promise.all(pending).then(() => {
        if (this._closed) throw new Error('ChunkCache: closed');
      });
    }

    // Provider shape, so a ChunkCache can itself back a mount or be sliced.
    readRangeSync(off, len) { return this.tryRead(off, len); }
    async readRange(off, len) {
      if (this._closed) throw new Error('ChunkCache: closed');
      const hit = this.tryRead(off, len);
      if (hit) return hit;
      const r = clampRange(this.size, off, len);
      const first = Math.floor(r.start / this.chunkSize);
      const last = Math.floor((r.end - 1) / this.chunkSize);
      const out = new Uint8Array(r.len);
      // Copy each chunk while we hold its result, before fetching the next.
      // A fill followed by tryRead requires the entire range to fit in the
      // LRU, and even small reads can lose chunks to concurrent readers.
      // The output belongs to this caller; no pinning or larger cache is
      // needed, and overlapping reads still share _fetchChunk's promises.
      for (let idx = first; idx <= last; idx++) {
        const bytes = this._get(idx) || this._chunkSync(idx) || await this._fetchChunk(idx);
        if (this._closed) throw new Error('ChunkCache: closed');
        const base = idx * this.chunkSize;
        const start = Math.max(r.start, base);
        const end = Math.min(r.end, base + bytes.length);
        out.set(bytes.subarray(start - base, end - base), start - r.start);
        this._used.add(idx);
      }
      this._noteRead(r.start, r.end, last);
      return out;
    }
    // Chunk indices covering a list of [start, end) byte ranges.
    chunksFor(ranges, inOrder = false) {
      const set = new Set();
      const lastPossible = this.size ? Math.floor((this.size - 1) / this.chunkSize) : -1;
      for (const range of ranges || []) {
        const start = Math.max(0, safeInteger(range[0], 'preload range start'));
        const end = Math.min(this.size, safeInteger(range[1], 'preload range end'));
        if (!(end > start)) continue;
        const last = Math.min(lastPossible, Math.floor((end - 1) / this.chunkSize));
        for (let idx = Math.floor(start / this.chunkSize); idx <= last; idx++) set.add(idx);
      }
      const chunks = [...set];
      return inOrder ? chunks : chunks.sort((a, b) => a - b);
    }

    _pin(idx, bytes) {
      if (this._closed) throw new Error('ChunkCache: closed');
      if (this._pinned.has(idx)) return;
      this._chunks.delete(idx);
      this._pinned.set(idx, bytes);
      this.stats.pinnedChunks++;
      this.stats.pinnedBytes += bytes.length;
    }

    // Fetch every chunk overlapping `ranges` and keep it resident (see
    // `_pinned`). Resolves once all of them are; rejects on the first chunk
    // that still fails after `retries` more attempts, or as soon as `signal`
    // aborts (a chunk already in flight still lands in this cache, which is
    // harmless: its bytes are the file's bytes). `onProgress({loaded, total})`
    // reports bytes, and `total` is exact because every chunk's length is known.
    preload(ranges, opts) {
      if (this._closed) return Promise.reject(new Error('ChunkCache: closed'));
      const options = opts || {};
      const background = options.background === true && typeof this.provider.readRangeBackground === 'function';
      const aborted = () => !!(options.signal && options.signal.aborted);
      const abortError = () => {
        const error = new Error('Asset loading cancelled');
        error.name = 'AbortError';
        return error;
      };
      if (aborted()) return Promise.reject(abortError());
      const indices = this.chunksFor(ranges, background);
      const lengthOf = idx => Math.min(this.chunkSize, this.size - idx * this.chunkSize);
      const total = indices.reduce((sum, idx) => sum + lengthOf(idx), 0);
      let loaded = 0;
      const report = () => {
        if (options.onProgress) {
          try { options.onProgress({ loaded, total }); } catch (_) { /* never fail a load */ }
        }
      };
      const queue = [];
      for (const idx of indices) {
        const resident = this._get(idx);
        if (resident !== undefined) {
          this._pin(idx, resident);
          loaded += resident.length;
        } else {
          queue.push(idx);
        }
      }
      report();
      const retries = options.retries === undefined ? 2 : Math.max(0, options.retries | 0);
      const backoffMs = options.backoffMs === undefined ? 250 : Math.max(0, options.backoffMs);
      const fetchPinned = async (idx) => {
        for (let attempt = 0; ; attempt++) {
          if (aborted()) throw abortError();
          try {
            const bytes = background ? await afterForegroundRanges(options.signal,
              () => this._get(idx) || this._fetchChunk(idx, true)) : await this._fetchChunk(idx);
            if (aborted()) throw abortError();
            this._pin(idx, bytes);
            loaded += bytes.length;
            report();
            return;
          } catch (error) {
            if (aborted()) throw abortError();
            if (this._closed) throw new Error('ChunkCache: closed');
            if (attempt >= retries) {
              if (error && typeof error === 'object') error.attempts = attempt + 1;
              throw error;
            }
            await new Promise(resolve => setTimeout(resolve, backoffMs * (attempt + 1)));
          }
        }
      };
      let next = 0;
      const workers = Array.from(
        { length: Math.min(queue.length, Math.max(1, options.concurrency || 4)) },
        async () => {
          while (next < queue.length) await fetchPinned(queue[next++]);
        });
      return Promise.all(workers).then(() => {
        if (aborted()) throw abortError();
        if (this._closed) throw new Error('ChunkCache: closed');
        return { chunks: indices.length, bytes: total };
      });
    }

    // Explicit cache close owns the wrapped provider's close. VFS handle
    // closure only retires that handle; it must not close a shared cache.
    // Retire before calling out so even a reentrant/throwing provider cannot
    // revive this cache. Ignored late provider completions cannot publish.
    close() {
      if (this._closed) return;
      this._closed = true;
      this._chunks.clear();
      this._pinned.clear();
      this._fetched.clear();
      this._used.clear();
      this._inflight.clear();
      this._backgroundInflight?.clear();
      this.stats.pinnedChunks = this.stats.pinnedBytes = 0;
      for (const cancel of this._cancelInflight) cancel();
      this._cancelInflight.clear();
      if (this.provider.close) this.provider.close();
    }
  }

  // A preload range list as written by tools/io-range-census.js --emit:
  // {schemaVersion: 1, size, ranges: [[start, end], ...]}, or a bare array of
  // ranges. Throws when the list does not describe a file of `size` bytes -- a
  // list measured against different bytes would pin the wrong ranges, and the
  // caller must then load the whole file instead.
  function preloadRangesFor(list, size) {
    let ranges = list;
    if (!Array.isArray(list)) {
      if (!list || list.schemaVersion !== 1 || !Array.isArray(list.ranges)) {
        throw new Error('preload range list: expected {schemaVersion: 1, ranges: [...]}');
      }
      if (list.size !== null && list.size !== undefined && Number(list.size) !== Number(size)) {
        throw new Error(`preload range list was measured on ${list.size} bytes, file is ${size}`);
      }
      if (list.when === 'background' && list.size !== size) {
        throw new Error('background preload ranges require the exact measured size');
      }
      ranges = list.ranges;
    }
    for (const range of ranges) {
      if (!Array.isArray(range) || range.length !== 2 ||
          !Number.isSafeInteger(range[0]) || !Number.isSafeInteger(range[1]) ||
          range[0] < 0 || range[1] < range[0] || range[1] > size) {
        throw new Error(`preload range list: bad range ${JSON.stringify(range)} for ${size} bytes`);
      }
    }
    return ranges;
  }

  // Sparse copy-on-write over an immutable base. A one-byte edit allocates one
  // page, not a copy of the file; missing base bytes remain asynchronous. Dirty
  // coverage is separate from page bytes so partial writes never fetch a page
  // just to preserve its untouched portions. Bases are borrowed, matching the
  // current mount/VFS contract; closing a sparse view never closes its source.
  class SparseByteProvider {
    constructor(base, opts) {
      const options = opts || {};
      this.base = base || null;
      this.baseSize = base ? safeSize(base.size, 'sparse base size') : 0;
      this.size = options.size === undefined ? this.baseSize : safeSize(options.size, 'sparse size');
      this.baseSize = Math.min(this.baseSize, this.size);
      this.pageSize = safeSize(options.pageSize || 65536, 'sparse page size');
      if (this.pageSize > DEFAULT_CHUNK_SIZE) throw new RangeError('sparse page size exceeds cache chunk size');
      this.pages = new Map();
      this.revision = 0;
      this._refs = 1;
      this._cache = base ? cached(base, { maxChunks: 4, readAhead: 0 }) : null;
    }

    retain() {
      if (!this._refs) throw new Error('SparseByteProvider: released');
      this._refs++;
      return this;
    }
    release() {
      if (!this._refs) return;
      if (--this._refs === 0) {
        this.pages.clear();
        this.base = null;
        this._cache = null;
        this._filled = null;
      }
    }
    _alive() { if (!this._refs) throw new Error('SparseByteProvider: released'); }

    write(off, bytes) {
      this._alive();
      off = safeSize(off, 'write offset');
      if (!(bytes instanceof Uint8Array)) throw new TypeError('write bytes must be Uint8Array');
      const end = safeSize(off + bytes.length, 'write end');
      if (!bytes.length) return;
      let consumed = 0;
      while (consumed < bytes.length) {
        const at = off + consumed;
        const index = Math.floor(at / this.pageSize);
        const start = at % this.pageSize;
        const count = Math.min(this.pageSize - start, bytes.length - consumed);
        let page = this.pages.get(index);
        if (!page) {
          page = { data: new Uint8Array(this.pageSize), ranges: [] };
          this.pages.set(index, page);
        }
        page.data.set(bytes.subarray(consumed, consumed + count), start);
        const ranges = [...page.ranges, [start, start + count]].sort((a, b) => a[0] - b[0]);
        page.ranges = [];
        for (const range of ranges) {
          const last = page.ranges[page.ranges.length - 1];
          if (last && range[0] <= last[1]) last[1] = Math.max(last[1], range[1]);
          else page.ranges.push(range);
        }
        consumed += count;
      }
      this.size = Math.max(this.size, end);
      this.revision++;
    }

    truncate(size) {
      this._alive();
      size = safeSize(size, 'truncate size');
      this.baseSize = Math.min(this.baseSize, size);
      for (const [index, page] of this.pages) {
        const remaining = size - index * this.pageSize;
        if (remaining <= 0) this.pages.delete(index);
        else if (remaining < this.pageSize) {
          page.ranges = page.ranges.filter(r => r[0] < remaining)
            .map(r => [r[0], Math.min(r[1], remaining)]);
        }
      }
      this.size = size;
      this.revision++;
    }

    // Split a requested interval into dirty, base and zero spans. At most one
    // page is considered at a time, including for multi-gigabyte sparse files.
    *_spans(off, len) {
      const r = clampRange(this.size, off, len);
      let at = r.start;
      while (at < r.end) {
        const index = Math.floor(at / this.pageSize);
        const origin = index * this.pageSize;
        const page = this.pages.get(index);
        const stop = Math.min(r.end, origin + this.pageSize);
        for (const [from, to] of page ? page.ranges : []) {
          const start = Math.max(at, origin + from);
          if (start >= stop) break;
          if (origin + to <= at) continue;
          if (start > at) yield { start: at, end: start };
          const end = Math.min(stop, origin + to);
          yield { start, end, data: page.data.subarray(start - origin, end - origin) };
          at = end;
        }
        if (at < stop) yield { start: at, end: stop };
        at = stop;
      }
    }

    tryRead(off, len) {
      this._alive();
      const r = clampRange(this.size, off, len);
      const ready = this._filled;
      if (ready && ready.revision === this.revision && ready.offset === r.start && ready.bytes.length === r.len) {
        this._filled = null;
        return ready.bytes;
      }
      const out = new Uint8Array(r.len);
      for (const span of this._spans(r.start, r.len)) {
        let bytes = span.data;
        if (!bytes && span.start < this.baseSize) {
          bytes = this._cache.tryRead(span.start, Math.min(span.end, this.baseSize) - span.start);
          if (!bytes) return null;
        }
        if (bytes) out.set(bytes, span.start - r.start);
      }
      return out;
    }
    readRangeSync(off, len) { return this.tryRead(off, len); }

    fork() {
      this._alive();
      const copy = new SparseByteProvider(this.base, { size: this.size, pageSize: this.pageSize });
      copy.baseSize = this.baseSize;
      copy.basePath = this.basePath;
      copy.originalSize = this.originalSize;
      for (const [index, page] of this.pages) {
        copy.pages.set(index, { data: page.data.slice(), ranges: page.ranges.map(r => r.slice()) });
      }
      return copy;
    }

    async fill(off, len) {
      this._alive();
      this.retain();
      const revision = this.revision;
      const r = clampRange(this.size, off, len);
      try {
        // Bypass nested LRUs: the immutable requested range owns its bytes.
        const bytes = await this.readRange(r.start, r.len);
        if (revision === this.revision) this._filled = { offset: r.start, bytes, revision };
      } finally { await this.release(); }
    }

    async readRange(off, len) {
      this._alive();
      // Snapshot first: asynchronous reads cannot mix writes made across awaits.
      const r = clampRange(this.size, off, len);
      const snapshot = this.snapshot(r.start, r.len);
      const out = new Uint8Array(r.len);
      try {
        const readBase = async (start, end) => {
          end = Math.min(end, snapshot.baseSize);
          for (let at = start; at < end; at += this.pageSize) {
            const count = Math.min(this.pageSize, end - at);
            // A cache may be smaller than even this bounded request (or use
            // smaller chunks). Async reads need no residency: bypass standard
            // cache/slice wrappers while preserving their coordinate window.
            let source = snapshot.base, offset = at;
            while (source instanceof ChunkCache || source instanceof SliceProvider) {
              if (source instanceof SliceProvider) { offset += source.offset; source = source.parent; }
              else source = source.provider;
            }
            let bytes;
            if (typeof source.readRange === 'function') bytes = await source.readRange(offset, count);
            else {
              await source.fill(offset, count);
              bytes = source.tryRead(offset, count);
            }
            if (!(bytes instanceof Uint8Array) || bytes.length !== count) throw new Error('SparseByteProvider: short base read');
            out.set(bytes, at - r.start);
          }
        };
        let cursor = r.start;
        for (const range of snapshot.ranges) {
          const start = Math.max(r.start, range.offset);
          const end = Math.min(r.end, range.offset + range.data.length);
          if (start < end) {
            await readBase(cursor, start);
            out.set(range.data.subarray(start - range.offset, end - range.offset), start - r.start);
            cursor = end;
          }
        }
        await readBase(cursor, r.end);
        return out;
      } finally { await snapshot.release(); }
    }

    snapshot(off = 0, len = this.size) {
      this._alive();
      const window = clampRange(this.size, off, len);
      const base = this.base;
      const ranges = [];
      for (const [index, page] of this.pages) {
        for (const [from, to] of page.ranges) {
          const start = Math.max(from, window.start - index * this.pageSize);
          const end = Math.min(to, window.end - index * this.pageSize);
          if (start < end) ranges.push({ offset: index * this.pageSize + start, data: page.data.slice(start, end) });
        }
      }
      ranges.sort((a, b) => a.offset - b.offset);
      let released = false;
      return { base, baseSize: this.baseSize, size: this.size, ranges, revision: this.revision,
        release() {
          if (released) return;
          released = true;
          this.base = null;
          this.ranges = [];
        } };
    }

    close() { return this.release(); }
  }

  // Wrap anything provider-shaped in a cache unless it already is one.
  function cached(provider, opts) {
    if (provider instanceof ChunkCache) return provider;
    return new ChunkCache(provider, opts);
  }

  const api = {
    DEFAULT_CHUNK_SIZE,
    DEFAULT_MAX_CHUNKS,
    SparseByteProvider,
    BytesProvider,
    SliceProvider,
    NodeFileProvider,
    BlobProvider,
    HttpRangeProvider,
    HttpByteRangeProvider,
    ConcatProvider,
    ChunkCache,
    cached,
    preloadRangesFor,
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (typeof window !== 'undefined') window.byteProvider = api;
})();
