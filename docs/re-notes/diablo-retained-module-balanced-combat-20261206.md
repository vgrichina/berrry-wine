# Diablo S5460 retained-module recovery

Run `scratch/runs/diablo-retained-module-balanced-combat-20261206T062523/`
verifies the authorized module path relocation without changing shared build
artifacts or weakening snapshot checks. This is Windows 98 emulator compatibility
engineering; ordinary combat input stays inside the emulated game.

The exact retained module is
`scratch/runs/ut348-current-glide-visible-combat-20261206T002602/current.wasm`,
2,637,529 bytes, SHA-256
`d9c8673a86ce3431dbee2fea8d3d7d267a7d86bfffee55c32ece31fc227bb801`.
Adjacent `watx-facts.json` SHA-256 is
`b992412bac1dca1df8a9bd10756854b42146416a138c74ee06c5cd13024e0e07`;
its artifact hash binds it to this module. The retained module's layout stamp
also matches the runtime's generated region map. Current source differs from
two of the retained compile's 153 inputs; this historical compile is used by
reference, without asserting that current source reproduces its bytes.

`resume-relocated-exact.json` records the recovery argv. Its only change from
the selected S5460 recipe is the absolute `--wasm` path above. All other flags
and the snapshot path remain identical. Production `runFingerprint` produces
the same full canonical configuration for both recipes and matches the saved
META. The loader already excludes the module pathname while separately
requiring the exact module SHA; no loader support or code change is needed.

The snapshot remains
`scratch/runs/diablo-healthy-doorway-isolated-combat-20261206T055029/healthy-retreat.wasnap`,
SHA-256 `2f411f98a2dc3d78445836ac0287004c0673b7257cb92304d1128cb4581ebd4c`.
Offline container validation checks all 23 chunks and trailer, S5460, full
512 MiB, three instances with 4,411 globals each, and 19 host parts. This does
not itself establish a live restore or fresh health/target state.

The runtime is explicitly `/home/user/.nvm/versions/node/v24.18.1/bin/node`,
executable SHA-256
`f3432a45b03b2da0d270095fdd8813dc34cbea73f5fc8b18c7a384b7cf9b333a`,
with native zstd round-trip guards. Fresh transitive runtime/compiler/generated
and MIDI pins precede transport; actual module loads must match these pins.

## Live restore passed; shared disk guard stopped the original

One bounded 300-second admission acquired weighted slot 2 after about 169
seconds, after Heroes III released. Its calculated reserve was 36 MB above
1.5 GB: 25 MB for one checkpoint, 2 MB for fixtures, 1 MB for captures and
8 MB for logs/evidence. Two awaited harmless fixture scopes saved, restored,
checked every memory page and every saved global, qualified the exact read-only
queries and balanced numeric keyboard/mouse edges, and quit normally. Each
request admitted at most five total advances. Both native closures completed
before the sole original started. The fixture has one instance; the original
comparison independently verifies its three instances.

The sole original started at 06:30:33.059 UTC and reached S5460 frozen.
Strict live restore passed every byte of 536,870,912-byte memory and all
4,411 saved globals in each of three instances. The normal loader accepted
the snapshot and its host parts, and `game/01-restored.png` personally shows
the warrior in the saved doorway scene. This proves retained-path restoration
works; current mutable build changes did not prevent it.

At **06:30:37.824 UTC**, before any gameplay observation request, the native
disk guard measured **1,493,647,360 bytes free** and triggered SIGTERM. Its
receipt identifies `disk-guard` as the termination source and records both
tracked PIDs closed, no leak, both guest pipes EOF. Exit 0 after that signal
is not ordinary gameplay completion. The subsequent observation client
refused locally on the closed-scope guard before publishing any request;
no stale endpoint was contacted. No second original or retry occurred.

Thus the new concrete blocker is concurrent shared-disk exhaustion after
successful admission and exact restoration, rather than a module path or
fingerprint prerequisite. The observed drop exceeded the calculated output
reserve before any combat input or checkpoint. No actor responsible for
other disk writes is inferred. Fresh health/idle, target identity/occupancy
and numeric cursor were not queried. Zero original gameplay advances,
choices, attacks or new saves occurred; damage/kill and safe combat progress
remain unknown. The task is incomplete as combat work.

Evidence includes `offline-checkpoint.json`, `resume-relocated-exact.json`,
`fixture-gate.json`, `game-strict-restore.json`, original command ACKs,
`game-native/receipt.json`, sender audit and actual runtime load hashes.
Shared module/facts and all historical checkpoints remain untouched. No
maintained code, guest memory writes, broad dumps, WARP, workers, module/media
copies, cleanup campaign or remote boxes were used. Box ID/state/expiry/stop
receipt and performance CPU/FPS are null.
