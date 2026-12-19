# LaserAge: Win98 DOS LFN volume information (9576, 2026-12-19)

Implemented AX=71A0h through the shared DOS dispatcher used by INT21 and KERNEL.102 DOS3Call. The original, unchanged LaserAge SFX passes the retained volume query and continues through dialog creation. Its next genuine blocker is **Win16 GDI.53 CreateDC**, also within batch 422. No completed installation, screenshot, VFS export or gameplay is claimed.

Predecessor: [9568 OEM buffer repair](laserage-oem-buffer-9568-20261219.md). Tested source base is published `340057a0967963bbbc9182570d5c78676d7c9f86`, including the subsequent Rival Ball window fix. This task concerns Windows 98 emulator guest compatibility only; no Wine oracle, security objective, download, guest patch or bypass was used.

## Contract and virtual volume behavior

Microsoft's [Programmer's Guide to Microsoft Windows 95, printed pages 532–533](https://ftpmirror1.infania.net/sites/bitsavers/pdf/microsoft/windows_95/Programmers_Guide_to_Microsoft_Windows_95_1995.pdf#page=551) specifies DS:DX as a required root, ES:DI as an ASCIZ filesystem-name output, and input CX as its byte capacity. Success clears CF and returns flags in BX, component length excluding NUL in CX, and full path length including NUL in DX. BX is not an input mode: the retained BX=0081h is valid. The guide's FAT limits are 255/260. Errors set CF and AX; success AX is treated as destroyed and this implementation returns zero.

The implementation validates exactly a drive root such as `C:\`, captures it before output, and delegates identity/media validation to existing `drive_type` and VFS `fs_disk_path_error` providers. Additional mounted letters work. It uses the same virtual metadata as GetVolumeInformation: writable FAT volumes report `FAT`, flags 4006h and component limit 255; CD-ROM volumes report `CDFS`, flags 4000h and limit 221. Both have path limit 260. An empty built-in D: reports not-ready rather than fabricating mounted media.

The virtual DOS error policy is path-not-found (3) for malformed/non-root paths, invalid-drive (15) for absent letters, the provider's not-ready (21) for empty D:, and insufficient-buffer (122) when capacity cannot hold the full name and NUL. The cited SDK specifies CF/AX failure but does not enumerate native codes for these particular cases; no native Windows error-code observation is claimed. Output is all-or-nothing. Invalid protected-mode selectors/spans trap through the existing descriptor validator. Only AX changes on DOS errors; successful BX/CX/DX low halves are outputs. Register high halves, other registers, selectors, non-carry flags and the far-call stack balance are preserved. Other unsupported DOS services remain fail-fast.

## Validation and build

`test/test-win16-lfn-volume-info.js` is a unit-discovered, public authored NE regression, with real KERNEL.102 import relocations and x86 INT21 calls. It checks 48 cases per module: roots and mounted media, absent drive, malformed/existing non-root paths, empty CD, exact/short buffers, NUL and surrounding guards, separate ES output/DS decoy, invalid selector/span trapping, returned registers, flags and SP/caller-stack preservation. Unsupported 71A1h still traps.

RED on the predecessor canonical module and separately compiled predecessor DOS source traps on the first valid-root call. Source-built GREEN and final normal/compatibility GREEN pass. Fourteen final test executions pass: twelve module executions cover the new test, LFN open, OEM buffer, default stack/heap, DOS seek and existing Win32 A/W volume mapping on both modules (885 volume queries and 42,775 checks each). Two additional boot-drive neighbor executions compile the repaired source directly; their module-selection environment variable is not consumed by that test.

The required locked full build passes with unchanged gates/budgets. Two earlier attempts exposed required bookkeeping: the existing DOS dispatcher's synchronous scratch lifetime needed an anchored callback review, and five unchanged metafile union sites needed their line anchors shifted by 66. Both failed receipts are retained; no gate or type assertion was weakened.

Normal module SHA-256: `fd0ddc96c5d41fa5b30a1721d02a0e47b69ab4215141ef0b531c9b021300ad6a`; compatibility: `d65f28b7ac69abce79e461f85e7e89a23f71efc05ef367c39657a0cca6101711`. Rebuild this note's published commit using Node 24.18.1. Git-pinned source reads plus only owned overlays exclude foreign WIP; compiler-input verification and the exact owned patch are retained in the run.

## Original execution and closure

Used only the existing 3,980,087-byte `scratch/runs/coordinator-laserage-intake-20261219T0241Z/LASERA~1.EXE`, unchanged in place, SHA-256 `554a85234fde1b9a27c312aeebbd2d6b19e06bb62884912af2598f140b210f2a`. The volume call's retained BX=0081h/CX=0010h/DS:DX=001F:4330 now continues into GlobalAlloc, GlobalLock, DialogBoxIndirect and status-control messages. GDI.53 then traps at return address 0010115Bh. This is API progress within batch 422, not an increase in the batch count or proof of visible UI.

Save-VFS and registry export were armed before launch, with 20,000,000 batches/600 seconds, native 610/630-second deadlines and weighted emulator locks 2+3. Fatal trapping occurs before final export/capture. One fresh original scope only: native exit 1, both streams drained, no leaks, no disk trigger, and tracked processes/receiver/watcher absent. Endpoint 19576 is permanently closed; earlier failed/UNKNOWN scopes are unchanged and were never contacted.

Evidence: `scratch/runs/win16-lfn-volume-info-9576-20261219/`, `result.json` last. The 16MiB complete operation reserve included the existing SFX plus its retained 4,106,556-byte expanded manifest, capped log, capture and publication overhead. Final locked build minimum was 1,518,047,232 free bytes; original minimum was 1,517,797,376, above the 1.5GB floor. No cleanup, filesystem setting, resource queue, module copy, worker, deployment or remote box was created. Box ID/state/expiry/stop receipt are all null.
