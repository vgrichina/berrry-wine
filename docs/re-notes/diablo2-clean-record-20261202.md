# Diablo II demo: fresh named town and allocation-shadow recording blocker

2026-12-02, T-c2cdfca7 / T-797f7d86. Run evidence:
`scratch/runs/20261202-diablo2-clean-record/`.
Fresh original gameplay and snapshot verification pass. The tiny bounded
recording reaches END but strict FULL replay rejects its first shader compile.
The roughly 10,000 guest-ms recording is therefore **not qualified** and was
not attempted after the failed calibration. The perf suite remains preparation-only.

This work implements and tests the emulated Windows/DirectX contract for an
original Windows 98 game. Character text and mouse messages are ordinary guest
input. No real-user input capture, guest binary patch, Wine reference run,
historical capsule execution, benchmark box or public deployment occurred.

## Fresh admission

All original 25 installed media files were locally hashed against
`diablo2-fixtures-20261019.json` before execution. The fresh build used
`WINE_WAT_NAMES=1 flock /tmp/wine-build.lock bash tools/build.sh` and passed.
A separate task-local named compile retained the actual 152 compiler input
hashes and reads, compiler fingerprint, maps, base and snapshot twin.
The initial 90-second compiler-only attempt timed out before guest admission;
a separate bounded compile succeeded. No historical module was used.

| Item | Actual identity |
| --- | --- |
| Compiler fingerprint | `559b8fe961a0f3060e460b51099f9cc8f3eeb4d5ebae1f1dd01c5448dc3e313a` |
| Named base | `9ff1e81a2f7c973649231fb434ee916dcdb46fc025e743e12e57b5c8b4838b8d` |
| Snapshot twin | `390fa221b88ef47d25adeded291eff01ab3758ddf1f28270f45db5187e157625` |
| DirectX source, disk and committed HEAD | `cce23b527eb14a692fd322163c06cfb367982dcd5108d8052bca1f065940d0f7` |
| Region map | `3cb9fd246210376740060356236c14bdbf86de232061d7418222ad3278ac171e` |

Names were independently checked: 18,093 complete unique function names,
6,111 global names, and 4,323 mutable globals in the twin. All 302 actual
non-span compiler regions match the retained map. The hashes match the
published naming hints by verification, not substitution.
`module-admission.json`, `compiler-reads.jsonl`, `compiled-input-check.json`,
`compiler-names-validation.json`, and `paired-region-map-audit.json` hold the checks.

The runtime prepinned host/test/lib/tool sources, dependencies, fonts, system
files and media. Actual file/source reads and actual WASM compile/construction
were audited against those pins before consumption. Final
`loaded-provenance-audit.json` passes 4,698 actual loaded records and 12 actual
module audits, with zero disk-source drift at that audit. Git plus
`source.patch` and `runtime-new.patch` retain relevant working-tree differences.
Compiler, recorder and snapshot sources remained unchanged by this worker.

## Personally viewed gameplay and fresh snapshot

The fresh route used the current maintained gameplay test as source and the
historical notes as text only. WM_CHAR entered `TEST`; the Barbarian, NPC,
wagon, terrain and life/mana HUD were personally viewed. Act I loaded and the
ordinary ground click caused movement and camera displacement:
250,283 changed pixels versus 6,950 idle pixels over equal 44-batch intervals.
Selected evidence is `ordinary-fresh/04-character-named.png`,
`07-idle-a.png`, `08-after-ground-click.png`, and `control-evidence.json`.
The restored `acr4/C.png` was also personally viewed.

Fresh S is batch 3475. A/C ran 50 batches to 3525 with ordinary ground clicks:

```text
3479:mousemove:450:300,3481:mousedown:450:300,3483:mouseup:450:300,
3501:mousemove:250:180,3503:mousedown:250:180,3505:mouseup:250:180
```

A/C/R pass: full memory `52d26c8c:79fca865`, 202,621 crossings and identical
crossing digest; all 19 serialized host parts, including the complete run-loop
object, match exactly. End PNG MD5 is `54a771313c28734079de3be569b9c654`.
All 22 non-META snapshot chunks match on roundtrip, with independent SHA-256
receipts in `roundtrip-nonmeta-audit.json`. Actual saved S/C clock states
reconstruct 695,685 to 705,685 guest milliseconds: 10,000 ms. This qualifies
the snapshot continuation, not a WARP measurement.

