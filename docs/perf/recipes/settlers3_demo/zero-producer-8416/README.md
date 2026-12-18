# Settlers III original demo, worker 8416

UNREADY: gameplay, owned action, normal Quit, gameplay WASNAP/WARP and restore proof remain unverified. No emulator repair or fixed original postfix was established.

The [investigation](../../../../re-notes/settlers3-zero-producer-8416-20261218.md) captures owning CPU TID1's first watched code-zero writer at PC0x7b378e, copying from0x8490000 across code and handler with unchanged mapping/fetch identity. Actual AV0xc0000005 at0x7b321e enters erasedhandler0x7b2e56; eight retained recursive frames descend828 bytes each. The upstream cause of zero output and terminal transfer to EIP0 remain UNKNOWN. All eight invalid VirtualFree operations still return0; previous decoder/SEH/JMP fixes remain intact. Fourteen generated/existing controls pass; none is a baselineFAIL/fixedPASS repair pair.

Recover with the existing unchanged81-file package, retained source-assets.json, Git and exact retained module/map plus run-local scripts in `scratch/runs/settlers3-zero-producer-8416-20261218/`. Follow ordinary SETUP/FileConverter/s3Demo. Two original scopes are CLOSED; the first diagnostic armed too early and was deliberately stopped, the corrected second reproduces premature exit. Third scope unused. Native0 cleanup is not gameplay or Quit.

Preparation: `scratch/perf-suite/settlers3-zero-producer-8416/settlers3_demo/recipe.json`. Validate with `node tools/perf-suite.js validate --suite=scratch/perf-suite/settlers3-zero-producer-8416`. Zero runnable entries, one UNREADY preparation; no benchmark or external box.
