# Heroes III exact proof storage recovery, 7744

This is reversible storage maintenance for closed emulator proof artifacts.
Original 7200/7408 bodies, every original path, the literal inventory and the
7408 failed result remain unchanged. No old game or endpoint resumed. Current
copies are **shared**, not physically independent.

Evidence and permanent donors are retained in
`scratch/runs/heroes3-compact-corpus-transport-20261217T7744/`.
Never prune `donors-memory/`, `donors-parts/`, their `KEEP` files, or the two
recovery manifests. Donor files are mode0400; donor directories are mode0500.
Git archives this recipe and source, not the binary proof data.

`memory-dedup-recovery.json` records all eight original MARK/END paths, original
inode/mode/mtime/allocation, privileged descriptor censuses, comparisons and the
new donor identity. The paths are `native-MARK.mem.gz` and `native-END.mem.gz`
in each of these directories:

- `scratch/runs/heroes3-branch-clock-corpus-20261217T7200/record/`
- `scratch/perf-suite/heroes3_demo/branch-clock-7200/heroes3_demo/proof/record/`
- `scratch/runs/heroes3-uopgate-20261217T7408/record/`
- `scratch/runs/heroes3-uopgate-20261217T7408/original-check/`

The protected donor is `donors-memory/5eef86d4d071fd857f00a4ebbaeae075937af239505caa72494d0fff7c356b81.mem.gz`:
26233360 bytes, SHA-256 `5eef86d4d071fd857f00a4ebbaeae075937af239505caa72494d0fff7c356b81`.
All eight paths were compared every byte and SHA before replacement, then
verified again. Two privileged UID0 descriptor censuses found no open target
and no errors. The new donor was read back and the recovery recipe fsynced
before atomic hardlink replacement. Original inodes2848314/2848317 were distinct;
the resulting inode has nine links, including its permanent donor.

`parts-dedup-recovery.json` records five additional fully enumerated groups,
including every original path, full byte comparisons and protected donors:

| Donor SHA-256 (`donors-parts/<SHA>.bytes`) | Bytes | Original paths |
| --- | ---: | ---: |
| `23fe92fc2b39ced4bf976dfbdde022e19ca9c7bc6558feba75ccb428bc039d03` | 2645843 | 2 |
| `8b793bb67701609365855b764378f624741a164c2b16a81bb4a19e33e8f96c9c` | 274089 | 3 |
| `12f0dd0418218b657abb69d5570760f2fa11185b8cad610adf046d5aeb50de0a` | 2645844 | 3 |
| `254ed844ab5e3dff123d6acdf51dbc0ea53d1a6512e50516ed1dfe9bd8ae2c0f` | 583850 | 3 |
| `b740a9558f5f7a269dabab5092d8285862e12b506a55a9ad48df36cc8eb8895b` | 6588538 | 2 |

These are original report parts, reports, named PNGs and actual-instance
journals. Every field and byte remains; none was reserialized or transformed.
Already shared coordinator2122 files, hidden-link groups, protected donors and
actively owned groups were excluded.

The operations closed0 in0.649s and0.213s under independent110+5s watchdogs,
with all three exclusion locks independently reacquired and released afterward.
Exact allocated **data** reclaimed was26238976+16248832=42487808 bytes. Metadata
savings are excluded. This does not establish a new game capture's fit.

An actual NEW independent-file recovery passed (`memory-donor-NEW-recovery.json`):
all26233360 bytes, SHA, fsync, a different inode/nlink1, minimum free disk
1513185280 bytes. The recovered duplicate was retired after verification; its
exact immutable donor remains. An earlier nonblocking lock refusal started no
recovery child and produced no temporary output.

For recovery, use a NEW nonexistent destination and current peer reservations.
The following Node24 procedure retains the source, bounds allocation before
copying, fsyncs, and compares every recovered byte and SHA. Run it under a finite
watchdog. Substitute one donor, its byte count/SHA above, and the measured sum
of other remaining reservations; never overwrite an original alias.

```js
// node recover.cjs DONOR NEW_PATH BYTES SHA256 OTHER_REMAINING_BYTES
const fs = require('node:fs'), path = require('node:path');
const crypto = require('node:crypto'), assert = require('node:assert/strict');
const [source, destination, n, expected, remaining] = process.argv.slice(2);
const bytes = Number(n), peers = Number(remaining), due = Date.now() + 60000;
assert(Number.isSafeInteger(bytes) && bytes > 0 && bytes <= 32 * 1024 * 1024);
assert(Number.isSafeInteger(peers) && peers >= 0 && /^[a-f0-9]{64}$/.test(expected));
assert(fs.lstatSync(source).isFile() && fs.statSync(source).size === bytes);
assert(!fs.existsSync(destination));
const disk = fs.statfsSync(path.dirname(destination));
assert(disk.bavail * disk.bsize - Math.ceil(bytes / disk.bsize) * disk.bsize
  - peers - 1048576 > 1500000000);
fs.copyFileSync(source, destination, fs.constants.COPYFILE_EXCL);
const target = fs.openSync(destination, 'r'), original = fs.openSync(source, 'r');
const a = Buffer.alloc(65536), b = Buffer.alloc(65536), h = crypto.createHash('sha256');
let length = 0, accepted = false;
try {
  fs.fsyncSync(target);
  for (;;) {
    assert(Date.now() < due);
    const x = fs.readSync(original, a, 0, a.length, null);
    const y = fs.readSync(target, b, 0, b.length, null);
    assert.equal(x, y); if (!x) break;
    assert(a.subarray(0, x).equals(b.subarray(0, y)));
    h.update(b.subarray(0, y)); length += y;
  }
  assert.equal(length, bytes); assert.equal(h.digest('hex'), expected);
  accepted = true;
} finally {
  fs.closeSync(target); fs.closeSync(original);
  if (!accepted) fs.unlinkSync(destination);
}
```

The literal old7200 inventory remains SHA-256
`06cffcae3125a7f04bb05f9b00ea69180680f2a0bce1033bacdf0f85068b5cbe`;
old7408 `result.json` remains
`b9db6e06e2bbe0f1f9218151c5c4332fcc276332f58514752e1cef30c01dc643`.
Historical inode/mtime entries remain historical; do not rewrite inventories.
