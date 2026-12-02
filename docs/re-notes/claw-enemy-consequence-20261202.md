# Captain Claw: original treasure consequence, 2026-12-02

Run `scratch/runs/20261202-claw-enemy-consequence/` establishes a new personally
visible treasure/score consequence for T-c2cdfca7. The unchanged original
registered `captain_claw_demo` runs inside the Windows 98 WebAssembly emulator;
guest input here is emulator compatibility work. No guest patch, forced state,
cheat, imported save, synthetic acknowledgement or emulator change was used.

## Observed consequence

I personally inspected all five complete 640×480 PNGs. At batch 1700,
`start.png` shows score **00000000**, health **100**, ammunition **10**.
`approach.png` at 1735 identifies the purple Officer by the crates and barrels.
`officer-before.png` at 1743 shows Claw airborne above that Officer, with the
ring immediately ahead; score remains zero. After two batches of ordinary
Right and three settling batches, `treasure-check.png` at 1748 shows score
**00001500** and a floating **1500** over Claw. `score-settled.png` at 1751
confirms score 1500 persists. Health stays 100 and ammunition stays 10.

The Officer remains present. No sword or firearm input was sent; enemy damage,
removal, level completion and Tier A promotion are not established. The route
reached the Officer corridor, then satisfied the assigned alternative through
ordinary treasure collection. The old firstOfficer geometry was only a hint.

## Exact original commands and closure

`game-command.json`, `intents.jsonl`, `commands.jsonl` and `game.log` retain the
actual command and all 28 request/ACK pairs. The maintained `test/run.js`
control-stdin route used cooperative threads, a frozen virtual clock,
10,000-block batches, explicit 100-ms batches, entropy 42, calendar
946684800000, 640×480 and repaint interval 1000000. In batches:

- Step 500; click Single Player at (320,233); step 1200 to 1700.
- Right 1700–1735; Space 1720–1725; capture the corridor at 1735.
- Right and Space 1735–1740; release both; settle to 1743 and inspect.
- Right 1743–1745; release; settle to 1748; inspect score consequence.
- Settle to 1751; inspect persistence; ordinary control `quit` acknowledged.

One actual original-game process ran under finite `tools/native-supervise.cjs`
and one free weighted emulator slot through the maintained slot launcher.
The supervisor ran 16:56:47.321–16:57:31.852 UTC, exited 0 with no signal or
leaked processes; game exit is independently 0. No external premature SIGTERM
occurred. The independent 1.7-GB disk guard did not trigger (minimum
1,785,573,376 bytes free); the 1.5-GB floor was preserved. Five captures total
less than 2.4 MB, below the 12-MB allowance. No endpoint is kept open.

A preparation error is retained under `prelaunch-refusal/`: an incorrect
DirectX source pathname interrupted admission, but the next shell command
nevertheless launched the controller. The runner correctly refused its missing
pinned module before compilation, guest execution or input (game exit 2;
supervisor exit 0, no leaks). That scope was closed. Corrected preparation
then admitted the single actual game above; this was not a restarted game.

## Build, source and media identity

Fresh full `flock /tmp/wine-build.lock bash tools/build.sh` passed. Admission
commit is `77816bb0418146721834297fb4d24e95b6d8b7a3`; the shared tree was dirty.
`source.patch` and `runtime-new.patch` retain relevant tracked changes and
untracked runtime source, with actual loaded source/read hashes logged by the
small task-local observer. This report adopts no foreign WIP.

The retained fresh `current.wasm` SHA-256 is
`f34cf84041de9f6d4aaf1c3136df8025ac0f528c278c74914bba201a45ccf64f`.
All 152 WATX input hashes were checked against fresh compiler facts before
launch. The DirectX input hash is the allowed
`cce23b527eb14a692fd322163c06cfb367982dcd5108d8052bca1f065940d0f7`.
Historical c343/08c54 modules and the rejected e5fa6a0d input were not executed,
rebuilt or replayed. Historical notes were text-only context.

Existing installer-produced `clawdemo.exe`, `clawdemo.rez` and `mss32.dll`
matched all three original gameplay-test SHA-256 pins; no media was fetched
or copied. `admission.json` records exact paths, sizes and hashes. The actual
module compilation and payload reads are retained, and final provenance checks
cover source, module and media. Recovery uses the recorded Git commit/patches,
the retained module and existing media by hash, not a source-tree archive.

## Perf-suite separation

The qualified canonical `scratch/perf-suite/captain_claw_demo/recipe.json`
still points to `clean-20261202/` and is byte-identical to admission. The
maintained loader still accepts it. This fresh gameplay has its own immutable
`enemy-consequence-20261202/captain_claw_demo/recipe.json`, using the maintained
`game-preparation` schema: explicit preparation loading passes and default
measurement loading refuses it. `perf-entry-check.json` records both checks.

No new snapshot, WARP, restore proof, replay qualification, CPU timing or FPS
exists for this route. No old timings are copied or rebound. This task proves
original gameplay consequence separately from historical replay qualification.
No bench box, public deployment, worker or source repair was created. Box ID,
state, expiry, creation/deletion times and stop receipt are all null.
