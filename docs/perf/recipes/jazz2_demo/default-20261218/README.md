# Jazz2 default startup preparation, 2026-12-18

UNREADY: no owned gameplay, normal game Quit, gameplay WASNAP/WARP or verified
restore. The normal browser renders Main Menu and automatic DEMO playback;
the disk guard closes before the queued New Game input. See the
[dated findings](../../../../re-notes/jazz2-default-gameplay-20261218.md).

Preparation: `scratch/perf-suite/jazz2-default-20261218/jazz2_demo/recipe.json`.
Validate with `node tools/perf-suite.js validate --suite=scratch/perf-suite/jazz2-default-20261218`.
It is not a runnable measurement row.

Recovery uses the existing registered `jazz2_demo` and unchanged original
`test/binaries/candidates/jazz-jackrabbit-2-demo-installer/` inputs. All44 files
are now present; `preflight.json` and `after-inputs.json` retain identities.
Commit4de1f5469 corrects only authentic `uninst.j2`'s declared size. Retain the
original20,069,847-byte installer; do not omit a missing file from the manifest
or synthesize its contents.

If the generated log is lost again, rerun normal original setup under a fresh
finite supervisor and free emulator slot. Use the actual observed dialog
sequence and commands in `install2-commands.jsonl`, default destination and
the offered optional dependency/shortcut choices. Export only `.j2` under
`c:\games\jazz2sw`; verify DDUnInst, destination,5,538 bytes and SHA-256
`d03c7242ae1fdf3b3e22d9b4e70b147231b660ce27babc8f70059c208e2c523d`
before a CREATE_NEW copy into the missing fixture. Never overwrite an existing
input or blindly rerun the old3540 mutating verification script.

The root run retains canonical source views, exact commands, the module digest,
normal browser driver and private captures. Use a fresh output directory and
correct actual Git pin; preserve normal clocks/ThreadsAuto and disk/RAM guards.
Do not replay the closed endpoint or label the attract-mode DEMO as gameplay.
No benchmark box was created and no performance gain is asserted.
