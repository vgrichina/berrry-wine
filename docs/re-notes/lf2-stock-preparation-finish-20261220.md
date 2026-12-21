# LF2 original-stock preparation completion

Run: `scratch/runs/P0-P1-lf2-stock-preparation-finish-20261220/`.
Guest input and read-only game observations are Windows 98 emulator
compatibility engineering. This completes the released preparation WIP from
[the original-stock run](lf2-original-stock-current-20261220.md), whose
notes-only publication was `3d6fa9729`. Its browser/audio outcome is historical
evidence, not acceptance for the subsequently modified candidate script.

## Preparation changes

The candidate retains the original index instead of substituting the old
three-fighter profile. It verifies the original executable hash and the
3,445-byte index SHA-256
`e8775f08ba8b98e521ee2482ef187f4f73c6fcf602e560037d678107ffa53a70`.
Private exclusive staging and atomic rename replace payload files and the
manifest without overwriting pre-existing hardlinked inodes.

The new unit test preserves all authored index bytes, rows, CRLF and non-text
bytes, checks manifest paths and installer/system-file exclusions, and tests
both source/target hardlinks and recovery hardlinks for the index and manifest.
It is discovered as `test/test-little-fighter-2-preparation.js` in the unit tier;
the candidate remains in the explicit end-to-end tier.

The actual installed original also passes preparation into a private temporary
directory: all 517 payload entries are byte-identical with independent,
single-link inodes, and the rebuilt manifest has 517 valid guest paths. The
temporary payload is removed. All 518 shared installed entries, including the
existing manifest and restored stock index, retain their original bytes,
inodes and link counts. No overwrite, refetch or new game asset is needed.

## Candidate checks

The VFS hash expression now uses JSON string serialization for its nested
Windows path; the released WIP's nested literal lost its backslashes when
evaluated. Acceptance checks the full-stock index before any guest batch,
at least 245 live DirectDraw surfaces after loading, full-desktop screenshots,
textured arena frames and the existing movement/attack pixel-difference gate.

The CLI explicitly uses `--clock=batch --tick-ms-per-batch=200` as a
deterministic test setting. It does not measure normal-play performance.
Ordinary ESC must produce actual guest exit 0 and child exit 0 with both
stdout/stderr drained. The final consuming step may lack its ACK only when
the control client reports that exact drained exit 0; its missing reply is
retained in `gameplay-process.json`. Other request errors and ACK timeouts
remain failures. Failure cleanup sends native termination; it earns no Quit
credit. The script retains its CLI log and process result on success or failure.

## Validation and publication

The focused preparation, test discovery, immutable-source reader and
control-session lifecycle/deadline regressions pass. Syntax, no-Python and
tracked-test scratch-dependency checks pass. An initial local command used a
nonexistent `.js` name for the existing source-reader `.cjs` regression; the
command error and subsequent passing correct command are recorded.

The first build attempt at 17:39:47–17:39:52 failed because the runtime-only
Git reader rejects the build's `readdirSync(..., {withFileTypes:true})` call.
Its exit 1, log and cleanup receipt remain retained. Compilation and candidate
execution had not started. This was an invocation error, not a demonstrated
broken-main commit. No build gate was waived and no production helper was
changed to accommodate it.

After rejoining the preserved queue, the required normal command passed with
Node 24.18.1, all three emulator locks and the build lock:
`PATH=/home/user/.nvm/versions/node/v24.18.1/bin:$PATH flock /tmp/wine-build.lock bash tools/build.sh`.
This full build checked the actual shared working tree, including the 14
unadopted foreign diffs, and completed every gate. Its temporary module was
`f55969c4...`; it was never used as runtime acceptance. A subsequent locked
published-source compile reproduced `03de806d...` and exactly the expected
163 compiler-input hashes before the candidate began. Both build results and
the distinct input sets are recorded.

The actual modified candidate then passed against the existing original
installed seed. `LF2_INSTALLED_ROOT` selected the existing stock, while
`PREPARE_LF2_DEBUG_WEB=0` avoided rewriting the shared installation. The script
copied the seed privately and used its actual `--exe`, `--vfs-include=**/*`,
1024×768 screen and explicit deterministic batch-clock arguments. No new
installer execution is claimed.

The pre-first-batch VFS hash passed; full loading produced 245 live surfaces.
Personally reviewed captures show the textured stock arena, two human fighters
and a CPU fighter. The movement/attack interval changes 253,048 pixels; the
frames contain 3,757 and 4,079 colors. Ordinary ESC reports actual guest exit 0,
child exit 0, signal null and both stdout/stderr EOFs. The final consuming
request `lf276` has no ACK because the child exited; its exact
`run.js exited before replying to lf276 (exit 0)` error remains in the log and
process JSON. No timeout or missing reply alone earns a pass. Candidate,
native supervisor and outer scope exit 0, with no tracked leaks. All 30/53/8/7
tracked identities from the failed build/full build/published compile/candidate
scopes are absent. The candidate's temporary installation is removed.

The runtime source view pins published main plus only the two owned test changes;
the 14 foreign tracked diffs remain excluded and unchanged. All 163 compiler
inputs match the recorded `03de806d...` module. Evidence includes exact Git
identity, owned patches, media/source manifests and finite native receipts.

The earlier excluded reduced-index browser scope and missing-ACK CLI failure
remain in their original run; neither is relabeled as passing. This task does
not establish audio anew, a complete Tier A release, sustained crowded-scene
cadence, performance gain or a fixed-work perf-suite entry. Older reduced-profile
preparation guidance in `little-fighter-2.md` is superseded by these stock
checks. No remote box, worker or deployment is used; box ID, state, expiry and
stop receipt are all null. Stock compatibility grants no redistribution rights.
