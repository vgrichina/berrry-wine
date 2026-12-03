# Claw Action descriptor identity and bounded flag gap, 2026-12-03

**Original La Roca Action is serialized plane index 1 (zero based), flags `0x00000001`, and the only descriptor with mask `0x01` set.** This closes the missing original-data identity/order join. Full selected-runtime-plane binding remains conditional: the first unresolved post-copy callee is **0x4c49f0**, called with ECX=P at 0x4c473f, before the loader tests P+8. Its flag side effects have not been excluded. Stop here; do not treat serialized uniqueness as runtime flag preservation.

This static inspection establishes rendering requirements for the Windows 98 WebAssembly emulator. Original EXE/REZ were read in place; neither was executed or copied. Prior loader WIP and foreign files are preserved. Evidence and reproducible JavaScript checks: `scratch/runs/20261203-claw-action-descriptor-flags-binding/` (`inspect.cjs`, `inspection.json`, `verify.cjs`, `byte-checks.json`, selected helper listings). No consumer projection or FirstOfficer/object scan was repeated.

## Original bytes and descriptor boundaries

Installed base: `test/binaries/candidates/captain-claw-demo/installed/`.

| File | Bytes | SHA-256 |
| --- | ---: | --- |
| clawdemo.exe | 1227776 | `16021c5b6c5566650af364edd6468f1384e19de5d0941346858d564c7a361376` |
| clawdemo.rez | 16414408 | `7e9da15bfbeca783f638e2162d2f1184046d6ef0d9c2546f811f3c65089af97c` |

The existing archive locator in the game note and retained static inspector selects `/LEVEL1/WORLDS/DEMO.WWD`, REZ interval [7076709,7089691), 12982 bytes, SHA-256 `6def736462f45ad2519734177248c33c544fe6e05f93d5c4bc89f3b37f7b91de`. No archive census or extraction tree was used. Header dwords: +0=1524, +8=3, +0x2dc=3, +0x2e0=1524, +0x2e8=358771. Bounded zlib inflation of bytes from 1524 (400000-byte output cap) produces exactly 358771 bytes. Header plus inflated body is a 360295-byte decoded address space, retained only in memory.

| Index | Decoded descriptor interval | Name at D+0x10 | D+8 flags | D+0x70/+0x74 |
| ---: | --- | --- | --- | --- |
| 0 | [1524,1684) | Background | `0x0000000c` | 50 / 50 |
| 1 | [1684,1844) | Action | `0x00000001` | 100 / 100 |
| 2 | [1844,2004) | Front | `0x00000004` | 150 / 125 |

Every descriptor has size 0xa0, a bounded NUL-terminated name, and lies wholly inside the decoded buffer. Full 160-byte hex readbacks are in `inspection.json`. Action's first 24 bytes at decoded offset 1684 are `a0000000000000000100000000000000416374696f6e0000`: size, two intervening dwords including flags at +8, and name. Its tile dimensions at D+0x58/+0x5c are 64/64; grid dimensions at +0x60/+0x64 are 384/96. Object metadata was read only as descriptor dwords; no object records were inspected. These offsets are decoded offsets, not directly seekable offsets within the compressed REZ slice.

## Missing helpers now bounded

All code VAs are original guest VAs, not WASM addresses. Verified PE32 ImageBase=0x400000, .text RVA=0x1000/raw=0x400; selected code file offset = VA−0x400c00. Every retained objdump byte row is checked against the installed EXE. The initial offset listing ends with a truncated instruction at 0x4c160d; its pseudo-instructions are not semantic evidence. The continuation restarts exactly at 0x4c1603 and supplies the complete tail.

At 0x4c1550, EBX is the original header, EDX the destination, and EBP the third argument capacity. The helper copies exactly header.size bytes to destination (0x4c15be..d2), then calls 0x4e0da0 with destination+header.size, output-length pointer, source+header.size, and header+0x2e8. On success it compares the resulting length with +0x2e8 and returns the saved **destination base**, not destination+header.size (0x4c1603..161f). Thus the caller's `base + header[0x2e0]` selects decoded offset 1524; there is no body-relative subtraction. The decompressor callee itself was not expanded; original zlib bytes and bounded host inflation independently supply this table readback.

The existing 0x4e6c58 insertion helper requests size index+1 via 0x4e6b35 before writing P into the pointer array. Newly read 0x4e6b35 writes the requested EDI size to container+8 on both ordinary capacity paths: 0x4e6bb6 (`89 7e 08`) and reallocation 0x4e6c4b (`89 7e 08`); zero-size clears count at 0x4e6b60. With container=G+0x34, this is G+0x3c. Successful descriptor insertion therefore preserves loader order: Action is insertion index 1 and makes count 2; `count−1` is 1. This is static successful-path reasoning, not observed allocation or runtime state.

## Exact remaining edge and scope limit

The prior loader proof gives D+8 → P+8 at 0x4c4604..4607 (`8b 52 08 89 55 08`). Earlier resource and dimension calls precede this second copy, so their earlier flag writes alone cannot invalidate that assignment. Later 0x4c473a sets ECX=P (`8b cd`) and 0x4c473f calls **0x4c49f0** (`e8 ac 02 00 00`). The local proof does not establish that this callee preserves P+8. This is the first unresolved direct plane-receiver callee after the final copy and the exact stopping edge. The optional later object-loading call is not certified either; no assumption about it closes the earlier edge.

After slot+0x28 succeeds, 0x4bf73e tests runtime P+8 mask 0x01 (`f6 46 08 01`), and 0x4bf744..74b assigns G+0x5c=P and G+0x60=currentCount−1. **If post-copy calls preserve mask 0x01 for all three planes, Action is the unique selected plane and G+0x60=1.** Without that proof, G+0x5c's final Action identity remains UNKNOWN: later planes could acquire the bit, or Action could lose it. The serialized name and flag uniqueness are proven independently of this conditional runtime conclusion.

No historical 2198/2204/2207 world-camera, floor, descent, landing, captured viewport or gameplay claim follows. No game/browser/WASM/build/replay, probe, guest write, forced call, download, Boat, source/media copy, cleanup mutation or worker occurred. No code change/full build is needed for this note-only result. Checks: pinned original hashes and readbacks, bounded map inflation/header/table assertions, PE mapping, exact helper/selection byte readbacks. Publication and final resource receipts are recorded in result.json, written last. No persistent process, lock, slot or temporary resource is retained; all box fields are null. Evidence is below 2MB, formatted disassembly below 64KB, with a 5MB reserve above the 6GB disk floor at admission; intervals between disk observations are unproved.
