'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const zlib = require('node:zlib');
const format = require('../lib/snapshot/format');
const wasm = require('../lib/snapshot/wasm-state');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'snapshot-format-'));
const file = path.join(dir, 'state.wasnap');
const saved = zlib.zstdCompressSync;
const savedDecompress = zlib.zstdDecompressSync;
try {
  // Bound decoder output by the advertised size before accepting decoded data.
  (function declaredLengthTests(format, file, zlib) {
    const assert = require('node:assert/strict');
    const fs = require('node:fs');
    const { MAX_LENGTH } = require('node:buffer').constants;
    const originalInflate = zlib.inflateSync;
    const originalCompress = zlib.zstdCompressSync;
    const originalZstd = zlib.zstdDecompressSync;
    let checks = 0;
    const failures = [];
    const check = (name, fn) => { checks++; try { fn(); } catch (e) { failures.push(`${name}: ${e.message}`); } };
    // 8192 is only a tiny authored witness size, never an application limit.
    const codecs = [2];
    if (typeof originalCompress === 'function' && typeof originalZstd === 'function') codecs.push(1);
    try {
      for (const codec of codecs) {
        zlib.zstdCompressSync = codec === 2 ? undefined : originalCompress;
        const method = codec === 2 ? 'inflateSync' : 'zstdDecompressSync';
        const decode = codec === 2 ? originalInflate : originalZstd;
        for (const length of [0, 1, 8192]) {
          const data = Buffer.alloc(length, 65);
          format.writeSnapshot(file, [{ tag: 'DATA', data, compress: true }]);
          const valid = fs.readFileSync(file);
          assert.equal(valid[16], codec);
          for (const verify of [true, false]) {
            let options, returned;
            zlib[method] = (input, opts) => { options = opts; const result = decode(input, opts); returned = codec === 2 ? result.buffer.length : result.length; return result; };
            check(`codec${codec} exact ${length} verify=${verify}`, () => {
              assert.deepEqual(format.readSnapshot(file, { verify })[0].data, data);
              assert.equal(options?.maxOutputLength, Math.max(1, length));
              assert.equal(returned, length);
            });
          }
          if (length === 1) for (const verify of [true, false]) {
            const bytes = Buffer.from(valid); bytes.writeUInt32LE(0, 20); fs.writeFileSync(file, bytes);
            check(`codec${codec} nonempty advertised empty verify=${verify}`, () => {
              assert.throws(() => format.readSnapshot(file, { verify }), /length mismatch/);
            });
          }
          if (length === 8192) for (const declared of [0, 1]) for (const verify of [true, false]) {
            const bytes = Buffer.from(valid); bytes.writeUInt32LE(declared, 20); fs.writeFileSync(file, bytes);
            let options, returned = false, decoderError;
            zlib[method] = (input, opts) => { options = opts; try { const result = decode(input, opts); returned = true; return result; } catch (e) { decoderError = e; throw e; } };
            check(`codec${codec} underdeclared ${declared} verify=${verify}`, () => {
              assert.throws(() => format.readSnapshot(file, { verify }), /length mismatch|larger than/i);
              assert.equal(options?.maxOutputLength, Math.max(1, declared));
              assert.equal(returned, false, 'decoder must refuse before returning expanded output');
              assert.equal(decoderError?.code, 'ERR_BUFFER_TOO_LARGE');
            });
          }
        }
        // Probe header boundaries without allocating the advertised output.
        format.writeSnapshot(file, [{ tag: 'DATA', data: Buffer.from('x'), compress: true }]);
        const base = fs.readFileSync(file);
        for (const verify of [true, false]) {
          for (const value of [...new Set([BigInt(MAX_LENGTH) + 1n, BigInt(Number.MAX_SAFE_INTEGER), 1n << 53n, (1n << 64n) - 1n])].filter(n => n > BigInt(MAX_LENGTH))) {
            const bytes = Buffer.from(base); bytes.writeBigUInt64LE(value, 20); fs.writeFileSync(file, bytes);
            let calls = 0; zlib[method] = () => { calls++; throw new Error('decoder reached'); };
            check(`codec${codec} unsupported rawLen ${value} verify=${verify}`, () => {
              assert.throws(() => format.readSnapshot(file, { verify }), /snapshot:.*raw length/);
              assert.equal(calls, 0);
            });
          }
          const bytes = Buffer.from(base); bytes.writeBigUInt64LE(BigInt(MAX_LENGTH), 20); fs.writeFileSync(file, bytes);
          const sentinel = new Error('representable boundary decoder sentinel'); let options;
          zlib[method] = (input, opts) => { options = opts; throw sentinel; };
          check(`codec${codec} representable maximum verify=${verify}`, () => {
            assert.throws(() => format.readSnapshot(file, { verify }), e => e === sentinel);
            assert.equal(options?.maxOutputLength, MAX_LENGTH);
          });
        }
        zlib[method] = decode;
      }
      // Availability refusal is exercised even when no native codec is installed.
      format.writeSnapshot(file, [{ tag: 'DATA', data: Buffer.from('x'), compress: false }]);
      const unavailable = fs.readFileSync(file); unavailable[16] = 1; fs.writeFileSync(file, unavailable);
      zlib.zstdDecompressSync = undefined;
      for (const verify of [true, false]) check(`unavailable native zstd verify=${verify}`, () => {
        assert.throws(() => format.readSnapshot(file, { verify }), /requires a Node host with zstd support/);
      });
    } finally {
      zlib.inflateSync = originalInflate;
      zlib.zstdCompressSync = originalCompress;
      zlib.zstdDecompressSync = originalZstd;
    }
    console.log(JSON.stringify({ declaredLengthChecks: checks, codecs, nativeZstd: codecs.includes(1) ? 'tested' : 'unavailable; not tested', failures }, null, 2));
    assert.deepEqual(failures, [], 'declared raw length enforced during decoding');
  })(format, path.join(dir, 'declared-length.wasnap'), zlib);

  // Outer WEND framing is mandatory even when digest verification is disabled.
  (function trailerTests(format, file, zlib) {
    const trailerFailures = [];
    let trailerChecks = 0;
    const check = (name, fn) => {
      trailerChecks++;
      try { fn(); } catch (error) { trailerFailures.push(`${name}: ${error.message}`); }
    };
    // Generic containers need no session schema. Test raw and explicitly portable
    // compressed DATA, including empty containers and empty chunk payloads.
    const savedCodec = zlib.zstdCompressSync;
    zlib.zstdCompressSync = undefined;
    try {
      for (const compress of [false, true]) {
        const data = Buffer.from('tiny DATA');
        const entries = [{ tag: 'DATA', data, compress }, { tag: 'DATA', id: 'empty', data: Buffer.alloc(0), compress }];
        for (const chunks of [[], entries]) {
          format.writeSnapshot(file, chunks);
          const valid = fs.readFileSync(file);
          const trailerStart = valid.length - 36;
          assert.equal(valid.toString('latin1', trailerStart, trailerStart + 4), 'WEND');
          if (chunks.length) assert.equal(valid[16], compress ? 2 : 0);
          for (const verify of [true, false]) {
            const label = `chunks=${chunks.length}, compress=${compress}, verify=${verify}`;
            const read = bytes => { fs.writeFileSync(file, bytes); return format.readSnapshot(file, { verify }); };
            check(`valid ${label}`, () => assert.deepEqual(read(valid).map(c => [c.tag, c.id, c.data]), chunks.map(c => [c.tag, c.id || '', c.data])));
            // All incomplete trailer prefixes: no marker, partial marker, and
            // every digest length 0..31. Payload and chunk hashes stay valid.
            for (let length = 0; length < 36; length++) {
              check(`trailer prefix ${length}, ${label}`, () => assert.throws(
                () => read(valid.subarray(0, trailerStart + length)),
                length < 4 ? /snapshot: truncated file/ : /snapshot: truncated trailer/));
            }
            for (const suffix of [Buffer.from([0]), Buffer.from('damaged-suffix'), valid, valid.subarray(trailerStart)]) {
              check(`suffix ${suffix.length}, ${label}`, () => assert.throws(
                () => read(Buffer.concat([valid, suffix])), /snapshot: trailing bytes/));
            }
            for (let index = 0; index < 4; index++) {
              const corrupt = Buffer.from(valid); corrupt[trailerStart + index] ^= 1;
              check(`marker byte ${index}, ${label}`, () => assert.throws(() => read(corrupt)));
            }
            // Hash opt-out still accepts a complete, exactly terminated trailer
            // with a wrong digest. It does not opt out of structural framing.
            for (let index = 0; index < 32; index++) {
              const corrupt = Buffer.from(valid); corrupt[trailerStart + 4 + index] ^= 1;
              check(`digest byte ${index}, ${label}`, () => {
                if (verify) assert.throws(() => read(corrupt), /snapshot: trailer digest mismatch/);
                else assert.equal(read(corrupt).length, chunks.length);
              });
            }
          }
        }
      }
    } finally { zlib.zstdCompressSync = savedCodec; }
    assert.deepEqual(trailerFailures, [], 'outer trailer framing refusals');
    console.log(`PASS outer trailer framing: ${trailerChecks} checks, empty/raw/portable DATA, every incomplete trailer prefix, suffixes, marker and digest bytes, both verification modes`);
  })(format, path.join(dir, 'trailer.wasnap'), zlib);
  // HOST framing is relative to the supplied view, including when a raw
  // container chunk shares its backing allocation with the WEND trailer.
  const emptyHost = format.encodeHost({}, []);
  assert.deepEqual(format.decodeHost(emptyHost), { json: {}, blobs: [] });
  const hostBytes = format.encodeHost({}, [Uint8Array.of(1, 2, 3)]);
  const withEmptyBlobs = format.encodeHost({ text: 'é' }, [new Uint8Array(0), Uint8Array.of(7), new Uint8Array(0)]);
  assert.deepEqual(format.decodeHost(withEmptyBlobs), {
    json: { text: 'é' }, blobs: [new Uint8Array(0), Uint8Array.of(7), new Uint8Array(0)],
  });
  const paddedHost = Buffer.concat([Buffer.from('prefix'), hostBytes, Buffer.from('suffix')]);
  assert.deepEqual(format.decodeHost(paddedHost.subarray(6, 6 + hostBytes.length)), {
    json: {}, blobs: [Uint8Array.of(1, 2, 3)],
  });
  const hostFailures = [];
  const hostReject = (name, data, pattern = /snapshot: truncated HOST /) => {
    try { assert.throws(() => format.decodeHost(data), pattern, name); }
    catch (error) { hostFailures.push(`${name}: ${error.message}`); }
  };
  // Exactly the reviewed 14-byte payload: count=1, len=3, no blob bytes.
  const overlap = hostBytes.subarray(0, 14);
  assert.equal(overlap.length, 14);
  assert.equal(overlap.readUInt32LE(6), 1);
  assert.equal(overlap.readUInt32LE(10), 3);
  const overlapFile = path.join(dir, 'host-overlap.wasnap');
  format.writeSnapshot(overlapFile, [{ tag: 'HOST', data: overlap, compress: false }]);
  const verifiedHost = format.readSnapshot(overlapFile)[0].data;
  assert.equal(verifiedHost.length, 14);
  assert.equal(Buffer.from(verifiedHost.buffer, verifiedHost.byteOffset + 14, 3).toString(), 'WEN');
  hostReject('verified HOST must not consume WEND', verifiedHost);
  const overlapBacking = Buffer.concat([Buffer.from([99]), overlap, Buffer.from('XYZ')]);
  hostReject('HOST must not consume backing bytes outside subarray', overlapBacking.subarray(1, 15));
  // Every incomplete prefix: JSON length, JSON span, count, blob length,
  // and blob data. Repeat with all missing bytes present outside the view.
  for (let end = 0; end < hostBytes.length; end++) {
    hostReject(`truncated HOST prefix ${end}`, Buffer.from(hostBytes.subarray(0, end)));
    hostReject(`bounded HOST view ${end}`, paddedHost.subarray(6, 6 + end));
  }
  const oversizedJson = Buffer.from(emptyHost);
  oversizedJson.writeUInt32LE(0xffffffff, 0);
  hostReject('oversized JSON span', oversizedJson);
  const oversizedCount = Buffer.from(emptyHost);
  oversizedCount.writeUInt32LE(0xffffffff, 6);
  hostReject('blob count without length entries', oversizedCount);
  const oversizedBlob = Buffer.from(hostBytes);
  oversizedBlob.writeUInt32LE(0xffffffff, 10);
  hostReject('oversized blob span', oversizedBlob);
  hostReject('HOST suffix', Buffer.concat([emptyHost, Buffer.from([0])]), /snapshot: trailing HOST bytes/);
  hostReject('HOST suffix after blobs', Buffer.concat([withEmptyBlobs, Buffer.from('suffix')]), /snapshot: trailing HOST bytes/);
  assert.deepEqual(hostFailures, [], 'HOST framing refusals');
  console.log('PASS HOST framing: verified trailer overlap, supplied views, all truncated fields, suffixes and valid empty/blob controls');
  // Bounded guest-like memory: zero, patterned and sparse pages.
  const memory = new WebAssembly.Memory({ initial: 4 });
  const bytes = new Uint8Array(memory.buffer);
  for (let i = 65536; i < 131072; i++) bytes[i] = i % 251;
  bytes[196609] = 77;
  const expected = Buffer.from(bytes);
  const chunks = [{ tag: 'MEMM', id: '', data: wasm.saveMemory(memory).data, compress: true },
    { tag: 'HOST', id: 'state', data: format.encodeHost({ batch: 7 }, [bytes.subarray(65536, 66560)]), compress: true },
    { tag: 'META', id: '', data: Buffer.from('{"batch":7}'), compress: false },
    { tag: 'GLOB', id: '', data: Buffer.alloc(0), compress: true }];
  const firstLens = 16, firstHash = 36, firstPayload = 68;
  const roundtrip = () => {
    const restored = format.readSnapshot(file);
    assert.deepEqual(restored.map(c => [c.tag, c.id, c.data]), chunks.map(c => [c.tag, c.id, c.data]));
    bytes.fill(123);
    wasm.restoreMemory(memory, restored[0].data);
    assert.deepEqual(Buffer.from(bytes), expected, 'complete restored memory including skipped zero pages');
    const host = format.decodeHost(restored[1].data);
    assert.deepEqual(host.json, { batch: 7 });
    assert.deepEqual(Buffer.from(host.blobs[0]), expected.subarray(65536, 66560));
  };
  zlib.zstdCompressSync = undefined;
  format.writeSnapshot(file, chunks);
  assert.ok(fs.statSync(file).size < 4096, 'representative memory and host chunks compress to <4 KiB');
  assert.equal(fs.readFileSync(file)[firstLens], 2, 'compression without zstd uses explicit portable codec 2');
  roundtrip();
  const portable = fs.readFileSync(file);
  // Author a tiny codec2 chunk. Preserve its decoded length and both hashes
  // while adding unread bytes *inside* the declared compressed payload.
  const suffixFile = path.join(dir, 'suffix.wasnap');
  const tinyData = Buffer.from(Array.from({ length: 256 }, (_, i) => i));
  format.writeSnapshot(suffixFile, [{ tag: 'DATA', data: tinyData, compress: true }]);
  const tiny = fs.readFileSync(suffixFile);
  const storedLen = tiny.readUInt32LE(firstLens + 12);
  const payloadEnd = firstPayload + storedLen;
  for (const opts of [undefined, { verify: false }]) {
    assert.deepEqual(format.readSnapshot(suffixFile, opts)[0].data, tinyData);
  }
  for (const [name, suffix] of [
    ['one unread byte', Buffer.from([0x7f])],
    ['second zlib stream', zlib.deflateSync(Buffer.from('second'))],
  ]) {
    const corrupt = Buffer.concat([tiny.subarray(0, payloadEnd), suffix, tiny.subarray(payloadEnd)]);
    corrupt.writeUInt32LE(storedLen + suffix.length, firstLens + 12);
    // The old inflate-only reader sees the original bytes and valid hashes.
    assert.deepEqual(zlib.inflateSync(corrupt.subarray(firstPayload, payloadEnd + suffix.length)), tinyData);
    fs.writeFileSync(suffixFile, corrupt);
    for (const opts of [undefined, { verify: false }]) {
      assert.throws(() => format.readSnapshot(suffixFile, opts), /chunk DATA\/ compressed length mismatch/,
        `${name}, verify=${opts?.verify !== false}`);
    }
  }
  const reject = (mutate, pattern, opts) => {
    const corrupt = Buffer.from(portable); mutate(corrupt); fs.writeFileSync(file, corrupt);
    assert.throws(() => format.readSnapshot(file, opts), pattern);
  };
  reject(b => { b[firstPayload] ^= 0xff; }, /header|compression|data|check/i);
  reject(b => { b[firstPayload + b.readUInt32LE(firstLens + 12) - 1] ^= 1; }, /data check/i);
  reject(b => b.writeUInt32LE(1, firstLens + 4), /length mismatch/);
  reject(b => b.writeUInt32LE(b.length, firstLens + 12), /truncated chunk/);
  reject(b => { b[firstHash] ^= 1; }, /chunk MEMM\/ digest mismatch/);
  reject(b => { b[b.length - 1] ^= 1; }, /trailer digest mismatch/);
  reject(b => { b[firstLens] = 99; }, /unknown codec 99/);
  reject(b => b.writeUInt32LE(99, 4), /format version 99/);
  reject(b => b.writeUInt32LE(1, firstLens + 4), /length mismatch/, { verify: false });
  fs.writeFileSync(file, portable.subarray(0, firstPayload + 1));
  assert.throws(() => format.readSnapshot(file), /truncated chunk/);
  format.writeSnapshot(file, chunks.map(c => ({ ...c, compress: false })));
  assert.equal(fs.readFileSync(file)[firstLens], 0, 'legacy raw codec 0');
  roundtrip();
  if (typeof saved === 'function') {
    zlib.zstdCompressSync = saved;
    format.writeSnapshot(file, chunks);
    assert.equal(fs.readFileSync(file)[firstLens], 1, 'legacy zstd codec 1');
    roundtrip();
    zlib.zstdDecompressSync = undefined;
    assert.throws(() => format.readSnapshot(file), /requires a Node host with zstd support/);
    zlib.zstdDecompressSync = savedDecompress;
    fs.writeFileSync(file, portable);
    roundtrip();
  }
  console.log(`PASS snapshot format ${process.version}: portable=${portable.length}B, complete restore, raw${saved ? ', zstd' : ''}, corruption/length/hash rejection`);
} finally {
  zlib.zstdCompressSync = saved;
  zlib.zstdDecompressSync = savedDecompress;
  fs.rmSync(dir, { recursive: true, force: true });
}
