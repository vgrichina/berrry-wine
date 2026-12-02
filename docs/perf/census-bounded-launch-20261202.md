# Original-game census storage admission — 2026-12-02

T-cdda2617: **no box allocated; zero new census trials.** A complete matched
Pharaoh cohort could not be admitted within the 60-MB evidence cap and local
storage guard, including a recheck after concurrent disk recovery.
Heroes III was not admitted. No CPU ranking, observer overhead, five-repetition
median or whole-corpus result is established. Evidence is retained in
`scratch/runs/20261202-census-bounded-launch/`; the earlier failed request and
inputs remain unchanged.

## Command contract and demonstrated client limitations

The public [Boat OpenAPI specification](https://boat.dev/openapi.yaml), fetched
at the time of this investigation, specifies `CommandRequest.timeoutSeconds`
as an integer in **1–600**. Its command endpoint description applies that cap
to detached requests too and documents HTTP 400 `invalid_timeout` outside the
range. Retained specification SHA-256:
`ce89aef5b934b64279f37f532f31e5dcddd74302c1abc8664d008b2c1ae9e7c6`.
The installed CLI help describes a different streaming behavior above 600;
this investigation uses the published HTTP request contract, not that CLI
claim. No new box was used to verify deployed command admission.

The prior request's `timeoutSeconds: 1200` exceeds that documented maximum.
This is now a demonstrated contract mismatch, but the **exact prior server
validation reason remains UNKNOWN**: that original error body was discarded.
No old box, command endpoint or file endpoint was contacted. Public metadata
fetch failures retain their nonsecret response bodies in this run; no API key
was read or sent.

`check-contract.cjs` uses authored offline transport fixtures against the
unchanged maintained `tools/bench-box.js`. It demonstrates that a 1,200,000-ms
argument emits the documented-invalid 1,200-second request, with no local
range rejection, and that an `invalid_timeout` response loses its code and
body. A 360,000-ms fixture emits 360 seconds and passes the existing command
identity checks. These are fixture results, **not an accepted remote launch**
or a recovery of the missing prior response. The helper matches `7df03a243`.

No maintained client or test was edited. Repair remains unqualified because
the required same-author actual original cohort cannot be run under the
current storage boundary. There is no oldFAIL/newPASS repair claim or full
build claim. A future admitted repair must bound launch requests to the
documented range, preserve sanitized nonsecret validation bodies, and maintain
finite execution/process identity and evidence-before-STOP guarantees. A
short HTTP observation timeout must not be interpreted as process termination.

## Measured compressed-evidence admission

The retained prior original Pharaoh SM163 sampled archive is 10,893,247 bytes,
SHA-256 `c4513043cc1b4f763683e65eee851c18c1831ac6b4c39c47b1b55c19bec3aa5f`.
Read-only, serial, in-memory compression measured its members; no engine or
game executed and no duplicate extraction or compressed archive was retained.

| Representation of this one prior trial | Bytes |
| --- | ---: |
| Raw regular members, 30 entries | 73,445,874 |
| Unique raw contents, 26 objects | 60,862,816 |
| Separate gzip streams for unique objects | 7,846,115 |
| Separate xz streams for unique objects | 5,359,432 |
| Aggregate unique-member tar, gzip | 7,853,386 |
| Aggregate unique-member tar, xz with 32-MiB dictionary | **3,258,332** |

The aggregate measurement improves substantially on independent compression.
Its complete member hashes and recovery source are recorded; the compressed
measurement itself was discarded after hashing because it duplicates the
retained source archive. These sizes characterize one **prior** SM sampled
trial. They do not measure V8, maps mode, cross-process deduplication or an
actual new cohort, and they are not a mathematical lower bound on future
compression.

Free space was 1,581,137,920 bytes at the first completed measurement, then
**1,576,198,144 bytes** at aggregate measurement: only **16,198,144 bytes**
above the required independent 1,560,000,000-byte guard. Five profiles at the
measured aggregate size project to 16,291,660 bytes before any V8, maps, bare,
metadata or receipt allocation. Ten SM nonplain profiles conservatively
budgeted at that size project to 32,583,320 bytes. These are planning
extrapolations, not measured cohort totals. No full 30-trial fit is established.

The bounded plan reserves at most **60,000,000 new local bytes**, requiring
at least 1,620,000,000 free bytes to reserve that allowance above the guard;
even this reserve would not itself prove a full cohort fits the cap. The
initial headroom could not admit that plan. Concurrent recovery by another
worker subsequently raised free space to about 1.648 GB during publication.
That removed the reserve/headroom objection, so admission was rechecked
against the unchanged 60-MB retention cap using the retained original V8
sampled profile. No other owner's evidence or dependencies were removed by
this worker. The 1.5-GB hard floor was preserved.

The original V8 archive is 51,072,944 bytes, SHA-256
`7989004dd239f007d83d453a319ed526a4a552d2e73537c69b2b6c2bc00ca6a3`.
`measure-v8.cjs` removes identical regular members and excludes regenerable
perf-inject ELF/data products before aggregate compression. Its xz subprocess
hit its **60,000-ms bound** (`ETIMEDOUT`, SIGTERM, PID 2021579 subsequently
absent) after emitting **9,560,064 bytes**. The stream is incomplete; no final
compressed size or hash is claimed. No duplicate extraction, partial archive
or raw derivative was retained. The immutable source archive remains intact;
this failed derivative compression was not retried.

Five V8 sampled profiles conservatively projected from that incomplete prefix,
plus five SM sampled profiles at the measured aggregate size, total
**64,091,980 bytes**, before maps, bare trials or independent receipts. This
is a planning extrapolation, not an actual cohort size or proof that every
possible compressor/cross-trial arrangement exceeds the cap. The prefix is a
size lower bound only for that particular uncompleted compression stream.
There is still **no established full-cohort fit within 60,000,000 bytes**;
allocation therefore remains refused despite recovered free space. The failed
compression receipt and the earlier admission measurements are all preserved.

If storage later admits the complete cohort, the intended retention scheme
is SHA-addressed unique closed raw members and a recoverable path/hash
manifest, compressed together, streamed as hash-verified unique parts directly
into one local archive without retained part copies or extraction. All unique
evidence must be retrieved and verified before STOP/ARCHIVED. This scheme has
only been measured offline here; no remote packer/cohort is qualified.

## Exact originals and retained SM re-decoding

The maintained loader re-admits unchanged Pharaoh recipe `61e59717` and H3
recipe `bba19fd0`; all pinned inputs are rehashed. Pharaoh's module remains
`390fa221b88ef47d25adeded291eff01ab3758ddf1f28270f45db5187e157625` and
H3's remains `5c5e300cfb045f5842e17748eeec199d31fdfa02c0a386402a4a7c2d9cacb89d`.
The existing endpoint expectations retain both 512-MiB memory shapes and all
4,323 globals in each of four/ten instances. H3 uses corrected signed RAW32
expectation words. Both the failed unsigned input and corrected unexecuted
input retain their prior hashes; no module, snapshot, WARP or observer gate
was changed. Static pin checks do not establish new actual endpoint passes.

`check-originals.cjs` also re-parses the **retained prior** original SM163
start/end jitdumps with the unchanged maintained collector. Both complete
dumps still bind 17,783 identical optimized ranges by actual prior module,
ELF, PID, function, tier, address and native-byte identity. Re-decoding the
same 677 prior samples reproduces 640,922,751 bound Wasm periods and
38,114,342 residual periods exactly. This adds **zero repetitions** and no
new post-sudo environment, native custody, strict FULL, complete END,
boundary/count or matched-overhead evidence. The earlier qualification and
its limitations remain in [the SM report](sm-original-profile-20261202.md).
No synthetic compilation window, capsule adapter, optimization or unmeasured
stack was introduced; Telegram table 3949 was not repeated.

## Verification and lifecycle

Read-only checks, without engines or box access:

```sh
node scratch/runs/20261202-census-bounded-launch/check-contract.cjs
node scratch/runs/20261202-census-bounded-launch/check-originals.cjs
node scratch/runs/20261202-census-bounded-launch/verify.cjs
```

The SM compression scripts reproduce the completed measurements without
retaining duplicates; the V8 script records an unqualified bounded attempt,
not a completed measurement. This is a documentation-only publication; no maintained code
changed and no emulator build was required. Git, source identities, the owned
document patch, verification receipts and the final artifact manifest preserve
the investigation. `result.json` is written last.

Box ID, state, creation, expiry, watchdog, STOP receipt and deletion are all
**null**. No box allocation, remote command, key access, old endpoint contact,
emulator/game execution, game-media download, recording, worker, public
deployment or automatic-review rejection occurred. The owned finite board
watcher is closed before final sealing; no runtime guard/watchdog was needed
because admission refused before allocation. The worker releases ownership
and stops with the census explicitly incomplete.
