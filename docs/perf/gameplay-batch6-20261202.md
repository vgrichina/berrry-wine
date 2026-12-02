# Quiet gameplay benchmark batch 6 — 2026-12-02

**No benchmark box was created and no timing was accepted.** Both requested new
capsules, Commandos and the fully released Homeworld capsule, fail the explicit
exclusion of modules derived from rejected GetCaps WIP. Evidence:
`scratch/runs/20261202-bench-gameplay-batch6/`, assignment T-797f7d86.

The independent read-only admission checks inspect each producer's retained
compiler facts and compiler-input check, hash the retained base and canonical
replay modules, verify the canonical recipe/module/source-patch/evidence pins,
and pin the released producer result and publication. They do not execute or
instantiate the modules. Both compiler inventories record
`src/09a8-handlers-directx.wat` SHA-256
`e5fa6a0dd880ee3413005fe60f8303d8397f104c3c6c8c65aadbe45e9078427f`,
the task-excluded rejected GetCaps input. Each producer's compiler-input check
also records this exact expected and actual hash. The tracked HEAD source hashes
to `cce23b527eb14a692fd322163c06cfb367982dcd5108d8052bca1f065940d0f7`.
The earlier Alpha Centauri admission independently corroborates that exclusion;
its receipt is pinned in this run. Producer strict replay success does not waive
this source provenance restriction.

| Capsule | Canonical recipe SHA-256 | Base module SHA-256 | Replay module SHA-256 | Admission |
| --- | --- | --- | --- | --- |
| Commandos | `b9cd67d538f1bc7373ee4eb3645b4b2cfee2baaea5c19aee6f9e736808cc3770` | `7c221afebdf8052d85667f61c2d2fa849b1350db56ada351abd61e6c09c26679` | `d19851a9432971c72ccbf610778b8f46bcf1171ee09d5342c5f8fc445f5d4ee9` | Refused: excluded compiled input |
| Homeworld | `de46a5c5c7d76c7c99f17bda3212e01840607b08a258573dfbbf60cbed312bff` | `7c221afebdf8052d85667f61c2d2fa849b1350db56ada351abd61e6c09c26679` | `d19851a9432971c72ccbf610778b8f46bcf1171ee09d5342c5f8fc445f5d4ee9` | Refused: excluded compiled input |

`selection.json` freezes the decision before any allocation: no execution
selection. Total Annihilation and Pharaoh remain the requested nonpublic
controls, with their recipe identities pinned, but two controls cannot supply
the required four-game batch once both new capsules are excluded. No substitute
control-only batch was created. Their previous batch5 results are not batch6
measurements.

| Game | V8 accepted | SpiderMonkey accepted | Median pure ms | Speed | Diagnostic ceiling | Whole-process CPU / guest s | CPU / presentation |
| --- | ---: | ---: | --- | --- | --- | --- | --- |
| Commandos | 0/5 | 0/5 | Not measured | Not measured | Not measured | Not measured | Not measured |
| Homeworld | 0/5 | 0/5 | Not measured | Not measured | Not measured | Not measured | Not measured |
| Total Annihilation (control) | 0/5 | 0/5 | Not measured | Not measured | Not measured | Not measured | Not measured |
| Pharaoh (control) | 0/5 | 0/5 | Not measured | Not measured | Not measured | Not measured | Not measured |

There are no browser FPS, logical-frame, pureMs or whole-process CPU claims.
No replay correctness, all-instance denominator or native process acceptance
claim is made by this batch. The producers' advertised work is retained as
unmeasured metadata in `provenance-admission.json`.

The first read-only check exceeded Node's default buffer while reading the
tracked DirectX source with `git show`; that failure is preserved. A fresh
check with an explicit finite buffer passed. No emulator or remote process was
launched by either check. No qualification/author files, source, maintained
tools or capsules were changed. No build, recovery build, rejected-action
retry, upload, key read, guest run, ops timing, Wine, Python, worker or deployment
was attempted. All inspection evidence references existing modules without
duplicating them; no source-tree snapshot or media copy was made.

Box ID, state, expiry, creation time, hard deadline and stop receipt are all
**null**. Watchdog and lease are not applicable because CREATE was never
attempted. No STOP or DELETE was sent; cleanup is **COMPLETE (no allocation)**.
The task's own files are the report and ignored evidence only. Free space on
`/home` remained above 1.5 GB. `table-and-caveats.txt` provides the coordinator's
Telegram table; this worker sent no owner messages. Recovery is the pinned
producer evidence and Git identities plus the task-local read-only admission
script. `result.json` is sealed after publication and final evidence validation.