Earlier harness scopes are retained and closed: a wrong adapter path failed
before WASM; explicit screen arguments refused fingerprint equality; a scope
was stopped after discovering duplicate snapshot-load arguments use the first
value; saving at 3479 measured a different armed crossing interval from 3475.
The final run-local verifier replaces the duplicate seed argument and aligns
S with the restored census start at 3475. Production snapshot code and all
comparison checks remained intact. All scopes have finite supervision and
no leaked processes; no stale control endpoint was reused.

## Tiny calibration and precise causal blocker

The maintained allocation-aware recorder was used with heavy/impure imports,
full pure-import probes, no writer promotion, all globals, and strict FULL.
The seed policy covers all 489 actual live snapshot allocation records plus
observed 16-byte window-rect destinations: 458 outward-rounded 64-KiB chunks
(30,015,488 bytes). Both endpoints of subsequent host allocations are observed;
3,115 mappings were recorded. No guessed ranges or hash exclusions were added.
The historical 512-MiB-per-nested-call heavy attempt was not repeated.

Calibration 3475..3477 has complete END, one 90,871,256-byte segment,
25,184 export calls, 6,011 imports, 26 guest `run` calls, three instances and
three MARKs. Its SHA-256 is
`c6f5d27e3a7f6383bcf48f09b2f11a09feae413cc02159b27bcbbefc5be93d77`.
Independent grammar/segment/count auditing passes. Strict FULL replay fails:

```text
event 7994 (word 22096287, after batch 3475):
export d3d_shader_vm_compile returned 0x0, recorded 0xa5a0e9c
```

The causal chain is retained in `calibration-first-shader.json` and
`calibration-causal-replay.json`:

1. `guest_alloc(2464)` returns guest 2094099268. Both mapping endpoints establish
   contiguous WASM bytes 171522884..171525347.
2. The allocator zeroes this newly covered block. For example, IR header offset
   4 is 1 before allocation and 0 afterward in the actual replay diagnostic.
3. Coverage is added after the mapping exports. The earlier allocator's
   post-export absorb used the old ranges, leaving the shadow's old header.
4. The host copies an IR header whose bytes match that stale shadow. Only the
   four-byte `RISD` magic differs and is emitted as MEM before compilation.
   Replay retains zeros in the other header fields and returns zero.

`allocation-shadow-fixture.cjs` independently reproduces this recorder contract
using a tiny synthetic allocator and consumer, with no game/media execution.
An initially uncovered word is nonzero at SNAP, zeroed by allocation, and
restored by the host. Allocation-aware ranges omit the restoration and strict
replay rejects the consumer; unchanged FULL export scans pass with identical
recorded/replayed full-memory hashes. The fixture's first harness invocation
omitted the replay parser dependency and closed with an assertion; the
corrected separate finite scope reproduces the intended causal failure.
No production recorder/compiler/snapshot patch was made: those sources are
explicitly read-only for this task.

`independent-clock-presentation-audit.json` independently parses the actual
presentation getter through its named wrapper to its global. All three
instance start values match S GLOB and recorded all-global endpoints; end
values match the recorded all-global endpoint, actual XRET and runtime ledger:
main 162→163, T1 0→0, T2 0→0. Actual calibration clock boundaries advance
400 guest-ms. Three MARKs represent one observed presentation, not three
frames. These are consistent original observations; replay failed before END,
so neither a replay-verified presentation denominator nor all-global end
qualification is claimed. No CPU/FPS or wall-time performance was measured.

## Preparation and recovery

Canonical `scratch/perf-suite/diablo2_demo/recipe.json` and immutable
`clean-named-20261202/immutable-preparation.json` have SHA-256
`929a8401ff1cf82eebd0ea1aefa912ebd95af295b78fbd487d4b5ba339b30d4a`.
The maintained loader accepts preparation explicitly and refuses it as a
measurement by default. `preparation-evidence.json` inventories exact fresh
artifacts and recovery instructions. Historical canonical files remain
preserved and excluded; the superseded recipe is retained as text.

The next required work is an authorized, focused recorder contract change
that reconciles newly covered allocation shadow state without absorbing
pending host writes. Test both allocator stores and host writes before the
second endpoint. Then repeat tiny FULL calibration before any new 50-batch
recording. Do not repair this with unseen range guesses, dropped probes,
loose returns, writer promotion or weaker hashes. No quiet benchmark is queued.

Only necessary unique seed/module/calibration evidence and selected screenshots
are retained; redundant or unqualified derived snapshots were removed after
hashing, with recovery receipts. No source-tree/media copy or frame series was
created. Box ID/state/expiry/create/delete/stop receipt are all null.
