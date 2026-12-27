  ;; ===================================================================
  ;; 07d-uop-engine.wat — toyvm-style micro-op tier
  ;; ===================================================================
  ;;
  ;; docs/uop-tier-design.md. One function, one br_table, a loop. A program
  ;; is DATA: a run of i32 words [op, operand...] in $UOP_ARENA, written by
  ;; the lowering (07e-uop-compiler.wat, or by hand from
  ;; tools/uop-engine-bench.js).
  ;;
  ;; Why this shape and not 07c's: tools/wasm-native.js on $th_block_exec
  ;; shows ~110 Ion instructions and 3-4 indirect jumps per micro-op before
  ;; its kind arm runs -- three register br_tables, a field decode, spilled
  ;; "register locals" -- plus a call per op to write the lazy flags. That
  ;; is the threaded handler's cost moved, not removed. Here:
  ;;
  ;;   * an operand word IS the vreg's byte address, so a register read is
  ;;     two loads and no jump. Vregs 0-7 are the guest registers in
  ;;     $REGFILE themselves, so entry/exit/fallback move nothing;
  ;;   * no op calls anything on its fast path;
  ;;   * no op writes flag globals -- the lowering forwards cmp/test+jcc
  ;;     into B* ops and puts an explicit REC only where flags are live at
  ;;     an exit;
  ;;   * memory goes through a WINDOW proved by GUARD or by the first access
  ;;     that misses it ($g2w_affine_span, plus the code-page bitmap for
  ;;     written windows), so a load/store is one subtract, one unsigned
  ;;     compare and the access. A miss re-guards on the page of the address
  ;;     (the stream walked off its window) and only exits if that fails too.
  ;;
  ;; Windows outlive a $uop_run call. Nothing inside a program can change a
  ;; mapping (any API call is an exit), so a window can only go stale between
  ;; entries, and everything it depends on bumps the shared $UOP_WIN_EPOCH
  ;; ($uop_win_bump): the sparse page table ($guest_page_publish_range,
  ;; $guest_page_clear_range) and, for a written window, the code-page
  ;; bitmap gaining a page and the sparse generated-code span widening
  ;; ($code_page_mark, $code_note_decode). The direct and DIB windows are
  ;; fixed affine maps. The enter op re-poisons a program's windows only
  ;; when the epoch moved since it last did (header +28), so a program
  ;; re-entered with nothing changed keeps the windows its last run proved:
  ;; measured 2026-09-28, 66-90% of all re-guards were first touches after
  ;; poisoning (docs/uop-tier-design.md section 9).
  ;;
  ;; Each program owns its window slots (after its code, see $uc_compile_locked),
  ;; so interleaved programs keep theirs too, and a slot's rw is fixed at
  ;; compile time: poisoning leaves it alone.
  ;;
  ;; Window slot, 16 bytes: +0 lo (guest), +4 span (bytes), +8 delta
  ;; (wasm - guest), +12 rw (1 = a store window: no code page may be inside).
  ;; An empty slot is POISONED -- lo 0xFFFFFFF0, span 4, delta aimed at the
  ;; sentinel $g2w answers for unmapped memory -- never span 0, which the
  ;; 4-byte compare `(ga - lo) >u span - 4` would read as "hit everything".
  ;;
  ;; Operand kinds below: d/a/b/s/base/idx = vreg address, i/disp/n/sc = imm,
  ;; w = window slot address, t/x = code address (x = deopt stub).
  ;;
  ;; BUDGET, exactly as threaded code spends it. $branch_end charges one
  ;; block per transfer while the budget is above zero and stops the batch at
  ;; the first transfer that finds it at zero. A program charges one block per
  ;; branch op (B*, JMP, BCC: each is one x86 Jcc/JMP, i.e. one $branch_end)
  ;; and per threaded block end it replaces (page seams, and cuts: a fall into
  ;; an in-loop entry, as a JMP to the next op; none under --branch-clock,
  ;; where a cut is free). Each is preceded by a CHK whose stub, when the
  ;; budget is gone, materializes the flags, TAKES the transfer, and ends in
  ;; EXITB at its target -- threaded code stops the batch after the branch,
  ;; with eip at the target, not before it. EXITB makes the enter op end the
  ;; batch outright. GOTO is layout and charges nothing. On an ordinary exit
  ;; the enter op adds one block back and lets $branch_end charge it, so a
  ;; batch ends on the same guest instruction with the tier on or off -- the
  ;; guest clock is batches, so anything less shifts every timer. A loop that
  ;; threaded code FOLDS (07b) is one block on the historical clock, which a
  ;; program charging trips cannot match; under --branch-clock the fold
  ;; charges its trips too ($bc_fold_charge), and the two agree exactly.
  ;; CLOCK is phase 0's form.

  (global $UOP_EXIT      i32 (i32.const 0))  ;; eip
  (global $UOP_MOVI      i32 (i32.const 1))  ;; d i
  (global $UOP_MOV       i32 (i32.const 2))  ;; d a
  (global $UOP_ADD       i32 (i32.const 3))  ;; d a b
  (global $UOP_SUB       i32 (i32.const 4))
  (global $UOP_AND       i32 (i32.const 5))
  (global $UOP_OR        i32 (i32.const 6))
  (global $UOP_XOR       i32 (i32.const 7))
  (global $UOP_ADDI      i32 (i32.const 8))  ;; d a i
  (global $UOP_ANDI      i32 (i32.const 9))
  (global $UOP_SHLI      i32 (i32.const 10))
  (global $UOP_SHRI      i32 (i32.const 11))
  (global $UOP_SARI      i32 (i32.const 12))
  (global $UOP_LD32      i32 (i32.const 13)) ;; d base disp w x
  (global $UOP_LD8U      i32 (i32.const 14)) ;; d base disp w x
  (global $UOP_LD8UX     i32 (i32.const 15)) ;; d base idx disp w x   base+idx+disp
  (global $UOP_LD16UX2   i32 (i32.const 16)) ;; d base idx disp w x   base+idx*2+disp
  (global $UOP_ST32      i32 (i32.const 17)) ;; s base disp w x
  (global $UOP_ST8       i32 (i32.const 18))
  (global $UOP_ST16      i32 (i32.const 19))
  (global $UOP_MERGE8L   i32 (i32.const 20)) ;; d a b   d = a&~0xFF | b&0xFF
  (global $UOP_BNEZ      i32 (i32.const 21)) ;; a t
  (global $UOP_BEQZ      i32 (i32.const 22)) ;; a t
  (global $UOP_BNE       i32 (i32.const 23)) ;; a b t
  (global $UOP_BLTU      i32 (i32.const 24)) ;; a b t
  (global $UOP_JMP       i32 (i32.const 25)) ;; t
  (global $UOP_GUARD     i32 (i32.const 26)) ;; w base disp len rw x
  (global $UOP_CLOCK     i32 (i32.const 27)) ;; n x
  (global $UOP_REC       i32 (i32.const 28)) ;; op a b res shift   (op/shift imm)
  (global $UOP_LD16U     i32 (i32.const 29)) ;; d base disp w x
  (global $UOP_BGEU      i32 (i32.const 30)) ;; a b t
  (global $UOP_SAVECF    i32 (i32.const 31)) ;; (none) $saved_cf = CF
  ;; Phase 1: the forms the lowering emits.
  ;;   32 LEA d base idx sc disp             d = base + (idx<<sc) + disp
  ;;   33-37 LDX32/LDX16U/LDX16S/LDX8U/LDX8S d base idx sc disp w x
  ;;   38-40 STX32/STX16/STX8                 s base idx sc disp w x
  ;;   41 ORI 42 XORI                         d a i
  ;;   43 SHL 44 SHR 45 SAR 46 MUL            d a b   (count masked by wasm)
  ;;   47 SEXT8 48 SEXT16                     d a
  ;;   49 MERGE16L 50 MERGE8H                 d a b
  ;;   51 BEQ 52 BLT 53 BGE                   a b t   (BLT/BGE signed)
  ;;   54 SLTU                                d a b   d = a <u b
  ;;   55 GETCF                               d       d = CF of the lazy state
  ;;   56 RECF op a b res shift scf           REC plus $saved_cf = scf
  ;;   57 BCC cc t                            branch on $eval_cc of the globals
  ;;   58 CHK x                               exit to x when the budget is gone
  ;;   59 MULOF d a b                         d = signed a*b overflows 32 bits
  ;;   60 EXTH d a                            d = (a >> 8) & 0xFF
  ;;   61 SLT d a b                           d = a <s b
  ;;   62 GOTO t                              jump without spending a block
  ;;   63 EXITB eip                           end the batch at eip
  ;;   64 BNZL a t                            branch if a != 0, no block spent
  ;;   65 SETSS i                             flag_sign_shift = i
  ;;   66 GETCC d cc                          d = $eval_cc(cc) of the globals
  ;;   67 SPILL s base disp                   [base + disp] = s via $gs32 (a stub op)
  ;; Appended by the uop-calls work (--uop-muldiv, --uop-icall, --uop-iat):
  ;;   68 MULW lo hi a b s                    lo:hi = a * b, 64-bit (s: 1 signed)
  ;;   69 SETMULF s lo hi                     the record $set_flags_mul writes
  ;;   70 DIVW q r lo hi d s x                q, r = hi:lo / d; exit to x on #DE
  ;;   71 ICG v t cls eip x                   exit to x unless v == t (a call's
  ;;                                          target guard; cls 0 icall, 1 iat)
  ;; Appended by the MMX lowering (07e kind 27, --no-uop-mmx). An MMX cell
  ;; is an 8-byte slot of this thread's $MMX_FILE (MMn at +n*8, +64 the
  ;; staging cell a memory source is loaded into); d/a/b below are cell
  ;; addresses, s/d of 72/73 a cell, base/idx GPR slots as in LDX32:
  ;;   72 LDX64 d base idx sc disp w x        cell d = the 8 bytes at the address
  ;;   73 STX64 s base idx sc disp w x        the 8 bytes at the address = cell s
  ;;   74 MXOP sub d a b                      cell d = op(cell a, cell b)
  ;;   75 MXSHI sub d a n                     cell d = op(cell a, n)   (n imm)
  ;;   76 MXFROM32 d a                        cell d = zero-extended i32 slot a
  ;;   77 MXTO32 d a                          i32 slot d = low half of cell a
  ;;  114 MXST32 s base idx sc disp w x       the 4 bytes at the address = the
  ;;                                          low half of cell s (73's arm)
  ;;  115 BSWAP d a                           d = a byte-reversed (07e kind 36)
  ;;  116 ROTF cf of n                        unless n is 0, the record
  ;;                                          $set_flags_rotate writes over the
  ;;                                          one in the globals (07e kind 38)
  ;;  117 PUSH32 / 118 POP32                  STX32 [ESP-4] + ESP -= 4 / LDX32
  ;;          s|d base idx sc disp w x       [ESP] + ESP += 4 in one op (07e
  ;;                                          $uc_esp_step, --uop-opt 0x20000000)
  ;; Every one keeps 06c's physical-image contract (see "MMX" at the X87N
  ;; macros): a register written gets its f64, SE 0xFFFF and valid bit, the
  ;; instruction's last op sets TOP 0 / all tags valid, and a read of a
  ;; register without a valid image is a service op ($uop_mx_svc).
  ;; sub is 06c's $mmx_opcode_subop numbering and every arm is $mmx_binop /
  ;; $mmx_shift inlined, so the two tiers compute the same bits.
  ;;   78 STRSTEP4 src dst                    advance both pointers by DF ? -4 : 4
  ;; Bulk memory (07e kind 30, --no-uop-rep): REP MOVS / REP STOS as one op.
  ;;   82 COPY d s n w wd ws x                n elements of w bytes from [s] to
  ;;                                          [d] in DF order; d/s/n are slots
  ;;                                          (EDI/ESI/ECX), left as the rep
  ;;                                          leaves them; wd a store window,
  ;;                                          ws a load window
  ;;   83 FILL d v n w wd x                   n elements of v's low w bytes at
  ;;                                          [d]; v an i32 slot, or an MMX cell
  ;;                                          when w is 8
  ;; The fast arm runs when the whole extent is inside its windows and, for
  ;; COPY, the two do not overlap: then it is one memory.copy/memory.fill.
  ;; Anything else is $uop_bulk_slow, which re-guards the windows and runs
  ;; 05b's $rep_movs_mem / $rep_stos_mem -- the same code the threaded rep
  ;; handlers run -- or leaves to x when a page is unmapped or would need a
  ;; store barrier. Neither charges a block: a rep is one instruction inside
  ;; its threaded block too.
  ;; Appended by the straight-line work (docs/uop-tier-design.md section 21):
  ;;   84 WORK n                              the x86 instructions this exit
  ;;                                          retired, for the poor rule
  ;;   85 MCOPY d s n v wd ws x               a run of `mov r,[s+4i];
  ;;                                          mov [d+4i],r` pairs (07e
  ;;                                          $uc_try_mcopy): n dwords
  ;;                                          forward, d/s are address temps
  ;;                                          it leaves alone, n inline, then
  ;;                                          v = the last dword written. The
  ;;                                          window arg at 4 is a store
  ;;                                          window, as COPY's and FILL's.
  ;;   86 EMMS                                $fpu_tag = 0, $th_emms's one store
  ;;                                          (07e kind 27 form 4)
  ;;   88 X87M / 89 X87MS / 90 X87R           x87 service ops ($uop_x87, 06)
  ;;   91-101 XFLD32 XFLD64 XFILD32 XFST32    native x87 memory forms, 88's
  ;;          XFST64 XFIST32 XFISTP64 XARM32  layout; 102-107 XFLDR XFXCH
  ;;          XARM64 XFLDCW XFNSTCW           XFSTR XARR XUN XFNSTSW, 90's.
  ;;                                          Any case 06 treats specially
  ;;                                          falls back to $uop_x87 (see the
  ;;                                          "native x87" header at $uop_fast)
  ;;  108 SSER code h                         one SSE register form: 06c's
  ;;                                          handler h on its operand word
  ;;                                          (code & 0xFFFFFF), $uop_sse_rr
  ;;  109 SSEM / 110 SSEMS code base idx      an SSE memory source / store,
  ;;          sc|h<<8 disp w x                88's layout; code>>24 bytes are
  ;;                                          proved in w, then $uop_sse_mem
  ;;                                          runs h at ga; a miss is a
  ;;                                          service op ($uop_sse_svc)
  ;;  120-133, 142 native SSE register forms  (--uop-sse-native, 07e
  ;;          d s [k]                         $uc_ssen_op) 06c's arm for the
  ;;                                          subop, inline on the XMM file
  ;;  134-141 native SSE memory forms         109's layout; a miss is 109's
  ;;                                          service op
  ;;  119 XPMEM (109's layout)                native packed SSE1 memory forms:
  ;;                                          MOVLPS / MOVHPS m64 loads,
  ;;                                          ADD/MUL/DIV/SUBPS m128; a miss
  ;;                                          is 109's service op
  ;;  151 DFOLD op entry epoch t x            a Delphi helper call and its RET
  ;;                                          (--uop-opt 0x10000000, $uop_dfold)

  ;; The main thread's arena. Each guest thread is its own instance over the
  ;; shared memory and a program names its instance's $reg_base, so every
  ;; instance owns an arena: the main thread $UOP_ARENA, worker N slot N-1 of
  ;; $UOP_THREAD_ARENAS ($init_thread picks).
  (global $UOP_ARENA i32 (region.addr $UOP_ARENA 0))
  (global $UOP_ARENA_SIZE i32 (region.size $UOP_ARENA))
  (global $UOP_THREAD_ARENAS i32 (region.addr $UOP_THREAD_ARENAS 0))
  (global $UOP_THREAD_ARENAS_SIZE i32 (region.size $UOP_THREAD_ARENAS))
  (global $UOP_THREAD_ARENA_STRIDE i32 (i32.const 0x00040000))
  ;; Arena layout, relative to $uop_arena. Programs are bump-allocated from +0
  ;; by the lowering; everything a running program or the installer needs
  ;; besides its code lives in the top $UOP_TAIL bytes. The defaults are the
  ;; main arena's; $uop_set_arena recomputes them.
  (global $UOP_TAIL i32 (i32.const 0x00023000))
  (global $uop_arena      (mut i32) (region.addr $UOP_ARENA 0))
  (global $uop_code_bytes (mut i32) (i32.const 0x000DD000))
  (global $uop_temps_off  (mut i32) (i32.const 0x000DD000)) ;; 4096 x 4 bytes
  ;; 1024 x 16 bytes unused by compiled programs (each owns its slots), then
  ;; the 4KB integer TLB at +0x4000 (section 55)
  (global $uop_wins_off   (mut i32) (i32.const 0x000E1000))
  (global $uop_map_off    (mut i32) (i32.const 0x000E6000)) ;; 1024 sets x 4 ways x {eip, pc}
  ;; The map's bytes and its set hash's shift: 0x8000 and 22 (1024 sets) up to
  ;; the 3MB arena; a mapped arena (§47) doubles the sets per doubling past it.
  (global $uop_map_bytes  (mut i32) (i32.const 0x8000))
  (global $uop_map_shift  (mut i32) (i32.const 22))
  (global $uop_ranges_off (mut i32) (i32.const 0x000EE000)) ;; 4096 x {lo, hi, pc}
  (global $UOP_RANGES_MAX (mut i32) (i32.const 4096))
  ;; A1 (--uop-opt 0x8000): the main thread's big arena. A bigger arena
  ;; scales the range table (8192) and the start bitmap with it; a program's
  ;; own size cap stays the 1MB arena's ($UOP_PROG_CAP), so the bit changes
  ;; how many programs are live between flushes, never what one compiles to.
  (global $UOP_ARENA_BIG i32 (region.addr $UOP_ARENA_BIG 0))
  (global $UOP_ARENA_BIG_SIZE i32 (region.size $UOP_ARENA_BIG))
  (global $UOP_PROG_CAP i32 (i32.const 0x37800))
  ;; The biggest program the lowering places: a quarter of the code area,
  ;; never more than a quarter of the 1MB arena's.
  (func $uop_prog_cap (result i32)
    (local $q i32)
    (local.set $q (i32.shr_u (global.get $uop_code_bytes) (i32.const 2)))
    (select (global.get $UOP_PROG_CAP) (local.get $q) (i32.gt_u (local.get $q) (global.get $UOP_PROG_CAP))))
  ;; The code-write filter, 16KB after the ranges' 4096 x 12 bytes: 2048 i64
  ;; words, one per hashed guest page, bit L set when some range recorded
  ;; since the last rebuild covers 64-byte line L of a page hashing to that
  ;; word. See $uop_code_write.
  (global $uop_cwmap_off  (mut i32) (i32.const 0x000FA000))
  (global $UOP_CWMAP_BYTES i32 (i32.const 0x4000))
  ;; The program-start bitmap, in the last 8KB: one bit per 16-byte granule
  ;; of code, set by $uop_install at a program's header and cleared only by a
  ;; flush. A header's gen word alone cannot say "a program starts here": an
  ;; enter op or a map way outlives the flush that freed its program, and the
  ;; next generation's code words and alignment padding land on the same
  ;; bytes. Deus Ex entered a retired program's header that way, whose gen
  ;; word was a later program's last operand (4, in generation 4) followed by
  ;; the dead header's own head EIP left in that program's padding. See
  ;; $uop_live.
  (global $uop_starts_off (mut i32) (i32.const 0x000FE000))
  (global $UOP_STARTS_BYTES (mut i32) (i32.const 0x2000))
  ;; A range was removed since the filter was last rebuilt, so it may hold
  ;; bits no live range owns (a conservative, not a wrong, answer).
  (global $uop_cw_stale (mut i32) (i32.const 0))
  ;; Code-page writes the filter proved miss every program / that it had to
  ;; hand to the scan / filter rebuilds.
  (global $uop_cw_skipped (mut i32) (i32.const 0))
  (global $uop_cw_scans   (mut i32) (i32.const 0))
  (global $uop_cw_rebuilds (mut i32) (i32.const 0))
  ;; Program header: +0 gen +4 head eip +8 nwins +12 wins +16 enters
  ;; +20 blocks +24 head exits +28 window epoch +32 work (a trace's x86
  ;; instructions retired, summed over its exits' WORK ops; 0 for a loop)
  ;; +36..+47 census only; +48 tile extent, +52 chained-into mark, +56 enters
  ;; at the eviction cursor's last pass (see $uop_place), +60 strikes its
  ;; head had when it was installed (see $uop_strike).
  (global $UOP_HDR        i32 (i32.const 64))
  ;; Set by 84 WORK on the way out of a trace program, read and cleared by
  ;; the enter op.
  (global $uop_xwork (mut i32) (i32.const 0))
  ;; A trace averaging this many x86 instructions per entry is worth its
  ;; enter/exit (§21.1); set_uop_poor_work changes it, 0x40000000 restores
  ;; the blocks-only rule for traces too.
  (global $UOP_POOR_WORK (mut i32) (i32.const 16))
  (global $uop_guard_fails (mut i32) (i32.const 0))
  (global $uop_reguards    (mut i32) (i32.const 0))
  ;; DIVW exits (the threaded div then raises #DE, or finds it does not);
  ;; ICG passes and fails by class (0 call r/m, 1 call [IAT slot]); the four
  ;; call sites that failed their guard most, {eip, fails}, a failing site
  ;; not yet listed replacing the one with fewest fails.
  (global $uop_div_exits   (mut i32) (i32.const 0))
  (global $uop_icg_pass0   (mut i32) (i32.const 0))
  (global $uop_icg_fail0   (mut i32) (i32.const 0))
  (global $uop_icg_pass1   (mut i32) (i32.const 0))
  (global $uop_icg_fail1   (mut i32) (i32.const 0))
  (global $uop_icf_e0 (mut i32) (i32.const 0)) (global $uop_icf_n0 (mut i32) (i32.const 0))
  (global $uop_icf_e1 (mut i32) (i32.const 0)) (global $uop_icf_n1 (mut i32) (i32.const 0))
  (global $uop_icf_e2 (mut i32) (i32.const 0)) (global $uop_icf_n2 (mut i32) (i32.const 0))
  (global $uop_icf_e3 (mut i32) (i32.const 0)) (global $uop_icf_n3 (mut i32) (i32.const 0))
  (func $uop_icg_note (param $eip i32)
    (local $m i32)
    (if (i32.eq (global.get $uop_icf_e0) (local.get $eip))
      (then (global.set $uop_icf_n0 (i32.add (global.get $uop_icf_n0) (i32.const 1))) (return)))
    (if (i32.eq (global.get $uop_icf_e1) (local.get $eip))
      (then (global.set $uop_icf_n1 (i32.add (global.get $uop_icf_n1) (i32.const 1))) (return)))
    (if (i32.eq (global.get $uop_icf_e2) (local.get $eip))
      (then (global.set $uop_icf_n2 (i32.add (global.get $uop_icf_n2) (i32.const 1))) (return)))
    (if (i32.eq (global.get $uop_icf_e3) (local.get $eip))
      (then (global.set $uop_icf_n3 (i32.add (global.get $uop_icf_n3) (i32.const 1))) (return)))
    ;; the slot with the fewest fails
    (if (i32.lt_u (global.get $uop_icf_n1) (global.get $uop_icf_n0)) (then (local.set $m (i32.const 1))))
    (if (i32.lt_u (global.get $uop_icf_n2)
                  (select (global.get $uop_icf_n1) (global.get $uop_icf_n0) (local.get $m)))
      (then (local.set $m (i32.const 2))))
    (if (i32.lt_u (global.get $uop_icf_n3)
                  (select (global.get $uop_icf_n2)
                          (select (global.get $uop_icf_n1) (global.get $uop_icf_n0) (local.get $m))
                          (i32.eq (local.get $m) (i32.const 2))))
      (then (local.set $m (i32.const 3))))
    (if (i32.eqz (local.get $m)) (then (global.set $uop_icf_e0 (local.get $eip)) (global.set $uop_icf_n0 (i32.const 1)) (return)))
    (if (i32.eq (local.get $m) (i32.const 1)) (then (global.set $uop_icf_e1 (local.get $eip)) (global.set $uop_icf_n1 (i32.const 1)) (return)))
    (if (i32.eq (local.get $m) (i32.const 2)) (then (global.set $uop_icf_e2 (local.get $eip)) (global.set $uop_icf_n2 (i32.const 1)) (return)))
    (global.set $uop_icf_e3 (local.get $eip)) (global.set $uop_icf_n3 (i32.const 1)))
  ;; Megamorphic sites (docs/uop-tier-design.md section 23). A guard that
  ;; keeps failing leaves its program at the call on every trip, so the
  ;; program is worth less than the threaded code it replaced (Heroes III:
  ;; one polymorphic site, 298K fails). Every fail counts against its call
  ;; EIP in a 256-entry direct-mapped table {eip, fails} in the windows
  ;; area's free 0x3400..0x3C00 (the cut table ends at 0x3400); a program
  ;; that fails at a site past $uop_icg_mega is killed on its way out
  ;; ($th_uop_enter) -- a kill, not a poor retirement, so the head can
  ;; recompile -- and 07e's FF /2 lowering refuses the site from then on,
  ;; leaving the call to the threaded code as without --uop-icall. A stale
  ;; or aliased entry only costs an inline cache, never a wrong answer.
  ;; 0 turns the rule off. Cleared with the verdicts ($uop_flush_all).
  (global $uop_icg_mega (mut i32) (i32.const 32))
  ;; ===================================================================
  ;; --uop-opt=MASK / ?uop-opt=MASK (docs/design/uop-optimizer-pipeline.md):
  ;; the stacked optimizer passes, one bit each, all default off. Mask 0 is
  ;; byte-identical programs to the tier without them
  ;; (test/test-uop-opt-identity.js). Compile-time per instance, so it is an
  ;; inherited global (lib/worker-imports.js); the setter (07e) drops every
  ;; program and verdict.
  ;;   0x001 verdict map: a decline is remembered in its own table, never lost
  ;;         to a set whose two ways are live programs
  ;;   0x002 RET exit: a RET no call in the region names stays, as an exit
  ;;         at the RET; REP RET (F3 C3) is RET
  ;;   0x004 seam elision: the CALL/RET seams 79/80/87 stay in $uop_fast
  ;;         while neither observer is armed
  ;;   0x008 LOCK / memory XCHG as plain RMW while LOCK_MODE is 0 (stamp 1)
  ;;   0x010 SAHF (kind 35) in the tier
  ;;   0x020 FS: prefixed forms, with the instance's fs_base (stamp 2)
  ;;   0x040 F1 constant lattice over the loop's registers
  ;;   0x080 F2 read-only image loads as constants (stamps 1 and 4)
  ;;   0x100 C1 a Jcc whose flags F1 knows becomes a JMP (needs 0x040)
  ;;   (0x200..0x40000: docs/design/uop-optimizer-pipeline.md section 10)
  ;;   0x80000 X87N: the x87 m32/m64 load/store/FILD/FIST(P)/arithmetic/
  ;;         compare forms run native in $uop_fast (91-101, 105), leaving
  ;;         06's exact state; any case 06 would treat specially goes to
  ;;         $svc before a write (section 10.11)
  ;;   0x4000000 (with 0x020) FS: push m32, the Delphi/MSVC SEH frame link
  ;;         (07e $uc_decode_pfx; uop-tier-design sections 31.4, 39)
  ;;   0x8000000 XLDOP (off): FLD m32/m64 + the next FADD/FMUL/FSUB(R)/
  ;;         FDIV(R) m32/m64 as one op (91/92's $xlo tail; uop-tier-design
  ;;         section 30)
  ;;   0x10000000 DFOLD (off): a call into a Delphi helper entry and its RET
  ;;         as one service op, $uop_dfold (uop-tier-design section 39)
  ;;   0x20000000 PPF: PUSH / POP as one op each, 117 PUSH32 / 118 POP32,
  ;;         the store or load and the ESP step together (07e
  ;;         $uc_esp_step; uop-tier-design section 44)
  ;;   0x40000000 S48: 55 GETCF reads the lazy CF in $uop_fast (ux-cf)
  ;;         instead of leaving for $uop_run's $get_cf, and the packed /
  ;;         scalar SSE1 forms past section 44's set run native (CMPPS/
  ;;         CMPSS, MOVMSKPS, SHUFPS imm 0 and m128, MIN/MAX, UNPCK, MOVHLPS/
  ;;         MOVLHPS, SQRT/RSQRT/RCP; 07e $uc_ssen_ps; section 48). The last
  ;;         free bit: set_uop_opt clears the sign bit.
  ;; The default mask (2026-11-30 merge-stack sweep, 12 apps, two quiet
  ;; boxes, n=6 paired; scratch/runs/20261130-merge-stack): 0x26ffdb7 =
  ;; 0xffdb7 + the call pair 0x600000 + TLB 0x2000000. M2 (0x1000000) stays
  ;; off. 2026-12-12 adds the SEH push 0x4000000 (Spelunky -1.0% instructions,
  ;; uop-tier-design section 39): 0x66ffdb7. 2026-12-13 adds PPF 0x20000000
  ;; (UT2003 -2.0%, StarCraft -0.9%, Spelunky Classic -2.8% instructions,
  ;; section 44): 0x266ffdb7. 2026-12-13 adds S48 0x40000000 (section 48):
  ;; 0x666ffdb7. --uop-opt=0 / ?uop-opt=0 is still the tier as it was.
  (global $uop_opt (mut i32) (i32.const 0x666ffdb7))
  ;; --uop-opt2=MASK / ?uop-opt2=MASK: the second word, since $uop_opt has
  ;; no bit left. Compile-time per instance and inherited like $uop_opt;
  ;; its setter (07e set_uop_opt2) drops every program and verdict.
  ;;   0x1 CHKF: 58 CHK x and the charged branch straight after it as one
  ;;       op, 152-160 (07e $uc_chk_fuse; uop-tier-design section 52)
  ;;   0x2 SEAMS (opt-in): no 79 PPUSH / 80 PPOP in programs compiled while
  ;;       neither observer is armed; arming one drops every program (07e
  ;;       $uc_seams, $uop_observer_armed). Not default: the Drakan observer
  ;;       contract is that a program compiled before arming still reports
  ;;       its CALL/RET without a flush (test-drakan-passive-actor-observer).
  ;;   0x4 COARSE (opt-in, never default): a forward branch spends its block
  ;;       without a check; only back edges check. Batches end at other
  ;;       instructions than threaded code's, so not exact against it.
  ;;   0x8 CHKH: CHK x; pure ops into temps x never reads; branch becomes
  ;;       the pure ops then the fused branch (07e $uc_chk_fuse; section 55)
  ;;   0x10 TLB256: the integer TLB has 256 entries, hashed (section 55)
  ;;   0x20 PALF (opt-in): indexed-color palette blitters as one service op
  ;;       each, 161 PALETTE32 / 162 PALETTECOUNTED (07e
  ;;       $uc_mark_palette_edges; branch clock only, not with M2 or
  ;;       aggressive stack; docs/design/uop-optimizer-pipeline.md 10.16)
  ;;   0x40 GROW: a worker whose arena keeps evicting moves to a bigger one cut
  ;;       from its own threaded-code cache ($uop_grow_try; section 58)
  ;;   0x80 SVC39: LAHF and RDTSC (07e kind 39) in the tier, each one 108
  ;;       SSER service op running its threaded handler (LAHF after the
  ;;       incoming flag record is written to the globals)
  (global $uop_opt2 (mut i32) (i32.const 0x59))
  ;; An observer the seams serve was just armed ($dao_status or
  ;; $pending_armed went non-zero): programs compiled without seams under
  ;; 0x2 would skip it, so every program and verdict of this instance goes.
  (func $uop_observer_armed
    (if (i32.and (global.get $uop_opt2) (i32.const 2)) (then (call $uop_flush_all))))
  ;; The ledger (run.js prints it, $uop_opt_stat): enters falling through on
  ;; a stale stamp, seams stepped over, service exits taken, declines the
  ;; table answered.
  (global $uop_opt_stampfail (mut i32) (i32.const 0))
  (global $uop_opt_seams (mut i32) (i32.const 0))
  (global $uop_opt_svc (mut i32) (i32.const 0))
  (global $uop_opt_declhits (mut i32) (i32.const 0))
  ;; 0x080 across instances. A guest store is checked against the WRITING
  ;; instance's ranges only ($uop_code_write), so a write from another
  ;; instance (a cooperative thread, or a Worker) to a dword one instance
  ;; folded would kill nothing. Every program that folds therefore records
  ;; the shared fold epoch it read its dwords under (stamp 4, block +8), its
  ;; dwords' pages go into a shared 4096-bit page set at install, and ANY
  ;; instance's code write, VirtualProtect or page release over a page in
  ;; the set bumps the epoch ($uop_fold_hit) -- the folded programs of every
  ;; instance drop at their next entry. Exact while instances interleave only
  ;; between batches (LOCK_MODE 0, the only mode F2 folds under: 07e
  ;; $uc_fold_ok), since a program never spans a batch. The set is never
  ;; cleared but by set_uop_opt: a stale or aliased bit only costs a drop.
  (global $UOP_FOLD_EPOCH i32 (region.addr $UOP_CSCRATCH 0x13900C))
  (global $UOP_FOLD_PAGES i32 (region.addr $UOP_CSCRATCH 0x139200)) ;; 512 bytes
  (func $uop_fold_page_mark (param $ga i32)
    (local $p i32)
    (local.set $p (i32.and (i32.shr_u (local.get $ga) (i32.const 12)) (i32.const 0xFFF)))
    (drop (i32.atomic.rmw8.or_u
      (i32.add (global.get $UOP_FOLD_PAGES) (i32.shr_u (local.get $p) (i32.const 3)))
      (i32.shl (i32.const 1) (i32.and (local.get $p) (i32.const 7))))))
  (func $uop_fold_page_test (param $ga i32) (result i32)
    (local $p i32)
    (local.set $p (i32.and (i32.shr_u (local.get $ga) (i32.const 12)) (i32.const 0xFFF)))
    (i32.and (i32.shr_u (i32.load8_u (i32.add (global.get $UOP_FOLD_PAGES) (i32.shr_u (local.get $p) (i32.const 3))))
                        (i32.and (local.get $p) (i32.const 7)))
             (i32.const 1)))
  ;; [ga, ga+len) was written, reprotected or released, by this instance or
  ;; any other. Over 256 pages is every page of the set.
  (func $uop_fold_hit (param $ga i32) (param $len i32)
    (local $p i32) (local $end i32)
    (if (i32.eqz (local.get $len)) (then (return)))
    (local.set $end (i32.add (local.get $ga) (i32.sub (local.get $len) (i32.const 1))))
    (if (i32.gt_u (local.get $len) (i32.const 0x100000))
      (then (drop (i32.atomic.rmw.add (global.get $UOP_FOLD_EPOCH) (i32.const 1))) (return)))
    (local.set $p (i32.and (local.get $ga) (i32.const 0xFFFFF000)))
    (block $d (loop $l
      (if (call $uop_fold_page_test (local.get $p))
        (then (call $uop_fold_written (local.get $p))
              (drop (i32.atomic.rmw.add (global.get $UOP_FOLD_EPOCH) (i32.const 1)))
              (return)))
      (br_if $d (i32.ge_u (local.get $p) (i32.and (local.get $end) (i32.const 0xFFFFF000))))
      (local.set $p (i32.add (local.get $p) (i32.const 0x1000)))
      (br $l))))
  ;; The program header's stamp (+36) names what the program assumed when
  ;; it was compiled; $th_uop_enter re-checks it and kills that program when
  ;; it no longer holds, and every other way in (the chains, an S1 variant)
  ;; declines a stale one. It changes a few times per process (Heroes III:
  ;; twice in a save load, which used to recompile every hot head).
  ;;   1 LOCK_MODE was 0   2 fs_base was the block's +4
  ;;   4 the fold epoch was the block's +8
  ;;   16 / 32 are not assumptions: S1's profile / variant ($uop_s1_pick)
  ;;   8 the branch clock was on
  ;; The block follows the program's window slots; header nwin (+8) has its
  ;; top bit set when there is one ($uop_stamp_at).
  (func $uop_stamp_at (param $op i32) (result i32)
    (i32.add (i32.load offset=12 (local.get $op))
             (i32.shl (i32.and (i32.load offset=8 (local.get $op)) (i32.const 0xFFFF)) (i32.const 4))))
  (func $uop_hdr_bad (param $op i32) (result i32)
    (local $s i32) (local $b i32)
    (local.set $b (call $uop_stamp_at (local.get $op)))
    (local.set $s (i32.load (local.get $b)))
    (i32.or
      (i32.or
        (i32.and (i32.ne (i32.and (local.get $s) (i32.const 1)) (i32.const 0))
                 (i32.ne (i32.load (global.get $LOCK_MODE)) (i32.const 0)))
        (i32.and (i32.ne (i32.and (local.get $s) (i32.const 2)) (i32.const 0))
                 (i32.ne (global.get $fs_base) (i32.load offset=4 (local.get $b)))))
      (i32.or
        (i32.and (i32.ne (i32.and (local.get $s) (i32.const 4)) (i32.const 0))
                 (i32.ne (i32.load (global.get $UOP_FOLD_EPOCH)) (i32.load offset=8 (local.get $b))))
        (i32.and (i32.ne (i32.and (local.get $s) (i32.const 8)) (i32.const 0))
                 (i32.eqz (global.get $branch_clock))))))
  ;; 0x080: 64 direct-mapped pages a guest store reached since the mask was
  ;; set (page | 1), process-wide in $UOP_CSCRATCH's free 0x139100..0x139200,
  ;; written by any instance ($uop_fold_hit too); an aliased entry only costs
  ;; a fold.
  (global $UOP_FOLD_WRITTEN i32 (region.addr $UOP_CSCRATCH 0x139100))
  (func $uop_fold_wslot (param $ga i32) (result i32)
    (i32.add (global.get $UOP_FOLD_WRITTEN)
             (i32.and (i32.shr_u (local.get $ga) (i32.const 10)) (i32.const 0xFC))))
  (func $uop_fold_written (param $ga i32)
    (i32.store (call $uop_fold_wslot (local.get $ga))
               (i32.or (i32.and (local.get $ga) (i32.const 0xFFFFF000)) (i32.const 1))))
  (func $uop_fold_was_written (param $ga i32) (result i32)
    (i32.eq (i32.load (call $uop_fold_wslot (local.get $ga)))
            (i32.or (i32.and (local.get $ga) (i32.const 0xFFFFF000)) (i32.const 1))))
  ;; 0x001: 256 direct-mapped declined EIPs in the windows area's free
  ;; 0x3C00..0x4000 (the megamorphic table ends at 0x3C00). An aliased entry
  ;; only costs a compile; cleared with the verdicts ($uop_flush_all).
  (func $uop_decl_slot (param $eip i32) (result i32)
    (i32.add (i32.add (global.get $uop_arena) (global.get $uop_wins_off))
      (i32.add (i32.const 0x3C00)
        (i32.shl (i32.shr_u (i32.mul (local.get $eip) (i32.const 0x9E3779B1)) (i32.const 24))
                 (i32.const 2)))))
  ;; ---- S1 (0x200): value-specialised variants --------------------------
  ;; A program the compiler gave wish registers (07e $uc_s1_wish: live-in
  ;; registers it loads through) has a 48-byte assumption block, stamp 16:
  ;;   +12 r0 | r1<<8 | nwish<<16 | megamorphic<<24
  ;;   +16/+20 r0's Misra-Gries candidate and net count, +24/+28 r1's
  ;;   +32 samples this window  +36 first variant  +40 variants
  ;;   +44 windows that found no dominant read-only value
  ;; A variant (stamp 32) is the same head compiled with one register known
  ;; (07e $uc_seed_r/$uc_seed_v): +12 that register, +16 its value, +36 the
  ;; next variant. The generic program keeps every statistic; a variant is
  ;; reached only through it (a flush, a kill of the generic program or its
  ;; retirement leaves the variants unreachable), and is entered only when
  ;; its register holds the value it was compiled for.
  (global $uop_opt_variants (mut i32) (i32.const 0))
  (global $uop_opt_mega (mut i32) (i32.const 0))
  (global $uop_opt_vhits (mut i32) (i32.const 0))
  (global $UOP_S1_MAXV i32 (i32.const 3))
  (global $UOP_S1_WINDOW i32 (i32.const 64))
  ;; The program to run for generic program g: a variant whose guard holds,
  ;; else g after a profiling sample. 0: g died compiling a variant (a flush).
  (func $uop_s1_pick (param $g i32) (result i32)
    (local $b i32) (local $v i32) (local $vb i32) (local $w i32) (local $k i32)
    (local $r i32) (local $x i32) (local $c i32) (local $best i32) (local $bv i32) (local $bc i32)
    (local $pc i32) (local $dup i32)
    (local.set $b (call $uop_stamp_at (local.get $g)))
    (if (i32.eqz (i32.and (i32.load (local.get $b)) (i32.const 16))) (then (return (local.get $g))))
    (local.set $v (i32.load offset=36 (local.get $b)))
    (block $vd (loop $vl
      (br_if $vd (i32.eqz (local.get $v)))
      (local.set $vb (call $uop_stamp_at (local.get $v)))
      (if (i32.and (call $uop_live (local.get $v))
                   (i32.eq (call $get_reg (i32.load offset=12 (local.get $vb))) (i32.load offset=16 (local.get $vb))))
        (then (if (i32.eqz (call $uop_hdr_bad (local.get $v)))
                (then (global.set $uop_opt_vhits (i32.add (global.get $uop_opt_vhits) (i32.const 1)))
                      (return (local.get $v))))))
      (local.set $v (i32.load offset=36 (local.get $vb)))
      (br $vl)))
    (local.set $w (i32.load offset=12 (local.get $b)))
    (if (i32.and (local.get $w) (i32.const 0xFF000000)) (then (return (local.get $g))))
    ;; one sample per wished register
    (block $sd (loop $sl
      (br_if $sd (i32.ge_u (local.get $k) (i32.and (i32.shr_u (local.get $w) (i32.const 16)) (i32.const 0xFF))))
      (local.set $r (i32.and (i32.shr_u (local.get $w) (i32.shl (local.get $k) (i32.const 3))) (i32.const 7)))
      (local.set $x (call $get_reg (local.get $r)))
      (local.set $vb (i32.add (local.get $b) (i32.add (i32.const 16) (i32.shl (local.get $k) (i32.const 3)))))
      (local.set $c (i32.load offset=4 (local.get $vb)))
      (if (i32.eq (i32.load (local.get $vb)) (local.get $x))
        (then (i32.store offset=4 (local.get $vb) (i32.add (local.get $c) (i32.const 1))))
        (else (if (i32.eqz (local.get $c))
                (then (i32.store (local.get $vb) (local.get $x)) (i32.store offset=4 (local.get $vb) (i32.const 1)))
                (else (i32.store offset=4 (local.get $vb) (i32.sub (local.get $c) (i32.const 1)))))))
      (local.set $k (i32.add (local.get $k) (i32.const 1)))
      (br $sl)))
    (i32.store offset=32 (local.get $b) (i32.add (i32.load offset=32 (local.get $b)) (i32.const 1)))
    (if (i32.lt_u (i32.load offset=32 (local.get $b)) (global.get $UOP_S1_WINDOW)) (then (return (local.get $g))))
    ;; a window is complete: the register with the strongest dominant value
    ;; in a read-only section that no variant already has
    (i32.store offset=32 (local.get $b) (i32.const 0))
    (local.set $best (i32.const -1))
    (local.set $k (i32.const 0))
    (block $dd (loop $dl
      (br_if $dd (i32.ge_u (local.get $k) (i32.and (i32.shr_u (local.get $w) (i32.const 16)) (i32.const 0xFF))))
      (local.set $vb (i32.add (local.get $b) (i32.add (i32.const 16) (i32.shl (local.get $k) (i32.const 3)))))
      (local.set $r (i32.and (i32.shr_u (local.get $w) (i32.shl (local.get $k) (i32.const 3))) (i32.const 7)))
      (local.set $x (i32.load (local.get $vb)))
      (local.set $c (i32.load offset=4 (local.get $vb)))
      (local.set $dup (i32.const 0))
      (local.set $v (i32.load offset=36 (local.get $b)))
      (block $ud (loop $ul
        (br_if $ud (i32.eqz (local.get $v)))
        (local.set $pc (call $uop_stamp_at (local.get $v)))
        (if (i32.and (i32.eq (i32.load offset=12 (local.get $pc)) (local.get $r))
                     (i32.eq (i32.load offset=16 (local.get $pc)) (local.get $x)))
          (then (local.set $dup (i32.const 1))))
        (local.set $v (i32.load offset=36 (local.get $pc)))
        (br $ul)))
      (if (i32.and (i32.and (i32.ge_u (local.get $c) (i32.shr_u (global.get $UOP_S1_WINDOW) (i32.const 2)))
                            (i32.gt_s (local.get $c) (local.get $bc)))
                   (i32.and (i32.eqz (local.get $dup)) (i32.ne (call $uc_ro_addr (local.get $x)) (i32.const 0))))
        (then (local.set $best (local.get $r)) (local.set $bv (local.get $x)) (local.set $bc (local.get $c))))
      (i32.store offset=4 (local.get $vb) (i32.const 0))
      (local.set $k (i32.add (local.get $k) (i32.const 1)))
      (br $dl)))
    (if (i32.lt_s (local.get $best) (i32.const 0))
      (then
        (i32.store offset=44 (local.get $b) (i32.add (i32.load offset=44 (local.get $b)) (i32.const 1)))
        (if (i32.ge_u (i32.load offset=44 (local.get $b)) (i32.const 4))
          (then (call $uop_s1_mega (local.get $b))))
        (return (local.get $g))))
    (if (i32.ge_u (i32.load offset=40 (local.get $b)) (global.get $UOP_S1_MAXV))
      (then (call $uop_s1_mega (local.get $b)) (return (local.get $g))))
    (global.set $uc_seed_r (local.get $best))
    (global.set $uc_seed_v (local.get $bv))
    (local.set $pc (call $uop_compile (i32.load offset=4 (local.get $g))))
    (global.set $uc_seed_r (i32.const -1))
    ;; a flush made room for it: g is gone, and so is its block
    (if (i32.eqz (call $uop_live (local.get $g))) (then (return (i32.const 0))))
    (if (i32.le_u (local.get $pc) (i32.const 1))
      (then (if (i32.eqz (local.get $pc)) (then (call $uop_s1_mega (local.get $b))))
            (return (local.get $g))))
    ;; linked like an install, but not into the map
    (i32.store (local.get $pc) (global.get $uop_gen))
    (i32.store offset=4 (local.get $pc) (i32.load offset=4 (local.get $g)))
    (local.set $vb (call $uop_start_byte (local.get $pc)))
    (if (local.get $vb)
      (then (i32.store8 (local.get $vb)
              (i32.or (i32.load8_u (local.get $vb)) (call $uop_start_bit (local.get $pc))))))
    (local.set $vb (call $uop_stamp_at (local.get $pc)))
    (i32.store offset=36 (local.get $vb) (i32.load offset=36 (local.get $b)))
    (i32.store offset=36 (local.get $b) (local.get $pc))
    (i32.store offset=40 (local.get $b) (i32.add (i32.load offset=40 (local.get $b)) (i32.const 1)))
    (global.set $uop_opt_variants (i32.add (global.get $uop_opt_variants) (i32.const 1)))
    ;; census 19: head, register, value, folded loads | decided Jccs << 16
    (if (global.get $uop_census)
      (then (call $uop_census_ev (i32.const 19) (i32.load offset=4 (local.get $g)) (local.get $best) (local.get $bv)
              (i32.or (global.get $uc_n_fold) (i32.shl (global.get $uc_n_cfold) (i32.const 16))))))
    (local.get $g))
  (func $uop_s1_mega (param $b i32)
    (if (i32.eqz (i32.and (i32.load offset=12 (local.get $b)) (i32.const 0xFF000000)))
      (then (global.set $uop_opt_mega (i32.add (global.get $uop_opt_mega) (i32.const 1)))
            (i32.store offset=12 (local.get $b) (i32.or (i32.load offset=12 (local.get $b)) (i32.const 0x01000000))))))
  (func (export "uop_opt_stat") (param $k i32) (result i32)
    (if (i32.eq (local.get $k) (i32.const 11)) (then (return (global.get $uop_opt_variants))))
    (if (i32.eq (local.get $k) (i32.const 12)) (then (return (global.get $uop_opt_mega))))
    (if (i32.eq (local.get $k) (i32.const 13)) (then (return (global.get $uop_opt_vhits))))
    (if (i32.eqz (local.get $k)) (then (return (global.get $uop_opt_stampfail))))
    (if (i32.eq (local.get $k) (i32.const 1)) (then (return (global.get $uop_opt_seams))))
    (if (i32.eq (local.get $k) (i32.const 2)) (then (return (global.get $uop_opt_svc))))
    (if (i32.eq (local.get $k) (i32.const 3)) (then (return (global.get $uop_opt_declhits))))
    (call $uc_opt_stat (i32.sub (local.get $k) (i32.const 4))))
  (global $uop_icg_retire (mut i32) (i32.const 0))
  (global $uop_icg_megas (mut i32) (i32.const 0))
  (global $uop_icg_mkills (mut i32) (i32.const 0))
  (func $uop_icg_slot (param $eip i32) (result i32)
    (i32.add (i32.add (global.get $uop_arena) (global.get $uop_wins_off))
      (i32.add (i32.const 0x3400)
        (i32.shl
          (i32.and (i32.xor (local.get $eip) (i32.shr_u (local.get $eip) (i32.const 8)))
                   (i32.const 255))
          (i32.const 3)))))
  ;; --uop-icg-respec=N (docs/uop-tier-design.md §46, default 0 = off): a site that reaches
  ;; the bar is first re-specialized up to N times -- its program killed and
  ;; its fail count reset, so the head recompiles around the target the slot
  ;; holds now -- and only then refused. A site monomorphic in phases (msvcrt
  ;; qsort's comparator: one per qsort call) keeps a cache; one that flips
  ;; every trip spends N more compiles. The slot's fail word keeps the fails
  ;; in its low 16 bits and the re-specializations above them.
  (global $uop_icg_respec (mut i32) (i32.const 0))
  (global $uop_icg_respecs (mut i32) (i32.const 0))
  (func $uop_icg_count (param $eip i32)
    (local $s i32) (local $n i32) (local $w i32)
    (if (i32.eqz (global.get $uop_icg_mega)) (then (return)))
    (local.set $s (call $uop_icg_slot (local.get $eip)))
    (if (i32.ne (i32.load (local.get $s)) (local.get $eip))
      (then (i32.store (local.get $s) (local.get $eip))
            (i32.store offset=4 (local.get $s) (i32.const 0))))
    (local.set $w (i32.load offset=4 (local.get $s)))
    (local.set $n (i32.add (i32.and (local.get $w) (i32.const 0xFFFF)) (i32.const 1)))
    (if (i32.and (i32.ge_u (local.get $n) (global.get $uop_icg_mega))
                 (i32.lt_u (i32.shr_u (local.get $w) (i32.const 16)) (global.get $uop_icg_respec)))
      (then
        (global.set $uop_icg_respecs (i32.add (global.get $uop_icg_respecs) (i32.const 1)))
        (i32.store offset=4 (local.get $s)
          (i32.and (i32.add (local.get $w) (i32.const 0x10000)) (i32.const 0xFFFF0000)))
        (global.set $uop_icg_retire (i32.const 1))
        (return)))
    (if (i32.gt_u (local.get $n) (i32.const 0xFFFF)) (then (local.set $n (i32.const 0xFFFF))))
    (i32.store offset=4 (local.get $s) (i32.or (i32.and (local.get $w) (i32.const 0xFFFF0000)) (local.get $n)))
    (if (i32.eq (local.get $n) (global.get $uop_icg_mega))
      (then (global.set $uop_icg_megas (i32.add (global.get $uop_icg_megas) (i32.const 1)))))
    (if (i32.ge_u (local.get $n) (global.get $uop_icg_mega))
      (then (global.set $uop_icg_retire (i32.const 1)))))
  (func (export "set_uop_icg_respec") (param $n i32)
    (global.set $uop_icg_respec (select (local.get $n) (i32.const 0) (i32.gt_s (local.get $n) (i32.const 0)))))
  (func (export "get_uop_icg_respec") (result i32) (global.get $uop_icg_respec))
  (func (export "uop_icg_respecs") (result i32) (global.get $uop_icg_respecs))
  ;; 07e: may an FF /2 at eip still get an inline cache?
  (func $uop_icg_is_mega (param $eip i32) (result i32)
    (local $s i32)
    (if (i32.eqz (global.get $uop_icg_mega)) (then (return (i32.const 0))))
    (local.set $s (call $uop_icg_slot (local.get $eip)))
    (i32.and (i32.eq (i32.load (local.get $s)) (local.get $eip))
             (i32.ge_u (i32.and (i32.load offset=4 (local.get $s)) (i32.const 0xFFFF)) (global.get $uop_icg_mega))))
  (func (export "set_uop_icg_mega") (param $n i32)
    (global.set $uop_icg_mega (select (local.get $n) (i32.const 0) (i32.gt_s (local.get $n) (i32.const 0)))))
  (func (export "get_uop_icg_mega") (result i32) (global.get $uop_icg_mega))
  ;; uop_icg_site(i): the i-th worst-failing site (0-3, unsorted), i+4 its fails
  (func (export "uop_icg_site") (param $i i32) (result i32)
    (if (i32.eqz (local.get $i)) (then (return (global.get $uop_icf_e0))))
    (if (i32.eq (local.get $i) (i32.const 1)) (then (return (global.get $uop_icf_e1))))
    (if (i32.eq (local.get $i) (i32.const 2)) (then (return (global.get $uop_icf_e2))))
    (if (i32.eq (local.get $i) (i32.const 3)) (then (return (global.get $uop_icf_e3))))
    (if (i32.eq (local.get $i) (i32.const 4)) (then (return (global.get $uop_icf_n0))))
    (if (i32.eq (local.get $i) (i32.const 5)) (then (return (global.get $uop_icf_n1))))
    (if (i32.eq (local.get $i) (i32.const 6)) (then (return (global.get $uop_icf_n2))))
    (if (i32.eq (local.get $i) (i32.const 7)) (then (return (global.get $uop_icf_n3))))
    (i32.const 0))

  ;; Tier state. Off by default and per instance: only the instance that
  ;; armed it (run.js --uop, main thread) ever installs, because the arena is
  ;; one region and the programs name that instance's $reg_base.
  (global $uop_enabled (mut i32) (i32.const 0))
  (global $uop_gen     (mut i32) (i32.const 1))
  (global $uop_nranges (mut i32) (i32.const 0))
  ;; Bytes of program code placed since the last flush (07e $uop_compile).
  (global $uop_alloc   (mut i32) (i32.const 0))
  (global $uop_installs (mut i32) (i32.const 0))
  (global $uop_kills    (mut i32) (i32.const 0))
  (global $uop_enters   (mut i32) (i32.const 0))
  ;; Set by EXITB for the enter op that is still on the stack: never live
  ;; across a return to the run loop.
  (global $uop_bexit    (mut i32) (i32.const 0))
  (global $uop_blocks   (mut i64) (i64.const 0))
  (global $uop_head_exits (mut i32) (i32.const 0))
  (global $uop_retired_poor (mut i32) (i32.const 0))
  ;; Entries that kept their windows / that had to poison them again.
  (global $uop_win_kept  (mut i32) (i32.const 0))
  (global $uop_win_reset (mut i32) (i32.const 0))

  ;; --uop-census: one record per verdict, through log_i32 (tools/uop-census.js
  ;; reads them back). A record is 0xC5E50000|kind, then four fields:
  ;;   1 compiled   head, decline reason (0 = installed, 0xFFFF busy), insns, 0
  ;;   2 poor       head, enters, blocks, the EIP it left by
  ;;   3 code write head, enters, blocks, the written address
  ;;   4 flush      gen, bytes placed, ranges, 0
  ;;   5 flush-all  (then a 4): every verdict is forgotten too
  ;;   6 live       head, enters, blocks, 0      (uop_census_dump, at exit)
  ;;   7 marker     head, 0, 0, 0                (declined or poor, at exit)
  ;;   8 hot table  takeovers, warm takeovers (count >= 16), threshold probes, 0
  ;;                (at exit; the 512-slot $bx_hot_bump table)
  ;;   9 unsup      head, opcode signature (07e $uc_sig), its address, reason
  ;;                (before the kind-1 record of a scan-limit, head-unsupported
  ;;                or no-backedge decline: each unsupported insn the scan hit)
  ;; Program lifetimes (so a head's enters sum over every program it had, not
  ;; just the one live at exit; docs/uop-tier-design.md §23.7):
  ;;  10 flushed    head, enters, blocks, work   (each live program, at a flush)
  ;;  11 live       head, enters, blocks, work   (each live program in the arena
  ;;                at exit, including ones a map way no longer names)
  ;;  12 mega kill  head, enters, blocks, work   (killed at a megamorphic ICG)
  ;;  20 evicted    head, enters, blocks, work   (--uop-evict's cursor took it)
  ;;  13 exits      head, dominant exit EIP (Misra-Gries), its net count, exits
  ;;                to a cut landing; follows every 2, 3, 10, 11 and 12
  ;; and what a program was built from (07e, at install, before its kind 1):
  ;;  14 call site  head, site EIP, target, class (0 E8, 1 icall, 2 IAT)
  ;;  15 range      head, lo, hi, 0  (a run of consecutive instructions)
  ;;  16 cut        head, landing EIP, 0, 0  (07e $uc_form_trace)
  ;;  17 retry      head, first reason, calls followed, is-trace  (07e
  ;;                $uc_lower_head, before the nocall retry)
  ;;  18 rung       head, mode, final reason (0 = compiled), span  (07e
  ;;                $uc_lower_head, after any 17: the attempt that ended the
  ;;                retry ladder; mode 0 calls followed at a halved span,
  ;;                1 only the icall sites cut, 2 nocall keeping the head's
  ;;                own call, 3 nocall)
  (global $uop_census (mut i32) (i32.const 0))
  (func $uop_census_ev (param $k i32) (param $a i32) (param $b i32) (param $c i32) (param $d i32)
    (call $host_log_i32 (i32.or (i32.const 0xC5E50000) (local.get $k)))
    (call $host_log_i32 (local.get $a))
    (call $host_log_i32 (local.get $b))
    (call $host_log_i32 (local.get $c))
    (call $host_log_i32 (local.get $d)))
  (func (export "set_uop_census") (param $on i32)
    (global.set $uop_census (i32.ne (local.get $on) (i32.const 0))))
  ;; Census only: where each entry of a program left. Header +36/+40 hold a
  ;; Misra-Gries majority candidate for the exit EIP and its net count, +44
  ;; the exits to a trace cut landing (both unused otherwise, zeroed at
  ;; placement). An exit back to the head is +24's already.
  (func $uop_census_exit (param $op i32)
    (local $e i32)
    (local.set $e (global.get $eip))
    ;; --hist-gate-paths: {0xFFFFFFFE -> exit EIP}, every exit, its own head too
    (if (i32.and (global.get $hist_gate_paths)
                 (i32.and (i32.ne (global.get $edge_hist_enabled) (i32.const 0))
                          (i32.ne (global.get $handler_hist_enabled) (i32.const 0))))
      (then (call $edge_hist_record (i32.const -2) (local.get $e))))
    (if (i32.eq (local.get $e) (i32.load offset=4 (local.get $op))) (then (return)))
    ;; the head block $run counted was a tier enter, not threaded work
    (if (global.get $handler_hist_enabled)
      (then (call $hot_block_hist_unrecord (i32.load offset=4 (local.get $op)))))
    (if (call $uop_cut_probe (local.get $e))
      (then (i32.store offset=44 (local.get $op) (i32.add (i32.load offset=44 (local.get $op)) (i32.const 1)))))
    (if (i32.eq (i32.load offset=36 (local.get $op)) (local.get $e))
      (then (i32.store offset=40 (local.get $op) (i32.add (i32.load offset=40 (local.get $op)) (i32.const 1))) (return)))
    (if (i32.eqz (i32.load offset=40 (local.get $op)))
      (then (i32.store offset=36 (local.get $op) (local.get $e))
            (i32.store offset=40 (local.get $op) (i32.const 1)) (return)))
    (i32.store offset=40 (local.get $op) (i32.sub (i32.load offset=40 (local.get $op)) (i32.const 1))))
  (func $uop_census_exits (param $pc i32)
    (call $uop_census_ev (i32.const 13) (i32.load offset=4 (local.get $pc))
      (i32.load offset=36 (local.get $pc)) (i32.load offset=40 (local.get $pc))
      (i32.load offset=44 (local.get $pc))))
  (func $uop_census_prog (param $k i32) (param $pc i32)
    (call $uop_census_ev (local.get $k) (i32.load offset=4 (local.get $pc))
      (i32.load offset=16 (local.get $pc)) (i32.load offset=20 (local.get $pc))
      (i32.load offset=32 (local.get $pc)))
    (call $uop_census_exits (local.get $pc)))
  ;; Every live program of this generation, by the start bitmap: a program
  ;; whose map way was taken over is still entered through its enter op.
  (func $uop_census_arena (param $k i32)
    (local $i i32) (local $b i32) (local $j i32) (local $pc i32)
    (block $d (loop $l
      (br_if $d (i32.ge_u (local.get $i) (global.get $UOP_STARTS_BYTES)))
      (local.set $b (i32.load8_u (i32.add (i32.add (global.get $uop_arena) (global.get $uop_starts_off))
                                          (local.get $i))))
      (if (local.get $b)
        (then
          (local.set $j (i32.const 0))
          (block $bd (loop $bl
            (br_if $bd (i32.ge_u (local.get $j) (i32.const 8)))
            (if (i32.and (local.get $b) (i32.shl (i32.const 1) (local.get $j)))
              (then
                (local.set $pc (i32.add (global.get $uop_arena)
                  (i32.shl (i32.add (i32.shl (local.get $i) (i32.const 3)) (local.get $j)) (i32.const 4))))
                (if (call $uop_live (local.get $pc))
                  (then (call $uop_census_prog (local.get $k) (local.get $pc))))))
            (local.set $j (i32.add (local.get $j) (i32.const 1)))
            (br $bl)))))
      (local.set $i (i32.add (local.get $i) (i32.const 1)))
      (br $l))))
  (func (export "uop_census_dump")
    (local $i i32) (local $s i32) (local $pc i32)
    (call $uop_census_ev (i32.const 8) (global.get $bx_hot_evicts)
      (global.get $bx_hot_evicts_warm) (global.get $bx_walk_hot_probes) (i32.const 0))
    (call $uop_census_arena (i32.const 11))
    (block $d (loop $l
      (br_if $d (i32.ge_u (local.get $i) (i32.shr_u (global.get $uop_map_bytes) (i32.const 3))))
      (local.set $s (i32.add (i32.add (global.get $uop_arena) (global.get $uop_map_off))
                             (i32.shl (local.get $i) (i32.const 3))))
      (local.set $pc (i32.load offset=4 (local.get $s)))
      (if (i32.eq (local.get $pc) (i32.const 1))
        (then (call $uop_census_ev (i32.const 7) (i32.load (local.get $s))
                (i32.const 0) (i32.const 0) (i32.const 0))))
      (if (i32.gt_u (local.get $pc) (i32.const 15))
        (then (if (call $uop_live (local.get $pc))
          (then (call $uop_census_ev (i32.const 6) (i32.load offset=4 (local.get $pc))
                  (i32.load offset=16 (local.get $pc)) (i32.load offset=20 (local.get $pc))
                  (i32.const 0))))))
      (local.set $i (i32.add (local.get $i) (i32.const 1)))
      (br $l))))

  ;; Anything that can make a proved window wrong calls this (see the top of
  ;; the file). Shared by every instance: a mapping is process-wide, and so
  ;; is the code-page bitmap.
  (func $uop_win_bump
    (drop (i32.atomic.rmw.add (global.get $UOP_WIN_EPOCH) (i32.const 1))))

  ;; Empty a slot: every access through it misses (lo/span/delta), rw kept.
  (func $uop_window_poison (param $w i32)
    (i32.store (local.get $w) (i32.const 0xFFFFFFF0))
    (i32.store offset=4 (local.get $w) (i32.const 4))
    (i32.store offset=8 (local.get $w)
      (i32.sub (global.get $NULL_SENTINEL) (i32.const 0xFFFFFFF0))))

  ;; Prove [lo, lo+len) is one affine mapping and, for a written window, that
  ;; no page in it holds decoded code. Fill the slot and answer 1, or leave it
  ;; poisoned (every access then misses) and answer 0. The slot outlives this
  ;; run, so a failure must not leave half of a window behind.
  (func $uop_window_set (param $w i32) (param $lo i32) (param $len i32) (param $rw i32) (result i32)
    (if (global.get $uwc_on)
      (then (return (call $uwc_set (local.get $w) (local.get $lo) (local.get $len)
                      (local.get $rw) (i32.const 0)))))
    (return_call $uop_window_set_raw (local.get $w) (local.get $lo) (local.get $len) (local.get $rw)))
  (func $uop_window_set_raw (param $w i32) (param $lo i32) (param $len i32) (param $rw i32) (result i32)
    (local $wa i32) (local $p i32) (local $end i32)
    (call $uop_window_poison (local.get $w))
    (if (i32.eqz (local.get $len)) (then (return (i32.const 0))))
    (local.set $wa (call $g2w_affine_span (local.get $lo) (local.get $len)))
    (if (i32.eq (local.get $wa) (global.get $NULL_SENTINEL))
      (then (return (i32.const 0))))
    (if (local.get $rw)
      (then
        (local.set $end (i32.add (local.get $lo) (i32.sub (local.get $len) (i32.const 1))))
        (local.set $p (local.get $lo))
        (block $ok (loop $pages
          (if (call $store_page_needs_barrier (local.get $p)) (then (return (i32.const 0))))
          (br_if $ok (i32.eq (i32.and (local.get $p) (i32.const 0xFFFFF000))
                             (i32.and (local.get $end) (i32.const 0xFFFFF000))))
          (local.set $p (i32.add (i32.and (local.get $p) (i32.const 0xFFFFF000)) (i32.const 0x1000)))
          (br $pages)))))
    (i32.store (local.get $w) (local.get $lo))
    (i32.store offset=8 (local.get $w) (i32.sub (local.get $wa) (local.get $lo)))
    (i32.store offset=12 (local.get $w) (local.get $rw))
    (i32.store offset=4 (local.get $w) (local.get $len))
    (i32.const 1))

  ;; Poison a program's windows and stamp them with the epoch they will be
  ;; proved under. $ep is read BEFORE the slots are emptied: a bump racing
  ;; this (another thread) leaves the older stamp, so the next entry poisons
  ;; again -- the error only ever runs toward re-guarding.
  (func $uop_windows_reset (param $op i32) (param $ep i32)
    (local $w i32) (local $n i32)
    (local.set $n (i32.and (i32.load offset=8 (local.get $op)) (i32.const 0xFFFF)))
    (local.set $w (i32.load offset=12 (local.get $op)))
    (block $d (loop $l
      (br_if $d (i32.eqz (local.get $n)))
      (if (global.get $uwc_on) (then (call $uwc_shadow_drop (local.get $w))))
      (call $uop_window_poison (local.get $w))
      (local.set $w (i32.add (local.get $w) (i32.const 16)))
      (local.set $n (i32.sub (local.get $n) (i32.const 1)))
      (br $l)))
    (i32.store offset=28 (local.get $op) (local.get $ep)))

  ;; The slow half of every access: the address left its window. Re-guard on
  ;; the page it is in now (keeping the slot's rw), then answer whether the
  ;; proved window holds the whole access; 0 exits through the op's stub.
  ;;
  ;; An access that straddles its page is served when the window the proof
  ;; left reaches past that page (a wide re-guard of an affine 64KB block),
  ;; as $uop_fast's inline TLB hit serves it from the same proof. Answering
  ;; 0 for it here, before the proof, made the outcome of one window miss
  ;; depend on whether the TLB still held the block: a deopt, and so a
  ;; threaded block decoded at that instruction, only when it did not. A TLB
  ;; hit must mean exactly what this answer means, or the TLB's size moves
  ;; the block clock (uop-tier-design section 55.3; $uop_rg_block_ok's
  ;; bitmap group was the other half of that).
  (func $uop_reguard (param $w i32) (param $ga i32) (param $size i32) (result i32)
    (global.set $uop_reguards (i32.add (global.get $uop_reguards) (i32.const 1)))
    (if (global.get $uwc_on)
      (then (return (call $uwc_reguard (local.get $w) (local.get $ga) (local.get $size)))))
    (if (i32.eqz (call $uop_reguard_page (local.get $w) (i32.and (local.get $ga) (i32.const 0xFFFFF000))))
      (then (return (i32.const 0))))
    ;; lo <= the page <= ga, and span is at most the 64KB block
    (i32.le_u (i32.add (i32.sub (local.get $ga) (i32.load (local.get $w))) (local.get $size))
              (i32.load offset=4 (local.get $w))))
  ;; Prove slot $w's window around page $pg (one page, or the wide re-guard).
  (func $uop_reguard_page (param $w i32) (param $pg i32) (result i32)
    (if (i32.ne (global.get $uop_rg_mask) (i32.const 0xFFFFF000))
      (then
        ;; --uop-reguard-lazy: widen only on evidence of a walk -- the slot's
        ;; window is one page in the same span-aligned block, or the missed
        ;; page touches either end of the window. Anything else (a poisoned
        ;; slot, an object somewhere else in a sparse heap) proves its one
        ;; page, so a short routine that touches a different heap block on
        ;; every entry stops paying a 16-page proof it throws away.
        (if (i32.eqz (global.get $uop_rg_lazy))
          (then (return_call $uop_reguard_wide (local.get $w) (local.get $pg))))
        ;; --uop-reguard-lazy=sparse (2): lazy only for a page outside the
        ;; direct window (the sparse VirtualAlloc heap, where GM7's re-guards
        ;; land); image and direct-window pages keep the wide proof, since
        ;; lazy there cost Diablo +13% (more kills and recompiles).
        (if (i32.and (i32.eq (global.get $uop_rg_lazy) (i32.const 2))
                     (i32.lt_u (i32.add (i32.sub (local.get $pg) (global.get $image_base))
                                        (global.get $GUEST_BASE))
                               (region.end $DIRECT_WINDOW)))
          (then (return_call $uop_reguard_wide (local.get $w) (local.get $pg))))
        (if (call $uop_rg_walking (local.get $w) (local.get $pg))
          (then (return_call $uop_reguard_wide (local.get $w) (local.get $pg))))
        (global.set $uop_rg_lazy_one (i32.add (global.get $uop_rg_lazy_one) (i32.const 1)))))
    (call $uop_window_set (local.get $w) (local.get $pg) (i32.const 0x1000)
      (i32.load offset=12 (local.get $w))))

  ;; A re-guard proves more than the page it missed on. --uop-win-census
  ;; measured it (docs/uop-tier-design.md section 14): with one-page
  ;; windows a stream re-guards at every page it walks onto -- Diablo 1.46
  ;; re-guards per entry, Moorhuhn 3 4.9 -- and 65-99.9% of them land inside
  ;; the affine run the slot's previous window was already in. So grow the
  ;; window from the missed page, a page at a time in both directions, while
  ;; the next page has the same guest->wasm delta and (for a written window)
  ;; holds no decoded code, up to the $uop_rg_mask-aligned block containing
  ;; it (64KB by default; --uop-reguard-span=4096 restores one page). Every
  ;; page it covers is proved exactly as $uop_window_set proves one, so the
  ;; epoch rules are unchanged: nothing it relied on can change without a
  ;; $uop_win_bump.
  (global $uop_rg_mask (mut i32) (i32.const 0xFFFF0000))
  ;; --uop-reguard-lazy (off by default) and the re-guards it kept to one page
  (global $uop_rg_lazy (mut i32) (i32.const 0))
  (global $uop_rg_lazy_one (mut i32) (i32.const 0))
  ;; Slot $w missed on page $pg: is it walking? Its window (+0 lo, +4 span;
  ;; a poisoned slot's span is under a page) is one page in $pg's block, or
  ;; $pg is the page just past either end.
  (func $uop_rg_walking (param $w i32) (param $pg i32) (result i32)
    (local $lo i32) (local $sp i32)
    (local.set $lo (i32.load (local.get $w)))
    (local.set $sp (i32.load offset=4 (local.get $w)))
    (if (i32.lt_u (local.get $sp) (i32.const 0x1000)) (then (return (i32.const 0))))
    (i32.or
      (i32.and (i32.eq (local.get $sp) (i32.const 0x1000))
               (i32.eq (i32.and (local.get $lo) (global.get $uop_rg_mask))
                       (i32.and (local.get $pg) (global.get $uop_rg_mask))))
      (i32.or (i32.eq (local.get $pg) (i32.add (local.get $lo) (local.get $sp)))
              (i32.eq (i32.add (local.get $pg) (i32.const 0x1000)) (local.get $lo)))))
  (func (export "set_uop_reguard_lazy") (param $on i32) (global.set $uop_rg_lazy (local.get $on)))
  (func (export "uop_rg_lazy_one") (result i32) (global.get $uop_rg_lazy_one))
  ;; ---- --uop-opt 0x2000000 TLB: proved 64KB blocks, reused inline ----
  ;; A re-guard that proved a whole 64KB block (the common case on
  ;; Spelunky: 16.0 pages per re-guard, docs/design/uop-optimizer-pipeline.md
  ;; 10.8) leaves {block|1, delta, rw, epoch} in a 16-entry direct-mapped
  ;; table in this arena's windows area (+0x4000 since section 55). A later
  ;; window miss in $uop_fast whose block is there, proved under the current
  ;; $UOP_WIN_EPOCH and for writes if the slot writes, installs that window
  ;; and re-runs the op without leaving $uop_fast. The proof is the one
  ;; $uop_reguard_wide would make again: everything it read bumps the epoch.
  (global $uop_tlb_fills (mut i32) (i32.const 0))
  (global $uop_tlb_hits (mut i32) (i32.const 0))
  ;; Section 55: the table is 256 entries at +0x4000 of the windows area,
  ;; indexed by block bits 16-23 xor 24-31 under --uop-opt2 0x10 (TLB256);
  ;; without the bit 16 entries on bits 16-19, as before. $uop_flush_all
  ;; sets the masks from $uop_opt2 when it clears the table.
  (global $uop_tlb_mask (mut i32) (i32.const 0xFF0))
  (global $uop_tlb_mask2 (mut i32) (i32.const 0xFF0))
  (func $uop_tlb_slot (param $ga i32) (result i32)
    (i32.add (i32.add (global.get $uop_arena) (global.get $uop_wins_off))
             (i32.add (i32.const 0x4000)
               (i32.xor (i32.and (i32.shr_u (local.get $ga) (i32.const 12)) (global.get $uop_tlb_mask))
                        (i32.and (i32.shr_u (local.get $ga) (i32.const 20)) (global.get $uop_tlb_mask2))))))

  (func (export "uop_tlb_stat") (param $k i32) (result i32)
    (if (i32.eqz (local.get $k)) (then (return (global.get $uop_tlb_fills))))
    (if (i32.eq (local.get $k) (i32.const 1)) (then (return (global.get $uop_tlb_hits))))
    (global.get $uop_reguards))
  (global $uop_rg_pages (mut i32) (i32.const 0))   ;; pages proved by wide re-guards
  (global $uop_rg_nonadj (mut i32) (i32.const 0))  ;; growth stopped at a non-adjacent backing page
  (func $uop_reguard_wide (param $w i32) (param $pg i32) (result i32)
    (local $rw i32) (local $wa i32) (local $lo i32) (local $hi i32)
    (local $blo i32) (local $bhi i32) (local $ep i32) (local $t i32)
    ;; the epoch the proof below is made under (read first: a bump racing it
    ;; leaves an older stamp on the TLB entry, which then never hits)
    (local.set $ep (i32.load (global.get $UOP_WIN_EPOCH)))
    (local.set $rw (i32.load offset=12 (local.get $w)))
    (if (i32.eqz (call $uop_window_set (local.get $w) (local.get $pg) (i32.const 0x1000)
                   (local.get $rw)))
      (then (return (i32.const 0))))
    ;; the page is proved and the slot holds it; delta = wa - guest
    (local.set $wa (i32.add (local.get $pg) (i32.load offset=8 (local.get $w))))
    (local.set $blo (i32.and (local.get $pg) (global.get $uop_rg_mask)))
    (local.set $bhi (i32.add (local.get $blo)
      (i32.add (i32.xor (global.get $uop_rg_mask) (i32.const -1)) (i32.const 1))))
    ;; The common case first: the whole block is one affine run with no code
    ;; page in it -- one span proof and one 16-bit bitmap load per 64KB,
    ;; instead of a proof and a bitmap test per page.
    (if (call $uop_rg_block_ok (local.get $blo) (local.get $bhi)
          (i32.sub (local.get $wa) (i32.sub (local.get $pg) (local.get $blo)))
          (local.get $rw))
      (then
        (local.set $lo (local.get $blo))
        (local.set $hi (local.get $bhi))
        ;; --uop-opt 0x2000000 TLB: remember the proved 64KB block
        (if (i32.and (i32.ne (i32.and (global.get $uop_opt) (i32.const 0x2000000)) (i32.const 0))
                     (i32.eq (global.get $uop_rg_mask) (i32.const 0xFFFF0000)))
          (then
            (local.set $t (call $uop_tlb_slot (local.get $blo)))
            (i32.store offset=4 (local.get $t) (i32.load offset=8 (local.get $w)))
            (i32.store offset=8 (local.get $t) (i32.ne (local.get $rw) (i32.const 0)))
            (i32.store offset=12 (local.get $t) (local.get $ep))
            (i32.store (local.get $t) (i32.or (local.get $blo) (i32.const 1)))
            (global.set $uop_tlb_fills (i32.add (global.get $uop_tlb_fills) (i32.const 1))))))
      (else (call $uop_rg_grow (local.get $pg) (local.get $wa) (local.get $blo)
                (local.get $bhi) (local.get $rw))
        (local.set $lo (global.get $uop_rg_lo))
        (local.set $hi (global.get $uop_rg_hi))))
    (global.set $uop_rg_pages (i32.add (global.get $uop_rg_pages)
      (i32.shr_u (i32.sub (local.get $hi) (local.get $lo)) (i32.const 12))))
    ;; delta unchanged; lo first, then span (a 4-byte access compares
    ;; ga - lo against span - 4, and both only ever grow the covered range)
    (i32.store (local.get $w) (local.get $lo))
    (i32.store offset=4 (local.get $w) (i32.sub (local.get $hi) (local.get $lo)))
    (i32.const 1))

  ;; Is [blo, bhi) one affine run starting at wasm $wlo, and -- for a written
  ;; window -- free of code pages? Within a 64KB-aligned block the code-page
  ;; bitmap's slot hash (04-cache $code_page_slot: (ga>>12 ^ ga>>28 ^
  ;; (ga>>30)<<15) & 0xFFFF) only permutes the low four slot bits and flips a
  ;; per-block constant bit 15, so the block's sixteen pages are
  ;; exactly one aligned 16-bit group: one load answers "any code here". A
  ;; span narrower than 64KB tests its whole enclosing group, which can only
  ;; refuse more, never less. The group is (ga>>16 & 0xFFF) with bit 11
  ;; flipped by ga bit 30 (slot bit 15), so its byte offset is
  ;; (ga>>15 & 0x1FFE) ^ (ga>>18 & 0x1000). Until section 55.3 the flip was
  ;; left out: every block with bit 30 set (0x40000000-0x7FFFFFFF,
  ;; 0xC0000000-) read another block's group, so a written window could
  ;; cover a code page and take stores without invalidation, and the TLB
  ;; kept that verdict for as long as its entry lived.
  (func $uop_rg_code_group (param $g i32) (result i32)
    (i32.xor (i32.and (i32.shr_u (local.get $g) (i32.const 15)) (i32.const 0x1FFE))
             (i32.and (i32.shr_u (local.get $g) (i32.const 18)) (i32.const 0x1000))))
  (func $uop_rg_block_ok (param $blo i32) (param $bhi i32) (param $wlo i32) (param $rw i32) (result i32)
    (local $g i32)
    (if (i32.ne (call $g2w_affine_span (local.get $blo) (i32.sub (local.get $bhi) (local.get $blo)))
                (local.get $wlo))
      (then (return (i32.const 0))))
    (if (i32.eqz (local.get $rw)) (then (return (i32.const 1))))
    (if (call $page_watch_any (local.get $wlo) (i32.sub (local.get $bhi) (local.get $blo)))
      (then (return (i32.const 0))))
    (local.set $g (local.get $blo))
    (loop $l
      (if (i32.load16_u (i32.add (global.get $CODE_PAGE_BITMAP) (call $uop_rg_code_group (local.get $g))))
        (then (return (i32.const 0))))
      (local.set $g (i32.add (local.get $g) (i32.const 0x10000)))
      (br_if $l (i32.lt_u (local.get $g) (local.get $bhi))))
    (i32.const 1))

  ;; The block is not wholly usable: grow from the proved page one page at a
  ;; time in both directions, stopping at a non-adjacent or unmapped page or
  ;; (written window) a code page. Answers in $uop_rg_lo / $uop_rg_hi.
  (global $uop_rg_lo (mut i32) (i32.const 0))
  (global $uop_rg_hi (mut i32) (i32.const 0))
  (func $uop_rg_grow (param $pg i32) (param $wa i32) (param $blo i32) (param $bhi i32) (param $rw i32)
    (local $lo i32) (local $hi i32) (local $nw i32)
    (local.set $lo (local.get $pg))
    (local.set $hi (i32.add (local.get $pg) (i32.const 0x1000)))
    (block $up (loop $grow_up
      (br_if $up (i32.ge_u (local.get $hi) (local.get $bhi)))
      (local.set $nw (call $g2w_affine_span (local.get $hi) (i32.const 0x1000)))
      (if (i32.ne (local.get $nw)
            (i32.add (local.get $wa) (i32.sub (local.get $hi) (local.get $pg))))
        (then
          (if (i32.ne (local.get $nw) (global.get $NULL_SENTINEL))
            (then (global.set $uop_rg_nonadj (i32.add (global.get $uop_rg_nonadj) (i32.const 1)))))
          (br $up)))
      (br_if $up (i32.and (i32.ne (local.get $rw) (i32.const 0))
                          (call $store_page_needs_barrier (local.get $hi))))
      (local.set $hi (i32.add (local.get $hi) (i32.const 0x1000)))
      (br $grow_up)))
    (block $down (loop $grow_down
      (br_if $down (i32.le_u (local.get $lo) (local.get $blo)))
      (local.set $nw (call $g2w_affine_span (i32.sub (local.get $lo) (i32.const 0x1000)) (i32.const 0x1000)))
      (if (i32.ne (local.get $nw)
            (i32.sub (i32.add (local.get $wa) (i32.sub (local.get $lo) (local.get $pg))) (i32.const 0x1000)))
        (then
          (if (i32.ne (local.get $nw) (global.get $NULL_SENTINEL))
            (then (global.set $uop_rg_nonadj (i32.add (global.get $uop_rg_nonadj) (i32.const 1)))))
          (br $down)))
      (br_if $down (i32.and (i32.ne (local.get $rw) (i32.const 0))
                            (call $store_page_needs_barrier (i32.sub (local.get $lo) (i32.const 0x1000)))))
      (local.set $lo (i32.sub (local.get $lo) (i32.const 0x1000)))
      (br $grow_down)))
    (global.set $uop_rg_lo (local.get $lo))
    (global.set $uop_rg_hi (local.get $hi)))
  (func (export "set_uop_reguard_span") (param $bytes i32)
    (global.set $uop_rg_mask
      (i32.xor (i32.sub (select (local.get $bytes) (i32.const 0x1000)
                          (i32.gt_u (local.get $bytes) (i32.const 0x1000)))
                        (i32.const 1))
               (i32.const -1))))

  ;; --uop-win-census: what kind of memory every window proof lands on, why
  ;; the failures fail, and -- for each re-guard -- whether a window WIDER
  ;; than the one page $uop_reguard proves would already have covered it
  ;; (docs/uop-tier-design.md, contiguity census). Off unless
  ;; set_uop_win_census(1); when off every hook is one global test on a path
  ;; that is already a call. Main instance only: the counters and the shadow
  ;; table live in this arena's $uop_wins_off area, which compiled programs
  ;; never use (each owns its slots).
  ;;
  ;; i64 counters at +0 (index k, 8 bytes each):
  ;;   ctx 0 = GUARD op / window_set from anywhere else, ctx 1 = re-guard;
  ;;   base = ctx*16: +0 calls, +1 direct ok, +2 DIB ok, +3 sparse ok one page,
  ;;   +4 sparse ok multi-page, +5 sparse fail first page unmapped, +6 wrap,
  ;;   +7 sparse fail later page unmapped, +8 sparse fail NON-ADJACENT backing,
  ;;   +9 fail: written window holds a code page, +10 straddles its page
  ;;   (re-guard), +11 len 0, +12 direct/DIB span running off its window.
  ;;   32 + (kind-1)*8, per re-guard whose slot's previous window is known,
  ;;   by that window's kind (1 direct, 2 DIB, 3 sparse): +0 count, +1 the
  ;;   page next to the previous window (a stream walking on), +2 inside the
  ;;   previous window's affine run (backing already adjacent: widening the
  ;;   re-guard alone would cover it), +3 inside its committed guest run and
  ;;   the same allocation but past a backing break (contiguous backing would
  ;;   cover it), +4 committed-run but another allocation, +5 none of these.
  ;;   56 re-guards with no known previous window (first touch after
  ;;   poisoning, or evicted), 57 shadow evictions, 58/59 summed affine /
  ;;   committed run pages over sparse successes, 60 their count.
  ;;   64.. bulk $g2w_affine_span sparse fallbacks outside the uop tier:
  ;;   64 calls, 65 ok, 66 first page unmapped, 67 wrap, 68 later page
  ;;   unmapped, 69 NON-ADJACENT, 70 non-adjacent bytes asked, 71 ok bytes.
  ;;   72 + kind: code-page refusals (+9 of either ctx) by the memory they hit
  ;;   (1 direct, 2 DIB, 3 sparse); 76 how many; 80..95 the last sixteen
  ;;   refused pages, a ring indexed by 76.
  ;; Shadow at +1024: 256 entries x 32 bytes {w, kind, first page, last page,
  ;; affine lo, affine hi, committed lo, committed hi}, keyed by slot address.
  (global $uwc_on (mut i32) (i32.const 0))
  (global $uwc_in_uop (mut i32) (i32.const 0))
  (global $UWC_RUN_CAP i32 (i32.const 256))
  (func $uwc_base (result i32)
    (i32.add (global.get $uop_arena) (global.get $uop_wins_off)))
  (func $uwc_add (param $k i32) (param $v i32)
    (local $a i32)
    (local.set $a (i32.add (call $uwc_base) (i32.shl (local.get $k) (i32.const 3))))
    (i64.store (local.get $a)
      (i64.add (i64.load (local.get $a)) (i64.extend_i32_u (local.get $v)))))
  (func $uwc_inc (param $k i32) (call $uwc_add (local.get $k) (i32.const 1)))
  (func $uwc_shadow (param $w i32) (result i32)
    (i32.add (i32.add (call $uwc_base) (i32.const 1024))
      (i32.shl (i32.and (i32.shr_u (local.get $w) (i32.const 4)) (i32.const 255))
        (i32.const 5))))
  (func $uwc_kind (param $ga i32) (result i32)
    (if (i32.lt_u
          (i32.add (i32.sub (local.get $ga) (global.get $image_base)) (global.get $GUEST_BASE))
          (region.end $DIRECT_WINDOW))
      (then (return (i32.const 1))))
    (if (i32.lt_u (i32.sub (local.get $ga) (global.get $DIB_GUEST_BASE))
          (global.get $DIB_GUEST_CAPACITY))
      (then (return (i32.const 2))))
    (i32.const 3))
  (func $uwc_shadow_drop (param $w i32)
    (local $e i32)
    (local.set $e (call $uwc_shadow (local.get $w)))
    (if (i32.eq (i32.load (local.get $e)) (local.get $w))
      (then (i32.store (local.get $e) (i32.const 0)))))
  ;; Walk page PTEs from $p by $step (+-0x1000) while the next page is present
  ;; and, when $adj, backed right next to the current one. Answers the last
  ;; page reached (capped at $UWC_RUN_CAP steps).
  (func $uwc_walk (param $p i32) (param $step i32) (param $adj i32) (result i32)
    (local $n i32) (local $q i32) (local $wq i32)
    (block $d (loop $l
      (br_if $d (i32.ge_u (local.get $n) (global.get $UWC_RUN_CAP)))
      (local.set $q (i32.add (local.get $p) (local.get $step)))
      (local.set $wq (call $guest_page_translate (local.get $q)))
      (br_if $d (i32.eq (local.get $wq) (global.get $NULL_SENTINEL)))
      (br_if $d (i32.and (i32.ne (local.get $adj) (i32.const 0))
        (i32.ne (local.get $wq)
          (i32.add (call $guest_page_translate (local.get $p)) (local.get $step)))))
      (local.set $p (local.get $q))
      (local.set $n (i32.add (local.get $n) (i32.const 1)))
      (br $l)))
    (local.get $p))
  (func $uwc_shadow_put (param $w i32) (param $lo i32) (param $len i32) (param $k i32)
    (local $e i32) (local $first i32) (local $last i32)
    (local $alo i32) (local $ahi i32) (local $clo i32) (local $chi i32)
    (local.set $e (call $uwc_shadow (local.get $w)))
    (if (i32.and (i32.ne (i32.load (local.get $e)) (i32.const 0))
                 (i32.ne (i32.load (local.get $e)) (local.get $w)))
      (then (call $uwc_inc (i32.const 57))))
    (local.set $first (i32.and (local.get $lo) (i32.const 0xFFFFF000)))
    (local.set $last (i32.and (i32.add (local.get $lo) (i32.sub (local.get $len) (i32.const 1)))
                              (i32.const 0xFFFFF000)))
    (if (i32.eq (local.get $k) (i32.const 1))
      (then
        (local.set $alo (i32.sub (global.get $image_base) (global.get $GUEST_BASE)))
        (local.set $ahi (i32.add (local.get $alo) (region.end $DIRECT_WINDOW)))))
    (if (i32.eq (local.get $k) (i32.const 2))
      (then
        (local.set $alo (global.get $DIB_GUEST_BASE))
        (local.set $ahi (i32.add (local.get $alo) (global.get $DIB_GUEST_CAPACITY)))))
    (if (i32.eq (local.get $k) (i32.const 3))
      (then
        (local.set $alo (call $uwc_walk (local.get $first) (i32.const -4096) (i32.const 1)))
        (local.set $ahi (i32.add (call $uwc_walk (local.get $last) (i32.const 0x1000) (i32.const 1))
                                 (i32.const 0x1000)))
        (local.set $clo (call $uwc_walk (local.get $first) (i32.const -4096) (i32.const 0)))
        (local.set $chi (i32.add (call $uwc_walk (local.get $last) (i32.const 0x1000) (i32.const 0))
                                 (i32.const 0x1000)))
        (call $uwc_add (i32.const 58) (i32.shr_u (i32.sub (local.get $ahi) (local.get $alo)) (i32.const 12)))
        (call $uwc_add (i32.const 59) (i32.shr_u (i32.sub (local.get $chi) (local.get $clo)) (i32.const 12)))
        (call $uwc_inc (i32.const 60)))
      (else
        (local.set $clo (local.get $alo))
        (local.set $chi (local.get $ahi))))
    (i32.store (local.get $e) (local.get $w))
    (i32.store offset=4 (local.get $e) (local.get $k))
    (i32.store offset=8 (local.get $e) (local.get $first))
    (i32.store offset=12 (local.get $e) (local.get $last))
    (i32.store offset=16 (local.get $e) (local.get $alo))
    (i32.store offset=20 (local.get $e) (local.get $ahi))
    (i32.store offset=24 (local.get $e) (local.get $clo))
    (i32.store offset=28 (local.get $e) (local.get $chi)))
  ;; $uop_window_set with the census on: same answer, classified.
  (func $uwc_set (param $w i32) (param $lo i32) (param $len i32) (param $rw i32)
      (param $ctx i32) (result i32)
    (local $c i32) (local $r i32) (local $k i32)
    (local.set $c (i32.shl (local.get $ctx) (i32.const 4)))
    (call $uwc_inc (local.get $c))
    (global.set $uwc_in_uop (i32.const 1))
    (local.set $r (call $uop_window_set_raw (local.get $w) (local.get $lo)
                    (local.get $len) (local.get $rw)))
    (local.set $k (call $uwc_kind (local.get $lo)))
    (if (local.get $r)
      (then
        (if (i32.lt_u (local.get $k) (i32.const 3))
          (then (call $uwc_inc (i32.add (local.get $c) (local.get $k))))
          (else (call $uwc_inc (i32.add (local.get $c)
            (select (i32.const 3) (i32.const 4)
              (i32.eq (i32.and (local.get $lo) (i32.const 0xFFFFF000))
                (i32.and (i32.add (local.get $lo) (i32.sub (local.get $len) (i32.const 1)))
                  (i32.const 0xFFFFF000))))))))
        (call $uwc_shadow_put (local.get $w) (local.get $lo) (local.get $len) (local.get $k)))
      (else
        (call $uwc_shadow_drop (local.get $w))
        (if (i32.eqz (local.get $len))
          (then (call $uwc_inc (i32.add (local.get $c) (i32.const 11))))
          (else
            (if (i32.ne (call $g2w_affine_span (local.get $lo) (local.get $len))
                        (global.get $NULL_SENTINEL))
              (then (call $uwc_inc (i32.add (local.get $c) (i32.const 9)))
                    (call $uwc_inc (i32.add (i32.const 72) (local.get $k)))
                    (i64.store (i32.add (call $uwc_base)
                                 (i32.shl (i32.add (i32.const 80)
                                   (i32.and (i32.wrap_i64 (i64.load offset=608 (call $uwc_base))) (i32.const 15)))
                                   (i32.const 3)))
                               (i64.extend_i32_u (i32.and (local.get $lo) (i32.const 0xFFFFF000))))
                    (call $uwc_inc (i32.const 76)))
              (else
                (if (i32.eq (local.get $k) (i32.const 3))
                  (then (call $uwc_inc (i32.add (local.get $c)
                    (i32.add (i32.const 4) (global.get $gpas_why)))))
                  (else (call $uwc_inc (i32.add (local.get $c) (i32.const 12)))))))))))
    (global.set $uwc_in_uop (i32.const 0))
    (local.get $r))
  ;; $uop_reguard with the census on: classify against the slot's previous
  ;; window, then prove the page exactly as $uop_reguard does.
  (func $uwc_reguard (param $w i32) (param $ga i32) (param $size i32) (result i32)
    (local $e i32) (local $k i32) (local $b i32) (local $pg i32)
    (local.set $pg (i32.and (local.get $ga) (i32.const 0xFFFFF000)))
    (local.set $e (call $uwc_shadow (local.get $w)))
    (if (i32.eq (i32.load (local.get $e)) (local.get $w))
      (then
        (local.set $k (i32.load offset=4 (local.get $e)))
        (local.set $b (i32.add (i32.const 32) (i32.shl (i32.sub (local.get $k) (i32.const 1)) (i32.const 3))))
        (call $uwc_inc (local.get $b))
        (if (i32.or (i32.eq (local.get $pg) (i32.add (i32.load offset=12 (local.get $e)) (i32.const 0x1000)))
                    (i32.eq (local.get $pg) (i32.sub (i32.load offset=8 (local.get $e)) (i32.const 0x1000))))
          (then (call $uwc_inc (i32.add (local.get $b) (i32.const 1)))))
        (if (i32.lt_u (i32.sub (local.get $ga) (i32.load offset=16 (local.get $e)))
                      (i32.sub (i32.load offset=20 (local.get $e)) (i32.load offset=16 (local.get $e))))
          (then (call $uwc_inc (i32.add (local.get $b) (i32.const 2))))
          (else
            (if (i32.lt_u (i32.sub (local.get $ga) (i32.load offset=24 (local.get $e)))
                          (i32.sub (i32.load offset=28 (local.get $e)) (i32.load offset=24 (local.get $e))))
              (then
                (if (i32.and
                      (i32.ne (call $virtual_query_sparse_base (local.get $pg)) (i32.const 0))
                      (i32.eq (call $virtual_query_sparse_base (local.get $pg))
                              (call $virtual_query_sparse_base (i32.load offset=8 (local.get $e)))))
                  (then (call $uwc_inc (i32.add (local.get $b) (i32.const 3))))
                  (else (call $uwc_inc (i32.add (local.get $b) (i32.const 4))))))
              (else (call $uwc_inc (i32.add (local.get $b) (i32.const 5))))))))
      (else (call $uwc_inc (i32.const 56))))
    (if (i32.gt_u (i32.add (i32.and (local.get $ga) (i32.const 0xFFF)) (local.get $size))
                  (i32.const 0x1000))
      (then
        (call $uwc_inc (i32.const 16))
        (call $uwc_inc (i32.const 26))
        (return (i32.const 0))))
    (call $uwc_set (local.get $w) (local.get $pg) (i32.const 0x1000)
      (i32.load offset=12 (local.get $w)) (i32.const 1)))
  ;; $g2w_affine_span's sparse fallback, from anything but a window proof.
  (func $uwc_bulk_note (param $len i32) (param $wa i32)
    (if (global.get $uwc_in_uop) (then (return)))
    (call $uwc_inc (i32.const 64))
    (if (i32.ne (local.get $wa) (global.get $NULL_SENTINEL))
      (then (call $uwc_inc (i32.const 65)) (call $uwc_add (i32.const 71) (local.get $len)) (return)))
    (call $uwc_inc (i32.add (i32.const 65) (global.get $gpas_why)))
    (if (i32.eq (global.get $gpas_why) (i32.const 4))
      (then (call $uwc_add (i32.const 70) (local.get $len)))))
  (func (export "set_uop_win_census") (param $on i32)
    (if (local.get $on)
      (then (memory.fill (call $uwc_base) (i32.const 0) (i32.const 0x2400))))
    (global.set $uwc_on (i32.ne (local.get $on) (i32.const 0))))
  (func (export "uop_win_census") (param $k i32) (result f64)
    (f64.convert_i64_u (i64.load (i32.add (call $uwc_base)
      (i32.shl (i32.and (local.get $k) (i32.const 127)) (i32.const 3))))))

  ;; Run from $pc until an EXIT. $budget is block transfers, spent by every
  ;; branch op; answers what is left. $eip is the only global an EXIT writes:
  ;; the registers were never anywhere but $REGFILE.
  ;;
  ;; Two functions, so the dispatch loop makes NO calls. With a call anywhere
  ;; in it, Ion keeps $pc and $budget in stack slots across the whole loop
  ;; (tools/wasm-native.js --func='$uop_run': a store after every op and a
  ;; reload at the top of the next, on the pc chain every op depends on). So
  ;; $uop_fast runs until an op needs a call -- a window miss, GUARD, SAVECF,
  ;; BCC (GETCF inline since uop-tier-design 48) -- and hands it back here with the op still at $pc; this loop
  ;; does the call and re-enters. A miss that re-guards re-runs its op, which
  ;; changed nothing before it looked at its window.
  ;; COPY / FILL's slow half ($uop_fast took nothing). Re-guard both windows
  ;; at the extent's low end, so the next run of this op can be the fast arm;
  ;; then, when every page of the extent is mapped and no destination page
  ;; would need a store barrier (decoded code -- the write could retire this
  ;; very program -- or a watched page), run it through 05b's
  ;; $rep_movs_mem / $rep_stos_mem, the threaded rep handlers' own code, and
  ;; leave the registers where they leave them. Otherwise nothing has been
  ;; written: exit to x and let the threaded rep run it. Answers the next pc.
  (global $uop_bulk_slow_n  (mut i32) (i32.const 0))
  (global $uop_bulk_deopt_n (mut i32) (i32.const 0))
  (func (export "uop_bulk_stats") (param $k i32) (result i32)
    (select (global.get $uop_bulk_deopt_n) (global.get $uop_bulk_slow_n) (local.get $k)))
  (func $uop_bulk_span_ok (param $lo i32) (param $len i32) (param $rw i32) (result i32)
    (local $p i32) (local $end i32)
    (if (i32.eqz (local.get $len)) (then (return (i32.const 1))))
    (local.set $end (i32.add (local.get $lo) (i32.sub (local.get $len) (i32.const 1))))
    (if (i32.lt_u (local.get $end) (local.get $lo)) (then (return (i32.const 0))))
    (local.set $p (local.get $lo))
    (loop $pages
      (if (i32.eqz (call $guest_addr_mapped (local.get $p))) (then (return (i32.const 0))))
      (if (i32.and (i32.ne (local.get $rw) (i32.const 0))
                   (call $store_page_needs_barrier (local.get $p)))
        (then (return (i32.const 0))))
      (if (i32.eq (i32.and (local.get $p) (i32.const 0xFFFFF000))
                  (i32.and (local.get $end) (i32.const 0xFFFFF000)))
        (then (return (i32.const 1))))
      (local.set $p (i32.add (i32.and (local.get $p) (i32.const 0xFFFFF000)) (i32.const 0x1000)))
      (br $pages))
    (unreachable))
  (func $uop_bulk_slow (param $pc i32) (result i32)
    (local $copy i32) (local $n i32) (local $wd i32) (local $bw i32) (local $back i32)
    (local $dlo i32) (local $slo i32) (local $step i32)
    (local.set $copy (i32.eq (i32.load (local.get $pc)) (i32.const 82)))
    (local.set $n (i32.load (i32.load offset=12 (local.get $pc))))
    (local.set $wd (i32.load offset=16 (local.get $pc)))
    (if (i32.eqz (local.get $n))
      (then (return (i32.add (local.get $pc) (select (i32.const 32) (i32.const 28) (local.get $copy))))))
    (global.set $uop_bulk_slow_n (i32.add (global.get $uop_bulk_slow_n) (i32.const 1)))
    ;; n * w wraps exactly as the threaded handlers' count does
    (local.set $bw (i32.mul (local.get $n) (local.get $wd)))
    (local.set $back (select (i32.sub (local.get $bw) (local.get $wd)) (i32.const 0) (global.get $df)))
    (local.set $dlo (i32.sub (i32.load (i32.load offset=4 (local.get $pc))) (local.get $back)))
    ;; Before the re-guards below translate (and so first-touch) the span.
    (if (i32.atomic.load (region.addr $GPS_LAZY 4))
      (then (call $gps_lazy_overwrite (local.get $dlo) (local.get $bw)
        (if (result i32) (local.get $copy)
          (then (i32.sub (i32.load (i32.load offset=8 (local.get $pc))) (local.get $back)))
          (else (i32.const 0)))
        (select (local.get $bw) (i32.const 0) (local.get $copy)))))
    (drop (call $uop_reguard (i32.load offset=20 (local.get $pc)) (local.get $dlo) (i32.const 1)))
    (if (local.get $copy)
      (then
        (local.set $slo (i32.sub (i32.load (i32.load offset=8 (local.get $pc))) (local.get $back)))
        (drop (call $uop_reguard (i32.load offset=24 (local.get $pc)) (local.get $slo) (i32.const 1)))))
    (if (i32.or (i32.eqz (call $uop_bulk_span_ok (local.get $dlo) (local.get $bw) (i32.const 1)))
                (i32.and (local.get $copy)
                         (i32.eqz (call $uop_bulk_span_ok (local.get $slo) (local.get $bw) (i32.const 0)))))
      (then
        (global.set $uop_bulk_deopt_n (i32.add (global.get $uop_bulk_deopt_n) (i32.const 1)))
        (return (i32.load (i32.add (local.get $pc) (select (i32.const 28) (i32.const 24) (local.get $copy)))))))
    (local.set $step (select (i32.sub (i32.const 0) (local.get $bw)) (local.get $bw) (global.get $df)))
    (if (local.get $copy)
      (then
        (call $rep_movs_mem (i32.load (i32.load offset=4 (local.get $pc)))
                            (i32.load (i32.load offset=8 (local.get $pc)))
                            (local.get $n) (local.get $wd))
        (i32.store (i32.load offset=8 (local.get $pc))
          (i32.add (i32.load (i32.load offset=8 (local.get $pc))) (local.get $step))))
      (else
        (call $rep_stos_mem (i32.load (i32.load offset=4 (local.get $pc)))
                            (local.get $n) (local.get $wd)
                            (if (result i64) (i32.eq (local.get $wd) (i32.const 8))
                              (then (i64.load (i32.load offset=8 (local.get $pc))))
                              (else (i64.extend_i32_u (i32.load (i32.load offset=8 (local.get $pc)))))))))
    (i32.store (i32.load offset=4 (local.get $pc))
      (i32.add (i32.load (i32.load offset=4 (local.get $pc))) (local.get $step)))
    (i32.store (i32.load offset=12 (local.get $pc)) (i32.const 0))
    (i32.add (local.get $pc) (select (i32.const 32) (i32.const 28) (local.get $copy))))

  ;; MCOPY's slow half: re-guard both windows at the extents' low ends so
  ;; the next run can be the fast arm; then, when every page is mapped and no
  ;; destination page needs a store barrier, copy element by element in x86
  ;; order through $gl32/$gs32 (a page-straddling or overlapping run lands
  ;; here) and set v. Otherwise nothing has been written: exit to x, the
  ;; stub of the run's first load, and threaded code runs every pair.
  (global $uop_mcopy_slow_n  (mut i32) (i32.const 0))
  (global $uop_mcopy_deopt_n (mut i32) (i32.const 0))
  (func (export "uop_mcopy_stats") (param $k i32) (result i32)
    (select (global.get $uop_mcopy_deopt_n) (global.get $uop_mcopy_slow_n) (local.get $k)))
  (func $uop_mcopy_slow (param $pc i32) (result i32)
    (local $n i32) (local $bw i32) (local $d i32) (local $s i32) (local $i i32)
    (global.set $uop_mcopy_slow_n (i32.add (global.get $uop_mcopy_slow_n) (i32.const 1)))
    (local.set $n (i32.load offset=12 (local.get $pc)))
    (local.set $bw (i32.shl (local.get $n) (i32.const 2)))
    (local.set $d (i32.load (i32.load offset=4 (local.get $pc))))
    (local.set $s (i32.load (i32.load offset=8 (local.get $pc))))
    (drop (call $uop_reguard (i32.load offset=20 (local.get $pc)) (local.get $d) (i32.const 4)))
    (drop (call $uop_reguard (i32.load offset=24 (local.get $pc)) (local.get $s) (i32.const 4)))
    (if (i32.or (i32.eqz (call $uop_bulk_span_ok (local.get $d) (local.get $bw) (i32.const 1)))
                (i32.eqz (call $uop_bulk_span_ok (local.get $s) (local.get $bw) (i32.const 0))))
      (then
        (global.set $uop_mcopy_deopt_n (i32.add (global.get $uop_mcopy_deopt_n) (i32.const 1)))
        (return (i32.load offset=28 (local.get $pc)))))
    (block $done (loop $copy
      (br_if $done (i32.ge_u (local.get $i) (local.get $bw)))
      (call $gs32 (i32.add (local.get $d) (local.get $i)) (call $gl32 (i32.add (local.get $s) (local.get $i))))
      (local.set $i (i32.add (local.get $i) (i32.const 4)))
      (br $copy)))
    (i32.store (i32.load offset=16 (local.get $pc))
      (call $gl32 (i32.sub (i32.add (local.get $d) (local.get $bw)) (i32.const 4))))
    (i32.add (local.get $pc) (i32.const 32)))

  ;; 88 X87M code base idx sc disp w x / 89 X87MS (the same, a store) /
  ;; 90 X87R code (07e kind 32). One x87 instruction each, through 06's
  ;; $fpu_exec_mem / $fpu_exec_reg exactly as th_fpu_mem / th_fpu_reg run
  ;; it. A memory form first proves [ga, ga+size) in its window (size is
  ;; code>>12; a written window holds no decoded code), re-guarding on a
  ;; miss; a re-guard that fails exits to x before anything changed, and
  ;; threaded code runs the instruction. So $fpu_exec_mem never faults
  ;; here. A run of x87 ops is taken here without going back to $uop_fast
  ;; between them.
  (global $uop_x87_ops (mut i32) (i32.const 0))
  (func (export "uop_x87_ops") (result i32) (global.get $uop_x87_ops))
  ;; --uop-x87-census: the x87 instructions that reach this service path, by
  ;; form. 576 u32 counters at +0x2400 of the main arena's windows area (the
  ;; win census owns its first 9KB, the cut slots start at +0x3000): a
  ;; register form at (group<<6 | reg<<3 | rm), a memory form at 512 +
  ;; (group<<3 | reg). Off: one global test per service op.
  (global $uop_x87_census (mut i32) (i32.const 0))
  (func $uop_x87_hist_slot (param $k i32) (result i32)
    (i32.add (i32.add (global.get $uop_arena) (global.get $uop_wins_off))
             (i32.add (i32.const 0x2400) (i32.shl (local.get $k) (i32.const 2)))))
  (func $uop_x87_count (param $op i32) (param $code i32)
    (local $s i32)
    (local.set $s (call $uop_x87_hist_slot
      (if (result i32) (i32.or (i32.eq (local.get $op) (i32.const 90)) (i32.ge_u (local.get $op) (i32.const 102)))
        (then (i32.or (i32.or (i32.shl (i32.and (i32.shr_u (local.get $code) (i32.const 8)) (i32.const 7)) (i32.const 6))
                              (i32.shl (i32.and (i32.shr_u (local.get $code) (i32.const 4)) (i32.const 7)) (i32.const 3)))
                      (i32.and (local.get $code) (i32.const 7))))
        (else (i32.or (i32.const 512)
                (i32.or (i32.shl (i32.and (i32.shr_u (local.get $code) (i32.const 8)) (i32.const 7)) (i32.const 3))
                        (i32.and (i32.shr_u (local.get $code) (i32.const 4)) (i32.const 7))))))))
    (i32.store (local.get $s) (i32.add (i32.load (local.get $s)) (i32.const 1))))
  (func (export "set_uop_x87_census") (param $on i32)
    (global.set $uop_x87_census (i32.ne (local.get $on) (i32.const 0)))
    (memory.fill (call $uop_x87_hist_slot (i32.const 0)) (i32.const 0) (i32.const 2304)))
  (func (export "uop_x87_hist") (param $k i32) (result i32)
    (if (result i32) (i32.lt_u (local.get $k) (i32.const 576))
      (then (i32.load (call $uop_x87_hist_slot (local.get $k))))
      (else (i32.const 0))))
  ;; Also the fallback of the native x87 ops 91-107 ($uop_fast hands one
  ;; over, still at its pc, whenever its fast arm declines -- a window miss,
  ;; a stack fault, an exact-integer shadow, NaN, a zero divisor, an integer
  ;; store out of range). Their words are laid out as 88/89 (91-101) or 90
  ;; (102-107) and the low 16 bits of their code word are 88-90's, so this
  ;; runs the original instruction through 06 exactly; the bits above 16 are
  ;; the fast arm's and are ignored here.
  (func $uop_x87 (param $pc i32) (result i32)
    (local $op i32) (local $code i32) (local $ga i32) (local $w i32) (local $n i32) (local $v i32)
    (loop $L
      (local.set $op (i32.load (local.get $pc)))
      (local.set $code (i32.load offset=4 (local.get $pc)))
      (global.set $uop_x87_ops (i32.add (global.get $uop_x87_ops) (i32.const 1)))
      (if (global.get $uop_x87_census) (then (call $uop_x87_count (local.get $op) (local.get $code))))
      (if (i32.or (i32.eq (local.get $op) (i32.const 90)) (i32.ge_u (local.get $op) (i32.const 102)))
        (then
          (call $uop_x87_reg (i32.and (local.get $code) (i32.const 0xFFFF)))
          (local.set $pc (i32.add (local.get $pc) (i32.const 8))))
        (else
          (local.set $ga (i32.add (i32.add (i32.load (i32.load offset=8 (local.get $pc)))
                                           (i32.shl (i32.load (i32.load offset=12 (local.get $pc)))
                                                    (i32.load offset=16 (local.get $pc))))
                                  (i32.load offset=20 (local.get $pc))))
          (local.set $w (i32.load offset=24 (local.get $pc)))
          (local.set $n (i32.and (i32.shr_u (local.get $code) (i32.const 12)) (i32.const 15)))
          (local.set $v (i32.load offset=4 (local.get $w)))
          (if (i32.or (i32.gt_u (i32.sub (local.get $ga) (i32.load (local.get $w)))
                                (i32.sub (local.get $v) (local.get $n)))
                      (i32.lt_u (local.get $v) (local.get $n)))
            (then
              (if (i32.eqz (call $uop_reguard (local.get $w) (local.get $ga) (local.get $n)))
                (then (return (i32.load offset=28 (local.get $pc)))))))
          (call $fpu_exec_mem (i32.and (i32.shr_u (local.get $code) (i32.const 8)) (i32.const 7))
            (i32.and (i32.shr_u (local.get $code) (i32.const 4)) (i32.const 15))
            (local.get $ga))
          (local.set $pc (i32.add (local.get $pc) (i32.const 32)))))
      (br_if $L (i32.lt_u (i32.sub (i32.load (local.get $pc)) (i32.const 88)) (i32.const 3))))
    (local.get $pc))

  ;; Use the same handler as threaded register instructions. In particular,
  ;; separate Wasm arithmetic sites may choose different NaN signs/payloads
  ;; even with the same operand order (add/mul may be commuted by the host).
  ;; The native arithmetic arm declines NaN results before any state write.
  ;; With steps zero dispatch-next only parks resume_ip; restore that and
  ;; the caller's budget, exactly as the SSE service does below.
  (func $uop_x87_reg (param $code i32)
    (local $steps i32) (local $rip i32)
    (local.set $steps (global.get $steps))
    (local.set $rip (global.get $resume_ip))
    (global.set $steps (i32.const 0))
    (call $th_fpu_reg (local.get $code))
    (global.set $steps (local.get $steps))
    (global.set $resume_ip (local.get $rip)))

  ;; ---- SSE (ops 108-110, 07e kind 34, --uop-sse) ----
  ;; Each op runs the very 06c handler 07-decoder emits for the instruction,
  ;; called directly: with $steps at 0 the handler's (dispatch-next) returns
  ;; instead of dispatching (parking $ip in $resume_ip, which is put back),
  ;; so the result -- NaN payloads, the scalar forms' upper lanes, the
  ;; (U)COMIS* record, the cvt* indefinite -- is the threaded one by
  ;; construction. A memory form's handler reads its address word through
  ;; $read_addr: $ip points at a word holding $SIB_SENTINEL and $ea_temp
  ;; holds the guest address, the H149 convention 07c's fallback uses. The
  ;; sentinel word is in the windows area's unused 0x2D00-0x3000 (between
  ;; the x87 census and the cut slots); every instance writes the same
  ;; constant there, so sharing it is harmless.
  (global $uop_sse_svcs (mut i32) (i32.const 0))
  (func (export "uop_sse_svcs") (result i32) (global.get $uop_sse_svcs))
  (func $uop_sse_rr (param $code i32) (param $h i32)
    (local $steps i32) (local $rip i32)
    (local.set $steps (global.get $steps))
    (local.set $rip (global.get $resume_ip))
    (global.set $steps (i32.const 0))
    (call_indirect (type $handler_t) (i32.and (local.get $code) (i32.const 0xFFFFFF)) (local.get $h))
    (global.set $steps (local.get $steps))
    (global.set $resume_ip (local.get $rip)))
  (func $uop_sse_mem (param $code i32) (param $h i32) (param $ga i32)
    (local $steps i32) (local $rip i32) (local $ip i32) (local $ea i32) (local $s i32)
    (local.set $steps (global.get $steps))
    (local.set $rip (global.get $resume_ip))
    (local.set $ip (global.get $ip))
    (local.set $ea (global.get $ea_temp))
    (local.set $s (i32.add (i32.add (global.get $uop_arena) (global.get $uop_wins_off)) (i32.const 0x2FFC)))
    (i32.store (local.get $s) (global.get $SIB_SENTINEL))
    (global.set $ea_temp (local.get $ga))
    (global.set $ip (local.get $s))
    (global.set $steps (i32.const 0))
    (call_indirect (type $handler_t) (i32.and (local.get $code) (i32.const 0xFFFFFF)) (local.get $h))
    (global.set $steps (local.get $steps))
    (global.set $resume_ip (local.get $rip))
    (global.set $ip (local.get $ip))
    (global.set $ea_temp (local.get $ea)))
  ;; 109 / 110 after a window miss: re-guard [ga, ga+code>>24) or exit to x
  ;; with nothing changed, as $uop_x87 does.
  (func $uop_sse_svc (param $pc i32) (result i32)
    (local $ga i32) (local $w i32) (local $n i32) (local $v i32) (local $sc i32)
    (global.set $uop_sse_svcs (i32.add (global.get $uop_sse_svcs) (i32.const 1)))
    (local.set $sc (i32.load offset=16 (local.get $pc)))
    (local.set $ga (i32.add (i32.add (i32.load (i32.load offset=8 (local.get $pc)))
                                     (i32.shl (i32.load (i32.load offset=12 (local.get $pc)))
                                              (i32.and (local.get $sc) (i32.const 3))))
                            (i32.load offset=20 (local.get $pc))))
    (local.set $w (i32.load offset=24 (local.get $pc)))
    (local.set $n (i32.shr_u (i32.load offset=4 (local.get $pc)) (i32.const 24)))
    (local.set $v (i32.load offset=4 (local.get $w)))
    (if (i32.or (i32.gt_u (i32.sub (local.get $ga) (i32.load (local.get $w)))
                          (i32.sub (local.get $v) (local.get $n)))
                (i32.lt_u (local.get $v) (local.get $n)))
      (then
        (if (i32.eqz (call $uop_reguard (local.get $w) (local.get $ga) (local.get $n)))
          (then (return (i32.load offset=28 (local.get $pc)))))))
    (call $uop_sse_mem (i32.load offset=4 (local.get $pc)) (i32.shr_u (local.get $sc) (i32.const 8)) (local.get $ga))
    (i32.add (local.get $pc) (i32.const 32)))

  ;; §51: the bytes a native SSE or x87 memory form at $pc accesses -- the N
  ;; its arm proves (119: code bits 24-31; 134/135/140 m32, 136/137 m64,
  ;; 138/139 m128; 92/95/97/99 m64, 93 m64 with code bit 16, else m32)
  (func $uop_xmiss_bytes (param $pc i32) (result i32)
    (local $op i32)
    (local.set $op (i32.load (local.get $pc)))
    (if (i32.lt_u (i32.sub (local.get $op) (i32.const 91)) (i32.const 9))
      (then
        (if (i32.eq (local.get $op) (i32.const 93))
          (then (return (select (i32.const 8) (i32.const 4)
                  (i32.ne (i32.and (i32.load offset=4 (local.get $pc)) (i32.const 0x10000)) (i32.const 0))))))
        (return (select (i32.const 8) (i32.const 4)
          (i32.or (i32.or (i32.eq (local.get $op) (i32.const 92)) (i32.eq (local.get $op) (i32.const 95)))
                  (i32.or (i32.eq (local.get $op) (i32.const 97)) (i32.eq (local.get $op) (i32.const 99))))))))
    (if (i32.eq (local.get $op) (i32.const 119))
      (then (return (i32.shr_u (i32.load offset=4 (local.get $pc)) (i32.const 24)))))
    (if (i32.lt_u (i32.sub (local.get $op) (i32.const 136)) (i32.const 2)) (then (return (i32.const 8))))
    (if (i32.lt_u (i32.sub (local.get $op) (i32.const 138)) (i32.const 2)) (then (return (i32.const 16))))
    (i32.const 4))
  ;; §51 levers, bit 1: native SSE memory misses through $miss (the inline
  ;; TLB); bit 2: ICHK inline; bit 4: native x87 memory misses through $miss.
  ;; All exact; set_uop_s51 / --input=B:uop-s51:N.
  (global $uop_s51 (mut i32) (i32.const 7))
  (func (export "set_uop_s51") (param $v i32) (global.set $uop_s51 (local.get $v)))
  ;; bit (op - 111) set: a service op $uop_cold_op runs (111 112 122-126
  ;; 128 129 132 141)
  (defmacro (uop-cold-ops) (i32.const 0x4026F803))
  (global $uop_io_kind   (mut i32) (i32.const 0)) ;; 0 exited, 1 service op at pc, 2 window miss, 3 EXITR's chain
  (global $uop_io_budget (mut i32) (i32.const 0))
  (global $uop_io_ga     (mut i32) (i32.const 0))
  (global $uop_io_w      (mut i32) (i32.const 0))
  ;; Indexed-color blitters. Each service proves all touched spans before
  ;; writing, then returns to the ordinary uops if any guard fails.
  (global $uop_palette_span32_hits (mut i32) (i32.const 0))
  (global $uop_palette_counted_hits (mut i32) (i32.const 0))
  (func (export "uop_palette_stats") (param $counted i32) (result i32)
    (select (global.get $uop_palette_counted_hits) (global.get $uop_palette_span32_hits) (local.get $counted)))
  (defmacro (palette-span-pixel $index)
    (local.set $pixel
      (i32.load16_u (i32.add (local.get $table)
        (i32.shl (i32.load8_u (i32.add (local.get $source) $index)) (i32.const 1)))))
    (i32.store16 (i32.add (local.get $destination)
        (i32.shl (i32.xor $index (local.get $order)) (i32.const 1))) (local.get $pixel)))
  (func $palette_span32_pixels (param $source i32) (param $destination i32)
      (param $table i32) (param $order i32) (result i32)
    (local $at i32) (local $pixel i32)
    (loop $pixels
      (palette-span-pixel (local.get $at))
      (palette-span-pixel (i32.add (local.get $at) (i32.const 1)))
      (palette-span-pixel (i32.add (local.get $at) (i32.const 2)))
      (palette-span-pixel (i32.add (local.get $at) (i32.const 3)))
      (local.set $at (i32.add (local.get $at) (i32.const 4)))
      (br_if $pixels (i32.lt_u (local.get $at) (i32.const 32))))
    (local.get $pixel))
  (func $palette_spans_overlap (param $a i32) (param $a_len i32) (param $b i32) (param $b_len i32) (result i32)
    (i32.and (i32.lt_u (local.get $a) (i32.add (local.get $b) (local.get $b_len)))
             (i32.lt_u (local.get $b) (i32.add (local.get $a) (local.get $a_len)))))
  (func $palette_span_resolve (param $guest i32) (param $size i32) (param $write i32) (result i32)
    (local $last i32)
    (local.set $last (i32.add (local.get $guest) (i32.sub (local.get $size) (i32.const 1))))
    (if (i32.or (i32.lt_u (local.get $last) (local.get $guest))
                (i32.or (call $shared_heap_address (local.get $guest))
                        (call $shared_heap_address (local.get $last))))
      (then (return (global.get $NULL_SENTINEL))))
    (if (i32.eqz (call $uop_bulk_span_ok (local.get $guest) (local.get $size) (local.get $write)))
      (then (return (global.get $NULL_SENTINEL))))
    (call $g2w_affine_span (local.get $guest) (local.get $size)))
  (defmacro (palette-span-reg $shift)
    (i32.add (global.get $reg_base)
      (i32.shl (i32.and (i32.shr_u (local.get $registers) (i32.const $shift)) (i32.const 7)) (i32.const 2))))
  (defmacro (palette-fold-blocked)
    (i32.or (i32.eqz (global.get $branch_clock))
      (i32.or (i32.or (global.get $nsm_depth) (i32.or (global.get $dao_status) (global.get $pending_armed)))
        (i32.or (global.get $native_store_on)
                (i32.atomic.load offset=4 (global.get $WRITER_SESSION))))))
  (func $palette_span32 (param $budget i32) (param $registers i32) (param $disp i32) (result i32)
    (local $src_reg i32) (local $dst_reg i32) (local $count_reg i32)
    (local $src i32) (local $dst i32) (local $palette i32) (local $reverse i32)
    (local $source i32) (local $destination i32) (local $table i32)
    (local.set $count_reg (palette-span-reg 9))
    (if (i32.or
          (i32.or (i32.lt_s (local.get $budget) (i32.const 9))
                  (i32.ne (i32.load (local.get $count_reg)) (i32.const 32)))
          (palette-fold-blocked))
      (then (return (i32.const 0))))
    (local.set $src_reg (palette-span-reg 3))
    (local.set $dst_reg (palette-span-reg 6))
    (local.set $src (i32.load (local.get $src_reg)))
    (local.set $dst (i32.load (local.get $dst_reg)))
    (local.set $palette (i32.add (i32.load (palette-span-reg 12)) (local.get $disp)))
    (local.set $reverse (i32.shr_u (local.get $registers) (i32.const 15)))
    (local.set $destination (call $palette_span_resolve
      (i32.sub (local.get $dst) (i32.shl (local.get $reverse) (i32.const 6))) (i32.const 64) (i32.const 1)))
    (if (i32.eq (local.get $destination) (global.get $NULL_SENTINEL)) (then (return (i32.const 0))))
    (local.set $source (call $palette_span_resolve (local.get $src) (i32.const 32) (i32.const 0)))
    (if (i32.eq (local.get $source) (global.get $NULL_SENTINEL)) (then (return (i32.const 0))))
    (local.set $table (call $palette_span_resolve (local.get $palette) (i32.const 512) (i32.const 0)))
    (if (i32.or (i32.eq (local.get $table) (global.get $NULL_SENTINEL))
          (i32.or (call $palette_spans_overlap (local.get $destination) (i32.const 64) (local.get $source) (i32.const 32))
                  (call $palette_spans_overlap (local.get $destination) (i32.const 64) (local.get $table) (i32.const 512))))
      (then (return (i32.const 0))))
    (i32.store (palette-span-reg 0)
      (call $palette_span32_pixels (local.get $source) (local.get $destination)
        (local.get $table) (select (i32.const 31) (i32.const 0) (local.get $reverse))))
    (i32.store (local.get $dst_reg)
      (i32.add (local.get $dst) (select (i32.const -64) (i32.const 64) (local.get $reverse))))
    (i32.store (local.get $src_reg) (i32.add (local.get $src) (i32.const 32)))
    (i32.store (local.get $count_reg) (i32.const 0))
    (call $set_flags_logic (i32.const 0))
    (i32.const 1))

  (func $palette_counted (param $budget i32) (param $registers i32)
      (param $disp i32) (param $stack_disp i32) (result i32)
    (local $src_reg i32) (local $dst_reg i32) (local $count_reg i32) (local $table_reg i32)
    (local $src i32) (local $dst i32) (local $end i32) (local $count i32)
    (local $source i32) (local $destination i32) (local $table i32) (local $table_base i32)
    (local $stack i32) (local $size i32) (local $at i32) (local $order i32) (local $pixel i32)
    (local.set $count_reg (palette-span-reg 9))
    (local.set $count (i32.load (local.get $count_reg)))
    (if (i32.or
          (i32.or (i32.le_s (local.get $budget) (local.get $count))
                  (i32.gt_u (i32.sub (local.get $count) (i32.const 16)) (i32.const 16)))
          ;; A parallel guest could change the stack slot between reloads.
          (i32.or (palette-fold-blocked) (i32.atomic.load (global.get $LOCK_MODE))))
      (then (return (i32.const 0))))
    (local.set $src_reg (palette-span-reg 3))
    (local.set $dst_reg (palette-span-reg 6))
    (local.set $table_reg (palette-span-reg 12))
    (local.set $src (i32.load (local.get $src_reg)))
    (local.set $dst (i32.load (local.get $dst_reg)))
    (local.set $size (i32.shl (local.get $count) (i32.const 1)))
    (local.set $end (i32.add (local.get $dst) (local.get $size)))
    (local.set $stack (call $palette_span_resolve
      (i32.add (i32.load offset=16 (global.get $reg_base)) (local.get $stack_disp)) (i32.const 4) (i32.const 0)))
    (if (i32.eq (local.get $stack) (global.get $NULL_SENTINEL)) (then (return (i32.const 0))))
    (local.set $table_base (i32.load (local.get $stack)))
    (local.set $destination (call $palette_span_resolve (local.get $dst) (local.get $size) (i32.const 1)))
    (if (i32.eq (local.get $destination) (global.get $NULL_SENTINEL)) (then (return (i32.const 0))))
    (local.set $source (call $palette_span_resolve (local.get $src) (local.get $count) (i32.const 0)))
    (if (i32.eq (local.get $source) (global.get $NULL_SENTINEL)) (then (return (i32.const 0))))
    (local.set $table (call $palette_span_resolve
      (i32.add (local.get $table_base) (local.get $disp)) (i32.const 512) (i32.const 0)))
    (if (i32.or (i32.eq (local.get $table) (global.get $NULL_SENTINEL))
          (i32.or (call $palette_spans_overlap (local.get $destination) (local.get $size) (local.get $source) (local.get $count))
            (i32.or (call $palette_spans_overlap (local.get $destination) (local.get $size) (local.get $table) (i32.const 512))
                    (call $palette_spans_overlap (local.get $destination) (local.get $size) (local.get $stack) (i32.const 4)))))
      (then (return (i32.const 0))))
    (if (i32.eq (local.get $count) (i32.const 32))
      (then (local.set $pixel (call $palette_span32_pixels (local.get $source) (local.get $destination) (local.get $table) (i32.const 0))))
      (else
        (loop $pixels
          (palette-span-pixel (local.get $at))
          (local.set $at (i32.add (local.get $at) (i32.const 1)))
          (br_if $pixels (i32.lt_u (local.get $at) (local.get $count))))))
    (i32.store (palette-span-reg 0) (local.get $pixel))
    (i32.store (local.get $dst_reg) (local.get $end))
    (i32.store (local.get $src_reg) (i32.add (local.get $src) (local.get $count)))
    (i32.store (local.get $table_reg) (local.get $table_base))
    (i32.store (local.get $count_reg) (i32.const 0))
    ;; ADD dst,2 supplies CF. INC src and DEC count preserve it.
    (call $set_flags_add (i32.sub (local.get $end) (i32.const 2)) (i32.const 2) (local.get $end))
    (call $set_flags_dec (i32.const 1) (i32.const 0))
    (local.get $count))

  (func $uop_run (param $pc i32) (param $budget i32) (result i32)
    (local $op i32) (local $counted i32) (local $entry_budget i32) (local $entry_fall i32) (local $entry_eip i32)
    (local $entry_accounted i32)
    (local.set $entry_budget (local.get $budget))
    (global.set $uop_dfold_exit_thread (i32.const 0))
    (global.set $uop_dfold_exit_charge (i32.const 0))
    (global.set $uop_dfold_exit_skip_enter (i32.const 0))
    ;; Uop CALL/RET seam elision and EXITR are not covered by v1. Fail closed
    ;; without affecting compilation, entry, service exits or return chaining.
    (call $committed_return_unsupported (i32.const 1))
    (global.set $pending_seen (i32.const 1))
    (loop $L
      ;; $uop_fast; the hooked $uop_fast_hist while the op histogram is on;
      ;; 07j's $uop_jit_dispatch while the JIT study arms it (§41).
      (local.set $pc
        (if (result i32) (global.get $uop_hist_on)
          (then (call $uop_fast_hist (local.get $pc) (local.get $budget)))
          (else (if (result i32) (global.get $uop_jit_on)
            (then (call $uop_jit_dispatch (local.get $pc) (local.get $budget)))
            (else (call $uop_fast (local.get $pc) (local.get $budget)))))))
      (local.set $budget (global.get $uop_io_budget))
      (if (i32.eqz (global.get $uop_io_kind))
        (then
          (if (i32.and
                (i32.and (i32.ne (local.get $entry_eip) (i32.const 0)) (i32.eqz (global.get $uop_bexit)))
                (i32.and (i32.ne (local.get $entry_budget) (local.get $budget))
                         (i32.eq (global.get $eip) (local.get $entry_fall))))
            (then (global.set $uop_dfold_exit_thread
                    (call $uop_dfold_adjacent (global.get $eip)))
                  (global.set $uop_dfold_exit_charge
                    (i32.ne (global.get $uop_dfold_exit_thread) (i32.const 0)))))
          ;; A guard immediately after an accounted entry has no transfer
          ;; of its own. Resume the live original block without charging its
          ;; entry a second time through branch_end.
          (if (i32.and (i32.eqz (global.get $uop_bexit))
                (i32.and (i32.ne (local.get $entry_accounted) (i32.const 0))
                  (i32.and (i32.eq (global.get $eip) (local.get $entry_eip))
                           (i32.eq (local.get $entry_budget) (local.get $budget)))))
            (then (global.set $uop_dfold_exit_thread
                    (i32.and (call $page_resolve (global.get $eip)) (i32.const -2)))
                  (global.set $uop_dfold_exit_charge (i32.const 0))
                  (global.set $uop_dfold_exit_skip_enter
                    (i32.ne (global.get $uop_dfold_exit_thread) (i32.const 0)))))
          (return (local.get $budget))))
      ;; A quantum guard used the same pre-transfer spill/flag stub as
      ;; budget exhaustion. Its EXITB has already chosen the real target.
      (if (i32.eq (global.get $uop_io_kind) (i32.const 4))
        (then
          (call $uop_dfold_entry (global.get $eip) (local.get $entry_fall))
          (call $uop_dfold_quantum (global.get $eip))
          (return (local.get $budget))))
      ;; 3: 113 EXITR left with $eip set and a block charged; the program
      ;; compiled there that its enter op would run ($uop_ret_chain), or out.
      (if (i32.eq (global.get $uop_io_kind) (i32.const 3))
        (then
          (global.set $uop_io_kind (i32.const 0))
          (local.set $pc (call $uop_ret_chain (global.get $eip)))
          (if (local.get $pc) (then (br $L)))
          (return (local.get $budget))))
      (local.set $op (i32.load (local.get $pc)))
      ;; 163 DFOLD entry: only a spent transfer changes the incoming budget.
      ;; The first entry and layout edges already own their dispatch state.
      (if (i32.eq (local.get $op) (i32.const 163))
        (then
          (local.set $entry_accounted (i32.ne (local.get $entry_budget) (local.get $budget)))
          (if (local.get $entry_accounted)
            (then
              (call $uop_dfold_entry (i32.load offset=4 (local.get $pc)) (local.get $entry_fall))
              ;; A live transfer has spent the quantum. Resume the actual
              ;; threaded target through dispatch-next's resume_ip path;
              ;; the desk refills it without charging a second block.
              (if (i32.le_s (global.get $steps) (i32.const 0))
                (then
                  (call $uop_dfold_quantum (i32.load offset=4 (local.get $pc)))
                  (return (local.get $budget))))))
          (local.set $entry_budget (local.get $budget))
          (local.set $entry_eip (i32.load offset=4 (local.get $pc)))
          (local.set $entry_fall (i32.load offset=8 (local.get $pc)))
          (local.set $pc (i32.add (local.get $pc) (i32.const 12)))
          (br $L)))
      ;; A $uop_fast arm moved out for its call ($uop_cold_op): not a
      ;; service exit, so not counted as one.
      (if (i32.and (i32.eq (global.get $uop_io_kind) (i32.const 1))
                   (i32.lt_u (i32.sub (local.get $op) (i32.const 111)) (i32.const 31)))
        (then
          (if (i32.and (i32.shr_u (uop-cold-ops) (i32.sub (local.get $op) (i32.const 111))) (i32.const 1))
            (then (local.set $pc (call $uop_cold_op (local.get $pc))) (br $L)))))
      ;; The arms $uop_fast hands over whole -- 82 COPY,
      ;; 83 FILL, 85 MCOPY, 108 SSER, 109/110 SSEM(S) -- run here, the very
      ;; arm $uop_fast_hist runs; not service exits either.
      (if (i32.and (i32.eq (global.get $uop_io_kind) (i32.const 1))
                   (i32.eqz (global.get $uop_hist_on)))
        (then
          (if (i32.or (i32.or (i32.eq (local.get $op) (i32.const 82)) (i32.eq (local.get $op) (i32.const 83)))
                      (i32.or (i32.eq (local.get $op) (i32.const 85)) (i32.eq (local.get $op) (i32.const 108))))
            (then (local.set $pc (call $uop_cold_arm (local.get $pc))) (br $L)))
          (if (i32.lt_u (i32.sub (local.get $op) (i32.const 109)) (i32.const 2))
            (then (local.set $pc (call $uop_sse_svc (local.get $pc))) (br $L)))))
      (global.set $uop_opt_svc (i32.add (global.get $uop_opt_svc) (i32.const 1)))
      (if (i32.eq (global.get $uop_io_kind) (i32.const 2))
        (then
          (if (call $uop_reguard (global.get $uop_io_w) (global.get $uop_io_ga)
                ;; access size: 32-bit forms (and MXST32) 4, LDX64/STX64 8, 16-bit 2, byte 1;
                ;; the native SSE (119, 134-140) and x87 (91-99) memory forms theirs
                (if (result i32) (i32.or (i32.or (i32.eq (local.get $op) (i32.const 119))
                                                 (i32.lt_u (i32.sub (local.get $op) (i32.const 134)) (i32.const 7)))
                                         (i32.lt_u (i32.sub (local.get $op) (i32.const 91)) (i32.const 9)))
                  (then (call $uop_xmiss_bytes (local.get $pc)))
                  (else
                (if (result i32) (i32.or (i32.or (i32.or (i32.eq (local.get $op) (i32.const 13))
                                                         (i32.eq (local.get $op) (i32.const 17)))
                                                 (i32.eq (local.get $op) (i32.const 114)))
                                         (i32.or (i32.or (i32.eq (local.get $op) (i32.const 33))
                                                         (i32.eq (local.get $op) (i32.const 38)))
                                                 (i32.lt_u (i32.sub (local.get $op) (i32.const 117)) (i32.const 2))))
                  (then (i32.const 4))
                  (else (if (result i32) (i32.or (i32.eq (local.get $op) (i32.const 72))
                                                 (i32.eq (local.get $op) (i32.const 73)))
                  (then (i32.const 8))
                  (else (if (result i32)
                          (i32.or (i32.or (i32.eq (local.get $op) (i32.const 16))
                                          (i32.or (i32.eq (local.get $op) (i32.const 19))
                                                  (i32.eq (local.get $op) (i32.const 29))))
                                  (i32.or (i32.eq (local.get $op) (i32.const 34))
                                          (i32.or (i32.eq (local.get $op) (i32.const 35))
                                                  (i32.eq (local.get $op) (i32.const 39)))))
                          (then (i32.const 2)) (else (i32.const 1))))))))))
            (then (br $L)))
          ;; Its deopt stub: x is the last operand -- offset 20 in the
          ;; 5-operand forms, 24 in LD8UX/LD16UX2, 28 in LDX*/STX*.
          (local.set $pc (i32.load (i32.add (local.get $pc)
            (if (result i32) (i32.ge_u (local.get $op) (i32.const 33))
              (then (i32.const 28))
              (else (if (result i32) (i32.or (i32.eq (local.get $op) (i32.const 15))
                                             (i32.eq (local.get $op) (i32.const 16)))
                      (then (i32.const 24)) (else (i32.const 20))))))))
          (br $L)))
      ;; 73-77 / 114: an MX op met a register whose 80-bit image is not valid
      (if (i32.or (i32.lt_u (i32.sub (local.get $op) (i32.const 73)) (i32.const 5))
                  (i32.eq (local.get $op) (i32.const 114)))
        (then (call $uop_mx_svc (local.get $pc)) (br $L)))
      ;; 147-150: the call-chain service ops (--uop-opt 0x200000, census),
      ;; and 151 DFOLD (--uop-opt 0x10000000) in the same arm so no other
      ;; service op pays a compare for it
      (if (i32.lt_u (i32.sub (local.get $op) (i32.const 147)) (i32.const 5))
        (then
          (if (i32.eq (local.get $op) (i32.const 147))
            (then (call $uop_xtag (local.get $pc))
                  (local.set $pc (i32.add (local.get $pc) (i32.const 16))) (br $L)))
          ;; 149 ICHK v x: a target threaded code would not simply jump to
          ;; leaves at the call itself, before the push
          (if (i32.eq (local.get $op) (i32.const 149))
            (then
              (local.set $pc
                (if (result i32) (call $uop_icall_refused (i32.load (i32.load offset=4 (local.get $pc))))
                  (then (i32.load offset=8 (local.get $pc)))
                  (else (i32.add (local.get $pc) (i32.const 12)))))
              (br $L)))
          ;; 151 DFOLD: a Delphi helper and the RET after it, on the
          ;; program's budget (the helper's d_can / d_charge read $block_budget)
          (if (i32.eq (local.get $op) (i32.const 151))
            (then
              (global.set $block_budget (local.get $budget))
              (local.set $pc (call $uop_dfold (local.get $pc)))
              ;; CopyRecord's decline performed the original fallback and
              ;; set the resume EIP. Its entry stub would try the fold again.
              (if (i32.eqz (local.get $pc))
                (then (return (global.get $block_budget))))
              (local.set $budget (global.get $block_budget))
              ;; The helper's internal folded blocks are not dispatches.
              (local.set $entry_budget (local.get $budget))
              (br $L)))
          ;; 148 EXITC / 150 EXITI: the transfer EXITR makes for a RET, for
          ;; a CALL (the push is done; EXITI runs the CALL seam itself)
          (global.set $eip
            (if (result i32) (i32.eq (local.get $op) (i32.const 148))
              (then (i32.load offset=4 (local.get $pc)))
              (else (i32.load (i32.load offset=4 (local.get $pc))))))
          ;; (EXITI with nx 0 is a class-5 jmp r/m: nothing was pushed)
          (if (i32.and (i32.eq (local.get $op) (i32.const 150))
                       (i32.ne (i32.load offset=8 (local.get $pc)) (i32.const 0)))
            (then (call $pending_push (global.get $eip) (i32.load offset=8 (local.get $pc))
                        (i32.load offset=16 (global.get $reg_base)))))
          (global.set $uop_io_kind (i32.const 0))
          (if (i32.le_s (local.get $budget) (i32.const 0))
            (then (global.set $uop_bexit (i32.const 1)) (return (i32.const 0))))
          (local.set $budget (i32.sub (local.get $budget) (i32.const 1)))
          (local.set $op (call $uop_call_chain (local.get $pc)))
          (if (local.get $op) (then (local.set $pc (local.get $op)) (br $L)))
          (return (local.get $budget))))
      ;; 109 / 110 an SSE memory form whose window missed
      (if (i32.or (i32.lt_u (i32.sub (local.get $op) (i32.const 109)) (i32.const 2))
                  ;; 134-141, 119 a native SSE memory form (109's layout)
                  (i32.or (i32.lt_u (i32.sub (local.get $op) (i32.const 134)) (i32.const 8))
                          (i32.eq (local.get $op) (i32.const 119))))
        (then (local.set $pc (call $uop_sse_svc (local.get $pc))) (br $L)))
      ;; 88-90 the generic x87 service ops, 91-107 a native x87 op its fast
      ;; arm declined
      (if (i32.lt_u (i32.sub (local.get $op) (i32.const 88)) (i32.const 20))
        (then (local.set $pc (call $uop_x87 (local.get $pc))) (br $L)))
      (if (i32.eq (local.get $op) (i32.const 79)) (then
        (call $pending_push (i32.load offset=4 (local.get $pc))
          (i32.load offset=8 (local.get $pc))
          (i32.load (i32.load offset=12 (local.get $pc))))
        (local.set $pc (i32.add (local.get $pc) (i32.const 16))) (br $L)))
      (if (i32.eq (local.get $op) (i32.const 80)) (then
        (call $pending_pop (i32.load offset=4 (local.get $pc))
          (i32.load (i32.load offset=8 (local.get $pc))))
        (local.set $pc (i32.add (local.get $pc) (i32.const 12))) (br $L)))
      ;; 161 PALETTE32 registers displacement continuation (--uop-opt2 0x20).
      (if (i32.eq (local.get $op) (i32.const 161))
        (then
          (if (call $palette_span32 (local.get $budget) (i32.load offset=4 (local.get $pc))
                (i32.load offset=8 (local.get $pc)))
            (then
              (global.set $uop_palette_span32_hits (i32.add (global.get $uop_palette_span32_hits) (i32.const 1)))
              (local.set $budget (i32.sub (local.get $budget) (i32.const 8)))
              (local.set $pc (i32.load offset=12 (local.get $pc))))
            (else (local.set $pc (i32.add (local.get $pc) (i32.const 16)))))
          (br $L)))
      ;; 162 PALETTECOUNTED registers displacement stack displacement continuation.
      (if (i32.eq (local.get $op) (i32.const 162))
        (then
          (local.set $counted (call $palette_counted (local.get $budget) (i32.load offset=4 (local.get $pc))
                (i32.load offset=8 (local.get $pc)) (i32.load offset=12 (local.get $pc))))
          (if (local.get $counted)
            (then
              (global.set $uop_palette_counted_hits (i32.add (global.get $uop_palette_counted_hits) (i32.const 1)))
              (local.set $budget (i32.sub (local.get $budget) (local.get $counted)))
              (local.set $pc (i32.load offset=16 (local.get $pc))))
            (else (local.set $pc (i32.add (local.get $pc) (i32.const 20)))))
          (br $L)))
      (if (i32.eq (local.get $op) (i32.const 87)) (then
        (call $pending_entry (i32.load offset=4 (local.get $pc))
          (i32.load (i32.load offset=8 (local.get $pc))))
        (local.set $pc (i32.add (local.get $pc) (i32.const 12))) (br $L)))
      ;; 26 GUARD w base disp len rw x
      (if (i32.eq (local.get $op) (i32.const 26))
        (then
          (if (call $uop_window_set (i32.load offset=4 (local.get $pc))
                (i32.add (i32.load (i32.load offset=8 (local.get $pc)))
                         (i32.load offset=12 (local.get $pc)))
                (i32.load offset=16 (local.get $pc))
                (i32.load offset=20 (local.get $pc)))
            (then (local.set $pc (i32.add (local.get $pc) (i32.const 28))) (br $L)))
          (global.set $uop_guard_fails (i32.add (global.get $uop_guard_fails) (i32.const 1)))
          (local.set $pc (i32.load offset=24 (local.get $pc)))
          (br $L)))
      ;; 31 SAVECF
      (if (i32.eq (local.get $op) (i32.const 31))
        (then
          (global.set $saved_cf (call $get_cf))
          (local.set $pc (i32.add (local.get $pc) (i32.const 4))) (br $L)))
      ;; 55 GETCF d
      (if (i32.eq (local.get $op) (i32.const 55))
        (then
          (i32.store (i32.load offset=4 (local.get $pc)) (call $get_cf))
          (local.set $pc (i32.add (local.get $pc) (i32.const 8))) (br $L)))
      ;; 66 GETCC d cc
      (if (i32.eq (local.get $op) (i32.const 66))
        (then
          (i32.store (i32.load offset=4 (local.get $pc)) (call $eval_cc (i32.load offset=8 (local.get $pc))))
          (local.set $pc (i32.add (local.get $pc) (i32.const 12))) (br $L)))
      ;; 67 SPILL s base disp: an elided push's slot, back to memory in a
      ;; stub before leaving (07e $uc_spill_at); the threaded path's store
      (if (i32.eq (local.get $op) (i32.const 67))
        (then
          (call $gs32 (i32.add (i32.load (i32.load offset=8 (local.get $pc))) (i32.load offset=12 (local.get $pc)))
                      (i32.load (i32.load offset=4 (local.get $pc))))
          (local.set $pc (i32.add (local.get $pc) (i32.const 16))) (br $L)))
      ;; 71 ICG v t cls eip x: $uop_fast hands over only a failing guard
      (if (i32.eq (local.get $op) (i32.const 71))
        (then
          (if (i32.load offset=12 (local.get $pc))
            (then (global.set $uop_icg_fail1 (i32.add (global.get $uop_icg_fail1) (i32.const 1))))
            (else (global.set $uop_icg_fail0 (i32.add (global.get $uop_icg_fail0) (i32.const 1)))))
          (call $uop_icg_note (i32.load offset=16 (local.get $pc)))
          (call $uop_icg_count (i32.load offset=16 (local.get $pc)))
          (local.set $pc (i32.load offset=20 (local.get $pc))) (br $L)))
      ;; 82 COPY / 83 FILL: everything the fast arm would not take
      (if (i32.or (i32.eq (local.get $op) (i32.const 82)) (i32.eq (local.get $op) (i32.const 83)))
        (then (local.set $pc (call $uop_bulk_slow (local.get $pc))) (br $L)))
      ;; 85 MCOPY: likewise
      (if (i32.eq (local.get $op) (i32.const 85))
        (then (local.set $pc (call $uop_mcopy_slow (local.get $pc))) (br $L)))
      ;; 57 BCC cc t
      (local.set $budget (i32.sub (local.get $budget) (i32.const 1)))
      (local.set $pc
        (select (i32.load offset=8 (local.get $pc)) (i32.add (local.get $pc) (i32.const 12))
                (call $eval_cc (i32.load offset=4 (local.get $pc)))))
      (br $L))
    (unreachable))

  ;; 151 DFOLD op entry epoch t x -- --uop-opt 0x10000000: a CALL into a
  ;; Delphi helper entry (10-helpers-delphi-fold.wat), run as threaded op 395
  ;; and its RET would run it: $dfold_run natively, then the RET's pop into
  ;; temp t (the program's compare chain or EXITR goes on from there). Any
  ;; other path -- the helper's partial paths and fallback, a rewritten helper
  ;; (epoch), what only $th_ret records, a null return address -- leaves to
  ;; x, the deopt stub at entry, before anything is written or charged:
  ;; threaded op 395 then takes that path itself, ticks and blocks exact.
  (global $uop_dfold_runs (mut i32) (i32.const 0))
  (global $uop_dfold_outs (mut i32) (i32.const 0))
  (global $uop_dfold_decl (mut i32) (i32.const 0))
  (global $uop_copy_attempts (mut i32) (i32.const 0))
  (global $uop_copy_runs (mut i32) (i32.const 0))
  (global $uop_copy_fallbacks (mut i32) (i32.const 0))
  ;; A synchronous, already charged adjacent fall-through. The enter handler
  ;; consumes it before dispatch; no pointer escapes into a host slice.
  (global $uop_dfold_exit_thread (mut i32) (i32.const 0))
  (global $uop_dfold_exit_charge (mut i32) (i32.const 0))
  (global $uop_dfold_exit_skip_enter (mut i32) (i32.const 0))
  (func $uop_dfold_quantum (param $entry i32)
    (global.set $eip (local.get $entry))
    (global.set $uop_dfold_exit_thread
      (i32.and (call $page_resolve (local.get $entry)) (i32.const -2))))
  (func $uop_dfold_adjacent (param $entry i32) (result i32)
    (local $thread i32)
    (local.set $thread (i32.and (call $page_resolve (local.get $entry)) (i32.const -2)))
    (if (i32.eqz (local.get $thread)) (then (return (i32.const 0))))
    (if (i32.and
          (i32.lt_u (i32.sub (i32.load (i32.sub (local.get $thread) (i32.const 16)))
                              (i32.const 307)) (i32.const 16))
          (i32.eq (i32.and (i32.load (i32.sub (local.get $thread) (i32.const 12))) (i32.const 1))
                   (i32.const 1)))
      (then (return (local.get $thread))))
    (i32.const 0))
  ;; Preserve the actual decode-cache lifecycle of the threaded transfer.
  ;; A cold target starts a quantum; a live target stays in the chain and
  ;; records the target. Internal helper charges never pass through here.
  (func $uop_dfold_entry (param $entry i32) (param $fall i32)
    (local $thread i32) (local $adjacent i32)
    (local.set $thread (i32.and (call $page_resolve (local.get $entry)) (i32.const -2)))
    (if (local.get $thread)
      (then
        (global.set $steps (i32.sub (global.get $steps) (i32.const 1)))
        ;; decode_run marks a specialized Jcc's adjacent fall-through.
        ;; Its jcc-finish spends a step without changing the entry history.
        (if (i32.eq (local.get $entry) (local.get $fall))
          (then (local.set $adjacent (call $uop_dfold_adjacent (local.get $entry)))))
        (if (i32.eqz (local.get $adjacent))
          (then (global.set $dbg_prev2_eip (global.get $dbg_prev_eip))
                (global.set $dbg_prev_eip (local.get $entry)))))
      (else
        (global.set $dbg_prev2_eip (global.get $dbg_prev_eip))
        (global.set $dbg_prev_eip (local.get $entry))
        (drop (call $decode_run (local.get $entry)))
        (global.set $steps (i32.const 256)))))
  (func $uop_dfold (param $pc i32) (result i32)
    (local $esp i32) (local $v i32) (local $copy i32)
    (local.set $copy (i32.eq (i32.and (i32.load offset=4 (local.get $pc)) (i32.const 255)) (i32.const 5)))
    (local.set $esp (i32.load offset=16 (global.get $reg_base)))
    (if (i32.or (i32.or (i32.ne (i32.load offset=12 (local.get $pc)) (global.get $dfold_epoch))
                        (i32.ne (global.get $thread_return_slot) (i32.const 0)))
                (i32.or (i32.or (i32.ne (global.get $null_transfer_on) (i32.const 0))
                                (i32.ne (global.get $cs_enabled) (i32.const 0)))
                        (i32.or (i32.ne (global.get $callback_feed_enabled) (i32.const 0))
                                (i32.or
                                  (i32.and (i32.or (local.get $copy) (i32.eq (i32.load offset=4 (local.get $pc)) (i32.const 13)))
                                    (i32.ne (i32.or (global.get $nt_on) (global.get $cr_on)) (i32.const 0)))
                                  (i32.eqz (call $gl32 (local.get $esp)))))))
      (then (global.set $uop_dfold_outs (i32.add (global.get $uop_dfold_outs) (i32.const 1)))
            (return (i32.load offset=20 (local.get $pc)))))
    (if (local.get $copy)
      (then (global.set $uop_copy_attempts (i32.add (global.get $uop_copy_attempts) (i32.const 1)))))
    (if (call $dfold_run (i32.load offset=4 (local.get $pc)) (i32.load offset=8 (local.get $pc)))
      (then (global.set $uop_dfold_decl (i32.add (global.get $uop_dfold_decl) (i32.const 1)))
            (if (local.get $copy)
              (then
                (global.set $uop_copy_fallbacks (i32.add (global.get $uop_copy_fallbacks) (i32.const 1)))
                ;; The DFOLD entry checkpoint has already resolved and
                ;; charged this entry exactly once, before the attempt.
                (global.set $eip (call $dfold_copy_fallback (i32.load offset=8 (local.get $pc))))
                ;; Resume the live original continuation directly. A second
                ;; hot-gate visit here can retire it and spuriously start a
                ;; new dispatcher quantum after this service already entered.
                (if (i32.gt_s (global.get $block_budget) (i32.const 1))
                  (then
                    (global.set $uop_dfold_exit_thread
                      (i32.and (call $page_resolve (global.get $eip)) (i32.const -2)))
                    (if (global.get $uop_dfold_exit_thread)
                      (then
                        (global.set $dbg_prev2_eip (global.get $dbg_prev_eip))
                        (global.set $dbg_prev_eip (global.get $eip))
                        (global.set $uop_dfold_exit_charge (i32.const 1))))))
                ;; Charge the fallback resume transfer here: the program exit
                ;; refunds the branch_end that threaded fallback would charge.
                (global.set $block_budget (i32.sub (global.get $block_budget) (i32.const 1)))
                (return (i32.const 0))))
            (return (i32.load offset=20 (local.get $pc)))))
    (if (local.get $copy)
      (then (global.set $uop_copy_runs (i32.add (global.get $uop_copy_runs) (i32.const 1)))))
    (global.set $uop_dfold_runs (i32.add (global.get $uop_dfold_runs) (i32.const 1)))
    ;; the RET: $th_ret's pop and pending seam (its recorders are off, above)
    (local.set $v (call $gl32 (local.get $esp)))
    (if (i32.or (global.get $nsm_depth) (i32.or (global.get $dao_status) (global.get $pending_armed)))
      (then (call $pending_pop (local.get $v) (local.get $esp))))
    (i32.store offset=16 (global.get $reg_base) (i32.add (local.get $esp) (i32.const 4)))
    (i32.store (i32.load offset=16 (local.get $pc)) (local.get $v))
    (i32.add (local.get $pc) (i32.const 24)))
  ;; 0 natively run, 1 left at the head check, 2 declined by the helper,
  ;; 3 records compiled (07e $uc_dfold_rec); 4 CopyRecord semantic attempts
  ;; INSIDE an executing program, 5 completed there, 6 original fallbacks.
  ;; Compile counts and pre-entry seam selection are not accepted entries.
  (func (export "uop_dfold_stat") (param $k i32) (result i32)
    (if (i32.eqz (local.get $k)) (then (return (global.get $uop_dfold_runs))))
    (if (i32.eq (local.get $k) (i32.const 3)) (then (return (global.get $uc_n_dfold))))
    (if (i32.eq (local.get $k) (i32.const 1)) (then (return (global.get $uop_dfold_outs))))
    (if (i32.eq (local.get $k) (i32.const 4)) (then (return (global.get $uop_copy_attempts))))
    (if (i32.eq (local.get $k) (i32.const 5)) (then (return (global.get $uop_copy_runs))))
    (if (i32.eq (local.get $k) (i32.const 6)) (then (return (global.get $uop_copy_fallbacks))))
    (global.get $uop_dfold_decl))

  ;; An MX op's register read found its "needs 80" bit clear (07d "MMX"
  ;; above the X87N macros): own ($phys80_own) exactly what 06c's handler reads through
  ;; $mmx_get -- 73/114 s, 77 a, 75 a, 74 b and, unless movq, a -- and let
  ;; $uop_run re-enter the same op, which then passes its check.
  (global $uop_mx_svcs (mut i32) (i32.const 0))
  (func (export "uop_mx_svcs") (result i32) (global.get $uop_mx_svcs))
  (func $uop_mx_ready (param $cell i32)
    (local $k i32)
    (local.set $k (i32.shr_u (i32.sub (local.get $cell) (global.get $mmx_base)) (i32.const 3)))
    (if (i32.lt_u (local.get $k) (i32.const 8)) (then (call $phys80_own (local.get $k)))))
  (func $uop_mx_svc (param $pc i32)
    (local $op i32)
    (local.set $op (i32.load (local.get $pc)))
    (global.set $uop_mx_svcs (i32.add (global.get $uop_mx_svcs) (i32.const 1)))
    (if (i32.or (i32.eq (local.get $op) (i32.const 73)) (i32.eq (local.get $op) (i32.const 114)))
      (then (call $uop_mx_ready (i32.load offset=4 (local.get $pc)))))
    (if (i32.eq (local.get $op) (i32.const 77))
      (then (call $uop_mx_ready (i32.load offset=8 (local.get $pc)))))
    (if (i32.or (i32.eq (local.get $op) (i32.const 75))
                (i32.and (i32.eq (local.get $op) (i32.const 74))
                         (i32.ne (i32.load offset=4 (local.get $pc)) (i32.const 0))))
      (then (call $uop_mx_ready (i32.load offset=12 (local.get $pc)))))
    (if (i32.eq (local.get $op) (i32.const 74))
      (then (call $uop_mx_ready (i32.load offset=16 (local.get $pc))))))

  ;; ---- native x87 (ops 91-107, 07e $uc_x87_native_op, --uop-opt 0x80000) --
  ;; The hot x87 forms run here on the per-thread register file ($fpu_base,
  ;; physical slot p at +p*8), the 80-bit image ($mmx_base mantissa,
  ;; $fpu_image_base sign/exponent) and the $fpu_top / $fpu_tag / $fpu_ext /
  ;; $fpu_sw / $fpu_cw globals, leaving exactly what 06's $fpu_exec_mem /
  ;; $fpu_exec_reg leave: the same f64 operations on the same operands in
  ;; the same order, every write's "needs 80" bit cleared as $fpu_set does, the register moves (FLD ST(i), FXCH, FST(P) ST(i)) as
  ;; $phys80_push_copy / $phys80_exchange / $phys80_copy_logical, the
  ;; compares on the images as $phys80_compare, FIST(P)
  ;; on the image as $phys80_fist (RC, C1, PE). Every case 06 handles in a
  ;; way these arms do not -- a stack overflow or underflow (IE|SF), a
  ;; compare $phys80_compare would not answer (an empty or un-imaged
  ;; operand, NaN, infinity, a denormal, a non-canonical image), a zero
  ;; divisor where $fpu_arith raises ZE, PC=24 arithmetic ux-pc24-bad declines, a FIST
  ;; that is invalid or raises PE under --trace-fpu, a memory access outside
  ;; the op's window -- is decided BEFORE anything is written and goes to
  ;; $svc, where $uop_run's $uop_x87 runs the whole instruction through 06
  ;; (and re-guards or exits on a window miss). So the fallback sees exactly
  ;; the state the instruction began with, and $fpu_set_exc (whose trace
  ;; hook calls the host) is only ever called by 06. No arm calls anything.
  ;;
  ;; Code word: bits 0-15 88-90's code (size<<12 | group<<8 | reg<<4 | rm),
  ;; for $uop_x87. Above it, the fast arm's: 94-96 bit 16 = pop, 93 bit 16 =
  ;; FILD m64. 102-104 bit 17 = Mode B ($x87_double at compile: no
  ;; ux-mv-bad test). 98/99/105
  ;; (the arithmetic and compare core $xar): bits 16-18 kind (0 add, 1 mul,
  ;; 2 sub, 3 div, 4 compare), 19 swap (x, y = ST(0), other unless set:
  ;; then y, x), 20 ZE (a zero divisor raises ZE, $fpu_arith's forms), 21 the
  ;; result goes to ST(rm) (else ST(0)), 22-23 pops after, 24 the 8-byte
  ;; register layout (105) rather than the 32-byte memory one.
  ;;
  ;; The macros name $uop_fast's locals and are only meaningful inside it.
  (defmacro (ux-slot $P)            ;; FPU_FILE address of physical slot P
    (i32.add (global.get $fpu_base) (i32.shl $P (i32.const 3))))
  ;; ga and window of a 32-byte x87 memory op (88's layout: code base idx sc
  ;; disp w x); non-zero unless [ga, ga+N) is inside the window. A span
  ;; under N (a poisoned slot has 4) always misses. The guards below are
  ;; predicates the arms branch on (br_if $svc): a macro body names no label.
  (defmacro (ux-ea-miss $N $WREF $WLO $WSPAN)
    (block (result i32)
    (local.set $ga (i32.add (i32.add (i32.load (i32.load offset=8 (local.get $pc)))
                                     (i32.shl (i32.load (i32.load offset=12 (local.get $pc)))
                                              (i32.load offset=16 (local.get $pc))))
                            (i32.load offset=20 (local.get $pc))))
    (local.set $w (i32.load offset=24 (local.get $pc)))
    $WREF
    (local.set $v $WSPAN)
    (i32.or (i32.gt_u (i32.sub (local.get $ga) $WLO)
                      (i32.sub (local.get $v) $N))
            (i32.lt_u (local.get $v) $N))))
  ;; A native SSE (119, 134-140) or x87 (91-99) memory form whose access
  ;; left its window: under $uop_s51 bit $B to $miss, as an integer access
  ;; (the inline TLB, else $uop_run's re-guard and the op again), else the
  ;; service op (109's, or $uop_x87), which re-guards and runs the handler.
  (defmacro (ux-mem-miss $N $B $WREF $WLO $WSPAN)
    (if (ux-ea-miss $N $WREF $WLO $WSPAN)
      (then (br_if $miss (i32.and (global.get $uop_s51) $B))
            (br $svc))))
  (defmacro (ux-wa $WDL)
    (i32.add (local.get $ga) $WDL))
  ;; Native SSE operands: a register form's d / s XMM byte offsets, a memory
  ;; form's XMM register (code bits 4-6), as addresses in the XMM file.
  (defmacro (ux-xd)
    (i32.add (global.get $xmm_base) (i32.load offset=4 (local.get $pc))))
  (defmacro (ux-xs)
    (i32.add (global.get $xmm_base) (i32.load offset=8 (local.get $pc))))
  (defmacro (ux-xm)
    (i32.add (global.get $xmm_base) (i32.and (i32.load offset=4 (local.get $pc)) (i32.const 0x70))))
  ;; lane 0 of the register at $n op= B (an f32), op the subop K: 10 add,
  ;; 11 mul, 13 div, else (14) sub -- 06c's dedicated scalar handlers.
  ;; D op S on four f32 lanes, K the subop: 8 ADDPS, 9 MULPS, 15 DIVPS,
  ;; 16 SUBPS, 1 XORPS (133 reaches it with any K under 17: those five)
  (defmacro (ux-ps-arith $K $D $S)
    (block (result v128)
    (local.set $p $K)
    (if (result v128) (i32.eq (local.get $p) (i32.const 8)) (then (f32x4.add $D $S))
      (else (if (result v128) (i32.eq (local.get $p) (i32.const 9)) (then (f32x4.mul $D $S))
        (else (if (result v128) (i32.eq (local.get $p) (i32.const 16)) (then (f32x4.sub $D $S))
          (else (if (result v128) (i32.eq (local.get $p) (i32.const 15)) (then (f32x4.div $D $S))
            (else (v128.xor $D $S)))))))))))
  ;; CMPPS's four lanes, predicate P & 7 (06c $sse_cmp_lane): all ones
  ;; where true. Wasm's ordered eq/lt/le are false on NaN as x86's EQ/LT/LE;
  ;; f32x4.ne and the negations are true on NaN as NEQ/NLT/NLE; UNORD/ORD
  ;; test each operand against itself. Uses $p.
  (defmacro (ux-cmpps $P $D $S)
    (block (result v128)
    (local.set $p (i32.and $P (i32.const 7)))
    (if (result v128) (i32.lt_u (local.get $p) (i32.const 3))
      (then
        (if (result v128) (i32.eqz (local.get $p)) (then (f32x4.eq $D $S))
          (else (if (result v128) (i32.eq (local.get $p) (i32.const 1)) (then (f32x4.lt $D $S))
            (else (f32x4.le $D $S))))))
      (else
        (if (result v128) (i32.eq (local.get $p) (i32.const 4)) (then (f32x4.ne $D $S))
          (else (if (result v128) (i32.eq (local.get $p) (i32.const 5)) (then (v128.not (f32x4.lt $D $S)))
            (else (if (result v128) (i32.eq (local.get $p) (i32.const 6)) (then (v128.not (f32x4.le $D $S)))
              (else (if (result v128) (i32.eq (local.get $p) (i32.const 7))
                (then (v128.and (f32x4.eq $D $D) (f32x4.eq $S $S)))
                (else (v128.not (v128.and (f32x4.eq $D $D) (f32x4.eq $S $S)))))))))))))))
  ;; The packed SSE1 op K of D and S that 133 / 119 run natively, 06c's arm
  ;; for that subop (th_sse_rr / th_sse_rm), as a v128: arithmetic 8 9 15
  ;; 16, logic 1 22 23 24, SHUFPS 7 / CMPPS 31 / CMPSS 48 (imm8 I), the
  ;; reshapes UNPCKLPS 3, UNPCKHPS 49, MOVLHPS 4 (register), MOVHLPS 50,
  ;; MAXPS 25 / MINPS 26 / MINSS 46 / MAXSS 47 (x86's pseudo-min/max: the
  ;; source on NaN or equal), SQRTPS 19 RSQRTPS 20 RCPPS 21 and the scalar
  ;; SQRTSS 27 RSQRTSS 28 RCPSS 29 (lane 0, upper lanes of D kept). DA and SA
  ;; are the operands' addresses, side-effect free (each may be read twice);
  ;; uses $p, and $c holds K.
  (defmacro (ux-ps-op $K $I $DA $SA)
    (block (result v128)
    (local.set $c $K)
    (if (result v128) (i32.lt_u (local.get $c) (i32.const 17))
      (then (if (result v128) (i32.eq (local.get $c) (i32.const 7))
          (then (local.set $p $I) (i32x4.replace_lane 3
              (i32x4.replace_lane 2
                (i32x4.replace_lane 1
                  (i32x4.splat (i32.load (i32.add $DA (i32.shl (i32.and (local.get $p) (i32.const 3)) (i32.const 2)))))
                  (i32.load (i32.add $DA (i32.and (local.get $p) (i32.const 12)))))
                (i32.load (i32.add $SA (i32.and (i32.shr_u (local.get $p) (i32.const 2)) (i32.const 12)))))
              (i32.load (i32.add $SA (i32.and (i32.shr_u (local.get $p) (i32.const 4)) (i32.const 12))))))
          (else (if (result v128) (i32.eq (local.get $c) (i32.const 3))
            (then (i8x16.shuffle 0 1 2 3 16 17 18 19 4 5 6 7 20 21 22 23 (v128.load $DA) (v128.load $SA)))
            (else (if (result v128) (i32.eq (local.get $c) (i32.const 4))
              (then (i8x16.shuffle 0 1 2 3 4 5 6 7 16 17 18 19 20 21 22 23 (v128.load $DA) (v128.load $SA)))
              (else (ux-ps-arith (local.get $c) (v128.load $DA) (v128.load $SA)))))))))
      (else (if (result v128) (i32.lt_u (local.get $c) (i32.const 25))
        (then (if (result v128) (i32.eq (local.get $c) (i32.const 22))
            (then (v128.and (v128.load $DA) (v128.load $SA)))
            (else (if (result v128) (i32.eq (local.get $c) (i32.const 23))
              (then (v128.andnot (v128.load $SA) (v128.load $DA)))
              (else (if (result v128) (i32.eq (local.get $c) (i32.const 24))
                (then (v128.or (v128.load $DA) (v128.load $SA)))
                (else (if (result v128) (i32.eq (local.get $c) (i32.const 19))
                  (then (f32x4.sqrt (v128.load $SA)))
                  (else (if (result v128) (i32.eq (local.get $c) (i32.const 20))
                    (then (f32x4.div (f32x4.splat (f32.const 1)) (f32x4.sqrt (v128.load $SA))))
                    (else (f32x4.div (f32x4.splat (f32.const 1)) (v128.load $SA)))))))))))))
        (else (if (result v128) (i32.eq (local.get $c) (i32.const 31))
            (then (ux-cmpps $I (v128.load $DA) (v128.load $SA)))
            (else (if (result v128) (i32.eq (local.get $c) (i32.const 48))
              (then (i32x4.replace_lane 0 (v128.load $DA) (i32x4.extract_lane 0 (ux-cmpps $I (v128.load $DA) (v128.load $SA)))))
              (else (if (result v128) (i32.eq (local.get $c) (i32.const 25))
                (then (f32x4.pmax (v128.load $SA) (v128.load $DA)))
                (else (if (result v128) (i32.eq (local.get $c) (i32.const 26))
                  (then (f32x4.pmin (v128.load $SA) (v128.load $DA)))
                  (else (if (result v128) (i32.eq (local.get $c) (i32.const 49))
                    (then (i8x16.shuffle 8 9 10 11 24 25 26 27 12 13 14 15 28 29 30 31 (v128.load $DA) (v128.load $SA)))
                    (else (if (result v128) (i32.eq (local.get $c) (i32.const 50))
                      (then (i8x16.shuffle 24 25 26 27 28 29 30 31 8 9 10 11 12 13 14 15 (v128.load $DA) (v128.load $SA)))
                      (else (if (result v128) (i32.eq (local.get $c) (i32.const 46))
                        (then (i32x4.replace_lane 0 (v128.load $DA) (i32x4.extract_lane 0 (f32x4.pmin (v128.load $SA) (v128.load $DA)))))
                        (else (if (result v128) (i32.eq (local.get $c) (i32.const 47))
                          (then (i32x4.replace_lane 0 (v128.load $DA) (i32x4.extract_lane 0 (f32x4.pmax (v128.load $SA) (v128.load $DA)))))
                          (else (if (result v128) (i32.eq (local.get $c) (i32.const 27))
                            (then (f32x4.replace_lane 0 (v128.load $DA) (f32.sqrt (f32x4.extract_lane 0 (v128.load $SA)))))
                            (else (if (result v128) (i32.eq (local.get $c) (i32.const 28))
                              (then (f32x4.replace_lane 0 (v128.load $DA) (f32.div (f32.const 1) (f32.sqrt (f32x4.extract_lane 0 (v128.load $SA))))))
                              (else (f32x4.replace_lane 0 (v128.load $DA) (f32.div (f32.const 1) (f32x4.extract_lane 0 (v128.load $SA))))))))))))))))))))))))))))))
  ;; 55 GETCF's value: $get_cf (03-registers) spelled out, so the fast loop
  ;; reads the lazy CF without leaving for $uop_run (uop-tier-design 48).
  ;; Keep the two in step: same flag_op cases, same order.
  (defmacro (ux-cf)
    (if (result i32) (i32.eq (global.get $flag_op) (i32.const 1))
      (then (i32.lt_u (global.get $flag_res) (global.get $flag_a)))
    (else (if (result i32) (i32.eq (global.get $flag_op) (i32.const 2))
      (then (i32.lt_u (global.get $flag_a) (global.get $flag_b)))
    (else (if (result i32) (i32.lt_u (i32.sub (global.get $flag_op) (i32.const 4)) (i32.const 2))
      (then (global.get $saved_cf))
    (else (if (result i32) (i32.lt_u (i32.sub (global.get $flag_op) (i32.const 6)) (i32.const 2))
      (then (global.get $flag_b))
    (else (if (result i32) (i32.eq (global.get $flag_op) (i32.const 8))
      (then (global.get $flag_a))
    (else (if (result i32) (i32.eq (global.get $flag_op) (i32.const 9))
      (then (i32.and (global.get $flag_a) (i32.const 1)))
    (else (i32.const 0))))))))))))))
  (defmacro (ux-ss-arith $K $B)
    (local.set $k $K)
    (local.set $xr (i32.reinterpret_f32 $B))
    (local.set $xm (i32.load (local.get $n)))
    (i32.store (local.get $n)
      (sse-ss-result (local.get $k) (local.get $xm) (local.get $xr) $t)))
  ;; ---- MMX (72-77, 114): 06c's physical-image contract, call-free ----
  ;; MMn IS physical x87 slot n: its mantissa is the MMX_FILE cell, its
  ;; sign/exponent at $fpu_image_base, its "needs 80" bit in $fpu_ext (06
  ;; $phys80_*). 06c reads a register through $mmx_get ($phys80_own
  ;; first) and writes one through $mmx_commit ($phys80_write with SE
  ;; 0xFFFF), then $mmx_complete ($mmx_enter: TOP 0, every tag valid). The
  ;; arms below leave exactly that, per instruction, so every exit a program
  ;; can take -- a budget CHK, a window miss's deopt, a fault -- sees the
  ;; state threaded code would have left at that instruction boundary.
  ;; A read of a register whose bit is clear (x87 wrote it: the value is its
  ;; f64's derivation) goes to $svc BEFORE anything is written; $uop_run's
  ;; $uop_mx_svc owns ($phys80_own) exactly the registers
  ;; 06c's handler would have read and re-enters the op. Cell 8 (staging,
  ;; never a register) has no image. Locals $k (i32) and $q (i64) are the
  ;; macros' scratch; mx-put stores $q.
  ;; Non-zero when cell address A is a register that is neither pending
  ;; (06c $mmx_pend: MMX wrote it, its x87 side not yet flushed) nor has its
  ;; "needs 80" bit set. $mp is the function's copy of $mmx_pend, read at entry:
  ;; the loop makes no calls ($uop_fast_hist re-reads it in its hook), so
  ;; only mx-put raises the global in there, and it raises $mp with it --
  ;; a register test on the x87 arms instead of a global load.
  (defmacro (mx-bad $A)
    (i32.and
      (i32.lt_u (local.tee $k (i32.shr_u (i32.sub $A (global.get $mmx_base)) (i32.const 3))) (i32.const 8))
      (i32.eqz (i32.and (i32.shr_u (i32.or (local.get $mp) (global.get $fpu_ext))
                                   (local.get $k))
                        (i32.const 1)))))
  ;; $mmx_enter
  (defmacro (mx-enter)
    (global.set $fpu_top (i32.const 0))
    (global.set $fpu_tag (i32.const 255)))
  ;; cell D = $q; for a register also 06c $mmx_set's pending bit (the x87
  ;; side -- SE 0xFFFF, the f64 $phys80_decode gives, the "needs 80" bit
  ;; -- is owed to $mmx_flush, which every x87 arm
  ;; below forces first through $svc) and $mmx_enter. Staging (cell 8) is the
  ;; first half of a memory-source instruction: its MXOP marks and enters.
  (defmacro (mx-put $D)
    (local.set $k (i32.shr_u (i32.sub (local.tee $v $D) (global.get $mmx_base)) (i32.const 3)))
    (i64.store (local.get $v) (local.get $q))
    (if (i32.lt_u (local.get $k) (i32.const 8))
      (then
        (if (i32.eqz (local.get $mp)) (then (global.set $fpu_direct (i32.const 0))))   ;; 06's gate
        (local.set $mp (i32.or (local.get $mp) (i32.shl (i32.const 1) (local.get $k))))
        (global.set $mmx_pend (local.get $mp))
        (mx-enter))))
  ;; ---- --uop-opt 0x80000 X87N: the exact native x87 arms ----
  ;; What 06's $fpu_set / $fpu_push / $fpu_pop / $phys80_write_i64 leave,
  ;; written out call-free. A write to physical slot P stores the f64, tags
  ;; P valid and clears P's "needs 80" bit (only FILD m64 beyond 2^53 sets
  ;; it, with the integer's image: ux-img-pub). The readers here derive a
  ;; clear slot's image inline (ux-img-get); 06's $phys80_materialize and
  ;; the run() epilogue's $phys80_sync derive it for FXAM, FSTP m80, FNSAVE
  ;; and the rest. Locals $xe $xs $xm (i32) and $x $q (i64) are the macros'
  ;; scratch.
  (defmacro (ux-img-pub)            ;; mantissa $x, sign/exponent $xs into slot $xe, bit set
    (i64.store (i32.add (global.get $mmx_base) (i32.shl (local.get $xe) (i32.const 3))) (local.get $x))
    (i32.store16 (i32.add (global.get $fpu_image_base) (i32.shl (local.get $xe) (i32.const 1))) (local.get $xs))
    (global.set $fpu_ext (i32.or (global.get $fpu_ext) (i32.shl (i32.const 1) (local.get $xe)))))
  ;; f64 V into slot P exactly as $fpu_set does: value, tag, the "needs 80"
  ;; bit cleared (its 80-bit value the f64's derivation, derived only when
  ;; something reads it). One global read-modify-write: the old layout's
  ;; shadow bit and image-mask RMW are gone (docs/uop-tier-design.md 49).
  (defmacro (ux-wr $P $V)
    (local.set $xe $P)
    (f64.store (ux-slot (local.get $xe)) $V)
    (global.set $fpu_ext (i32.and (global.get $fpu_ext) (i32.xor (i32.const 0xFF) (i32.shl (i32.const 1) (local.get $xe)))))
    (global.set $fpu_tag (i32.or (global.get $fpu_tag) (i32.shl (i32.const 1) (local.get $xe)))))
  ;; Slot P's 80-bit image into $xu (mantissa) / $xe (sign|exponent), as
  ;; $phys80_materialize would leave it, without storing it: the bytes when
  ;; the bit is set, else derived from the f64. Non-zero -- 06's, via $svc --
  ;; for a clear slot whose f64 is NaN, infinite or denormal (06 derives
  ;; those; this does not). Uses $x $xm.
  (defmacro (ux-img-get $P)
    (block (result i32)
    (if (result i32) (i32.and (i32.shr_u (global.get $fpu_ext) $P) (i32.const 1))
      (then
        (local.set $xu (i64.load (i32.add (global.get $mmx_base) (i32.shl $P (i32.const 3)))))
        (local.set $xe (i32.load16_u (i32.add (global.get $fpu_image_base) (i32.shl $P (i32.const 1)))))
        (i32.const 0))
      (else
        (local.set $x (i64.load (ux-slot $P)))
        (local.set $xe (i32.and (i32.wrap_i64 (i64.shr_u (local.get $x) (i64.const 48))) (i32.const 0x8000)))
        (local.set $xm (i32.and (i32.wrap_i64 (i64.shr_u (local.get $x) (i64.const 52))) (i32.const 2047)))
        (local.set $xu (i64.and (local.get $x) (i64.const 0xFFFFFFFFFFFFF)))
        (if (result i32) (local.get $xm)
          (then
            (local.set $xu (i64.or (i64.const 0x8000000000000000) (i64.shl (local.get $xu) (i64.const 11))))
            (local.set $xe (i32.or (local.get $xe) (i32.add (local.get $xm) (i32.const 15360))))
            (i32.eq (local.get $xm) (i32.const 2047)))
          (else (i64.ne (local.get $xu) (i64.const 0))))))))
  ;; A register move (FLD ST(i), FXCH, FST(P) ST(i)) from slot S may not run
  ;; here: S's "needs 80" bit is set (the image must travel: 06's
  ;; $phys80_copy), or its f64 is a NaN with a payload (whose derivation 06
  ;; carries in an image, the f64 canonical) or an infinity (conservative):
  ;; the one compare of 06's fx-mv-bad. Otherwise the move is the f64,
  ;; the tag and a clear bit -- what 06's moves leave (06 fx-mv-bad). On
  ;; 102-104, code bit 17 (07e, Mode B --x87-double) skips the test.
  (defmacro (ux-mv-bad $S)
    (i32.or (i32.and (i32.shr_u (global.get $fpu_ext) $S) (i32.const 1))
            (i64.lt_u (i64.sub (i64.xor (i64.shl (i64.load (ux-slot $S)) (i64.const 1))
                                        (i64.const 0xFFF0000000000000))
                               (i64.const 1))
                      (i64.const 0x001FFFFFFFFFFFFF))))
  ;; A push may go ahead: ST(7) (slot $p, the new TOP) empty, else 06's IE|SF
  (defmacro (ux-npush-bad)
    (block (result i32)
    (local.set $p (i32.and (i32.sub (global.get $fpu_top) (i32.const 1)) (i32.const 7)))
    (i32.and (i32.shr_u (global.get $fpu_tag) (local.get $p)) (i32.const 1))))
  ;; ST(0) tagged valid (into $t): a pop raises nothing
  (defmacro (ux-npop-bad)
    (block (result i32)
    (local.set $t (global.get $fpu_top))
    (i32.eqz (i32.and (i32.shr_u (global.get $fpu_tag) (local.get $t)) (i32.const 1)))))
  ;; $fpu_pc24 on the f64 result in $fa, for the case it reduces to an f32
  ;; round trip: PC=24 with RC=nearest and a result whose f32 rounding is a
  ;; normal number at least 2^-125 (so the 24-bit rounding never meets the
  ;; f32 denormal or overflow boundary), or an exact signed zero (a tiny
  ;; nonzero f64 also demotes to 0, and $fpu_pc24 keeps it). There
  ;; f32.demote_f64 is round-to-nearest-even at 24 bits with the exponent
  ;; untouched, which is what $fpu_pc24's integer path computes. PC=53/64
  ;; leaves $fa alone. Anything else (RC up/down/chop under PC=24, a result
  ;; near or past the f32 range) answers 1 with $fa unchanged, for the
  ;; caller's fallback. Direct3D sets PC=24 at CreateDevice, so every D3D
  ;; game's float code used to leave the tier at its first FADD.
  (defmacro (ux-pc24-bad)
    (block (result i32)
    (if (result i32) (i32.and (global.get $fpu_cw) (i32.const 0x300))
      (then (i32.const 0))
      (else
        (local.set $xm (i32.reinterpret_f32 (f32.demote_f64 (local.get $fa))))
        (if (result i32)
            (i32.and (i32.eqz (i32.and (global.get $fpu_cw) (i32.const 0xC00)))
                     (i32.or (i32.lt_u (i32.sub (i32.and (i32.shr_u (local.get $xm) (i32.const 23)) (i32.const 0xFF))
                                                (i32.const 2))
                                       (i32.const 253))
                             ;; a zero result itself, not an f64 too small for f32
                             (f64.eq (local.get $fa) (f64.const 0))))
          (then (local.set $fa (f64.promote_f32 (f32.reinterpret_i32 (local.get $xm)))) (i32.const 0))
          (else (i32.const 1)))))))
  ;; $fpu_pop's state change on slot $t (value and image stay)
  (defmacro (ux-npop)
    (global.set $fpu_tag (i32.and (global.get $fpu_tag) (i32.xor (i32.const 0xFF) (i32.shl (i32.const 1) (local.get $t)))))
    (local.set $t (i32.and (i32.add (local.get $t) (i32.const 1)) (i32.const 7)))
    (global.set $fpu_top (local.get $t)))
  ;; $phys80_fist on the image ux-img-get left in $xu / $xe, W the i64 limit 2^(width-1): the value in $y,
  ;; the status (PE 0x20, C1 0x200) in $xs; non-zero for 06's invalid
  ;; (IE, the indefinite) path. $xz lost, $xh half, $xr exponent.
  (defmacro (ux-fist $W)
    (block (result i32)
    (local.set $xm (i32.shr_u (local.get $xe) (i32.const 15)))
    (local.set $xr (i32.sub (i32.and (local.get $xe) (i32.const 32767)) (i32.const 16383)))
    (local.set $xs (i32.const 0))
    (local.set $y (i64.const 0))
    (local.set $xz (i64.const 0))
    (local.set $c (i32.or (i32.eq (i32.and (local.get $xe) (i32.const 32767)) (i32.const 32767))
                          (i32.or (i32.and (i32.ne (i32.and (local.get $xe) (i32.const 32767)) (i32.const 0))
                                           (i64.ge_s (local.get $xu) (i64.const 0)))
                                  (i32.gt_s (local.get $xr) (i32.const 63)))))
    (if (i32.eqz (local.get $c))
      (then
        (if (i32.eq (local.get $xr) (i32.const 63))
          (then (local.set $y (local.get $xu)))
          (else
            (if (i32.ge_s (local.get $xr) (i32.const 0))
              (then
                (local.set $q (i64.extend_i32_u (i32.sub (i32.const 63) (local.get $xr))))
                (local.set $y (i64.shr_u (local.get $xu) (local.get $q)))
                (local.set $xz (i64.and (local.get $xu) (i64.sub (i64.shl (i64.const 1) (local.get $q)) (i64.const 1))))
                (local.set $xh (i64.shl (i64.const 1) (i64.sub (local.get $q) (i64.const 1)))))
              (else
                (local.set $xz (local.get $xu))
                (local.set $xh (i64.const 0x8000000000000000))))
            (local.set $n (i32.and (i32.shr_u (global.get $fpu_cw) (i32.const 10)) (i32.const 3)))
            (local.set $xe
              (if (result i32) (i32.eqz (local.get $n))
                (then (i32.and (i32.ge_s (local.get $xr) (i32.const -1))
                        (i32.or (i64.gt_u (local.get $xz) (local.get $xh))
                          (i32.and (i64.eq (local.get $xz) (local.get $xh))
                            (i64.ne (i64.and (local.get $y) (i64.const 1)) (i64.const 0))))))
                (else (i32.and (i64.ne (local.get $xz) (i64.const 0))
                        (i32.or (i32.and (i32.eq (local.get $n) (i32.const 1)) (local.get $xm))
                                (i32.and (i32.eq (local.get $n) (i32.const 2)) (i32.eqz (local.get $xm))))))))
            (if (local.get $xe) (then (local.set $y (i64.add (local.get $y) (i64.const 1)))))
            (if (i64.ne (local.get $xz) (i64.const 0))
              (then (local.set $xs (i32.or (i32.const 0x20) (i32.shl (local.get $xe) (i32.const 9))))))))
        (local.set $q $W)
        (local.set $c (i32.or (i64.gt_u (local.get $y) (local.get $q))
                              (i32.and (i64.eq (local.get $y) (local.get $q)) (i32.eqz (local.get $xm)))))
        (if (local.get $xm) (then (local.set $y (i64.sub (i64.const 0) (local.get $y)))))))
    (local.get $c)))
  ;; 03 $get_of written out, so the arms below stay call-free: OF of the
  ;; current lazy record (uses $xe $xs $xm)
  (defmacro (ux-of)
    (if (result i32) (i32.or (i32.lt_u (i32.sub (global.get $flag_op) (i32.const 8)) (i32.const 2))
                             (i32.eq (global.get $flag_op) (i32.const 6)))
      (then (global.get $flag_b))
      (else
        (local.set $xe (i32.and (i32.shr_u (global.get $flag_a) (global.get $flag_sign_shift)) (i32.const 1)))
        (local.set $xs (i32.and (i32.shr_u (global.get $flag_b) (global.get $flag_sign_shift)) (i32.const 1)))
        (local.set $xm (i32.and (i32.shr_u (global.get $flag_res) (global.get $flag_sign_shift)) (i32.const 1)))
        (if (result i32) (i32.or (i32.eq (global.get $flag_op) (i32.const 1)) (i32.eq (global.get $flag_op) (i32.const 4)))
          (then (i32.and (i32.eq (local.get $xe) (local.get $xs)) (i32.ne (local.get $xe) (local.get $xm))))
          (else (if (result i32) (i32.or (i32.eq (global.get $flag_op) (i32.const 2)) (i32.eq (global.get $flag_op) (i32.const 5)))
            (then (i32.and (i32.ne (local.get $xe) (local.get $xs)) (i32.eq (local.get $xs) (local.get $xm))))
            (else (i32.const 0))))))))
  ;; 143 XSWSAHF's body (FNSTSW AX then SAHF), also run by X87CB's fused
  ;; compare-branch: $load_eflags's raw record built from AH, OF kept
  (defmacro (ux-swsahf)
    (global.set $fpu_sw (i32.or (i32.and (global.get $fpu_sw) (i32.const 0xC7FF))
                                (i32.shl (global.get $fpu_top) (i32.const 11))))
    (i32.store16 (global.get $reg_base) (global.get $fpu_sw))
    (local.set $v (i32.and (i32.shr_u (global.get $fpu_sw) (i32.const 8)) (i32.const 0xFF)))
    (global.set $flag_b (ux-of))
    (global.set $eflags_extra (i32.and (global.get $eflags_extra) (i32.const 0x003F7300)))
    (global.set $flag_op (i32.const 9))
    (global.set $flag_a (i32.or (i32.or (i32.and (local.get $v) (i32.const 1))
                                        (i32.and (i32.shr_u (local.get $v) (i32.const 1)) (i32.const 2)))
                                (i32.or (i32.and (i32.shr_u (local.get $v) (i32.const 2)) (i32.const 4))
                                        (i32.and (i32.shr_u (local.get $v) (i32.const 4)) (i32.const 8)))))
    (global.set $flag_res (select (i32.const 0)
                                  (select (i32.const 0x80000001) (i32.const 1) (i32.and (local.get $v) (i32.const 0x80)))
                                  (i32.and (local.get $v) (i32.const 0x40))))
    (global.set $flag_sign_shift (i32.const 31)))
  ;; FIST's status, after the store: C1 replaced, PE (with ES when unmasked)
  (defmacro (ux-fist-sw)
    (global.set $fpu_sw (i32.or (i32.and (global.get $fpu_sw) (i32.const 0xFDFF))
                                (i32.and (local.get $xs) (i32.const 0x200))))
    (if (local.get $xs)
      (then (global.set $fpu_sw (i32.or (global.get $fpu_sw)
              (select (i32.const 0xA0) (i32.const 0x20) (i32.eqz (i32.and (global.get $fpu_cw) (i32.const 0x20)))))))))

  ;; Fixed-window diagnostic counters are INSTANCE PRIVATE mutable globals.
  ;; Snapshot's gexport saves/restores them without allocating guest memory.
  ;; A unit is one visit to uop_fast's dispatch, BEFORE its arm runs. Services
  ;; continue that visit, memory retries visit again, exits count too. These
  ;; are attempts, not retired x86 instructions or attributed CPU time.
  (global $uop_hist_on (mut i32) (i32.const 0))
  (global $uop_hist_total (mut i64) (i64.const 0))
  (global $uop_hist_blocks (mut i64) (i64.const 0))
  (global $uop_hist_enters (mut i64) (i64.const 0))
  (global $uop_hist_0 (mut i64) (i64.const 0))
  (global $uop_hist_1 (mut i64) (i64.const 0))
  (global $uop_hist_2 (mut i64) (i64.const 0))
  (global $uop_hist_3 (mut i64) (i64.const 0))
  (global $uop_hist_4 (mut i64) (i64.const 0))
  (global $uop_hist_5 (mut i64) (i64.const 0))
  (global $uop_hist_6 (mut i64) (i64.const 0))
  (global $uop_hist_7 (mut i64) (i64.const 0))
  (global $uop_hist_8 (mut i64) (i64.const 0))
  (global $uop_hist_9 (mut i64) (i64.const 0))
  (global $uop_hist_10 (mut i64) (i64.const 0))
  (global $uop_hist_11 (mut i64) (i64.const 0))
  (global $uop_hist_12 (mut i64) (i64.const 0))
  (global $uop_hist_13 (mut i64) (i64.const 0))
  (global $uop_hist_14 (mut i64) (i64.const 0))
  (global $uop_hist_15 (mut i64) (i64.const 0))
  (global $uop_hist_16 (mut i64) (i64.const 0))
  (global $uop_hist_17 (mut i64) (i64.const 0))
  (global $uop_hist_18 (mut i64) (i64.const 0))
  (global $uop_hist_19 (mut i64) (i64.const 0))
  (global $uop_hist_20 (mut i64) (i64.const 0))
  (global $uop_hist_21 (mut i64) (i64.const 0))
  (global $uop_hist_22 (mut i64) (i64.const 0))
  (global $uop_hist_23 (mut i64) (i64.const 0))
  (global $uop_hist_24 (mut i64) (i64.const 0))
  (global $uop_hist_25 (mut i64) (i64.const 0))
  (global $uop_hist_26 (mut i64) (i64.const 0))
  (global $uop_hist_27 (mut i64) (i64.const 0))
  (global $uop_hist_28 (mut i64) (i64.const 0))
  (global $uop_hist_29 (mut i64) (i64.const 0))
  (global $uop_hist_30 (mut i64) (i64.const 0))
  (global $uop_hist_31 (mut i64) (i64.const 0))
  (global $uop_hist_32 (mut i64) (i64.const 0))
  (global $uop_hist_33 (mut i64) (i64.const 0))
  (global $uop_hist_34 (mut i64) (i64.const 0))
  (global $uop_hist_35 (mut i64) (i64.const 0))
  (global $uop_hist_36 (mut i64) (i64.const 0))
  (global $uop_hist_37 (mut i64) (i64.const 0))
  (global $uop_hist_38 (mut i64) (i64.const 0))
  (global $uop_hist_39 (mut i64) (i64.const 0))
  (global $uop_hist_40 (mut i64) (i64.const 0))
  (global $uop_hist_41 (mut i64) (i64.const 0))
  (global $uop_hist_42 (mut i64) (i64.const 0))
  (global $uop_hist_43 (mut i64) (i64.const 0))
  (global $uop_hist_44 (mut i64) (i64.const 0))
  (global $uop_hist_45 (mut i64) (i64.const 0))
  (global $uop_hist_46 (mut i64) (i64.const 0))
  (global $uop_hist_47 (mut i64) (i64.const 0))
  (global $uop_hist_48 (mut i64) (i64.const 0))
  (global $uop_hist_49 (mut i64) (i64.const 0))
  (global $uop_hist_50 (mut i64) (i64.const 0))
  (global $uop_hist_51 (mut i64) (i64.const 0))
  (global $uop_hist_52 (mut i64) (i64.const 0))
  (global $uop_hist_53 (mut i64) (i64.const 0))
  (global $uop_hist_54 (mut i64) (i64.const 0))
  (global $uop_hist_55 (mut i64) (i64.const 0))
  (global $uop_hist_56 (mut i64) (i64.const 0))
  (global $uop_hist_57 (mut i64) (i64.const 0))
  (global $uop_hist_58 (mut i64) (i64.const 0))
  (global $uop_hist_59 (mut i64) (i64.const 0))
  (global $uop_hist_60 (mut i64) (i64.const 0))
  (global $uop_hist_61 (mut i64) (i64.const 0))
  (global $uop_hist_62 (mut i64) (i64.const 0))
  (global $uop_hist_63 (mut i64) (i64.const 0))
  (global $uop_hist_64 (mut i64) (i64.const 0))
  (global $uop_hist_65 (mut i64) (i64.const 0))
  (global $uop_hist_66 (mut i64) (i64.const 0))
  (global $uop_hist_67 (mut i64) (i64.const 0))
  (global $uop_hist_68 (mut i64) (i64.const 0))
  (global $uop_hist_69 (mut i64) (i64.const 0))
  (global $uop_hist_70 (mut i64) (i64.const 0))
  (global $uop_hist_71 (mut i64) (i64.const 0))
  (global $uop_hist_72 (mut i64) (i64.const 0))
  (global $uop_hist_73 (mut i64) (i64.const 0))
  (global $uop_hist_74 (mut i64) (i64.const 0))
  (global $uop_hist_75 (mut i64) (i64.const 0))
  (global $uop_hist_76 (mut i64) (i64.const 0))
  (global $uop_hist_77 (mut i64) (i64.const 0))
  (global $uop_hist_78 (mut i64) (i64.const 0))
  (global $uop_hist_79 (mut i64) (i64.const 0))
  (global $uop_hist_80 (mut i64) (i64.const 0))
  (global $uop_hist_81 (mut i64) (i64.const 0))
  (global $uop_hist_82 (mut i64) (i64.const 0))
  (global $uop_hist_83 (mut i64) (i64.const 0))
  (global $uop_hist_84 (mut i64) (i64.const 0))
  (global $uop_hist_85 (mut i64) (i64.const 0))
  (global $uop_hist_86 (mut i64) (i64.const 0))
  (global $uop_hist_87 (mut i64) (i64.const 0))
  (global $uop_hist_88 (mut i64) (i64.const 0))
  (global $uop_hist_89 (mut i64) (i64.const 0))
  (global $uop_hist_90 (mut i64) (i64.const 0))
  (global $uop_hist_91 (mut i64) (i64.const 0))
  (global $uop_hist_92 (mut i64) (i64.const 0))
  (global $uop_hist_93 (mut i64) (i64.const 0))
  (global $uop_hist_94 (mut i64) (i64.const 0))
  (global $uop_hist_95 (mut i64) (i64.const 0))
  (global $uop_hist_96 (mut i64) (i64.const 0))
  (global $uop_hist_97 (mut i64) (i64.const 0))
  (global $uop_hist_98 (mut i64) (i64.const 0))
  (global $uop_hist_99 (mut i64) (i64.const 0))
  (global $uop_hist_100 (mut i64) (i64.const 0))
  (global $uop_hist_101 (mut i64) (i64.const 0))
  (global $uop_hist_102 (mut i64) (i64.const 0))
  (global $uop_hist_103 (mut i64) (i64.const 0))
  (global $uop_hist_104 (mut i64) (i64.const 0))
  (global $uop_hist_105 (mut i64) (i64.const 0))
  (global $uop_hist_106 (mut i64) (i64.const 0))
  (global $uop_hist_107 (mut i64) (i64.const 0))
  (global $uop_hist_108 (mut i64) (i64.const 0))
  (global $uop_hist_109 (mut i64) (i64.const 0))
  (global $uop_hist_110 (mut i64) (i64.const 0))
  (global $uop_hist_111 (mut i64) (i64.const 0))
  (global $uop_hist_112 (mut i64) (i64.const 0))
  (global $uop_hist_113 (mut i64) (i64.const 0))
  (global $uop_hist_114 (mut i64) (i64.const 0))
  (global $uop_hist_115 (mut i64) (i64.const 0))
  (global $uop_hist_116 (mut i64) (i64.const 0))
  (global $uop_hist_117 (mut i64) (i64.const 0))
  (global $uop_hist_118 (mut i64) (i64.const 0))
  (global $uop_hist_119 (mut i64) (i64.const 0))
  (global $uop_hist_120 (mut i64) (i64.const 0))
  (global $uop_hist_121 (mut i64) (i64.const 0))
  (global $uop_hist_122 (mut i64) (i64.const 0))
  (global $uop_hist_123 (mut i64) (i64.const 0))
  (global $uop_hist_124 (mut i64) (i64.const 0))
  (global $uop_hist_125 (mut i64) (i64.const 0))
  (global $uop_hist_126 (mut i64) (i64.const 0))
  (global $uop_hist_127 (mut i64) (i64.const 0))
  (global $uop_hist_128 (mut i64) (i64.const 0))
  (global $uop_hist_129 (mut i64) (i64.const 0))
  (global $uop_hist_130 (mut i64) (i64.const 0))
  (global $uop_hist_131 (mut i64) (i64.const 0))
  (global $uop_hist_132 (mut i64) (i64.const 0))
  (global $uop_hist_133 (mut i64) (i64.const 0))
  (global $uop_hist_134 (mut i64) (i64.const 0))
  (global $uop_hist_135 (mut i64) (i64.const 0))
  (global $uop_hist_136 (mut i64) (i64.const 0))
  (global $uop_hist_137 (mut i64) (i64.const 0))
  (global $uop_hist_138 (mut i64) (i64.const 0))
  (global $uop_hist_139 (mut i64) (i64.const 0))
  (global $uop_hist_140 (mut i64) (i64.const 0))
  (global $uop_hist_141 (mut i64) (i64.const 0))
  (global $uop_hist_142 (mut i64) (i64.const 0))
  (global $uop_hist_143 (mut i64) (i64.const 0))
  (global $uop_hist_144 (mut i64) (i64.const 0))
  (global $uop_hist_145 (mut i64) (i64.const 0))
  (global $uop_hist_146 (mut i64) (i64.const 0))
  (global $uop_hist_147 (mut i64) (i64.const 0))
  (global $uop_hist_148 (mut i64) (i64.const 0))
  (global $uop_hist_149 (mut i64) (i64.const 0))
  (global $uop_hist_150 (mut i64) (i64.const 0))
  (global $uop_hist_151 (mut i64) (i64.const 0))
  (global $uop_hist_152 (mut i64) (i64.const 0))
  (global $uop_hist_153 (mut i64) (i64.const 0))
  (global $uop_hist_154 (mut i64) (i64.const 0))
  (global $uop_hist_155 (mut i64) (i64.const 0))
  (global $uop_hist_156 (mut i64) (i64.const 0))
  (global $uop_hist_157 (mut i64) (i64.const 0))
  (global $uop_hist_158 (mut i64) (i64.const 0))
  (global $uop_hist_159 (mut i64) (i64.const 0))
  (global $uop_hist_160 (mut i64) (i64.const 0))
  (global $uop_hist_161 (mut i64) (i64.const 0))
  (global $uop_hist_162 (mut i64) (i64.const 0))
  (global $uop_hist_163 (mut i64) (i64.const 0))
  ;; Saturation at the first non-JSON-safe integer is explicit overflow.
  (func $uop_hist_inc (param $v i64) (result i64)
    (if (result i64) (i64.lt_u (local.get $v) (i64.const 0x20000000000000))
      (then (i64.add (local.get $v) (i64.const 1))) (else (local.get $v))))
  ;; Keep budget charges bounded too: even an enormous window cannot wrap
  ;; the independent i64 charge counter back into a plausible i32 delta.
  (func $uop_hist_charge (param $spent i32)
    (local $sum i64)
    (local.set $sum (i64.add (global.get $uop_hist_blocks)
      (i64.extend_i32_u (local.get $spent))))
    (global.set $uop_hist_blocks
      (if (result i64) (i32.or (i32.lt_s (local.get $spent) (i32.const 0))
                              (i64.gt_u (local.get $sum) (i64.const 0x20000000000000)))
        (then (i64.const 0x20000000000000)) (else (local.get $sum)))))
  (func (export "set_uop_hist_enabled") (param $on i32)
    (global.set $uop_hist_on (i32.ne (local.get $on) (i32.const 0))))
  (func (export "reset_uop_hist")
    (global.set $uop_hist_total (i64.const 0))
    (global.set $uop_hist_blocks (i64.const 0))
    (global.set $uop_hist_enters (i64.const 0))
    (global.set $uop_hist_0 (i64.const 0))
    (global.set $uop_hist_1 (i64.const 0))
    (global.set $uop_hist_2 (i64.const 0))
    (global.set $uop_hist_3 (i64.const 0))
    (global.set $uop_hist_4 (i64.const 0))
    (global.set $uop_hist_5 (i64.const 0))
    (global.set $uop_hist_6 (i64.const 0))
    (global.set $uop_hist_7 (i64.const 0))
    (global.set $uop_hist_8 (i64.const 0))
    (global.set $uop_hist_9 (i64.const 0))
    (global.set $uop_hist_10 (i64.const 0))
    (global.set $uop_hist_11 (i64.const 0))
    (global.set $uop_hist_12 (i64.const 0))
    (global.set $uop_hist_13 (i64.const 0))
    (global.set $uop_hist_14 (i64.const 0))
    (global.set $uop_hist_15 (i64.const 0))
    (global.set $uop_hist_16 (i64.const 0))
    (global.set $uop_hist_17 (i64.const 0))
    (global.set $uop_hist_18 (i64.const 0))
    (global.set $uop_hist_19 (i64.const 0))
    (global.set $uop_hist_20 (i64.const 0))
    (global.set $uop_hist_21 (i64.const 0))
    (global.set $uop_hist_22 (i64.const 0))
    (global.set $uop_hist_23 (i64.const 0))
    (global.set $uop_hist_24 (i64.const 0))
    (global.set $uop_hist_25 (i64.const 0))
    (global.set $uop_hist_26 (i64.const 0))
    (global.set $uop_hist_27 (i64.const 0))
    (global.set $uop_hist_28 (i64.const 0))
    (global.set $uop_hist_29 (i64.const 0))
    (global.set $uop_hist_30 (i64.const 0))
    (global.set $uop_hist_31 (i64.const 0))
    (global.set $uop_hist_32 (i64.const 0))
    (global.set $uop_hist_33 (i64.const 0))
    (global.set $uop_hist_34 (i64.const 0))
    (global.set $uop_hist_35 (i64.const 0))
    (global.set $uop_hist_36 (i64.const 0))
    (global.set $uop_hist_37 (i64.const 0))
    (global.set $uop_hist_38 (i64.const 0))
    (global.set $uop_hist_39 (i64.const 0))
    (global.set $uop_hist_40 (i64.const 0))
    (global.set $uop_hist_41 (i64.const 0))
    (global.set $uop_hist_42 (i64.const 0))
    (global.set $uop_hist_43 (i64.const 0))
    (global.set $uop_hist_44 (i64.const 0))
    (global.set $uop_hist_45 (i64.const 0))
    (global.set $uop_hist_46 (i64.const 0))
    (global.set $uop_hist_47 (i64.const 0))
    (global.set $uop_hist_48 (i64.const 0))
    (global.set $uop_hist_49 (i64.const 0))
    (global.set $uop_hist_50 (i64.const 0))
    (global.set $uop_hist_51 (i64.const 0))
    (global.set $uop_hist_52 (i64.const 0))
    (global.set $uop_hist_53 (i64.const 0))
    (global.set $uop_hist_54 (i64.const 0))
    (global.set $uop_hist_55 (i64.const 0))
    (global.set $uop_hist_56 (i64.const 0))
    (global.set $uop_hist_57 (i64.const 0))
    (global.set $uop_hist_58 (i64.const 0))
    (global.set $uop_hist_59 (i64.const 0))
    (global.set $uop_hist_60 (i64.const 0))
    (global.set $uop_hist_61 (i64.const 0))
    (global.set $uop_hist_62 (i64.const 0))
    (global.set $uop_hist_63 (i64.const 0))
    (global.set $uop_hist_64 (i64.const 0))
    (global.set $uop_hist_65 (i64.const 0))
    (global.set $uop_hist_66 (i64.const 0))
    (global.set $uop_hist_67 (i64.const 0))
    (global.set $uop_hist_68 (i64.const 0))
    (global.set $uop_hist_69 (i64.const 0))
    (global.set $uop_hist_70 (i64.const 0))
    (global.set $uop_hist_71 (i64.const 0))
    (global.set $uop_hist_72 (i64.const 0))
    (global.set $uop_hist_73 (i64.const 0))
    (global.set $uop_hist_74 (i64.const 0))
    (global.set $uop_hist_75 (i64.const 0))
    (global.set $uop_hist_76 (i64.const 0))
    (global.set $uop_hist_77 (i64.const 0))
    (global.set $uop_hist_78 (i64.const 0))
    (global.set $uop_hist_79 (i64.const 0))
    (global.set $uop_hist_80 (i64.const 0))
    (global.set $uop_hist_81 (i64.const 0))
    (global.set $uop_hist_82 (i64.const 0))
    (global.set $uop_hist_83 (i64.const 0))
    (global.set $uop_hist_84 (i64.const 0))
    (global.set $uop_hist_85 (i64.const 0))
    (global.set $uop_hist_86 (i64.const 0))
    (global.set $uop_hist_87 (i64.const 0))
    (global.set $uop_hist_88 (i64.const 0))
    (global.set $uop_hist_89 (i64.const 0))
    (global.set $uop_hist_90 (i64.const 0))
    (global.set $uop_hist_91 (i64.const 0))
    (global.set $uop_hist_92 (i64.const 0))
    (global.set $uop_hist_93 (i64.const 0))
    (global.set $uop_hist_94 (i64.const 0))
    (global.set $uop_hist_95 (i64.const 0))
    (global.set $uop_hist_96 (i64.const 0))
    (global.set $uop_hist_97 (i64.const 0))
    (global.set $uop_hist_98 (i64.const 0))
    (global.set $uop_hist_99 (i64.const 0))
    (global.set $uop_hist_100 (i64.const 0))
    (global.set $uop_hist_101 (i64.const 0))
    (global.set $uop_hist_102 (i64.const 0))
    (global.set $uop_hist_103 (i64.const 0))
    (global.set $uop_hist_104 (i64.const 0))
    (global.set $uop_hist_105 (i64.const 0))
    (global.set $uop_hist_106 (i64.const 0))
    (global.set $uop_hist_107 (i64.const 0))
    (global.set $uop_hist_108 (i64.const 0))
    (global.set $uop_hist_109 (i64.const 0))
    (global.set $uop_hist_110 (i64.const 0))
    (global.set $uop_hist_111 (i64.const 0))
    (global.set $uop_hist_112 (i64.const 0))
    (global.set $uop_hist_113 (i64.const 0))
    (global.set $uop_hist_114 (i64.const 0))
    (global.set $uop_hist_115 (i64.const 0))
    (global.set $uop_hist_116 (i64.const 0))
    (global.set $uop_hist_117 (i64.const 0))
    (global.set $uop_hist_118 (i64.const 0))
    (global.set $uop_hist_119 (i64.const 0))
    (global.set $uop_hist_120 (i64.const 0))
    (global.set $uop_hist_121 (i64.const 0))
    (global.set $uop_hist_122 (i64.const 0))
    (global.set $uop_hist_123 (i64.const 0))
    (global.set $uop_hist_124 (i64.const 0))
    (global.set $uop_hist_125 (i64.const 0))
    (global.set $uop_hist_126 (i64.const 0))
    (global.set $uop_hist_127 (i64.const 0))
    (global.set $uop_hist_128 (i64.const 0))
    (global.set $uop_hist_129 (i64.const 0))
    (global.set $uop_hist_130 (i64.const 0))
    (global.set $uop_hist_131 (i64.const 0))
    (global.set $uop_hist_132 (i64.const 0))
    (global.set $uop_hist_133 (i64.const 0))
    (global.set $uop_hist_134 (i64.const 0))
    (global.set $uop_hist_135 (i64.const 0))
    (global.set $uop_hist_136 (i64.const 0))
    (global.set $uop_hist_137 (i64.const 0))
    (global.set $uop_hist_138 (i64.const 0))
    (global.set $uop_hist_139 (i64.const 0))
    (global.set $uop_hist_140 (i64.const 0))
    (global.set $uop_hist_141 (i64.const 0))
    (global.set $uop_hist_142 (i64.const 0))
    (global.set $uop_hist_143 (i64.const 0))
    (global.set $uop_hist_144 (i64.const 0))
    (global.set $uop_hist_145 (i64.const 0))
    (global.set $uop_hist_146 (i64.const 0))
    (global.set $uop_hist_147 (i64.const 0))
    (global.set $uop_hist_148 (i64.const 0))
    (global.set $uop_hist_149 (i64.const 0))
    (global.set $uop_hist_150 (i64.const 0))
    (global.set $uop_hist_151 (i64.const 0))
    (global.set $uop_hist_152 (i64.const 0))
    (global.set $uop_hist_153 (i64.const 0))
    (global.set $uop_hist_154 (i64.const 0))
    (global.set $uop_hist_155 (i64.const 0))
    (global.set $uop_hist_156 (i64.const 0))
    (global.set $uop_hist_157 (i64.const 0))
    (global.set $uop_hist_158 (i64.const 0))
    (global.set $uop_hist_159 (i64.const 0))
    (global.set $uop_hist_160 (i64.const 0))
    (global.set $uop_hist_161 (i64.const 0))
    (global.set $uop_hist_162 (i64.const 0))
    (global.set $uop_hist_163 (i64.const 0))
  )
  (func $uop_hist_note (param $op i32)
    (global.set $uop_hist_total (call $uop_hist_inc (global.get $uop_hist_total)))
    (block $h163
    (block $h162
    (block $h161
    (block $h160
    (block $h159
    (block $h158
    (block $h157
    (block $h156
    (block $h155
    (block $h154
    (block $h153
    (block $h152
    (block $h151
    (block $h150
    (block $h149
    (block $h148
    (block $h147
    (block $h146
    (block $h145
    (block $h144
    (block $h143
    (block $h142
    (block $h141
    (block $h140
    (block $h139
    (block $h138
    (block $h137
    (block $h136
    (block $h135
    (block $h134
    (block $h133
    (block $h132
    (block $h131
    (block $h130
    (block $h129
    (block $h128
    (block $h127
    (block $h126
    (block $h125
    (block $h124
    (block $h123
    (block $h122
    (block $h121
    (block $h120
    (block $h119
    (block $h118
    (block $h117
    (block $h116
    (block $h115
    (block $h114
    (block $h113
    (block $h112
    (block $h111
    (block $h110
    (block $h109
    (block $h108
    (block $h107
    (block $h106
    (block $h105
    (block $h104
    (block $h103
    (block $h102
    (block $h101
    (block $h100
    (block $h99
    (block $h98
    (block $h97
    (block $h96
    (block $h95
    (block $h94
    (block $h93
    (block $h92
    (block $h91
    (block $h90
    (block $h89
    (block $h88
    (block $h87
    (block $h86
    (block $h85
    (block $h84
    (block $h83
    (block $h82
    (block $h81
    (block $h80
    (block $h79
    (block $h78
    (block $h77
    (block $h76
    (block $h75
    (block $h74
    (block $h73
    (block $h72
    (block $h71
    (block $h70
    (block $h69
    (block $h68
    (block $h67
    (block $h66
    (block $h65
    (block $h64
    (block $h63
    (block $h62
    (block $h61
    (block $h60
    (block $h59
    (block $h58
    (block $h57
    (block $h56
    (block $h55
    (block $h54
    (block $h53
    (block $h52
    (block $h51
    (block $h50
    (block $h49
    (block $h48
    (block $h47
    (block $h46
    (block $h45
    (block $h44
    (block $h43
    (block $h42
    (block $h41
    (block $h40
    (block $h39
    (block $h38
    (block $h37
    (block $h36
    (block $h35
    (block $h34
    (block $h33
    (block $h32
    (block $h31
    (block $h30
    (block $h29
    (block $h28
    (block $h27
    (block $h26
    (block $h25
    (block $h24
    (block $h23
    (block $h22
    (block $h21
    (block $h20
    (block $h19
    (block $h18
    (block $h17
    (block $h16
    (block $h15
    (block $h14
    (block $h13
    (block $h12
    (block $h11
    (block $h10
    (block $h9
    (block $h8
    (block $h7
    (block $h6
    (block $h5
    (block $h4
    (block $h3
    (block $h2
    (block $h1
    (block $h0
      (br_table $h0 $h1 $h2 $h3 $h4 $h5 $h6 $h7 $h8 $h9 $h10 $h11 $h12 $h13 $h14 $h15 $h16 $h17 $h18 $h19 $h20 $h21 $h22 $h23 $h24 $h25 $h26 $h27 $h28 $h29 $h30 $h31 $h32 $h33 $h34 $h35 $h36 $h37 $h38 $h39 $h40 $h41 $h42 $h43 $h44 $h45 $h46 $h47 $h48 $h49 $h50 $h51 $h52 $h53 $h54 $h55 $h56 $h57 $h58 $h59 $h60 $h61 $h62 $h63 $h64 $h65 $h66 $h67 $h68 $h69 $h70 $h71 $h72 $h73 $h74 $h75 $h76 $h77 $h78 $h79 $h80 $h81 $h82 $h83 $h84 $h85 $h86 $h87 $h88 $h89 $h90 $h91 $h92 $h93 $h94 $h95 $h96 $h97 $h98 $h99 $h100 $h101 $h102 $h103 $h104 $h105 $h106 $h107 $h108 $h109 $h110 $h111 $h112 $h113 $h114 $h115 $h116 $h117 $h118 $h119 $h120 $h121 $h122 $h123 $h124 $h125 $h126 $h127 $h128 $h129 $h130 $h131 $h132 $h133 $h134 $h135 $h136 $h137 $h138 $h139 $h140 $h141 $h142 $h143 $h144 $h145 $h146 $h147 $h148 $h149 $h150 $h151 $h152 $h153 $h154 $h155 $h156 $h157 $h158 $h159 $h160 $h161 $h162 $h163 $h163 (local.get $op))
    ) (global.set $uop_hist_0 (call $uop_hist_inc (global.get $uop_hist_0))) (return)
    ) (global.set $uop_hist_1 (call $uop_hist_inc (global.get $uop_hist_1))) (return)
    ) (global.set $uop_hist_2 (call $uop_hist_inc (global.get $uop_hist_2))) (return)
    ) (global.set $uop_hist_3 (call $uop_hist_inc (global.get $uop_hist_3))) (return)
    ) (global.set $uop_hist_4 (call $uop_hist_inc (global.get $uop_hist_4))) (return)
    ) (global.set $uop_hist_5 (call $uop_hist_inc (global.get $uop_hist_5))) (return)
    ) (global.set $uop_hist_6 (call $uop_hist_inc (global.get $uop_hist_6))) (return)
    ) (global.set $uop_hist_7 (call $uop_hist_inc (global.get $uop_hist_7))) (return)
    ) (global.set $uop_hist_8 (call $uop_hist_inc (global.get $uop_hist_8))) (return)
    ) (global.set $uop_hist_9 (call $uop_hist_inc (global.get $uop_hist_9))) (return)
    ) (global.set $uop_hist_10 (call $uop_hist_inc (global.get $uop_hist_10))) (return)
    ) (global.set $uop_hist_11 (call $uop_hist_inc (global.get $uop_hist_11))) (return)
    ) (global.set $uop_hist_12 (call $uop_hist_inc (global.get $uop_hist_12))) (return)
    ) (global.set $uop_hist_13 (call $uop_hist_inc (global.get $uop_hist_13))) (return)
    ) (global.set $uop_hist_14 (call $uop_hist_inc (global.get $uop_hist_14))) (return)
    ) (global.set $uop_hist_15 (call $uop_hist_inc (global.get $uop_hist_15))) (return)
    ) (global.set $uop_hist_16 (call $uop_hist_inc (global.get $uop_hist_16))) (return)
    ) (global.set $uop_hist_17 (call $uop_hist_inc (global.get $uop_hist_17))) (return)
    ) (global.set $uop_hist_18 (call $uop_hist_inc (global.get $uop_hist_18))) (return)
    ) (global.set $uop_hist_19 (call $uop_hist_inc (global.get $uop_hist_19))) (return)
    ) (global.set $uop_hist_20 (call $uop_hist_inc (global.get $uop_hist_20))) (return)
    ) (global.set $uop_hist_21 (call $uop_hist_inc (global.get $uop_hist_21))) (return)
    ) (global.set $uop_hist_22 (call $uop_hist_inc (global.get $uop_hist_22))) (return)
    ) (global.set $uop_hist_23 (call $uop_hist_inc (global.get $uop_hist_23))) (return)
    ) (global.set $uop_hist_24 (call $uop_hist_inc (global.get $uop_hist_24))) (return)
    ) (global.set $uop_hist_25 (call $uop_hist_inc (global.get $uop_hist_25))) (return)
    ) (global.set $uop_hist_26 (call $uop_hist_inc (global.get $uop_hist_26))) (return)
    ) (global.set $uop_hist_27 (call $uop_hist_inc (global.get $uop_hist_27))) (return)
    ) (global.set $uop_hist_28 (call $uop_hist_inc (global.get $uop_hist_28))) (return)
    ) (global.set $uop_hist_29 (call $uop_hist_inc (global.get $uop_hist_29))) (return)
    ) (global.set $uop_hist_30 (call $uop_hist_inc (global.get $uop_hist_30))) (return)
    ) (global.set $uop_hist_31 (call $uop_hist_inc (global.get $uop_hist_31))) (return)
    ) (global.set $uop_hist_32 (call $uop_hist_inc (global.get $uop_hist_32))) (return)
    ) (global.set $uop_hist_33 (call $uop_hist_inc (global.get $uop_hist_33))) (return)
    ) (global.set $uop_hist_34 (call $uop_hist_inc (global.get $uop_hist_34))) (return)
    ) (global.set $uop_hist_35 (call $uop_hist_inc (global.get $uop_hist_35))) (return)
    ) (global.set $uop_hist_36 (call $uop_hist_inc (global.get $uop_hist_36))) (return)
    ) (global.set $uop_hist_37 (call $uop_hist_inc (global.get $uop_hist_37))) (return)
    ) (global.set $uop_hist_38 (call $uop_hist_inc (global.get $uop_hist_38))) (return)
    ) (global.set $uop_hist_39 (call $uop_hist_inc (global.get $uop_hist_39))) (return)
    ) (global.set $uop_hist_40 (call $uop_hist_inc (global.get $uop_hist_40))) (return)
    ) (global.set $uop_hist_41 (call $uop_hist_inc (global.get $uop_hist_41))) (return)
    ) (global.set $uop_hist_42 (call $uop_hist_inc (global.get $uop_hist_42))) (return)
    ) (global.set $uop_hist_43 (call $uop_hist_inc (global.get $uop_hist_43))) (return)
    ) (global.set $uop_hist_44 (call $uop_hist_inc (global.get $uop_hist_44))) (return)
    ) (global.set $uop_hist_45 (call $uop_hist_inc (global.get $uop_hist_45))) (return)
    ) (global.set $uop_hist_46 (call $uop_hist_inc (global.get $uop_hist_46))) (return)
    ) (global.set $uop_hist_47 (call $uop_hist_inc (global.get $uop_hist_47))) (return)
    ) (global.set $uop_hist_48 (call $uop_hist_inc (global.get $uop_hist_48))) (return)
    ) (global.set $uop_hist_49 (call $uop_hist_inc (global.get $uop_hist_49))) (return)
    ) (global.set $uop_hist_50 (call $uop_hist_inc (global.get $uop_hist_50))) (return)
    ) (global.set $uop_hist_51 (call $uop_hist_inc (global.get $uop_hist_51))) (return)
    ) (global.set $uop_hist_52 (call $uop_hist_inc (global.get $uop_hist_52))) (return)
    ) (global.set $uop_hist_53 (call $uop_hist_inc (global.get $uop_hist_53))) (return)
    ) (global.set $uop_hist_54 (call $uop_hist_inc (global.get $uop_hist_54))) (return)
    ) (global.set $uop_hist_55 (call $uop_hist_inc (global.get $uop_hist_55))) (return)
    ) (global.set $uop_hist_56 (call $uop_hist_inc (global.get $uop_hist_56))) (return)
    ) (global.set $uop_hist_57 (call $uop_hist_inc (global.get $uop_hist_57))) (return)
    ) (global.set $uop_hist_58 (call $uop_hist_inc (global.get $uop_hist_58))) (return)
    ) (global.set $uop_hist_59 (call $uop_hist_inc (global.get $uop_hist_59))) (return)
    ) (global.set $uop_hist_60 (call $uop_hist_inc (global.get $uop_hist_60))) (return)
    ) (global.set $uop_hist_61 (call $uop_hist_inc (global.get $uop_hist_61))) (return)
    ) (global.set $uop_hist_62 (call $uop_hist_inc (global.get $uop_hist_62))) (return)
    ) (global.set $uop_hist_63 (call $uop_hist_inc (global.get $uop_hist_63))) (return)
    ) (global.set $uop_hist_64 (call $uop_hist_inc (global.get $uop_hist_64))) (return)
    ) (global.set $uop_hist_65 (call $uop_hist_inc (global.get $uop_hist_65))) (return)
    ) (global.set $uop_hist_66 (call $uop_hist_inc (global.get $uop_hist_66))) (return)
    ) (global.set $uop_hist_67 (call $uop_hist_inc (global.get $uop_hist_67))) (return)
    ) (global.set $uop_hist_68 (call $uop_hist_inc (global.get $uop_hist_68))) (return)
    ) (global.set $uop_hist_69 (call $uop_hist_inc (global.get $uop_hist_69))) (return)
    ) (global.set $uop_hist_70 (call $uop_hist_inc (global.get $uop_hist_70))) (return)
    ) (global.set $uop_hist_71 (call $uop_hist_inc (global.get $uop_hist_71))) (return)
    ) (global.set $uop_hist_72 (call $uop_hist_inc (global.get $uop_hist_72))) (return)
    ) (global.set $uop_hist_73 (call $uop_hist_inc (global.get $uop_hist_73))) (return)
    ) (global.set $uop_hist_74 (call $uop_hist_inc (global.get $uop_hist_74))) (return)
    ) (global.set $uop_hist_75 (call $uop_hist_inc (global.get $uop_hist_75))) (return)
    ) (global.set $uop_hist_76 (call $uop_hist_inc (global.get $uop_hist_76))) (return)
    ) (global.set $uop_hist_77 (call $uop_hist_inc (global.get $uop_hist_77))) (return)
    ) (global.set $uop_hist_78 (call $uop_hist_inc (global.get $uop_hist_78))) (return)
    ) (global.set $uop_hist_79 (call $uop_hist_inc (global.get $uop_hist_79))) (return)
    ) (global.set $uop_hist_80 (call $uop_hist_inc (global.get $uop_hist_80))) (return)
    ) (global.set $uop_hist_81 (call $uop_hist_inc (global.get $uop_hist_81))) (return)
    ) (global.set $uop_hist_82 (call $uop_hist_inc (global.get $uop_hist_82))) (return)
    ) (global.set $uop_hist_83 (call $uop_hist_inc (global.get $uop_hist_83))) (return)
    ) (global.set $uop_hist_84 (call $uop_hist_inc (global.get $uop_hist_84))) (return)
    ) (global.set $uop_hist_85 (call $uop_hist_inc (global.get $uop_hist_85))) (return)
    ) (global.set $uop_hist_86 (call $uop_hist_inc (global.get $uop_hist_86))) (return)
    ) (global.set $uop_hist_87 (call $uop_hist_inc (global.get $uop_hist_87))) (return)
    ) (global.set $uop_hist_88 (call $uop_hist_inc (global.get $uop_hist_88))) (return)
    ) (global.set $uop_hist_89 (call $uop_hist_inc (global.get $uop_hist_89))) (return)
    ) (global.set $uop_hist_90 (call $uop_hist_inc (global.get $uop_hist_90))) (return)
    ) (global.set $uop_hist_91 (call $uop_hist_inc (global.get $uop_hist_91))) (return)
    ) (global.set $uop_hist_92 (call $uop_hist_inc (global.get $uop_hist_92))) (return)
    ) (global.set $uop_hist_93 (call $uop_hist_inc (global.get $uop_hist_93))) (return)
    ) (global.set $uop_hist_94 (call $uop_hist_inc (global.get $uop_hist_94))) (return)
    ) (global.set $uop_hist_95 (call $uop_hist_inc (global.get $uop_hist_95))) (return)
    ) (global.set $uop_hist_96 (call $uop_hist_inc (global.get $uop_hist_96))) (return)
    ) (global.set $uop_hist_97 (call $uop_hist_inc (global.get $uop_hist_97))) (return)
    ) (global.set $uop_hist_98 (call $uop_hist_inc (global.get $uop_hist_98))) (return)
    ) (global.set $uop_hist_99 (call $uop_hist_inc (global.get $uop_hist_99))) (return)
    ) (global.set $uop_hist_100 (call $uop_hist_inc (global.get $uop_hist_100))) (return)
    ) (global.set $uop_hist_101 (call $uop_hist_inc (global.get $uop_hist_101))) (return)
    ) (global.set $uop_hist_102 (call $uop_hist_inc (global.get $uop_hist_102))) (return)
    ) (global.set $uop_hist_103 (call $uop_hist_inc (global.get $uop_hist_103))) (return)
    ) (global.set $uop_hist_104 (call $uop_hist_inc (global.get $uop_hist_104))) (return)
    ) (global.set $uop_hist_105 (call $uop_hist_inc (global.get $uop_hist_105))) (return)
    ) (global.set $uop_hist_106 (call $uop_hist_inc (global.get $uop_hist_106))) (return)
    ) (global.set $uop_hist_107 (call $uop_hist_inc (global.get $uop_hist_107))) (return)
    ) (global.set $uop_hist_108 (call $uop_hist_inc (global.get $uop_hist_108))) (return)
    ) (global.set $uop_hist_109 (call $uop_hist_inc (global.get $uop_hist_109))) (return)
    ) (global.set $uop_hist_110 (call $uop_hist_inc (global.get $uop_hist_110))) (return)
    ) (global.set $uop_hist_111 (call $uop_hist_inc (global.get $uop_hist_111))) (return)
    ) (global.set $uop_hist_112 (call $uop_hist_inc (global.get $uop_hist_112))) (return)
    ) (global.set $uop_hist_113 (call $uop_hist_inc (global.get $uop_hist_113))) (return)
    ) (global.set $uop_hist_114 (call $uop_hist_inc (global.get $uop_hist_114))) (return)
    ) (global.set $uop_hist_115 (call $uop_hist_inc (global.get $uop_hist_115))) (return)
    ) (global.set $uop_hist_116 (call $uop_hist_inc (global.get $uop_hist_116))) (return)
    ) (global.set $uop_hist_117 (call $uop_hist_inc (global.get $uop_hist_117))) (return)
    ) (global.set $uop_hist_118 (call $uop_hist_inc (global.get $uop_hist_118))) (return)
    ) (global.set $uop_hist_119 (call $uop_hist_inc (global.get $uop_hist_119))) (return)
    ) (global.set $uop_hist_120 (call $uop_hist_inc (global.get $uop_hist_120))) (return)
    ) (global.set $uop_hist_121 (call $uop_hist_inc (global.get $uop_hist_121))) (return)
    ) (global.set $uop_hist_122 (call $uop_hist_inc (global.get $uop_hist_122))) (return)
    ) (global.set $uop_hist_123 (call $uop_hist_inc (global.get $uop_hist_123))) (return)
    ) (global.set $uop_hist_124 (call $uop_hist_inc (global.get $uop_hist_124))) (return)
    ) (global.set $uop_hist_125 (call $uop_hist_inc (global.get $uop_hist_125))) (return)
    ) (global.set $uop_hist_126 (call $uop_hist_inc (global.get $uop_hist_126))) (return)
    ) (global.set $uop_hist_127 (call $uop_hist_inc (global.get $uop_hist_127))) (return)
    ) (global.set $uop_hist_128 (call $uop_hist_inc (global.get $uop_hist_128))) (return)
    ) (global.set $uop_hist_129 (call $uop_hist_inc (global.get $uop_hist_129))) (return)
    ) (global.set $uop_hist_130 (call $uop_hist_inc (global.get $uop_hist_130))) (return)
    ) (global.set $uop_hist_131 (call $uop_hist_inc (global.get $uop_hist_131))) (return)
    ) (global.set $uop_hist_132 (call $uop_hist_inc (global.get $uop_hist_132))) (return)
    ) (global.set $uop_hist_133 (call $uop_hist_inc (global.get $uop_hist_133))) (return)
    ) (global.set $uop_hist_134 (call $uop_hist_inc (global.get $uop_hist_134))) (return)
    ) (global.set $uop_hist_135 (call $uop_hist_inc (global.get $uop_hist_135))) (return)
    ) (global.set $uop_hist_136 (call $uop_hist_inc (global.get $uop_hist_136))) (return)
    ) (global.set $uop_hist_137 (call $uop_hist_inc (global.get $uop_hist_137))) (return)
    ) (global.set $uop_hist_138 (call $uop_hist_inc (global.get $uop_hist_138))) (return)
    ) (global.set $uop_hist_139 (call $uop_hist_inc (global.get $uop_hist_139))) (return)
    ) (global.set $uop_hist_140 (call $uop_hist_inc (global.get $uop_hist_140))) (return)
    ) (global.set $uop_hist_141 (call $uop_hist_inc (global.get $uop_hist_141))) (return)
    ) (global.set $uop_hist_142 (call $uop_hist_inc (global.get $uop_hist_142))) (return)
    ) (global.set $uop_hist_143 (call $uop_hist_inc (global.get $uop_hist_143))) (return)
    ) (global.set $uop_hist_144 (call $uop_hist_inc (global.get $uop_hist_144))) (return)
    ) (global.set $uop_hist_145 (call $uop_hist_inc (global.get $uop_hist_145))) (return)
    ) (global.set $uop_hist_146 (call $uop_hist_inc (global.get $uop_hist_146))) (return)
    ) (global.set $uop_hist_147 (call $uop_hist_inc (global.get $uop_hist_147))) (return)
    ) (global.set $uop_hist_148 (call $uop_hist_inc (global.get $uop_hist_148))) (return)
    ) (global.set $uop_hist_149 (call $uop_hist_inc (global.get $uop_hist_149))) (return)
    ) (global.set $uop_hist_150 (call $uop_hist_inc (global.get $uop_hist_150))) (return)
    ) (global.set $uop_hist_151 (call $uop_hist_inc (global.get $uop_hist_151))) (return)
    ) (global.set $uop_hist_152 (call $uop_hist_inc (global.get $uop_hist_152))) (return)
    ) (global.set $uop_hist_153 (call $uop_hist_inc (global.get $uop_hist_153))) (return)
    ) (global.set $uop_hist_154 (call $uop_hist_inc (global.get $uop_hist_154))) (return)
    ) (global.set $uop_hist_155 (call $uop_hist_inc (global.get $uop_hist_155))) (return)
    ) (global.set $uop_hist_156 (call $uop_hist_inc (global.get $uop_hist_156))) (return)
    ) (global.set $uop_hist_157 (call $uop_hist_inc (global.get $uop_hist_157))) (return)
    ) (global.set $uop_hist_158 (call $uop_hist_inc (global.get $uop_hist_158))) (return)
    ) (global.set $uop_hist_159 (call $uop_hist_inc (global.get $uop_hist_159))) (return)
    ) (global.set $uop_hist_160 (call $uop_hist_inc (global.get $uop_hist_160))) (return)
    ) (global.set $uop_hist_161 (call $uop_hist_inc (global.get $uop_hist_161))) (return)
    ) (global.set $uop_hist_162 (call $uop_hist_inc (global.get $uop_hist_162))) (return)
    ) (global.set $uop_hist_163 (call $uop_hist_inc (global.get $uop_hist_163))) (return)
  )
  (func (export "uop_hist_count") (param $op i32) (result i64)
    (block $h163
    (block $h162
    (block $h161
    (block $h160
    (block $h159
    (block $h158
    (block $h157
    (block $h156
    (block $h155
    (block $h154
    (block $h153
    (block $h152
    (block $h151
    (block $h150
    (block $h149
    (block $h148
    (block $h147
    (block $h146
    (block $h145
    (block $h144
    (block $h143
    (block $h142
    (block $h141
    (block $h140
    (block $h139
    (block $h138
    (block $h137
    (block $h136
    (block $h135
    (block $h134
    (block $h133
    (block $h132
    (block $h131
    (block $h130
    (block $h129
    (block $h128
    (block $h127
    (block $h126
    (block $h125
    (block $h124
    (block $h123
    (block $h122
    (block $h121
    (block $h120
    (block $h119
    (block $h118
    (block $h117
    (block $h116
    (block $h115
    (block $h114
    (block $h113
    (block $h112
    (block $h111
    (block $h110
    (block $h109
    (block $h108
    (block $h107
    (block $h106
    (block $h105
    (block $h104
    (block $h103
    (block $h102
    (block $h101
    (block $h100
    (block $h99
    (block $h98
    (block $h97
    (block $h96
    (block $h95
    (block $h94
    (block $h93
    (block $h92
    (block $h91
    (block $h90
    (block $h89
    (block $h88
    (block $h87
    (block $h86
    (block $h85
    (block $h84
    (block $h83
    (block $h82
    (block $h81
    (block $h80
    (block $h79
    (block $h78
    (block $h77
    (block $h76
    (block $h75
    (block $h74
    (block $h73
    (block $h72
    (block $h71
    (block $h70
    (block $h69
    (block $h68
    (block $h67
    (block $h66
    (block $h65
    (block $h64
    (block $h63
    (block $h62
    (block $h61
    (block $h60
    (block $h59
    (block $h58
    (block $h57
    (block $h56
    (block $h55
    (block $h54
    (block $h53
    (block $h52
    (block $h51
    (block $h50
    (block $h49
    (block $h48
    (block $h47
    (block $h46
    (block $h45
    (block $h44
    (block $h43
    (block $h42
    (block $h41
    (block $h40
    (block $h39
    (block $h38
    (block $h37
    (block $h36
    (block $h35
    (block $h34
    (block $h33
    (block $h32
    (block $h31
    (block $h30
    (block $h29
    (block $h28
    (block $h27
    (block $h26
    (block $h25
    (block $h24
    (block $h23
    (block $h22
    (block $h21
    (block $h20
    (block $h19
    (block $h18
    (block $h17
    (block $h16
    (block $h15
    (block $h14
    (block $h13
    (block $h12
    (block $h11
    (block $h10
    (block $h9
    (block $h8
    (block $h7
    (block $h6
    (block $h5
    (block $h4
    (block $h3
    (block $h2
    (block $h1
    (block $h0
      (br_table $h0 $h1 $h2 $h3 $h4 $h5 $h6 $h7 $h8 $h9 $h10 $h11 $h12 $h13 $h14 $h15 $h16 $h17 $h18 $h19 $h20 $h21 $h22 $h23 $h24 $h25 $h26 $h27 $h28 $h29 $h30 $h31 $h32 $h33 $h34 $h35 $h36 $h37 $h38 $h39 $h40 $h41 $h42 $h43 $h44 $h45 $h46 $h47 $h48 $h49 $h50 $h51 $h52 $h53 $h54 $h55 $h56 $h57 $h58 $h59 $h60 $h61 $h62 $h63 $h64 $h65 $h66 $h67 $h68 $h69 $h70 $h71 $h72 $h73 $h74 $h75 $h76 $h77 $h78 $h79 $h80 $h81 $h82 $h83 $h84 $h85 $h86 $h87 $h88 $h89 $h90 $h91 $h92 $h93 $h94 $h95 $h96 $h97 $h98 $h99 $h100 $h101 $h102 $h103 $h104 $h105 $h106 $h107 $h108 $h109 $h110 $h111 $h112 $h113 $h114 $h115 $h116 $h117 $h118 $h119 $h120 $h121 $h122 $h123 $h124 $h125 $h126 $h127 $h128 $h129 $h130 $h131 $h132 $h133 $h134 $h135 $h136 $h137 $h138 $h139 $h140 $h141 $h142 $h143 $h144 $h145 $h146 $h147 $h148 $h149 $h150 $h151 $h152 $h153 $h154 $h155 $h156 $h157 $h158 $h159 $h160 $h161 $h162 $h163 $h163 (local.get $op))
    ) (return (global.get $uop_hist_0))
    ) (return (global.get $uop_hist_1))
    ) (return (global.get $uop_hist_2))
    ) (return (global.get $uop_hist_3))
    ) (return (global.get $uop_hist_4))
    ) (return (global.get $uop_hist_5))
    ) (return (global.get $uop_hist_6))
    ) (return (global.get $uop_hist_7))
    ) (return (global.get $uop_hist_8))
    ) (return (global.get $uop_hist_9))
    ) (return (global.get $uop_hist_10))
    ) (return (global.get $uop_hist_11))
    ) (return (global.get $uop_hist_12))
    ) (return (global.get $uop_hist_13))
    ) (return (global.get $uop_hist_14))
    ) (return (global.get $uop_hist_15))
    ) (return (global.get $uop_hist_16))
    ) (return (global.get $uop_hist_17))
    ) (return (global.get $uop_hist_18))
    ) (return (global.get $uop_hist_19))
    ) (return (global.get $uop_hist_20))
    ) (return (global.get $uop_hist_21))
    ) (return (global.get $uop_hist_22))
    ) (return (global.get $uop_hist_23))
    ) (return (global.get $uop_hist_24))
    ) (return (global.get $uop_hist_25))
    ) (return (global.get $uop_hist_26))
    ) (return (global.get $uop_hist_27))
    ) (return (global.get $uop_hist_28))
    ) (return (global.get $uop_hist_29))
    ) (return (global.get $uop_hist_30))
    ) (return (global.get $uop_hist_31))
    ) (return (global.get $uop_hist_32))
    ) (return (global.get $uop_hist_33))
    ) (return (global.get $uop_hist_34))
    ) (return (global.get $uop_hist_35))
    ) (return (global.get $uop_hist_36))
    ) (return (global.get $uop_hist_37))
    ) (return (global.get $uop_hist_38))
    ) (return (global.get $uop_hist_39))
    ) (return (global.get $uop_hist_40))
    ) (return (global.get $uop_hist_41))
    ) (return (global.get $uop_hist_42))
    ) (return (global.get $uop_hist_43))
    ) (return (global.get $uop_hist_44))
    ) (return (global.get $uop_hist_45))
    ) (return (global.get $uop_hist_46))
    ) (return (global.get $uop_hist_47))
    ) (return (global.get $uop_hist_48))
    ) (return (global.get $uop_hist_49))
    ) (return (global.get $uop_hist_50))
    ) (return (global.get $uop_hist_51))
    ) (return (global.get $uop_hist_52))
    ) (return (global.get $uop_hist_53))
    ) (return (global.get $uop_hist_54))
    ) (return (global.get $uop_hist_55))
    ) (return (global.get $uop_hist_56))
    ) (return (global.get $uop_hist_57))
    ) (return (global.get $uop_hist_58))
    ) (return (global.get $uop_hist_59))
    ) (return (global.get $uop_hist_60))
    ) (return (global.get $uop_hist_61))
    ) (return (global.get $uop_hist_62))
    ) (return (global.get $uop_hist_63))
    ) (return (global.get $uop_hist_64))
    ) (return (global.get $uop_hist_65))
    ) (return (global.get $uop_hist_66))
    ) (return (global.get $uop_hist_67))
    ) (return (global.get $uop_hist_68))
    ) (return (global.get $uop_hist_69))
    ) (return (global.get $uop_hist_70))
    ) (return (global.get $uop_hist_71))
    ) (return (global.get $uop_hist_72))
    ) (return (global.get $uop_hist_73))
    ) (return (global.get $uop_hist_74))
    ) (return (global.get $uop_hist_75))
    ) (return (global.get $uop_hist_76))
    ) (return (global.get $uop_hist_77))
    ) (return (global.get $uop_hist_78))
    ) (return (global.get $uop_hist_79))
    ) (return (global.get $uop_hist_80))
    ) (return (global.get $uop_hist_81))
    ) (return (global.get $uop_hist_82))
    ) (return (global.get $uop_hist_83))
    ) (return (global.get $uop_hist_84))
    ) (return (global.get $uop_hist_85))
    ) (return (global.get $uop_hist_86))
    ) (return (global.get $uop_hist_87))
    ) (return (global.get $uop_hist_88))
    ) (return (global.get $uop_hist_89))
    ) (return (global.get $uop_hist_90))
    ) (return (global.get $uop_hist_91))
    ) (return (global.get $uop_hist_92))
    ) (return (global.get $uop_hist_93))
    ) (return (global.get $uop_hist_94))
    ) (return (global.get $uop_hist_95))
    ) (return (global.get $uop_hist_96))
    ) (return (global.get $uop_hist_97))
    ) (return (global.get $uop_hist_98))
    ) (return (global.get $uop_hist_99))
    ) (return (global.get $uop_hist_100))
    ) (return (global.get $uop_hist_101))
    ) (return (global.get $uop_hist_102))
    ) (return (global.get $uop_hist_103))
    ) (return (global.get $uop_hist_104))
    ) (return (global.get $uop_hist_105))
    ) (return (global.get $uop_hist_106))
    ) (return (global.get $uop_hist_107))
    ) (return (global.get $uop_hist_108))
    ) (return (global.get $uop_hist_109))
    ) (return (global.get $uop_hist_110))
    ) (return (global.get $uop_hist_111))
    ) (return (global.get $uop_hist_112))
    ) (return (global.get $uop_hist_113))
    ) (return (global.get $uop_hist_114))
    ) (return (global.get $uop_hist_115))
    ) (return (global.get $uop_hist_116))
    ) (return (global.get $uop_hist_117))
    ) (return (global.get $uop_hist_118))
    ) (return (global.get $uop_hist_119))
    ) (return (global.get $uop_hist_120))
    ) (return (global.get $uop_hist_121))
    ) (return (global.get $uop_hist_122))
    ) (return (global.get $uop_hist_123))
    ) (return (global.get $uop_hist_124))
    ) (return (global.get $uop_hist_125))
    ) (return (global.get $uop_hist_126))
    ) (return (global.get $uop_hist_127))
    ) (return (global.get $uop_hist_128))
    ) (return (global.get $uop_hist_129))
    ) (return (global.get $uop_hist_130))
    ) (return (global.get $uop_hist_131))
    ) (return (global.get $uop_hist_132))
    ) (return (global.get $uop_hist_133))
    ) (return (global.get $uop_hist_134))
    ) (return (global.get $uop_hist_135))
    ) (return (global.get $uop_hist_136))
    ) (return (global.get $uop_hist_137))
    ) (return (global.get $uop_hist_138))
    ) (return (global.get $uop_hist_139))
    ) (return (global.get $uop_hist_140))
    ) (return (global.get $uop_hist_141))
    ) (return (global.get $uop_hist_142))
    ) (return (global.get $uop_hist_143))
    ) (return (global.get $uop_hist_144))
    ) (return (global.get $uop_hist_145))
    ) (return (global.get $uop_hist_146))
    ) (return (global.get $uop_hist_147))
    ) (return (global.get $uop_hist_148))
    ) (return (global.get $uop_hist_149))
    ) (return (global.get $uop_hist_150))
    ) (return (global.get $uop_hist_151))
    ) (return (global.get $uop_hist_152))
    ) (return (global.get $uop_hist_153))
    ) (return (global.get $uop_hist_154))
    ) (return (global.get $uop_hist_155))
    ) (return (global.get $uop_hist_156))
    ) (return (global.get $uop_hist_157))
    ) (return (global.get $uop_hist_158))
    ) (return (global.get $uop_hist_159))
    ) (return (global.get $uop_hist_160))
    ) (return (global.get $uop_hist_161))
    ) (return (global.get $uop_hist_162))
    ) (return (global.get $uop_hist_163))
    (unreachable))
  (func (export "uop_hist_stat") (param $k i32) (result i64)
    (if (i32.eqz (local.get $k)) (then (return (global.get $uop_hist_total))))
    (if (i32.eq (local.get $k) (i32.const 1)) (then (return (global.get $uop_hist_blocks))))
    (global.get $uop_hist_enters))

  ;; 82 COPY (REP MOVS). $COPY moves $bw bytes $sw -> $dw once every check
  ;; has passed and before any state is written, so a $COPY that leaves
  ;; through $svc leaves the op untouched for the full arm to redo.
  (defmacro (uop-arm-82)
    (uop-arm-82-with (memory.copy (local.get $dw) (local.get $sw) (local.get $bw))))
  ;; $uop_fast's COPY: call-free. memory.copy is an instance call, and one
  ;; call site in $uop_fast spills its loop state at every dispatch, so a
  ;; copy up to 1 KB is done in place, 16 bytes at a time with a byte tail
  ;; (the ranges are disjoint, checked above, so a forward walk is exactly
  ;; memory.copy); a bigger one goes to $svc and $uop_run runs uop-arm-82.
  ;; Moorhuhn issues ~16.7k COPYs per game step, nearly all small: sending
  ;; every one through $uop_run cost ~2.4 M native insns per step (x86-64).
  (defmacro (uop-arm-82-inline)
    (uop-arm-82-with
      (block $cpd
        (br_if $svc (i32.gt_u (local.get $bw) (i32.const 1024)))
        (local.set $cp (i32.const 0))
        (block $c16 (loop $l16
          (br_if $c16 (i32.gt_u (i32.add (local.get $cp) (i32.const 16)) (local.get $bw)))
          (v128.store (i32.add (local.get $dw) (local.get $cp))
            (v128.load (i32.add (local.get $sw) (local.get $cp))))
          (local.set $cp (i32.add (local.get $cp) (i32.const 16)))
          (br $l16)))
        (loop $l1
          (br_if $cpd (i32.ge_u (local.get $cp) (local.get $bw)))
          (i32.store8 (i32.add (local.get $dw) (local.get $cp))
            (i32.load8_u (i32.add (local.get $sw) (local.get $cp))))
          (local.set $cp (i32.add (local.get $cp) (i32.const 1)))
          (br $l1)))))
  (defmacro (uop-arm-82-with $COPY)
        (local.set $n (i32.load (i32.load offset=12 (local.get $pc))))
        (if (i32.eqz (local.get $n))
          (then (local.set $pc (i32.add (local.get $pc) (i32.const 32))) (br $L)))
        (br_if $svc (i32.gt_u (local.get $n) (i32.const 0x100000)))
        (local.set $v (i32.load offset=16 (local.get $pc)))
        (local.set $bw (i32.mul (local.get $n) (local.get $v)))
        (local.set $v (select (i32.sub (local.get $bw) (local.get $v)) (i32.const 0) (global.get $df)))
        (local.set $ga (i32.sub (i32.load (i32.load offset=4 (local.get $pc))) (local.get $v)))
        (local.set $w (i32.load offset=20 (local.get $pc)))
        (br_if $svc (i32.or (i32.gt_u (local.get $bw) (i32.load offset=4 (local.get $w)))
                            (i32.gt_u (i32.sub (local.get $ga) (i32.load (local.get $w)))
                                      (i32.sub (i32.load offset=4 (local.get $w)) (local.get $bw)))))
        (local.set $dw (i32.add (local.get $ga) (i32.load offset=8 (local.get $w))))
        (local.set $ga (i32.sub (i32.load (i32.load offset=8 (local.get $pc))) (local.get $v)))
        (local.set $w (i32.load offset=24 (local.get $pc)))
        (br_if $svc (i32.or (i32.gt_u (local.get $bw) (i32.load offset=4 (local.get $w)))
                            (i32.gt_u (i32.sub (local.get $ga) (i32.load (local.get $w)))
                                      (i32.sub (i32.load offset=4 (local.get $w)) (local.get $bw)))))
        (local.set $sw (i32.add (local.get $ga) (i32.load offset=8 (local.get $w))))
        (br_if $svc (i32.and (i32.lt_u (local.get $dw) (i32.add (local.get $sw) (local.get $bw)))
                             (i32.lt_u (local.get $sw) (i32.add (local.get $dw) (local.get $bw)))))
        $COPY
        (local.set $v (select (i32.sub (i32.const 0) (local.get $bw)) (local.get $bw) (global.get $df)))
        (i32.store (i32.load offset=4 (local.get $pc))
          (i32.add (i32.load (i32.load offset=4 (local.get $pc))) (local.get $v)))
        (i32.store (i32.load offset=8 (local.get $pc))
          (i32.add (i32.load (i32.load offset=8 (local.get $pc))) (local.get $v)))
        (i32.store (i32.load offset=12 (local.get $pc)) (i32.const 0))
        (local.set $pc (i32.add (local.get $pc) (i32.const 32))) (br $L)
  )
  (defmacro (uop-arm-83)
        (local.set $n (i32.load (i32.load offset=12 (local.get $pc))))
        (if (i32.eqz (local.get $n))
          (then (local.set $pc (i32.add (local.get $pc) (i32.const 28))) (br $L)))
        (br_if $svc (i32.gt_u (local.get $n) (i32.const 0x100000)))
        (local.set $v (i32.load offset=16 (local.get $pc)))
        (local.set $bw (i32.mul (local.get $n) (local.get $v)))
        (local.set $ga (i32.sub (i32.load (i32.load offset=4 (local.get $pc)))
          (select (i32.sub (local.get $bw) (local.get $v)) (i32.const 0) (global.get $df))))
        (local.set $w (i32.load offset=20 (local.get $pc)))
        (br_if $svc (i32.or (i32.gt_u (local.get $bw) (i32.load offset=4 (local.get $w)))
                            (i32.gt_u (i32.sub (local.get $ga) (i32.load (local.get $w)))
                                      (i32.sub (i32.load offset=4 (local.get $w)) (local.get $bw)))))
        (local.set $dw (i32.add (local.get $ga) (i32.load offset=8 (local.get $w))))
        (if (i32.eq (local.get $v) (i32.const 8))
          (then (local.set $x (i64.load (i32.load offset=8 (local.get $pc))))
                (local.set $y (i64.const -1)))
          (else (local.set $x (i64.extend_i32_u (i32.load (i32.load offset=8 (local.get $pc)))))
                (local.set $y (i64.sub (i64.shl (i64.const 1)
                                                (i64.extend_i32_u (i32.shl (local.get $v) (i32.const 3))))
                                       (i64.const 1)))))
        (local.set $x (i64.and (local.get $x) (local.get $y)))
        (local.set $q (i64.and (local.get $x) (i64.const 0xFF)))
        (if (i64.eq (local.get $x)
                    (i64.and (i64.mul (local.get $q) (i64.const 0x0101010101010101)) (local.get $y)))
          (then (memory.fill (local.get $dw) (i32.wrap_i64 (local.get $q)) (local.get $bw)))
          (else
            (if (i32.eq (local.get $v) (i32.const 8))
              (then (i64.store (local.get $dw) (local.get $x)))
              (else (if (i32.eq (local.get $v) (i32.const 4))
                (then (i32.store (local.get $dw) (i32.wrap_i64 (local.get $x))))
                (else (i32.store16 (local.get $dw) (i32.wrap_i64 (local.get $x)))))))
            ;; $ga: bytes written so far; $sw: this copy's length
            (local.set $ga (local.get $v))
            (block $fd (loop $fl
              (br_if $fd (i32.ge_u (local.get $ga) (local.get $bw)))
              (local.set $sw (select (local.get $ga) (i32.sub (local.get $bw) (local.get $ga))
                                     (i32.le_u (local.get $ga) (i32.sub (local.get $bw) (local.get $ga)))))
              (memory.copy (i32.add (local.get $dw) (local.get $ga)) (local.get $dw) (local.get $sw))
              (local.set $ga (i32.add (local.get $ga) (local.get $sw)))
              (br $fl)))))
        (i32.store (i32.load offset=4 (local.get $pc))
          (i32.add (i32.load (i32.load offset=4 (local.get $pc)))
                   (select (i32.sub (i32.const 0) (local.get $bw)) (local.get $bw) (global.get $df))))
        (i32.store (i32.load offset=12 (local.get $pc)) (i32.const 0))
        (local.set $pc (i32.add (local.get $pc) (i32.const 28))) (br $L)
  )
  (defmacro (uop-arm-85)
        (local.set $n (i32.load offset=12 (local.get $pc)))
        (local.set $bw (i32.shl (local.get $n) (i32.const 2)))
        (local.set $ga (i32.load (i32.load offset=4 (local.get $pc))))
        (local.set $w (i32.load offset=20 (local.get $pc)))
        (br_if $svc (i32.or (i32.gt_u (local.get $bw) (i32.load offset=4 (local.get $w)))
                            (i32.gt_u (i32.sub (local.get $ga) (i32.load (local.get $w)))
                                      (i32.sub (i32.load offset=4 (local.get $w)) (local.get $bw)))))
        (local.set $dw (i32.add (local.get $ga) (i32.load offset=8 (local.get $w))))
        (local.set $ga (i32.load (i32.load offset=8 (local.get $pc))))
        (local.set $w (i32.load offset=24 (local.get $pc)))
        (br_if $svc (i32.or (i32.gt_u (local.get $bw) (i32.load offset=4 (local.get $w)))
                            (i32.gt_u (i32.sub (local.get $ga) (i32.load (local.get $w)))
                                      (i32.sub (i32.load offset=4 (local.get $w)) (local.get $bw)))))
        (local.set $sw (i32.add (local.get $ga) (i32.load offset=8 (local.get $w))))
        (br_if $svc (i32.and (i32.lt_u (local.get $dw) (i32.add (local.get $sw) (local.get $bw)))
                             (i32.lt_u (local.get $sw) (i32.add (local.get $dw) (local.get $bw)))))
        (memory.copy (local.get $dw) (local.get $sw) (local.get $bw))
        (i32.store (i32.load offset=16 (local.get $pc))
          (i32.load (i32.sub (i32.add (local.get $dw) (local.get $bw)) (i32.const 4))))
        (local.set $pc (i32.add (local.get $pc) (i32.const 32))) (br $L)
  )
  (defmacro (uop-arm-108)
        (call $uop_sse_rr (i32.load offset=4 (local.get $pc)) (i32.load offset=8 (local.get $pc)))
        (local.set $pc (i32.add (local.get $pc) (i32.const 12))) (br $L)
  )
  (defmacro (uop-arm-109)
        (br_if $svc (ux-ea-miss (i32.shr_u (i32.load offset=4 (local.get $pc)) (i32.const 24)) (nop) (i32.load (local.get $w)) (i32.load offset=4 (local.get $w))))
        (call $uop_sse_mem (i32.load offset=4 (local.get $pc))
          (i32.shr_u (i32.load offset=16 (local.get $pc)) (i32.const 8)) (local.get $ga))
        (local.set $pc (i32.add (local.get $pc) (i32.const 32))) (br $L)
  )
  ;; The loop of $uop_fast, instantiated per engine shape (07d $uop_run picks
  ;; one): HOOK runs at the top of every dispatch, the A* are the arms that
  ;; call (or (br $svc) where $uop_run runs them instead). E0 / E63 / E113
  ;; are the EIP writes of EXIT, EXITB and EXITR, passed in so that every
  ;; function running the loop spells its guest-control writes itself
  ;; (tools/callback-ownership-census.js scans functions, not expansions).
  ;; Before the quantum's last transfer, publish state through the existing
  ;; transfer exit stub. Block-entry flag liveness and fusion stay unchanged.
  (defmacro (uop-transfer-stop)
    (i32.or (i32.le_s (local.get $budget) (i32.const 0))
      (i32.and (i32.ne (i32.and (global.get $uop_opt) (i32.const 0x10000000)) (i32.const 0))
               (i32.le_s (global.get $steps) (i32.const 1)))))
  (defmacro (uop-fast-loop $WREF $WLO $WSPAN $WDL $WINV $E0 $E63 $E113 $HOOK $A82 $A83 $A85 $A108 $A109)
    (loop $L
      $HOOK
      (block $svc
      (block $miss
      (block $c160 (block $c159 (block $c158 (block $c157 (block $c156 (block $c155 (block $c154 (block $c153 (block $c152
      (block $c149 (block $c146 (block $c145 (block $c144 (block $c143
      (block $n142 (block $n140 (block $n139 (block $n138 (block $n137 (block $n136 (block $n135 (block $n134 (block $n133 (block $n131 (block $n130 (block $n127 (block $n121 (block $n120
      (block $c119 (block $c118 (block $c117
      (block $c116 (block $c115 (block $c113 (block $c112 (block $c109 (block $c108
      (block $c107 (block $c106 (block $xar (block $c105 (block $c104 (block $c103 (block $c102
      (block $c101 (block $c100 (block $c99 (block $c98 (block $c97 (block $c96 (block $c95
      (block $c94 (block $c93 (block $xlo (block $c92 (block $c91
      (block $c86 (block $c85 (block $c84 (block $c83 (block $c82 (block $c81 (block $c78
      (block $c77 (block $c76 (block $mxcore (block $c75 (block $c74 (block $c73 (block $c72
      (block $c71 (block $c70 (block $c69 (block $c68
      (block $c67 (block $c66 (block $c65 (block $c64 (block $c63 (block $c62 (block $c61 (block $c60 (block $c59 (block $c58 (block $c57 (block $c56
      (block $c55 (block $c54 (block $c53 (block $c52 (block $c51 (block $c50
      (block $c49 (block $c48 (block $c47 (block $c46 (block $c45 (block $c44
      (block $c43 (block $c42 (block $c41 (block $c40 (block $c39 (block $c38
      (block $c37 (block $c36 (block $c35 (block $c34 (block $c33 (block $c32
      (block $c31 (block $c30 (block $c29 (block $c28 (block $c27 (block $c26 (block $c25
      (block $c24 (block $c23 (block $c22 (block $c21 (block $c20 (block $c19
      (block $c18 (block $c17 (block $c16 (block $c15 (block $c14 (block $c13
      (block $c12 (block $c11 (block $c10 (block $c9 (block $c8 (block $c7
      (block $c6 (block $c5 (block $c4 (block $c3 (block $c2 (block $c1 (block $c0
        (br_table $c0 $c1 $c2 $c3 $c4 $c5 $c6 $c7 $c8 $c9 $c10 $c11 $c12 $c13
                  $c14 $c15 $c16 $c17 $c18 $c19 $c20 $c21 $c22 $c23 $c24 $c25
                  $c26 $c27 $c28 $c29 $c30 $c31 $c32 $c33 $c34 $c35 $c36 $c37
                  $c38 $c39 $c40 $c41 $c42 $c43 $c44 $c45 $c46 $c47 $c48 $c49
                  $c50 $c51 $c52 $c53 $c54 $c55 $c56 $c57 $c58 $c59 $c60 $c61 $c62 $c63
                  $c64 $c65 $c66 $c67 $c68 $c69 $c70 $c71
                  $c72 $c73 $c74 $c75 $c76 $c77
                  $c78
                  ;; Pending CALL/RET observation services.
                  $svc $svc
                  $c81 $c82 $c83 $c84 $c85 $c86
                  $svc
                  ;; 88-90 X87M / X87MS / X87R: calls, $uop_run's $uop_x87
                  $svc $svc $svc
                  ;; 91-107 native x87, emitted only under --uop-opt 0x80000 X87N
                  ;; (102-104 register moves, guarded by ux-mv-bad;
                  ;; 106 XUN is never emitted)
                  $c91 $c92 $c93 $c94 $c95 $c96 $c97 $c98 $c99 $c100 $c101
                  $c102 $c103 $c104 $c105 $svc $c107
                  ;; 108 SSER, 109 SSEM / 110 SSEMS (one arm)
                  $c108 $c109 $c109
                  ;; 111 SAHFI: a service op ($uop_run's $uop_cold_op)
                  $svc
                  ;; 112 RETX (a service op only while a pending observer
                  ;; is armed), 113 EXITR
                  $c112 $c113
                  ;; 114 MXST32 (73's arm); 115 BSWAP; 116 ROTF; 117 PUSH32,
                  ;; 118 POP32 (--uop-opt 0x20000000 PPF); 119 XPMEM (native
                  ;; packed SSE memory forms)
                  $c73 $c115 $c116 $c117 $c118 $c119
                  ;; 120-142 native SSE (--uop-sse-native). The forms that
                  ;; need a call (122-126, 128, 129, 132, 141) are service
                  ;; ops: $uop_run's $uop_cold_op runs the same arm.
                  $n120 $n121 $svc $svc $svc $svc $svc $n127 $svc $svc $n130 $n131 $svc $n133 $n134 $n135 $n136 $n137 $n138 $n139 $n140 $svc $n142
                  ;; 143 XSWSAHF (--uop-opt 0x10000), 144-146 fused records (0x20000)
                  $c143 $c144 $c145 $c146
                  ;; 147 XTAG, 148 EXITC, 150 EXITI: $uop_run's; 149 ICHK
                  ;; here when the target is plainly not a thunk ($uop_s51 bit 2)
                  $svc $svc $c149 $svc
                  ;; 151 DFOLD (--uop-opt 0x10000000): $uop_run's $uop_dfold
                  $svc
                  ;; 152-160 CHK fused into the branch after it (--uop-opt2 0x1)
                  $c152 $c153 $c154 $c155 $c156 $c157 $c158 $c159 $c160
                  ;; 161 PALETTE32, 162 PALETTECOUNTED (--uop-opt2 0x20):
                  ;; $uop_run's palette services
                  $svc $svc
                  ;; 163 DFOLD dispatch entry checkpoint
                  $svc
                  $c0
                  (i32.load (local.get $pc))))
        ;; 0 EXIT eip
        $E0
        (global.set $uop_io_kind (i32.const 0))
        (global.set $uop_io_budget (local.get $budget))
        (return (local.get $pc)))
        ;; 1 MOVI d i
        (i32.store (i32.load offset=4 (local.get $pc)) (i32.load offset=8 (local.get $pc)))
        (local.set $pc (i32.add (local.get $pc) (i32.const 12))) (br $L))
        ;; 2 MOV d a
        (i32.store (i32.load offset=4 (local.get $pc))
          (i32.load (i32.load offset=8 (local.get $pc))))
        (local.set $pc (i32.add (local.get $pc) (i32.const 12))) (br $L))
        ;; 3 ADD d a b
        (i32.store (i32.load offset=4 (local.get $pc))
          (i32.add (i32.load (i32.load offset=8 (local.get $pc)))
                   (i32.load (i32.load offset=12 (local.get $pc)))))
        (local.set $pc (i32.add (local.get $pc) (i32.const 16))) (br $L))
        ;; 4 SUB
        (i32.store (i32.load offset=4 (local.get $pc))
          (i32.sub (i32.load (i32.load offset=8 (local.get $pc)))
                   (i32.load (i32.load offset=12 (local.get $pc)))))
        (local.set $pc (i32.add (local.get $pc) (i32.const 16))) (br $L))
        ;; 5 AND
        (i32.store (i32.load offset=4 (local.get $pc))
          (i32.and (i32.load (i32.load offset=8 (local.get $pc)))
                   (i32.load (i32.load offset=12 (local.get $pc)))))
        (local.set $pc (i32.add (local.get $pc) (i32.const 16))) (br $L))
        ;; 6 OR
        (i32.store (i32.load offset=4 (local.get $pc))
          (i32.or (i32.load (i32.load offset=8 (local.get $pc)))
                  (i32.load (i32.load offset=12 (local.get $pc)))))
        (local.set $pc (i32.add (local.get $pc) (i32.const 16))) (br $L))
        ;; 7 XOR
        (i32.store (i32.load offset=4 (local.get $pc))
          (i32.xor (i32.load (i32.load offset=8 (local.get $pc)))
                   (i32.load (i32.load offset=12 (local.get $pc)))))
        (local.set $pc (i32.add (local.get $pc) (i32.const 16))) (br $L))
        ;; 8 ADDI d a i
        (i32.store (i32.load offset=4 (local.get $pc))
          (i32.add (i32.load (i32.load offset=8 (local.get $pc)))
                   (i32.load offset=12 (local.get $pc))))
        (local.set $pc (i32.add (local.get $pc) (i32.const 16))) (br $L))
        ;; 9 ANDI
        (i32.store (i32.load offset=4 (local.get $pc))
          (i32.and (i32.load (i32.load offset=8 (local.get $pc)))
                   (i32.load offset=12 (local.get $pc))))
        (local.set $pc (i32.add (local.get $pc) (i32.const 16))) (br $L))
        ;; 10 SHLI
        (i32.store (i32.load offset=4 (local.get $pc))
          (i32.shl (i32.load (i32.load offset=8 (local.get $pc)))
                   (i32.load offset=12 (local.get $pc))))
        (local.set $pc (i32.add (local.get $pc) (i32.const 16))) (br $L))
        ;; 11 SHRI
        (i32.store (i32.load offset=4 (local.get $pc))
          (i32.shr_u (i32.load (i32.load offset=8 (local.get $pc)))
                     (i32.load offset=12 (local.get $pc))))
        (local.set $pc (i32.add (local.get $pc) (i32.const 16))) (br $L))
        ;; 12 SARI
        (i32.store (i32.load offset=4 (local.get $pc))
          (i32.shr_s (i32.load (i32.load offset=8 (local.get $pc)))
                     (i32.load offset=12 (local.get $pc))))
        (local.set $pc (i32.add (local.get $pc) (i32.const 16))) (br $L))
        ;; 13 LD32 d base disp w x
        (local.set $ga (i32.add (i32.load (i32.load offset=8 (local.get $pc)))
                                (i32.load offset=12 (local.get $pc))))
        (local.set $w (i32.load offset=16 (local.get $pc))) $WREF
        (if (i32.gt_u (i32.sub (local.get $ga) $WLO)
                      (i32.sub $WSPAN (i32.const 4)))
          (then (br $miss)))
        (i32.store (i32.load offset=4 (local.get $pc))
          (i32.load (i32.add (local.get $ga) $WDL)))
        (local.set $pc (i32.add (local.get $pc) (i32.const 24))) (br $L))
        ;; 14 LD8U d base disp w x
        (local.set $ga (i32.add (i32.load (i32.load offset=8 (local.get $pc)))
                                (i32.load offset=12 (local.get $pc))))
        (local.set $w (i32.load offset=16 (local.get $pc))) $WREF
        (if (i32.ge_u (i32.sub (local.get $ga) $WLO)
                      $WSPAN)
          (then (br $miss)))
        (i32.store (i32.load offset=4 (local.get $pc))
          (i32.load8_u (i32.add (local.get $ga) $WDL)))
        (local.set $pc (i32.add (local.get $pc) (i32.const 24))) (br $L))
        ;; 15 LD8UX d base idx disp w x
        (local.set $ga (i32.add (i32.add (i32.load (i32.load offset=8 (local.get $pc)))
                                         (i32.load (i32.load offset=12 (local.get $pc))))
                                (i32.load offset=16 (local.get $pc))))
        (local.set $w (i32.load offset=20 (local.get $pc))) $WREF
        (if (i32.ge_u (i32.sub (local.get $ga) $WLO)
                      $WSPAN)
          (then (br $miss)))
        (i32.store (i32.load offset=4 (local.get $pc))
          (i32.load8_u (i32.add (local.get $ga) $WDL)))
        (local.set $pc (i32.add (local.get $pc) (i32.const 28))) (br $L))
        ;; 16 LD16UX2 d base idx disp w x
        (local.set $ga (i32.add (i32.add (i32.load (i32.load offset=8 (local.get $pc)))
                                         (i32.shl (i32.load (i32.load offset=12 (local.get $pc)))
                                                  (i32.const 1)))
                                (i32.load offset=16 (local.get $pc))))
        (local.set $w (i32.load offset=20 (local.get $pc))) $WREF
        (if (i32.gt_u (i32.sub (local.get $ga) $WLO)
                      (i32.sub $WSPAN (i32.const 2)))
          (then (br $miss)))
        (i32.store (i32.load offset=4 (local.get $pc))
          (i32.load16_u (i32.add (local.get $ga) $WDL)))
        (local.set $pc (i32.add (local.get $pc) (i32.const 28))) (br $L))
        ;; 17 ST32 s base disp w x
        (local.set $ga (i32.add (i32.load (i32.load offset=8 (local.get $pc)))
                                (i32.load offset=12 (local.get $pc))))
        (local.set $w (i32.load offset=16 (local.get $pc))) $WREF
        (if (i32.gt_u (i32.sub (local.get $ga) $WLO)
                      (i32.sub $WSPAN (i32.const 4)))
          (then (br $miss)))
        (i32.store (i32.add (local.get $ga) $WDL)
          (i32.load (i32.load offset=4 (local.get $pc))))
        (local.set $pc (i32.add (local.get $pc) (i32.const 24))) (br $L))
        ;; 18 ST8 s base disp w x
        (local.set $ga (i32.add (i32.load (i32.load offset=8 (local.get $pc)))
                                (i32.load offset=12 (local.get $pc))))
        (local.set $w (i32.load offset=16 (local.get $pc))) $WREF
        (if (i32.ge_u (i32.sub (local.get $ga) $WLO)
                      $WSPAN)
          (then (br $miss)))
        (i32.store8 (i32.add (local.get $ga) $WDL)
          (i32.load (i32.load offset=4 (local.get $pc))))
        (local.set $pc (i32.add (local.get $pc) (i32.const 24))) (br $L))
        ;; 19 ST16 s base disp w x
        (local.set $ga (i32.add (i32.load (i32.load offset=8 (local.get $pc)))
                                (i32.load offset=12 (local.get $pc))))
        (local.set $w (i32.load offset=16 (local.get $pc))) $WREF
        (if (i32.gt_u (i32.sub (local.get $ga) $WLO)
                      (i32.sub $WSPAN (i32.const 2)))
          (then (br $miss)))
        (i32.store16 (i32.add (local.get $ga) $WDL)
          (i32.load (i32.load offset=4 (local.get $pc))))
        (local.set $pc (i32.add (local.get $pc) (i32.const 24))) (br $L))
        ;; 20 MERGE8L d a b
        (i32.store (i32.load offset=4 (local.get $pc))
          (i32.or (i32.and (i32.load (i32.load offset=8 (local.get $pc))) (i32.const 0xFFFFFF00))
                  (i32.and (i32.load (i32.load offset=12 (local.get $pc))) (i32.const 0xFF))))
        (local.set $pc (i32.add (local.get $pc) (i32.const 16))) (br $L))
        ;; 21 BNEZ a t
        (local.set $budget (i32.sub (local.get $budget) (i32.const 1)))
        (local.set $pc
          (select (i32.load offset=8 (local.get $pc)) (i32.add (local.get $pc) (i32.const 12))
                  (i32.load (i32.load offset=4 (local.get $pc)))))
        (br $L))
        ;; 22 BEQZ a t
        (local.set $budget (i32.sub (local.get $budget) (i32.const 1)))
        (local.set $pc
          (select (i32.add (local.get $pc) (i32.const 12)) (i32.load offset=8 (local.get $pc))
                  (i32.load (i32.load offset=4 (local.get $pc)))))
        (br $L))
        ;; 23 BNE a b t
        (local.set $budget (i32.sub (local.get $budget) (i32.const 1)))
        (local.set $pc
          (select (i32.load offset=12 (local.get $pc)) (i32.add (local.get $pc) (i32.const 16))
                  (i32.ne (i32.load (i32.load offset=4 (local.get $pc)))
                          (i32.load (i32.load offset=8 (local.get $pc))))))
        (br $L))
        ;; 24 BLTU a b t
        (local.set $budget (i32.sub (local.get $budget) (i32.const 1)))
        (local.set $pc
          (select (i32.load offset=12 (local.get $pc)) (i32.add (local.get $pc) (i32.const 16))
                  (i32.lt_u (i32.load (i32.load offset=4 (local.get $pc)))
                            (i32.load (i32.load offset=8 (local.get $pc))))))
        (br $L))
        ;; 25 JMP t
        (local.set $budget (i32.sub (local.get $budget) (i32.const 1)))
        (local.set $pc (i32.load offset=4 (local.get $pc)))
        (br $L))
        ;; 26 GUARD -- calls $uop_window_set: $uop_run does it
        (br $svc))
        ;; 27 CLOCK n x
        (local.set $budget (i32.sub (local.get $budget) (i32.load offset=4 (local.get $pc))))
        (local.set $pc
          (select (i32.add (local.get $pc) (i32.const 12)) (i32.load offset=8 (local.get $pc))
                  (i32.gt_s (local.get $budget) (i32.const 0))))
        (br $L))
        ;; 28 REC op a b res shift
        (global.set $flag_op (i32.load offset=4 (local.get $pc)))
        (global.set $flag_a (i32.load (i32.load offset=8 (local.get $pc))))
        (global.set $flag_b (i32.load (i32.load offset=12 (local.get $pc))))
        (global.set $flag_res (i32.load (i32.load offset=16 (local.get $pc))))
        (global.set $flag_sign_shift (i32.load offset=20 (local.get $pc)))
        (local.set $pc (i32.add (local.get $pc) (i32.const 24))) (br $L))
        ;; 29 LD16U d base disp w x
        (local.set $ga (i32.add (i32.load (i32.load offset=8 (local.get $pc)))
                                (i32.load offset=12 (local.get $pc))))
        (local.set $w (i32.load offset=16 (local.get $pc))) $WREF
        (if (i32.gt_u (i32.sub (local.get $ga) $WLO)
                      (i32.sub $WSPAN (i32.const 2)))
          (then (br $miss)))
        (i32.store (i32.load offset=4 (local.get $pc))
          (i32.load16_u (i32.add (local.get $ga) $WDL)))
        (local.set $pc (i32.add (local.get $pc) (i32.const 24))) (br $L))
        ;; 30 BGEU a b t
        (local.set $budget (i32.sub (local.get $budget) (i32.const 1)))
        (local.set $pc
          (select (i32.load offset=12 (local.get $pc)) (i32.add (local.get $pc) (i32.const 16))
                  (i32.ge_u (i32.load (i32.load offset=4 (local.get $pc)))
                            (i32.load (i32.load offset=8 (local.get $pc))))))
        (br $L))
        ;; 31 SAVECF -- calls $get_cf: $uop_run does it
        (br $svc))
        ;; 32 LEA d base idx sc disp
        (i32.store (i32.load offset=4 (local.get $pc))
          (i32.add (i32.add (i32.load (i32.load offset=8 (local.get $pc)))
                            (i32.shl (i32.load (i32.load offset=12 (local.get $pc)))
                                     (i32.load offset=16 (local.get $pc))))
                   (i32.load offset=20 (local.get $pc))))
        (local.set $pc (i32.add (local.get $pc) (i32.const 24))) (br $L))
        ;; 33 LDX32 d base idx sc disp w x
        (local.set $ga (i32.add (i32.add (i32.load (i32.load offset=8 (local.get $pc)))
                                         (i32.shl (i32.load (i32.load offset=12 (local.get $pc)))
                                                  (i32.load offset=16 (local.get $pc))))
                                (i32.load offset=20 (local.get $pc))))
        (local.set $w (i32.load offset=24 (local.get $pc))) $WREF
        (if (i32.gt_u (i32.sub (local.get $ga) $WLO)
                      (i32.sub $WSPAN (i32.const 4)))
          (then (br $miss)))
        (i32.store (i32.load offset=4 (local.get $pc))
          (i32.load (i32.add (local.get $ga) $WDL)))
        (local.set $pc (i32.add (local.get $pc) (i32.const 32))) (br $L))
        ;; 34 LDX16U
        (local.set $ga (i32.add (i32.add (i32.load (i32.load offset=8 (local.get $pc)))
                                         (i32.shl (i32.load (i32.load offset=12 (local.get $pc)))
                                                  (i32.load offset=16 (local.get $pc))))
                                (i32.load offset=20 (local.get $pc))))
        (local.set $w (i32.load offset=24 (local.get $pc))) $WREF
        (if (i32.gt_u (i32.sub (local.get $ga) $WLO)
                      (i32.sub $WSPAN (i32.const 2)))
          (then (br $miss)))
        (i32.store (i32.load offset=4 (local.get $pc))
          (i32.load16_u (i32.add (local.get $ga) $WDL)))
        (local.set $pc (i32.add (local.get $pc) (i32.const 32))) (br $L))
        ;; 35 LDX16S
        (local.set $ga (i32.add (i32.add (i32.load (i32.load offset=8 (local.get $pc)))
                                         (i32.shl (i32.load (i32.load offset=12 (local.get $pc)))
                                                  (i32.load offset=16 (local.get $pc))))
                                (i32.load offset=20 (local.get $pc))))
        (local.set $w (i32.load offset=24 (local.get $pc))) $WREF
        (if (i32.gt_u (i32.sub (local.get $ga) $WLO)
                      (i32.sub $WSPAN (i32.const 2)))
          (then (br $miss)))
        (i32.store (i32.load offset=4 (local.get $pc))
          (i32.load16_s (i32.add (local.get $ga) $WDL)))
        (local.set $pc (i32.add (local.get $pc) (i32.const 32))) (br $L))
        ;; 36 LDX8U
        (local.set $ga (i32.add (i32.add (i32.load (i32.load offset=8 (local.get $pc)))
                                         (i32.shl (i32.load (i32.load offset=12 (local.get $pc)))
                                                  (i32.load offset=16 (local.get $pc))))
                                (i32.load offset=20 (local.get $pc))))
        (local.set $w (i32.load offset=24 (local.get $pc))) $WREF
        (if (i32.ge_u (i32.sub (local.get $ga) $WLO)
                      $WSPAN)
          (then (br $miss)))
        (i32.store (i32.load offset=4 (local.get $pc))
          (i32.load8_u (i32.add (local.get $ga) $WDL)))
        (local.set $pc (i32.add (local.get $pc) (i32.const 32))) (br $L))
        ;; 37 LDX8S
        (local.set $ga (i32.add (i32.add (i32.load (i32.load offset=8 (local.get $pc)))
                                         (i32.shl (i32.load (i32.load offset=12 (local.get $pc)))
                                                  (i32.load offset=16 (local.get $pc))))
                                (i32.load offset=20 (local.get $pc))))
        (local.set $w (i32.load offset=24 (local.get $pc))) $WREF
        (if (i32.ge_u (i32.sub (local.get $ga) $WLO)
                      $WSPAN)
          (then (br $miss)))
        (i32.store (i32.load offset=4 (local.get $pc))
          (i32.load8_s (i32.add (local.get $ga) $WDL)))
        (local.set $pc (i32.add (local.get $pc) (i32.const 32))) (br $L))
        ;; 38 STX32 s base idx sc disp w x
        (local.set $ga (i32.add (i32.add (i32.load (i32.load offset=8 (local.get $pc)))
                                         (i32.shl (i32.load (i32.load offset=12 (local.get $pc)))
                                                  (i32.load offset=16 (local.get $pc))))
                                (i32.load offset=20 (local.get $pc))))
        (local.set $w (i32.load offset=24 (local.get $pc))) $WREF
        (if (i32.gt_u (i32.sub (local.get $ga) $WLO)
                      (i32.sub $WSPAN (i32.const 4)))
          (then (br $miss)))
        (i32.store (i32.add (local.get $ga) $WDL)
          (i32.load (i32.load offset=4 (local.get $pc))))
        (local.set $pc (i32.add (local.get $pc) (i32.const 32))) (br $L))
        ;; 39 STX16
        (local.set $ga (i32.add (i32.add (i32.load (i32.load offset=8 (local.get $pc)))
                                         (i32.shl (i32.load (i32.load offset=12 (local.get $pc)))
                                                  (i32.load offset=16 (local.get $pc))))
                                (i32.load offset=20 (local.get $pc))))
        (local.set $w (i32.load offset=24 (local.get $pc))) $WREF
        (if (i32.gt_u (i32.sub (local.get $ga) $WLO)
                      (i32.sub $WSPAN (i32.const 2)))
          (then (br $miss)))
        (i32.store16 (i32.add (local.get $ga) $WDL)
          (i32.load (i32.load offset=4 (local.get $pc))))
        (local.set $pc (i32.add (local.get $pc) (i32.const 32))) (br $L))
        ;; 40 STX8
        (local.set $ga (i32.add (i32.add (i32.load (i32.load offset=8 (local.get $pc)))
                                         (i32.shl (i32.load (i32.load offset=12 (local.get $pc)))
                                                  (i32.load offset=16 (local.get $pc))))
                                (i32.load offset=20 (local.get $pc))))
        (local.set $w (i32.load offset=24 (local.get $pc))) $WREF
        (if (i32.ge_u (i32.sub (local.get $ga) $WLO)
                      $WSPAN)
          (then (br $miss)))
        (i32.store8 (i32.add (local.get $ga) $WDL)
          (i32.load (i32.load offset=4 (local.get $pc))))
        (local.set $pc (i32.add (local.get $pc) (i32.const 32))) (br $L))
        ;; 41 ORI d a i
        (i32.store (i32.load offset=4 (local.get $pc))
          (i32.or (i32.load (i32.load offset=8 (local.get $pc)))
                  (i32.load offset=12 (local.get $pc))))
        (local.set $pc (i32.add (local.get $pc) (i32.const 16))) (br $L))
        ;; 42 XORI d a i
        (i32.store (i32.load offset=4 (local.get $pc))
          (i32.xor (i32.load (i32.load offset=8 (local.get $pc)))
                   (i32.load offset=12 (local.get $pc))))
        (local.set $pc (i32.add (local.get $pc) (i32.const 16))) (br $L))
        ;; 43 SHL d a b
        (i32.store (i32.load offset=4 (local.get $pc))
          (i32.shl (i32.load (i32.load offset=8 (local.get $pc)))
                   (i32.load (i32.load offset=12 (local.get $pc)))))
        (local.set $pc (i32.add (local.get $pc) (i32.const 16))) (br $L))
        ;; 44 SHR
        (i32.store (i32.load offset=4 (local.get $pc))
          (i32.shr_u (i32.load (i32.load offset=8 (local.get $pc)))
                     (i32.load (i32.load offset=12 (local.get $pc)))))
        (local.set $pc (i32.add (local.get $pc) (i32.const 16))) (br $L))
        ;; 45 SAR
        (i32.store (i32.load offset=4 (local.get $pc))
          (i32.shr_s (i32.load (i32.load offset=8 (local.get $pc)))
                     (i32.load (i32.load offset=12 (local.get $pc)))))
        (local.set $pc (i32.add (local.get $pc) (i32.const 16))) (br $L))
        ;; 46 MUL
        (i32.store (i32.load offset=4 (local.get $pc))
          (i32.mul (i32.load (i32.load offset=8 (local.get $pc)))
                   (i32.load (i32.load offset=12 (local.get $pc)))))
        (local.set $pc (i32.add (local.get $pc) (i32.const 16))) (br $L))
        ;; 47 SEXT8 d a
        (i32.store (i32.load offset=4 (local.get $pc))
          (i32.extend8_s (i32.load (i32.load offset=8 (local.get $pc)))))
        (local.set $pc (i32.add (local.get $pc) (i32.const 12))) (br $L))
        ;; 48 SEXT16 d a
        (i32.store (i32.load offset=4 (local.get $pc))
          (i32.extend16_s (i32.load (i32.load offset=8 (local.get $pc)))))
        (local.set $pc (i32.add (local.get $pc) (i32.const 12))) (br $L))
        ;; 49 MERGE16L d a b
        (i32.store (i32.load offset=4 (local.get $pc))
          (i32.or (i32.and (i32.load (i32.load offset=8 (local.get $pc))) (i32.const 0xFFFF0000))
                  (i32.and (i32.load (i32.load offset=12 (local.get $pc))) (i32.const 0xFFFF))))
        (local.set $pc (i32.add (local.get $pc) (i32.const 16))) (br $L))
        ;; 50 MERGE8H d a b   d = a&~0xFF00 | (b&0xFF)<<8
        (i32.store (i32.load offset=4 (local.get $pc))
          (i32.or (i32.and (i32.load (i32.load offset=8 (local.get $pc))) (i32.const 0xFFFF00FF))
                  (i32.shl (i32.and (i32.load (i32.load offset=12 (local.get $pc))) (i32.const 0xFF))
                           (i32.const 8))))
        (local.set $pc (i32.add (local.get $pc) (i32.const 16))) (br $L))
        ;; 51 BEQ a b t
        (local.set $budget (i32.sub (local.get $budget) (i32.const 1)))
        (local.set $pc
          (select (i32.load offset=12 (local.get $pc)) (i32.add (local.get $pc) (i32.const 16))
                  (i32.eq (i32.load (i32.load offset=4 (local.get $pc)))
                          (i32.load (i32.load offset=8 (local.get $pc))))))
        (br $L))
        ;; 52 BLT a b t (signed)
        (local.set $budget (i32.sub (local.get $budget) (i32.const 1)))
        (local.set $pc
          (select (i32.load offset=12 (local.get $pc)) (i32.add (local.get $pc) (i32.const 16))
                  (i32.lt_s (i32.load (i32.load offset=4 (local.get $pc)))
                            (i32.load (i32.load offset=8 (local.get $pc))))))
        (br $L))
        ;; 53 BGE a b t (signed)
        (local.set $budget (i32.sub (local.get $budget) (i32.const 1)))
        (local.set $pc
          (select (i32.load offset=12 (local.get $pc)) (i32.add (local.get $pc) (i32.const 16))
                  (i32.ge_s (i32.load (i32.load offset=4 (local.get $pc)))
                            (i32.load (i32.load offset=8 (local.get $pc))))))
        (br $L))
        ;; 54 SLTU d a b
        (i32.store (i32.load offset=4 (local.get $pc))
          (i32.lt_u (i32.load (i32.load offset=8 (local.get $pc)))
                    (i32.load (i32.load offset=12 (local.get $pc)))))
        (local.set $pc (i32.add (local.get $pc) (i32.const 16))) (br $L))
        ;; 55 GETCF d -- the lazy CF, ux-cf ($get_cf's body); $uop_run's
        ;; $get_cf call under --uop-opt without 0x40000000
        (br_if $svc (i32.eqz (i32.and (global.get $uop_opt) (i32.const 0x40000000))))
        (i32.store (i32.load offset=4 (local.get $pc)) (ux-cf))
        (local.set $pc (i32.add (local.get $pc) (i32.const 8))) (br $L))
        ;; 56 RECF op a b res shift scf
        (global.set $flag_op (i32.load offset=4 (local.get $pc)))
        (global.set $flag_a (i32.load (i32.load offset=8 (local.get $pc))))
        (global.set $flag_b (i32.load (i32.load offset=12 (local.get $pc))))
        (global.set $flag_res (i32.load (i32.load offset=16 (local.get $pc))))
        (global.set $flag_sign_shift (i32.load offset=20 (local.get $pc)))
        (global.set $saved_cf (i32.load (i32.load offset=24 (local.get $pc))))
        (local.set $pc (i32.add (local.get $pc) (i32.const 28))) (br $L))
        ;; 57 BCC cc t -- calls $eval_cc: $uop_run does it
        (br $svc))
        ;; 58 CHK x -- just before a charged transfer: with no budget left
        ;; threaded code stops at that transfer, so exit to it (x re-runs the
        ;; branch in threaded code, whose $branch_end then ends the batch).
        (local.set $pc
          (select (i32.add (local.get $pc) (i32.const 8)) (i32.load offset=4 (local.get $pc))
                  (i32.eqz (uop-transfer-stop))))
        (br $L))
        ;; 59 MULOF d a b
        (local.set $v (i32.mul (i32.load (i32.load offset=8 (local.get $pc)))
                               (i32.load (i32.load offset=12 (local.get $pc)))))
        (i32.store (i32.load offset=4 (local.get $pc))
          (i64.ne (i64.mul (i64.extend_i32_s (i32.load (i32.load offset=8 (local.get $pc))))
                           (i64.extend_i32_s (i32.load (i32.load offset=12 (local.get $pc)))))
                  (i64.extend_i32_s (local.get $v))))
        (local.set $pc (i32.add (local.get $pc) (i32.const 16))) (br $L))
        ;; 60 EXTH d a
        (i32.store (i32.load offset=4 (local.get $pc))
          (i32.and (i32.shr_u (i32.load (i32.load offset=8 (local.get $pc))) (i32.const 8))
                   (i32.const 0xFF)))
        (local.set $pc (i32.add (local.get $pc) (i32.const 12))) (br $L))
        ;; 61 SLT d a b
        (i32.store (i32.load offset=4 (local.get $pc))
          (i32.lt_s (i32.load (i32.load offset=8 (local.get $pc)))
                    (i32.load (i32.load offset=12 (local.get $pc)))))
        (local.set $pc (i32.add (local.get $pc) (i32.const 16))) (br $L))
        ;; 62 GOTO t -- a layout jump: no x86 transfer, no block spent
        (local.set $pc (i32.load offset=4 (local.get $pc)))
        (br $L))
        ;; 63 EXITB eip -- the budget ran out at a charged transfer: threaded
        ;; code stops the batch AT ITS TARGET ($branch_end finding zero), so
        ;; the stub has already taken the branch and names where it went.
        $E63
        (if (i32.gt_s (local.get $budget) (i32.const 0))
          (then
            (global.set $uop_io_kind (i32.const 4))
            (global.set $uop_io_budget (i32.sub (local.get $budget) (i32.const 1)))
            (return (local.get $pc))))
        (global.set $uop_bexit (i32.const 1))
        (global.set $uop_io_kind (i32.const 0))
        (global.set $uop_io_budget (i32.const 0))
        (return (local.get $pc)))
        ;; 64 BNZL a t -- a layout branch inside one instruction: no x86
        ;; transfer, no block spent
        (local.set $pc
          (select (i32.load offset=8 (local.get $pc)) (i32.add (local.get $pc) (i32.const 12))
                  (i32.load (i32.load offset=4 (local.get $pc)))))
        (br $L))
        ;; 65 SETSS i -- flag_sign_shift = i (the 8/16-bit shift handlers set it
        ;; even when a count of 0 leaves the rest of the record alone)
        (global.set $flag_sign_shift (i32.load offset=4 (local.get $pc)))
        (local.set $pc (i32.add (local.get $pc) (i32.const 8)))
        (br $L))
        ;; 66 GETCC d cc -- calls $eval_cc: $uop_run does it
        (br $svc))
        ;; 67 SPILL s base disp -- calls $gs32: $uop_run does it
        (br $svc))
        ;; 68 MULW lo hi a b s -- $th_mul32 / $th_imul32's product
        (local.set $x (i64.extend_i32_u (i32.load (i32.load offset=12 (local.get $pc)))))
        (local.set $y (i64.extend_i32_u (i32.load (i32.load offset=16 (local.get $pc)))))
        (if (i32.load offset=20 (local.get $pc))
          (then (local.set $x (i64.extend_i32_s (i32.wrap_i64 (local.get $x))))
                (local.set $y (i64.extend_i32_s (i32.wrap_i64 (local.get $y))))))
        (local.set $q (i64.mul (local.get $x) (local.get $y)))
        (i32.store (i32.load offset=4 (local.get $pc)) (i32.wrap_i64 (local.get $q)))
        (i32.store (i32.load offset=8 (local.get $pc)) (i32.wrap_i64 (i64.shr_u (local.get $q) (i64.const 32))))
        (local.set $pc (i32.add (local.get $pc) (i32.const 24))) (br $L))
        ;; 69 SETMULF s lo hi -- $set_flags_mul: CF=OF is the upper half not
        ;; being the extension of the lower; flag_a and the sign shift stay
        (local.set $v (i32.load (i32.load offset=8 (local.get $pc))))
        (global.set $flag_op (i32.const 6))
        (global.set $flag_b
          (i32.ne (i32.load (i32.load offset=12 (local.get $pc)))
                  (select (i32.shr_s (local.get $v) (i32.const 31)) (i32.const 0)
                          (i32.load offset=4 (local.get $pc)))))
        (global.set $flag_res (local.get $v))
        (local.set $pc (i32.add (local.get $pc) (i32.const 16))) (br $L))
        ;; 70 DIVW q r lo hi d s x -- $th_div32 / $th_idiv32; every case they
        ;; raise #DE in (and INT64_MIN / -1, which would trap i64.div_s)
        ;; leaves to x, the threaded div, flags untouched either way
        (local.set $x (i64.or (i64.extend_i32_u (i32.load (i32.load offset=12 (local.get $pc))))
                              (i64.shl (i64.extend_i32_u (i32.load (i32.load offset=16 (local.get $pc))))
                                       (i64.const 32))))
        (local.set $v (i32.load (i32.load offset=20 (local.get $pc))))
        (block $de
          (br_if $de (i32.eqz (local.get $v)))
          (if (i32.load offset=24 (local.get $pc))
            (then
              (local.set $y (i64.extend_i32_s (local.get $v)))
              (br_if $de (i32.and (i32.eq (local.get $v) (i32.const -1))
                                  (i64.eq (local.get $x) (i64.const 0x8000000000000000))))
              (local.set $q (i64.div_s (local.get $x) (local.get $y)))
              (br_if $de (i64.gt_u (i64.add (local.get $q) (i64.const 0x80000000)) (i64.const 0xFFFFFFFF)))
              (local.set $y (i64.rem_s (local.get $x) (local.get $y))))
            (else
              (local.set $y (i64.extend_i32_u (local.get $v)))
              (br_if $de (i64.ge_u (i64.shr_u (local.get $x) (i64.const 32)) (local.get $y)))
              (local.set $q (i64.div_u (local.get $x) (local.get $y)))
              (local.set $y (i64.rem_u (local.get $x) (local.get $y)))))
          (i32.store (i32.load offset=4 (local.get $pc)) (i32.wrap_i64 (local.get $q)))
          (i32.store (i32.load offset=8 (local.get $pc)) (i32.wrap_i64 (local.get $y)))
          (local.set $pc (i32.add (local.get $pc) (i32.const 32))) (br $L))
        (global.set $uop_div_exits (i32.add (global.get $uop_div_exits) (i32.const 1)))
        (local.set $pc (i32.load offset=28 (local.get $pc)))
        (br $L))
        ;; 71 ICG v t cls eip x -- a pass is counted here, a fail by $uop_run
        (br_if $svc (i32.ne (i32.load (i32.load offset=4 (local.get $pc))) (i32.load offset=8 (local.get $pc))))
        (if (i32.load offset=12 (local.get $pc))
          (then (global.set $uop_icg_pass1 (i32.add (global.get $uop_icg_pass1) (i32.const 1))))
          (else (global.set $uop_icg_pass0 (i32.add (global.get $uop_icg_pass0) (i32.const 1)))))
        (local.set $pc (i32.add (local.get $pc) (i32.const 24)))
        (br $L))
        ;; 72 LDX64 d base idx sc disp w x
        (local.set $ga (i32.add (i32.add (i32.load (i32.load offset=8 (local.get $pc)))
                                         (i32.shl (i32.load (i32.load offset=12 (local.get $pc)))
                                                  (i32.load offset=16 (local.get $pc))))
                                (i32.load offset=20 (local.get $pc))))
        (local.set $w (i32.load offset=24 (local.get $pc))) $WREF
        ;; eight bytes: a span under 8 (a poisoned slot has 4) always misses
        (local.set $v $WSPAN)
        (if (i32.or (i32.gt_u (i32.sub (local.get $ga) $WLO)
                              (i32.sub (local.get $v) (i32.const 8)))
                    (i32.lt_u (local.get $v) (i32.const 8)))
          (then (br $miss)))
        (local.set $q (i64.load (i32.add (local.get $ga) $WDL)))
        (mx-put (i32.load offset=4 (local.get $pc)))
        (local.set $pc (i32.add (local.get $pc) (i32.const 32))) (br $L))
        ;; 73 STX64 / 114 MXST32 s base idx sc disp w x: 8 / 4 bytes of
        ;; register s (movq / movntq m64,mm; movd m32,mm), then $mmx_enter
        (br_if $svc (mx-bad (i32.load offset=4 (local.get $pc))))
        (local.set $n (select (i32.const 4) (i32.const 8) (i32.eq (i32.load (local.get $pc)) (i32.const 114))))
        (local.set $ga (i32.add (i32.add (i32.load (i32.load offset=8 (local.get $pc)))
                                         (i32.shl (i32.load (i32.load offset=12 (local.get $pc)))
                                                  (i32.load offset=16 (local.get $pc))))
                                (i32.load offset=20 (local.get $pc))))
        (local.set $w (i32.load offset=24 (local.get $pc))) $WREF
        (local.set $v $WSPAN)
        (if (i32.or (i32.gt_u (i32.sub (local.get $ga) $WLO)
                              (i32.sub (local.get $v) (local.get $n)))
                    (i32.lt_u (local.get $v) (local.get $n)))
          (then (br $miss)))
        (if (i32.eq (local.get $n) (i32.const 8))
          (then (i64.store (i32.add (local.get $ga) $WDL)
                  (i64.load (i32.load offset=4 (local.get $pc)))))
          (else (i32.store (i32.add (local.get $ga) $WDL)
                  (i32.load (i32.load offset=4 (local.get $pc))))))
        (mx-enter)
        (local.set $pc (i32.add (local.get $pc) (i32.const 32))) (br $L))
        ;; 74 MXOP sub d a b. movq (sub 0) reads only b, as 06c does.
        (br_if $svc (mx-bad (i32.load offset=16 (local.get $pc))))
        (if (i32.load offset=4 (local.get $pc))
          (then (br_if $svc (mx-bad (i32.load offset=12 (local.get $pc))))))
        (local.set $x (i64.load (i32.load offset=12 (local.get $pc))))
        (local.set $y (i64.load (i32.load offset=16 (local.get $pc))))
        (br $mxcore))
        ;; 75 MXSHI sub d a n
        (br_if $svc (mx-bad (i32.load offset=12 (local.get $pc))))
        (local.set $x (i64.load (i32.load offset=12 (local.get $pc))))
        (local.set $y (i64.extend_i32_u (i32.load offset=16 (local.get $pc)))))
        ;; MXOP and MXSHI meet here with x, y the operands; a br_table on the
        ;; 06c subop picks the arm ($mmx_binop / $mmx_shift inlined).
        (block $mxd
        (block $mbad
        (block $m53 (block $m52 (block $m51 (block $m50 (block $m49 (block $m48 (block $m47 (block $m46
        (block $m45 (block $m44 (block $m43 (block $m42 (block $m41 (block $m40 (block $m39 (block $m38
        (block $m37 (block $m36 (block $m35 (block $m34 (block $m33 (block $m32 (block $m31 (block $m30
        (block $m29 (block $m28 (block $m27 (block $m26 (block $m25 (block $m24 (block $m23 (block $m22
        (block $m21 (block $m20 (block $m19 (block $m18 (block $m17 (block $m16 (block $m15 (block $m14
        (block $m13 (block $m12 (block $m11 (block $m10 (block $m9 (block $m8 (block $m7 (block $m6
        (block $m5 (block $m4 (block $m3 (block $m2 (block $m1 (block $m0
          (br_table
            $m0 $mbad $mbad $m1 $m2 $m3 $m4 $m5 $m6 $m7 $m8 $m9
            $m10 $m11 $m12 $m13 $m14 $m15 $m16 $m17 $mbad $mbad $mbad $mbad
            $mbad $mbad $mbad $mbad $mbad $mbad $mbad $mbad $m18 $m19 $m20 $m44
            $m21 $m22 $m23 $m45 $m24 $m25 $mbad $mbad $m26 $m27 $mbad $mbad
            $m28 $m29 $mbad $mbad $m30 $m31 $mbad $mbad $m32 $m33 $m34 $mbad
            $m35 $m36 $m37 $mbad $m38 $mbad $mbad $mbad $m39 $mbad $mbad $mbad
            $mbad $m40 $mbad $mbad $mbad $m41 $mbad $mbad $m42 $m43 $mbad $mbad
            $mbad $mbad $mbad $mbad $mbad $mbad $mbad $mbad $mbad $mbad $mbad $mbad
            $mbad $mbad $mbad $mbad $mbad $mbad $mbad $mbad $mbad $mbad $mbad $mbad
            $mbad $mbad $mbad $mbad $mbad $mbad $mbad $mbad $mbad $mbad $mbad $mbad
            $mbad $mbad $mbad $mbad $mbad $mbad $mbad $mbad $mbad $m46 $m47 $m48
            $mbad $m49 $m50 $m51 $mbad $m52 $m53
            $mbad (i32.load offset=4 (local.get $pc))))
          ;; 0 movq
          (local.set $q (local.get $y))
          (br $mxd))
          ;; 3 pand
          (local.set $q (i64.and (local.get $x) (local.get $y)))
          (br $mxd))
          ;; 4 pandn
          (local.set $q (i64.and (i64.xor (local.get $x) (i64.const -1)) (local.get $y)))
          (br $mxd))
          ;; 5 por
          (local.set $q (i64.or (local.get $x) (local.get $y)))
          (br $mxd))
          ;; 6 pxor
          (local.set $q (i64.xor (local.get $x) (local.get $y)))
          (br $mxd))
          ;; 7 punpckldq
          (local.set $q (i64.or (i64.and (local.get $x) (i64.const 0xFFFFFFFF)) (i64.shl (local.get $y) (i64.const 32))))
          (br $mxd))
          ;; 8 punpckhdq
          (local.set $q (i64.or (i64.shr_u (local.get $x) (i64.const 32)) (i64.and (local.get $y) (i64.const -4294967296))))
          (br $mxd))
          ;; 9 punpcklbw
          (local.set $q (i64x2.extract_lane 0 (i8x16.shuffle 0 16 1 17 2 18 3 19 0 0 0 0 0 0 0 0 (i64x2.splat (local.get $x)) (i64x2.splat (local.get $y)))))
          (br $mxd))
          ;; 10 punpckhbw
          (local.set $q (i64x2.extract_lane 0 (i8x16.shuffle 4 20 5 21 6 22 7 23 0 0 0 0 0 0 0 0 (i64x2.splat (local.get $x)) (i64x2.splat (local.get $y)))))
          (br $mxd))
          ;; 11 punpcklwd
          (local.set $q (i64x2.extract_lane 0 (i8x16.shuffle 0 1 16 17 2 3 18 19 0 0 0 0 0 0 0 0 (i64x2.splat (local.get $x)) (i64x2.splat (local.get $y)))))
          (br $mxd))
          ;; 12 punpckhwd
          (local.set $q (i64x2.extract_lane 0 (i8x16.shuffle 4 5 20 21 6 7 22 23 0 0 0 0 0 0 0 0 (i64x2.splat (local.get $x)) (i64x2.splat (local.get $y)))))
          (br $mxd))
          ;; 13 packsswb
          (local.set $q (i64x2.extract_lane 0 (i8x16.shuffle 0 1 2 3 8 9 10 11 0 0 0 0 0 0 0 0 (i8x16.narrow_i16x8_s (i64x2.splat (local.get $x)) (i64x2.splat (local.get $y))) (i8x16.narrow_i16x8_s (i64x2.splat (local.get $x)) (i64x2.splat (local.get $y))))))
          (br $mxd))
          ;; 14 packssdw
          (local.set $q (i64x2.extract_lane 0 (i8x16.shuffle 0 1 2 3 8 9 10 11 0 0 0 0 0 0 0 0 (i16x8.narrow_i32x4_s (i64x2.splat (local.get $x)) (i64x2.splat (local.get $y))) (i16x8.narrow_i32x4_s (i64x2.splat (local.get $x)) (i64x2.splat (local.get $y))))))
          (br $mxd))
          ;; 15 packuswb
          (local.set $q (i64x2.extract_lane 0 (i8x16.shuffle 0 1 2 3 8 9 10 11 0 0 0 0 0 0 0 0 (i8x16.narrow_i16x8_u (i64x2.splat (local.get $x)) (i64x2.splat (local.get $y))) (i8x16.narrow_i16x8_u (i64x2.splat (local.get $x)) (i64x2.splat (local.get $y))))))
          (br $mxd))
          ;; 16 pmaddwd
          (local.set $q (i64x2.extract_lane 0 (i32x4.dot_i16x8_s (i64x2.splat (local.get $x)) (i64x2.splat (local.get $y)))))
          (br $mxd))
          ;; 17 pmulhw
          (local.set $q (i64x2.extract_lane 0 (i8x16.shuffle 2 3 6 7 10 11 14 15 0 0 0 0 0 0 0 0 (i32x4.extmul_low_i16x8_s (i64x2.splat (local.get $x)) (i64x2.splat (local.get $y))) (i32x4.extmul_low_i16x8_s (i64x2.splat (local.get $x)) (i64x2.splat (local.get $y))))))
          (br $mxd))
          ;; 18 pmulhuw
          (local.set $q (i64x2.extract_lane 0 (i8x16.shuffle 2 3 6 7 10 11 14 15 0 0 0 0 0 0 0 0 (i32x4.extmul_low_i16x8_u (i64x2.splat (local.get $x)) (i64x2.splat (local.get $y))) (i32x4.extmul_low_i16x8_u (i64x2.splat (local.get $x)) (i64x2.splat (local.get $y))))))
          (br $mxd))
          ;; 19 pmullw
          (local.set $q (i64x2.extract_lane 0 (i16x8.mul (i64x2.splat (local.get $x)) (i64x2.splat (local.get $y)))))
          (br $mxd))
          ;; 32 paddb
          (local.set $q (i64x2.extract_lane 0 (i8x16.add (i64x2.splat (local.get $x)) (i64x2.splat (local.get $y)))))
          (br $mxd))
          ;; 33 paddw
          (local.set $q (i64x2.extract_lane 0 (i16x8.add (i64x2.splat (local.get $x)) (i64x2.splat (local.get $y)))))
          (br $mxd))
          ;; 34 paddd
          (local.set $q (i64x2.extract_lane 0 (i32x4.add (i64x2.splat (local.get $x)) (i64x2.splat (local.get $y)))))
          (br $mxd))
          ;; 36 psubb
          (local.set $q (i64x2.extract_lane 0 (i8x16.sub (i64x2.splat (local.get $x)) (i64x2.splat (local.get $y)))))
          (br $mxd))
          ;; 37 psubw
          (local.set $q (i64x2.extract_lane 0 (i16x8.sub (i64x2.splat (local.get $x)) (i64x2.splat (local.get $y)))))
          (br $mxd))
          ;; 38 psubd
          (local.set $q (i64x2.extract_lane 0 (i32x4.sub (i64x2.splat (local.get $x)) (i64x2.splat (local.get $y)))))
          (br $mxd))
          ;; 40 paddsb
          (local.set $q (i64x2.extract_lane 0 (i8x16.add_sat_s (i64x2.splat (local.get $x)) (i64x2.splat (local.get $y)))))
          (br $mxd))
          ;; 41 paddsw
          (local.set $q (i64x2.extract_lane 0 (i16x8.add_sat_s (i64x2.splat (local.get $x)) (i64x2.splat (local.get $y)))))
          (br $mxd))
          ;; 44 psubsb
          (local.set $q (i64x2.extract_lane 0 (i8x16.sub_sat_s (i64x2.splat (local.get $x)) (i64x2.splat (local.get $y)))))
          (br $mxd))
          ;; 45 psubsw
          (local.set $q (i64x2.extract_lane 0 (i16x8.sub_sat_s (i64x2.splat (local.get $x)) (i64x2.splat (local.get $y)))))
          (br $mxd))
          ;; 48 paddusb
          (local.set $q (i64x2.extract_lane 0 (i8x16.add_sat_u (i64x2.splat (local.get $x)) (i64x2.splat (local.get $y)))))
          (br $mxd))
          ;; 49 paddusw
          (local.set $q (i64x2.extract_lane 0 (i16x8.add_sat_u (i64x2.splat (local.get $x)) (i64x2.splat (local.get $y)))))
          (br $mxd))
          ;; 52 psubusb
          (local.set $q (i64x2.extract_lane 0 (i8x16.sub_sat_u (i64x2.splat (local.get $x)) (i64x2.splat (local.get $y)))))
          (br $mxd))
          ;; 53 psubusw
          (local.set $q (i64x2.extract_lane 0 (i16x8.sub_sat_u (i64x2.splat (local.get $x)) (i64x2.splat (local.get $y)))))
          (br $mxd))
          ;; 56 pcmpeqb
          (local.set $q (i64x2.extract_lane 0 (i8x16.eq (i64x2.splat (local.get $x)) (i64x2.splat (local.get $y)))))
          (br $mxd))
          ;; 57 pcmpeqw
          (local.set $q (i64x2.extract_lane 0 (i16x8.eq (i64x2.splat (local.get $x)) (i64x2.splat (local.get $y)))))
          (br $mxd))
          ;; 58 pcmpeqd
          (local.set $q (i64x2.extract_lane 0 (i32x4.eq (i64x2.splat (local.get $x)) (i64x2.splat (local.get $y)))))
          (br $mxd))
          ;; 60 pcmpgtb
          (local.set $q (i64x2.extract_lane 0 (i8x16.gt_s (i64x2.splat (local.get $x)) (i64x2.splat (local.get $y)))))
          (br $mxd))
          ;; 61 pcmpgtw
          (local.set $q (i64x2.extract_lane 0 (i16x8.gt_s (i64x2.splat (local.get $x)) (i64x2.splat (local.get $y)))))
          (br $mxd))
          ;; 62 pcmpgtd
          (local.set $q (i64x2.extract_lane 0 (i32x4.gt_s (i64x2.splat (local.get $x)) (i64x2.splat (local.get $y)))))
          (br $mxd))
          ;; 64 pminub
          (local.set $q (i64x2.extract_lane 0 (i8x16.min_u (i64x2.splat (local.get $x)) (i64x2.splat (local.get $y)))))
          (br $mxd))
          ;; 68 pmaxub
          (local.set $q (i64x2.extract_lane 0 (i8x16.max_u (i64x2.splat (local.get $x)) (i64x2.splat (local.get $y)))))
          (br $mxd))
          ;; 73 pminsw
          (local.set $q (i64x2.extract_lane 0 (i16x8.min_s (i64x2.splat (local.get $x)) (i64x2.splat (local.get $y)))))
          (br $mxd))
          ;; 77 pmaxsw
          (local.set $q (i64x2.extract_lane 0 (i16x8.max_s (i64x2.splat (local.get $x)) (i64x2.splat (local.get $y)))))
          (br $mxd))
          ;; 80 pavgb
          (local.set $q (i64x2.extract_lane 0 (i8x16.avgr_u (i64x2.splat (local.get $x)) (i64x2.splat (local.get $y)))))
          (br $mxd))
          ;; 81 pavgw
          (local.set $q (i64x2.extract_lane 0 (i16x8.avgr_u (i64x2.splat (local.get $x)) (i64x2.splat (local.get $y)))))
          (br $mxd))
          ;; 35 paddq
          (local.set $q (i64.add (local.get $x) (local.get $y)))
          (br $mxd))
          ;; 39 psubq
          (local.set $q (i64.sub (local.get $x) (local.get $y)))
          (br $mxd))
          ;; 129 psllw
          (local.set $ga (select (i32.const 255) (i32.wrap_i64 (local.get $y)) (i64.gt_u (local.get $y) (i64.const 255))))
          (local.set $q (i64.const 0))
          (if (i32.lt_u (local.get $ga) (i32.const 16)) (then (local.set $q (i64x2.extract_lane 0 (i16x8.shl (i64x2.splat (local.get $x)) (local.get $ga))))))
          (br $mxd))
          ;; 130 pslld
          (local.set $ga (select (i32.const 255) (i32.wrap_i64 (local.get $y)) (i64.gt_u (local.get $y) (i64.const 255))))
          (local.set $q (i64.const 0))
          (if (i32.lt_u (local.get $ga) (i32.const 32)) (then (local.set $q (i64x2.extract_lane 0 (i32x4.shl (i64x2.splat (local.get $x)) (local.get $ga))))))
          (br $mxd))
          ;; 131 psllq
          (local.set $ga (select (i32.const 255) (i32.wrap_i64 (local.get $y)) (i64.gt_u (local.get $y) (i64.const 255))))
          (local.set $q (i64.const 0))
          (if (i32.lt_u (local.get $ga) (i32.const 64)) (then (local.set $q (i64.shl (local.get $x) (i64.extend_i32_u (local.get $ga))))))
          (br $mxd))
          ;; 133 psrlw
          (local.set $ga (select (i32.const 255) (i32.wrap_i64 (local.get $y)) (i64.gt_u (local.get $y) (i64.const 255))))
          (local.set $q (i64.const 0))
          (if (i32.lt_u (local.get $ga) (i32.const 16)) (then (local.set $q (i64x2.extract_lane 0 (i16x8.shr_u (i64x2.splat (local.get $x)) (local.get $ga))))))
          (br $mxd))
          ;; 134 psrld
          (local.set $ga (select (i32.const 255) (i32.wrap_i64 (local.get $y)) (i64.gt_u (local.get $y) (i64.const 255))))
          (local.set $q (i64.const 0))
          (if (i32.lt_u (local.get $ga) (i32.const 32)) (then (local.set $q (i64x2.extract_lane 0 (i32x4.shr_u (i64x2.splat (local.get $x)) (local.get $ga))))))
          (br $mxd))
          ;; 135 psrlq
          (local.set $ga (select (i32.const 255) (i32.wrap_i64 (local.get $y)) (i64.gt_u (local.get $y) (i64.const 255))))
          (local.set $q (i64.const 0))
          (if (i32.lt_u (local.get $ga) (i32.const 64)) (then (local.set $q (i64.shr_u (local.get $x) (i64.extend_i32_u (local.get $ga))))))
          (br $mxd))
          ;; 137 psraw
          (local.set $ga (select (i32.const 255) (i32.wrap_i64 (local.get $y)) (i64.gt_u (local.get $y) (i64.const 255))))
          (if (i32.ge_u (local.get $ga) (i32.const 16)) (then (local.set $ga (i32.const 15))))
          (local.set $q (i64x2.extract_lane 0 (i16x8.shr_s (i64x2.splat (local.get $x)) (local.get $ga))))
          (br $mxd))
          ;; 138 psrad
          (local.set $ga (select (i32.const 255) (i32.wrap_i64 (local.get $y)) (i64.gt_u (local.get $y) (i64.const 255))))
          (if (i32.ge_u (local.get $ga) (i32.const 32)) (then (local.set $ga (i32.const 31))))
          (local.set $q (i64x2.extract_lane 0 (i32x4.shr_s (i64x2.splat (local.get $x)) (local.get $ga))))
          (br $mxd))
        (unreachable))
        (mx-put (i32.load offset=8 (local.get $pc)))
        (local.set $pc (i32.add (local.get $pc) (i32.const 20))) (br $L))
        ;; 76 MXFROM32 d a
        (local.set $q (i64.extend_i32_u (i32.load (i32.load offset=8 (local.get $pc)))))
        (mx-put (i32.load offset=4 (local.get $pc)))
        (local.set $pc (i32.add (local.get $pc) (i32.const 12))) (br $L))
        ;; 77 MXTO32 d a (movd r32,mm; 07e emits it for nothing else)
        (br_if $svc (mx-bad (i32.load offset=8 (local.get $pc))))
        (i32.store (i32.load offset=4 (local.get $pc))
          (i32.wrap_i64 (i64.load (i32.load offset=8 (local.get $pc)))))
        (mx-enter)
        (local.set $pc (i32.add (local.get $pc) (i32.const 12))) (br $L))
        ;; 78 STRSTEP4 src dst. Reading DF at execution time also covers an
        ;; existing program entered later with the opposite direction flag.
        ;; These integer additions deliberately leave the lazy flags alone.
        (local.set $v (select (i32.const -4) (i32.const 4) (global.get $df)))
        (i32.store (i32.load offset=4 (local.get $pc))
          (i32.add (i32.load (i32.load offset=4 (local.get $pc))) (local.get $v)))
        (i32.store (i32.load offset=8 (local.get $pc))
          (i32.add (i32.load (i32.load offset=8 (local.get $pc))) (local.get $v)))
        (local.set $pc (i32.add (local.get $pc) (i32.const 12))) (br $L))
        ;; 81 JTBL i n x -- a switch's table jump (07e $uc_emit_jtbl): an
        ;; index below n takes the index-th of the n GOTOs that follow, and
        ;; the arm there checks the entry it loaded; any other index goes to
        ;; x. A layout jump: no x86 transfer, no block spent.
        (local.set $v (i32.load (i32.load offset=4 (local.get $pc))))
        (if (i32.lt_u (local.get $v) (i32.load offset=8 (local.get $pc)))
          (then (local.set $pc (i32.load offset=20 (i32.add (local.get $pc) (i32.shl (local.get $v) (i32.const 3))))))
          (else (local.set $pc (i32.load offset=12 (local.get $pc)))))
        (br $L))
        ;; 82 COPY d s n w wd ws x. The extent is [p - back, p - back + bytes)
        ;; for both pointers, back = bytes - w when DF walks down. Any doubt
        ;; -- a count past 1M elements, an extent not wholly inside its
        ;; window, overlapping source and destination (x86 order then
        ;; matters) -- is $uop_bulk_slow's.
        $A82)
        ;; 83 FILL d v n w wd x. Every element is the same value, so the order
        ;; they are written in cannot show: one memory.fill for a value that
        ;; is one repeated byte, else the first element and doubling copies.
        $A83)
        ;; 84 WORK n: a trace's exit stub, just before its EXIT: the x86
        ;; instructions the path to this exit retired at the least (07e
        ;; $uc_exit_work). The enter op sums it into the header's +32 for the
        ;; poor test. No block, no state.
        (global.set $uop_xwork (i32.load offset=4 (local.get $pc)))
        (local.set $pc (i32.add (local.get $pc) (i32.const 8))) (br $L))
        ;; 85 MCOPY d s n v wd ws x: n dwords from [s] to [d], forward,
        ;; element by element in x86 order, registers d and s left alone,
        ;; then v = the last dword written (07e $uc_try_mcopy). The fast arm
        ;; needs both extents inside their windows and no overlap -- then the
        ;; order cannot show and it is one memory.copy -- else $uop_mcopy_slow.
        $A85)
        ;; 86 EMMS: TOP 0 and the x87 tag word cleared, as $th_emms does
        (global.set $fpu_top (i32.const 0))
        (global.set $fpu_tag (i32.const 0))
        (local.set $pc (i32.add (local.get $pc) (i32.const 4))) (br $L))
        ;; 91 XFLD32 code base idx sc disp w x: FLD m32 (with 0x80000 X87N:
        ;; every 91-107 arm is 06's exact state change -- "native x87" above)
        (br_if $svc (local.get $mp))   ;; 06c lazy MMX image ($mp): 06 flushes
        (ux-mem-miss (i32.const 4) (i32.const 4) $WREF $WLO $WSPAN) (br_if $svc (ux-npush-bad))
        (local.set $fa (f64.promote_f32 (f32.load (ux-wa $WDL))))
        (br $xlo))
        ;; 92 XFLD64: FLD m64
        (br_if $svc (local.get $mp))   ;; 06c lazy MMX image ($mp): 06 flushes
        (ux-mem-miss (i32.const 8) (i32.const 4) $WREF $WLO $WSPAN) (br_if $svc (ux-npush-bad))
        (local.set $fa (f64.load (ux-wa $WDL))))
        ;; $xlo: 91 / 92's push of $fa into slot $p. --uop-opt 0x8000000
        ;; XLDOP (07e $uc_x87_insn sets code bit 17): when the op after it
        ;; is 98 / 99 arithmetic (kind 0-3, no pop), run that op's body here
        ;; on $fa straight away -- one slot write, one dispatch -- with
        ;; every check its own arm makes (its window, ZE, PC=24). Any
        ;; of those failing finishes the FLD alone and lets the next op run
        ;; as itself, so the state is the two ops' state either way.
        (block $xl1
          (br_if $xl1 (i32.eqz (i32.and (i32.load offset=4 (local.get $pc)) (i32.const 0x20000))))
          (local.set $c (i32.load offset=36 (local.get $pc)))
          (local.set $k (i32.load offset=32 (local.get $pc)))
          (br_if $xl1 (i32.or (i32.ge_u (i32.sub (local.get $k) (i32.const 98)) (i32.const 2))
                              (i32.ne (i32.and (local.get $c) (i32.const 0xC40000)) (i32.const 0))))
          (local.set $pc (i32.add (local.get $pc) (i32.const 32)))
          (if (ux-ea-miss (select (i32.const 8) (i32.const 4) (i32.eq (local.get $k) (i32.const 99))) $WREF $WLO $WSPAN)
            (then (local.set $pc (i32.sub (local.get $pc) (i32.const 32))) (br $xl1)))
          (local.set $fb (if (result f64) (i32.eq (local.get $k) (i32.const 99))
                           (then (f64.load (ux-wa $WDL)))
                           (else (f64.promote_f32 (f32.load (ux-wa $WDL))))))
          (local.set $v (i32.and (i32.shr_u (local.get $c) (i32.const 16)) (i32.const 3)))
          (if (i32.and (i32.and (i32.eq (local.get $v) (i32.const 3))
                                (i32.ne (i32.and (local.get $c) (i32.const 0x100000)) (i32.const 0)))
                       ;; the divisor: m, or ST(0) when swapped (FDIVR)
                       (f64.eq (select (local.get $fa) (local.get $fb)
                                       (i32.ne (i32.and (local.get $c) (i32.const 0x80000)) (i32.const 0)))
                               (f64.const 0)))
            (then (local.set $pc (i32.sub (local.get $pc) (i32.const 32))) (br $xl1)))
          ;; the loaded value, for an FLD alone if PC=24 rounding declines
          (local.set $y (i64.reinterpret_f64 (local.get $fa)))
          (if (i32.and (local.get $c) (i32.const 0x80000))
            (then (local.set $x (i64.reinterpret_f64 (local.get $fa)))
                  (local.set $fa (local.get $fb))
                  (local.set $fb (f64.reinterpret_i64 (local.get $x)))))
          (local.set $fa
            (if (result f64) (i32.eqz (local.get $v)) (then (f64.add (local.get $fa) (local.get $fb)))
            (else (if (result f64) (i32.eq (local.get $v) (i32.const 1))
              (then (f64.mul (local.get $fa) (local.get $fb)))
            (else (if (result f64) (i32.eq (local.get $v) (i32.const 2))
              (then (f64.sub (local.get $fa) (local.get $fb)))
              (else (f64.div (local.get $fa) (local.get $fb)))))))))
          ;; PC=24 rounding the tier cannot do: the FLD alone, as loaded
          (if (ux-pc24-bad)
            (then (local.set $fa (f64.reinterpret_i64 (local.get $y)))
                  (local.set $pc (i32.sub (local.get $pc) (i32.const 32))) (br $xl1))))
        (global.set $fpu_top (local.get $p))
        (ux-wr (local.get $p) (local.get $fa))
        (local.set $pc (i32.add (local.get $pc) (i32.const 32))) (br $L))
        ;; 93 XFILD: FILD m32, or (bit 16) FILD m64 -- $fpu_push of the
        ;; rounded f64, then $phys80_write_i64: the bit clear when the
        ;; integer has at most 53 significant bits (the normalized mantissa's
        ;; low 11 bits zero: $phys80_derived), else the integer's image
        (br_if $svc (local.get $mp))   ;; 06c lazy MMX image ($mp): 06 flushes
        (if (i32.and (i32.load offset=4 (local.get $pc)) (i32.const 0x10000))
          (then
            (ux-mem-miss (i32.const 8) (i32.const 4) $WREF $WLO $WSPAN) (br_if $svc (ux-npush-bad))
            (local.set $y (i64.load (ux-wa $WDL)))
            (global.set $fpu_top (local.get $p))
            (local.set $xe (local.get $p))
            (f64.store (ux-slot (local.get $xe)) (f64.convert_i64_s (local.get $y)))
            (global.set $fpu_ext (i32.and (global.get $fpu_ext) (i32.xor (i32.const 0xFF) (i32.shl (i32.const 1) (local.get $xe)))))
            (global.set $fpu_tag (i32.or (global.get $fpu_tag) (i32.shl (i32.const 1) (local.get $xe))))
            (local.set $xs (select (i32.const 0x8000) (i32.const 0) (i64.lt_s (local.get $y) (i64.const 0))))
            (local.set $x (select (i64.sub (i64.const 0) (local.get $y)) (local.get $y) (i64.lt_s (local.get $y) (i64.const 0))))
            (if (i64.ne (local.get $x) (i64.const 0))
              (then
                (local.set $q (i64.clz (local.get $x)))
                (local.set $x (i64.shl (local.get $x) (local.get $q)))
                (local.set $xs (i32.or (local.get $xs) (i32.sub (i32.const 16446) (i32.wrap_i64 (local.get $q)))))))
            ;; Both modes: Mode B keeps 64-bit integers exact (06 $phys80_write_i64).
            (if (i64.ne (i64.and (local.get $x) (i64.const 0x7FF)) (i64.const 0))
              (then (ux-img-pub)))
            (local.set $pc (i32.add (local.get $pc) (i32.const 32))) (br $L)))
        (ux-mem-miss (i32.const 4) (i32.const 4) $WREF $WLO $WSPAN) (br_if $svc (ux-npush-bad))
        (local.set $fa (f64.convert_i32_s (i32.load (ux-wa $WDL))))
        (global.set $fpu_top (local.get $p))
        (ux-wr (local.get $p) (local.get $fa))
        (local.set $pc (i32.add (local.get $pc) (i32.const 32))) (br $L))
        ;; 94 XFST32: FST / FSTP (bit 16) m32; FST reads the f64 whatever the tag
        (br_if $svc (local.get $mp))   ;; 06c lazy MMX image ($mp): 06 flushes
        (ux-mem-miss (i32.const 4) (i32.const 4) $WREF $WLO $WSPAN)
        (local.set $c (i32.and (i32.load offset=4 (local.get $pc)) (i32.const 0x10000)))
        (local.set $t (global.get $fpu_top))
        (if (local.get $c) (then (br_if $svc (ux-npop-bad))))
        (f32.store (ux-wa $WDL) (f32.demote_f64 (f64.load (ux-slot (local.get $t)))))
        (if (local.get $c) (then (ux-npop)))
        (local.set $pc (i32.add (local.get $pc) (i32.const 32))) (br $L))
        ;; 95 XFST64: FST / FSTP (bit 16) m64
        (br_if $svc (local.get $mp))   ;; 06c lazy MMX image ($mp): 06 flushes
        (ux-mem-miss (i32.const 8) (i32.const 4) $WREF $WLO $WSPAN)
        (local.set $c (i32.and (i32.load offset=4 (local.get $pc)) (i32.const 0x10000)))
        (local.set $t (global.get $fpu_top))
        (if (local.get $c) (then (br_if $svc (ux-npop-bad))))
        (i64.store (ux-wa $WDL) (i64.load (ux-slot (local.get $t))))
        (if (local.get $c) (then (ux-npop)))
        (local.set $pc (i32.add (local.get $pc) (i32.const 32))) (br $L))
        ;; 96 XFIST32: FIST / FISTP (bit 16) m32 from ST(0)'s image as
        ;; $phys80_fist; IE, a PE under --trace-fpu, a missing image or an
        ;; empty pop is 06's
        (br_if $svc (local.get $mp))   ;; 06c lazy MMX image ($mp): 06 flushes
        (ux-mem-miss (i32.const 4) (i32.const 4) $WREF $WLO $WSPAN)
        (local.set $k (i32.and (i32.load offset=4 (local.get $pc)) (i32.const 0x10000)))
        (local.set $t (global.get $fpu_top))
        (br_if $svc (ux-img-get (local.get $t)))
        (if (local.get $k) (then (br_if $svc (ux-npop-bad))))
        (br_if $svc (ux-fist (i64.const 0x80000000)))
        (br_if $svc (i32.and (i32.ne (local.get $xs) (i32.const 0)) (i32.ne (global.get $fpu_trace) (i32.const 0))))
        (i32.store (ux-wa $WDL) (i32.wrap_i64 (local.get $y)))
        (ux-fist-sw)
        (if (local.get $k) (then (ux-npop)))
        (local.set $pc (i32.add (local.get $pc) (i32.const 32))) (br $L))
        ;; 97 XFISTP64: FISTP m64, the same
        (br_if $svc (local.get $mp))   ;; 06c lazy MMX image ($mp): 06 flushes
        (ux-mem-miss (i32.const 8) (i32.const 4) $WREF $WLO $WSPAN)
        (local.set $t (global.get $fpu_top))
        (br_if $svc (ux-img-get (local.get $t)))
        (br_if $svc (ux-npop-bad))
        (br_if $svc (ux-fist (i64.const 0x8000000000000000)))
        (br_if $svc (i32.and (i32.ne (local.get $xs) (i32.const 0)) (i32.ne (global.get $fpu_trace) (i32.const 0))))
        (i64.store (ux-wa $WDL) (local.get $y))
        (ux-fist-sw)
        (ux-npop)
        (local.set $pc (i32.add (local.get $pc) (i32.const 32))) (br $L))
        ;; 98 XARM32: ST(0) op= m32 (D8 /r), or a compare: the operand, then $xar
        (br_if $svc (local.get $mp))   ;; 06c lazy MMX image ($mp): 06 flushes
        (ux-mem-miss (i32.const 4) (i32.const 4) $WREF $WLO $WSPAN)
        (local.set $fb (f64.promote_f32 (f32.load (ux-wa $WDL))))
        (br $xar))
        ;; 99 XARM64: the same with m64 (DC /r)
        (br_if $svc (local.get $mp))   ;; 06c lazy MMX image ($mp): 06 flushes
        (ux-mem-miss (i32.const 8) (i32.const 4) $WREF $WLO $WSPAN)
        (local.set $fb (f64.load (ux-wa $WDL)))
        (br $xar))
        ;; 100 XFLDCW: FLDCW m16
        (br_if $svc (ux-ea-miss (i32.const 2) $WREF $WLO $WSPAN))
        (global.set $fpu_cw (i32.load16_u (ux-wa $WDL)))
        (local.set $pc (i32.add (local.get $pc) (i32.const 32))) (br $L))
        ;; 101 XFNSTCW: FNSTCW m16
        (br_if $svc (ux-ea-miss (i32.const 2) $WREF $WLO $WSPAN))
        (i32.store16 (ux-wa $WDL) (global.get $fpu_cw))
        (local.set $pc (i32.add (local.get $pc) (i32.const 32))) (br $L))
        ;; 102 XFLDR code: FLD ST(i) ($phys80_push_copy), the move cheap
        ;; (ux-mv-bad, untested under code bit 17) and no overflow: the f64,
        ;; tagged, bit clear
        (br_if $svc (local.get $mp))   ;; 06c lazy MMX image ($mp): 06 flushes
        (local.set $c (i32.load offset=4 (local.get $pc)))
        (local.set $k (i32.and (i32.add (global.get $fpu_top) (i32.and (local.get $c) (i32.const 7)))
                               (i32.const 7)))
        (if (i32.eqz (i32.and (local.get $c) (i32.const 0x20000)))
          (then (br_if $svc (ux-mv-bad (local.get $k)))))
        (br_if $svc (ux-npush-bad))
        (local.set $fa (f64.load (ux-slot (local.get $k))))
        (global.set $fpu_top (local.get $p))
        (ux-wr (local.get $p) (local.get $fa))
        (local.set $pc (i32.add (local.get $pc) (i32.const 8))) (br $L))
        ;; 103 XFXCH code: FXCH ST(i) ($phys80_exchange), both moves cheap
        ;; (ux-mv-bad): the f64s swap, tags stay, both bits stay clear, C1
        ;; cleared. Code bit 17 (Mode B): no test, both bits cleared.
        (br_if $svc (local.get $mp))   ;; 06c lazy MMX image ($mp): 06 flushes
        (local.set $c (i32.load offset=4 (local.get $pc)))
        (local.set $t (global.get $fpu_top))
        (local.set $k (i32.and (i32.add (local.get $t) (i32.and (local.get $c) (i32.const 7)))
                               (i32.const 7)))
        (if (i32.and (local.get $c) (i32.const 0x20000))
          (then (global.set $fpu_ext (i32.and (global.get $fpu_ext)
                  (i32.xor (i32.const 0xFF) (i32.or (i32.shl (i32.const 1) (local.get $t))
                                                    (i32.shl (i32.const 1) (local.get $k)))))))
          (else (br_if $svc (i32.or (ux-mv-bad (local.get $t)) (ux-mv-bad (local.get $k))))))
        (local.set $x (i64.load (ux-slot (local.get $t))))
        (i64.store (ux-slot (local.get $t)) (i64.load (ux-slot (local.get $k))))
        (i64.store (ux-slot (local.get $k)) (local.get $x))
        (global.set $fpu_sw (i32.and (global.get $fpu_sw) (i32.const 0xFDFF)))
        (local.set $pc (i32.add (local.get $pc) (i32.const 8))) (br $L))
        ;; 104 XFSTR code: FST ST(i), or FSTP ST(i) (reg 3, code bit 4)
        ;; ($phys80_copy_logical, then $fpu_pop), the move cheap: ST(i) gets
        ;; ST(0)'s f64, tagged, bit clear
        (br_if $svc (local.get $mp))   ;; 06c lazy MMX image ($mp): 06 flushes
        (local.set $t (global.get $fpu_top))
        (if (i32.eqz (i32.and (i32.load offset=4 (local.get $pc)) (i32.const 0x20000)))
          (then (br_if $svc (ux-mv-bad (local.get $t)))))
        (local.set $c (i32.and (i32.load offset=4 (local.get $pc)) (i32.const 0x10)))
        (if (local.get $c) (then (br_if $svc (ux-npop-bad))))
        (ux-wr (i32.and (i32.add (local.get $t) (i32.and (i32.load offset=4 (local.get $pc)) (i32.const 7))) (i32.const 7))
               (f64.load (ux-slot (local.get $t))))
        (if (local.get $c) (then (ux-npop)))
        (local.set $pc (i32.add (local.get $pc) (i32.const 8))) (br $L))
        ;; 105 XARR code: register arithmetic or compare with ST(rm), then $xar
        (br_if $svc (local.get $mp))   ;; 06c lazy MMX image ($mp): 06 flushes
        (local.set $fb (f64.load (ux-slot (i32.and (i32.add (global.get $fpu_top)
                                                            (i32.and (i32.load offset=4 (local.get $pc)) (i32.const 7)))
                                                   (i32.const 7))))))
        ;; $xar: ST(0) with $fb (the other operand), the code word's kind.
        ;; Everything that can send the op to 06 is tested before any write.
        (local.set $c (i32.load offset=4 (local.get $pc)))
        (local.set $t (global.get $fpu_top))
        (local.set $k (global.get $fpu_tag))
        (local.set $fa (f64.load (ux-slot (local.get $t))))
        (local.set $n (i32.and (i32.shr_u (local.get $c) (i32.const 22)) (i32.const 3)))
        (if (local.get $n)
          (then
            (br_if $svc (i32.eqz (i32.and (i32.shr_u (local.get $k) (local.get $t)) (i32.const 1))))
            (br_if $svc (i32.and (i32.eq (local.get $n) (i32.const 2))
                                 (i32.eqz (i32.and (i32.shr_u (local.get $k)
                                                              (i32.and (i32.add (local.get $t) (i32.const 1)) (i32.const 7)))
                                                   (i32.const 1)))))))
        (local.set $v (i32.and (i32.shr_u (local.get $c) (i32.const 16)) (i32.const 7)))
        (if (i32.eq (local.get $v) (i32.const 4))
          (then
            ;; $phys80_compare on the images (ST(0)'s and ST(rm)'s, or the
            ;; m32/m64 operand's as it derives it): only when it would answer,
            ;; i.e. both tagged and imaged, canonical, no NaN, infinity or
            ;; denormal (its DE and its f64 fallback are 06's). C1 cleared.
            (br_if $svc (i32.eqz (i32.and (i32.shr_u (local.get $k) (local.get $t)) (i32.const 1))))
            ;; (a stale image is derived here, not published: ux-img-get)
            (if (i32.and (local.get $c) (i32.const 0x1000000))
              (then
                (local.set $p (i32.and (i32.add (local.get $t) (i32.and (local.get $c) (i32.const 7))) (i32.const 7)))
                (br_if $svc (i32.eqz (i32.and (i32.shr_u (local.get $k) (local.get $p)) (i32.const 1))))
                (br_if $svc (ux-img-get (local.get $p)))
                (local.set $xz (local.get $xu))
                (local.set $xs (local.get $xe))
                (br_if $svc (ux-img-get (local.get $t))))
              (else
                (br_if $svc (ux-img-get (local.get $t)))
                (local.set $x (i64.reinterpret_f64 (local.get $fb)))
                (local.set $xs (i32.and (i32.wrap_i64 (i64.shr_u (local.get $x) (i64.const 48))) (i32.const 0x8000)))
                (local.set $xm (i32.and (i32.wrap_i64 (i64.shr_u (local.get $x) (i64.const 52))) (i32.const 2047)))
                (br_if $svc (i32.eq (local.get $xm) (i32.const 2047)))
                (local.set $xz (i64.and (local.get $x) (i64.const 0xFFFFFFFFFFFFF)))
                ;; an f64 denormal operand is a denormal image: 06's
                (br_if $svc (i32.and (i32.eqz (local.get $xm)) (i64.ne (local.get $xz) (i64.const 0))))
                (if (local.get $xm)
                  (then (local.set $xz (i64.or (i64.const 0x8000000000000000) (i64.shl (local.get $xz) (i64.const 11))))
                        (local.set $xs (i32.or (local.get $xs) (i32.add (local.get $xm) (i32.const 15360))))))))
            ;; canonical zero (E=0, mantissa 0) or normal finite (0<E<7FFF, J=1)
            (local.set $xm (i32.and (local.get $xe) (i32.const 32767)))
            (local.set $xr (i32.and (local.get $xs) (i32.const 32767)))
            (br_if $svc (i32.or
              (select (i64.ne (local.get $xu) (i64.const 0))
                      (i32.or (i32.eq (local.get $xm) (i32.const 32767)) (i64.ge_s (local.get $xu) (i64.const 0)))
                      (i32.eqz (local.get $xm)))
              (select (i64.ne (local.get $xz) (i64.const 0))
                      (i32.or (i32.eq (local.get $xr) (i32.const 32767)) (i64.ge_s (local.get $xz) (i64.const 0)))
                      (i32.eqz (local.get $xr)))))
            ;; the relation: C0 below, C3 equal, nothing above
            (local.set $v
              (if (result i32) (i32.and (i64.eqz (local.get $xu)) (i64.eqz (local.get $xz)))
                (then (i32.const 0x4000))
                (else (if (result i32) (i32.ne (i32.and (local.get $xe) (i32.const 0x8000)) (i32.and (local.get $xs) (i32.const 0x8000)))
                  (then (select (i32.const 0x0100) (i32.const 0) (i32.and (local.get $xe) (i32.const 0x8000))))
                  (else (if (result i32) (i32.and (i32.eq (local.get $xm) (local.get $xr)) (i64.eq (local.get $xu) (local.get $xz)))
                    (then (i32.const 0x4000))
                    (else (select (i32.const 0x0100) (i32.const 0)
                            (i32.xor (i32.or (i32.lt_u (local.get $xm) (local.get $xr))
                                             (i32.and (i32.eq (local.get $xm) (local.get $xr)) (i64.lt_u (local.get $xu) (local.get $xz))))
                                     (i32.ne (i32.and (local.get $xe) (i32.const 0x8000)) (i32.const 0)))))))))))
            (global.set $fpu_sw (i32.or (i32.and (global.get $fpu_sw) (i32.const 0xB8FF)) (local.get $v))))
          (else
            ;; x, y = $fa, $fb, swapped by bit 19
            (if (i32.and (local.get $c) (i32.const 0x80000))
              (then (local.set $fa (local.get $fb))
                    (local.set $fb (f64.load (ux-slot (local.get $t))))))
            ;; $fpu_arith's ZE: a zero divisor
            (br_if $svc (i32.and (i32.and (i32.eq (local.get $v) (i32.const 3))
                                          (i32.ne (i32.and (local.get $c) (i32.const 0x100000)) (i32.const 0)))
                                 (f64.eq (local.get $fb) (f64.const 0))))
            (local.set $fa
              (if (result f64) (i32.eqz (local.get $v)) (then (f64.add (local.get $fa) (local.get $fb)))
              (else (if (result f64) (i32.eq (local.get $v) (i32.const 1))
                (then (f64.mul (local.get $fa) (local.get $fb)))
              (else (if (result f64) (i32.eq (local.get $v) (i32.const 2))
                (then (f64.sub (local.get $fa) (local.get $fb)))
                (else (f64.div (local.get $fa) (local.get $fb)))))))))
            ;; A NaN result must use the threaded register arithmetic site:
            ;; Wasm permits payload/sign choices which host optimization can
            ;; change between sites. No slot, tag, image or pop has changed.
            (br_if $svc (i32.and (i32.ne (i32.and (local.get $c) (i32.const 0x1000000)) (i32.const 0))
                                 (f64.ne (local.get $fa) (local.get $fa))))
            ;; $fpu_pc24's PC=24 rounding, or 06 where the tier's cannot
            (br_if $svc (ux-pc24-bad))
            (ux-wr (select (i32.and (i32.add (local.get $t) (i32.and (local.get $c) (i32.const 7))) (i32.const 7))
                           (local.get $t)
                           (i32.and (local.get $c) (i32.const 0x200000)))
                   (local.get $fa))))
        (if (local.get $n)
          (then (ux-npop)
                (if (i32.eq (local.get $n) (i32.const 2)) (then (ux-npop)))))
        (local.set $pc (i32.add (local.get $pc)
                                (select (i32.const 8) (i32.const 32) (i32.and (local.get $c) (i32.const 0x1000000)))))
        ;; --uop-opt 0x100000 X87CB: a compare whose code word has bit 25
        ;; (07e $uc_cb_hoist_rec / $uc_cond) is followed by 143 XSWSAHF,
        ;; 58 CHK x, 9 ANDI t EAX m and 21 BNEZ / 22 BEQZ t: run their bodies
        ;; here, in their order, with their writes (AX, SW, the flag record,
        ;; t), CHK's exit and BNEZ's one-block charge, instead of four more
        ;; dispatches. The ops are checked as they lie in the program, so
        ;; any other sequence runs unfused. Call-free ($get_of is ux-of).
        (if (i32.and (local.get $c) (i32.const 0x2000000))
          (then
            (if (i32.and
                  (i32.and (i32.eq (i32.load (local.get $pc)) (i32.const 143))
                           (i32.and (i32.eq (i32.load offset=4 (local.get $pc)) (i32.const 58))
                                    (i32.eq (i32.load offset=12 (local.get $pc)) (i32.const 9))))
                  (i32.and (i32.and (i32.eq (i32.load offset=20 (local.get $pc)) (global.get $reg_base))
                                    (i32.lt_u (i32.sub (i32.load offset=28 (local.get $pc)) (i32.const 21)) (i32.const 2)))
                           (i32.eq (i32.load offset=32 (local.get $pc)) (i32.load offset=16 (local.get $pc)))))
              (then
                (ux-swsahf)
                (if (uop-transfer-stop)
                  (then (local.set $pc (i32.load offset=8 (local.get $pc))) (br $L)))
                (local.set $v (i32.and (i32.load (global.get $reg_base)) (i32.load offset=24 (local.get $pc))))
                (i32.store (i32.load offset=16 (local.get $pc)) (local.get $v))
                (local.set $budget (i32.sub (local.get $budget) (i32.const 1)))
                (local.set $pc
                  (select (i32.load offset=36 (local.get $pc)) (i32.add (local.get $pc) (i32.const 40))
                          (i32.xor (i32.ne (local.get $v) (i32.const 0))
                                   (i32.eq (i32.load offset=28 (local.get $pc)) (i32.const 22)))))))))
        (br $L))
        (br $svc))
        ;; 107 XFNSTSW code: FNSTSW AX
        (global.set $fpu_sw (i32.or (i32.and (global.get $fpu_sw) (i32.const 0xC7FF))
                                    (i32.shl (global.get $fpu_top) (i32.const 11))))
        (i32.store16 (global.get $reg_base) (global.get $fpu_sw))
        (local.set $pc (i32.add (local.get $pc) (i32.const 8))) (br $L))
        ;; 108 SSER code h
        $A108)
        ;; 109 SSEM / 110 SSEMS code base idx sc|h<<8 disp w x: the access
        ;; proved in its window, else the service op re-guards or exits
        $A109)
        ;; 112 RETX a imm x s -- --uop-opt 0x800: a RET whose address (a, read
        ;; from [esp]) no call in the program named. What $th_ret does
        ;; besides the pop goes to threaded code at the RET (x, ESP untouched):
        ;; address 0, and the thread-return, null-transfer, call-stack and
        ;; callback-feed recorders. Otherwise the pending seam, ESP += 4 + imm,
        ;; and on to s, the stub that materializes the flags for EXITR.
        (local.set $v (i32.load (i32.load offset=4 (local.get $pc))))
        ;; The thread-return recorder needs only the RET at its frame (ESP ==
        ;; the slot); a thread's other RETs stay here.
        (if (i32.or (i32.or (i32.eqz (local.get $v))
                            (i32.and (i32.ne (global.get $thread_return_slot) (i32.const 0))
                                     (i32.eq (global.get $thread_return_slot) (i32.load offset=16 (global.get $reg_base)))))
                    (i32.or (i32.ne (global.get $null_transfer_on) (i32.const 0))
                            (i32.or (i32.ne (global.get $cs_enabled) (i32.const 0))
                                    (i32.ne (global.get $callback_feed_enabled) (i32.const 0)))))
          (then (local.set $pc (i32.load offset=12 (local.get $pc))) (br $L)))
        ;; an armed pending observer needs $pending_pop (a call): the whole
        ;; arm runs again in $uop_cold_op, nothing written yet
        (br_if $svc (i32.or (global.get $nsm_depth) (i32.or (global.get $dao_status) (global.get $pending_armed))))
        (i32.store offset=16 (global.get $reg_base)
          (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.add (i32.const 4) (i32.load offset=8 (local.get $pc)))))
        (local.set $pc (i32.load offset=16 (local.get $pc)))
        (br $L))
        ;; 113 EXITR a -- leave to the address in a as the RET's transfer:
        ;; one block spent, as $branch_end would; none left, and threaded
        ;; code would stop the batch at that address (EXITB's form). With
        ;; blocks left, $uop_run (io kind 3) continues in the program
        ;; compiled at that address that its enter op would run
        ;; ($uop_ret_chain, a call): the same charge, without the round trip
        ;; through $branch_end and the enter.
        $E113
        (if (i32.gt_s (local.get $budget) (i32.const 0))
          (then (global.set $uop_io_kind (i32.const 3))
                (global.set $uop_io_budget (i32.sub (local.get $budget) (i32.const 1))))
          (else (global.set $uop_io_kind (i32.const 0))
                (global.set $uop_bexit (i32.const 1))
                (global.set $uop_io_budget (i32.const 0))))
        (return (local.get $pc)))
        ;; 115 BSWAP d a -- d = a with its bytes reversed ($th_bswap; no
        ;; flags). Two rotates and a mask pair.
        (local.set $v (i32.load (i32.load offset=8 (local.get $pc))))
        (i32.store (i32.load offset=4 (local.get $pc))
          (i32.or (i32.and (i32.rotl (local.get $v) (i32.const 8)) (i32.const 0x00FF00FF))
                  (i32.and (i32.rotr (local.get $v) (i32.const 8)) (i32.const 0xFF00FF00))))
        (local.set $pc (i32.add (local.get $pc) (i32.const 12))) (br $L))
        ;; 116 ROTF cf of n -- a rotate's flags ($set_flags_rotate): CF and OF
        ;; are cf and of, ZF/SF/PF/AF the incoming record's, read as $get_zf /
        ;; $get_sf / $get_pf / $get_af read them, packed into exact raw mode 9.
        ;; A count n of 0 leaves the incoming record alone.
        (if (i32.load (i32.load offset=12 (local.get $pc)))
          (then
            (local.set $k (global.get $flag_op))
            (local.set $t (global.get $flag_res))
            (local.set $v (global.get $flag_a))
            ;; SF into bit 3, PF bit 1, AF bit 2 of $p
            (local.set $p
              (if (result i32) (i32.eq (local.get $k) (i32.const 9))
                (then (i32.and (local.get $v) (i32.const 14)))
                (else
                  (i32.or
                    (i32.or (i32.shl (i32.and (i32.shr_u (local.get $t) (global.get $flag_sign_shift)) (i32.const 1)) (i32.const 3))
                            (i32.shl (i32.eqz (i32.and (i32.popcnt (i32.and (local.get $t) (i32.const 0xFF))) (i32.const 1)))
                                     (i32.const 1)))
                    (select
                      (i32.and (i32.shr_u (i32.xor (i32.xor (local.get $v) (global.get $flag_b)) (local.get $t)) (i32.const 2))
                               (i32.const 4))
                      (i32.const 0)
                      (i32.or (i32.lt_u (i32.sub (local.get $k) (i32.const 1)) (i32.const 2))
                              (i32.lt_u (i32.sub (local.get $k) (i32.const 4)) (i32.const 2))))))))
            (global.set $flag_op (i32.const 9))
            (global.set $flag_sign_shift (i32.const 31))
            (global.set $flag_a (i32.or (local.get $p)
                                        (i32.and (i32.load (i32.load offset=4 (local.get $pc))) (i32.const 1))))
            (global.set $flag_b (i32.and (i32.load (i32.load offset=8 (local.get $pc))) (i32.const 1)))
            (global.set $flag_res
              (select (i32.const 0)
                      (select (i32.const 0x80008081) (i32.const 1) (i32.and (local.get $p) (i32.const 8)))
                      (i32.eqz (local.get $t))))))
        (local.set $pc (i32.add (local.get $pc) (i32.const 16))) (br $L))
        ;; 117 PUSH32 s esp - - - w x: STX32 [ESP-4] = s, then ESP -= 4, one
        ;; op (07e $uc_esp_step). The layout is STX32's; the compiler fuses
        ;; only base ESP, no index, disp -4, so idx/sc/disp are not read. s
        ;; is read before ESP moves (push esp stores the old ESP), and ESP
        ;; moves only after the store: a miss or deopt re-runs the push.
        (local.set $n (i32.load offset=8 (local.get $pc)))
        (local.set $ga (i32.sub (i32.load (local.get $n)) (i32.const 4)))
        (local.set $w (i32.load offset=24 (local.get $pc))) $WREF
        (if (i32.gt_u (i32.sub (local.get $ga) $WLO)
                      (i32.sub $WSPAN (i32.const 4)))
          (then (br $miss)))
        (i32.store (i32.add (local.get $ga) $WDL)
          (i32.load (i32.load offset=4 (local.get $pc))))
        (i32.store (local.get $n) (local.get $ga))
        (local.set $pc (i32.add (local.get $pc) (i32.const 32))) (br $L))
        ;; 118 POP32 d esp - - - w x: LDX32 d = [ESP], then ESP += 4 (d is
        ;; never ESP: 07e keeps that pair apart)
        (local.set $n (i32.load offset=8 (local.get $pc)))
        (local.set $ga (i32.load (local.get $n)))
        (local.set $w (i32.load offset=24 (local.get $pc))) $WREF
        (if (i32.gt_u (i32.sub (local.get $ga) $WLO)
                      (i32.sub $WSPAN (i32.const 4)))
          (then (br $miss)))
        (local.set $v (i32.load (i32.add (local.get $ga) $WDL)))
        (i32.store (local.get $n) (i32.add (local.get $ga) (i32.const 4)))
        (i32.store (i32.load offset=4 (local.get $pc)) (local.get $v))
        (local.set $pc (i32.add (local.get $pc) (i32.const 32))) (br $L))
        ;; 119 XPMEM code base idx sc|h<<8 disp w x (109's layout, a miss is
        ;; 109's service op): the packed SSE1 memory forms, subop in code
        ;; bits 8-15, imm8 in bits 16-23, bytes in bits 24-31 -- 30 MOVLPS /
        ;; 4 MOVHPS xmm, m64 (the low / high qword), and the m128 sources of
        ;; ux-ps-op (no alignment check, as 06c's $th_sse_rm): ADD/MUL/DIV/
        ;; SUBPS, AND/ANDN/OR/XORPS, SHUFPS, CMPPS, MIN/MAXPS, UNPCKLPS,
        ;; SQRT/RSQRT/RCPPS.
        (ux-mem-miss (i32.shr_u (i32.load offset=4 (local.get $pc)) (i32.const 24)) (i32.const 1) $WREF $WLO $WSPAN)
        (local.set $k (i32.load offset=4 (local.get $pc)))
        (local.set $n (ux-xm))
        (local.set $c (i32.and (i32.shr_u (local.get $k) (i32.const 8)) (i32.const 0xFF)))
        (if (i32.eq (local.get $c) (i32.const 30))
          (then (i64.store (local.get $n) (i64.load (ux-wa $WDL))))
          (else (if (i32.eq (local.get $c) (i32.const 4))
            (then (i64.store offset=8 (local.get $n) (i64.load (ux-wa $WDL))))
            (else
              (local.set $t (ux-wa $WDL))
              (v128.store (local.get $n)
                (ux-ps-op (local.get $c) (i32.and (i32.shr_u (local.get $k) (i32.const 16)) (i32.const 0xFF))
                          (local.get $n) (local.get $t)))))))
        (local.set $pc (i32.add (local.get $pc) (i32.const 32))) (br $L))
        ;; ---- native SSE (07e $uc_ssen_op, --uop-sse-native) ----
        ;; Each arm is the 06c handler's arm for that subop on the XMM file,
        ;; the same helpers in the same order (see 06c $th_sse_rr / the
        ;; dedicated and --sse-fast handlers), so the result is the threaded
        ;; one bit for bit. Register forms: d s the XMM byte offsets in the
        ;; file, a general register its slot address; k the subop.
        ;; 120 XMOV d s (sub 0: the whole register)
        (v128.store (ux-xd) (v128.load (ux-xs)))
        (local.set $pc (i32.add (local.get $pc) (i32.const 12))) (br $L))
        ;; 121 XMOVSS d s: lane 0, the upper 96 bits kept
        (i32.store (ux-xd) (i32.load (ux-xs)))
        (local.set $pc (i32.add (local.get $pc) (i32.const 12))) (br $L))
        ;; 127 XSSAR d s k: ADDSS 10 / MULSS 11 / DIVSS 13 / SUBSS 14, lane 0
        (local.set $n (ux-xd))
        (ux-ss-arith (i32.load offset=12 (local.get $pc)) (f32.load (ux-xs)))
        (local.set $pc (i32.add (local.get $pc) (i32.const 16))) (br $L))
        ;; 130 XCVTSI2SS d r: lane 0 from the general register's slot
        (f32.store (ux-xd) (f32.convert_i32_s (i32.load (i32.load offset=8 (local.get $pc)))))
        (local.set $pc (i32.add (local.get $pc) (i32.const 12))) (br $L))
        ;; 131 XCVTSI2SD d r: the low qword
        (f64.store (ux-xd) (f64.convert_i32_s (i32.load (i32.load offset=8 (local.get $pc)))))
        (local.set $pc (i32.add (local.get $pc) (i32.const 12))) (br $L))
        ;; 133 XLOGIC d s k: the packed SSE1 register forms, subop in k bits
        ;; 0-7, an imm8 (SHUFPS, CMPPS / CMPSS predicate) in bits 8-15:
        ;; ux-ps-op, every read before the write. MOVMSKPS 32's d is the
        ;; general register's slot, not an XMM offset.
        (local.set $k (i32.load offset=12 (local.get $pc)))
        (if (i32.eq (i32.and (local.get $k) (i32.const 0xFF)) (i32.const 32))
          (then (i32.store (i32.load offset=4 (local.get $pc)) (i32x4.bitmask (v128.load (ux-xs)))))
          (else
            (local.set $n (ux-xd))
            (local.set $t (ux-xs))
            (v128.store (local.get $n)
              (ux-ps-op (i32.and (local.get $k) (i32.const 0xFF)) (i32.shr_u (local.get $k) (i32.const 8))
                        (local.get $n) (local.get $t)))))
        (local.set $pc (i32.add (local.get $pc) (i32.const 16))) (br $L))
        ;; Memory forms, 109's layout (code base idx sc|h<<8 disp w x; the
        ;; XMM register in code bits 4-6): proved in the window, else 109's
        ;; service op runs the handler.
        ;; 134 XMOVSS_LD: m32 into lane 0, bits 32-127 zeroed
        (ux-mem-miss (i32.const 4) (i32.const 1) $WREF $WLO $WSPAN)
        (local.set $n (ux-xm))
        (i32.store (local.get $n) (i32.load (ux-wa $WDL)))
        (i32.store offset=4 (local.get $n) (i32.const 0))
        (i64.store offset=8 (local.get $n) (i64.const 0))
        (local.set $pc (i32.add (local.get $pc) (i32.const 32))) (br $L))
        ;; 135 XMOVSS_ST: lane 0 to m32
        (ux-mem-miss (i32.const 4) (i32.const 1) $WREF $WLO $WSPAN)
        (i32.store (ux-wa $WDL) (i32.load (ux-xm)))
        (local.set $pc (i32.add (local.get $pc) (i32.const 32))) (br $L))
        ;; 136 XMOVSD_LD (MOVSD / MOVQ xmm, m64): the upper qword zeroed
        (ux-mem-miss (i32.const 8) (i32.const 1) $WREF $WLO $WSPAN)
        (local.set $n (ux-xm))
        (i64.store (local.get $n) (i64.load (ux-wa $WDL)))
        (i64.store offset=8 (local.get $n) (i64.const 0))
        (local.set $pc (i32.add (local.get $pc) (i32.const 32))) (br $L))
        ;; 137 XMOVSD_ST: the low qword to m64
        (ux-mem-miss (i32.const 8) (i32.const 1) $WREF $WLO $WSPAN)
        (i64.store (ux-wa $WDL) (i64.load (ux-xm)))
        (local.set $pc (i32.add (local.get $pc) (i32.const 32))) (br $L))
        ;; 138 XLD128 (sub 0, no alignment check, as 06c's mov arm)
        (ux-mem-miss (i32.const 16) (i32.const 1) $WREF $WLO $WSPAN)
        (v128.store (ux-xm) (v128.load (ux-wa $WDL)))
        (local.set $pc (i32.add (local.get $pc) (i32.const 32))) (br $L))
        ;; 139 XST128
        (ux-mem-miss (i32.const 16) (i32.const 1) $WREF $WLO $WSPAN)
        (v128.store (ux-wa $WDL) (v128.load (ux-xm)))
        (local.set $pc (i32.add (local.get $pc) (i32.const 32))) (br $L))
        ;; 140 XSSARM: ADD/MUL/DIV/SUBSS xmm, m32 (subop in code bits 8-15)
        (ux-mem-miss (i32.const 4) (i32.const 1) $WREF $WLO $WSPAN)
        (local.set $n (ux-xm))
        (ux-ss-arith (i32.and (i32.shr_u (i32.load offset=4 (local.get $pc)) (i32.const 8)) (i32.const 0xFF))
                     (f32.load (ux-wa $WDL)))
        (local.set $pc (i32.add (local.get $pc) (i32.const 32))) (br $L))
        ;; 142 XMOVSD d s (sub 37 between registers): the low qword
        (i64.store (ux-xd) (i64.load (ux-xs)))
        (local.set $pc (i32.add (local.get $pc) (i32.const 12))) (br $L))
        ;; 143 XSWSAHF -- --uop-opt 0x10000 V2c: FNSTSW AX (107) then SAHF
        ;; (111) in one op, $load_eflags's raw record built from AH directly.
        ;; OF is the one flag SAHF keeps, read before the record changes;
        ;; DF and the other kept bits round-trip through $build_eflags /
        ;; $load_eflags unchanged, which leaves $eflags_extra masked as it.
        (ux-swsahf)
        (local.set $pc (i32.add (local.get $pc) (i32.const 4))) (br $L))
        ;; 144 RECSUB a b shift mask -- --uop-opt 0x20000 C3: REC 2 a b
        ;; ((a - b) & mask) shift, the SUB (and ANDI) it needed folded in
        (local.set $v (i32.load (i32.load offset=4 (local.get $pc))))
        (local.set $w (i32.load (i32.load offset=8 (local.get $pc))))
        (global.set $flag_op (i32.const 2))
        (global.set $flag_a (local.get $v))
        (global.set $flag_b (local.get $w))
        (global.set $flag_res (i32.and (i32.sub (local.get $v) (local.get $w)) (i32.load offset=16 (local.get $pc))))
        (global.set $flag_sign_shift (i32.load offset=12 (local.get $pc)))
        (local.set $pc (i32.add (local.get $pc) (i32.const 20))) (br $L))
        ;; 145 RECADD r b shift mask: REC 1 ((r - b) & mask) b r shift
        (local.set $v (i32.load (i32.load offset=4 (local.get $pc))))
        (local.set $w (i32.load (i32.load offset=8 (local.get $pc))))
        (global.set $flag_op (i32.const 1))
        (global.set $flag_a (i32.and (i32.sub (local.get $v) (local.get $w)) (i32.load offset=16 (local.get $pc))))
        (global.set $flag_b (local.get $w))
        (global.set $flag_res (local.get $v))
        (global.set $flag_sign_shift (i32.load offset=12 (local.get $pc)))
        (local.set $pc (i32.add (local.get $pc) (i32.const 20))) (br $L))
        ;; 146 RECAND x y shift: REC 3 0 0 (x & y) shift
        (global.set $flag_op (i32.const 3))
        (global.set $flag_a (i32.const 0))
        (global.set $flag_b (i32.const 0))
        (global.set $flag_res (i32.and (i32.load (i32.load offset=4 (local.get $pc)))
                                       (i32.load (i32.load offset=8 (local.get $pc)))))
        (global.set $flag_sign_shift (i32.load offset=12 (local.get $pc)))
        (local.set $pc (i32.add (local.get $pc) (i32.const 16))) (br $L))
        ;; 149 ICHK v x: $uop_icall_refused without the call. A target that is
        ;; nonzero, below 0xFFFE0000, and outside the thunk area -- below
        ;; $thunk_guest_base, or at or past both $thunk_guest_end and the
        ;; reservation's end, where thunk-contains answers 0 without a call --
        ;; passes with no rep-store step pending; anything else is the service op.
        (local.set $v (i32.load (i32.load offset=4 (local.get $pc))))
        (br_if $svc (i32.or
          (i32.or (i32.eqz (i32.and (global.get $uop_s51) (i32.const 2)))
                  (i32.or (i32.eqz (local.get $v)) (i32.ge_u (local.get $v) (i32.const 0xFFFE0000))))
          (i32.or (global.get $rep_store_step)
                  (i32.and (i32.ge_u (local.get $v) (global.get $thunk_guest_base))
                           (i32.or (i32.lt_u (i32.sub (local.get $v) (global.get $thunk_guest_base))
                                             (global.get $THUNK_BASE_SIZE))
                                   (i32.lt_u (local.get $v) (global.get $thunk_guest_end)))))))
        (local.set $pc (i32.add (local.get $pc) (i32.const 12))) (br $L))
        ;; 152-160 (--uop-opt2 0x1 CHKF, 07e $uc_chk_fuse): 58 CHK x and the
        ;; charged branch right after it as one op, the branch's operands
        ;; then x. With no budget left it goes to x, as CHK did (nothing
        ;; else ran in between); otherwise it is the branch, one block spent.
        ;; 152 CJMP t x
        (if (uop-transfer-stop)
          (then (local.set $pc (i32.load offset=8 (local.get $pc))) (br $L)))
        (local.set $budget (i32.sub (local.get $budget) (i32.const 1)))
        (local.set $pc (i32.load offset=4 (local.get $pc)))
        (br $L))
        ;; 153 CBNEZ a t x
        (if (uop-transfer-stop)
          (then (local.set $pc (i32.load offset=12 (local.get $pc))) (br $L)))
        (local.set $budget (i32.sub (local.get $budget) (i32.const 1)))
        (local.set $pc
          (select (i32.load offset=8 (local.get $pc)) (i32.add (local.get $pc) (i32.const 16))
                  (i32.load (i32.load offset=4 (local.get $pc)))))
        (br $L))
        ;; 154 CBEQZ a t x
        (if (uop-transfer-stop)
          (then (local.set $pc (i32.load offset=12 (local.get $pc))) (br $L)))
        (local.set $budget (i32.sub (local.get $budget) (i32.const 1)))
        (local.set $pc
          (select (i32.add (local.get $pc) (i32.const 16)) (i32.load offset=8 (local.get $pc))
                  (i32.load (i32.load offset=4 (local.get $pc)))))
        (br $L))
        ;; 155 CBNE a b t x
        (if (uop-transfer-stop)
          (then (local.set $pc (i32.load offset=16 (local.get $pc))) (br $L)))
        (local.set $budget (i32.sub (local.get $budget) (i32.const 1)))
        (local.set $pc
          (select (i32.load offset=12 (local.get $pc)) (i32.add (local.get $pc) (i32.const 20))
                  (i32.ne (i32.load (i32.load offset=4 (local.get $pc)))
                          (i32.load (i32.load offset=8 (local.get $pc))))))
        (br $L))
        ;; 156 CBLTU a b t x
        (if (uop-transfer-stop)
          (then (local.set $pc (i32.load offset=16 (local.get $pc))) (br $L)))
        (local.set $budget (i32.sub (local.get $budget) (i32.const 1)))
        (local.set $pc
          (select (i32.load offset=12 (local.get $pc)) (i32.add (local.get $pc) (i32.const 20))
                  (i32.lt_u (i32.load (i32.load offset=4 (local.get $pc)))
                            (i32.load (i32.load offset=8 (local.get $pc))))))
        (br $L))
        ;; 157 CBGEU a b t x
        (if (uop-transfer-stop)
          (then (local.set $pc (i32.load offset=16 (local.get $pc))) (br $L)))
        (local.set $budget (i32.sub (local.get $budget) (i32.const 1)))
        (local.set $pc
          (select (i32.load offset=12 (local.get $pc)) (i32.add (local.get $pc) (i32.const 20))
                  (i32.ge_u (i32.load (i32.load offset=4 (local.get $pc)))
                            (i32.load (i32.load offset=8 (local.get $pc))))))
        (br $L))
        ;; 158 CBEQ a b t x
        (if (uop-transfer-stop)
          (then (local.set $pc (i32.load offset=16 (local.get $pc))) (br $L)))
        (local.set $budget (i32.sub (local.get $budget) (i32.const 1)))
        (local.set $pc
          (select (i32.load offset=12 (local.get $pc)) (i32.add (local.get $pc) (i32.const 20))
                  (i32.eq (i32.load (i32.load offset=4 (local.get $pc)))
                          (i32.load (i32.load offset=8 (local.get $pc))))))
        (br $L))
        ;; 159 CBLT a b t x (signed)
        (if (uop-transfer-stop)
          (then (local.set $pc (i32.load offset=16 (local.get $pc))) (br $L)))
        (local.set $budget (i32.sub (local.get $budget) (i32.const 1)))
        (local.set $pc
          (select (i32.load offset=12 (local.get $pc)) (i32.add (local.get $pc) (i32.const 20))
                  (i32.lt_s (i32.load (i32.load offset=4 (local.get $pc)))
                            (i32.load (i32.load offset=8 (local.get $pc))))))
        (br $L))
        ;; 160 CBGE a b t x (signed)
        (if (uop-transfer-stop)
          (then (local.set $pc (i32.load offset=16 (local.get $pc))) (br $L)))
        (local.set $budget (i32.sub (local.get $budget) (i32.const 1)))
        (local.set $pc
          (select (i32.load offset=12 (local.get $pc)) (i32.add (local.get $pc) (i32.const 20))
                  (i32.ge_s (i32.load (i32.load offset=4 (local.get $pc)))
                            (i32.load (i32.load offset=8 (local.get $pc))))))
        (br $L))
      ;; --uop-opt 0x2000000 TLB: the block is proved already ($uop_tlb_slot);
      ;; install it and run the op again. Every access that reaches $miss is
      ;; at most 16 bytes (an SSE m128), so one starting at or below block+0xFFF0 is inside
      ;; the installed window and cannot miss again; one straddling the
      ;; block's end takes the service. Not under the win census, which
      ;; follows every window change.
      (if (i32.and (i32.ne (i32.and (global.get $uop_opt) (i32.const 0x2000000)) (i32.const 0))
                   (i32.and (i32.le_u (i32.and (local.get $ga) (i32.const 0xFFFF)) (i32.const 0xFFF0))
                            (i32.eqz (global.get $uwc_on))))
        (then
          (local.set $t (i32.add (i32.add (global.get $uop_arena) (global.get $uop_wins_off))
            (i32.add (i32.const 0x4000)
              (i32.xor (i32.and (i32.shr_u (local.get $ga) (i32.const 12)) (global.get $uop_tlb_mask))
                       (i32.and (i32.shr_u (local.get $ga) (i32.const 20)) (global.get $uop_tlb_mask2))))))
          (if (i32.and
                (i32.and (i32.eq (i32.load (local.get $t)) (i32.or (i32.and (local.get $ga) (i32.const 0xFFFF0000)) (i32.const 1)))
                         (i32.eq (i32.load offset=12 (local.get $t)) (i32.load (global.get $UOP_WIN_EPOCH))))
                (i32.ge_u (i32.load offset=8 (local.get $t)) (i32.ne (i32.load offset=12 (local.get $w)) (i32.const 0))))
            (then
              ;; lo and delta first, the span last ($uop_reguard_wide's order)
              (i32.store (local.get $w) (i32.and (local.get $ga) (i32.const 0xFFFF0000)))
              (i32.store offset=8 (local.get $w) (i32.load offset=4 (local.get $t)))
              (i32.store offset=4 (local.get $w) (i32.const 0x10000))
              (global.set $uop_tlb_hits (i32.add (global.get $uop_tlb_hits) (i32.const 1)))
              $WINV
              (br $L)))))
      ;; A memory access left its window: $uop_run re-guards (a call).
      (global.set $uop_io_ga (local.get $ga))
      (global.set $uop_io_w (local.get $w))
      (global.set $uop_io_kind (i32.const 2))
      (global.set $uop_io_budget (local.get $budget))
      (return (local.get $pc)))
      ;; --uop-opt 0x004: the pending CALL/RET seams 79/80/87 are no-ops
      ;; while neither observer is armed ($pending_push/$pending_pop/
      ;; $pending_entry return at once), so step over them here instead of
      ;; leaving $uop_fast for each.
      (if (i32.and (i32.ne (i32.and (global.get $uop_opt) (i32.const 4)) (i32.const 0))
                   (i32.eqz (i32.or (global.get $nsm_depth) (i32.or (global.get $dao_status) (global.get $pending_armed)))))
        (then
          (local.set $v (i32.load (local.get $pc)))
          (if (i32.eq (local.get $v) (i32.const 79))
            (then (global.set $uop_opt_seams (i32.add (global.get $uop_opt_seams) (i32.const 1)))
                  (local.set $pc (i32.add (local.get $pc) (i32.const 16))) (br $L)))
          (if (i32.or (i32.eq (local.get $v) (i32.const 80)) (i32.eq (local.get $v) (i32.const 87)))
            (then (global.set $uop_opt_seams (i32.add (global.get $uop_opt_seams) (i32.const 1)))
                  (local.set $pc (i32.add (local.get $pc) (i32.const 12))) (br $L)))))
      ;; An op that needs a call, still at $pc.
      (global.set $uop_io_kind (i32.const 1))
      (global.set $uop_io_budget (local.get $budget))
      (return (local.get $pc)))
    (unreachable))

  ;; The loop $uop_run runs (docs/uop-tier-design.md 27): no histogram
  ;; hook at its head and no arm that calls anything, so neither engine has
  ;; a call site to spill $pc / $budget around. COPY / FILL / MCOPY
  ;; (memory.copy and memory.fill are instance calls in both engines) and
  ;; SSER / SSEM / SSEMS go to $svc, where $uop_run runs the very same arm
  ;; ($uop_cold_arm, the uop-arm-N macros) or 109's service. A COPY of up
  ;; to 1 KB is the exception: copied in place without a call
  ;; (uop-arm-82-inline), only a bigger one goes to $svc.
  (func $uop_fast (param $pc i32) (param $budget i32) (result i32)
    (local $ga i32) (local $w i32) (local $v i32) (local $x i64) (local $y i64) (local $q i64)
    (local $n i32) (local $bw i32) (local $dw i32) (local $sw i32)
    (local $t i32) (local $k i32) (local $p i32) (local $c i32) (local $fa f64) (local $fb f64)
    (local $fs f32)
    (local $xe i32) (local $xs i32) (local $xm i32) (local $xr i32) (local $xu i64) (local $xz i64) (local $xh i64)
    (local $mp i32) (local $cp i32)
    (local.set $mp (global.get $mmx_pend))
    (uop-fast-loop
      (nop) (i32.load (local.get $w)) (i32.load offset=4 (local.get $w)) (i32.load offset=8 (local.get $w)) (nop)
      (global.set $eip (i32.load offset=4 (local.get $pc)))
      (global.set $eip (i32.load offset=4 (local.get $pc)))
      (global.set $eip (i32.load (i32.load offset=4 (local.get $pc))))
      (nop)
      (uop-arm-82-inline) (br $svc) (br $svc) (br $svc) (br $svc)))

  ;; The loop while the op histogram is on ($uop_hist_on): $uop_hist_note at
  ;; the head of every dispatch, and every arm in place, the calling ones too
  ;; (so the histogram counts each op once, where it ran).
  (func $uop_fast_hist (param $pc i32) (param $budget i32) (result i32)
    (local $ga i32) (local $w i32) (local $v i32) (local $x i64) (local $y i64) (local $q i64)
    (local $n i32) (local $bw i32) (local $dw i32) (local $sw i32)
    (local $t i32) (local $k i32) (local $p i32) (local $c i32) (local $fa f64) (local $fb f64)
    (local $fs f32)
    (local $xe i32) (local $xs i32) (local $xm i32) (local $xr i32) (local $xu i64) (local $xz i64) (local $xh i64)
    (local $mp i32)
    (local.set $mp (global.get $mmx_pend))
    (uop-fast-loop
      (nop) (i32.load (local.get $w)) (i32.load offset=4 (local.get $w)) (i32.load offset=8 (local.get $w)) (nop)
      (global.set $eip (i32.load offset=4 (local.get $pc)))
      (global.set $eip (i32.load offset=4 (local.get $pc)))
      (global.set $eip (i32.load (i32.load offset=4 (local.get $pc))))
      (block (if (global.get $uop_hist_on) (then (call $uop_hist_note_pc (local.get $pc))))
             (local.set $mp (global.get $mmx_pend)))
      (uop-arm-82) (uop-arm-83) (uop-arm-85) (uop-arm-108) (uop-arm-109)))

  ;; The arms $uop_fast hands over whole: the arm $uop_fast_hist runs,
  ;; text for text (the uop-arm-N macros), with its exits as they are there:
  ;; done (br $L) returns the next pc, and whatever the fast arm leaves to
  ;; $svc goes to the service $uop_run gives it under every other shape.
  (func $uop_cold_arm (param $pc i32) (result i32)
    (local $ga i32) (local $w i32) (local $v i32) (local $x i64) (local $y i64) (local $q i64)
    (local $n i32) (local $bw i32) (local $dw i32) (local $sw i32) (local $op i32)
    (local.set $op (i32.load (local.get $pc)))
    (block $svc
      (block $L
        (if (i32.eq (local.get $op) (i32.const 108)) (then (uop-arm-108)))
        (if (i32.eq (local.get $op) (i32.const 82)) (then (uop-arm-82)))
        (if (i32.eq (local.get $op) (i32.const 83)) (then (uop-arm-83)))
        (uop-arm-85))
      (return (local.get $pc)))
    (if (result i32) (i32.eq (local.get $op) (i32.const 85))
      (then (call $uop_mcopy_slow (local.get $pc)))
      (else (call $uop_bulk_slow (local.get $pc)))))

  ;; The service ops that are $uop_fast arms in all but the call: 111 SAHFI,
  ;; 112 RETX with a pending observer armed, and the native SSE forms built
  ;; on a 06c helper (122-126, 128, 129, 132, 141). $uop_fast is a loop
  ;; whose every arm is call-free (docs/design/uop-optimizer-pipeline.md
  ;; §5.4): an arm with a call clobbers the registers the engine keeps its
  ;; loop state in, and V8 then spends a move on every dispatch of every op
  ;; (measured: 13 -> 14 insns per dispatch on arm64, +1.4-2.9% host
  ;; instructions with every opt off). Each arm here is the one that left
  ;; $uop_fast, unchanged, so the result is the same bit for bit; $uop_run
  ;; calls it without counting a service exit, as the arm was not one.
  ;; Returns the next pc. (113 EXITR is $uop_run's, it changes the budget.)
  (func $uop_cold_op (param $pc i32) (result i32)
    (local $ga i32) (local $w i32) (local $v i32) (local $n i32) (local $x i64) (local $op i32)
    (local.set $op (i32.load (local.get $pc)))
    ;; 111 SAHFI: --uop-opt 0x4000, $th_sahf (handler 212) inline -- SF ZF
    ;; AF PF CF from AH, every other flag as it was
    (if (i32.eq (local.get $op) (i32.const 111)) (then
      (call $load_eflags (i32.or
        (i32.and (call $build_eflags) (i32.const 0xFFFFFF2A))
        (i32.and (i32.shr_u (i32.load (global.get $reg_base)) (i32.const 8)) (i32.const 0xD5))))
      (return (i32.add (local.get $pc) (i32.const 4)))))
    ;; 112 RETX a imm x s: $uop_fast's arm, with the pending seam
    (if (i32.eq (local.get $op) (i32.const 112)) (then
      (local.set $v (i32.load (i32.load offset=4 (local.get $pc))))
      (if (i32.or (i32.or (i32.eqz (local.get $v)) (i32.ne (global.get $thread_return_slot) (i32.const 0)))
                  (i32.or (i32.ne (global.get $null_transfer_on) (i32.const 0))
                          (i32.or (i32.ne (global.get $cs_enabled) (i32.const 0))
                                  (i32.ne (global.get $callback_feed_enabled) (i32.const 0)))))
        (then (return (i32.load offset=12 (local.get $pc)))))
      (if (i32.or (global.get $nsm_depth) (i32.or (global.get $dao_status) (global.get $pending_armed)))
        (then (call $pending_pop (local.get $v) (i32.load offset=16 (global.get $reg_base)))))
      (i32.store offset=16 (global.get $reg_base)
        (i32.add (i32.load offset=16 (global.get $reg_base)) (i32.add (i32.const 4) (i32.load offset=8 (local.get $pc)))))
      (return (i32.load offset=16 (local.get $pc)))))
    ;; 122 XCVTSS2SD d s: the low qword, the upper kept
    (if (i32.eq (local.get $op) (i32.const 122)) (then
      (i64.store (ux-xd) (call $sse_promote_bits (i32.load (ux-xs))))
      (return (i32.add (local.get $pc) (i32.const 12)))))
    ;; 123 XCVTPS2PD d s
    (if (i32.eq (local.get $op) (i32.const 123)) (then
      (v128.store (ux-xd) (call $sse_promote_pair (v128.load (ux-xs))))
      (return (i32.add (local.get $pc) (i32.const 12)))))
    ;; 124 XCVTSD2SS d s: lane 0, the upper kept
    (if (i32.eq (local.get $op) (i32.const 124)) (then
      (i32.store (ux-xd) (call $sse_demote_bits (i64.load (ux-xs))))
      (return (i32.add (local.get $pc) (i32.const 12)))))
    ;; 125 XCVTPD2PS d s: both lanes read before the write, upper zeroed
    (if (i32.eq (local.get $op) (i32.const 125)) (then
      (local.set $n (i32.load offset=8 (local.get $pc)))
      (local.set $x (i64.extend_i32_u (call $sse_demote_bits
        (i64.load (i32.add (global.get $xmm_base) (local.get $n))))))
      (local.set $x (i64.or (local.get $x) (i64.shl (i64.extend_i32_u (call $sse_demote_bits
        (i64.load offset=8 (i32.add (global.get $xmm_base) (local.get $n))))) (i64.const 32))))
      (local.set $n (ux-xd))
      (i64.store (local.get $n) (local.get $x))
      (i64.store offset=8 (local.get $n) (i64.const 0))
      (return (i32.add (local.get $pc) (i32.const 12)))))
    ;; 126 XSDAR d s k: ADDSD 40 / MULSD 41 / SUBSD 42
    (if (i32.eq (local.get $op) (i32.const 126)) (then
      (call $sse_sd_arith (i32.sub (i32.load offset=12 (local.get $pc)) (i32.const 40)) (ux-xd) (ux-xs))
      (return (i32.add (local.get $pc) (i32.const 16)))))
    ;; 128 XCOMISS d s: (U)COMISS
    (if (i32.eq (local.get $op) (i32.const 128)) (then
      (call $sse_compare_flags (f32.load (ux-xd)) (f32.load (ux-xs)))
      (return (i32.add (local.get $pc) (i32.const 12)))))
    ;; 129 XCOMISD d s: (U)COMISD
    (if (i32.eq (local.get $op) (i32.const 129)) (then
      (call $sse_compare_flags_f64 (f64.load (ux-xd)) (f64.load (ux-xs)))
      (return (i32.add (local.get $pc) (i32.const 12)))))
    ;; 132 XCVTTSS2SI r s: d is the general register's slot
    (if (i32.eq (local.get $op) (i32.const 132)) (then
      (i32.store (i32.load offset=4 (local.get $pc)) (call $sse_cvtt_f32_i32 (f32.load (ux-xs))))
      (return (i32.add (local.get $pc) (i32.const 12)))))
    ;; 141 XCVTSS2SDM: CVTSS2SD xmm, m32, the upper qword kept. Outside its
    ;; window it is the service exit its fast arm took: counted, and 109's
    ;; service op re-guards or runs the handler.
    (if (ux-ea-miss (i32.const 4) (nop) (i32.load (local.get $w)) (i32.load offset=4 (local.get $w))) (then
      (global.set $uop_opt_svc (i32.add (global.get $uop_opt_svc) (i32.const 1)))
      (return (call $uop_sse_svc (local.get $pc)))))
    (i64.store (ux-xm) (call $sse_promote_bits (i32.load (ux-wa (i32.load offset=8 (local.get $w))))))
    (i32.add (local.get $pc) (i32.const 32)))

  ;; ===================================================================
  ;; Installation. A program header, $UOP_HDR (64) bytes, precedes its code:
  ;;   +0 gen   ($uop_gen at install; a killed program holds 0; necessary
  ;;            for "live" but not sufficient -- see $uop_live)
  ;;   +4 head  (the guest EIP it is entered at)
  ;;   +8 nwin  +12 first window slot address (its own, after its code)
  ;;   +16 entries  +20 blocks spent in it  (stats, and the retire policy)
  ;;   +24 exits back to the head
  ;;   +28 the $UOP_WIN_EPOCH its windows were last poisoned under
  ;;   +32 work: x86 instructions its exits' WORK ops credited (traces only)
  ;;   +36..+47 --uop-census exit statistics
  ;;   +48 tile extent: the arena bytes this placement owns, header included
  ;;   +52 set when a RET/CALL chain ran it; +56 +16 at the cursor's last pass
  ;;       (both $uop_place's heat test)
  ;;   +60 strikes on its head before this install ($uop_strike)
  ;; ===================================================================

  ;; The verdict map is 1024 sets of four {eip, pc} ways (32 bytes a set, the
  ;; same 32KB as before). It was direct-mapped once, and on Diablo II's
  ;; gameplay 14290 of 14362 compiles were a head whose slot had stopped
  ;; naming it: a declined head sharing a slot with a live program could never
  ;; record its decline (a marker never evicts a live program), so it
  ;; recompiled at every hot threshold -- 3046 times for one d2cmp head -- and
  ;; two live heads on one slot took turns evicting and recompiling each other
  ;; 219 times apiece. Two ways (2048 sets, (eip ^ eip>>12) & 2047) still did
  ;; that once the hot gate let Quake III's flat profile through: 1007 of its
  ;; 1250 repeat compiles at hot age 512K, 14384 of 15105 at age 0, were heads
  ;; whose set held two other live programs (docs/uop-tier-design.md §37).
  ;; Four ways under a multiplicative hash (the hot table's, 07c $bx_hot_set),
  ;; so neighbouring heads of one function spread over sets.
  (func $uop_map_set (param $eip i32) (result i32)
    (i32.add (i32.add (global.get $uop_arena) (global.get $uop_map_off))
      (i32.shl (i32.shr_u (i32.mul (local.get $eip) (i32.const 0x9E3779B1)) (global.get $uop_map_shift))
               (i32.const 5))))

  ;; The way naming $eip, or 0.
  (func $uop_map_slot (param $eip i32) (result i32)
    (local $s i32)
    (local.set $s (call $uop_map_set (local.get $eip)))
    (if (i32.eq (i32.load (local.get $s)) (local.get $eip)) (then (return (local.get $s))))
    (if (i32.eq (i32.load offset=8 (local.get $s)) (local.get $eip))
      (then (return (i32.add (local.get $s) (i32.const 8)))))
    (if (i32.eq (i32.load offset=16 (local.get $s)) (local.get $eip))
      (then (return (i32.add (local.get $s) (i32.const 16)))))
    (if (i32.eq (i32.load offset=24 (local.get $s)) (local.get $eip))
      (then (return (i32.add (local.get $s) (i32.const 24)))))
    (i32.const 0))

  ;; $pc's place in the program-start bitmap: the byte's address here (0 when
  ;; $pc is not the start of a 16-byte granule of code) and the bit's mask in
  ;; $uop_start_bit.
  (func $uop_start_byte (param $pc i32) (result i32)
    (local $off i32)
    (local.set $off (i32.sub (local.get $pc) (global.get $uop_arena)))
    (if (i32.or (i32.ge_u (local.get $off) (global.get $uop_code_bytes))
                (i32.ne (i32.and (local.get $off) (i32.const 15)) (i32.const 0)))
      (then (return (i32.const 0))))
    (i32.add (i32.add (global.get $uop_arena) (global.get $uop_starts_off))
             (i32.shr_u (local.get $off) (i32.const 7))))
  (func $uop_start_bit (param $pc i32) (result i32)
    (i32.shl (i32.const 1)
      (i32.and (i32.shr_u (i32.sub (local.get $pc) (global.get $uop_arena)) (i32.const 4))
               (i32.const 7))))

  ;; Is there a program of the current generation at $pc? Its header's gen
  ;; word says so only if a program was installed at exactly $pc since the
  ;; last flush; otherwise those bytes may be anybody's code or padding (see
  ;; $uop_starts_off), so the start bitmap has to agree.
  (func $uop_live (param $pc i32) (result i32)
    (local $b i32)
    (if (i32.ne (i32.load (local.get $pc)) (global.get $uop_gen)) (then (return (i32.const 0))))
    (local.set $b (call $uop_start_byte (local.get $pc)))
    (if (i32.eqz (local.get $b)) (then (return (i32.const 0))))
    (i32.ne (i32.and (i32.load8_u (local.get $b)) (call $uop_start_bit (local.get $pc)))
            (i32.const 0)))

  ;; Does way $w hold a program of the current generation?
  (func $uop_way_live (param $w i32) (result i32)
    (local $pc i32)
    (local.set $pc (i32.load offset=4 (local.get $w)))
    ;; below 16: none, the dead marker (1) or a strike count ($uop_strike)
    (if (i32.lt_u (local.get $pc) (i32.const 16)) (then (return (i32.const 0))))
    (call $uop_live (local.get $pc)))

  ;; The way to write $eip's verdict into without evicting a live program:
  ;; its own way, else an empty or stale one, else one keeping strikes
  ;; ($uop_strike), else a marker's (first in way order each time); 0 when
  ;; all four ways hold live programs.
  (func $uop_map_free_way (param $eip i32) (result i32)
    (local $s i32) (local $w i32) (local $m i32) (local $k i32) (local $pc i32)
    (local.set $s (call $uop_map_slot (local.get $eip)))
    (if (local.get $s) (then (return (local.get $s))))
    (local.set $s (call $uop_map_set (local.get $eip)))
    (local.set $w (local.get $s))
    (block $d (loop $l
      (if (i32.eqz (call $uop_way_live (local.get $w)))
        (then
          (local.set $pc (i32.load offset=4 (local.get $w)))
          (if (i32.or (i32.eqz (local.get $pc)) (i32.ge_u (local.get $pc) (i32.const 16)))
            (then (return (local.get $w))))
          (if (i32.eq (local.get $pc) (i32.const 1))
            (then (if (i32.eqz (local.get $m)) (then (local.set $m (local.get $w)))))
            (else (if (i32.eqz (local.get $k)) (then (local.set $k (local.get $w))))))))
      (local.set $w (i32.add (local.get $w) (i32.const 8)))
      (br_if $l (i32.lt_u (local.get $w) (i32.add (local.get $s) (i32.const 32))))))
    (select (local.get $k) (local.get $m) (i32.ne (local.get $k) (i32.const 0))))

  ;; The program to enter at $eip, or 0. Asked once per decoded block by
  ;; $decode_block when the tier is on.
  (func $uop_map_get (param $eip i32) (result i32)
    (local $s i32) (local $pc i32)
    (local.set $s (call $uop_map_slot (local.get $eip)))
    (if (i32.eqz (local.get $s)) (then (return (i32.const 0))))
    (local.set $pc (i32.load offset=4 (local.get $s)))
    ;; 0 = nothing here, 1 = retired as poor (see $uop_retire_poor), 2..15
    ;; an evicted head's strikes ($uop_strike).
    (if (i32.lt_u (local.get $pc) (i32.const 16)) (then (return (i32.const 0))))
    (if (i32.eqz (call $uop_live (local.get $pc))) (then (return (i32.const 0))))
    (local.get $pc))

  ;; The hot-head hook: $bx_hot_bump calls this instead of the block
  ;; executor's walk when the tier is armed. The lowering (07e) answers the
  ;; program address or 0; everything it wrote is data in $UOP_ARENA.
  ;; Answers 1 when the head's verdict is a settled "never" (a dead or poor
  ;; marker), which 07c turns into the page index's no-bump mark.
  ;; --uop-heads=LO:HI (debug, main instance): compile only heads in
  ;; [LO,HI); others stay threaded, asked again at each hot bump and never
  ;; marked dead. Bisects "which program moves the branch clock". HI 0 = off.
  (global $uop_dbg_lo (mut i32) (i32.const 0))
  (global $uop_dbg_hi (mut i32) (i32.const 0))
  (func (export "set_uop_heads") (param $lo i32) (param $hi i32)
    (global.set $uop_dbg_lo (local.get $lo))
    (global.set $uop_dbg_hi (local.get $hi)))
  ;; Tests: 1 when a live program is installed at $eip (test-uop-compiler
  ;; hot-alias asks it per head).
  (func (export "uop_head_live") (param $eip i32) (result i32)
    (i32.ne (call $uop_map_get (local.get $eip)) (i32.const 0)))
  ;; Tests: the verdict word under 16 a way keeps for $eip (0 none, 1 the
  ;; dead marker, 2.. strikes + 2), or 16 for a program address / no way.
  (func (export "uop_head_marker") (param $eip i32) (result i32)
    (local $s i32) (local $pc i32)
    (local.set $s (call $uop_map_slot (local.get $eip)))
    (if (i32.eqz (local.get $s)) (then (return (i32.const 16))))
    (local.set $pc (i32.load offset=4 (local.get $s)))
    (select (local.get $pc) (i32.const 16) (i32.lt_u (local.get $pc) (i32.const 16))))
  (func $uop_try (param $eip i32) (result i32)
    (local $pc i32) (local $dfold_warm i32) (local $dfold_fall i32)
    (if (i32.ne (call $uop_map_get (local.get $eip)) (i32.const 0)) (then (return (i32.const 0))))
    (if (global.get $uop_dbg_hi)
      (then (if (i32.or (i32.lt_u (local.get $eip) (global.get $uop_dbg_lo))
                        (i32.ge_u (local.get $eip) (global.get $uop_dbg_hi)))
              (then (return (i32.const 1))))))
    (if (i32.ne (i32.and (global.get $uop_opt) (i32.const 1)) (i32.const 0))
      (then (if (i32.eq (i32.load (call $uop_decl_slot (local.get $eip))) (local.get $eip))
              (then (global.set $uop_opt_declhits (i32.add (global.get $uop_opt_declhits) (i32.const 1)))
                    (return (i32.const 1))))))
    (local.set $pc (call $uop_map_slot (local.get $eip)))
    (if (i32.ne (local.get $pc) (i32.const 0))
      (then (if (i32.eq (i32.load offset=4 (local.get $pc)) (i32.const 1)) (then (return (i32.const 1))))))
    (local.set $pc (call $uop_compile (local.get $eip)))
    (if (global.get $uop_census)
      (then (call $uop_census_ev (i32.const 1) (local.get $eip)
              (if (result i32) (i32.eqz (local.get $pc)) (then (global.get $uc_last_why))
                (else (if (result i32) (i32.eq (local.get $pc) (i32.const 1))
                        (then (i32.const 0xFFFF)) (else (i32.const 0)))))
              (global.get $uc_nloop) (global.get $uc_is_trace))))
    (if (i32.eqz (local.get $pc))
      (then (call $uop_mark_dead (local.get $eip)) (return (i32.const 1))))
    ;; another thread is compiling: try again at the next hot bump
    (if (i32.eq (local.get $pc) (i32.const 1)) (then (return (i32.const 0))))
    ;; DFOLD checkpoints preserve the incoming dispatch quantum. Installing
    ;; at a live target retires its block; rebuild the enter op synchronously
    ;; so that this hot transfer stays live instead of visiting the desk.
    (if (i32.and (global.get $uop_opt) (i32.const 0x10000000))
      (then
        (local.set $dfold_warm (call $page_resolve (local.get $eip)))
        (if (local.get $dfold_warm)
          (then
            ;; Rebuild the originally adjacent fall-through together with
            ;; its source, retaining decode_run's jcc-finish layout bit.
            (local.set $dfold_fall (call $page_cached_end (local.get $eip)))
            (if (call $uop_dfold_adjacent (local.get $dfold_fall))
              (then (call $page_retire_ga (local.get $dfold_fall))))))))
    (call $uop_install (local.get $eip) (local.get $pc))
    (if (local.get $dfold_warm)
      (then (drop (call $decode_run (local.get $eip)))))
    (i32.const 0))

  ;; Remember a head the lowering declined: it is a function of the code
  ;; bytes, so asking again at every hot bump only buys another decline.
  ;; Never over a live program of another head that shares the slot.
  ;; $uop_flush_all (the code itself may have changed) forgets every marker.
  (func $uop_mark_dead (param $eip i32)
    (local $s i32)
    (if (i32.ne (i32.and (global.get $uop_opt) (i32.const 1)) (i32.const 0))
      (then (i32.store (call $uop_decl_slot (local.get $eip)) (local.get $eip))))
    (local.set $s (call $uop_map_free_way (local.get $eip)))
    (if (i32.eqz (local.get $s)) (then (return)))
    (i32.store (local.get $s) (local.get $eip))
    (i32.store offset=4 (local.get $s) (i32.const 1)))

  ;; With all four ways live, the program entered least often gives up its
  ;; way (the first such on a tie). It keeps running from the blocks already
  ;; decoded with its enter op.
  (func $uop_install (param $eip i32) (param $pc i32)
    (local $s i32) (local $b i32) (local $w i32) (local $n i32) (local $best i32)
    (i32.store (local.get $pc) (global.get $uop_gen))
    (i32.store offset=4 (local.get $pc) (local.get $eip))
    ;; the strikes its head's way kept from an earlier program ($uop_strike)
    (local.set $s (call $uop_map_slot (local.get $eip)))
    (local.set $n (i32.const 0))
    (if (local.get $s)
      (then (local.set $w (i32.load offset=4 (local.get $s)))
            (if (i32.and (i32.ge_u (local.get $w) (i32.const 2)) (i32.lt_u (local.get $w) (i32.const 16)))
              (then (local.set $n (i32.sub (local.get $w) (i32.const 2)))))))
    (i32.store offset=60 (local.get $pc) (local.get $n))
    (local.set $n (i32.const 0))
    (local.set $w (i32.const 0))
    ;; A program starts here ($uop_live). $pc is always a placement of this
    ;; arena's; one that is not has no bit and is simply never entered.
    (local.set $b (call $uop_start_byte (local.get $pc)))
    (if (local.get $b)
      (then (i32.store8 (local.get $b)
              (i32.or (i32.load8_u (local.get $b)) (call $uop_start_bit (local.get $pc))))))
    (local.set $s (call $uop_map_free_way (local.get $eip)))
    (if (i32.eqz (local.get $s))
      (then
        (local.set $s (call $uop_map_set (local.get $eip)))
        (local.set $w (local.get $s))
        (local.set $n (i32.add (local.get $s) (i32.const 32)))
        (local.set $best (i32.load offset=16 (i32.load offset=4 (local.get $s))))
        (block $d (loop $l
          (local.set $w (i32.add (local.get $w) (i32.const 8)))
          (br_if $d (i32.ge_u (local.get $w) (local.get $n)))
          (if (i32.lt_u (i32.load offset=16 (i32.load offset=4 (local.get $w))) (local.get $best))
            (then (local.set $best (i32.load offset=16 (i32.load offset=4 (local.get $w))))
                  (local.set $s (local.get $w))))
          (br $l)))))
    (i32.store (local.get $s) (local.get $eip))
    (i32.store offset=4 (local.get $s) (local.get $pc))
    (global.set $uop_installs (i32.add (global.get $uop_installs) (i32.const 1)))
    (call $page_retire_ga (local.get $eip)))

  ;; The lowering registers the guest byte ranges a program was lowered from, so
  ;; a write to any of them kills it. Pages are marked as code so the write
  ;; reaches $invalidate_code_range at all.
  (func $uop_add_range (param $lo i32) (param $hi i32) (param $pc i32) (result i32)
    (local $e i32) (local $p i32)
    (if (i32.ge_u (global.get $uop_nranges) (global.get $UOP_RANGES_MAX))
      (then (return (i32.const 0))))
    (local.set $e (i32.add (i32.add (global.get $uop_arena) (global.get $uop_ranges_off))
                           (i32.mul (global.get $uop_nranges) (i32.const 12))))
    (i32.store (local.get $e) (local.get $lo))
    (i32.store offset=4 (local.get $e) (local.get $hi))
    (i32.store offset=8 (local.get $e) (local.get $pc))
    (global.set $uop_nranges (i32.add (global.get $uop_nranges) (i32.const 1)))
    (call $uop_cw_add (local.get $lo) (local.get $hi))
    (local.set $p (i32.and (local.get $lo) (i32.const 0xFFFFF000)))
    (block $d (loop $l
      (br_if $d (i32.ge_u (local.get $p) (local.get $hi)))
      (call $code_page_mark (local.get $p))
      (local.set $p (i32.add (local.get $p) (i32.const 0x1000)))
      (br $l)))
    (i32.const 1))

  ;; A program entered often that does almost nothing per entry costs more
  ;; than it saves, and the head is just as poor the next time it gets hot:
  ;; kill it and leave a marker (pc 1) so $uop_try does not compile it again.
  ;; A kill for a code write clears the slot instead -- new code, new chance.
  (func $uop_retire_poor (param $pc i32)
    (local $s i32)
    (local.set $s (call $uop_map_slot (i32.load offset=4 (local.get $pc))))
    (call $uop_kill (local.get $pc))
    (call $uop_drop_ranges (local.get $pc))
    (if (i32.ne (local.get $s) (i32.const 0))
      (then (i32.store offset=4 (local.get $s) (i32.const 1)))))

  (func $uop_kill (param $pc i32)
    (local $s i32)
    (if (i32.eqz (i32.load (local.get $pc))) (then (return)))
    (global.set $uop_kills (i32.add (global.get $uop_kills) (i32.const 1)))
    (local.set $s (call $uop_map_slot (i32.load offset=4 (local.get $pc))))
    (if (i32.ne (local.get $s) (i32.const 0))
      (then (if (i32.eq (i32.load offset=4 (local.get $s)) (local.get $pc))
        (then (i32.store offset=4 (local.get $s) (i32.const 0))))))
    (i32.store (local.get $pc) (i32.const 0)))

  ;; ---- the code-write filter --------------------------------------------
  ;; Every guest store to a page whose CODE_PAGE_BITMAP bit is set reaches
  ;; $uop_code_write, and that bit is set by any decode and never cleared, so
  ;; a game that keeps data on a page it also executes (StarCraft: 6.95M such
  ;; writes in a gameplay window, 18K of which dropped a block) paid a linear
  ;; scan of every live range per store -- 14.5% of its CPU. The filter
  ;; answers "can this write touch any range at all" in one or two loads.
  ;;
  ;; Exactness: a bit is set for every line of every range at $uop_add_range
  ;; and only ever cleared by a flush (which also empties the ranges) or a
  ;; rebuild (which re-sets every live range's lines before anything reads
  ;; it). Two pages that hash to one word share bits, and a removed range
  ;; leaves its bits behind, so the filter can only say "maybe" too often;
  ;; "no" is always true, and a "maybe" is decided by the same exact scan as
  ;; before.
  ;;
  ;; Threads: the ranges, the programs and this filter all live in the
  ;; instance's own arena, and $invalidate_code_range only ever scanned the
  ;; WRITING instance's ranges, so the filter is per instance for the same
  ;; reason the range table is. A program another thread installs goes into
  ;; that thread's filter; nothing here reads another instance's state.
  (func $uop_cw_word (param $page i32) (result i32)
    (local $pn i32)
    (local.set $pn (i32.shr_u (local.get $page) (i32.const 12)))
    (i32.add (i32.add (global.get $uop_arena) (global.get $uop_cwmap_off))
      (i32.shl (i32.and (i32.xor (local.get $pn) (i32.shr_u (local.get $pn) (i32.const 11)))
                        (i32.const 2047))
               (i32.const 3))))
  ;; The 64-byte lines of [a, b) that fall inside the page at $page, as a mask.
  ;; Callers guarantee a < b and that the page intersects [a, b).
  (func $uop_cw_lines (param $page i32) (param $a i32) (param $b i32) (result i64)
    (local $off i32) (local $stop i32)
    (local.set $off (select (i32.sub (local.get $a) (local.get $page)) (i32.const 0)
                            (i32.gt_u (local.get $a) (local.get $page))))
    (local.set $stop (i32.sub (local.get $b) (local.get $page)))
    (if (i32.gt_u (local.get $stop) (i32.const 4096)) (then (local.set $stop (i32.const 4096))))
    (i64.and
      (i64.shl (i64.const -1) (i64.extend_i32_u (i32.shr_u (local.get $off) (i32.const 6))))
      (i64.shr_u (i64.const -1)
        (i64.extend_i32_u (i32.sub (i32.const 63)
          (i32.shr_u (i32.sub (local.get $stop) (i32.const 1)) (i32.const 6)))))))
  ;; Mark the lines of [lo, hi).
  (func $uop_cw_add (param $lo i32) (param $hi i32)
    (local $p i32) (local $w i32)
    (if (i32.ge_u (local.get $lo) (local.get $hi)) (then (return)))
    (local.set $p (i32.and (local.get $lo) (i32.const 0xFFFFF000)))
    (block $d (loop $l
      (local.set $w (call $uop_cw_word (local.get $p)))
      (i64.store (local.get $w)
        (i64.or (i64.load (local.get $w))
                (call $uop_cw_lines (local.get $p) (local.get $lo) (local.get $hi))))
      (local.set $p (i32.add (local.get $p) (i32.const 0x1000)))
      ;; $p wraps to 0 past the top page; stop there rather than loop forever.
      (br_if $d (i32.eqz (local.get $p)))
      (br_if $l (i32.lt_u (local.get $p) (local.get $hi))))))
  ;; Can a write of [ga, end) touch any line the filter holds?
  (func $uop_cw_maybe (param $ga i32) (param $end i32) (result i32)
    (local $p i32)
    (if (i32.le_u (local.get $end) (local.get $ga)) (then (return (i32.const 1))))
    (local.set $p (i32.and (local.get $ga) (i32.const 0xFFFFF000)))
    (block $d (loop $l
      (if (i64.ne (i64.and (i64.load (call $uop_cw_word (local.get $p)))
                           (call $uop_cw_lines (local.get $p) (local.get $ga) (local.get $end)))
                  (i64.const 0))
        (then (return (i32.const 1))))
      (local.set $p (i32.add (local.get $p) (i32.const 0x1000)))
      (br_if $d (i32.eqz (local.get $p)))
      (br_if $l (i32.lt_u (local.get $p) (local.get $end)))))
    (i32.const 0))
  ;; Clear the filter and re-mark every live range.
  (func $uop_cw_rebuild
    (local $i i32) (local $e i32)
    (memory.fill (i32.add (global.get $uop_arena) (global.get $uop_cwmap_off))
                 (i32.const 0) (global.get $UOP_CWMAP_BYTES))
    (block $d (loop $l
      (br_if $d (i32.ge_u (local.get $i) (global.get $uop_nranges)))
      (local.set $e (i32.add (i32.add (global.get $uop_arena) (global.get $uop_ranges_off))
                             (i32.mul (local.get $i) (i32.const 12))))
      (call $uop_cw_add (i32.load (local.get $e)) (i32.load offset=4 (local.get $e)))
      (local.set $i (i32.add (local.get $i) (i32.const 1)))
      (br $l)))
    (global.set $uop_cw_stale (i32.const 0))
    (global.set $uop_cw_rebuilds (i32.add (global.get $uop_cw_rebuilds) (i32.const 1))))

  ;; Called from $invalidate_code_range for every guest write that reached
  ;; code: kill every program lowered from a byte in [ga, ga+len).
  (func $uop_code_write (param $ga i32) (param $len i32)
    (local $end i32) (local $n0 i32)
    (local.set $end (i32.add (local.get $ga) (local.get $len)))
    (if (i32.eqz (call $uop_cw_maybe (local.get $ga) (local.get $end)))
      (then
        (global.set $uop_cw_skipped (i32.add (global.get $uop_cw_skipped) (i32.const 1)))
        (return)))
    (global.set $uop_cw_scans (i32.add (global.get $uop_cw_scans) (i32.const 1)))
    ;; --uop-opt 0x080: a page a guest store reached is written data, and a
    ;; read-only section's dword in it is not folded again (07e $uc_fold_ok)
    ;; -- else a loop that writes what it folded recompiles, folds and is
    ;; killed on every entry.
    (if (i32.and (global.get $uop_opt) (i32.const 0x80))
      (then (call $uop_fold_written (local.get $ga))
            (call $uop_fold_written (i32.sub (local.get $end) (i32.const 1)))))
    (local.set $n0 (global.get $uop_nranges))
    (call $uop_code_write_scan (local.get $ga) (local.get $end))
    (if (i32.ne (global.get $uop_nranges) (local.get $n0))
      ;; A kill: its ranges' bits are now stale.
      (then (global.set $uop_cw_stale (i32.const 1))
            (if (i32.le_u (local.get $len) (i32.const 8))
              (then (call $uop_vol_note (local.get $ga) (local.get $end)))))
      ;; A false "maybe". If ranges have gone since the last rebuild, their
      ;; leftover bits may be the reason, and a rebuild (one pass, the cost of
      ;; one scan) stops the same write paying for them again. Otherwise it
      ;; is two pages sharing a word, and rebuilding would change nothing.
      (else (if (global.get $uop_cw_stale) (then (call $uop_cw_rebuild))))))

  ;; ---- volatile code bytes ---------------------------------------------
  ;; Operand patching: a program keeps rewriting an immediate or a rel32 of
  ;; code it runs. Storm (Diablo) patches the closing `jmp rel32` of its
  ;; generated blit rows on every blit whose width changed, and every patch
  ;; killed the programs lowered over that jmp, which then recompiled within
  ;; a frame: 613K compiles / 597K kills on the Diablo menu, almost all of
  ;; them traces dying a few hundred entries after their compile.
  ;;
  ;; A small write (<= 8 bytes) that killed a program counts against each
  ;; dword it covers; a dword killed through twice is volatile, and the
  ;; compiler's scan ($uc_form_loop) treats an instruction overlapping one as
  ;; unsupported, so a program exits to threaded code in front of it instead
  ;; of lowering it. Its ranges then never cover those bytes and the next
  ;; patch leaves it alive; threaded code re-decodes the one block.
  ;;
  ;; Exactness: this only removes instructions from what is compiled; the
  ;; ranges still cover every byte that is, so any write to them still
  ;; kills. The table is process-wide (any instance's kills, any instance's
  ;; compiles) and unsynchronised: a lost or torn entry is a hint missed or
  ;; an instruction left to threaded code, never a wrong program.
  ;; 128 direct-mapped entries {dword index + 1, kills} in the free
  ;; 0x139400..0x139800 of $UOP_CSCRATCH's last page (see $UOP_FOLD_PAGES).
  (global $UOP_VOLATILE i32 (region.addr $UOP_CSCRATCH 0x139400))
  (global $uop_vol_on (mut i32) (i32.const 1))
  (global $uop_vol_marks (mut i32) (i32.const 0)) ;; dwords that became volatile
  (global $uop_vol_cuts (mut i32) (i32.const 0))  ;; scan instructions left out
  (func (export "set_uop_volatile") (param $on i32)
    (global.set $uop_vol_on (i32.ne (local.get $on) (i32.const 0))))
  (func (export "get_uop_volatile_stats") (param $k i32) (result i32)
    (select (global.get $uop_vol_marks) (global.get $uop_vol_cuts) (i32.eqz (local.get $k))))
  (func $uop_vol_slot (param $g i32) (result i32)
    (i32.add (global.get $UOP_VOLATILE)
      (i32.shl (i32.shr_u (i32.mul (local.get $g) (i32.const 0x9E3779B1)) (i32.const 25))
               (i32.const 3))))
  (func $uop_vol_note (param $ga i32) (param $end i32)
    (local $g i32) (local $last i32) (local $s i32) (local $n i32)
    (if (i32.eqz (global.get $uop_vol_on)) (then (return)))
    (local.set $g (i32.shr_u (local.get $ga) (i32.const 2)))
    (local.set $last (i32.shr_u (i32.sub (local.get $end) (i32.const 1)) (i32.const 2)))
    (block $d (loop $l
      (local.set $s (call $uop_vol_slot (local.get $g)))
      (if (i32.eq (i32.load (local.get $s)) (i32.add (local.get $g) (i32.const 1)))
        (then
          (local.set $n (i32.load offset=4 (local.get $s)))
          (if (i32.lt_u (local.get $n) (i32.const 255))
            (then (i32.store offset=4 (local.get $s) (i32.add (local.get $n) (i32.const 1)))
                  (if (i32.eq (local.get $n) (i32.const 1))
                    (then (global.set $uop_vol_marks (i32.add (global.get $uop_vol_marks) (i32.const 1))))))))
        (else
          (i32.store (local.get $s) (i32.add (local.get $g) (i32.const 1)))
          (i32.store offset=4 (local.get $s) (i32.const 1))))
      (br_if $d (i32.ge_u (local.get $g) (local.get $last)))
      (local.set $g (i32.add (local.get $g) (i32.const 1)))
      (br $l))))
  ;; Does [a, end) overlap a volatile dword?
  (func $uop_vol_hit (param $a i32) (param $end i32) (result i32)
    (local $g i32) (local $last i32) (local $s i32)
    (if (i32.eqz (global.get $uop_vol_on)) (then (return (i32.const 0))))
    (if (i32.le_u (local.get $end) (local.get $a)) (then (return (i32.const 0))))
    (local.set $g (i32.shr_u (local.get $a) (i32.const 2)))
    (local.set $last (i32.shr_u (i32.sub (local.get $end) (i32.const 1)) (i32.const 2)))
    (block $d (loop $l
      (local.set $s (call $uop_vol_slot (local.get $g)))
      (if (i32.and (i32.eq (i32.load (local.get $s)) (i32.add (local.get $g) (i32.const 1)))
                   (i32.ge_u (i32.load offset=4 (local.get $s)) (i32.const 2)))
        (then (return (i32.const 1))))
      (br_if $d (i32.ge_u (local.get $g) (local.get $last)))
      (local.set $g (i32.add (local.get $g) (i32.const 1)))
      (br $l)))
    (i32.const 0))

  (func $uop_code_write_scan (param $ga i32) (param $end i32)
    (local $i i32) (local $e i32) (local $last i32)
    (block $d (loop $l
      (br_if $d (i32.ge_u (local.get $i) (global.get $uop_nranges)))
      (local.set $e (i32.add (i32.add (global.get $uop_arena) (global.get $uop_ranges_off))
                             (i32.mul (local.get $i) (i32.const 12))))
      (if (i32.and (i32.lt_u (local.get $ga) (i32.load offset=4 (local.get $e)))
                   (i32.gt_u (local.get $end) (i32.load (local.get $e))))
        (then
          (if (global.get $uop_census)
            (then (local.set $last (i32.load offset=8 (local.get $e)))
                  (if (i32.load (local.get $last)) (then
                  (call $uop_census_ev (i32.const 3) (i32.load offset=4 (local.get $last))
                    (i32.load offset=16 (local.get $last)) (i32.load offset=20 (local.get $last))
                    (local.get $ga))
                  (call $uop_census_exits (local.get $last))))))
          (call $uop_kill (i32.load offset=8 (local.get $e)))
          ;; swap-remove, and look at slot $i again
          (global.set $uop_nranges (i32.sub (global.get $uop_nranges) (i32.const 1)))
          (local.set $last (i32.add (i32.add (global.get $uop_arena) (global.get $uop_ranges_off))
                                    (i32.mul (global.get $uop_nranges) (i32.const 12))))
          (i32.store (local.get $e) (i32.load (local.get $last)))
          (i32.store offset=4 (local.get $e) (i32.load offset=4 (local.get $last)))
          (i32.store offset=8 (local.get $e) (i32.load offset=8 (local.get $last)))
          (br $l)))
      (local.set $i (i32.add (local.get $i) (i32.const 1)))
      (br $l))))

  ;; A dead program's ranges only take table room (a full table is a flush).
  (func $uop_drop_ranges (param $pc i32)
    (local $i i32) (local $e i32) (local $last i32)
    (block $d (loop $l
      (br_if $d (i32.ge_u (local.get $i) (global.get $uop_nranges)))
      (local.set $e (i32.add (i32.add (global.get $uop_arena) (global.get $uop_ranges_off))
                             (i32.mul (local.get $i) (i32.const 12))))
      (if (i32.eq (i32.load offset=8 (local.get $e)) (local.get $pc))
        (then
          (global.set $uop_nranges (i32.sub (global.get $uop_nranges) (i32.const 1)))
          (local.set $last (i32.add (i32.add (global.get $uop_arena) (global.get $uop_ranges_off))
                                    (i32.mul (global.get $uop_nranges) (i32.const 12))))
          (i32.store (local.get $e) (i32.load (local.get $last)))
          (i32.store offset=4 (local.get $e) (i32.load offset=4 (local.get $last)))
          (i32.store offset=8 (local.get $e) (i32.load offset=8 (local.get $last)))
          (global.set $uop_cw_stale (i32.const 1))
          (br $l)))
      (local.set $i (i32.add (local.get $i) (i32.const 1)))
      (br $l))))

  ;; Throw every program away: the arena is full, or the decoded code
  ;; everything was lowered from can no longer be trusted.
  (func $uop_flush
    (if (global.get $uop_census)
      (then (call $uop_census_arena (i32.const 10))
            (call $uop_census_ev (i32.const 4) (global.get $uop_gen) (global.get $uop_alloc)
              (global.get $uop_nranges) (i32.const 0))))
    (global.set $uop_gen (i32.add (global.get $uop_gen) (i32.const 1)))
    (if (i32.eqz (global.get $uop_gen)) (then (global.set $uop_gen (i32.const 1))))
    (global.set $uop_nranges (i32.const 0))
    ;; No ranges, so no filter bits: an empty filter is the exact answer.
    (memory.fill (i32.add (global.get $uop_arena) (global.get $uop_cwmap_off))
                 (i32.const 0) (global.get $UOP_CWMAP_BYTES))
    (global.set $uop_cw_stale (i32.const 0))
    ;; Nothing starts anywhere: every enter op and map way still naming this
    ;; generation's programs now fails $uop_live, whatever lands on the bytes.
    (memory.fill (i32.add (global.get $uop_arena) (global.get $uop_starts_off))
                 (i32.const 0) (global.get $UOP_STARTS_BYTES))
    (global.set $uop_alloc (i32.const 0))
    (global.set $uop_top (i32.const 0)))
  ;; ... and when the code itself may have changed, the verdicts on it too:
  ;; forget every retired and declined marker ($uop_mark_dead).
  (func $uop_flush_all
    (if (global.get $uop_census)
      (then (call $uop_census_ev (i32.const 5) (i32.const 0) (i32.const 0) (i32.const 0) (i32.const 0))))
    (call $uop_flush)
    (memory.fill (i32.add (global.get $uop_arena) (global.get $uop_map_off))
                 (i32.const 0) (global.get $uop_map_bytes))
    (memory.fill (call $uop_cut_slot (i32.const 0)) (i32.const 0) (i32.const 1024))
    (memory.fill (call $uop_icg_slot (i32.const 0)) (i32.const 0) (i32.const 2048))
    (memory.fill (i32.add (i32.add (global.get $uop_arena) (global.get $uop_wins_off)) (i32.const 0x3C00))
                 (i32.const 0) (i32.const 1024))
    (memory.fill (i32.add (i32.add (global.get $uop_arena) (global.get $uop_wins_off)) (i32.const 0x4000))
                 (i32.const 0) (i32.const 0x1000))
    (global.set $uop_tlb_mask (select (i32.const 0xFF0) (i32.const 0xF0) (i32.and (global.get $uop_opt2) (i32.const 0x10))))
    (global.set $uop_tlb_mask2 (select (i32.const 0xFF0) (i32.const 0) (i32.and (global.get $uop_opt2) (i32.const 0x10))))
    (global.set $uop_icg_retire (i32.const 0))
    (global.set $uop_strike_ev (i32.const 0)))

  ;; ---- ring eviction (--uop-evict=N) ------------------------------------
  ;; With the arena full, $uop_flush drops every program, and on UT2003 98.7%
  ;; of repeat compiles were heads recompiling after such a flush (15 in a
  ;; 300-batch window, docs/re-notes/ut2003-where-time-goes-20261211.md).
  ;; N > 0 places programs with a CLOCK cursor instead: the arena below
  ;; $uop_top is tiled by placements (header +48 is a tile's extent; a dead
  ;; program or a gen-0 filler is a tile too), $uop_alloc is the cursor, and a
  ;; placement takes the tiles in [cursor, cursor+bytes), wrapping to 0 at the
  ;; end of the code area. A live tile entered N times since the cursor last
  ;; passed it (+16 against +56), or chained into at all (+52), is hot: the
  ;; cursor passes over it, clearing its marks, and the placement starts after
  ;; it. Everything else in the way is evicted. A hot tile's marks are cleared
  ;; as it is passed, so a placement ends within two laps; a third wrap falls
  ;; back to the full flush.
  ;;
  ;; Exactness: programs never move. An evicted program loses what a flush
  ;; takes from it -- its start bit and gen word ($uop_live fails), its map
  ;; way, its ranges -- so the only references that outlive it are enter ops
  ;; and chain hints, which already check the head EIP because a flush reuses
  ;; addresses the same way. S1 variants (0x200) link programs to each other
  ;; by address, so with S1 on this falls back to the full flush.
  (global $uop_evict (mut i32) (i32.const 1))
  (global $uop_top (mut i32) (i32.const 0))
  (global $uop_place_ext (mut i32) (i32.const 0))
  (global $uop_place_next (mut i32) (i32.const 0))
  (global $uop_evicted (mut i32) (i32.const 0))
  (global $uop_evict_skips (mut i32) (i32.const 0))
  (global $uop_evict_runs (mut i32) (i32.const 0))
  (func (export "set_uop_evict") (param $n i32)
    (local.set $n (select (local.get $n) (i32.const 0) (i32.gt_s (local.get $n) (i32.const 0))))
    (if (i32.eq (local.get $n) (global.get $uop_evict)) (then (return)))
    (global.set $uop_evict (local.get $n))
    ;; the old policy leaves no tiling behind it
    (call $uop_flush))
  (func (export "get_uop_evict") (result i32) (global.get $uop_evict))
  ;; Is the tile at $p worth keeping? Clears its marks either way.
  (func $uop_tile_hot (param $p i32) (result i32)
    (local $n i32) (local $hot i32)
    (if (i32.eqz (call $uop_live (local.get $p))) (then (return (i32.const 0))))
    (local.set $n (i32.load offset=16 (local.get $p)))
    (local.set $hot
      (i32.or (i32.ge_u (i32.sub (local.get $n) (i32.load offset=56 (local.get $p))) (global.get $uop_evict))
              (i32.ne (i32.load offset=52 (local.get $p)) (i32.const 0))))
    (i32.store offset=56 (local.get $p) (local.get $n))
    (i32.store offset=52 (local.get $p) (i32.const 0))
    (local.get $hot))
  ;; Drop the ranges of every program placed in [lo, hi).
  (func $uop_drop_ranges_in (param $lo i32) (param $hi i32)
    (local $i i32) (local $e i32) (local $last i32)
    (block $d (loop $l
      (br_if $d (i32.ge_u (local.get $i) (global.get $uop_nranges)))
      (local.set $e (i32.add (i32.add (global.get $uop_arena) (global.get $uop_ranges_off))
                             (i32.mul (local.get $i) (i32.const 12))))
      (if (i32.lt_u (i32.sub (i32.load offset=8 (local.get $e)) (local.get $lo))
                    (i32.sub (local.get $hi) (local.get $lo)))
        (then
          (global.set $uop_nranges (i32.sub (global.get $uop_nranges) (i32.const 1)))
          (local.set $last (i32.add (i32.add (global.get $uop_arena) (global.get $uop_ranges_off))
                                    (i32.mul (global.get $uop_nranges) (i32.const 12))))
          (i32.store (local.get $e) (i32.load (local.get $last)))
          (i32.store offset=4 (local.get $e) (i32.load offset=4 (local.get $last)))
          (i32.store offset=8 (local.get $e) (i32.load offset=8 (local.get $last)))
          (global.set $uop_cw_stale (i32.const 1))
          (br $l)))
      (local.set $i (i32.add (local.get $i) (i32.const 1)))
      (br $l))))
  ;; Strikes: a program the cursor evicts before it has run
  ;; $uop_strike_blocks blocks did not pay for its compile. Its head's map
  ;; way keeps the count as a small pc value (2 + strikes; $uop_map_get and
  ;; $uop_way_live read anything below 16 as "no program", and $uop_install
  ;; carries it into the next program's header +60). At $uop_strike_max
  ;; strikes the way gets the dead marker (1) instead, so the head stays
  ;; threaded until a flush-all: an arena too small for the working set
  ;; (Spelunky's audio thread, 120KB of worker code area for ~470KB of
  ;; vorbis decoder programs) keeps what it holds instead of compiling every
  ;; head again on every lap. A program that served its blocks is evicted
  ;; with no strike. 0 = off: the way is cleared, as before.
  ;; Regime gate: an arena strikes only once its cursor has evicted
  ;; $uop_strike_regime programs since its last flush-all. A churning arena
  ;; (Spelunky's audio thread: 578K evictions in a boot) crosses it within
  ;; seconds; an arena that only turns over now and then (StarCraft's Storm
  ;; worker: 342 evictions in a boot) never does, so its heads recompile as
  ;; before instead of staying threaded for good.
  (global $uop_strike_max (mut i32) (i32.const 2))
  (global $uop_strike_blocks (mut i32) (i32.const 4096))
  (global $uop_strike_dead (mut i32) (i32.const 0))
  (global $uop_strike_regime (mut i32) (i32.const 2048))
  (global $uop_strike_ev (mut i32) (i32.const 0))
  (func (export "set_uop_strike_regime") (param $n i32)
    (global.set $uop_strike_regime (select (local.get $n) (i32.const 0) (i32.gt_s (local.get $n) (i32.const 0)))))
  (func (export "set_uop_evict_strikes") (param $n i32)
    (global.set $uop_strike_max (select (local.get $n) (i32.const 0) (i32.gt_s (local.get $n) (i32.const 0)))))
  (func (export "set_uop_strike_blocks") (param $n i32)
    (global.set $uop_strike_blocks (select (local.get $n) (i32.const 1) (i32.gt_s (local.get $n) (i32.const 0)))))
  (func (export "get_uop_evict_strikes") (result i32) (global.get $uop_strike_max))
  (func (export "uop_strike_dead") (result i32) (global.get $uop_strike_dead))
  ;; The map-way value an evicted program $p leaves for its head.
  (func $uop_strike (param $p i32) (result i32)
    (local $k i32)
    (global.set $uop_strike_ev (i32.add (global.get $uop_strike_ev) (i32.const 1)))
    (if (i32.or (i32.or (i32.eqz (global.get $uop_strike_max))
                        (i32.lt_u (global.get $uop_strike_ev) (global.get $uop_strike_regime)))
                (i32.ge_u (i32.load offset=20 (local.get $p)) (global.get $uop_strike_blocks)))
      (then (return (i32.const 0))))
    (local.set $k (i32.add (i32.load offset=60 (local.get $p)) (i32.const 1)))
    (if (i32.ge_u (local.get $k) (global.get $uop_strike_max))
      (then (global.set $uop_strike_dead (i32.add (global.get $uop_strike_dead) (i32.const 1)))
            (return (i32.const 1))))
    (i32.add (select (local.get $k) (i32.const 13) (i32.lt_u (local.get $k) (i32.const 13))) (i32.const 2)))
  ;; Evict every tile in arena offsets [lo, hi) (tile boundaries).
  (func $uop_reclaim (param $lo i32) (param $hi i32)
    (local $o i32) (local $p i32) (local $s i32) (local $b i32)
    (if (i32.ge_u (local.get $lo) (local.get $hi)) (then (return)))
    (global.set $uop_evict_runs (i32.add (global.get $uop_evict_runs) (i32.const 1)))
    (local.set $o (local.get $lo))
    (block $d (loop $l
      (br_if $d (i32.ge_u (local.get $o) (local.get $hi)))
      (local.set $p (i32.add (global.get $uop_arena) (local.get $o)))
      (if (call $uop_live (local.get $p))
        (then
          (global.set $uop_evicted (i32.add (global.get $uop_evicted) (i32.const 1)))
          (if (global.get $uop_census) (then (call $uop_census_prog (i32.const 20) (local.get $p))))
          (local.set $s (call $uop_map_slot (i32.load offset=4 (local.get $p))))
          (if (i32.ne (local.get $s) (i32.const 0))
            (then (if (i32.eq (i32.load offset=4 (local.get $s)) (local.get $p))
              (then (i32.store offset=4 (local.get $s) (call $uop_strike (local.get $p)))))))))
      (i32.store (local.get $p) (i32.const 0))
      (local.set $b (call $uop_start_byte (local.get $p)))
      (if (local.get $b)
        (then (i32.store8 (local.get $b)
                (i32.and (i32.load8_u (local.get $b))
                         (i32.xor (call $uop_start_bit (local.get $p)) (i32.const -1))))))
      (local.set $o (i32.add (local.get $o) (i32.load offset=48 (local.get $p))))
      (br $l)))
    (call $uop_drop_ranges_in (i32.add (global.get $uop_arena) (local.get $lo))
                              (i32.add (global.get $uop_arena) (local.get $hi))))
  ;; Where the next program of $bytes goes. Sets $uop_place_ext (the tile's
  ;; extent, for header +48) and $uop_place_next (the cursor once the
  ;; compile succeeds; the compiler stores it into $uop_alloc).
  (func $uop_place (param $bytes i32) (result i32)
    (local $al i32) (local $c i32) (local $t i32) (local $sz i32) (local $wraps i32) (local $end i32)
    (local.set $al (i32.and (i32.add (local.get $bytes) (i32.const 15)) (i32.const -16)))
    (if (i32.or (i32.eqz (global.get $uop_evict))
                (i32.ne (i32.and (global.get $uop_opt) (i32.const 0x200)) (i32.const 0)))
      (then
        (if (i32.gt_u (i32.add (global.get $uop_alloc) (local.get $bytes)) (global.get $uop_code_bytes))
          (then (call $uop_flush) (global.set $uc_flushes (i32.add (global.get $uc_flushes) (i32.const 1)))))
        (global.set $uop_place_ext (local.get $al))
        (global.set $uop_place_next (i32.add (global.get $uop_alloc) (local.get $al)))
        (return (i32.add (global.get $uop_arena) (global.get $uop_alloc)))))
    (local.set $c (global.get $uop_alloc))
    (block $found (loop $scan
      (if (i32.gt_u (i32.add (local.get $c) (local.get $al)) (global.get $uop_code_bytes))
        (then
          (local.set $wraps (i32.add (local.get $wraps) (i32.const 1)))
          (local.set $c (i32.const 0))
          (if (i32.gt_u (local.get $wraps) (i32.const 2))
            (then (call $uop_flush)
                  (global.set $uc_flushes (i32.add (global.get $uc_flushes) (i32.const 1)))
                  (local.set $t (i32.const 0))
                  (br $found)))))
      (local.set $t (local.get $c))
      (block $walked (loop $w
        (br_if $walked (i32.ge_u (local.get $t) (i32.add (local.get $c) (local.get $al))))
        (br_if $walked (i32.ge_u (local.get $t) (global.get $uop_top)))
        (local.set $sz (i32.load offset=48 (i32.add (global.get $uop_arena) (local.get $t))))
        ;; every tile is at least a header; anything else is a broken tiling,
        ;; and the flush is always a correct answer
        (if (i32.lt_u (local.get $sz) (global.get $UOP_HDR))
          (then (call $uop_flush)
                (global.set $uc_flushes (i32.add (global.get $uc_flushes) (i32.const 1)))
                (local.set $c (i32.const 0)) (local.set $t (i32.const 0))
                (br $found)))
        (if (call $uop_tile_hot (i32.add (global.get $uop_arena) (local.get $t)))
          (then (global.set $uop_evict_skips (i32.add (global.get $uop_evict_skips) (i32.const 1)))
                (local.set $c (i32.add (local.get $t) (local.get $sz)))
                (br $scan)))
        (local.set $t (i32.add (local.get $t) (local.get $sz)))
        (br $w)))))
    (call $uop_reclaim (local.get $c) (local.get $t))
    ;; what the reclaimed tiles leave past this program: its own slack when
    ;; too small to be a tile, else a filler tile the cursor takes next
    (local.set $end (i32.add (local.get $c) (local.get $al)))
    (global.set $uop_place_ext (local.get $al))
    (if (i32.gt_u (local.get $t) (local.get $end))
      (then
        (if (i32.lt_u (i32.sub (local.get $t) (local.get $end)) (global.get $UOP_HDR))
          (then (global.set $uop_place_ext (i32.sub (local.get $t) (local.get $c))))
          (else
            (memory.fill (i32.add (global.get $uop_arena) (local.get $end)) (i32.const 0) (global.get $UOP_HDR))
            (i32.store offset=48 (i32.add (global.get $uop_arena) (local.get $end))
              (i32.sub (local.get $t) (local.get $end)))))))
    (global.set $uop_place_next (i32.add (local.get $c) (global.get $uop_place_ext)))
    (if (i32.gt_u (global.get $uop_place_next) (global.get $uop_top))
      (then (global.set $uop_top (global.get $uop_place_next))))
    (i32.add (global.get $uop_arena) (local.get $c)))

  ;; Cut-exit landings (docs/uop-tier-design.md section 21.6). A trace's
  ;; straight-line cut EXITs to an address in the middle of the threaded
  ;; block that runs on past it, and publishing a block there retires that
  ;; covering block (the page index has one owner per byte). When the code is
  ;; generated and rewritten -- Smacker's blitters in Diablo's intro -- every
  ;; rewrite re-decodes the covering blocks first and every cut then retires
  ;; one: 99.5K overlap retirements in 1200 batches against 1.9K without
  ;; cuts, and the chunk garbage doubled the full cache clears. So the
  ;; lowering names every landing here and $fuse_stop ends a block at one,
  ;; with $th_block_end, which the branch clock (the only clock cuts exist
  ;; on) does not charge. A stale entry costs one free split, never a wrong
  ;; answer. 256 direct-mapped EIPs in the windows area's unused top 1KB
  ;; (the win census owns its first 9KB); cleared with the verdicts.
  (func $uop_cut_slot (param $eip i32) (result i32)
    (i32.add (i32.add (global.get $uop_arena) (global.get $uop_wins_off))
      (i32.add (i32.const 0x3000)
        (i32.shl
          (i32.and (i32.xor (local.get $eip) (i32.shr_u (local.get $eip) (i32.const 8)))
                   (i32.const 255))
          (i32.const 2)))))
  (global $uop_cut_notes (mut i32) (i32.const 0))
  (func $uop_cut_note (param $eip i32)
    (global.set $uop_cut_notes (i32.add (global.get $uop_cut_notes) (i32.const 1)))
    (i32.store (call $uop_cut_slot (local.get $eip)) (local.get $eip)))
  (func $uop_cut_probe (param $eip i32) (result i32)
    (if (i32.eqz (global.get $uop_enabled)) (then (return (i32.const 0))))
    (i32.eq (i32.load (call $uop_cut_slot (local.get $eip))) (local.get $eip)))
  (func (export "uop_cut_notes") (result i32) (global.get $uop_cut_notes))
  ;; Point this instance at its arena and start it empty. A worker's arena is
  ;; carved out of memory that held another thread's threaded code, so the map
  ;; is garbage until this clears it.
  (func $uop_set_arena (param $base i32) (param $size i32)
    (local $big i32) (local $sc i32)
    ;; Up to 1MB (the main arena, a worker's 256KB) the layout is the fixed
    ;; $UOP_TAIL one. Bigger (A1's $UOP_ARENA_BIG): 8192 ranges and a start
    ;; bitmap of size/128, so the tail grows with the code it describes.
    (local.set $big (i32.gt_u (local.get $size) (i32.const 0x00100000)))
    ;; size/384: 8192 at 3MB, and in step with it past that (§47's mapped
    ;; arenas), so the range table never binds before the code area does.
    (global.set $UOP_RANGES_MAX (select (i32.div_u (local.get $size) (i32.const 384)) (i32.const 4096) (local.get $big)))
    (global.set $UOP_STARTS_BYTES
      (select (i32.shr_u (local.get $size) (i32.const 7)) (i32.const 0x2000) (local.get $big)))
    (global.set $uop_arena (local.get $base))
    ;; map sets: 1024 up to 6MB, then one doubling per doubling of the arena
    (global.set $uop_map_shift (i32.const 22))
    (local.set $sc (i32.div_u (local.get $size) (i32.const 0x300000)))
    (block $d (loop $l
      (br_if $d (i32.lt_u (local.get $sc) (i32.const 2)))
      (global.set $uop_map_shift (i32.sub (global.get $uop_map_shift) (i32.const 1)))
      (local.set $sc (i32.shr_u (local.get $sc) (i32.const 1)))
      (br $l)))
    (global.set $uop_map_bytes (i32.shl (i32.const 0x8000) (i32.sub (i32.const 22) (global.get $uop_map_shift))))
    (global.set $uop_code_bytes
      (i32.sub (local.get $size)
        (i32.add (i32.add (i32.add (i32.const 0xD000) (global.get $uop_map_bytes))
                          (i32.mul (global.get $UOP_RANGES_MAX) (i32.const 12)))
                 (global.get $UOP_STARTS_BYTES))))
    (global.set $uop_temps_off (global.get $uop_code_bytes))
    (global.set $uop_wins_off (i32.add (global.get $uop_code_bytes) (i32.const 0x4000)))
    (global.set $uop_map_off (i32.add (global.get $uop_code_bytes) (i32.const 0x9000)))
    (global.set $uop_ranges_off (i32.add (global.get $uop_map_off) (global.get $uop_map_bytes)))
    (global.set $uop_cwmap_off (i32.add (global.get $uop_ranges_off)
                                        (i32.mul (global.get $UOP_RANGES_MAX) (i32.const 12))))
    (global.set $uop_starts_off (i32.add (global.get $uop_cwmap_off) (global.get $UOP_CWMAP_BYTES)))
    (call $uop_flush_all))

  ;; GROW ($uop_opt2 0x40, docs/uop-tier-design.md section 58). A worker's
  ;; slot holds 116KB of programs. A worker with a bigger working set (Storm's
  ;; MPQ decoder in Diablo II: 350KB) evicts each program before it is next
  ;; needed and compiles the set again on every lap, while most of its 768KB
  ;; $THREAD_CACHE_BASE partition stays empty: the tier runs its loops. So a
  ;; worker seen churning takes the top $UOP_GROW_BYTES of that partition for
  ;; its arena, once, if the threaded code there now is clear of it. Both
  ;; belong to this instance alone, and $init_thread sets both afresh.
  (global $UOP_GROW_BYTES i32 (i32.const 0x00080000))
  (global $uop_grow_evicts i32 (i32.const 64))   ;; evictions since a flush-all that count as churning
  (func $uop_grown (result i32)
    (i32.lt_u (i32.sub (global.get $uop_arena) (global.get $THREAD_CACHE_BASE))
              (global.get $THREAD_CACHE_BASE_SIZE)))
  (func $uop_grow_try
    (local $at i32)
    (if (i32.lt_u (global.get $uop_strike_ev) (global.get $uop_grow_evicts)) (then (return)))
    (if (i32.eqz (i32.and (global.get $uop_opt2) (i32.const 0x40))) (then (return)))
    ;; a worker on its own slot
    (if (i32.ge_u (i32.sub (global.get $uop_arena) (global.get $UOP_THREAD_ARENAS)) (global.get $UOP_THREAD_ARENAS_SIZE))
      (then (return)))
    ;; spilled: $THREAD_END is the spill slot's, and the partition is in use
    (if (global.get $spill_active) (then (return)))
    (local.set $at (i32.sub (global.get $THREAD_END) (global.get $UOP_GROW_BYTES)))
    (if (i32.gt_u (i32.add (global.get $thread_alloc) (i32.const 0x10000)) (local.get $at)) (then (return)))
    (global.set $THREAD_END (local.get $at))
    (call $uop_set_arena (local.get $at) (global.get $UOP_GROW_BYTES)))
  ;; The bit went off: back to the slot, and the cache gets its end back.
  (func $uop_grow_end
    (local $end i32)
    (if (i32.or (i32.eqz (call $uop_grown))
                (i32.ne (i32.and (global.get $uop_opt2) (i32.const 0x40)) (i32.const 0))) (then (return)))
    (local.set $end (i32.add (global.get $uop_arena) (global.get $UOP_GROW_BYTES)))
    (if (global.get $spill_active)
      (then (global.set $spill_saved_end (local.get $end)))
      (else (global.set $THREAD_END (local.get $end))))
    (call $uop_set_arena
      (i32.add (global.get $UOP_THREAD_ARENAS)
        (i32.mul (i32.div_u (i32.sub (i32.sub (global.get $THREAD_BASE) (global.get $THREAD_CACHE_BASE))
                                     (global.get $THREAD_CACHE_MAIN_BYTES))
                            (global.get $THREAD_CACHE_STRIDE))
                 (global.get $UOP_THREAD_ARENA_STRIDE)))
      (global.get $UOP_THREAD_ARENA_STRIDE)))

  ;; A1: the main instance's arena for mask bit 0x8000. A worker's arena is
  ;; its tid slot, or the one it grew into, whatever the bit says. Answers whether it switched (the switch
  ;; flushes everything, as $uop_set_arena does).
  (func $uop_arena_pick (param $mask i32) (result i32)
    (local $want i32)
    (if (i32.and (i32.ne (global.get $uop_arena) (global.get $UOP_ARENA))
                 (i32.ne (global.get $uop_arena) (global.get $UOP_ARENA_BIG)))
      (then (return (i32.const 0))))
    (local.set $want (select (global.get $UOP_ARENA_BIG) (global.get $UOP_ARENA)
                             (i32.ne (i32.and (local.get $mask) (i32.const 0x8000)) (i32.const 0))))
    (if (i32.eq (local.get $want) (global.get $uop_arena)) (then (return (i32.const 0))))
    (call $uop_set_arena (local.get $want)
      (select (global.get $UOP_ARENA_BIG_SIZE) (global.get $UOP_ARENA_SIZE)
              (i32.eq (local.get $want) (global.get $UOP_ARENA_BIG))))
    (i32.const 1))

  ;; Main's optional arena owns physical backing, never guest VA/PTEs.
  ;; Shared memory is authoritative across instances; every reader/writer of
  ;; this record holds LOCK_VIRTUAL_MAP. Snapshot MEMM captures the owner and
  ;; bytes; GLOB captures main's layout. Workers retain their fixed tid slots.
  (global $UOP_PRIVATE_OWNER i32 (region.addr $UOP_PRIVATE_OWNER 0))
  (global $UOP_PRIVATE_OWNER_SIZE i32 (region.size $UOP_PRIVATE_OWNER))
  (global $uop_arena_mapped (mut i32) (i32.const 0)) ;; wasm base, 0 = none
  (global $uop_arena_home (mut i32) (i32.const 0))
  (global $uop_arena_home_size (mut i32) (i32.const 0))

  ;; Return the private extent's end on overlap, otherwise the candidate.
  ;; Used by both conflict tests and monotone placement scans under the lock.
  (func $uop_private_skip (param $base i32) (param $size i32) (result i32)
    (local $p i32) (local $n i32)
    (local.set $p (i32.load (global.get $UOP_PRIVATE_OWNER)))
    (local.set $n (i32.load offset=4 (global.get $UOP_PRIVATE_OWNER)))
    (if (local.get $n) (then
      (if (i32.and (i32.lt_u (local.get $base) (i32.add (local.get $p) (local.get $n)))
            (i32.gt_u (i32.add (local.get $base) (local.get $size)) (local.get $p)))
        (then (return (i32.add (local.get $p) (local.get $n)))))))
    (local.get $base))

  ;; Allocate from the high end so normal low-to-high guest allocations
  ;; keep their physical PTEs too. The pure planner validates each candidate
  ;; against every live guest record and the old private owner. No cursor,
  ;; hole, guest reservation or old-heap ownership is changed by this search.
  (func $uop_private_plan_window (param $lo i32) (param $hi i32) (param $size i32) (result i32)
    (local $cand i32) (local $i i32) (local $rec i32) (local $p i32) (local $n i32)
    (loop $again
      (if (i32.or (i32.lt_u (local.get $hi) (local.get $lo))
            (i32.gt_u (local.get $size) (i32.sub (local.get $hi) (local.get $lo))))
        (then (return (i32.const 0))))
      (local.set $cand (i32.sub (local.get $hi) (local.get $size)))
      ;; A successful exact-window plan excludes internal planner metadata
      ;; as well as both ownership classes, without claiming any guest state.
      (if (i32.eq (call $virtual_backing_plan_window
            (local.get $cand) (local.get $hi) (local.get $size)) (local.get $cand))
        (then (return (local.get $cand))))
      (local.set $p (i32.load (global.get $UOP_PRIVATE_OWNER)))
      (local.set $n (i32.load offset=4 (global.get $UOP_PRIVATE_OWNER)))
      (if (i32.and (i32.lt_u (local.get $cand) (i32.add (local.get $p) (local.get $n)))
            (i32.gt_u (local.get $hi) (local.get $p)))
        (then (local.set $hi (local.get $p)) (br $again)))
      (local.set $i (i32.const 0))
      (block $scanned (loop $scan
        (br_if $scanned (i32.ge_u (local.get $i) (i32.load (global.get $VIRTUAL_MAP_STATE))))
        (local.set $rec (i32.add (global.get $VIRTUAL_MAP_TABLE) (i32.shl (local.get $i) (i32.const 4))))
        (local.set $p (i32.load offset=8 (local.get $rec)))
        (local.set $n (i32.load offset=4 (local.get $rec)))
        (if (i32.and (i32.lt_u (local.get $cand) (i32.add (local.get $p) (local.get $n)))
              (i32.gt_u (local.get $hi) (local.get $p)))
          (then (local.set $hi (local.get $p)) (br $again)))
        (local.set $i (i32.add (local.get $i) (i32.const 1))) (br $scan)))
      ;; Only a planner-internal exclusion remains. Advance one page down;
      ;; the bound is finite and all requested sizes and backing are aligned.
      (local.set $hi (i32.sub (local.get $hi) (i32.const 4096))) (br $again))
    (i32.const 0))
  (func $uop_private_plan (param $size i32) (result i32)
    (local $w i32) (local $end i32)
    (local.set $w (call $uop_private_plan_window (global.get $VIRTUAL_BACKING_BASE)
      (region.end $VIRTUAL_BACKING_BASE) (local.get $size)))
    (if (local.get $w) (then (return (local.get $w))))
    (local.set $end (call $virtual_backing_ext_end))
    (if (local.get $end) (then (return (call $uop_private_plan_window
      (call $virtual_backing_ext_base) (local.get $end) (local.get $size)))))
    (i32.const 0))

  (func (export "set_uop_arena_mb") (param $mb i32) (result i32)
    (local $bytes i32) (local $w i32) (local $old i32) (local $old_size i32)
    (if (i32.ne (global.get $current_thread_id) (i32.const 1))
      (then (return (i32.const 0))))
    ;; Only the main execution instance owns the resizable arena. In
    ;; particular a render/service instance must not acquire main's owner.
    (if (i32.and (i32.eqz (global.get $uop_arena_mapped))
          (i32.and (i32.ne (global.get $uop_arena) (global.get $UOP_ARENA))
                   (i32.ne (global.get $uop_arena) (global.get $UOP_ARENA_BIG))))
      (then (return (i32.const 0))))
    ;; Reject negative/overflowing sizes before the MB shift or any mutation.
    (if (i32.gt_u (local.get $mb) (i32.shr_u (call $virtual_backing_max_extent) (i32.const 20)))
      (then (return (i32.const 0))))
    (call $lock_acquire (global.get $LOCK_VIRTUAL_MAP))
    (local.set $old (global.get $uop_arena_mapped))
    ;; A second instance initialized as main is not the physical owner.
    (if (i32.ne (local.get $old) (i32.load (global.get $UOP_PRIVATE_OWNER)))
      (then
        (call $lock_release (global.get $LOCK_VIRTUAL_MAP))
        (return (i32.const 0))))
    (local.set $old_size (i32.load offset=4 (global.get $UOP_PRIVATE_OWNER)))
    (if (i32.eqz (local.get $mb)) (then
      (if (local.get $old) (then
        (call $uop_set_arena (global.get $uop_arena_home) (global.get $uop_arena_home_size))
        (call $uop_arena_unmap (local.get $old))))
      (call $lock_release (global.get $LOCK_VIRTUAL_MAP))
      (return (global.get $uop_arena))))
    (local.set $bytes (i32.shl (local.get $mb) (i32.const 20)))
    ;; Prefer in-place shrink/grow. Temporarily omit our own extent only
    ;; while holding the lock; no guest allocator can observe the omission.
    ;; The planner is pure, so failure restores exactly the previous owner.
    (if (local.get $old) (then
      (if (i32.le_u (local.get $bytes)
            (i32.sub (call $virtual_backing_limit (local.get $old)) (local.get $old))) (then
        (i32.store offset=4 (global.get $UOP_PRIVATE_OWNER) (i32.const 0))
        (local.set $w (call $virtual_backing_plan_window (local.get $old)
          (i32.add (local.get $old) (local.get $bytes)) (local.get $bytes)))
        (i32.store offset=4 (global.get $UOP_PRIVATE_OWNER) (local.get $old_size))))))
    (if (i32.eqz (local.get $w))
      (then (local.set $w (call $uop_private_plan (local.get $bytes)))))
    (if (i32.eqz (local.get $w)) (then
      (call $lock_release (global.get $LOCK_VIRTUAL_MAP))
      (return (i32.const 0))))
    ;; No fallible operation follows. Invalidate old programs before making
    ;; any old backing reusable; stale enter ops fail uop_live's generation.
    (if (i32.eqz (local.get $old)) (then
      (global.set $uop_arena_home (global.get $uop_arena))
      (global.set $uop_arena_home_size
        (select (global.get $UOP_ARENA_BIG_SIZE) (global.get $UOP_ARENA_SIZE)
          (i32.eq (global.get $uop_arena) (global.get $UOP_ARENA_BIG))))))
    (memory.fill (local.get $w) (i32.const 0) (local.get $bytes))
    (call $uop_set_arena (local.get $w) (local.get $bytes))
    (if (i32.ne (local.get $old) (local.get $w))
      (then (call $uop_arena_unmap (local.get $old)))
      (else (if (i32.gt_u (local.get $old_size) (local.get $bytes)) (then
        (memory.fill (i32.add (local.get $old) (local.get $bytes)) (i32.const 0)
          (i32.sub (local.get $old_size) (local.get $bytes)))))))
    (i32.store (global.get $UOP_PRIVATE_OWNER) (local.get $w))
    (i32.store offset=4 (global.get $UOP_PRIVATE_OWNER) (local.get $bytes))
    (global.set $uop_arena_mapped (local.get $w))
    (call $lock_release (global.get $LOCK_VIRTUAL_MAP))
    (local.get $w))

  ;; Caller holds LOCK_VIRTUAL_MAP and has switched away from this arena.
  ;; No guest hole/cursor is changed: the placement scans see the freed span
  ;; directly as the complement of live guest and private ownership.
  (func $uop_arena_unmap (param $base i32)
    (if (i32.eqz (local.get $base)) (then (return)))
    (memory.fill (local.get $base) (i32.const 0)
      (i32.load offset=4 (global.get $UOP_PRIVATE_OWNER)))
    (i32.store (global.get $UOP_PRIVATE_OWNER) (i32.const 0))
    (i32.store offset=4 (global.get $UOP_PRIVATE_OWNER) (i32.const 0))
    (global.set $uop_arena_mapped (i32.const 0)))

  ;; The enter op, first in the head block's threaded code. Its operand is
  ;; the program header. Anything it cannot vouch for falls through into the
  ;; threaded block, which is the same code: the enter op is never needed for
  ;; correctness.
  (func $th_uop_enter (param $op i32)
    (local $nx_fn i32) (local $nx_op i32)
    (local $ep i32) (local $b0 i32) (local $b1 i32) (local $n i32) (local $spent i32)
    ;; $uop_live, not just the gen word: this op outlives the flush that
    ;; freed its program, and the bytes it names get reused.
    (if (i32.and
          (i32.and (call $uop_live (local.get $op))
                   (i32.eq (i32.load offset=4 (local.get $op)) (global.get $eip)))
          ;; $dbg_tier_guard, not $dbg_chain_guard: the handler histogram
          ;; must see the tier running (13-exports.wat $dbg_recompute).
          (i32.eqz (i32.or (global.get $dbg_tier_guard) (global.get $code16))))
      (then
        ;; --uop-opt: a program compiled with assumptions (nwin top bit,
        ;; 07e) takes its own enter ($th_uop_enter_opt): stamp check and S1
        ;; variant pick. Every other program pays this one load and test, so
        ;; mask 0 runs main's enter.
        (if (i32.lt_s (i32.load offset=8 (local.get $op)) (i32.const 0))
          (then (return_call $th_uop_enter_opt (local.get $op))))

        ;; Keep the windows the last run proved unless something they depend
        ;; on changed since; else poison them, so the first access through
        ;; each misses and guards its own page.
        ;; A plain load: an atomic one is a full barrier on arm64 (dmb ish
        ;; either side) on every entry, and orders nothing this needs -- the
        ;; epoch can move the instant after either load, and a program that
        ;; then runs on proven windows is exactly as covered by the per-access
        ;; guards as one that read it a moment earlier.
        (local.set $ep (i32.load (global.get $UOP_WIN_EPOCH)))
        (if (i32.eq (i32.load offset=28 (local.get $op)) (local.get $ep))
          (then (global.set $uop_win_kept (i32.add (global.get $uop_win_kept) (i32.const 1))))
          (else
            (global.set $uop_win_reset (i32.add (global.get $uop_win_reset) (i32.const 1)))
            (call $uop_windows_reset (local.get $op) (local.get $ep))))
        (local.set $b0 (global.get $block_budget))
        (local.set $b1 (call $uop_run (i32.add (local.get $op) (global.get $UOP_HDR))
                                      (local.get $b0)))
        (global.set $block_budget (local.get $b1))
        (global.set $uop_enters (i32.add (global.get $uop_enters) (i32.const 1)))
        (local.set $spent (i32.sub (local.get $b0) (local.get $b1)))
        (global.set $uop_blocks (i64.add (global.get $uop_blocks)
          (i64.extend_i32_s (local.get $spent))))
        (if (global.get $uop_hist_on) (then
          (global.set $uop_hist_enters (call $uop_hist_inc (global.get $uop_hist_enters)))
          (call $uop_hist_charge (local.get $spent))))
        ;; Per-program enters/blocks, kept in locals for the poor test below:
        ;; $spent becomes the running block total.
        (local.set $n (i32.add (i32.load offset=16 (local.get $op)) (i32.const 1)))
        (i32.store offset=16 (local.get $op) (local.get $n))
        (local.set $spent (i32.add (i32.load offset=20 (local.get $op)) (local.get $spent)))
        (i32.store offset=20 (local.get $op) (local.get $spent))
        ;; A trace's exit said how far it got (84 WORK); saturating, so a
        ;; long-lived program's sum never wraps back to "poor".
        (if (global.get $uop_xwork)
          (then
            (local.set $ep (i32.add (i32.load offset=32 (local.get $op)) (global.get $uop_xwork)))
            (i32.store offset=32 (local.get $op)
              (select (i32.const 0x40000000) (local.get $ep) (i32.gt_u (local.get $ep) (i32.const 0x40000000))))
            (global.set $uop_xwork (i32.const 0))))
        (if (global.get $uop_census) (then (call $uop_census_exit (local.get $op))))
        ;; It left through a megamorphic site's guard ($uop_icg_count): kill
        ;; it so the head recompiles without that inline cache. Its enters
        ;; are zeroed so neither poor test below can mark the head.
        (if (global.get $uop_icg_retire)
          (then
            (if (global.get $uop_census) (then (call $uop_census_prog (i32.const 12) (local.get $op))))
            (global.set $uop_icg_retire (i32.const 0))
            (global.set $uop_icg_mkills (i32.add (global.get $uop_icg_mkills) (i32.const 1)))
            (call $uop_kill (local.get $op))
            (call $uop_drop_ranges (local.get $op))
            (i32.store offset=16 (local.get $op) (i32.const 0))
            (local.set $n (i32.const 0))))
        ;; DFOLD preserved a specialized Jcc adjacent fall-through. Its
        ;; transfer is already charged, and jcc-finish owns no history write.
        (if (global.get $uop_dfold_exit_thread)
          (then
            ;; This exit also owns the ordinary per-program retirement test.
            (if (i32.and (i32.ge_u (local.get $n) (i32.const 256))
                         (i32.lt_u (local.get $spent) (i32.shl (local.get $n) (i32.const 1))))
              (then (call $uop_poor_check (local.get $op))))
            (global.set $ip (global.get $uop_dfold_exit_thread))
            ;; A guard must fall past its own enter op, rather than retry
            ;; the same failing program without guest work.
            (if (i32.and (i32.ne (global.get $uop_dfold_exit_skip_enter) (i32.const 0))
                         (i32.eq (i32.load (global.get $ip)) (i32.const 470)))
              (then (global.set $ip (i32.add (global.get $ip) (i32.const 8)))))
            (global.set $uop_dfold_exit_thread (i32.const 0))
            (global.set $uop_dfold_exit_skip_enter (i32.const 0))
            (global.set $steps (i32.sub (global.get $steps) (global.get $uop_dfold_exit_charge)))
            (global.set $uop_dfold_exit_charge (i32.const 0))
            (dispatch-next)))
        ;; EXITB: the batch is over, at the transfer target, as in threaded.
        (if (global.get $uop_bexit)
          (then
            (global.set $uop_bexit (i32.const 0))
            (global.set $block_budget (i32.const 0))
            (return)))
        ;; Resume in threaded code through $branch_end, adding back the block
        ;; it charges: an exit is not a transfer of its own. (An exit to the
        ;; head falls straight into the threaded head block instead, since
        ;; $branch_end would re-enter the program.)
        (if (i32.or (i32.ne (global.get $eip) (i32.load offset=4 (local.get $op)))
                    (i32.lt_s (local.get $b1) (i32.const 0)))
          (then
            (global.set $block_budget (i32.add (local.get $b1) (i32.const 1)))
            ;; $uop_poor_check's test, inline: the call is only made to retire
            (if (i32.and (i32.ge_u (local.get $n) (i32.const 256))
                         (i32.lt_u (local.get $spent) (i32.shl (local.get $n) (i32.const 1))))
              (then (call $uop_poor_check (local.get $op))))
            (return_call $branch_end)))
        (global.set $uop_head_exits (i32.add (global.get $uop_head_exits) (i32.const 1)))
        (i32.store offset=24 (local.get $op)
          (i32.add (i32.load offset=24 (local.get $op)) (i32.const 1)))
        ;; An exit at the head that spent no block did nothing at all: the
        ;; first access failed its guard (a store into a page holding decoded
        ;; code, say), and it will fail the same way next time. Such an entry
        ;; is exactly as poor as a short trip out of a side exit.
        (if (i32.eq (local.get $b0) (local.get $b1))
          (then (call $uop_poor_check (local.get $op))))))
    (dispatch-next))

  ;; --uop-opt 0x800: the program 07d op 113 EXITR may continue into at
  ;; $eip, the address a RET popped, instead of leaving through $branch_end
  ;; (which would charge the block EXITR already charged and dispatch the
  ;; head's enter op): the code to run, or 0 to leave. 0 for everything that
  ;; would make $branch_end stop or the enter op fall through -- debug and
  ;; yield guards, the breakpoint and SBH addresses, 16-bit code, the
  ;; census (it counts exits per program), a pending-context hook to run --
  ;; and for a program whose stamp is stale or whose S1 pick declines. The
  ;; windows are re-proved as the enter would. The blocks it spends are
  ;; credited to the program that was entered.
  (global $uop_ret_chains (mut i32) (i32.const 0))
  (func $uop_ret_chain (param $eip i32) (result i32)
    (local $op i32) (local $run i32) (local $ep i32)
    (if (i32.or
          (i32.or (i32.or (global.get $dbg_tier_guard) (global.get $code16))
                  (i32.or (global.get $yield_flag) (global.get $yield_reason)))
          (i32.or (i32.or (global.get $uop_census) (i32.or (global.get $dao_status) (global.get $pending_armed)))
                  (i32.or (i32.eq (local.get $eip) (global.get $bp_addr))
                          (i32.or (i32.eq (local.get $eip) (global.get $sbh_eip_a))
                                  (i32.eq (local.get $eip) (global.get $sbh_eip_b))))))
      (then (return (i32.const 0))))
    (local.set $op (call $uop_map_get (local.get $eip)))
    (if (i32.eqz (local.get $op)) (then (return (i32.const 0))))
    ;; The enter op's own eip test, and not redundant: a map way outlives the
    ;; flush that freed its program, and the code bump of the next
    ;; generation can put another head's live program at that very address.
    ;; $uop_map_get only proves "a live program starts here". Without this,
    ;; Spelunky's boot chained a RET into another head's program at batch
    ;; 3022 and returned to a wild EIP.
    (if (i32.ne (i32.load offset=4 (local.get $op)) (local.get $eip)) (then (return (i32.const 0))))
    ;; a chain does not count as an enter: the eviction cursor's heat mark
    ;; (stored here, before the window reset, so $op dies before that call)
    (i32.store offset=52 (local.get $op) (i32.const 1))
    (local.set $run (local.get $op))
    (if (i32.lt_s (i32.load offset=8 (local.get $op)) (i32.const 0))
      (then (if (call $uop_hdr_bad (local.get $op)) (then (return (i32.const 0))))
            (if (i32.ne (i32.and (global.get $uop_opt) (i32.const 0x200)) (i32.const 0))
              (then (local.set $run (call $uop_s1_pick (local.get $op)))
                    (if (i32.eqz (local.get $run)) (then (return (i32.const 0))))))))
    (local.set $ep (i32.load (global.get $UOP_WIN_EPOCH)))
    (if (i32.ne (i32.load offset=28 (local.get $run)) (local.get $ep))
      (then (call $uop_windows_reset (local.get $run) (local.get $ep))))
    (global.set $uop_ret_chains (i32.add (global.get $uop_ret_chains) (i32.const 1)))
    (i32.add (local.get $run) (global.get $UOP_HDR)))

  ;; ---- --uop-opt 0x200000: CALL-side chaining (docs/design/uop-optimizer-
  ;; pipeline.md §10.12) ----
  ;; 148 EXITC eip p / 150 EXITI v nx e0 p0 e1 p1 leave a program at a CALL
  ;; whose callee the region does not hold, the push already done, one
  ;; block charged as EXITR charges a RET's. With blocks left this continues
  ;; into the program compiled at the callee, by the very tests
  ;; $uop_ret_chain makes; the site remembers which program that was (EXITC
  ;; its one callee, EXITI the last two targets the slot held), so a hit
  ;; costs a compare and the liveness test instead of the map's hash. A
  ;; remembered program is only ever a hint: it must still be live at the
  ;; target (a kill, a flush, a code write or a poor retirement all clear
  ;; its gen word) and start at that EIP, or the map is asked again.
  (global $uop_call_chains (mut i32) (i32.const 0))
  (global $uop_pic_hits (mut i32) (i32.const 0))
  (global $uop_pic_fills (mut i32) (i32.const 0))
  (global $uop_pic_miss (mut i32) (i32.const 0))
  (global $uop_icall_refusals (mut i32) (i32.const 0))
  (global $uop_call_exits (mut i32) (i32.const 0))
  (func $uop_call_chain (param $pc i32) (result i32)
    (local $eip i32) (local $op i32) (local $c i32) (local $n i32) (local $k i32)
    (local $run i32) (local $ep i32)
    (global.set $uop_call_exits (i32.add (global.get $uop_call_exits) (i32.const 1)))
    (local.set $eip (global.get $eip))
    (if (i32.or
          (i32.or (i32.or (global.get $dbg_tier_guard) (global.get $code16))
                  (i32.or (global.get $yield_flag) (global.get $yield_reason)))
          (i32.or (i32.or (global.get $uop_census) (i32.or (global.get $dao_status) (global.get $pending_armed)))
                  (i32.or (i32.eq (local.get $eip) (global.get $bp_addr))
                          (i32.or (i32.eq (local.get $eip) (global.get $sbh_eip_a))
                                  (i32.eq (local.get $eip) (global.get $sbh_eip_b))))))
      (then (return (i32.const 0))))
    ;; the site's entries {eip, program}: EXITC's one at +4, EXITI's two at +12
    (if (i32.eq (i32.load (local.get $pc)) (i32.const 148))
      (then (local.set $c (i32.add (local.get $pc) (i32.const 4))) (local.set $n (i32.const 1)))
      (else (local.set $c (i32.add (local.get $pc) (i32.const 12))) (local.set $n (i32.const 2))))
    (block $hit
      (loop $l
        (if (i32.eq (i32.load (i32.add (local.get $c) (i32.shl (local.get $k) (i32.const 3)))) (local.get $eip))
          (then
            (local.set $op (i32.load offset=4 (i32.add (local.get $c) (i32.shl (local.get $k) (i32.const 3)))))
            (if (i32.ne (local.get $op) (i32.const 0))
              (then (if (call $uop_live (local.get $op))
                (then (if (i32.eq (i32.load offset=4 (local.get $op)) (local.get $eip))
                  ;; the eviction cursor's heat mark, as in $uop_ret_chain
                  ;; (here and on the fill below rather than after the merge,
                  ;; where it costs TurboFan a reload-heavy tail)
                  (then (i32.store offset=52 (local.get $op) (i32.const 1))
                        (global.set $uop_pic_hits (i32.add (global.get $uop_pic_hits) (i32.const 1)))
                        (br $hit)))))))))
        (local.set $k (i32.add (local.get $k) (i32.const 1)))
        (br_if $l (i32.lt_u (local.get $k) (local.get $n))))
      (local.set $op (call $uop_map_get (local.get $eip)))
      (if (i32.eqz (local.get $op))
        (then (global.set $uop_pic_miss (i32.add (global.get $uop_pic_miss) (i32.const 1)))
              (return (i32.const 0))))
      ;; $uop_ret_chain's eip test, for the same reason
      (if (i32.ne (i32.load offset=4 (local.get $op)) (local.get $eip)) (then (return (i32.const 0))))
      ;; newest first: EXITI's older entry moves down
      (if (i32.eq (local.get $n) (i32.const 2))
        (then (i64.store offset=8 (local.get $c) (i64.load (local.get $c)))))
      (i32.store (local.get $c) (local.get $eip))
      (i32.store offset=4 (local.get $c) (local.get $op))
      (i32.store offset=52 (local.get $op) (i32.const 1))
      (global.set $uop_pic_fills (i32.add (global.get $uop_pic_fills) (i32.const 1))))
    (local.set $run (local.get $op))
    (if (i32.lt_s (i32.load offset=8 (local.get $op)) (i32.const 0))
      (then (if (call $uop_hdr_bad (local.get $op)) (then (return (i32.const 0))))
            (if (i32.ne (i32.and (global.get $uop_opt) (i32.const 0x200)) (i32.const 0))
              (then (local.set $run (call $uop_s1_pick (local.get $op)))
                    (if (i32.eqz (local.get $run)) (then (return (i32.const 0))))))))
    (local.set $ep (i32.load (global.get $UOP_WIN_EPOCH)))
    (if (i32.ne (i32.load offset=28 (local.get $run)) (local.get $ep))
      (then (call $uop_windows_reset (local.get $run) (local.get $ep))))
    (global.set $uop_call_chains (i32.add (global.get $uop_call_chains) (i32.const 1)))
    (i32.add (local.get $run) (global.get $UOP_HDR)))

  ;; 149 ICHK: a target the threaded CALL does more for than push and jump
  ;; -- an API or COM thunk (win32_dispatch), NULL or a native-wndproc
  ;; marker, or any target at all under the protected store step -- is left
  ;; to it: the program exits at the call, before the push.
  (func $uop_icall_refused (param $t i32) (result i32)
    (if (i32.or (i32.or (i32.eqz (local.get $t)) (i32.ge_u (local.get $t) (i32.const 0xFFFE0000)))
                (i32.or (global.get $rep_store_step) (thunk-contains (local.get $t))))
      (then (global.set $uop_icall_refusals (i32.add (global.get $uop_icall_refusals) (i32.const 1)))
            (return (i32.const 1))))
    (i32.const 0))

  ;; 147 XTAG k isptr a (--uop-census only): count an exit of class k (07e
  ;; $uc_xclass) leaving to a (isptr: the temp a points at). An exit into
  ;; [$uop_xr_lo, $uop_xr_hi) -- a pacing busy-wait, say -- counts at k+16
  ;; instead, so a window can leave it out; an exit to an EIP that has a
  ;; live program counts again at k+32 (what a chain could have reached).
  ;; 64 counters in the windows area's free 0x2D00..0x2E00.
  (global $uop_xr_lo (mut i32) (i32.const 0))
  (global $uop_xr_hi (mut i32) (i32.const 0))
  (func $uop_xcls_slot (param $k i32) (result i32)
    (i32.add (i32.add (global.get $uop_arena) (global.get $uop_wins_off))
             (i32.add (i32.const 0x2D00) (i32.shl (i32.and (local.get $k) (i32.const 63)) (i32.const 2)))))
  (func $uop_xtag (param $pc i32)
    (local $k i32) (local $e i32) (local $s i32)
    (local.set $k (i32.load offset=4 (local.get $pc)))
    (local.set $e (i32.load offset=12 (local.get $pc)))
    (if (i32.load offset=8 (local.get $pc)) (then (local.set $e (i32.load (local.get $e)))))
    (if (i32.lt_u (i32.sub (local.get $e) (global.get $uop_xr_lo))
                  (i32.sub (global.get $uop_xr_hi) (global.get $uop_xr_lo)))
      (then (local.set $k (i32.add (local.get $k) (i32.const 16))))
      (else (if (call $uop_map_get (local.get $e))
        (then (local.set $s (call $uop_xcls_slot (i32.add (local.get $k) (i32.const 32))))
              (i32.store (local.get $s) (i32.add (i32.load (local.get $s)) (i32.const 1)))))))
    (local.set $s (call $uop_xcls_slot (local.get $k)))
    (i32.store (local.get $s) (i32.add (i32.load (local.get $s)) (i32.const 1))))
  (func (export "uop_xcls") (param $k i32) (result i32)
    (i32.load (call $uop_xcls_slot (local.get $k))))
  (func (export "set_uop_xrange") (param $lo i32) (param $hi i32)
    (global.set $uop_xr_lo (local.get $lo))
    (global.set $uop_xr_hi (local.get $hi)))
  ;; 0 call chains, 1 site-cache hits, 2 fills, 3 no program at the callee,
  ;; 4 ICHK refusals, 5 EXITC/EXITI transfers
  (func (export "uop_call_stat") (param $k i32) (result i32)
    (if (i32.eqz (local.get $k)) (then (return (global.get $uop_call_chains))))
    (if (i32.eq (local.get $k) (i32.const 1)) (then (return (global.get $uop_pic_hits))))
    (if (i32.eq (local.get $k) (i32.const 2)) (then (return (global.get $uop_pic_fills))))
    (if (i32.eq (local.get $k) (i32.const 3)) (then (return (global.get $uop_pic_miss))))
    (if (i32.eq (local.get $k) (i32.const 4)) (then (return (global.get $uop_icall_refusals))))
    (if (i32.eq (local.get $k) (i32.const 5)) (then (return (global.get $uop_call_exits))))
    (call $uc_call_stat (i32.sub (local.get $k) (i32.const 6))))

  ;; The enter for a program with an assumption block (header +8 top bit):
  ;; the same steps as $th_uop_enter, after the stamp check and the S1 pick.
  (func $th_uop_enter_opt (param $op i32)
    (local $nx_fn i32) (local $nx_op i32)
    (local $ep i32) (local $b0 i32) (local $b1 i32) (local $n i32) (local $spent i32) (local $run i32)
    ;; $uop_live, not just the gen word: this op outlives the flush that
    ;; freed its program, and the bytes it names get reused.
    (if (i32.and
          (i32.and (call $uop_live (local.get $op))
                   (i32.eq (i32.load offset=4 (local.get $op)) (global.get $eip)))
          ;; $dbg_tier_guard, not $dbg_chain_guard: the handler histogram
          ;; must see the tier running (13-exports.wat $dbg_recompute).
          (i32.eqz (i32.or (global.get $dbg_tier_guard) (global.get $code16))))
      (then
        ;; --uop-opt: what the program assumed when compiled ($uop_hdr_bad).
        ;; A stale stamp kills this program (its head recompiles under the
        ;; new state) and this entry falls through to the threaded block.
        ;; Only this one: every other way in ($uop_ret_chain, the call
        ;; chains, an S1 variant) checks the stamp itself and declines, so a
        ;; stale program is never run, and one whose assumptions still hold
        ;; -- most of them, often all -- keeps its code. (It used to flush
        ;; every program: Heroes III went stale twice in its 220-batch save-load
        ;; window, and each time recompiled every hot head -- 84% of that
        ;; window's compiles.)
        ;; S1 (0x200): the variant to run instead, if its guard holds; the
        ;; generic program ($op) keeps every statistic below.
        (local.set $run (local.get $op))
        (if (i32.lt_s (i32.load offset=8 (local.get $op)) (i32.const 0))
          (then (if (call $uop_hdr_bad (local.get $op))
                  (then (global.set $uop_opt_stampfail (i32.add (global.get $uop_opt_stampfail) (i32.const 1)))
                        (call $uop_kill (local.get $op))
                        (call $uop_drop_ranges (local.get $op))
                        (dispatch-next)))
                (if (i32.and (global.get $uop_opt) (i32.const 0x200))
                  (then (local.set $run (call $uop_s1_pick (local.get $op)))
                        (if (i32.eqz (local.get $run)) (then (dispatch-next)))))))
        ;; Keep the windows the last run proved unless something they depend
        ;; on changed since; else poison them, so the first access through
        ;; each misses and guards its own page.
        ;; A plain load: an atomic one is a full barrier on arm64 (dmb ish
        ;; either side) on every entry, and orders nothing this needs -- the
        ;; epoch can move the instant after either load, and a program that
        ;; then runs on proven windows is exactly as covered by the per-access
        ;; guards as one that read it a moment earlier.
        (local.set $ep (i32.load (global.get $UOP_WIN_EPOCH)))
        (if (i32.eq (i32.load offset=28 (local.get $run)) (local.get $ep))
          (then (global.set $uop_win_kept (i32.add (global.get $uop_win_kept) (i32.const 1))))
          (else
            (global.set $uop_win_reset (i32.add (global.get $uop_win_reset) (i32.const 1)))
            (call $uop_windows_reset (local.get $run) (local.get $ep))))
        (local.set $b0 (global.get $block_budget))
        (local.set $b1 (call $uop_run (i32.add (local.get $run) (global.get $UOP_HDR))
                                      (local.get $b0)))
        (global.set $block_budget (local.get $b1))
        (global.set $uop_enters (i32.add (global.get $uop_enters) (i32.const 1)))
        (local.set $spent (i32.sub (local.get $b0) (local.get $b1)))
        (global.set $uop_blocks (i64.add (global.get $uop_blocks)
          (i64.extend_i32_s (local.get $spent))))
        (if (global.get $uop_hist_on) (then
          (global.set $uop_hist_enters (call $uop_hist_inc (global.get $uop_hist_enters)))
          (call $uop_hist_charge (local.get $spent))))
        ;; Per-program enters/blocks, kept in locals for the poor test below:
        ;; $spent becomes the running block total.
        (local.set $n (i32.add (i32.load offset=16 (local.get $op)) (i32.const 1)))
        (i32.store offset=16 (local.get $op) (local.get $n))
        (local.set $spent (i32.add (i32.load offset=20 (local.get $op)) (local.get $spent)))
        (i32.store offset=20 (local.get $op) (local.get $spent))
        ;; A trace's exit said how far it got (84 WORK); saturating, so a
        ;; long-lived program's sum never wraps back to "poor".
        (if (global.get $uop_xwork)
          (then
            (local.set $ep (i32.add (i32.load offset=32 (local.get $op)) (global.get $uop_xwork)))
            (i32.store offset=32 (local.get $op)
              (select (i32.const 0x40000000) (local.get $ep) (i32.gt_u (local.get $ep) (i32.const 0x40000000))))
            (global.set $uop_xwork (i32.const 0))))
        (if (global.get $uop_census) (then (call $uop_census_exit (local.get $op))))
        ;; It left through a megamorphic site's guard ($uop_icg_count): kill
        ;; it so the head recompiles without that inline cache. Its enters
        ;; are zeroed so neither poor test below can mark the head.
        (if (global.get $uop_icg_retire)
          (then
            (if (global.get $uop_census) (then (call $uop_census_prog (i32.const 12) (local.get $op))))
            (global.set $uop_icg_retire (i32.const 0))
            (global.set $uop_icg_mkills (i32.add (global.get $uop_icg_mkills) (i32.const 1)))
            (if (i32.ne (local.get $run) (local.get $op))
              (then (call $uop_kill (local.get $run)) (call $uop_drop_ranges (local.get $run))))
            (call $uop_kill (local.get $op))
            (call $uop_drop_ranges (local.get $op))
            (i32.store offset=16 (local.get $op) (i32.const 0))
            (local.set $n (i32.const 0))))
        ;; DFOLD preserved a specialized Jcc adjacent fall-through. Its
        ;; transfer is already charged, and jcc-finish owns no history write.
        (if (global.get $uop_dfold_exit_thread)
          (then
            ;; This exit also owns the ordinary per-program retirement test.
            (if (i32.and (i32.ge_u (local.get $n) (i32.const 256))
                         (i32.lt_u (local.get $spent) (i32.shl (local.get $n) (i32.const 1))))
              (then (call $uop_poor_check (local.get $op))))
            (global.set $ip (global.get $uop_dfold_exit_thread))
            ;; A guard must fall past its own enter op, rather than retry
            ;; the same failing program without guest work.
            (if (i32.and (i32.ne (global.get $uop_dfold_exit_skip_enter) (i32.const 0))
                         (i32.eq (i32.load (global.get $ip)) (i32.const 470)))
              (then (global.set $ip (i32.add (global.get $ip) (i32.const 8)))))
            (global.set $uop_dfold_exit_thread (i32.const 0))
            (global.set $uop_dfold_exit_skip_enter (i32.const 0))
            (global.set $steps (i32.sub (global.get $steps) (global.get $uop_dfold_exit_charge)))
            (global.set $uop_dfold_exit_charge (i32.const 0))
            (dispatch-next)))
        ;; EXITB: the batch is over, at the transfer target, as in threaded.
        (if (global.get $uop_bexit)
          (then
            (global.set $uop_bexit (i32.const 0))
            (global.set $block_budget (i32.const 0))
            (return)))
        ;; Resume in threaded code through $branch_end, adding back the block
        ;; it charges: an exit is not a transfer of its own. (An exit to the
        ;; head falls straight into the threaded head block instead, since
        ;; $branch_end would re-enter the program.)
        (if (i32.or (i32.ne (global.get $eip) (i32.load offset=4 (local.get $op)))
                    (i32.lt_s (local.get $b1) (i32.const 0)))
          (then
            (global.set $block_budget (i32.add (local.get $b1) (i32.const 1)))
            ;; $uop_poor_check's test, inline: the call is only made to retire
            (if (i32.and (i32.ge_u (local.get $n) (i32.const 256))
                         (i32.lt_u (local.get $spent) (i32.shl (local.get $n) (i32.const 1))))
              (then (call $uop_poor_check (local.get $op))))
            (return_call $branch_end)))
        (global.set $uop_head_exits (i32.add (global.get $uop_head_exits) (i32.const 1)))
        (i32.store offset=24 (local.get $op)
          (i32.add (i32.load offset=24 (local.get $op)) (i32.const 1)))
        ;; An exit at the head that spent no block did nothing at all: the
        ;; first access failed its guard (a store into a page holding decoded
        ;; code, say), and it will fail the same way next time. Such an entry
        ;; is exactly as poor as a short trip out of a side exit.
        (if (i32.eq (local.get $b0) (local.get $b1))
          (then (call $uop_poor_check (local.get $op))))))
    (dispatch-next))

  ;; Retire a program that is entered often and does almost nothing per
  ;; entry: the enter/exit is then pure overhead. Blocks per entry measure a
  ;; loop's work (its trips); they cannot measure a trace's, since a trace
  ;; never comes back to its head and under --branch-clock straight-line code
  ;; spends no block at all -- a 400-instruction run ending in one jnz scores
  ;; 1. So a trace is also credited the x86 instructions each exit's WORK op
  ;; names, and is poor only when it averages fewer than $UOP_POOR_WORK of
  ;; them per entry as well (docs/uop-tier-design.md §21.1). A loop's work
  ;; word stays 0, so for loops the rule is exactly the old one.
  (func $uop_poor_check (param $op i32)
    (if (i32.and
          (i32.and (i32.ge_u (i32.load offset=16 (local.get $op)) (i32.const 256))
                   (i32.lt_u (i32.load offset=20 (local.get $op))
                             (i32.shl (i32.load offset=16 (local.get $op)) (i32.const 1))))
          (i32.lt_u (i32.div_u (i32.load offset=32 (local.get $op)) (global.get $UOP_POOR_WORK))
                    (i32.load offset=16 (local.get $op))))
      (then
        (global.set $uop_retired_poor (i32.add (global.get $uop_retired_poor) (i32.const 1)))
        (if (global.get $uop_census)
          (then (call $uop_census_ev (i32.const 2) (i32.load offset=4 (local.get $op))
                  (i32.load offset=16 (local.get $op)) (i32.load offset=20 (local.get $op))
                  (global.get $eip))
                (call $uop_census_exits (local.get $op))))
        (call $uop_retire_poor (local.get $op)))))

  (func $uop_arena_addr (export "uop_arena") (result i32) (global.get $uop_arena))
  (func (export "uop_reg_base") (result i32) (global.get $reg_base))
  ;; A test's direct run has no enter op to act on a megamorphic exit.
  (func (export "uop_run") (param $pc i32) (param $budget i32) (result i32)
    (local $r i32)
    ;; Raw diagnostic programs are host supplied and have no coverage lease.
    (call $pending_gap)
    (if (global.get $pending_active) (then (call $pending_gap)))
    (global.set $pending_active (i32.const 1))
    (local.set $r (call $uop_run (local.get $pc) (local.get $budget)))
    (global.set $uop_icg_retire (i32.const 0))
    (global.set $pending_active (i32.const 0))
    (local.get $r))
  ;; CF | ZF<<1 | SF<<2 | OF<<3 | PF<<4, so a test can compare two arms'
  ;; flags whatever lazy representation each left behind.
  (func (export "uop_flags") (result i32)
    (i32.or
      (i32.or (i32.or (call $get_cf) (i32.shl (call $get_zf) (i32.const 1)))
              (i32.or (i32.shl (call $get_sf) (i32.const 2)) (i32.shl (call $get_of) (i32.const 3))))
      (i32.shl (call $get_pf) (i32.const 4))))
  ;; AF alone (test-uop-compiler compares it beside uop_flags: kind 38's
  ;; ROTF keeps the incoming record's AF)
  (func (export "uop_af") (result i32) (call $get_af))
  (func (export "uop_stats") (param $which i32) (result i32)
    (if (i32.eq (local.get $which) (i32.const 0)) (then (return (global.get $uop_guard_fails))))
    (if (i32.eq (local.get $which) (i32.const 1)) (then (return (global.get $uop_reguards))))
    (if (i32.eq (local.get $which) (i32.const 2)) (then (return (global.get $uop_installs))))
    (if (i32.eq (local.get $which) (i32.const 3)) (then (return (global.get $uop_kills))))
    (if (i32.eq (local.get $which) (i32.const 4)) (then (return (global.get $uop_enters))))
    (if (i32.eq (local.get $which) (i32.const 5)) (then (return (i32.wrap_i64 (global.get $uop_blocks)))))
    (if (i32.eq (local.get $which) (i32.const 6)) (then (return (global.get $uop_head_exits))))
    (if (i32.eq (local.get $which) (i32.const 7)) (then (return (global.get $uop_retired_poor))))
    (if (i32.eq (local.get $which) (i32.const 8)) (then (return (global.get $uop_gen))))
    (if (i32.eq (local.get $which) (i32.const 9)) (then (return (global.get $uop_win_kept))))
    (if (i32.eq (local.get $which) (i32.const 10)) (then (return (global.get $uop_win_reset))))
    ;; The code-write filter: writes it skipped, writes it scanned, rebuilds.
    (if (i32.eq (local.get $which) (i32.const 11)) (then (return (global.get $uop_cw_skipped))))
    (if (i32.eq (local.get $which) (i32.const 12)) (then (return (global.get $uop_cw_scans))))
    (if (i32.eq (local.get $which) (i32.const 13)) (then (return (global.get $uop_cw_rebuilds))))
    ;; Wide re-guards: pages proved, growth stopped by a non-adjacent backing page.
    (if (i32.eq (local.get $which) (i32.const 14)) (then (return (global.get $uop_rg_pages))))
    (if (i32.eq (local.get $which) (i32.const 15)) (then (return (global.get $uop_rg_nonadj))))
    ;; 16 DIVW exits; ICG 17/18 call r/m pass/fail, 19/20 IAT pass/fail
    (if (i32.eq (local.get $which) (i32.const 16)) (then (return (global.get $uop_div_exits))))
    (if (i32.eq (local.get $which) (i32.const 17)) (then (return (global.get $uop_icg_pass0))))
    (if (i32.eq (local.get $which) (i32.const 18)) (then (return (global.get $uop_icg_fail0))))
    (if (i32.eq (local.get $which) (i32.const 19)) (then (return (global.get $uop_icg_pass1))))
    (if (i32.eq (local.get $which) (i32.const 20)) (then (return (global.get $uop_icg_fail1))))
    ;; 21 sites found megamorphic, 22 programs killed for one (section 23)
    (if (i32.eq (local.get $which) (i32.const 21)) (then (return (global.get $uop_icg_megas))))
    (if (i32.eq (local.get $which) (i32.const 22)) (then (return (global.get $uop_icg_mkills))))
    ;; 23 programs evicted, 24 hot tiles the cursor passed over, 25 reclaims
    (if (i32.eq (local.get $which) (i32.const 23)) (then (return (global.get $uop_evicted))))
    (if (i32.eq (local.get $which) (i32.const 24)) (then (return (global.get $uop_evict_skips))))
    (if (i32.eq (local.get $which) (i32.const 25)) (then (return (global.get $uop_evict_runs))))
    ;; 26 the arena bytes programs have tiled ($uop_top; its code area is
    ;; uop_layout 1)
    (if (i32.eq (local.get $which) (i32.const 26)) (then (return (global.get $uop_top))))
    (i32.const 0))
  ;; Where the lowering may write: 0 code base, 1 code bytes, 2 temps base,
  ;; 3 windows base.
  (func (export "uop_layout") (param $which i32) (result i32)
    (if (i32.eq (local.get $which) (i32.const 0)) (then (return (global.get $uop_arena))))
    (if (i32.eq (local.get $which) (i32.const 1)) (then (return (global.get $uop_code_bytes))))
    (if (i32.eq (local.get $which) (i32.const 2))
      (then (return (i32.add (global.get $uop_arena) (global.get $uop_temps_off)))))
    (if (i32.eq (local.get $which) (i32.const 3))
      (then (return (i32.add (global.get $uop_arena) (global.get $uop_wins_off)))))
    (i32.const 0))
  ;; Off also retires every installed program: bumping the generation makes
  ;; each enter op already in threaded code fall straight through, so the
  ;; switch takes effect mid-run without a cache flush.
  (func (export "set_uop") (param $on i32)
    (global.set $uop_enabled (i32.ne (local.get $on) (i32.const 0)))
    (if (i32.eqz (global.get $uop_enabled)) (then (call $uop_flush)))
    (call $bx_hot_gate_refresh))
  (func (export "get_uop") (result i32) (global.get $uop_enabled))
  ;; ---- snapshot load under other translation flags (docs/snapshot.md) ----
  ;; The µop tier's launch knobs (--uop-sse, --uop-retry-ladder, --uop-opt,
  ;; --uop-hot-age, --block-exec-walk-k, --uop-census ...) only decide how
  ;; guest code is translated, so they are not in a snapshot's fingerprint.
  ;; A restore overwrites every global, these too, with the saved run's; the
  ;; host reads them here before the restore and writes them back after it
  ;; (lib/snapshot/session.js), then calls xlat_reset. The list is every
  ;; global those flags' setters write, nothing derived.
  (func (export "xlat_policy_count") (result i32) (i32.const 49))
  (func (export "xlat_policy_get") (param $k i32) (result i32)
    (if (i32.eq (local.get $k) (i32.const 0)) (then (return (global.get $uop_enabled))))
    (if (i32.eq (local.get $k) (i32.const 1)) (then (return (global.get $uop_census))))
    (if (i32.eq (local.get $k) (i32.const 2)) (then (return (global.get $uop_rg_lazy))))
    (if (i32.eq (local.get $k) (i32.const 3)) (then (return (global.get $uop_rg_mask))))
    (if (i32.eq (local.get $k) (i32.const 4)) (then (return (global.get $uwc_on))))
    (if (i32.eq (local.get $k) (i32.const 5)) (then (return (global.get $uop_x87_census))))
    (if (i32.eq (local.get $k) (i32.const 6)) (then (return (global.get $uop_dbg_lo))))
    (if (i32.eq (local.get $k) (i32.const 7)) (then (return (global.get $uop_dbg_hi))))
    (if (i32.eq (local.get $k) (i32.const 8)) (then (return (global.get $uop_vol_on))))
    (if (i32.eq (local.get $k) (i32.const 9)) (then (return (global.get $uop_evict))))
    (if (i32.eq (local.get $k) (i32.const 10)) (then (return (global.get $uop_xr_lo))))
    (if (i32.eq (local.get $k) (i32.const 11)) (then (return (global.get $uop_xr_hi))))
    (if (i32.eq (local.get $k) (i32.const 12)) (then (return (global.get $UOP_POOR_WORK))))
    (if (i32.eq (local.get $k) (i32.const 13)) (then (return (global.get $uop_icg_mega))))
    (if (i32.eq (local.get $k) (i32.const 14)) (then (return (global.get $uc_r2_lo))))
    (if (i32.eq (local.get $k) (i32.const 15)) (then (return (global.get $uc_r2_hi))))
    (if (i32.eq (local.get $k) (i32.const 16)) (then (return (global.get $uc_mcopy_on))))
    (if (i32.eq (local.get $k) (i32.const 17)) (then (return (global.get $uc_ladder))))
    (if (i32.eq (local.get $k) (i32.const 18)) (then (return (global.get $uc_trace))))
    (if (i32.eq (local.get $k) (i32.const 19)) (then (return (global.get $uc_trace_cut))))
    (if (i32.eq (local.get $k) (i32.const 20)) (then (return (global.get $uc_trace_min_chained))))
    (if (i32.eq (local.get $k) (i32.const 21)) (then (return (global.get $uc_trace_min))))
    (if (i32.eq (local.get $k) (i32.const 22)) (then (return (global.get $uc_trace_max))))
    (if (i32.eq (local.get $k) (i32.const 23)) (then (return (global.get $uc_muldiv))))
    (if (i32.eq (local.get $k) (i32.const 24)) (then (return (global.get $uc_intx))))
    (if (i32.eq (local.get $k) (i32.const 25)) (then (return (global.get $uc_icall))))
    (if (i32.eq (local.get $k) (i32.const 26)) (then (return (global.get $uc_iat))))
    (if (i32.eq (local.get $k) (i32.const 27)) (then (return (global.get $uc_sse))))
    (if (i32.eq (local.get $k) (i32.const 28)) (then (return (global.get $uop_opt))))
    (if (i32.eq (local.get $k) (i32.const 29)) (then (return (global.get $uc_c2_max))))
    (if (i32.eq (local.get $k) (i32.const 30)) (then (return (global.get $uc_c2_ins))))
    (if (i32.eq (local.get $k) (i32.const 31)) (then (return (global.get $uc_sse_native))))
    (if (i32.eq (local.get $k) (i32.const 32)) (then (return (global.get $uc_mmx))))
    (if (i32.eq (local.get $k) (i32.const 33)) (then (return (global.get $uc_x87))))
    (if (i32.eq (local.get $k) (i32.const 34)) (then (return (global.get $uc_x87_native))))
    (if (i32.eq (local.get $k) (i32.const 35)) (then (return (global.get $uc_leave))))
    (if (i32.eq (local.get $k) (i32.const 36)) (then (return (global.get $uc_rep))))
    (if (i32.eq (local.get $k) (i32.const 37)) (then (return (global.get $uop_nobump_on))))
    (if (i32.eq (local.get $k) (i32.const 38)) (then (return (global.get $uop_desk_bump))))
    (if (i32.eq (local.get $k) (i32.const 39)) (then (return (global.get $bx_hot_sticky))))
    (if (i32.eq (local.get $k) (i32.const 40)) (then (return (global.get $bx_hot_age))))
    (if (i32.eq (local.get $k) (i32.const 41)) (then (return (global.get $bx_walk_hot_k))))
    (if (i32.eq (local.get $k) (i32.const 42)) (then (return (global.get $uc_icall_retry))))
    (if (i32.eq (local.get $k) (i32.const 43)) (then (return (global.get $uop_icg_respec))))
    (if (i32.eq (local.get $k) (i32.const 44)) (then (return (global.get $uop_strike_max))))
    (if (i32.eq (local.get $k) (i32.const 45)) (then (return (global.get $uop_strike_blocks))))
    (if (i32.eq (local.get $k) (i32.const 46)) (then (return (global.get $uop_strike_regime))))
    (if (i32.eq (local.get $k) (i32.const 47)) (then (return (global.get $uop_opt2))))
    (if (i32.eq (local.get $k) (i32.const 48)) (then (return (global.get $uop_qs_fold))))
    (i32.const 0))
  (func (export "xlat_policy_set") (param $k i32) (param $v i32)
    (if (i32.eq (local.get $k) (i32.const 0)) (then (global.set $uop_enabled (local.get $v)) (return)))
    (if (i32.eq (local.get $k) (i32.const 1)) (then (global.set $uop_census (local.get $v)) (return)))
    (if (i32.eq (local.get $k) (i32.const 2)) (then (global.set $uop_rg_lazy (local.get $v)) (return)))
    (if (i32.eq (local.get $k) (i32.const 3)) (then (global.set $uop_rg_mask (local.get $v)) (return)))
    (if (i32.eq (local.get $k) (i32.const 4)) (then (global.set $uwc_on (local.get $v)) (return)))
    (if (i32.eq (local.get $k) (i32.const 5)) (then (global.set $uop_x87_census (local.get $v)) (return)))
    (if (i32.eq (local.get $k) (i32.const 6)) (then (global.set $uop_dbg_lo (local.get $v)) (return)))
    (if (i32.eq (local.get $k) (i32.const 7)) (then (global.set $uop_dbg_hi (local.get $v)) (return)))
    (if (i32.eq (local.get $k) (i32.const 8)) (then (global.set $uop_vol_on (local.get $v)) (return)))
    (if (i32.eq (local.get $k) (i32.const 9)) (then (global.set $uop_evict (local.get $v)) (return)))
    (if (i32.eq (local.get $k) (i32.const 10)) (then (global.set $uop_xr_lo (local.get $v)) (return)))
    (if (i32.eq (local.get $k) (i32.const 11)) (then (global.set $uop_xr_hi (local.get $v)) (return)))
    (if (i32.eq (local.get $k) (i32.const 12)) (then (global.set $UOP_POOR_WORK (local.get $v)) (return)))
    (if (i32.eq (local.get $k) (i32.const 13)) (then (global.set $uop_icg_mega (local.get $v)) (return)))
    (if (i32.eq (local.get $k) (i32.const 14)) (then (global.set $uc_r2_lo (local.get $v)) (return)))
    (if (i32.eq (local.get $k) (i32.const 15)) (then (global.set $uc_r2_hi (local.get $v)) (return)))
    (if (i32.eq (local.get $k) (i32.const 16)) (then (global.set $uc_mcopy_on (local.get $v)) (return)))
    (if (i32.eq (local.get $k) (i32.const 17)) (then (global.set $uc_ladder (local.get $v)) (return)))
    (if (i32.eq (local.get $k) (i32.const 18)) (then (global.set $uc_trace (local.get $v)) (return)))
    (if (i32.eq (local.get $k) (i32.const 19)) (then (global.set $uc_trace_cut (local.get $v)) (return)))
    (if (i32.eq (local.get $k) (i32.const 20)) (then (global.set $uc_trace_min_chained (local.get $v)) (return)))
    (if (i32.eq (local.get $k) (i32.const 21)) (then (global.set $uc_trace_min (local.get $v)) (return)))
    (if (i32.eq (local.get $k) (i32.const 22)) (then (global.set $uc_trace_max (local.get $v)) (return)))
    (if (i32.eq (local.get $k) (i32.const 23)) (then (global.set $uc_muldiv (local.get $v)) (return)))
    (if (i32.eq (local.get $k) (i32.const 24)) (then (global.set $uc_intx (local.get $v)) (return)))
    (if (i32.eq (local.get $k) (i32.const 25)) (then (global.set $uc_icall (local.get $v)) (return)))
    (if (i32.eq (local.get $k) (i32.const 26)) (then (global.set $uc_iat (local.get $v)) (return)))
    (if (i32.eq (local.get $k) (i32.const 27)) (then (global.set $uc_sse (local.get $v)) (return)))
    (if (i32.eq (local.get $k) (i32.const 28)) (then (global.set $uop_opt (local.get $v)) (return)))
    (if (i32.eq (local.get $k) (i32.const 29)) (then (global.set $uc_c2_max (local.get $v)) (return)))
    (if (i32.eq (local.get $k) (i32.const 30)) (then (global.set $uc_c2_ins (local.get $v)) (return)))
    (if (i32.eq (local.get $k) (i32.const 31)) (then (global.set $uc_sse_native (local.get $v)) (return)))
    (if (i32.eq (local.get $k) (i32.const 32)) (then (global.set $uc_mmx (local.get $v)) (return)))
    (if (i32.eq (local.get $k) (i32.const 33)) (then (global.set $uc_x87 (local.get $v)) (return)))
    (if (i32.eq (local.get $k) (i32.const 34)) (then (global.set $uc_x87_native (local.get $v)) (return)))
    (if (i32.eq (local.get $k) (i32.const 35)) (then (global.set $uc_leave (local.get $v)) (return)))
    (if (i32.eq (local.get $k) (i32.const 36)) (then (global.set $uc_rep (local.get $v)) (return)))
    (if (i32.eq (local.get $k) (i32.const 37)) (then (global.set $uop_nobump_on (local.get $v)) (return)))
    (if (i32.eq (local.get $k) (i32.const 38)) (then (global.set $uop_desk_bump (local.get $v)) (return)))
    (if (i32.eq (local.get $k) (i32.const 39)) (then (global.set $bx_hot_sticky (local.get $v)) (return)))
    (if (i32.eq (local.get $k) (i32.const 40)) (then (global.set $bx_hot_age (local.get $v)) (return)))
    (if (i32.eq (local.get $k) (i32.const 41)) (then (global.set $bx_walk_hot_k (local.get $v)) (return)))
    (if (i32.eq (local.get $k) (i32.const 42)) (then (global.set $uc_icall_retry (local.get $v)) (return)))
    (if (i32.eq (local.get $k) (i32.const 43)) (then (global.set $uop_icg_respec (local.get $v)) (return)))
    (if (i32.eq (local.get $k) (i32.const 44)) (then (global.set $uop_strike_max (local.get $v)) (return)))
    (if (i32.eq (local.get $k) (i32.const 45)) (then (global.set $uop_strike_blocks (local.get $v)) (return)))
    (if (i32.eq (local.get $k) (i32.const 46)) (then (global.set $uop_strike_regime (local.get $v)) (return)))
    (if (i32.eq (local.get $k) (i32.const 47)) (then (global.set $uop_opt2 (local.get $v)) (return)))
    (if (i32.eq (local.get $k) (i32.const 48)) (then (global.set $uop_qs_fold (local.get $v)) (return))))
  ;; Everything translated under the saved run's policy goes, so the loaded
  ;; run builds it again under its own: every program and verdict
  ;; ($uop_flush_all), the shared hot table, the A1 arena choice and the fold
  ;; maps $uop_opt owns, and (at this instance's next $run loop head) its
  ;; whole decode cache, which also drops the page index's no-bump marks and
  ;; every enter op. Then the derived gates of the policy globals. A census
  ;; asked for at this load starts from zeroed buffers. Guest state is
  ;; untouched: this is the flush a FlushInstructionCache(NULL) makes.
  (func (export "xlat_reset")
    (global.set $bx_hot_age_left (global.get $bx_hot_age))
    (call $bx_hot_gate_refresh)
    (memory.fill (global.get $UOP_FOLD_WRITTEN) (i32.const 0) (i32.const 256))
    (memory.fill (global.get $UOP_FOLD_PAGES) (i32.const 0) (i32.const 512))
    (drop (call $uop_arena_pick (global.get $uop_opt)))
    (call $uop_grow_end)
    (call $uop_flush_all)
    (memory.fill (global.get $UOP_HOT) (i32.const 0) (global.get $UOP_HOT_SIZE))
    (if (global.get $uwc_on) (then (memory.fill (call $uwc_base) (i32.const 0) (i32.const 0x2400))))
    (if (global.get $uop_x87_census)
      (then (memory.fill (call $uop_x87_hist_slot (i32.const 0)) (i32.const 0) (i32.const 2304))))
    (global.set $thread_flush_pending (i32.const 1)))
  (func (export "uop_add_range") (param $lo i32) (param $hi i32) (param $pc i32) (result i32)
    (call $pending_gap) ;; Arbitrary host-created metadata has no coverage lease.
    (call $uop_add_range (local.get $lo) (local.get $hi) (local.get $pc)))
  (func (export "uop_flush") (call $uop_flush))
  (func (export "uop_gen") (result i32) (global.get $uop_gen))
  ;; Test hook: install a hand-built program for $eip without the hotness
  ;; gate, exactly as $uop_try would.
  (func (export "set_uop_poor_work") (param $n i32)
    (global.set $UOP_POOR_WORK (select (local.get $n) (i32.const 1) (local.get $n))))
  (func (export "uop_install") (param $eip i32) (param $pc i32)
    ;; Only this instance's immediately preceding native compilation is covered.
    (if (i32.or (i32.eqz (local.get $pc))
          (i32.or (i32.ne (local.get $pc) (global.get $pending_compiled_pc))
            (i32.or (i32.ne (local.get $eip) (global.get $pending_compiled_eip))
                    (i32.ne (global.get $uop_gen) (global.get $pending_compiled_gen)))))
      (then (call $pending_gap)))
    (global.set $pending_compiled_pc (i32.const 0))
    (call $uop_install (local.get $eip) (local.get $pc)))
