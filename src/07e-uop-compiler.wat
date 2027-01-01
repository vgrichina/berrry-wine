  ;; ===================================================================
  ;; 07e-uop-compiler.wat — x86 -> micro-op lowering for 07d
  ;; ===================================================================
  ;;
  ;; docs/uop-tier-design.md. $uop_try (07d) calls $uop_compile when
  ;; $bx_hot_bump finds a hot branch target. It decodes the guest bytes around
  ;; that head, keeps the loop the head belongs to (every instruction reachable
  ;; from the head that can reach it again), lowers it to the engine's RISC
  ;; ops and writes the program into $UOP_ARENA. Everything it writes is data:
  ;; the engine is a fixed function, and no wasm is generated at run time.
  ;;
  ;; What the lowering does beyond a 1:1 translation:
  ;;   * guest registers ARE vregs 0-7, so a 32-bit reg-reg ALU op is one uop
  ;;     and a load/store addresses [base + idx<<sc + disp] in one uop;
  ;;   * flag forwarding: a Jcc reads the producing instruction's operands
  ;;     directly (cmp+jb -> BLTU, dec+jnz -> BNEZ, test+jz -> BEQZ ...), no
  ;;     flag globals are written on the fast path;
  ;;   * flag liveness: the lazy flag record is materialized (REC) only in exit
  ;;     stubs, and at a control-flow merge only when the merged flags are live
  ;;     and the incoming producers disagree; the first iteration is peeled when
  ;;     that is what keeps the steady-state loop free of a merge REC;
  ;;   * operands a later exit needs but the loop overwrites are snapshotted
  ;;     into temps, and only those (demand-driven, iterated to a fixed point);
  ;;   * memory windows: each address stream gets a window the engine guards
  ;;     once per page ("the start of the range is fast, so the range is");
  ;;   * exact block accounting (BUDGET in 07d);
  ;;   * exact deopt: every exit and every failed access leaves through a stub
  ;;     that sets EIP and the flag record exactly as threaded code would have.
  ;;
  ;; Working memory is $UOP_CSCRATCH, laid out below. Nothing in it outlives
  ;; one compile. Maps are open-addressed with a generation stamp per entry,
  ;; so clearing one is a counter bump rather than a fill.
  ;;
  ;; Instruction record (256 bytes, $UC_INSN + k*256):
  ;;   +0 a  +4 next  +8 kind  +12 op  +16 w  +20 cc  +24 target  +28 n
  ;;   +32 sw  +36 signed  +40 flags  +44 block  +48 loop position  +52 len
  ;;   +56 op0  +80 op1  +104 op2   (24 bytes each, see $uc_opr)
  ;;   +128 recipe kind  +132 recipe w  +136 A  +156 B  +176 R
  ;;     (refs, 20 bytes each, see $uc_ref_new)
  ;;   +228 R2 context  +232 call callee context. CF/OF use demand tags 8/9,
  ;;     not stored refs: a 20-byte OF ref at +216 would overwrite contexts.
  ;; Operand: +0 t (0 none, 1 reg, 2 mem, 3 imm)  +4 r | base  +8 part | idx
  ;;   +12 sc  +16 imm | disp  +20 w.  part: 0 d, 1 w, 2 l, 3 h.
  ;; Kinds: 0 unsup 1 alu 2 inc 3 dec 4 test 5 mov 6 lea 7 nop 8 xchg 9 cwde
  ;;   10 cdq 11 shift 12 not 13 neg 14 imul 15 jcc 16 jmp 17 movx
  ;;   18 shift-by-cl 19 setcc (+20 cc) 20 adc/sbb (32-bit only, +12 2/3)
  ;;   28 table jump (jmp [disp + r*4], $uc_jt_targets: +140 table length,
  ;;   +160 distinct targets, +224 their count).
  ;;   29 movsd (unprefixed): O0=[EDI], O1=[ESI], runtime DF step.
  ;;   31 pushad / popad (32-bit forms only; +12 0 pushad, 1 popad): O1 the
  ;;   lowest slot, [esp-32] / [esp]; the lowering walks its disp over the
  ;;   eight slots.
  ;; ALU op: 0 add 1 or 2 adc 3 sbb 4 and 5 sub 6 xor 7 cmp; shift op:
  ;;   0 shl 1 shr 2 sar 3 rol 4 ror (rol/ror only by immediate, kind 11).
  ;; flags: 1 in loop, 2 leader, 4 seam, 8 flags live in, 16 cut, 32 back.
  ;;
  ;; A flag state is (m, md, c, cd): m = where the full lazy flag record
  ;; comes from (1 = the globals are current, 2 = dead, else the producing
  ;; instruction's address), c = where CF comes from (inc/dec keep it),
  ;; md/cd = registers written since that producer ran.
  ;;
  ;; Decline reasons ($uop_decline_count): 1 scan-limit 2 overlap
  ;;   3 head-unsupported 4 no-backedge 5 loop-too-big 6 seam-ambiguous
  ;;   7 long-block 8 unreached-block 9 demand-no-fixpoint 10 branch-mid-block
  ;;   11 dead-flags-consumed 12 dead-cf 13 cf-no-recipe 14 cf-kind
  ;;   15 dead-flags-rec 16 rec-no-recipe 17 rec-kind 18 dead-flags-jcc
  ;;   19 kind 20 too-many-windows 21 label 22 arg 23 too-many-temps
  ;;   24 program-too-big 25 ranges-full 26 scratch-overflow
  ;;   27 call-indirect (a 1/3/4 whose scan met an unlowered FF /2)
  ;;   28 mmx-declined (set_uop_mmx 2, --uop-mmx=decline: every MMX
  ;;   instruction refused, the tier as it was from d1c848083 to 2026-12-10)
  ;;   29 mmx-form (an MMX subop with no 07d MXOP arm: psadbw)
  ;;   30 stack-fwd (an instruction that cannot take a stack slot
  ;;   forwarded to an elided push's temp; was lumped into 22 arg)
  ;; Kinds 25 mul/imul (+12 0 mul 1 imul) and 26 div/idiv (+12 0/1), 32-bit
  ;; one-operand F7 forms, O0 the r/m ($uc_muldiv). A kind-23 call with
  ;; +12 != 0 is FF /2: +12 1 icall, 2 IAT, O2 the r/m, +24 the guarded
  ;; target ($uc_icall / $uc_iat).
  ;; Kind 27 MMX ($uc_mmx, --no-uop-mmx): +12 the 06c subop
  ;; ($mmx_opcode_subop / $mmx_group_subop), +28 the form: 0 mm,mm (or a
  ;; movd between an MMX and a general register) 1 mm,mem 2 mem,mm
  ;; 3 mm,imm8 (the 71-73 shift group). O0 the destination, O1 the source;
  ;; an MMX register operand is t 4 with r at +4. Lowered over the 07d MX*
  ;; ops, with MMX registers as cells of $MMX_FILE (arg type 7, aM).
  ;; Kind 32 x87 ($uc_x87, --no-uop-x87): D8-DF, +12 the code
  ;; size<<12|group<<8|reg<<4|rm, +28 0 register form, 1 memory read,
  ;; 2 memory store; O0 the r/m. Lowered to 07d X87R (90) / X87M (88) /
  ;; X87MS (89), service ops that run 06's $fpu_exec_reg / $fpu_exec_mem
  ;; through $uop_run's $uop_x87 after a window guard: the x87 state is
  ;; never cached in the program. The hot forms ($uc_x87_native_op,
  ;; --no-uop-x87-native) are 07d's native 91-107 instead, the same layouts
  ;; with the fast arm's bits above the code's low 16; their fallback is the
  ;; service path. FCMOV, FCOMI and FNSTENV/FRSTOR/FNSAVE
  ;; forms decline. With it the decoder takes FWAIT (kind 7) and the
  ;; ES/CS/SS/DS prefixes, which reach x87 memory forms only; a segment
  ;; prefix on a string op or a rep declines.
  ;; Kind 36 BSWAP r32 ($uc_intx, --no-uop-intx): O0 the register, 07d
  ;; BSWAP (115), no flags. Kind 37 SHLD/SHRD r32,r32,imm8 ($uc_intx):
  ;; +12 0 shld 1 shrd, +28 the count (1..31; a count that masks to 0 and
  ;; a memory destination decline), O0 the destination register, O1 the
  ;; source. Flag class 3: $set_flags_double_shift's raw record (flag_op 8)
  ;; as one REC when the flags are live after it, else skipped (state D).
  ;; Kind 38 ROL/ROR r32 by imm8, 1 or CL ($uc_intx): +12 0 rol 1 ror, +28
  ;; the count (1..31), 0 for CL; O0 the register. Flag class 3: a rotate
  ;; keeps ZF/SF/PF/AF, so when its flags are live after it the incoming
  ;; record goes to the globals ($uc_rec) and 07d ROTF (116) writes
  ;; $set_flags_rotate's record over it (a CL count of 0: no change).
  ;; Kinds 25/26 are on by default since 2026-12-10 (--no-uop-muldiv;
  ;; set_uop_muldiv is a mask: bit 0 mul/imul, bit 1 div/idiv).
  ;; Kind 33 LEAVE ($uc_leave, --no-uop-leave): O1 = [ebp], loaded into a
  ;; scratch before ESP/EBP change, so a deopt re-runs the whole leave.
  ;; Kind 34 SSE ($uc_sse, --uop-sse): one XMM instruction, +12 the operand
  ;; word 07-decoder gives 06c's handler (sub<<8 | dst<<4 | src, imm8 at
  ;; 16), +28 the form (0 register, 1 memory source, 2 memory destination),
  ;; +32 the handler index ($te_sse's choice: the dedicated scalar handler
  ;; where one exists), +36 the memory access in bytes | 0x100 when it
  ;; writes the flags (COMISS/UCOMISS/COMISD/UCOMISD: flag class 3, the
  ;; record lands in the globals exactly as the handler writes it). O0 the
  ;; destination, O1 the source: an XMM register is t 4 (w 128), a general
  ;; register t 1, memory t 2 at its access width. Lowered to 07d SSER (108)
  ;; / SSEM (109) / SSEMS (110), which call that very handler: the XMM file
  ;; is never cached in the program, so every result is the threaded one.

  (global $UOP_CSCRATCH i32 (region.addr $UOP_CSCRATCH 0))
  (global $UOP_CSCRATCH_SIZE i32 (region.size $UOP_CSCRATCH))
  (global $UC_INSN   i32 (region.addr $UOP_CSCRATCH 0x000000))
  (global $UC_LOOP   i32 (region.addr $UOP_CSCRATCH 0x026000))
  (global $UC_WORK   i32 (region.addr $UOP_CSCRATCH 0x027000))
  (global $UC_SORT   i32 (region.addr $UOP_CSCRATCH 0x029000))
  (global $UC_BLK    i32 (region.addr $UOP_CSCRATCH 0x02A000))
  (global $UC_PRED   i32 (region.addr $UOP_CSCRATCH 0x031000))
  (global $UC_FLOW   i32 (region.addr $UOP_CSCRATCH 0x032000)) ;; 3 x 0xA000
  (global $UC_STUB   i32 (region.addr $UOP_CSCRATCH 0x050000)) ;; 2048 x 32
  (global $UC_CONST  i32 (region.addr $UOP_CSCRATCH 0x068000)) ;; 4096 x 4
  ;; A trace member's depth: the fewest x86 instructions any path from the
  ;; head retires before reaching it (by record index; $uc_form_trace).
  (global $UC_DEPTH  i32 (region.addr $UOP_CSCRATCH 0x060000)) ;; 608 x 4
  (global $UC_MISC   i32 (region.addr $UOP_CSCRATCH 0x06C000))
  (global $UC_CALLT  i32 (region.addr $UOP_CSCRATCH 0x06CE00)) ;; in MISC: call targets met (count, 16)
  (global $UC_ITEMS  i32 (region.addr $UOP_CSCRATCH 0x06D000)) ;; 0x40000
  (global $UC_HM_INSN  i32 (region.addr $UOP_CSCRATCH 0x0AD000)) ;; 2048
  (global $UC_HM_BLK   i32 (region.addr $UOP_CSCRATCH 0x0B6000)) ;; 1024
  (global $UC_HM_TEMP  i32 (region.addr $UOP_CSCRATCH 0x0BB000)) ;; 8192
  (global $UC_HM_CONST i32 (region.addr $UOP_CSCRATCH 0x0DC000)) ;; 4096
  (global $UC_HM_LABEL i32 (region.addr $UOP_CSCRATCH 0x0ED000)) ;; 8192
  (global $UC_HM_WIN   i32 (region.addr $UOP_CSCRATCH 0x10E000)) ;; 2048
  (global $UC_HM_DEM   i32 (region.addr $UOP_CSCRATCH 0x117000)) ;; 4096
  (global $UC_HM_STUB  i32 (region.addr $UOP_CSCRATCH 0x128000)) ;; 4096
  ;; One scratch serves every thread's instance, so a compile holds this word
  ;; (0 free, 1 held); see $uop_compile.
  (global $UC_LOCK     i32 (region.addr $UOP_CSCRATCH 0x139000))
  ;; Not compiler scratch either: the epoch every program's windows are
  ;; stamped with (07d $uop_win_bump). Shared, like the lock, because a
  ;; mapping or a decoded code page is shared by every thread's instance.
  (global $UOP_WIN_EPOCH i32 (region.addr $UOP_CSCRATCH 0x139004))
  ;; +0x139800..+0x13A000 is not compiler scratch either: it is $MMX_FILE, the
  ;; per-thread MMX registers (01-header.wat). Never clear this page wholesale.
  ;; Where $uc_encode_write resolves window ids: the program's own slots.
  (global $uc_wb (mut i32) (i32.const 0))
  (global $UC_ITEMS_BYTES i32 (i32.const 0x40000))
  (global $UC_MAX_SCAN  i32 (i32.const 600))  ;; instructions decoded looking for the loop
  (global $UC_MAX_LOOP  i32 (i32.const 400))  ;; instructions kept
  (global $UC_SPAN      i32 (i32.const 0x4000)) ;; how far from the head a branch may go
  ;; The span this compile is using: UC_SPAN, halved by $uc_lower_head after
  ;; a scan-limit decline down to UC_SPAN_MIN.
  (global $UC_SPAN_MIN  i32 (i32.const 0x200))
  (global $uc_span (mut i32) (i32.const 0x4000))
  (global $UC_MAX_TEMPS i32 (i32.const 4000))
  (global $UC_MAX_WIN   i32 (i32.const 64))
  (global $UC_MAX_STUBS i32 (i32.const 2048))
  (global $UC_G i32 (i32.const 1))
  (global $UC_D i32 (i32.const 2))

  (global $uc_ready   (mut i32) (i32.const 0))
  (global $uc_ninsn   (mut i32) (i32.const 0))
  (global $uc_nloop   (mut i32) (i32.const 0))
  (global $uc_nblk    (mut i32) (i32.const 0))
  (global $uc_head    (mut i32) (i32.const 0))
  (global $uc_mr_reg  (mut i32) (i32.const 0))
  (global $uc_imm_v   (mut i32) (i32.const 0))
  ;; the flag state register $uc_step works on
  (global $uc_sm  (mut i32) (i32.const 0))
  (global $uc_smd (mut i32) (i32.const 0))
  (global $uc_sc  (mut i32) (i32.const 0))
  (global $uc_scd (mut i32) (i32.const 0))
  ;; emitter
  (global $uc_nitems  (mut i32) (i32.const 0))
  (global $uc_nops    (mut i32) (i32.const 0))
  ;; where the last item $uc_emit wrote starts ($uc_esp_step's peephole)
  (global $uc_last_at (mut i32) (i32.const -1))
  (global $uc_n_ppf   (mut i32) (i32.const 0))
  (global $uc_t_ppf   (mut i32) (i32.const 0))
  (global $uc_nscr    (mut i32) (i32.const 0))
  (global $uc_nstubs  (mut i32) (i32.const 0))
  (global $uc_nwin    (mut i32) (i32.const 0))
  (global $uc_err     (mut i32) (i32.const 0))
  (global $uc_rsp     (mut i32) (i32.const 0))
  (global $uc_ncopies (mut i32) (i32.const 0))
  (global $uc_enc_n   (mut i32) (i32.const 0))
  (global $uc_nconst  (mut i32) (i32.const 0))
  (global $uc_ntemps  (mut i32) (i32.const 0))
  ;; the deopt context of the instruction being lowered: its accesses exit to
  ;; a stub that re-executes it in this state
  (global $uc_x_eip (mut i32) (i32.const 0))
  ;; label kind 7: a forward label inside one instruction's lowering
  (global $uc_nlocal (mut i32) (i32.const 0))
  (global $uc_x_m   (mut i32) (i32.const 0))
  (global $uc_x_md  (mut i32) (i32.const 0))
  (global $uc_x_c   (mut i32) (i32.const 0))
  (global $uc_x_cd  (mut i32) (i32.const 0))
  ;; stats ($uop_cstat)
  (global $uc_compiled (mut i32) (i32.const 0))
  (global $uc_declined (mut i32) (i32.const 0))
  ;; The reason of the most recent decline, for the --uop-census event.
  (global $uc_last_why (mut i32) (i32.const 0))
  (global $uc_insns    (mut i32) (i32.const 0))
  (global $uc_uops     (mut i32) (i32.const 0))
  (global $uc_flushes  (mut i32) (i32.const 0))
  (global $uc_words    (mut i32) (i32.const 0))
  ;; run.js --uop-limit=N: compile only the first N programs (bisecting)
  (global $uc_limit    (mut i32) (i32.const 0))
  ;; --aggressive-stack ($uc_sp_block): elide a push and the pop that takes
  ;; its slot back in the same block, the value living in temp (20, push
  ;; address) between them. $uc_fwd_kind/$uc_fwd_a: the instruction being
  ;; lowered reads (1) or writes (2) that temp instead of memory.
  (global $uc_aggr     (mut i32) (i32.const 0))
  ;; --uop-muldiv: F7 /4-/7 (32-bit mul/imul/div/idiv) as kinds 25/26.
  ;; --uop-icall: FF /2 through a register or [base+idx*sc+disp] as a call
  ;; whose target is guarded (07d ICG) against the one the slot held when
  ;; the head was compiled. --uop-iat: the same for FF /2 [abs] (an import
  ;; slot) whose target is guest code in a loaded image, not the thunk zone.
  ;; A mask: bit 0 mul/imul (default on), bit 1 div/idiv (opt-in: it cost
  ;; StarCraft +2% instructions, uop-tier-design.md §36).
  (global $uc_muldiv   (mut i32) (i32.const 1))
  ;; --no-uop-intx turns kinds 36 (bswap), 37 (shld/shrd imm), 38 (rol/ror r32) off
  (global $uc_intx     (mut i32) (i32.const 1))
  (global $uc_icall    (mut i32) (i32.const 0))
  (global $uc_iat      (mut i32) (i32.const 0))
  ;; Call-indirect retry (docs/uop-tier-design.md §46; on by default,
  ;; --no-uop-icall-retry turns it off): a head that would
  ;; decline call-indirect -- its region met an FF /2 nothing lowered --
  ;; compiles once more with the inline cache forced on for that head
  ;; ($uc_icall_force), ESP-based slots included (qsort's `call [esp+X]`
  ;; comparator). Heads that compile without it keep the program they had.
  ;; uop_cstat 44 retries, 45 retries that compiled.
  (global $uc_icall_retry (mut i32) (i32.const 1))
  (global $uc_icall_force (mut i32) (i32.const 0))
  (global $uc_n_icretry (mut i32) (i32.const 0))
  (global $uc_n_icretry_ok (mut i32) (i32.const 0))
  ;; The XMM forms 06c runs (kind 34, $uc_sse_decode). On by default since
  ;; 2026-12-12 (--no-uop-sse turns it off; docs/uop-tier-design.md §43);
  ;; uop_cstat 37 counts the sites installed programs kept.
  (global $uc_sse      (mut i32) (i32.const 1))
  (global $uc_n_sse    (mut i32) (i32.const 0))
  ;; With $uc_sse: the hot forms as native 07d ops 120-142 ($uc_ssen_op)
  ;; instead of 108-110's handler call. On by default since 2026-12-12
  ;; (--no-uop-sse-native); uop_cstat 38 counts the native sites kept.
  (global $uc_sse_native (mut i32) (i32.const 1))
  (global $uc_n_ssen   (mut i32) (i32.const 0))
  ;; --no-uop-mmx turns kind 27 (MMX) off: on by default.
  (global $uc_mmx      (mut i32) (i32.const 1))
  ;; --no-uop-x87 turns kind 32 (x87) off, and with it the ES/CS/SS/DS
  ;; prefixes and FWAIT the decoder takes alongside: on by default.
  (global $uc_x87      (mut i32) (i32.const 1))
  ;; --no-uop-leave turns kind 33 (LEAVE) off: on by default.
  (global $uc_leave    (mut i32) (i32.const 1))
  (global $uc_rep      (mut i32) (i32.const 1))
  ;; sites in installed programs (uop_cstat 27 muldiv, 28 icall, 29 iat) and
  ;; FF /2 decodes refused for a target outside every image (30)
  (global $uc_n_muldiv (mut i32) (i32.const 0))
  (global $uc_n_icall  (mut i32) (i32.const 0))
  (global $uc_n_iat    (mut i32) (i32.const 0))
  (global $uc_n_icrej  (mut i32) (i32.const 0))
  ;; FF /2 decodes refused as megamorphic (uop_cstat 31)
  (global $uc_n_icmega (mut i32) (i32.const 0))
  (global $uc_fwd_kind (mut i32) (i32.const 0))
  (global $uc_fwd_a    (mut i32) (i32.const 0))

  ;; ------------------------------------------------------------- maps --
  ;; Header: +0 capacity (power of two) +4 stamp +8 count. Entry (16 bytes):
  ;; +0 key (i64) +8 value +12 stamp (== the header's when occupied).

  (func $uc_hm_init (param $m i32) (param $cap i32)
    (i32.store (local.get $m) (local.get $cap))
    (i32.store offset=4 (local.get $m) (i32.const 1))
    (i32.store offset=8 (local.get $m) (i32.const 0))
    (memory.fill (i32.add (local.get $m) (i32.const 16)) (i32.const 0)
                 (i32.shl (local.get $cap) (i32.const 4))))

  (func $uc_hm_clear (param $m i32)
    (local $s i32)
    (local.set $s (i32.add (i32.load offset=4 (local.get $m)) (i32.const 1)))
    (if (i32.eqz (local.get $s))
      (then (call $uc_hm_init (local.get $m) (i32.load (local.get $m))) (return)))
    (i32.store offset=4 (local.get $m) (local.get $s))
    (i32.store offset=8 (local.get $m) (i32.const 0)))

  (func $uc_hash (param $k i64) (param $cap i32) (result i32)
    (i32.and (i32.wrap_i64 (i64.shr_u (i64.mul (local.get $k) (i64.const 0x9E3779B97F4A7C15))
                                      (i64.const 32)))
             (i32.sub (local.get $cap) (i32.const 1))))

  ;; The entry holding $k, or the empty entry where it would go.
  (func $uc_hm_slot (param $m i32) (param $k i64) (result i32)
    (local $cap i32) (local $st i32) (local $h i32) (local $e i32)
    (local.set $cap (i32.load (local.get $m)))
    (local.set $st (i32.load offset=4 (local.get $m)))
    (local.set $h (call $uc_hash (local.get $k) (local.get $cap)))
    (loop $l
      (local.set $e (i32.add (i32.add (local.get $m) (i32.const 16))
                             (i32.shl (local.get $h) (i32.const 4))))
      (if (i32.ne (i32.load offset=12 (local.get $e)) (local.get $st)) (then (return (local.get $e))))
      (if (i64.eq (i64.load (local.get $e)) (local.get $k)) (then (return (local.get $e))))
      (local.set $h (i32.and (i32.add (local.get $h) (i32.const 1))
                             (i32.sub (local.get $cap) (i32.const 1))))
      (br $l))
    (unreachable))

  ;; The value stored under $k, or -1.
  (func $uc_hm_get (param $m i32) (param $k i64) (result i32)
    (local $e i32)
    (local.set $e (call $uc_hm_slot (local.get $m) (local.get $k)))
    (if (result i32) (i32.eq (i32.load offset=12 (local.get $e)) (i32.load offset=4 (local.get $m)))
      (then (i32.load offset=8 (local.get $e)))
      (else (i32.const -1))))

  ;; Store (or replace) $k -> $v. A table three quarters full refuses and
  ;; fails the compile: probing never meets a full table.
  (func $uc_hm_put (param $m i32) (param $k i64) (param $v i32)
    (local $e i32)
    (local.set $e (call $uc_hm_slot (local.get $m) (local.get $k)))
    (if (i32.ne (i32.load offset=12 (local.get $e)) (i32.load offset=4 (local.get $m)))
      (then
        (if (i32.ge_u (i32.shl (i32.load offset=8 (local.get $m)) (i32.const 2))
                      (i32.mul (i32.load (local.get $m)) (i32.const 3)))
          (then (call $uc_fail (i32.const 26)) (return)))
        (i64.store (local.get $e) (local.get $k))
        (i32.store offset=12 (local.get $e) (i32.load offset=4 (local.get $m)))
        (i32.store offset=8 (local.get $m) (i32.add (i32.load offset=8 (local.get $m)) (i32.const 1)))))
    (i32.store offset=8 (local.get $e) (local.get $v)))

  (func $uc_fail (param $why i32)
    (if (i32.eqz (global.get $uc_err)) (then (global.set $uc_err (local.get $why)))))

  (func $uc_init
    (call $uc_hm_init (global.get $UC_HM_INSN) (i32.const 2048))
    (call $uc_hm_init (global.get $UC_HM_BLK) (i32.const 1024))
    (call $uc_hm_init (global.get $UC_HM_TEMP) (i32.const 8192))
    (call $uc_hm_init (global.get $UC_HM_CONST) (i32.const 4096))
    (call $uc_hm_init (global.get $UC_HM_LABEL) (i32.const 8192))
    (call $uc_hm_init (global.get $UC_HM_WIN) (i32.const 2048))
    (call $uc_hm_init (global.get $UC_HM_DEM) (i32.const 4096))
    (call $uc_hm_init (global.get $UC_HM_STUB) (i32.const 4096))
    ;; the globals state, entering the head from threaded code
    (i32.store (global.get $UC_MISC) (global.get $UC_G))
    (i32.store offset=4 (global.get $UC_MISC) (i32.const 0))
    (i32.store offset=8 (global.get $UC_MISC) (global.get $UC_G))
    (i32.store offset=12 (global.get $UC_MISC) (i32.const 0))
    (global.set $uc_ready (i32.const 1)))

  ;; ---------------------------------------------------------- decoder --

  (func $uc_rd8 (param $q i32) (result i32)
    ;; Formation explores successors the guest may never execute. An absent
    ;; byte declines compilation; only actual execution may raise a guest AV.
    (if (i32.eqz (call $guest_addr_mapped (local.get $q)))
      (then (call $uc_fail (i32.const 3)) (return (i32.const 0xCC))))
    (i32.and (call $gl8 (local.get $q)) (i32.const 0xFF)))
  (func $uc_rd32 (param $q i32) (result i32)
    (i32.or (i32.or (call $uc_rd8 (local.get $q))
                    (i32.shl (call $uc_rd8 (i32.add (local.get $q) (i32.const 1))) (i32.const 8)))
            (i32.or (i32.shl (call $uc_rd8 (i32.add (local.get $q) (i32.const 2))) (i32.const 16))
                    (i32.shl (call $uc_rd8 (i32.add (local.get $q) (i32.const 3))) (i32.const 24)))))

  ;; A register operand of width w (8-bit registers 4-7 are AH..BH).
  (func $uc_opr (param $o i32) (param $r i32) (param $w i32)
    (i32.store (local.get $o) (i32.const 1))
    (i32.store offset=12 (local.get $o) (i32.const 0))
    (i32.store offset=16 (local.get $o) (i32.const 0))
    (i32.store offset=20 (local.get $o) (local.get $w))
    (if (i32.eq (local.get $w) (i32.const 8))
      (then
        (if (i32.lt_u (local.get $r) (i32.const 4))
          (then (i32.store offset=4 (local.get $o) (local.get $r))
                (i32.store offset=8 (local.get $o) (i32.const 2)))
          (else (i32.store offset=4 (local.get $o) (i32.sub (local.get $r) (i32.const 4)))
                (i32.store offset=8 (local.get $o) (i32.const 3)))))
      (else
        (i32.store offset=4 (local.get $o) (local.get $r))
        (i32.store offset=8 (local.get $o)
          (select (i32.const 1) (i32.const 0) (i32.eq (local.get $w) (i32.const 16)))))))

  (func $uc_opi (param $o i32) (param $v i32)
    (i32.store (local.get $o) (i32.const 3))
    (i32.store offset=4 (local.get $o) (i32.const 0))
    (i32.store offset=8 (local.get $o) (i32.const 0))
    (i32.store offset=12 (local.get $o) (i32.const 0))
    (i32.store offset=16 (local.get $o) (local.get $v))
    (i32.store offset=20 (local.get $o) (i32.const 0)))

  ;; An MMX register operand (kind 27): t 4, the register at +4.
  (func $uc_opm (param $o i32) (param $r i32)
    (i32.store (local.get $o) (i32.const 4))
    (i32.store offset=4 (local.get $o) (local.get $r))
    (i32.store offset=8 (local.get $o) (i32.const 0))
    (i32.store offset=12 (local.get $o) (i32.const 0))
    (i32.store offset=16 (local.get $o) (i32.const 0))
    (i32.store offset=20 (local.get $o) (i32.const 64)))

  ;; ModRM (+SIB, disp) at q into operand o; the reg field goes to
  ;; $uc_mr_reg. Answers the address after it.
  (func $uc_modrm (param $q i32) (param $w i32) (param $o i32) (result i32)
    (local $m i32) (local $mod i32) (local $rm i32) (local $s i32)
    (local $base i32) (local $idx i32) (local $sc i32) (local $disp i32)
    (local.set $m (call $uc_rd8 (local.get $q)))
    (local.set $q (i32.add (local.get $q) (i32.const 1)))
    (local.set $mod (i32.shr_u (local.get $m) (i32.const 6)))
    (global.set $uc_mr_reg (i32.and (i32.shr_u (local.get $m) (i32.const 3)) (i32.const 7)))
    (local.set $rm (i32.and (local.get $m) (i32.const 7)))
    (if (i32.eq (local.get $mod) (i32.const 3))
      (then (call $uc_opr (local.get $o) (local.get $rm) (local.get $w))
            (return (local.get $q))))
    (local.set $base (i32.const -1))
    (local.set $idx (i32.const -1))
    (if (i32.eq (local.get $rm) (i32.const 4))
      (then
        (local.set $s (call $uc_rd8 (local.get $q)))
        (local.set $q (i32.add (local.get $q) (i32.const 1)))
        (local.set $sc (i32.shr_u (local.get $s) (i32.const 6)))
        (local.set $idx (i32.and (i32.shr_u (local.get $s) (i32.const 3)) (i32.const 7)))
        (local.set $base (i32.and (local.get $s) (i32.const 7)))
        (if (i32.eq (local.get $idx) (i32.const 4)) (then (local.set $idx (i32.const -1))))
        (if (i32.and (i32.eq (local.get $base) (i32.const 5)) (i32.eqz (local.get $mod)))
          (then (local.set $base (i32.const -1))
                (local.set $disp (call $uc_rd32 (local.get $q)))
                (local.set $q (i32.add (local.get $q) (i32.const 4))))))
      (else
        (if (i32.and (i32.eq (local.get $rm) (i32.const 5)) (i32.eqz (local.get $mod)))
          (then (local.set $disp (call $uc_rd32 (local.get $q)))
                (local.set $q (i32.add (local.get $q) (i32.const 4))))
          (else (local.set $base (local.get $rm))))))
    (if (i32.eq (local.get $mod) (i32.const 1))
      (then (local.set $disp (call $imp_sx8 (call $uc_rd8 (local.get $q))))
            (local.set $q (i32.add (local.get $q) (i32.const 1)))))
    (if (i32.eq (local.get $mod) (i32.const 2))
      (then (local.set $disp (call $uc_rd32 (local.get $q)))
            (local.set $q (i32.add (local.get $q) (i32.const 4)))))
    (i32.store (local.get $o) (i32.const 2))
    (i32.store offset=4 (local.get $o) (local.get $base))
    (i32.store offset=8 (local.get $o) (local.get $idx))
    (i32.store offset=12 (local.get $o) (local.get $sc))
    (i32.store offset=16 (local.get $o) (local.get $disp))
    (i32.store offset=20 (local.get $o) (local.get $w))
    (local.get $q))

  ;; Immediate of width w at q, sign-extended into $uc_imm_v; answers its size.
  (func $uc_imm (param $q i32) (param $w i32) (result i32)
    (if (i32.eq (local.get $w) (i32.const 8))
      (then (global.set $uc_imm_v (call $imp_sx8 (call $uc_rd8 (local.get $q))))
            (return (i32.const 1))))
    (if (i32.eq (local.get $w) (i32.const 16))
      (then (global.set $uc_imm_v
              (call $win16_short (i32.or (call $uc_rd8 (local.get $q))
                                    (i32.shl (call $uc_rd8 (i32.add (local.get $q) (i32.const 1)))
                                             (i32.const 8)))))
            (return (i32.const 2))))
    (global.set $uc_imm_v (call $uc_rd32 (local.get $q)))
    (i32.const 4))

  (func $uc_unsup (param $R i32)
    (i32.store offset=8 (local.get $R) (i32.const 0))
    (i32.store offset=52 (local.get $R) (i32.const 1))
    (i32.store offset=4 (local.get $R) (i32.add (i32.load (local.get $R)) (i32.const 1))))

  ;; x87 memory forms the tier takes: the access size in bytes, +16 when the
  ;; form writes guest memory; 0 declines. The sizes are what 06's
  ;; $fpu_exec_mem touches. Not taken: FLDENV / FNSTENV / FRSTOR / FNSAVE
  ;; (28- and 108-byte blocks) and the encodings $fpu_exec_mem has no arm
  ;; for (DB/1 DB/4 DB/6 DD/1 DD/5 DF/1 D9/1), which crash in threaded code.
  (func $uc_x87_mem_form (param $g i32) (param $r i32) (result i32)
    ;; D8 / DA: m32 arithmetic and compares; DC: m64; DE: m16
    (if (i32.or (i32.eqz (local.get $g)) (i32.eq (local.get $g) (i32.const 2))) (then (return (i32.const 4))))
    (if (i32.eq (local.get $g) (i32.const 4)) (then (return (i32.const 8))))
    (if (i32.eq (local.get $g) (i32.const 6)) (then (return (i32.const 2))))
    (if (i32.eq (local.get $g) (i32.const 1))
      (then
        (if (i32.eqz (local.get $r)) (then (return (i32.const 4))))
        (if (i32.lt_u (i32.sub (local.get $r) (i32.const 2)) (i32.const 2)) (then (return (i32.const 20))))
        (if (i32.eq (local.get $r) (i32.const 5)) (then (return (i32.const 2))))
        (if (i32.eq (local.get $r) (i32.const 7)) (then (return (i32.const 18))))
        (return (i32.const 0))))
    (if (i32.eq (local.get $g) (i32.const 3))
      (then
        (if (i32.eqz (local.get $r)) (then (return (i32.const 4))))
        (if (i32.lt_u (i32.sub (local.get $r) (i32.const 2)) (i32.const 2)) (then (return (i32.const 20))))
        (if (i32.eq (local.get $r) (i32.const 5)) (then (return (i32.const 10))))
        (if (i32.eq (local.get $r) (i32.const 7)) (then (return (i32.const 26))))
        (return (i32.const 0))))
    (if (i32.eq (local.get $g) (i32.const 5))
      (then
        (if (i32.eqz (local.get $r)) (then (return (i32.const 8))))
        (if (i32.lt_u (i32.sub (local.get $r) (i32.const 2)) (i32.const 2)) (then (return (i32.const 24))))
        (if (i32.eq (local.get $r) (i32.const 7)) (then (return (i32.const 18))))
        (return (i32.const 0))))
    ;; DF: m16 int, m80 BCD, m64 int
    (if (i32.eqz (local.get $r)) (then (return (i32.const 2))))
    (if (i32.lt_u (i32.sub (local.get $r) (i32.const 2)) (i32.const 2)) (then (return (i32.const 18))))
    (if (i32.eq (local.get $r) (i32.const 4)) (then (return (i32.const 10))))
    (if (i32.eq (local.get $r) (i32.const 5)) (then (return (i32.const 8))))
    (if (i32.eq (local.get $r) (i32.const 6)) (then (return (i32.const 26))))
    (if (i32.eq (local.get $r) (i32.const 7)) (then (return (i32.const 24))))
    (i32.const 0))

  ;; x87 register forms the tier takes: every one that touches only the x87
  ;; state, plus FNSTSW AX (DF E0, an AX write: $uc_writes). Not taken: the
  ;; forms that read or write EFLAGS -- FCMOVcc (DA/0-3, DB/0-3) and
  ;; F(U)COMI(P) (DB/5-6, DF/5-6) -- and the DF /4 encodings other than E0.
  (func $uc_x87_reg_ok (param $g i32) (param $r i32) (param $rm i32) (result i32)
    (if (i32.and (i32.or (i32.eq (local.get $g) (i32.const 2)) (i32.eq (local.get $g) (i32.const 3)))
                 (i32.lt_u (local.get $r) (i32.const 4)))
      (then (return (i32.const 0))))
    (if (i32.and (i32.or (i32.eq (local.get $g) (i32.const 3)) (i32.eq (local.get $g) (i32.const 7)))
                 (i32.lt_u (i32.sub (local.get $r) (i32.const 5)) (i32.const 2)))
      (then (return (i32.const 0))))
    (if (i32.and (i32.eq (local.get $g) (i32.const 7)) (i32.eq (local.get $r) (i32.const 4)))
      (then (return (i32.eqz (local.get $rm)))))
    (i32.const 1))

  (func $uc_fin (param $R i32) (param $kind i32) (param $end i32)
    (i32.store offset=8 (local.get $R) (local.get $kind))
    (i32.store offset=52 (local.get $R) (i32.sub (local.get $end) (i32.load (local.get $R))))
    (i32.store offset=4 (local.get $R) (local.get $end)))

  ;; ---- kind 34: SSE ----
  ;; An XMM register operand: t 4 like an MMX one, 128 bits wide, so
  ;; $uc_regbit and the stack-slot analysis see no general register in it.
  (func $uc_opx (param $o i32) (param $r i32)
    (call $uc_opm (local.get $o) (local.get $r))
    (i32.store offset=20 (local.get $o) (i32.const 128)))

  ;; What 07-decoder makes of 0F op under mandatory prefix pfx (0 none, 1 66,
  ;; 2 F3, 3 F2) with ModRM reg field `reg`, `mem` set for a memory r/m:
  ;; the 06c subop | 0x100 the r/m is the destination | 0x200 an imm8
  ;; follows | 0x400 a register r/m is a general register (source)
  ;; | 0x800 the reg field is a general register (destination) | 0x1000 a
  ;; register r/m is a general register (destination) | 0x2000 the r/m is
  ;; source and destination (the 66 0F 73 shift group) | 0x4000 writes the
  ;; flags. -1: a form the tier leaves to threaded code -- one 07-decoder
  ;; does not take, one whose handler can raise (the m128 alignment checks
  ;; of CVTDQ2PS / CVTPD2PS / UNPCKHPS, MOVNTPS), and the MMX-register
  ;; conversions (CVTTPS2PI, CVTPS2PI, CVTPI2PS), which move x87 TOP/tags.
  ;; Every mapping is the decoder's, gate by gate: the SSE2 table
  ;; ($sse2_form) first for any prefix, then the 66/F2/F3 conversions, then
  ;; the SSE1 forms. test/test-uop-compiler.js's sse-* cases run them
  ;; through both paths.
  (func $uc_sse_desc (param $pfx i32) (param $op i32) (param $reg i32) (param $mem i32) (result i32)
    (local $d i32)
    (if (i32.eq (local.get $pfx) (i32.const 1))
      (then
        (local.set $d (call $sse2_form (i32.const 1) (local.get $op) (local.get $reg)))
        (if (i32.ne (local.get $d) (i32.const -1))
          (then
            (if (i32.and (i32.ne (i32.and (local.get $d) (i32.const 0x400)) (i32.const 0)) (local.get $mem))
              (then (return (i32.const -1))))
            (if (i32.and (i32.ne (i32.and (local.get $d) (i32.const 0x800)) (i32.const 0)) (i32.eqz (local.get $mem)))
              (then (return (i32.const -1))))
            (return (i32.or (i32.or (i32.and (local.get $d) (i32.const 0x3FF))
                                    (select (i32.const 0x2000) (i32.const 0)
                                            (i32.ne (i32.and (local.get $d) (i32.const 0x1000)) (i32.const 0))))
                            (i32.or (select (i32.const 0x800) (i32.const 0)
                                            (i32.eq (i32.and (local.get $d) (i32.const 0xFF)) (i32.const 67)))
                                    (select (i32.const 0x4000) (i32.const 0)
                                            (i32.eq (i32.and (local.get $d) (i32.const 0xFF)) (i32.const 56))))))))
        (if (i32.eq (local.get $op) (i32.const 0x6E)) (then (return (i32.const 0x422))))
        (if (i32.eq (local.get $op) (i32.const 0x7E)) (then (return (i32.const 0x1123))))
        (if (i32.and (i32.eq (local.get $op) (i32.const 0x5A)) (i32.eqz (local.get $mem)))
          (then (return (i32.const 44))))
        (return (i32.const -1))))
    (if (i32.eq (local.get $pfx) (i32.const 3))
      (then
        (if (i32.eq (local.get $op) (i32.const 0x2A)) (then (return (i32.const 0x448))))
        (if (i32.eq (local.get $op) (i32.const 0x2C)) (then (return (i32.const 0x849))))
        (if (i32.eq (local.get $op) (i32.const 0x2D)) (then (return (i32.const 0x84A))))
        (if (i32.eq (local.get $op) (i32.const 0x51)) (then (return (i32.const 75))))
        (if (i32.eq (local.get $op) (i32.const 0x5A)) (then (return (i32.const 76))))
        (if (i32.eq (local.get $op) (i32.const 0xC2)) (then (return (i32.const 0x24D))))
        (if (i32.eq (local.get $op) (i32.const 0x10)) (then (return (i32.const 37))))
        (if (i32.eq (local.get $op) (i32.const 0x11)) (then (return (i32.const 0x125))))
        (if (i32.eq (local.get $op) (i32.const 0x58)) (then (return (i32.const 40))))
        (if (i32.eq (local.get $op) (i32.const 0x59)) (then (return (i32.const 41))))
        (if (i32.eq (local.get $op) (i32.const 0x5C)) (then (return (i32.const 42))))
        (if (i32.eq (local.get $op) (i32.const 0x5E)) (then (return (i32.const 43))))
        (return (i32.const -1))))
    (if (i32.eq (local.get $pfx) (i32.const 2))
      (then
        (if (i32.eq (local.get $op) (i32.const 0x7E)) (then (return (i32.const 53))))
        (if (i32.eq (local.get $op) (i32.const 0x5A)) (then (return (i32.const 39))))
        (if (i32.eq (local.get $op) (i32.const 0xE6)) (then (return (i32.const 45))))
        (if (i32.eq (local.get $op) (i32.const 0xC2)) (then (return (i32.const 0x230))))
        (if (i32.eq (local.get $op) (i32.const 0x2D)) (then (return (i32.const 0x812))))
        (if (i32.eq (local.get $op) (i32.const 0x2A)) (then (return (i32.const 0x411))))
        (if (i32.eq (local.get $op) (i32.const 0x2C)) (then (return (i32.const 0x806))))
        (if (i32.eq (local.get $op) (i32.const 0x10)) (then (return (i32.const 2))))
        (if (i32.eq (local.get $op) (i32.const 0x11)) (then (return (i32.const 0x102))))
        (if (i32.eq (local.get $op) (i32.const 0x51)) (then (return (i32.const 27))))
        (if (i32.eq (local.get $op) (i32.const 0x52)) (then (return (i32.const 28))))
        (if (i32.eq (local.get $op) (i32.const 0x53)) (then (return (i32.const 29))))
        (if (i32.eq (local.get $op) (i32.const 0x58)) (then (return (i32.const 10))))
        (if (i32.eq (local.get $op) (i32.const 0x59)) (then (return (i32.const 11))))
        (if (i32.eq (local.get $op) (i32.const 0x5C)) (then (return (i32.const 14))))
        (if (i32.eq (local.get $op) (i32.const 0x5D)) (then (return (i32.const 46))))
        (if (i32.eq (local.get $op) (i32.const 0x5E)) (then (return (i32.const 13))))
        (if (i32.eq (local.get $op) (i32.const 0x5F)) (then (return (i32.const 47))))
        (return (i32.const -1))))
    ;; no prefix
    (if (i32.or (i32.eq (local.get $op) (i32.const 0x10)) (i32.eq (local.get $op) (i32.const 0x28)))
      (then (return (i32.const 0))))
    (if (i32.or (i32.eq (local.get $op) (i32.const 0x11)) (i32.eq (local.get $op) (i32.const 0x29)))
      (then (return (i32.const 0x100))))
    (if (i32.eq (local.get $op) (i32.const 0x12))
      (then (return (select (i32.const 30) (i32.const 50) (local.get $mem)))))
    (if (i32.eq (local.get $op) (i32.const 0x13))
      (then (return (select (i32.const 0x11E) (i32.const -1) (local.get $mem)))))
    (if (i32.eq (local.get $op) (i32.const 0x14)) (then (return (i32.const 3))))
    (if (i32.eq (local.get $op) (i32.const 0x16)) (then (return (i32.const 4))))
    (if (i32.eq (local.get $op) (i32.const 0x17))
      (then (return (select (i32.const 0x104) (i32.const -1) (local.get $mem)))))
    (if (i32.or (i32.eq (local.get $op) (i32.const 0x2E)) (i32.eq (local.get $op) (i32.const 0x2F)))
      (then (return (i32.const 0x400C))))
    (if (i32.eq (local.get $op) (i32.const 0x50))
      (then (return (select (i32.const -1) (i32.const 0x820) (local.get $mem)))))
    (if (i32.and (i32.ge_u (local.get $op) (i32.const 0x51)) (i32.le_u (local.get $op) (i32.const 0x56)))
      (then (return (i32.add (i32.sub (local.get $op) (i32.const 0x51)) (i32.const 19)))))
    (if (i32.eq (local.get $op) (i32.const 0x57)) (then (return (i32.const 1))))
    (if (i32.eq (local.get $op) (i32.const 0x58)) (then (return (i32.const 8))))
    (if (i32.eq (local.get $op) (i32.const 0x59)) (then (return (i32.const 9))))
    (if (i32.eq (local.get $op) (i32.const 0x5A)) (then (return (i32.const 38))))
    (if (i32.eq (local.get $op) (i32.const 0x5B))
      (then (return (select (i32.const -1) (i32.const 36) (local.get $mem)))))
    (if (i32.eq (local.get $op) (i32.const 0x5C)) (then (return (i32.const 16))))
    (if (i32.eq (local.get $op) (i32.const 0x5D)) (then (return (i32.const 26))))
    (if (i32.eq (local.get $op) (i32.const 0x5E)) (then (return (i32.const 15))))
    (if (i32.eq (local.get $op) (i32.const 0x5F)) (then (return (i32.const 25))))
    (if (i32.eq (local.get $op) (i32.const 0xC2)) (then (return (i32.const 0x21F))))
    (if (i32.eq (local.get $op) (i32.const 0xC6)) (then (return (i32.const 0x207))))
    (i32.const -1))

  ;; Bytes a memory form of subop sub touches (st: it stores), as 06c's
  ;; $th_sse_rm / $th_sse_mr / $sse2_load read and write them.
  (func $uc_sse_size (param $sub i32) (param $st i32) (result i32)
    (if (local.get $st)
      (then
        (if (i32.or (i32.eq (local.get $sub) (i32.const 2)) (i32.eq (local.get $sub) (i32.const 35)))
          (then (return (i32.const 4))))
        (if (i32.or (i32.or (i32.eq (local.get $sub) (i32.const 4)) (i32.eq (local.get $sub) (i32.const 30)))
                    (i32.eq (local.get $sub) (i32.const 37)))
          (then (return (i32.const 8))))
        (return (i32.const 16))))
    (if (i32.or (i32.or (i32.or (i32.eq (local.get $sub) (i32.const 72)) (i32.eq (local.get $sub) (i32.const 34)))
                        (i32.or (i32.eq (local.get $sub) (i32.const 2)) (i32.eq (local.get $sub) (i32.const 6))))
                (i32.or (i32.or (i32.and (i32.ge_u (local.get $sub) (i32.const 10)) (i32.le_u (local.get $sub) (i32.const 14)))
                                (i32.or (i32.eq (local.get $sub) (i32.const 17)) (i32.eq (local.get $sub) (i32.const 18))))
                        (i32.or (i32.and (i32.ge_u (local.get $sub) (i32.const 27)) (i32.le_u (local.get $sub) (i32.const 29)))
                                (i32.or (i32.eq (local.get $sub) (i32.const 39))
                                        (i32.and (i32.ge_u (local.get $sub) (i32.const 46)) (i32.le_u (local.get $sub) (i32.const 48)))))))
      (then (return (i32.const 4))))
    (if (i32.or (i32.or (i32.or (i32.eq (local.get $sub) (i32.const 53)) (i32.eq (local.get $sub) (i32.const 56)))
                        (i32.and (i32.ge_u (local.get $sub) (i32.const 73)) (i32.le_u (local.get $sub) (i32.const 77))))
                (i32.or (i32.or (i32.eq (local.get $sub) (i32.const 4)) (i32.eq (local.get $sub) (i32.const 30)))
                        (i32.and (i32.ge_u (local.get $sub) (i32.const 37)) (i32.le_u (local.get $sub) (i32.const 45)))))
      (then (return (i32.const 8))))
    (i32.const 16))

  ;; One SSE instruction at p (b its first byte past the 66s and the one F3
  ;; the prefix loop took) into R as kind 34, or 0 when it is not one.
  (func $uc_sse_decode (param $R i32) (param $p i32) (param $b i32) (param $rep i32) (param $v i32) (result i32)
    (local $pfx i32) (local $q i32) (local $op i32) (local $m i32) (local $mem i32) (local $reg i32)
    (local $rm i32) (local $d i32) (local $sub i32) (local $st i32) (local $size i32) (local $e i32)
    (local $word i32) (local $h i32) (local $O0 i32) (local $O1 i32) (local $Om i32)
    (if (global.get $code16) (then (return (i32.const 0))))
    (local.set $O0 (i32.add (local.get $R) (i32.const 56)))
    (local.set $O1 (i32.add (local.get $R) (i32.const 80)))
    (local.set $q (local.get $p))
    ;; exactly one mandatory prefix, or none
    (if (i32.eq (local.get $b) (i32.const 0xF2))
      (then
        (if (i32.or (local.get $rep) (i32.eq (local.get $v) (i32.const 16))) (then (return (i32.const 0))))
        (local.set $pfx (i32.const 3))
        (local.set $q (i32.add (local.get $q) (i32.const 1))))
      (else
        (if (local.get $rep)
          (then
            (if (i32.eq (local.get $v) (i32.const 16)) (then (return (i32.const 0))))
            (local.set $pfx (i32.const 2)))
          (else
            (if (i32.eq (local.get $v) (i32.const 16)) (then (local.set $pfx (i32.const 1))))))))
    (if (i32.ne (call $uc_rd8 (local.get $q)) (i32.const 0x0F)) (then (return (i32.const 0))))
    (local.set $op (call $uc_rd8 (i32.add (local.get $q) (i32.const 1))))
    ;; no prefix: $uc_sse_desc takes only 10-17, 28-2F, 50-5F, C2 and C6, so
    ;; the common 0F forms (Jcc rel32, SETcc, MOVZX, IMUL...) leave here
    (if (i32.eqz (local.get $pfx))
      (then
        (if (i32.or (i32.or (i32.lt_u (local.get $op) (i32.const 0x10))
                            (i32.and (i32.ge_u (local.get $op) (i32.const 0x18)) (i32.lt_u (local.get $op) (i32.const 0x28))))
                    (i32.or (i32.and (i32.ge_u (local.get $op) (i32.const 0x30)) (i32.lt_u (local.get $op) (i32.const 0x50)))
                            (i32.and (i32.ge_u (local.get $op) (i32.const 0x60))
                                     (i32.and (i32.ne (local.get $op) (i32.const 0xC2)) (i32.ne (local.get $op) (i32.const 0xC6))))))
          (then (return (i32.const 0))))))
    (local.set $m (call $uc_rd8 (i32.add (local.get $q) (i32.const 2))))
    (local.set $mem (i32.ne (i32.shr_u (local.get $m) (i32.const 6)) (i32.const 3)))
    (local.set $reg (i32.and (i32.shr_u (local.get $m) (i32.const 3)) (i32.const 7)))
    (local.set $rm (i32.and (local.get $m) (i32.const 7)))
    (local.set $d (call $uc_sse_desc (local.get $pfx) (local.get $op) (local.get $reg) (local.get $mem)))
    (if (i32.lt_s (local.get $d) (i32.const 0)) (then (return (i32.const 0))))
    (local.set $sub (i32.and (local.get $d) (i32.const 0xFF)))
    (local.set $st (i32.ne (i32.and (local.get $d) (i32.const 0x100)) (i32.const 0)))
    ;; MOVQ m64, xmm (66 0F D6) stores through the low-qword store, 37
    (if (i32.and (i32.and (local.get $mem) (local.get $st)) (i32.eq (local.get $sub) (i32.const 53)))
      (then (local.set $sub (i32.const 37))))
    (local.set $size (if (result i32) (local.get $mem)
                       (then (call $uc_sse_size (local.get $sub) (local.get $st))) (else (i32.const 0))))
    (if (local.get $mem)
      (then
        (local.set $Om (select (local.get $O0) (local.get $O1) (local.get $st)))
        (local.set $e (call $uc_modrm (i32.add (local.get $q) (i32.const 2)) (i32.shl (local.get $size) (i32.const 3))
                                      (local.get $Om)))
        ;; the register side: the reg field, an XMM register unless 0x800
        (if (i32.and (local.get $d) (i32.const 0x800))
          (then (call $uc_opr (select (local.get $O1) (local.get $O0) (local.get $st)) (local.get $reg) (i32.const 32)))
          (else (call $uc_opx (select (local.get $O1) (local.get $O0) (local.get $st)) (local.get $reg))))
        (local.set $word (i32.or (i32.shl (local.get $sub) (i32.const 8)) (i32.shl (local.get $reg) (i32.const 4))))
        (i32.store offset=28 (local.get $R) (select (i32.const 2) (i32.const 1) (local.get $st))))
      (else
        (local.set $e (i32.add (local.get $q) (i32.const 3)))
        (if (i32.and (local.get $d) (i32.const 0x2000))
          (then
            (call $uc_opx (local.get $O0) (local.get $rm))
            (call $uc_opx (local.get $O1) (local.get $rm))
            (local.set $word (i32.or (i32.shl (local.get $rm) (i32.const 4)) (local.get $rm))))
          (else
            (if (local.get $st)
              (then
                ;; r/m is the destination: an XMM register, or (movd r32,
                ;; xmm) a general one; the reg field is the XMM source
                (if (i32.and (local.get $d) (i32.const 0x1000))
                  (then (call $uc_opr (local.get $O0) (local.get $rm) (i32.const 32)))
                  (else (call $uc_opx (local.get $O0) (local.get $rm))))
                (call $uc_opx (local.get $O1) (local.get $reg))
                (local.set $word (i32.or (i32.shl (local.get $rm) (i32.const 4)) (local.get $reg))))
              (else
                (if (i32.and (local.get $d) (i32.const 0x800))
                  (then (call $uc_opr (local.get $O0) (local.get $reg) (i32.const 32)))
                  (else (call $uc_opx (local.get $O0) (local.get $reg))))
                (if (i32.and (local.get $d) (i32.const 0x400))
                  (then (call $uc_opr (local.get $O1) (local.get $rm) (i32.const 32)))
                  (else (call $uc_opx (local.get $O1) (local.get $rm))))
                (local.set $word (i32.or (i32.shl (local.get $reg) (i32.const 4)) (local.get $rm)))))))
        (local.set $word (i32.or (local.get $word) (i32.shl (local.get $sub) (i32.const 8))))
        (i32.store offset=28 (local.get $R) (i32.const 0))))
    (if (i32.and (local.get $d) (i32.const 0x200))
      (then
        (local.set $word (i32.or (local.get $word) (i32.shl (call $uc_rd8 (local.get $e)) (i32.const 16))))
        (local.set $e (i32.add (local.get $e) (i32.const 1)))))
    ;; $te_sse: the dedicated scalar handlers, which read the low byte only
    (local.set $h (select (select (i32.const 434) (i32.const 433) (local.get $st)) (i32.const 432) (local.get $mem)))
    (if (i32.eqz (local.get $mem))
      (then
        (if (i32.eq (local.get $sub) (i32.const 2))  (then (local.set $h (i32.const 486))))
        (if (i32.eq (local.get $sub) (i32.const 10)) (then (local.set $h (i32.const 478))))
        (if (i32.eq (local.get $sub) (i32.const 11)) (then (local.set $h (i32.const 482))))
        (if (i32.eq (local.get $sub) (i32.const 12)) (then (local.set $h (i32.const 489))))
        (if (i32.eq (local.get $sub) (i32.const 13)) (then (local.set $h (i32.const 484))))
        (if (i32.eq (local.get $sub) (i32.const 14)) (then (local.set $h (i32.const 480))))))
    (if (i32.and (local.get $mem) (i32.eqz (local.get $st)))
      (then
        (if (i32.eq (local.get $sub) (i32.const 2))  (then (local.set $h (i32.const 487))))
        (if (i32.eq (local.get $sub) (i32.const 10)) (then (local.set $h (i32.const 479))))
        (if (i32.eq (local.get $sub) (i32.const 11)) (then (local.set $h (i32.const 483))))
        (if (i32.eq (local.get $sub) (i32.const 12)) (then (local.set $h (i32.const 490))))
        (if (i32.eq (local.get $sub) (i32.const 13)) (then (local.set $h (i32.const 485))))
        (if (i32.eq (local.get $sub) (i32.const 14)) (then (local.set $h (i32.const 481))))))
    (if (i32.and (local.get $st) (i32.eq (local.get $sub) (i32.const 2)))
      (then (if (local.get $mem) (then (local.set $h (i32.const 488))))))
    (if (i32.ne (local.get $h) (select (select (i32.const 434) (i32.const 433) (local.get $st)) (i32.const 432) (local.get $mem)))
      (then (local.set $word (i32.and (local.get $word) (i32.const 0xFF)))))
    (i32.store offset=12 (local.get $R) (local.get $word))
    (i32.store offset=16 (local.get $R) (i32.const 128))
    (i32.store offset=32 (local.get $R) (local.get $h))
    (i32.store offset=36 (local.get $R)
      (i32.or (local.get $size) (select (i32.const 0x100) (i32.const 0)
                                        (i32.ne (i32.and (local.get $d) (i32.const 0x4000)) (i32.const 0)))))
    (call $uc_fin (local.get $R) (i32.const 34) (local.get $e))
    (i32.const 1))

  ;; One instruction at addr into record R. What the lowering cannot take is
  ;; kind 0 (unsup), one byte long. --uop-opt adds two leading prefixes the
  ;; plain decoder refuses, by decoding the rest and accepting a short list:
  ;;   0x008 F0 (LOCK) on a memory alu (not cmp) / inc / dec / not / neg /
  ;;         xchg, while LOCK_MODE is 0: the plain RMW (+40 flag 0x100, a
  ;;         guard leaves addresses >= 0x80000000 -- the shared heap -- to
  ;;         threaded code), the program stamped LOCK_MODE 0
  ;;   0x020 64 (FS:) on the integer forms, fs_base folded into every memory
  ;;         operand's displacement (+40 flag 0x200), the program stamped
  ;;         with fs_base. No ESP-based operand (the stack analyses assume
  ;;         SS), no LEA (which ignores the segment), no string op.
  ;;   0x4000000 (with 0x020) 64 FF /6, push dword fs:[r]: the Delphi/MSVC
  ;;         SEH frame link, fs_base folded into the source operand only
  (global $uc_st_lock (mut i32) (i32.const 0))
  (global $uc_st_fs (mut i32) (i32.const 0))
  (func $uc_decode (param $addr i32) (param $R i32)
    (local $b i32)
    (local.set $b (call $uc_rd8 (local.get $addr)))
    (if (i32.and (i32.eqz (global.get $code16))
          (i32.or
            (i32.and (i32.eq (local.get $b) (i32.const 0xF0))
              (i32.and (i32.ne (i32.and (global.get $uop_opt) (i32.const 8)) (i32.const 0))
                       (i32.eqz (i32.load (global.get $LOCK_MODE)))))
            (i32.and (i32.eq (local.get $b) (i32.const 0x64))
                     (i32.ne (i32.and (global.get $uop_opt) (i32.const 0x20)) (i32.const 0)))))
      (then (if (call $uc_decode_pfx (local.get $addr) (local.get $R) (local.get $b)) (then (return)))))
    (call $uc_decode1 (local.get $addr) (local.get $R)))

  ;; $uc_decode's prefixed forms, out of line so that $uc_decode itself (run
  ;; for every instruction a compile scans) stays small enough to inline: 1
  ;; the record is the prefixed instruction, 0 decode it plainly.
  (func $uc_decode_pfx (param $addr i32) (param $R i32) (param $b i32) (result i32)
    (local $k i32) (local $m i32) (local $ok i32) (local $j i32) (local $o i32)
    (call $uc_decode1 (i32.add (local.get $addr) (i32.const 1)) (local.get $R))
    (local.set $k (call $uc_kind (local.get $R)))
    (local.set $m (call $uc_is_mem (i32.add (local.get $R) (i32.const 56))))
    (if (i32.eq (local.get $b) (i32.const 0xF0))
      (then
        (local.set $ok (i32.and (local.get $m)
          (i32.or (i32.or (i32.and (i32.eq (local.get $k) (i32.const 1))
                                   (i32.ne (i32.load offset=12 (local.get $R)) (i32.const 7)))
                          (i32.or (i32.eq (local.get $k) (i32.const 2)) (i32.eq (local.get $k) (i32.const 3))))
                  (i32.or (i32.or (i32.eq (local.get $k) (i32.const 12)) (i32.eq (local.get $k) (i32.const 13)))
                          (i32.eq (local.get $k) (i32.const 8))))))
        (if (local.get $ok)
          (then (i32.store offset=40 (local.get $R)
                  (i32.or (i32.load offset=40 (local.get $R)) (i32.const 0x100)))
                (global.set $uc_st_lock (i32.const 1)))))
      (else (if (i32.and (i32.eq (local.get $k) (i32.const 21))
                         (i32.ne (i32.and (global.get $uop_opt) (i32.const 0x4000000)) (i32.const 0)))
      ;; --uop-opt 0x4000000: FS: push m32 (the SEH frame link, push
      ;; dword fs:[r]): fs_base goes into O0 only -- O1 is the SS stack
      ;; slot the push writes. O0 must be memory and not ESP-based.
      (then
        (local.set $o (i32.add (local.get $R) (i32.const 56)))
        (local.set $ok (i32.and (call $uc_is_mem (local.get $o))
                         (i32.and (i32.ne (i32.load offset=4 (local.get $o)) (i32.const 4))
                                  (i32.ne (i32.load offset=8 (local.get $o)) (i32.const 4)))))
        (if (local.get $ok)
          (then (i32.store offset=16 (local.get $o)
                  (i32.add (i32.load offset=16 (local.get $o)) (global.get $fs_base)))
                (i32.store offset=40 (local.get $R)
                  (i32.or (i32.load offset=40 (local.get $R)) (i32.const 0x200)))
                (global.set $uc_st_fs (i32.const 1)))))
      (else
        (local.set $ok
          (i32.or (i32.or (i32.or (i32.eq (local.get $k) (i32.const 1)) (i32.eq (local.get $k) (i32.const 2)))
                          (i32.or (i32.eq (local.get $k) (i32.const 3)) (i32.eq (local.get $k) (i32.const 4))))
                  (i32.or (i32.or (i32.eq (local.get $k) (i32.const 5)) (i32.eq (local.get $k) (i32.const 8)))
                          (i32.or (i32.or (i32.eq (local.get $k) (i32.const 11)) (i32.eq (local.get $k) (i32.const 12)))
                                  (i32.or (i32.or (i32.eq (local.get $k) (i32.const 13)) (i32.eq (local.get $k) (i32.const 14)))
                                          (i32.or (i32.eq (local.get $k) (i32.const 17)) (i32.eq (local.get $k) (i32.const 19))))))))
        ;; some operand is memory, none is ESP-based
        (local.set $m (i32.const 0))
        (local.set $j (i32.const 0))
        (block $od (loop $ol
          (br_if $od (i32.ge_u (local.get $j) (i32.const 3)))
          (local.set $o (i32.add (local.get $R) (i32.add (i32.const 56) (i32.mul (local.get $j) (i32.const 24)))))
          (if (call $uc_is_mem (local.get $o))
            (then (local.set $m (i32.const 1))
                  (if (i32.or (i32.eq (i32.load offset=4 (local.get $o)) (i32.const 4))
                              (i32.eq (i32.load offset=8 (local.get $o)) (i32.const 4)))
                    (then (local.set $ok (i32.const 0))))))
          (local.set $j (i32.add (local.get $j) (i32.const 1)))
          (br $ol)))
        (local.set $ok (i32.and (local.get $ok) (local.get $m)))
        (if (local.get $ok)
          (then
            (local.set $j (i32.const 0))
            (block $fd (loop $fl
              (br_if $fd (i32.ge_u (local.get $j) (i32.const 3)))
              (local.set $o (i32.add (local.get $R) (i32.add (i32.const 56) (i32.mul (local.get $j) (i32.const 24)))))
              (if (call $uc_is_mem (local.get $o))
                (then (i32.store offset=16 (local.get $o)
                        (i32.add (i32.load offset=16 (local.get $o)) (global.get $fs_base)))))
              (local.set $j (i32.add (local.get $j) (i32.const 1)))
              (br $fl)))
            (i32.store offset=40 (local.get $R)
              (i32.or (i32.load offset=40 (local.get $R)) (i32.const 0x200)))
            (global.set $uc_st_fs (i32.const 1))))))))
    (if (local.get $ok)
      (then (i32.store (local.get $R) (local.get $addr))
            (i32.store offset=52 (local.get $R)
              (i32.sub (i32.load offset=4 (local.get $R)) (local.get $addr)))
            (return (i32.const 1))))
    (i32.const 0))

  (func $uc_decode1 (param $addr i32) (param $R i32)
    (local $p i32) (local $v i32) (local $b i32) (local $n i32) (local $form i32)
    (local $w i32) (local $e i32) (local $op i32) (local $b2 i32) (local $O0 i32)
    (local $O1 i32) (local $O2 i32) (local $reg i32) (local $rep i32) (local $sg i32)
    (memory.fill (local.get $R) (i32.const 0) (i32.const 256))
    (i32.store (local.get $R) (local.get $addr))
    (local.set $O0 (i32.add (local.get $R) (i32.const 56)))
    (local.set $O1 (i32.add (local.get $R) (i32.const 80)))
    (local.set $O2 (i32.add (local.get $R) (i32.const 104)))
    (local.set $p (local.get $addr))
    (local.set $v (i32.const 32))
    (local.set $b (call $uc_rd8 (local.get $p)))
    (block $pd (loop $pl
      ;; one F3 among the 66s: only REP MOVS/STOS take it (kind 30, below)
      (if (i32.and (i32.eq (local.get $b) (i32.const 0xF3)) (i32.eqz (local.get $rep)))
        (then
          (local.set $rep (i32.const 1))
          (local.set $p (i32.add (local.get $p) (i32.const 1)))
          (local.set $b (call $uc_rd8 (local.get $p)))
          (br $pl)))
      ;; ES/CS/SS/DS overrides in flat 32-bit code: the threaded decoder
      ;; drops them ($apply_seg_override), so they are no-ops here too. MSVC
      ;; writes `ds:` on hand-tuned loops -- Quake III's mixer clip loop.
      ;; FS/GS keep a base and stay unsupported below.
      (if (i32.and (i32.eqz (global.get $code16))
            (i32.or (i32.or (i32.eq (local.get $b) (i32.const 0x26)) (i32.eq (local.get $b) (i32.const 0x2E)))
                    (i32.or (i32.eq (local.get $b) (i32.const 0x36)) (i32.eq (local.get $b) (i32.const 0x3E)))))
        (then
          (local.set $sg (i32.const 1))
          (local.set $n (i32.add (local.get $n) (i32.const 1)))
          (if (i32.gt_u (local.get $n) (i32.const 14)) (then (call $uc_unsup (local.get $R)) (return)))
          (local.set $p (i32.add (local.get $p) (i32.const 1)))
          (local.set $b (call $uc_rd8 (local.get $p)))
          (br $pl)))
      (br_if $pd (i32.ne (local.get $b) (i32.const 0x66)))
      (local.set $n (i32.add (local.get $n) (i32.const 1)))
      (if (i32.gt_u (local.get $n) (i32.const 14)) (then (call $uc_unsup (local.get $R)) (return)))
      (local.set $v (i32.const 16))
      (local.set $p (i32.add (local.get $p) (i32.const 1)))
      (local.set $b (call $uc_rd8 (local.get $p)))
      (br $pl)))
    ;; 34 SSE: a mandatory 66 / F3 / F2 (or none) and 0F, before the REP
    ;; and F2 refusals below. Only a 0F or F2 byte can start one ($uc_sse_decode
    ;; answers 0 for anything else): testing it here keeps the call off every
    ;; other scanned instruction, which an app recompiling all the time
    ;; (Spelunky Classic's GM8 thread) paid for in every window (§43.3).
    (if (i32.and (global.get $uc_sse)
                 (i32.or (i32.eq (local.get $b) (i32.const 0x0F)) (i32.eq (local.get $b) (i32.const 0xF2))))
      (then
        (if (call $uc_sse_decode (local.get $R) (local.get $p) (local.get $b) (local.get $rep) (local.get $v))
          (then (return)))))
    ;; 30 REP MOVS{B,W,D} / REP STOS{B,W,D}, 32-bit addressing, no segment
    ;; override (either would have stopped the loop above on an unsupported
    ;; prefix byte below). +12 is 0 movs / 1 stos, +16 the element width in
    ;; bits; O0 is [EDI], O1 [ESI] -- the operands $uc_win proves windows on.
    ;; --uop-opt 0x002: REP RET (F3 C3, the AMD branch-predictor idiom) is RET
    (if (i32.and (i32.and (i32.ne (local.get $rep) (i32.const 0)) (i32.eq (local.get $b) (i32.const 0xC3)))
                 (i32.ne (i32.and (global.get $uop_opt) (i32.const 2)) (i32.const 0)))
      (then (local.set $rep (i32.const 0))))
    (if (local.get $rep)
      (then
        (if (i32.or (i32.or (i32.eqz (global.get $uc_rep)) (local.get $sg))
              (i32.eqz (i32.or (i32.or (i32.eq (local.get $b) (i32.const 0xA4)) (i32.eq (local.get $b) (i32.const 0xA5)))
                               (i32.or (i32.eq (local.get $b) (i32.const 0xAA)) (i32.eq (local.get $b) (i32.const 0xAB))))))
          (then (call $uc_unsup (local.get $R)) (return)))
        (i32.store offset=12 (local.get $R) (i32.ge_u (local.get $b) (i32.const 0xAA)))
        (i32.store offset=16 (local.get $R)
          (select (local.get $v) (i32.const 8) (i32.and (local.get $b) (i32.const 1))))
        (call $uc_stack_slot (local.get $O0) (i32.const 0))
        (i32.store offset=4 (local.get $O0) (i32.const 7))
        (call $uc_stack_slot (local.get $O1) (i32.const 0))
        (i32.store offset=4 (local.get $O1) (i32.const 6))
        (call $uc_fin (local.get $R) (i32.const 30) (i32.add (local.get $p) (i32.const 1)))
        (return)))
    (if (i32.or (i32.or (i32.or (i32.eq (local.get $b) (i32.const 0x26)) (i32.eq (local.get $b) (i32.const 0x2E)))
                        (i32.or (i32.eq (local.get $b) (i32.const 0x36)) (i32.eq (local.get $b) (i32.const 0x3E))))
                (i32.or (i32.or (i32.or (i32.eq (local.get $b) (i32.const 0x64)) (i32.eq (local.get $b) (i32.const 0x65)))
                                (i32.eq (local.get $b) (i32.const 0x67)))
                        (i32.or (i32.eq (local.get $b) (i32.const 0xF0))
                                (i32.or (i32.eq (local.get $b) (i32.const 0xF2)) (i32.eq (local.get $b) (i32.const 0xF3))))))
      (then (call $uc_unsup (local.get $R)) (return)))
    ;; a segment override on a string op (A4-AF) is left to threaded code
    (if (i32.and (i32.ne (local.get $sg) (i32.const 0))
                 (i32.lt_u (i32.sub (local.get $b) (i32.const 0xA4)) (i32.const 12)))
      (then (call $uc_unsup (local.get $R)) (return)))
    (local.set $p (i32.add (local.get $p) (i32.const 1)))
    ;; --uop-opt 0x010: SAHF, kind 35 -- threaded handler 212 as a service
    ;; op, after the incoming flag record is written to the globals
    (if (i32.and (i32.eq (local.get $b) (i32.const 0x9E))
                 (i32.ne (i32.and (global.get $uop_opt) (i32.const 0x10)) (i32.const 0)))
      (then (call $uc_fin (local.get $R) (i32.const 35) (local.get $p)) (return)))
    ;; --uop-opt2 0x80: LAHF, kind 39 (+12 0) -- threaded handler 213 as a
    ;; service op, after the incoming flag record is written to the globals
    (if (i32.and (i32.eq (local.get $b) (i32.const 0x9F))
                 (i32.ne (i32.and (global.get $uop_opt2) (i32.const 0x80)) (i32.const 0)))
      (then (i32.store offset=12 (local.get $R) (i32.const 0))
            (call $uc_fin (local.get $R) (i32.const 39) (local.get $p)) (return)))
    ;; x87 (kind 32, $uc_x87): FWAIT is a no-op here as in 07-decoder; D8-DF
    ;; are one 07d X87M/X87MS/X87R op each, calling 06's $fpu_exec_mem /
    ;; $fpu_exec_reg exactly as th_fpu_mem / th_fpu_reg do. +12 the code
    ;; (group<<8 | reg<<4 | rm for a register form; size<<12 | group<<8 |
    ;; reg<<4 for a memory form), +28 the form: 0 register, 1 load, 2 store.
    ;; O0 the memory operand (t 0 for a register form).
    (if (i32.and (global.get $uc_x87) (i32.eq (local.get $v) (i32.const 32)))
      (then
        (if (i32.eq (local.get $b) (i32.const 0x9B))
          (then (call $uc_fin (local.get $R) (i32.const 7) (local.get $p)) (return)))
        (if (i32.eq (i32.and (local.get $b) (i32.const 0xF8)) (i32.const 0xD8))
          (then
            (local.set $e (call $uc_modrm (local.get $p) (i32.const 32) (local.get $O0)))
            (local.set $op (i32.sub (local.get $b) (i32.const 0xD8)))
            (local.set $reg (global.get $uc_mr_reg))
            (if (i32.eq (i32.load (local.get $O0)) (i32.const 1))
              (then
                (local.set $n (i32.load offset=4 (local.get $O0)))
                (memory.fill (local.get $O0) (i32.const 0) (i32.const 24))
                (if (i32.eqz (call $uc_x87_reg_ok (local.get $op) (local.get $reg) (local.get $n)))
                  (then (call $uc_unsup (local.get $R)) (return)))
                (i32.store offset=12 (local.get $R)
                  (i32.or (i32.or (i32.shl (local.get $op) (i32.const 8)) (i32.shl (local.get $reg) (i32.const 4)))
                          (local.get $n)))
                (i32.store offset=28 (local.get $R) (i32.const 0))
                (call $uc_fin (local.get $R) (i32.const 32) (local.get $e))
                (return)))
            (local.set $n (call $uc_x87_mem_form (local.get $op) (local.get $reg)))
            (if (i32.eqz (local.get $n)) (then (call $uc_unsup (local.get $R)) (return)))
            (i32.store offset=20 (local.get $O0) (i32.shl (i32.and (local.get $n) (i32.const 15)) (i32.const 3)))
            (i32.store offset=12 (local.get $R)
              (i32.or (i32.or (i32.shl (i32.and (local.get $n) (i32.const 15)) (i32.const 12))
                              (i32.shl (local.get $op) (i32.const 8)))
                      (i32.shl (local.get $reg) (i32.const 4))))
            (i32.store offset=28 (local.get $R) (select (i32.const 2) (i32.const 1) (i32.and (local.get $n) (i32.const 16))))
            (call $uc_fin (local.get $R) (i32.const 32) (local.get $e))
            (return)))))
    ;; String dword copy, one element only. Prefix variants keep their
    ;; threaded semantics; never turn this into a bulk/memmove operation.
    (if (i32.and (i32.eq (local.get $b) (i32.const 0xA5)) (i32.eqz (local.get $n)))
      (then
        (call $uc_stack_slot (local.get $O0) (i32.const 0))
        (i32.store offset=4 (local.get $O0) (i32.const 7))
        (call $uc_stack_slot (local.get $O1) (i32.const 0))
        (i32.store offset=4 (local.get $O1) (i32.const 6))
        (call $uc_fin (local.get $R) (i32.const 29) (local.get $p)) (return)))
    ;; ALU 00-3F
    (if (i32.and (i32.lt_u (local.get $b) (i32.const 0x40))
                 (i32.lt_u (i32.and (local.get $b) (i32.const 7)) (i32.const 6)))
      (then
        (local.set $op (i32.shr_u (local.get $b) (i32.const 3)))
        (i32.store offset=12 (local.get $R) (local.get $op))
        (local.set $form (i32.and (local.get $b) (i32.const 7)))
        (if (i32.lt_u (local.get $form) (i32.const 4))
          (then
            (local.set $w (select (local.get $v) (i32.const 8) (i32.and (local.get $form) (i32.const 1))))
            ;; adc / sbb: 32-bit only (kind 20)
            (if (i32.and (i32.or (i32.eq (local.get $op) (i32.const 2)) (i32.eq (local.get $op) (i32.const 3)))
                         (i32.ne (local.get $w) (i32.const 32)))
              (then (call $uc_unsup (local.get $R)) (return)))
            (if (i32.lt_u (local.get $form) (i32.const 2))
              (then (local.set $e (call $uc_modrm (local.get $p) (local.get $w) (local.get $O0)))
                    (call $uc_opr (local.get $O1) (global.get $uc_mr_reg) (local.get $w)))
              (else (local.set $e (call $uc_modrm (local.get $p) (local.get $w) (local.get $O1)))
                    (call $uc_opr (local.get $O0) (global.get $uc_mr_reg) (local.get $w))))
            (i32.store offset=16 (local.get $R) (local.get $w))
            (call $uc_fin (local.get $R) (select (i32.const 20) (i32.const 1) (i32.eq (i32.or (local.get $op) (i32.const 1)) (i32.const 3)))
                          (local.get $e))
            (return)))
        (local.set $w (select (i32.const 8) (local.get $v) (i32.eq (local.get $form) (i32.const 4))))
        (if (i32.and (i32.or (i32.eq (local.get $op) (i32.const 2)) (i32.eq (local.get $op) (i32.const 3)))
                     (i32.ne (local.get $w) (i32.const 32)))
          (then (call $uc_unsup (local.get $R)) (return)))
        (local.set $n (call $uc_imm (local.get $p) (local.get $w)))
        (call $uc_opr (local.get $O0) (i32.const 0) (local.get $w))
        (call $uc_opi (local.get $O1) (global.get $uc_imm_v))
        (i32.store offset=16 (local.get $R) (local.get $w))
        (call $uc_fin (local.get $R) (select (i32.const 20) (i32.const 1) (i32.eq (i32.or (local.get $op) (i32.const 1)) (i32.const 3)))
                      (i32.add (local.get $p) (local.get $n)))
        (return)))
    ;; inc/dec r
    (if (i32.and (i32.ge_u (local.get $b) (i32.const 0x40)) (i32.le_u (local.get $b) (i32.const 0x4F)))
      (then
        (call $uc_opr (local.get $O0) (i32.and (local.get $b) (i32.const 7)) (local.get $v))
        (i32.store offset=16 (local.get $R) (local.get $v))
        (call $uc_fin (local.get $R)
          (select (i32.const 2) (i32.const 3) (i32.lt_u (local.get $b) (i32.const 0x48))) (local.get $p))
        (return)))
    ;; group 1: 80 81 83
    (if (i32.or (i32.eq (local.get $b) (i32.const 0x80))
                (i32.or (i32.eq (local.get $b) (i32.const 0x81)) (i32.eq (local.get $b) (i32.const 0x83))))
      (then
        (local.set $w (select (i32.const 8) (local.get $v) (i32.eq (local.get $b) (i32.const 0x80))))
        (local.set $e (call $uc_modrm (local.get $p) (local.get $w) (local.get $O0)))
        (local.set $op (global.get $uc_mr_reg))
        (if (i32.and (i32.or (i32.eq (local.get $op) (i32.const 2)) (i32.eq (local.get $op) (i32.const 3)))
                     (i32.ne (local.get $w) (i32.const 32)))
          (then (call $uc_unsup (local.get $R)) (return)))
        (local.set $n (call $uc_imm (local.get $e)
          (select (local.get $v) (i32.const 8) (i32.eq (local.get $b) (i32.const 0x81)))))
        (call $uc_opi (local.get $O1) (global.get $uc_imm_v))
        (i32.store offset=12 (local.get $R) (local.get $op))
        (i32.store offset=16 (local.get $R) (local.get $w))
        (call $uc_fin (local.get $R) (select (i32.const 20) (i32.const 1) (i32.eq (i32.or (local.get $op) (i32.const 1)) (i32.const 3)))
                      (i32.add (local.get $e) (local.get $n)))
        (return)))
    ;; test r/m, r
    (if (i32.or (i32.eq (local.get $b) (i32.const 0x84)) (i32.eq (local.get $b) (i32.const 0x85)))
      (then
        (local.set $w (select (i32.const 8) (local.get $v) (i32.eq (local.get $b) (i32.const 0x84))))
        (local.set $e (call $uc_modrm (local.get $p) (local.get $w) (local.get $O0)))
        (call $uc_opr (local.get $O1) (global.get $uc_mr_reg) (local.get $w))
        (i32.store offset=16 (local.get $R) (local.get $w))
        (call $uc_fin (local.get $R) (i32.const 4) (local.get $e))
        (return)))
    ;; test al/eax, imm
    (if (i32.or (i32.eq (local.get $b) (i32.const 0xA8)) (i32.eq (local.get $b) (i32.const 0xA9)))
      (then
        (local.set $w (select (i32.const 8) (local.get $v) (i32.eq (local.get $b) (i32.const 0xA8))))
        (local.set $n (call $uc_imm (local.get $p) (local.get $w)))
        (call $uc_opr (local.get $O0) (i32.const 0) (local.get $w))
        (call $uc_opi (local.get $O1) (global.get $uc_imm_v))
        (i32.store offset=16 (local.get $R) (local.get $w))
        (call $uc_fin (local.get $R) (i32.const 4) (i32.add (local.get $p) (local.get $n)))
        (return)))
    ;; mov 88-8B
    (if (i32.and (i32.ge_u (local.get $b) (i32.const 0x88)) (i32.le_u (local.get $b) (i32.const 0x8B)))
      (then
        (local.set $w (select (local.get $v) (i32.const 8) (i32.and (local.get $b) (i32.const 1))))
        (if (i32.lt_u (local.get $b) (i32.const 0x8A))
          (then (local.set $e (call $uc_modrm (local.get $p) (local.get $w) (local.get $O0)))
                (call $uc_opr (local.get $O1) (global.get $uc_mr_reg) (local.get $w)))
          (else (local.set $e (call $uc_modrm (local.get $p) (local.get $w) (local.get $O1)))
                (call $uc_opr (local.get $O0) (global.get $uc_mr_reg) (local.get $w))))
        (i32.store offset=16 (local.get $R) (local.get $w))
        (call $uc_fin (local.get $R) (i32.const 5) (local.get $e))
        (return)))
    ;; lea
    (if (i32.eq (local.get $b) (i32.const 0x8D))
      (then
        (local.set $e (call $uc_modrm (local.get $p) (local.get $v) (local.get $O1)))
        (if (i32.ne (i32.load (local.get $O1)) (i32.const 2)) (then (call $uc_unsup (local.get $R)) (return)))
        (call $uc_opr (local.get $O0) (global.get $uc_mr_reg) (local.get $v))
        (i32.store offset=16 (local.get $R) (local.get $v))
        (call $uc_fin (local.get $R) (i32.const 6) (local.get $e))
        (return)))
    (if (i32.eq (local.get $b) (i32.const 0x90))
      (then (call $uc_fin (local.get $R) (i32.const 7) (local.get $p)) (return)))
    ;; xchg eax, r
    (if (i32.and (i32.ge_u (local.get $b) (i32.const 0x91)) (i32.le_u (local.get $b) (i32.const 0x97)))
      (then
        (if (i32.ne (local.get $v) (i32.const 32)) (then (call $uc_unsup (local.get $R)) (return)))
        (call $uc_opr (local.get $O0) (i32.const 0) (i32.const 32))
        (call $uc_opr (local.get $O1) (i32.and (local.get $b) (i32.const 7)) (i32.const 32))
        (i32.store offset=16 (local.get $R) (i32.const 32))
        (call $uc_fin (local.get $R) (i32.const 8) (local.get $p))
        (return)))
    (if (i32.eq (local.get $b) (i32.const 0x87))
      (then
        (local.set $e (call $uc_modrm (local.get $p) (local.get $v) (local.get $O0)))
        ;; --uop-opt 0x008: xchg [mem], r32 (implicitly locked) as a plain
        ;; load and store while LOCK_MODE is 0, like a LOCK form
        (if (i32.and (i32.and (i32.eq (i32.load (local.get $O0)) (i32.const 2)) (i32.eq (local.get $v) (i32.const 32)))
                     (i32.and (i32.ne (i32.and (global.get $uop_opt) (i32.const 8)) (i32.const 0))
                              (i32.eqz (i32.load (global.get $LOCK_MODE)))))
          (then
            (call $uc_opr (local.get $O1) (global.get $uc_mr_reg) (i32.const 32))
            (i32.store offset=16 (local.get $R) (i32.const 32))
            (i32.store offset=40 (local.get $R) (i32.or (i32.load offset=40 (local.get $R)) (i32.const 0x100)))
            (global.set $uc_st_lock (i32.const 1))
            (call $uc_fin (local.get $R) (i32.const 8) (local.get $e))
            (return)))
        (if (i32.or (i32.ne (i32.load (local.get $O0)) (i32.const 1)) (i32.ne (local.get $v) (i32.const 32)))
          (then (call $uc_unsup (local.get $R)) (return)))
        (call $uc_opr (local.get $O1) (global.get $uc_mr_reg) (i32.const 32))
        (i32.store offset=16 (local.get $R) (i32.const 32))
        (call $uc_fin (local.get $R) (i32.const 8) (local.get $e))
        (return)))
    (if (i32.eq (local.get $b) (i32.const 0x98))
      (then (if (i32.ne (local.get $v) (i32.const 32)) (then (call $uc_unsup (local.get $R)) (return)))
            (call $uc_fin (local.get $R) (i32.const 9) (local.get $p)) (return)))
    (if (i32.eq (local.get $b) (i32.const 0x99))
      (then (if (i32.ne (local.get $v) (i32.const 32)) (then (call $uc_unsup (local.get $R)) (return)))
            (call $uc_fin (local.get $R) (i32.const 10) (local.get $p)) (return)))
    ;; mov al/eax, [moffs] / mov [moffs], al/eax: an absolute disp32 operand
    (if (i32.and (i32.ge_u (local.get $b) (i32.const 0xA0)) (i32.le_u (local.get $b) (i32.const 0xA3)))
      (then
        (local.set $w (select (local.get $v) (i32.const 8) (i32.and (local.get $b) (i32.const 1))))
        (local.set $e (select (local.get $O1) (local.get $O0) (i32.lt_u (local.get $b) (i32.const 0xA2))))
        (i32.store (local.get $e) (i32.const 2))
        (i32.store offset=4 (local.get $e) (i32.const -1))
        (i32.store offset=8 (local.get $e) (i32.const -1))
        (i32.store offset=16 (local.get $e) (call $uc_rd32 (local.get $p)))
        (i32.store offset=20 (local.get $e) (local.get $w))
        (call $uc_opr (select (local.get $O0) (local.get $O1) (i32.lt_u (local.get $b) (i32.const 0xA2)))
                      (i32.const 0) (local.get $w))
        (i32.store offset=16 (local.get $R) (local.get $w))
        (call $uc_fin (local.get $R) (i32.const 5) (i32.add (local.get $p) (i32.const 4)))
        (return)))
    ;; mov r8, imm8
    (if (i32.and (i32.ge_u (local.get $b) (i32.const 0xB0)) (i32.le_u (local.get $b) (i32.const 0xB7)))
      (then
        (call $uc_opr (local.get $O0) (i32.and (local.get $b) (i32.const 7)) (i32.const 8))
        (call $uc_opi (local.get $O1) (call $imp_sx8 (call $uc_rd8 (local.get $p))))
        (i32.store offset=16 (local.get $R) (i32.const 8))
        (call $uc_fin (local.get $R) (i32.const 5) (i32.add (local.get $p) (i32.const 1)))
        (return)))
    ;; mov r, imm
    (if (i32.and (i32.ge_u (local.get $b) (i32.const 0xB8)) (i32.le_u (local.get $b) (i32.const 0xBF)))
      (then
        (local.set $n (call $uc_imm (local.get $p) (local.get $v)))
        (call $uc_opr (local.get $O0) (i32.and (local.get $b) (i32.const 7)) (local.get $v))
        (call $uc_opi (local.get $O1) (global.get $uc_imm_v))
        (i32.store offset=16 (local.get $R) (local.get $v))
        (call $uc_fin (local.get $R) (i32.const 5) (i32.add (local.get $p) (local.get $n)))
        (return)))
    ;; mov r/m, imm
    (if (i32.or (i32.eq (local.get $b) (i32.const 0xC6)) (i32.eq (local.get $b) (i32.const 0xC7)))
      (then
        (local.set $w (select (i32.const 8) (local.get $v) (i32.eq (local.get $b) (i32.const 0xC6))))
        (local.set $e (call $uc_modrm (local.get $p) (local.get $w) (local.get $O0)))
        (if (i32.ne (global.get $uc_mr_reg) (i32.const 0)) (then (call $uc_unsup (local.get $R)) (return)))
        (local.set $n (call $uc_imm (local.get $e) (local.get $w)))
        (call $uc_opi (local.get $O1) (global.get $uc_imm_v))
        (i32.store offset=16 (local.get $R) (local.get $w))
        (call $uc_fin (local.get $R) (i32.const 5) (i32.add (local.get $e) (local.get $n)))
        (return)))
    ;; shifts and rotates by an immediate / by one; shifts by CL (kind 18)
    (if (i32.or (i32.or (i32.or (i32.eq (local.get $b) (i32.const 0xC0)) (i32.eq (local.get $b) (i32.const 0xC1)))
                        (i32.or (i32.eq (local.get $b) (i32.const 0xD0)) (i32.eq (local.get $b) (i32.const 0xD1))))
                (i32.or (i32.eq (local.get $b) (i32.const 0xD2)) (i32.eq (local.get $b) (i32.const 0xD3))))
      (then
        (local.set $w (select (local.get $v) (i32.const 8) (i32.and (local.get $b) (i32.const 1))))
        (local.set $e (call $uc_modrm (local.get $p) (local.get $w) (local.get $O0)))
        (local.set $reg (global.get $uc_mr_reg))
        (local.set $op (i32.const -1))
        (if (i32.or (i32.eq (local.get $reg) (i32.const 4)) (i32.eq (local.get $reg) (i32.const 6)))
          (then (local.set $op (i32.const 0))))
        (if (i32.eq (local.get $reg) (i32.const 5)) (then (local.set $op (i32.const 1))))
        (if (i32.eq (local.get $reg) (i32.const 7)) (then (local.set $op (i32.const 2))))
        ;; rol / ror r32 (kind 38): a register destination, by CL (+28 0)
        ;; or by a count that masks to 1..31 (0 declines below)
        (if (i32.and (i32.and (i32.ne (global.get $uc_intx) (i32.const 0)) (i32.lt_u (local.get $reg) (i32.const 2)))
                     (i32.and (i32.eq (local.get $w) (i32.const 32)) (i32.eq (i32.load (local.get $O0)) (i32.const 1))))
          (then
            (local.set $n (i32.const 0))
            (if (i32.le_u (local.get $b) (i32.const 0xD1)) (then (local.set $n (i32.const 1))))
            (if (i32.le_u (local.get $b) (i32.const 0xC1))
              (then (local.set $n (i32.and (call $uc_rd8 (local.get $e)) (i32.const 31)))
                    (local.set $e (i32.add (local.get $e) (i32.const 1)))
                    (if (i32.eqz (local.get $n)) (then (call $uc_unsup (local.get $R)) (return)))))
            (i32.store offset=12 (local.get $R) (local.get $reg))
            (i32.store offset=16 (local.get $R) (i32.const 32))
            (i32.store offset=28 (local.get $R) (local.get $n))
            (call $uc_fin (local.get $R) (i32.const 38) (local.get $e))
            (return)))
        ;; rol / ror (3 / 4) are otherwise declined: a rotate writes only CF and OF and
        ;; leaves ZF/SF/PF from the instruction before it ($set_flags_rotate),
        ;; which this compiler's one-result flag record cannot express. It
        ;; used to model them as a result-producing op, so a `cmp / ror / jz`
        ;; tested the rotate's result -- Indeo 4's VLC reader loops on that.
        ;; The kind-11 lowering for op 3/4 below is kept for when the record
        ;; can carry preserved flags.
        (if (i32.lt_s (local.get $op) (i32.const 0)) (then (call $uc_unsup (local.get $R)) (return)))
        (if (i32.ge_u (local.get $b) (i32.const 0xD2))
          (then
            ;; The count is CL: the program deopts on a count of 0 (flags
            ;; untouched) or, below 32 bits, one of w or more.
            (i32.store offset=12 (local.get $R) (local.get $op))
            (i32.store offset=16 (local.get $R) (local.get $w))
            (call $uc_fin (local.get $R) (i32.const 18) (local.get $e))
            (return)))
        (local.set $n (i32.const 1))
        (if (i32.le_u (local.get $b) (i32.const 0xC1))
          (then (local.set $n (i32.and (call $uc_rd8 (local.get $e)) (i32.const 31)))
                (local.set $e (i32.add (local.get $e) (i32.const 1)))))
        ;; A rotate's count is taken modulo the width ($do_shift).
        (if (i32.ge_u (local.get $op) (i32.const 3))
          (then (local.set $n (i32.rem_u (local.get $n) (local.get $w)))))
        (if (i32.or (i32.ge_u (local.get $n) (local.get $w)) (i32.eqz (local.get $n)))
          (then (call $uc_unsup (local.get $R)) (return)))
        (i32.store offset=12 (local.get $R) (local.get $op))
        (i32.store offset=16 (local.get $R) (local.get $w))
        (i32.store offset=28 (local.get $R) (local.get $n))
        (call $uc_fin (local.get $R) (i32.const 11) (local.get $e))
        (return)))
    ;; group 3: F6 F7
    (if (i32.or (i32.eq (local.get $b) (i32.const 0xF6)) (i32.eq (local.get $b) (i32.const 0xF7)))
      (then
        (local.set $w (select (i32.const 8) (local.get $v) (i32.eq (local.get $b) (i32.const 0xF6))))
        (local.set $e (call $uc_modrm (local.get $p) (local.get $w) (local.get $O0)))
        (local.set $reg (global.get $uc_mr_reg))
        (i32.store offset=16 (local.get $R) (local.get $w))
        (if (i32.le_u (local.get $reg) (i32.const 1))
          (then
            (local.set $n (call $uc_imm (local.get $e) (local.get $w)))
            (call $uc_opi (local.get $O1) (global.get $uc_imm_v))
            (call $uc_fin (local.get $R) (i32.const 4) (i32.add (local.get $e) (local.get $n)))
            (return)))
        (if (i32.eq (local.get $reg) (i32.const 2))
          (then (call $uc_fin (local.get $R) (i32.const 12) (local.get $e)) (return)))
        (if (i32.eq (local.get $reg) (i32.const 3))
          (then (call $uc_fin (local.get $R) (i32.const 13) (local.get $e)) (return)))
        ;; mul/imul/div/idiv r/m32: EDX:EAX (kinds 25/26)
        ;; $uc_muldiv bit 0 takes mul/imul (/4 /5), bit 1 div/idiv (/6 /7)
        (if (i32.and (i32.ne (i32.and (global.get $uc_muldiv)
                                      (select (i32.const 1) (i32.const 2) (i32.lt_u (local.get $reg) (i32.const 6))))
                             (i32.const 0))
                     (i32.eq (local.get $w) (i32.const 32)))
          (then
            (i32.store offset=12 (local.get $R) (i32.and (local.get $reg) (i32.const 1)))
            (call $uc_fin (local.get $R)
                  (select (i32.const 25) (i32.const 26) (i32.lt_u (local.get $reg) (i32.const 6)))
                  (local.get $e))
            (return)))
        (call $uc_unsup (local.get $R)) (return)))
    ;; group 4/5: FE FF
    (if (i32.or (i32.eq (local.get $b) (i32.const 0xFE)) (i32.eq (local.get $b) (i32.const 0xFF)))
      (then
        (local.set $w (select (i32.const 8) (local.get $v) (i32.eq (local.get $b) (i32.const 0xFE))))
        (local.set $e (call $uc_modrm (local.get $p) (local.get $w) (local.get $O0)))
        (i32.store offset=16 (local.get $R) (local.get $w))
        (if (i32.eqz (global.get $uc_mr_reg))
          (then (call $uc_fin (local.get $R) (i32.const 2) (local.get $e)) (return)))
        (if (i32.eq (global.get $uc_mr_reg) (i32.const 1))
          (then (call $uc_fin (local.get $R) (i32.const 3) (local.get $e)) (return)))
        ;; CALL r/m32 (FF /2) behind an inline cache (--uop-icall for call
        ;; reg / call [reg...], --uop-iat for call [abs]): a kind-23 call to
        ;; the target the slot holds now, which the program guards (ICG) and
        ;; leaves at the call when the slot holds anything else. O2 the r/m.
        (if (i32.and (i32.eq (global.get $uc_mr_reg) (i32.const 2))
                     (i32.and (i32.eq (local.get $b) (i32.const 0xFF)) (i32.eq (local.get $v) (i32.const 32))))
          (then
            (memory.copy (i32.add (local.get $R) (i32.const 104)) (local.get $O0) (i32.const 24))
            (local.set $n (call $uc_icall_class (local.get $O0)))
            ;; a site whose guard kept failing stays with the threaded code
            ;; (07d $uop_icg_count, docs/uop-tier-design.md section 23)
            (if (local.get $n)
              (then (if (call $uop_icg_is_mega (local.get $addr))
                (then (global.set $uc_n_icmega (i32.add (global.get $uc_n_icmega) (i32.const 1)))
                      (local.set $n (i32.const 0))))))
            (if (local.get $n)
              (then
                (local.set $w (call $uc_icall_target (local.get $O0)))
                ;; (the forced retry falls back to the class-3 edge below,
                ;; which the site had without it)
                (if (i32.and (i32.eqz (local.get $w)) (global.get $uc_icall_force))
                  (then (local.set $n (i32.const 0))))
                (if (i32.and (i32.eqz (local.get $w)) (i32.ne (local.get $n) (i32.const 0)))
                  (then (global.set $uc_n_icrej (i32.add (global.get $uc_n_icrej) (i32.const 1)))
                        (call $uc_unsup (local.get $R)) (return)))))
            (if (local.get $n)
              (then
                (i32.store offset=12 (local.get $R) (local.get $n))
                (i32.store offset=24 (local.get $R) (local.get $w))
                (call $uc_opi (local.get $O0) (local.get $e))
                (call $uc_stack_slot (local.get $O1) (i32.const -4))
                (i32.store offset=16 (local.get $R) (i32.const 32))
                (call $uc_fin (local.get $R) (i32.const 23) (local.get $e))
                (return)))
            ;; --uop-opt 0x200000: any other FF /2 is a call the region does
            ;; not follow (class 3, no successor): the program pushes and
            ;; leaves to whatever the slot holds then (07d ICHK + EXITI), and
            ;; chains into a program there. Not through ESP (the push moves
            ;; it), not under --aggressive-stack, and not an import slot that
            ;; holds an API thunk now (ICHK would refuse it on every trip).
            (if (call $uc_callx_site (local.get $O0))
              (then
                (i32.store offset=12 (local.get $R) (i32.const 3))
                (i32.store offset=24 (local.get $R) (i32.const 0))
                (call $uc_opi (local.get $O0) (local.get $e))
                (call $uc_stack_slot (local.get $O1) (i32.const -4))
                (i32.store offset=16 (local.get $R) (i32.const 32))
                (call $uc_fin (local.get $R) (i32.const 23) (local.get $e))
                (return)))))
        ;; --uop-opt 0x400000: push r/m32 (FF /6) is a kind-21 push whose
        ;; value is read from O0 first (a deopt re-runs the whole push)
        (if (i32.and (i32.and (i32.eq (global.get $uc_mr_reg) (i32.const 6)) (i32.eq (local.get $b) (i32.const 0xFF)))
                     (i32.and (i32.eq (local.get $v) (i32.const 32))
                              (i32.and (i32.ne (i32.and (global.get $uop_opt) (i32.const 0x400000)) (i32.const 0))
                                       (i32.eqz (global.get $uc_aggr)))))
          (then
            (call $uc_stack_slot (local.get $O1) (i32.const -4))
            (i32.store offset=16 (local.get $R) (i32.const 32))
            (call $uc_fin (local.get $R) (i32.const 21) (local.get $e))
            (return)))
        ;; jmp dword [disp + r*4]: a switch table (kind 28). Its targets are
        ;; filled in by $uc_jt_targets, which needs the bound check before it.
        (if (i32.and (i32.and (i32.eq (local.get $b) (i32.const 0xFF))
                              (i32.eq (global.get $uc_mr_reg) (i32.const 4)))
                     (i32.and (i32.and (i32.ne (global.get $jump_table_on) (i32.const 0))
                                       (i32.eq (local.get $v) (i32.const 32)))
                              (i32.and (i32.eq (i32.load (local.get $O0)) (i32.const 2))
                                       (i32.and (i32.lt_s (i32.load offset=4 (local.get $O0)) (i32.const 0))
                                                (i32.and (i32.ge_s (i32.load offset=8 (local.get $O0)) (i32.const 0))
                                                         (i32.eq (i32.load offset=12 (local.get $O0)) (i32.const 2)))))))
          (then (call $uc_fin (local.get $R) (i32.const 28) (local.get $e)) (return)))
        ;; --uop-opt 0x400000 (with 0x200000): any other jmp r/m32 (FF /4) is
        ;; a class-5 kind-23 edge -- ICHK + EXITI with no push, chaining
        ;; into the program at whatever the slot holds (a jmp [IAT] thunk to
        ;; guest code, a tail call through a register). A slot holding an API
        ;; thunk now stays unsupported, as for FF /2.
        (if (i32.and (i32.and (i32.eq (global.get $uc_mr_reg) (i32.const 4)) (i32.eq (local.get $b) (i32.const 0xFF)))
                     (i32.and (i32.eq (local.get $v) (i32.const 32))
                              (i32.ne (i32.and (global.get $uop_opt) (i32.const 0x400000)) (i32.const 0))))
          (then
            (if (call $uc_callx_site (local.get $O0))
              (then
                (memory.copy (i32.add (local.get $R) (i32.const 104)) (local.get $O0) (i32.const 24))
                (i32.store offset=12 (local.get $R) (i32.const 5))
                (i32.store offset=24 (local.get $R) (i32.const 0))
                (i32.store offset=16 (local.get $R) (i32.const 32))
                (call $uc_fin (local.get $R) (i32.const 23) (local.get $e))
                (return)))))
        (call $uc_unsup (local.get $R)) (return)))
    ;; imul r, r/m, imm
    (if (i32.or (i32.eq (local.get $b) (i32.const 0x69)) (i32.eq (local.get $b) (i32.const 0x6B)))
      (then
        (if (i32.ne (local.get $v) (i32.const 32)) (then (call $uc_unsup (local.get $R)) (return)))
        (local.set $e (call $uc_modrm (local.get $p) (i32.const 32) (local.get $O1)))
        (call $uc_opr (local.get $O0) (global.get $uc_mr_reg) (i32.const 32))
        (local.set $n (call $uc_imm (local.get $e)
          (select (i32.const 32) (i32.const 8) (i32.eq (local.get $b) (i32.const 0x69)))))
        (call $uc_opi (local.get $O2) (global.get $uc_imm_v))
        (i32.store offset=16 (local.get $R) (i32.const 32))
        (call $uc_fin (local.get $R) (i32.const 14) (i32.add (local.get $e) (local.get $n)))
        (return)))
    ;; jcc rel8
    (if (i32.and (i32.ge_u (local.get $b) (i32.const 0x70)) (i32.le_u (local.get $b) (i32.const 0x7F)))
      (then
        (i32.store offset=20 (local.get $R) (i32.and (local.get $b) (i32.const 15)))
        (i32.store offset=24 (local.get $R)
          (i32.add (i32.add (local.get $p) (i32.const 1)) (call $imp_sx8 (call $uc_rd8 (local.get $p)))))
        (call $uc_fin (local.get $R) (i32.const 15) (i32.add (local.get $p) (i32.const 1)))
        (return)))
    (if (i32.eq (local.get $b) (i32.const 0xEB))
      (then
        (i32.store offset=24 (local.get $R)
          (i32.add (i32.add (local.get $p) (i32.const 1)) (call $imp_sx8 (call $uc_rd8 (local.get $p)))))
        (call $uc_fin (local.get $R) (i32.const 16) (i32.add (local.get $p) (i32.const 1)))
        (return)))
    (if (i32.eq (local.get $b) (i32.const 0xE9))
      (then
        (if (i32.ne (local.get $v) (i32.const 32)) (then (call $uc_unsup (local.get $R)) (return)))
        (i32.store offset=24 (local.get $R)
          (i32.add (i32.add (local.get $p) (i32.const 4)) (call $uc_rd32 (local.get $p))))
        (call $uc_fin (local.get $R) (i32.const 16) (i32.add (local.get $p) (i32.const 4)))
        (return)))
    (if (i32.eq (local.get $b) (i32.const 0x0F))
      (then
        (local.set $b2 (call $uc_rd8 (local.get $p)))
        (local.set $p (i32.add (local.get $p) (i32.const 1)))
        ;; --uop-opt2 0x80: RDTSC, kind 39 (+12 1) -- threaded handler $th_rdtsc
        ;; as a service op; EAX and EDX, no flags
        (if (i32.and (i32.eq (local.get $b2) (i32.const 0x31))
                     (i32.ne (i32.and (global.get $uop_opt2) (i32.const 0x80)) (i32.const 0)))
          (then (i32.store offset=12 (local.get $R) (i32.const 1))
                (call $uc_fin (local.get $R) (i32.const 39) (local.get $p)) (return)))
        (if (i32.and (i32.ge_u (local.get $b2) (i32.const 0x80)) (i32.le_u (local.get $b2) (i32.const 0x8F)))
          (then
            (if (i32.ne (local.get $v) (i32.const 32)) (then (call $uc_unsup (local.get $R)) (return)))
            (i32.store offset=20 (local.get $R) (i32.and (local.get $b2) (i32.const 15)))
            (i32.store offset=24 (local.get $R)
              (i32.add (i32.add (local.get $p) (i32.const 4)) (call $uc_rd32 (local.get $p))))
            (call $uc_fin (local.get $R) (i32.const 15) (i32.add (local.get $p) (i32.const 4)))
            (return)))
        (if (i32.or (i32.or (i32.eq (local.get $b2) (i32.const 0xB6)) (i32.eq (local.get $b2) (i32.const 0xB7)))
                    (i32.or (i32.eq (local.get $b2) (i32.const 0xBE)) (i32.eq (local.get $b2) (i32.const 0xBF))))
          (then
            (local.set $w (select (i32.const 16) (i32.const 8) (i32.and (local.get $b2) (i32.const 1))))
            (local.set $e (call $uc_modrm (local.get $p) (local.get $w) (local.get $O1)))
            (call $uc_opr (local.get $O0) (global.get $uc_mr_reg) (local.get $v))
            (i32.store offset=16 (local.get $R) (local.get $v))
            (i32.store offset=32 (local.get $R) (local.get $w))
            (i32.store offset=36 (local.get $R) (i32.ge_u (local.get $b2) (i32.const 0xBE)))
            (call $uc_fin (local.get $R) (i32.const 17) (local.get $e))
            (return)))
        ;; setcc r/m8
        (if (i32.and (i32.ge_u (local.get $b2) (i32.const 0x90)) (i32.le_u (local.get $b2) (i32.const 0x9F)))
          (then
            (local.set $e (call $uc_modrm (local.get $p) (i32.const 8) (local.get $O0)))
            (i32.store offset=20 (local.get $R) (i32.and (local.get $b2) (i32.const 15)))
            (i32.store offset=16 (local.get $R) (i32.const 8))
            (call $uc_fin (local.get $R) (i32.const 19) (local.get $e))
            (return)))
        (if (i32.eq (local.get $b2) (i32.const 0xAF))
          (then
            (if (i32.ne (local.get $v) (i32.const 32)) (then (call $uc_unsup (local.get $R)) (return)))
            (local.set $e (call $uc_modrm (local.get $p) (i32.const 32) (local.get $O2)))
            (call $uc_opr (local.get $O0) (global.get $uc_mr_reg) (i32.const 32))
            (call $uc_opr (local.get $O1) (global.get $uc_mr_reg) (i32.const 32))
            (i32.store offset=16 (local.get $R) (i32.const 32))
            (call $uc_fin (local.get $R) (i32.const 14) (local.get $e))
            (return)))
        ;; bswap r32 (kind 36)
        (if (i32.and (global.get $uc_intx)
                     (i32.and (i32.ge_u (local.get $b2) (i32.const 0xC8)) (i32.le_u (local.get $b2) (i32.const 0xCF))))
          (then
            (if (i32.ne (local.get $v) (i32.const 32)) (then (call $uc_unsup (local.get $R)) (return)))
            (call $uc_opr (local.get $O0) (i32.and (local.get $b2) (i32.const 7)) (i32.const 32))
            (i32.store offset=16 (local.get $R) (i32.const 32))
            (call $uc_fin (local.get $R) (i32.const 36) (local.get $p))
            (return)))
        ;; shld / shrd r32, r32, imm8 (kind 37): register destination, a
        ;; count that masks to 1..31
        (if (i32.and (global.get $uc_intx)
                     (i32.or (i32.eq (local.get $b2) (i32.const 0xA4)) (i32.eq (local.get $b2) (i32.const 0xAC))))
          (then
            (if (i32.ne (local.get $v) (i32.const 32)) (then (call $uc_unsup (local.get $R)) (return)))
            (local.set $e (call $uc_modrm (local.get $p) (i32.const 32) (local.get $O0)))
            (local.set $n (i32.and (call $uc_rd8 (local.get $e)) (i32.const 31)))
            (if (i32.or (i32.ne (i32.load (local.get $O0)) (i32.const 1)) (i32.eqz (local.get $n)))
              (then (call $uc_unsup (local.get $R)) (return)))
            (call $uc_opr (local.get $O1) (global.get $uc_mr_reg) (i32.const 32))
            (i32.store offset=12 (local.get $R) (i32.eq (local.get $b2) (i32.const 0xAC)))
            (i32.store offset=16 (local.get $R) (i32.const 32))
            (i32.store offset=28 (local.get $R) (local.get $n))
            (call $uc_fin (local.get $R) (i32.const 37) (i32.add (local.get $e) (i32.const 1)))
            (return)))
        ;; 0F 1F (multi-byte NOP) and 0F 18 (PREFETCHNTA/T0/T1/T2 and the
        ;; reserved hint NOPs) are NOPs, exactly as 07-decoder lowers them:
        ;; the ModRM, SIB and displacement are consumed and nothing is read.
        ;; Before 0F 18 was here, every MMX copy loop that prefetches ahead
        ;; (UT2003's appMemcpy in core.dll, D3DDrv's vertex copy) declined
        ;; head-unsupported and ran threaded.
        (if (i32.or (i32.eq (local.get $b2) (i32.const 0x1F)) (i32.eq (local.get $b2) (i32.const 0x18)))
          (then
            (local.set $e (call $uc_modrm (local.get $p) (local.get $v) (local.get $O2)))
            (memory.fill (local.get $O2) (i32.const 0) (i32.const 24))
            (call $uc_fin (local.get $R) (i32.const 7) (local.get $e))
            (return)))
        ;; 0F AE F8: SFENCE, a NOP here as in 07-decoder (wasm stores are
        ;; already observed in program order). Only the exact register
        ;; encoding: the other 0F AE forms (FXSAVE, LDMXCSR, CLFLUSH, ...)
        ;; stay unsupported.
        (if (i32.and (i32.eq (local.get $b2) (i32.const 0xAE))
                     (i32.eq (call $uc_rd8 (local.get $p)) (i32.const 0xF8)))
          (then
            (memory.fill (local.get $O2) (i32.const 0) (i32.const 24))
            (call $uc_fin (local.get $R) (i32.const 7) (i32.add (local.get $p) (i32.const 1)))
            (return)))
        ;; MMX (kind 27): what 07-decoder lowers to 06c's handlers, minus
        ;; pmovmskb. A 66/F2/F3 prefix makes these the xmm forms: v is 16
        ;; under 66, and F2/F3 never reach here.
        (if (i32.and (i32.ne (global.get $uc_mmx) (i32.const 0)) (i32.eq (local.get $v) (i32.const 32)))
          (then
            ;; EMMS (form 4). Before this the tier declined every loop that
            ;; ends its MMX run with one -- Collapse's particle blend (0x4287b0)
            ;; among them, so that loop never left threaded code.
            (if (i32.eq (local.get $b2) (i32.const 0x77))
              (then
                (call $uc_opm (local.get $O0) (i32.const 0))
                (call $uc_opm (local.get $O1) (i32.const 0))
                (i32.store offset=12 (local.get $R) (i32.const 0))
                (i32.store offset=16 (local.get $R) (i32.const 64))
                (i32.store offset=28 (local.get $R) (i32.const 4))
                (call $uc_fin (local.get $R) (i32.const 27) (local.get $p))
                (return)))
            (if (i32.and (i32.ge_u (local.get $b2) (i32.const 0x71)) (i32.le_u (local.get $b2) (i32.const 0x73)))
              (then
                (local.set $e (call $uc_modrm (local.get $p) (i32.const 64) (local.get $O0)))
                (local.set $n (call $mmx_group_subop (local.get $b2) (global.get $uc_mr_reg)))
                (if (i32.and (i32.ne (local.get $n) (i32.const -1)) (i32.eq (i32.load (local.get $O0)) (i32.const 1)))
                  (then
                    (call $uc_opm (local.get $O0) (i32.load offset=4 (local.get $O0)))
                    (call $uc_opi (local.get $O1) (call $uc_rd8 (local.get $e)))
                    (i32.store offset=12 (local.get $R) (local.get $n))
                    (i32.store offset=16 (local.get $R) (i32.const 64))
                    (i32.store offset=28 (local.get $R) (i32.const 3))
                    (call $uc_fin (local.get $R) (i32.const 27) (i32.add (local.get $e) (i32.const 1)))
                    (return)))
                (call $uc_unsup (local.get $R)) (return)))
            (local.set $n (if (result i32) (i32.eq (local.get $b2) (i32.const 0xE7))
                            (then (i32.const 0)) (else (call $mmx_opcode_subop (local.get $b2)))))
            (if (i32.and (i32.ne (local.get $n) (i32.const -1)) (i32.ne (local.get $b2) (i32.const 0xD7)))
              (then
                (local.set $w (select (i32.const 32) (i32.const 64)
                  (i32.or (i32.eq (local.get $b2) (i32.const 0x6E)) (i32.eq (local.get $b2) (i32.const 0x7E)))))
                (if (i32.or (i32.or (i32.eq (local.get $b2) (i32.const 0x7E)) (i32.eq (local.get $b2) (i32.const 0x7F)))
                            (i32.eq (local.get $b2) (i32.const 0xE7)))
                  (then
                    ;; the r/m is written: movd r/m32,mm  movq mm/m64,mm  movntq m64,mm
                    (local.set $e (call $uc_modrm (local.get $p) (local.get $w) (local.get $O0)))
                    (call $uc_opm (local.get $O1) (global.get $uc_mr_reg))
                    (if (i32.eq (i32.load (local.get $O0)) (i32.const 1))
                      (then
                        (if (i32.eq (local.get $b2) (i32.const 0xE7))
                          (then (call $uc_unsup (local.get $R)) (return)))
                        (if (i32.eq (local.get $b2) (i32.const 0x7F))
                          (then (call $uc_opm (local.get $O0) (i32.load offset=4 (local.get $O0)))))
                        (local.set $form (i32.const 0)))
                      (else (local.set $form (i32.const 2)))))
                  (else
                    (local.set $e (call $uc_modrm (local.get $p) (local.get $w) (local.get $O1)))
                    (call $uc_opm (local.get $O0) (global.get $uc_mr_reg))
                    (if (i32.eq (i32.load (local.get $O1)) (i32.const 1))
                      (then
                        (if (i32.ne (local.get $b2) (i32.const 0x6E))
                          (then (call $uc_opm (local.get $O1) (i32.load offset=4 (local.get $O1)))))
                        (local.set $form (i32.const 0)))
                      (else (local.set $form (i32.const 1))))))
                (i32.store offset=12 (local.get $R) (local.get $n))
                (i32.store offset=16 (local.get $R) (i32.const 64))
                (i32.store offset=28 (local.get $R) (local.get $form))
                (call $uc_fin (local.get $R) (i32.const 27) (local.get $e))
                (return)))))
        (call $uc_unsup (local.get $R)) (return)))
    ;; The stack (kinds 21-24), 32-bit forms only. O1 is the slot touched:
    ;; [esp-4] for push/call, [esp] for pop/ret.
    (if (i32.eq (local.get $v) (i32.const 32))
      (then
        (if (i32.and (i32.ge_u (local.get $b) (i32.const 0x50)) (i32.le_u (local.get $b) (i32.const 0x57)))
          (then (call $uc_opr (local.get $O0) (i32.and (local.get $b) (i32.const 7)) (i32.const 32))
                (call $uc_stack_slot (local.get $O1) (i32.const -4))
                (i32.store offset=16 (local.get $R) (i32.const 32))
                (call $uc_fin (local.get $R) (i32.const 21) (local.get $p))
                (return)))
        (if (i32.eq (local.get $b) (i32.const 0x68))
          (then (call $uc_opi (local.get $O0) (call $uc_rd32 (local.get $p)))
                (call $uc_stack_slot (local.get $O1) (i32.const -4))
                (i32.store offset=16 (local.get $R) (i32.const 32))
                (call $uc_fin (local.get $R) (i32.const 21) (i32.add (local.get $p) (i32.const 4)))
                (return)))
        (if (i32.eq (local.get $b) (i32.const 0x6A))
          (then (call $uc_opi (local.get $O0) (call $imp_sx8 (call $uc_rd8 (local.get $p))))
                (call $uc_stack_slot (local.get $O1) (i32.const -4))
                (i32.store offset=16 (local.get $R) (i32.const 32))
                (call $uc_fin (local.get $R) (i32.const 21) (i32.add (local.get $p) (i32.const 1)))
                (return)))
        ;; PUSHAD / POPAD (60 / 61; with a 66 prefix they are PUSHA / POPA
        ;; and stay unsupported). Kind 31, +12 0 / 1.
        (if (i32.or (i32.eq (local.get $b) (i32.const 0x60)) (i32.eq (local.get $b) (i32.const 0x61)))
          (then (call $uc_stack_slot (local.get $O1)
                  (select (i32.const -32) (i32.const 0) (i32.eq (local.get $b) (i32.const 0x60))))
                (i32.store offset=12 (local.get $R) (i32.eq (local.get $b) (i32.const 0x61)))
                (i32.store offset=16 (local.get $R) (i32.const 32))
                (call $uc_fin (local.get $R) (i32.const 31) (local.get $p))
                (return)))
        ;; LEAVE (C9; 66 C9 stays unsupported): kind 33 with $uc_leave. O1
        ;; is [ebp], loaded first, so a deopt re-runs the whole leave; then
        ;; ESP = EBP + 4 and EBP = the loaded dword.
        (if (i32.and (global.get $uc_leave) (i32.eq (local.get $b) (i32.const 0xC9)))
          (then (call $uc_stack_slot (local.get $O1) (i32.const 0))
                (i32.store offset=4 (local.get $O1) (i32.const 5))
                (i32.store offset=16 (local.get $R) (i32.const 32))
                (call $uc_fin (local.get $R) (i32.const 33) (local.get $p))
                (return)))
        ;; POP ESP is left to the threaded code
        (if (i32.and (i32.and (i32.ge_u (local.get $b) (i32.const 0x58)) (i32.le_u (local.get $b) (i32.const 0x5F)))
                     (i32.ne (local.get $b) (i32.const 0x5C)))
          (then (call $uc_opr (local.get $O0) (i32.and (local.get $b) (i32.const 7)) (i32.const 32))
                (call $uc_stack_slot (local.get $O1) (i32.const 0))
                (i32.store offset=16 (local.get $R) (i32.const 32))
                (call $uc_fin (local.get $R) (i32.const 22) (local.get $p))
                (return)))
        ;; CALL rel32: O0 is the return address it pushes
        (if (i32.eq (local.get $b) (i32.const 0xE8))
          (then (i32.store offset=24 (local.get $R)
                  (i32.add (i32.add (local.get $p) (i32.const 4)) (call $uc_rd32 (local.get $p))))
                (call $uc_opi (local.get $O0) (i32.add (local.get $p) (i32.const 4)))
                (call $uc_stack_slot (local.get $O1) (i32.const -4))
                (i32.store offset=16 (local.get $R) (i32.const 32))
                (call $uc_fin (local.get $R) (i32.const 23) (i32.add (local.get $p) (i32.const 4)))
                (return)))
        ;; RET / RET imm16: +28 the bytes released above the return address;
        ;; its successors are filled in by $uc_ret_targets
        (if (i32.or (i32.eq (local.get $b) (i32.const 0xC3)) (i32.eq (local.get $b) (i32.const 0xC2)))
          (then (call $uc_stack_slot (local.get $O1) (i32.const 0))
                (i32.store offset=16 (local.get $R) (i32.const 32))
                (if (i32.eq (local.get $b) (i32.const 0xC2))
                  (then (i32.store offset=28 (local.get $R)
                          (i32.or (call $uc_rd8 (local.get $p))
                                  (i32.shl (call $uc_rd8 (i32.add (local.get $p) (i32.const 1))) (i32.const 8))))
                        (local.set $p (i32.add (local.get $p) (i32.const 2)))))
                (call $uc_fin (local.get $R) (i32.const 24) (local.get $p))
                (return)))))
    (call $uc_unsup (local.get $R)))

  ;; --uop-opt 0x10000000: the Delphi helper entry R holds (its decode
  ;; replaced) as a RET record -- kind 24, [esp] in O1, its candidates from
  ;; $uc_ret_targets as any RET's -- marked by the 395 op word at +32 and
  ;; the helper groups' epoch at +36. 0: not one 07d DFOLD runs (a GM fold,
  ;; no op, 16-bit code, or --aggressive-stack, whose elided pushes the
  ;; helper's own memory reads could miss), nor at the head: a program that
  ;; is the helper alone only adds an enter to threaded op 395.
  (func $uc_dfold_rec (param $R i32) (param $head i32) (result i32)
    (local $op i32) (local $id i32) (local $a i32)
    (if (i32.or (i32.eqz (i32.and (global.get $uop_opt) (i32.const 0x10000000)))
                (i32.or (global.get $uc_aggr) (global.get $code16)))
      (then (return (i32.const 0))))
    (local.set $a (i32.load (local.get $R)))
    (if (i32.eq (local.get $a) (local.get $head)) (then (return (i32.const 0))))
    (local.set $op (call $dfold_op (local.get $a)))
    (local.set $id (i32.and (local.get $op) (i32.const 0xFF)))
    (if (i32.or (i32.ne (i32.and (local.get $op) (i32.const 0x400)) (i32.const 0))
                (i32.eqz (i32.or (i32.eq (local.get $id) (i32.const 29))
                                 (i32.and (i32.ne (local.get $id) (i32.const 0)) (i32.le_u (local.get $id) (i32.const 9))))))
      (then (return (i32.const 0))))
    (memory.fill (i32.add (local.get $R) (i32.const 12)) (i32.const 0) (i32.const 216))
    (memory.fill (i32.add (local.get $R) (i32.const 232)) (i32.const 0) (i32.const 24))
    (call $uc_stack_slot (i32.add (local.get $R) (i32.const 80)) (i32.const 0))
    (i32.store offset=16 (local.get $R) (i32.const 32))
    (i32.store offset=32 (local.get $R) (local.get $op))
    (i32.store offset=36 (local.get $R) (global.get $dfold_epoch))
    (call $uc_fin (local.get $R) (i32.const 24) (i32.add (local.get $a) (i32.const 1)))
    (global.set $uc_n_dfold (i32.add (global.get $uc_n_dfold) (i32.const 1)))
    (i32.const 1))
  (global $uc_n_dfold (mut i32) (i32.const 0))
  (func $uc_is_dfold (param $R i32) (result i32)
    (i32.and (i32.eq (call $uc_kind (local.get $R)) (i32.const 24))
             (i32.ne (i32.load offset=32 (local.get $R)) (i32.const 0))))

  ;; A stack slot operand: [esp + disp], 32 bits.
  (func $uc_stack_slot (param $o i32) (param $disp i32)
    (i32.store (local.get $o) (i32.const 2))
    (i32.store offset=4 (local.get $o) (i32.const 4))
    (i32.store offset=8 (local.get $o) (i32.const -1))
    (i32.store offset=12 (local.get $o) (i32.const 0))
    (i32.store offset=16 (local.get $o) (local.get $disp))
    (i32.store offset=20 (local.get $o) (i32.const 32)))

  ;; --uop-opt 0x200000: a call the region would cut (the nocall ladder, an
  ;; R2 context it cannot open -- recursion, depth, a full table) is kept as
  ;; the region's edge instead: an E8 becomes class 4 (EXITC to its constant
  ;; target), an FF /2 class 3 (ICHK + EXITI), neither with a successor in
  ;; the region. 0: left to be cut. Scan records are decoded afresh for each
  ;; form, so the class does not outlive this attempt.
  (func $uc_call_edge (param $R i32) (result i32)
    (if (i32.eqz (i32.and (global.get $uop_opt) (i32.const 0x200000))) (then (return (i32.const 0))))
    (if (global.get $uc_aggr) (then (return (i32.const 0))))
    (if (i32.eqz (i32.load offset=12 (local.get $R)))
      (then (if (i32.eq (call $uc_rd8 (i32.load (local.get $R))) (i32.const 0xE8))
              (then (i32.store offset=12 (local.get $R) (i32.const 4)) (return (i32.const 1))))
            (return (i32.const 0))))
    (if (i32.lt_u (i32.load offset=12 (local.get $R)) (i32.const 3))
      (then (if (call $uc_callx_site (i32.add (local.get $R) (i32.const 104)))
              (then (i32.store offset=12 (local.get $R) (i32.const 3))
                    (i32.store offset=24 (local.get $R) (i32.const 0))
                    (return (i32.const 1))))))
    (i32.const 0))

  ;; --uop-opt 0x200000: may this FF /2 be a class-3 call (no successor; 07d
  ;; ICHK + EXITI)? Not through ESP, not under --aggressive-stack (an elided
  ;; push would have to be spilled first), not a call [abs] whose slot holds
  ;; an API thunk now.
  (func $uc_callx_site (param $o i32) (result i32)
    (local $a i32) (local $t i32)
    (if (i32.eqz (i32.and (global.get $uop_opt) (i32.const 0x200000))) (then (return (i32.const 0))))
    (if (global.get $uc_aggr) (then (return (i32.const 0))))
    (if (i32.eq (i32.load (local.get $o)) (i32.const 1))
      (then (return (i32.ne (i32.load offset=4 (local.get $o)) (i32.const 4)))))
    (if (i32.or (i32.eq (i32.load offset=4 (local.get $o)) (i32.const 4))
                (i32.eq (i32.load offset=8 (local.get $o)) (i32.const 4)))
      (then (return (i32.const 0))))
    (if (i32.and (i32.lt_s (i32.load offset=4 (local.get $o)) (i32.const 0))
                 (i32.lt_s (i32.load offset=8 (local.get $o)) (i32.const 0)))
      (then
        (local.set $a (i32.load offset=16 (local.get $o)))
        (if (i32.eqz (call $guest_addr_mapped (local.get $a))) (then (return (i32.const 0))))
        (local.set $t (call $gl32 (local.get $a)))
        (if (i32.and (i32.ge_u (local.get $t) (global.get $thunk_guest_base))
                     (i32.lt_u (local.get $t) (global.get $thunk_guest_end)))
          (then (return (i32.const 0))))))
    (i32.const 1))

  ;; An FF /2 r/m's inline-cache class: 1 call reg / call [reg...] (with
  ;; --uop-icall), 2 call [abs] through an import slot (with --uop-iat), 0 left
  ;; to the threaded code (the flag is off, or ESP is involved: the push moves
  ;; it, and a call through a stack slot is not a vtable).
  ;; Under $uc_icall_force (the call-indirect retry) a [esp+disp] slot is
  ;; class 1 too: the guard reads it before the call's push, from the ESP
  ;; the program holds at the call, exactly where x86 reads it.
  (func $uc_icall_class (param $o i32) (result i32)
    (if (i32.eq (i32.load (local.get $o)) (i32.const 1))
      (then (return (select (i32.or (global.get $uc_icall) (global.get $uc_icall_force)) (i32.const 0)
                            (i32.ne (i32.load offset=4 (local.get $o)) (i32.const 4))))))
    (if (i32.or (i32.and (i32.eq (i32.load offset=4 (local.get $o)) (i32.const 4))
                         (i32.eqz (global.get $uc_icall_force)))
                (i32.eq (i32.load offset=8 (local.get $o)) (i32.const 4)))
      (then (return (i32.const 0))))
    (if (global.get $uc_icall_force)
      (then (if (i32.and (i32.lt_s (i32.load offset=4 (local.get $o)) (i32.const 0))
                         (i32.lt_s (i32.load offset=8 (local.get $o)) (i32.const 0)))
              (then (return (i32.const 2))))
            (return (i32.const 1))))
    (if (i32.and (i32.lt_s (i32.load offset=4 (local.get $o)) (i32.const 0))
                 (i32.lt_s (i32.load offset=8 (local.get $o)) (i32.const 0)))
      (then (return (select (i32.const 2) (i32.const 0) (global.get $uc_iat)))))
    (global.get $uc_icall))

  ;; The target an FF /2 would call now: the register, or the dword its slot
  ;; holds, from the registers the compile is running with. 0 when that is not
  ;; guest code the tier may follow -- an unmapped slot or target, or an
  ;; API/COM thunk (the thunk zone stays an exit, as for E8).
  (func $uc_icall_target (param $o i32) (result i32)
    (local $a i32) (local $t i32)
    (if (i32.eq (i32.load (local.get $o)) (i32.const 1))
      (then (local.set $t (i32.load (i32.add (global.get $reg_base)
                                             (i32.shl (i32.load offset=4 (local.get $o)) (i32.const 2))))))
      (else
        (local.set $a (i32.load offset=16 (local.get $o)))
        (if (i32.ge_s (i32.load offset=4 (local.get $o)) (i32.const 0))
          (then (local.set $a (i32.add (local.get $a)
                  (i32.load (i32.add (global.get $reg_base) (i32.shl (i32.load offset=4 (local.get $o)) (i32.const 2))))))))
        (if (i32.ge_s (i32.load offset=8 (local.get $o)) (i32.const 0))
          (then (local.set $a (i32.add (local.get $a)
                  (i32.shl (i32.load (i32.add (global.get $reg_base) (i32.shl (i32.load offset=8 (local.get $o)) (i32.const 2))))
                           (i32.load offset=12 (local.get $o)))))))
        (if (i32.eqz (call $guest_addr_mapped (local.get $a))) (then (return (i32.const 0))))
        (local.set $t (call $gl32 (local.get $a)))))
    (if (i32.and (i32.ge_u (local.get $t) (global.get $thunk_guest_base))
                 (i32.lt_u (local.get $t) (global.get $thunk_guest_end)))
      (then (return (i32.const 0))))
    (if (i32.eqz (call $guest_addr_mapped (local.get $t))) (then (return (i32.const 0))))
    (local.get $t))

  ;; ---- per-instruction properties ----

  (func $uc_kind (param $R i32) (result i32) (i32.load offset=8 (local.get $R)))
  ;; A charged transfer: jcc, jmp, call, ret, table jump.
  (func $uc_is_branch (param $R i32) (result i32)
    (local $k i32)
    (local.set $k (call $uc_kind (local.get $R)))
    (i32.or (i32.or (i32.or (i32.eq (local.get $k) (i32.const 15)) (i32.eq (local.get $k) (i32.const 16)))
                    (i32.or (i32.eq (local.get $k) (i32.const 23)) (i32.eq (local.get $k) (i32.const 24))))
            (i32.eq (local.get $k) (i32.const 28))))
  (func $uc_nsucc (param $R i32) (result i32)
    (local $k i32)
    (local.set $k (call $uc_kind (local.get $R)))
    (if (i32.eq (local.get $k) (i32.const 24)) (then (return (i32.load offset=240 (local.get $R)))))
    (if (i32.eq (local.get $k) (i32.const 28)) (then (return (i32.load offset=224 (local.get $R)))))
    ;; a class-3/4 call (0x200000) leaves the region: no successor in it
    (if (i32.and (i32.eq (local.get $k) (i32.const 23)) (i32.ge_u (i32.load offset=12 (local.get $R)) (i32.const 3)))
      (then (return (i32.const 0))))
    (select (i32.const 2) (i32.const 1) (i32.eq (local.get $k) (i32.const 15))))
  ;; jcc: next, target; jmp, call: target; ret: its candidate return
  ;; addresses (+24, +236); table jump: its distinct targets (+160, count
  ;; +224, $uc_jt_targets); anything else: next
  (func $uc_succ (param $R i32) (param $k i32) (result i32)
    (local $kd i32)
    (local.set $kd (call $uc_kind (local.get $R)))
    (if (i32.eq (local.get $kd) (i32.const 28))
      (then (return (i32.load offset=160 (i32.add (local.get $R) (i32.shl (local.get $k) (i32.const 2)))))))
    (if (i32.eq (local.get $kd) (i32.const 24))
      (then (return (i32.load (i32.add (local.get $R)
                                       (select (i32.const 24) (i32.const 236) (i32.eqz (local.get $k))))))))
    (if (i32.or (i32.eq (local.get $kd) (i32.const 16)) (i32.eq (local.get $kd) (i32.const 23)))
      (then (return (i32.load offset=24 (local.get $R)))))
    (if (i32.eqz (local.get $k)) (then (return (i32.load offset=4 (local.get $R)))))
    (i32.load offset=24 (local.get $R)))

  (func $uc_regbit (param $o i32) (result i32)
    (if (result i32) (i32.eq (i32.load (local.get $o)) (i32.const 1))
      (then (i32.shl (i32.const 1) (i32.load offset=4 (local.get $o))))
      (else (i32.const 0))))
  (func $uc_is_mem (param $o i32) (result i32)
    (i32.eq (i32.load (local.get $o)) (i32.const 2)))

  ;; Registers an instruction writes (a bitmask over 0-7).
  (func $uc_writes (param $R i32) (result i32)
    (local $k i32)
    (local.set $k (call $uc_kind (local.get $R)))
    (if (i32.eq (local.get $k) (i32.const 29)) (then (return (i32.const 192))))
    ;; pushad moves ESP; popad writes all eight (ESP by the release)
    (if (i32.eq (local.get $k) (i32.const 31))
      (then (return (select (i32.const 0xFF) (i32.const 16) (i32.load offset=12 (local.get $R))))))
    ;; rep movs: ECX ESI EDI; rep stos: ECX EDI
    (if (i32.eq (local.get $k) (i32.const 30))
      (then (return (select (i32.const 130) (i32.const 194) (i32.load offset=12 (local.get $R))))))
    (if (i32.eq (local.get $k) (i32.const 1))
      (then (return (select (i32.const 0) (call $uc_regbit (i32.add (local.get $R) (i32.const 56)))
                            (i32.eq (i32.load offset=12 (local.get $R)) (i32.const 7))))))
    (if (i32.or (i32.or (i32.or (i32.eq (local.get $k) (i32.const 5)) (i32.eq (local.get $k) (i32.const 17)))
                        (i32.or (i32.eq (local.get $k) (i32.const 6)) (i32.eq (local.get $k) (i32.const 2))))
                (i32.or (i32.or (i32.eq (local.get $k) (i32.const 3)) (i32.eq (local.get $k) (i32.const 13)))
                        (i32.or (i32.eq (local.get $k) (i32.const 12))
                                (i32.or (i32.or (i32.eq (local.get $k) (i32.const 11)) (i32.eq (local.get $k) (i32.const 18)))
                                        (i32.or (i32.eq (local.get $k) (i32.const 14))
                                                (i32.or (i32.eq (local.get $k) (i32.const 19))
                                                        (i32.eq (local.get $k) (i32.const 20))))))))
      (then (return (call $uc_regbit (i32.add (local.get $R) (i32.const 56))))))
    (if (i32.or (i32.or (i32.eq (local.get $k) (i32.const 36)) (i32.eq (local.get $k) (i32.const 37)))
                (i32.eq (local.get $k) (i32.const 38)))
      (then (return (call $uc_regbit (i32.add (local.get $R) (i32.const 56))))))
    (if (i32.eq (local.get $k) (i32.const 8))
      (then (return (i32.or (call $uc_regbit (i32.add (local.get $R) (i32.const 56)))
                            (call $uc_regbit (i32.add (local.get $R) (i32.const 80)))))))
    (if (i32.eq (local.get $k) (i32.const 10)) (then (return (i32.const 4))))
    (if (i32.eq (local.get $k) (i32.const 39))
      (then (return (select (i32.const 5) (i32.const 1) (i32.load offset=12 (local.get $R))))))
    (if (i32.eq (local.get $k) (i32.const 9)) (then (return (i32.const 1))))
    ;; leave: ESP and EBP
    (if (i32.eq (local.get $k) (i32.const 33)) (then (return (i32.const 48))))
    ;; x87: FNSTSW AX (DF E0) is the one form that writes a general register
    (if (i32.eq (local.get $k) (i32.const 32))
      (then (return (i32.and (i32.eqz (i32.load offset=28 (local.get $R)))
                             (i32.eq (i32.load offset=12 (local.get $R)) (i32.const 0x740))))))
    ;; MMX: only movd r32,mm names a general register as its destination;
    ;; SSE: the r32 conversions, movd r32,xmm and the movmsk forms
    (if (i32.or (i32.eq (local.get $k) (i32.const 27)) (i32.eq (local.get $k) (i32.const 34)))
      (then (return (call $uc_regbit (i32.add (local.get $R) (i32.const 56))))))
    (if (i32.or (i32.eq (local.get $k) (i32.const 25)) (i32.eq (local.get $k) (i32.const 26)))
      (then (return (i32.const 5))))
    ;; push, call, ret move ESP; pop also writes its register
    (if (i32.eq (local.get $k) (i32.const 22))
      (then (return (i32.or (i32.const 16) (call $uc_regbit (i32.add (local.get $R) (i32.const 56)))))))
    ;; a Delphi helper and its RET (07d DFOLD) leave EAX ECX EDX as its body does
    (if (call $uc_is_dfold (local.get $R)) (then (return (i32.const 23))))
    (if (i32.or (i32.eq (local.get $k) (i32.const 21))
                (i32.or (i32.eq (local.get $k) (i32.const 23)) (i32.eq (local.get $k) (i32.const 24))))
      (then (return (i32.const 16))))
    (i32.const 0))

  (func $uc_touches_mem (param $R i32) (result i32)
    (local $k i32) (local $a i32) (local $b i32) (local $c i32)
    (local.set $k (call $uc_kind (local.get $R)))
    (if (i32.or (i32.eq (local.get $k) (i32.const 29)) (i32.eq (local.get $k) (i32.const 30)))
      (then (return (i32.const 1))))
    (local.set $a (call $uc_is_mem (i32.add (local.get $R) (i32.const 56))))
    (local.set $b (call $uc_is_mem (i32.add (local.get $R) (i32.const 80))))
    (local.set $c (call $uc_is_mem (i32.add (local.get $R) (i32.const 104))))
    (if (i32.or (i32.eq (local.get $k) (i32.const 1)) (i32.eq (local.get $k) (i32.const 5)))
      (then (return (i32.or (local.get $a) (local.get $b)))))
    (if (i32.eq (local.get $k) (i32.const 4)) (then (return (local.get $a))))
    (if (i32.eq (local.get $k) (i32.const 17)) (then (return (local.get $b))))
    ;; xchg: register forms touch none; --uop-opt 0x008's memory form does
    (if (i32.eq (local.get $k) (i32.const 8)) (then (return (i32.or (local.get $a) (local.get $b)))))
    ;; --uop-opt 0x010 SAHF reads the whole incoming record (it keeps OF):
    ;; a consumer, like a shift by CL
    (if (i32.eq (local.get $k) (i32.const 35)) (then (return (i32.const 1))))
    ;; --uop-opt2 0x80 LAHF reads SF ZF AF PF CF from the globals
    (if (i32.and (i32.eq (local.get $k) (i32.const 39)) (i32.eqz (i32.load offset=12 (local.get $R))))
      (then (return (i32.const 1))))
    (if (i32.or (i32.eq (local.get $k) (i32.const 27)) (i32.eq (local.get $k) (i32.const 34)))
      (then (return (i32.or (local.get $a) (local.get $b)))))
    (if (i32.eq (local.get $k) (i32.const 32)) (then (return (local.get $a))))
    (if (i32.eq (local.get $k) (i32.const 33)) (then (return (i32.const 1))))
    (if (i32.or (i32.or (i32.eq (local.get $k) (i32.const 2)) (i32.eq (local.get $k) (i32.const 3)))
                (i32.or (i32.eq (local.get $k) (i32.const 13))
                        (i32.or (i32.eq (local.get $k) (i32.const 12)) (i32.eq (local.get $k) (i32.const 11)))))
      (then (return (local.get $a))))
    (if (i32.eq (local.get $k) (i32.const 14)) (then (return (i32.or (local.get $b) (local.get $c)))))
    ;; a shift by CL reads the flags it may keep (count 0), setcc and sbb read
    ;; them outright: for $uc_liveness each is a consumer, like an exit
    (if (i32.or (i32.eq (local.get $k) (i32.const 18))
                (i32.or (i32.eq (local.get $k) (i32.const 19)) (i32.eq (local.get $k) (i32.const 20))))
      (then (return (i32.const 1))))
    (if (i32.or (i32.and (i32.ge_u (local.get $k) (i32.const 21)) (i32.le_u (local.get $k) (i32.const 24)))
                (i32.eq (local.get $k) (i32.const 31)))
      (then (return (i32.const 1))))
    ;; a table jump loads its entry and exits on any it did not expect
    (if (i32.eq (local.get $k) (i32.const 28)) (then (return (i32.const 1))))
    ;; mul/div: a memory operand, and (div) an exit -- a consumer either way
    (if (i32.or (i32.eq (local.get $k) (i32.const 25)) (i32.eq (local.get $k) (i32.const 26)))
      (then (return (i32.const 1))))
    (i32.const 0))

  ;; 2 sets every flag, 1 all but CF (inc/dec), 0 none, 3 leaves the flags
  ;; in the globals (a shift by CL: a count of 0 keeps the ones it had, so
  ;; its lowering writes the record either way and the state becomes 'G';
  ;; sbb likewise, whose record's CF fix-up has no recipe).
  (func $uc_flag_class (param $R i32) (result i32)
    (local $k i32)
    (local.set $k (call $uc_kind (local.get $R)))
    ;; 07d DFOLD: the incoming record goes to the globals first, then the
    ;; helper writes whatever its body would
    (if (call $uc_is_dfold (local.get $R)) (then (return (i32.const 3))))
    (if (i32.or (i32.or (i32.or (i32.eq (local.get $k) (i32.const 18)) (i32.eq (local.get $k) (i32.const 20)))
                        (i32.or (i32.eq (local.get $k) (i32.const 25)) (i32.eq (local.get $k) (i32.const 35))))
                (i32.or (i32.eq (local.get $k) (i32.const 37)) (i32.eq (local.get $k) (i32.const 38))))
      (then (return (i32.const 3))))
    (if (i32.and (i32.eq (local.get $k) (i32.const 39)) (i32.eqz (i32.load offset=12 (local.get $R))))
      (then (return (i32.const 3))))
    ;; (U)COMISS / (U)COMISD write the whole record into the globals
    (if (i32.eq (local.get $k) (i32.const 34))
      (then (return (select (i32.const 3) (i32.const 0)
                            (i32.ne (i32.and (i32.load offset=36 (local.get $R)) (i32.const 0x100)) (i32.const 0))))))
    (if (i32.or (i32.or (i32.eq (local.get $k) (i32.const 1)) (i32.eq (local.get $k) (i32.const 4)))
                (i32.or (i32.eq (local.get $k) (i32.const 13))
                        (i32.or (i32.eq (local.get $k) (i32.const 11))
                                (i32.eq (local.get $k) (i32.const 14)))))
      (then (return (i32.const 2))))
    (if (i32.or (i32.eq (local.get $k) (i32.const 2)) (i32.eq (local.get $k) (i32.const 3)))
      (then (return (i32.const 1))))
    (i32.const 0))

  ;; The state register after instruction R.
  (func $uc_step (param $R i32)
    (local $fc i32) (local $w i32)
    (local.set $fc (call $uc_flag_class (local.get $R)))
    (local.set $w (call $uc_writes (local.get $R)))
    (if (i32.eq (local.get $fc) (i32.const 3))
      (then
        (global.set $uc_sm (select (global.get $UC_D) (global.get $UC_G) (call $uc_rec_skip (local.get $R))))
        (global.set $uc_smd (i32.const 0))
        (global.set $uc_sc (global.get $uc_sm)) (global.set $uc_scd (i32.const 0))
        (return)))
    (if (i32.eq (local.get $fc) (i32.const 2))
      (then
        (global.set $uc_sm (call $uc_pid (local.get $R))) (global.set $uc_smd (i32.const 0))
        (global.set $uc_sc (call $uc_pid (local.get $R))) (global.set $uc_scd (i32.const 0))
        (return)))
    (if (i32.eq (local.get $fc) (i32.const 1))
      (then
        (global.set $uc_sm (call $uc_pid (local.get $R))) (global.set $uc_smd (i32.const 0))
        (global.set $uc_scd (i32.or (global.get $uc_scd) (local.get $w)))
        (return)))
    (global.set $uc_smd (i32.or (global.get $uc_smd) (local.get $w)))
    (global.set $uc_scd (i32.or (global.get $uc_scd) (local.get $w))))

  (func $uc_state_load (param $p i32)
    (global.set $uc_sm (i32.load (local.get $p)))
    (global.set $uc_smd (i32.load offset=4 (local.get $p)))
    (global.set $uc_sc (i32.load offset=8 (local.get $p)))
    (global.set $uc_scd (i32.load offset=12 (local.get $p))))
  (func $uc_state_store (param $p i32)
    (i32.store (local.get $p) (global.get $uc_sm))
    (i32.store offset=4 (local.get $p) (global.get $uc_smd))
    (i32.store offset=8 (local.get $p) (global.get $uc_sc))
    (i32.store offset=12 (local.get $p) (global.get $uc_scd)))

  ;; ---- refs: where a producer's operand or result lives ----
  ;; +0 kind (0 reg, 1 temp, 2 imm) +4 reg | owner address | imm  +8 temp tag
  ;; +12 part  +16 zx (the width a temp was zero-extended from, or 0)
  ;; Temp tags: 1 a 2 b 3 s 4 x 5 y 6 r 7 pb 8 cfv 9 ofv 10 snap:A 11 snap:B
  ;;   12 snap:R 13 scratch

  (func $uc_ref_set (param $d i32) (param $kind i32) (param $a i32) (param $tag i32) (param $part i32) (param $zx i32)
    (i32.store (local.get $d) (local.get $kind))
    (i32.store offset=4 (local.get $d) (local.get $a))
    (i32.store offset=8 (local.get $d) (local.get $tag))
    (i32.store offset=12 (local.get $d) (local.get $part))
    (i32.store offset=16 (local.get $d) (local.get $zx)))

  (func $uc_ref_new (param $kind i32) (param $a i32) (param $tag i32) (param $part i32) (param $zx i32) (result i32)
    (local $d i32)
    (if (i32.ge_u (global.get $uc_rsp) (i32.const 96))
      (then (call $uc_fail (i32.const 26)) (global.set $uc_rsp (i32.const 0))))
    (local.set $d (i32.add (i32.add (global.get $UC_MISC) (i32.const 0x100))
                           (i32.mul (global.get $uc_rsp) (i32.const 20))))
    (global.set $uc_rsp (i32.add (global.get $uc_rsp) (i32.const 1)))
    (call $uc_ref_set (local.get $d) (local.get $kind) (local.get $a) (local.get $tag)
                      (local.get $part) (local.get $zx))
    (local.get $d))

  ;; readRef: operand o of instruction R, as its recipe names it.
  (func $uc_read_ref (param $d i32) (param $R i32) (param $o i32) (param $tag i32)
    (if (i32.eq (i32.load (local.get $o)) (i32.const 3))
      (then (call $uc_ref_set (local.get $d) (i32.const 2) (i32.load offset=16 (local.get $o))
                              (i32.const 0) (i32.const 0) (i32.const 0)) (return)))
    (if (i32.eq (i32.load (local.get $o)) (i32.const 1))
      (then (call $uc_ref_set (local.get $d) (i32.const 0) (i32.load offset=4 (local.get $o))
                              (i32.const 0) (i32.load offset=8 (local.get $o)) (i32.const 0)) (return)))
    (call $uc_ref_set (local.get $d) (i32.const 1) (call $uc_pid (local.get $R)) (local.get $tag)
                      (i32.const 0) (i32.load offset=20 (local.get $o))))

  ;; recipeFor: what a flag consumer needs from producer R, and where each
  ;; piece lives after R ran. Pure in R, so a consumer laid out before its
  ;; producer (a loop header fed by the latch) can name it; the emitter
  ;; writes exactly these locations.
  ;; Recipe kinds: 0 none 1 test 2 cmp 3 add 4 sub 5 logic 6 inc 7 dec 8 neg
  ;;   9 shift 10 imul
  (func $uc_recipe (param $R i32)
    (local $a i32) (local $k i32) (local $O0 i32) (local $r32 i32) (local $op i32)
    (local.set $a (call $uc_pid (local.get $R)))
    (local.set $k (call $uc_kind (local.get $R)))
    (local.set $O0 (i32.add (local.get $R) (i32.const 56)))
    (i32.store offset=128 (local.get $R) (i32.const 0))
    (i32.store offset=132 (local.get $R) (i32.load offset=16 (local.get $R)))
    (if (i32.eq (local.get $k) (i32.const 4))
      (then
        (i32.store offset=128 (local.get $R) (i32.const 1))
        (call $uc_read_ref (i32.add (local.get $R) (i32.const 136)) (local.get $R) (local.get $O0) (i32.const 1))
        (call $uc_read_ref (i32.add (local.get $R) (i32.const 156)) (local.get $R)
                           (i32.add (local.get $R) (i32.const 80)) (i32.const 2))
        (return)))
    (if (i32.eq (local.get $k) (i32.const 1))
      (then
        (call $uc_read_ref (i32.add (local.get $R) (i32.const 136)) (local.get $R) (local.get $O0) (i32.const 1))
        (call $uc_read_ref (i32.add (local.get $R) (i32.const 156)) (local.get $R)
                           (i32.add (local.get $R) (i32.const 80)) (i32.const 2))
        (local.set $op (i32.load offset=12 (local.get $R)))
        (if (i32.eq (local.get $op) (i32.const 7))
          (then (i32.store offset=128 (local.get $R) (i32.const 2)) (return)))
        (if (i32.and (i32.and (i32.eqz (i32.load offset=156 (local.get $R)))
                              (i32.eq (i32.load (local.get $O0)) (i32.const 1)))
                     (i32.eq (i32.load offset=160 (local.get $R)) (i32.load offset=4 (local.get $O0))))
          (then (call $uc_ref_set (i32.add (local.get $R) (i32.const 156)) (i32.const 1) (local.get $a)
                                  (i32.const 7) (i32.load offset=168 (local.get $R)) (i32.const 0))))
        (local.set $r32 (i32.and (i32.and (i32.eq (i32.load (local.get $O0)) (i32.const 1))
                                          (i32.eqz (i32.load offset=8 (local.get $O0))))
                                 (i32.eq (i32.load offset=16 (local.get $R)) (i32.const 32))))
        (i32.store offset=128 (local.get $R)
          (select (i32.const 3) (select (i32.const 4) (i32.const 5) (i32.eq (local.get $op) (i32.const 5)))
                  (i32.eqz (local.get $op))))
        (if (local.get $r32)
          (then (call $uc_ref_set (i32.add (local.get $R) (i32.const 176)) (i32.const 0)
                                  (i32.load offset=4 (local.get $O0)) (i32.const 0) (i32.const 0) (i32.const 0)))
          (else (call $uc_ref_set (i32.add (local.get $R) (i32.const 176)) (i32.const 1) (local.get $a)
                                  (i32.const 6) (i32.const 0) (i32.const 0))))
        (return)))
    (if (i32.or (i32.eq (local.get $k) (i32.const 2)) (i32.eq (local.get $k) (i32.const 3)))
      (then
        (i32.store offset=128 (local.get $R) (select (i32.const 6) (i32.const 7) (i32.eq (local.get $k) (i32.const 2))))
        (if (i32.and (i32.eq (i32.load (local.get $O0)) (i32.const 1)) (i32.eqz (i32.load offset=8 (local.get $O0))))
          (then (call $uc_ref_set (i32.add (local.get $R) (i32.const 176)) (i32.const 0)
                                  (i32.load offset=4 (local.get $O0)) (i32.const 0) (i32.const 0) (i32.const 0)))
          (else (call $uc_ref_set (i32.add (local.get $R) (i32.const 176)) (i32.const 1) (local.get $a)
                                  (i32.const 6) (i32.const 0) (i32.const 0))))
        (return)))
    (if (i32.eq (local.get $k) (i32.const 13))
      (then
        (i32.store offset=128 (local.get $R) (i32.const 8))
        (call $uc_ref_set (i32.add (local.get $R) (i32.const 176)) (i32.const 1) (local.get $a)
                          (i32.const 6) (i32.const 0) (i32.const 0))
        (return)))
    (if (i32.eq (local.get $k) (i32.const 11))
      (then
        (i32.store offset=128 (local.get $R) (i32.const 9))
        (call $uc_ref_set (i32.add (local.get $R) (i32.const 176)) (i32.const 1) (local.get $a)
                          (i32.const 6) (i32.const 0) (i32.const 0))
        (return)))
    (if (i32.eq (local.get $k) (i32.const 14))
      (then
        (i32.store offset=128 (local.get $R) (i32.const 10))
        (i32.store offset=132 (local.get $R) (i32.const 32))
        (call $uc_ref_set (i32.add (local.get $R) (i32.const 176)) (i32.const 0)
                          (i32.load offset=4 (local.get $O0)) (i32.const 0) (i32.const 0) (i32.const 0))
        (return))))

  ;; ------------------------------------------------------- the region --

  (func $uc_insn_at (param $a i32) (result i32)
    (call $uc_hm_get (global.get $UC_HM_INSN) (i64.extend_i32_u (local.get $a))))
  ;; The loop's record for address a, or 0.
  (func $uc_in_loop (param $a i32) (result i32)
    (local $r i32)
    (local.set $r (call $uc_insn_at (local.get $a)))
    (if (i32.lt_s (local.get $r) (i32.const 0)) (then (return (i32.const 0))))
    (if (i32.eqz (i32.and (i32.load offset=40 (local.get $r)) (i32.const 1))) (then (return (i32.const 0))))
    (local.get $r))

  ;; ---- R2 (0x800) call contexts ----
  ;; A record is keyed (address, context): context 0 is the head's frame,
  ;; and every call the scan follows gets a context of its own (its
  ;; callee's clone), so a callee reached from two call sites is two sets of
  ;; records with their own F1 facts, and its RET has exactly one place to
  ;; go. Record +228 its context, +232 (a call) its callee's. With the bit
  ;; clear every context is 0 and every key is the address, as before.
  (func $uc_key (param $a i32) (param $c i32) (result i64)
    (i64.or (i64.extend_i32_u (local.get $a)) (i64.shl (i64.extend_i32_u (local.get $c)) (i64.const 32))))
  (func $uc_ctx (param $R i32) (result i32) (i32.load offset=228 (local.get $R)))
  (func $uc_insn_atc (param $a i32) (param $c i32) (result i32)
    (call $uc_hm_get (global.get $UC_HM_INSN) (call $uc_key (local.get $a) (local.get $c))))
  (func $uc_in_loopc (param $a i32) (param $c i32) (result i32)
    (local $r i32)
    (local.set $r (call $uc_insn_atc (local.get $a) (local.get $c)))
    (if (i32.lt_s (local.get $r) (i32.const 0)) (then (return (i32.const 0))))
    (if (i32.eqz (i32.and (i32.load offset=40 (local.get $r)) (i32.const 1))) (then (return (i32.const 0))))
    (local.get $r))
  ;; the context successor k of R runs in: a call's callee clone, a cloned
  ;; RET's caller, otherwise R's own
  (func $uc_sctx (param $R i32) (param $k i32) (result i32)
    (local $kd i32) (local $c i32)
    (if (i32.eqz (global.get $uc_r2)) (then (return (i32.const 0))))
    (local.set $kd (call $uc_kind (local.get $R)))
    (local.set $c (call $uc_ctx (local.get $R)))
    (if (i32.eq (local.get $kd) (i32.const 23)) (then (return (i32.load offset=232 (local.get $R)))))
    (if (i32.and (i32.eq (local.get $kd) (i32.const 24)) (i32.ne (local.get $c) (i32.const 0)))
      (then (return (i32.load (i32.add (global.get $UC_CTX) (i32.shl (local.get $c) (i32.const 4)))))))
    (local.get $c))
  ;; A new context for a call in context c to target t returning to ra, or
  ;; -1: the table is full, the chain is $UC_R2_DEPTH deep, or t is already
  ;; a callee on it.
  (func $uc_r2_open (param $c i32) (param $t i32) (param $ra i32) (result i32)
    (local $n i32) (local $p i32) (local $E i32)
    (if (i32.ge_u (global.get $uc_nctx) (global.get $UC_MAX_CTX)) (then (return (i32.const -1))))
    (local.set $E (i32.add (global.get $UC_CTX) (i32.shl (local.get $c) (i32.const 4))))
    (if (i32.ge_u (i32.load offset=8 (local.get $E)) (global.get $UC_R2_DEPTH)) (then (return (i32.const -1))))
    (local.set $p (local.get $c))
    (block $d (loop $l
      (br_if $d (i32.eqz (local.get $p)))
      (if (i32.eq (i32.load offset=12 (i32.add (global.get $UC_CTX) (i32.shl (local.get $p) (i32.const 4)))) (local.get $t))
        (then (return (i32.const -1))))
      (local.set $p (i32.load (i32.add (global.get $UC_CTX) (i32.shl (local.get $p) (i32.const 4)))))
      (br $l)))
    (if (i32.eq (local.get $t) (global.get $uc_r2_head)) (then (return (i32.const -1))))
    (local.set $n (global.get $uc_nctx))
    (global.set $uc_nctx (i32.add (local.get $n) (i32.const 1)))
    (local.set $p (i32.add (global.get $UC_CTX) (i32.shl (local.get $n) (i32.const 4))))
    (i32.store (local.get $p) (local.get $c))
    (i32.store offset=4 (local.get $p) (local.get $ra))
    (i32.store offset=8 (local.get $p) (i32.add (i32.load offset=8 (local.get $E)) (i32.const 1)))
    (i32.store offset=12 (local.get $p) (local.get $t))
    (local.get $n))
  ;; --uop-r2-window LO:HI: only the LO..HI-1th program that keeps contexts
  ;; (in compile order) keeps them -- a bisection knob.
  (global $uc_r2_seq (mut i32) (i32.const 0))
  (global $uc_r2_lo (mut i32) (i32.const 0))
  (global $uc_r2_hi (mut i32) (i32.const -1))
  (func (export "set_uop_r2_window") (param $lo i32) (param $hi i32)
    (global.set $uc_r2_lo (local.get $lo)) (global.set $uc_r2_hi (local.get $hi))
    (global.set $uc_r2_seq (i32.const 0))
    (call $uop_flush))
  (func $uc_r2_window (result i32)
    (local $n i32)
    (if (i32.eqz (call $uc_r2_shared)) (then (return (i32.const 0))))
    (local.set $n (global.get $uc_r2_seq))
    (global.set $uc_r2_seq (i32.add (local.get $n) (i32.const 1)))
    (if (i32.and (i32.ge_u (local.get $n) (global.get $uc_r2_lo)) (i32.lt_u (local.get $n) (global.get $uc_r2_hi)))
      (then (global.set $uc_r2_last (global.get $uc_r2_head)) (return (i32.const 1))))
    (i32.const 0))
  (global $uc_r2_last (mut i32) (i32.const 0))
  (func (export "uop_r2_last_head") (result i32) (global.get $uc_r2_last))
  ;; whether two contexts have the same callee (two call sites)
  (func $uc_r2_shared (result i32)
    (local $i i32) (local $j i32) (local $t i32)
    (local.set $i (i32.const 1))
    (block $d (loop $l
      (br_if $d (i32.ge_u (local.get $i) (global.get $uc_nctx)))
      (local.set $t (i32.load offset=12 (i32.add (global.get $UC_CTX) (i32.shl (local.get $i) (i32.const 4)))))
      (local.set $j (i32.add (local.get $i) (i32.const 1)))
      (block $d2 (loop $l2
        (br_if $d2 (i32.ge_u (local.get $j) (global.get $uc_nctx)))
        (if (i32.eq (i32.load offset=12 (i32.add (global.get $UC_CTX) (i32.shl (local.get $j) (i32.const 4)))) (local.get $t))
          (then (return (i32.const 1))))
        (local.set $j (i32.add (local.get $j) (i32.const 1)))
        (br $l2)))
      (local.set $i (i32.add (local.get $i) (i32.const 1)))
      (br $l)))
    (i32.const 0))
  ;; successor k's record, if it is in the loop
  (func $uc_succ_rec (param $R i32) (param $k i32) (result i32)
    (call $uc_in_loopc (call $uc_succ (local.get $R) (local.get $k)) (call $uc_sctx (local.get $R) (local.get $k))))
  ;; A flag producer's name in the flow states (m, c): its address, or for
  ;; a record in a callee clone 0xFFF00000 | its index, so a consumer always
  ;; names the clone that ran ($uc_prod_rec reads it back).
  (func $uc_pid (param $R i32) (result i32)
    (if (result i32) (i32.load offset=228 (local.get $R))
      (then (i32.or (i32.const 0xFFF00000) (i32.shr_u (i32.sub (local.get $R) (global.get $UC_INSN)) (i32.const 8))))
      (else (i32.load (local.get $R)))))
  (func $uc_prod_rec (param $p i32) (result i32)
    (if (i32.and (i32.ne (global.get $uc_r2) (i32.const 0))
                 (i32.eq (i32.and (local.get $p) (i32.const 0xFFF00000)) (i32.const 0xFFF00000)))
      (then (return (i32.add (global.get $UC_INSN) (i32.shl (i32.and (local.get $p) (i32.const 0xFFFFF)) (i32.const 8))))))
    (call $uc_insn_at (local.get $p)))
  (func $uc_flag (param $R i32) (param $bit i32) (result i32)
    (i32.ne (i32.and (i32.load offset=40 (local.get $R)) (local.get $bit)) (i32.const 0)))
  (func $uc_set_flag (param $R i32) (param $bit i32)
    (i32.store offset=40 (local.get $R) (i32.or (i32.load offset=40 (local.get $R)) (local.get $bit))))

  (func $uc_within (param $a i32) (param $b i32) (result i32)
    (local $d i64)
    (local.set $d (i64.sub (i64.extend_i32_u (local.get $a)) (i64.extend_i32_u (local.get $b))))
    (i64.lt_s (select (local.get $d) (i64.sub (i64.const 0) (local.get $d)) (i64.ge_s (local.get $d) (i64.const 0)))
              (i64.extend_i32_u (global.get $uc_span))))
  ;; Within SPAN of the head, or of a callee the scan has met ($UC_CALLT:
  ;; count, then up to 16 call targets).
  (func $uc_near (param $head i32) (param $s i32) (result i32)
    (local $i i32)
    (if (call $uc_within (local.get $s) (local.get $head)) (then (return (i32.const 1))))
    (block $d (loop $l
      (br_if $d (i32.ge_u (local.get $i) (i32.load (global.get $UC_CALLT))))
      (if (call $uc_within (local.get $s)
                           (i32.load (i32.add (global.get $UC_CALLT) (i32.shl (i32.add (local.get $i) (i32.const 1)) (i32.const 2)))))
        (then (return (i32.const 1))))
      (local.set $i (i32.add (local.get $i) (i32.const 1)))
      (br $l)))
    (i32.const 0))

  ;; Where each ret may return to. From every call's target, walk the callee
  ;; (an inner call falls through to its return address) and give each ret
  ;; reached that call's return address as a candidate. The program checks
  ;; the address the ret actually pops against its candidates and deopts on
  ;; any other, so this is a guess about the common path, never a premise.
  ;; A ret with no candidate, or more than two, stays with the threaded code.
  ;; Candidates: +24, +236, count +240; walk stamp +244. The walk's stack is
  ;; $UC_BLK, unused until $uc_build_blocks.
  (func $uc_ret_targets
    (local $i i32) (local $C i32) (local $ra i32) (local $sp i32) (local $a i32)
    (local $R i32) (local $k i32) (local $n i32) (local $stamp i32)
    ;; R2: every followed call has its own clone, whose RET the scan gave
    ;; its one return address; a RET in the head's frame has none
    (if (global.get $uc_r2) (then (local.set $i (global.get $uc_ninsn))))
    (block $cd (loop $cl
      (br_if $cd (i32.ge_u (local.get $i) (global.get $uc_ninsn)))
      (local.set $C (i32.add (global.get $UC_INSN) (i32.shl (local.get $i) (i32.const 8))))
      (local.set $i (i32.add (local.get $i) (i32.const 1)))
      (br_if $cl (i32.ne (call $uc_kind (local.get $C)) (i32.const 23)))
      ;; a chaining edge (0x200000 class 3/4): its callee is not the region's
      (br_if $cl (i32.ge_u (i32.load offset=12 (local.get $C)) (i32.const 3)))
      (local.set $stamp (local.get $i))
      (local.set $ra (i32.load offset=4 (local.get $C)))
      (i32.store (global.get $UC_BLK) (i32.load offset=24 (local.get $C)))
      (local.set $sp (i32.const 1))
      (block $wd (loop $wl
        (br_if $wd (i32.eqz (local.get $sp)))
        (local.set $sp (i32.sub (local.get $sp) (i32.const 1)))
        (local.set $a (i32.load (i32.add (global.get $UC_BLK) (i32.shl (local.get $sp) (i32.const 2)))))
        (local.set $R (call $uc_insn_at (local.get $a)))
        (br_if $wl (i32.lt_s (local.get $R) (i32.const 0)))
        (br_if $wl (i32.eq (i32.load offset=244 (local.get $R)) (local.get $stamp)))
        (i32.store offset=244 (local.get $R) (local.get $stamp))
        (local.set $k (call $uc_kind (local.get $R)))
        (br_if $wl (i32.eqz (local.get $k)))
        (if (i32.eq (local.get $k) (i32.const 24))
          (then
            (local.set $n (i32.load offset=240 (local.get $R)))
            (if (i32.eqz (local.get $n))
              (then (i32.store offset=24 (local.get $R) (local.get $ra))
                    (i32.store offset=240 (local.get $R) (i32.const 1))))
            (if (i32.and (i32.eq (local.get $n) (i32.const 1))
                         (i32.ne (i32.load offset=24 (local.get $R)) (local.get $ra)))
              (then (i32.store offset=236 (local.get $R) (local.get $ra))
                    (i32.store offset=240 (local.get $R) (i32.const 2))))
            (if (i32.and (i32.eq (local.get $n) (i32.const 2))
                         (i32.and (i32.ne (i32.load offset=24 (local.get $R)) (local.get $ra))
                                  (i32.ne (i32.load offset=236 (local.get $R)) (local.get $ra))))
              (then (i32.store offset=240 (local.get $R) (i32.const 3))))
            (br $wl)))
        (if (i32.gt_u (local.get $sp) (i32.const 0x1B00)) (then (br $wd)))
        (if (i32.eq (local.get $k) (i32.const 28))
          (then
            (local.set $n (i32.const 0))
            (block $jd (loop $jl
              (br_if $jd (i32.ge_u (local.get $n) (call $uc_nsucc (local.get $R))))
              (i32.store (i32.add (global.get $UC_BLK) (i32.shl (local.get $sp) (i32.const 2)))
                         (call $uc_succ (local.get $R) (local.get $n)))
              (local.set $sp (i32.add (local.get $sp) (i32.const 1)))
              (local.set $n (i32.add (local.get $n) (i32.const 1)))
              (br $jl)))
            (br $wl)))
        (if (i32.or (i32.eq (local.get $k) (i32.const 15)) (i32.eq (local.get $k) (i32.const 16)))
          (then (i32.store (i32.add (global.get $UC_BLK) (i32.shl (local.get $sp) (i32.const 2))) (i32.load offset=24 (local.get $R)))
                (local.set $sp (i32.add (local.get $sp) (i32.const 1)))))
        (if (i32.ne (local.get $k) (i32.const 16))
          (then (i32.store (i32.add (global.get $UC_BLK) (i32.shl (local.get $sp) (i32.const 2))) (i32.load offset=4 (local.get $R)))
                (local.set $sp (i32.add (local.get $sp) (i32.const 1)))))
        (br $wl)))
      (br $cl)))
    (local.set $i (i32.const 0))
    (block $rd (loop $rl
      (br_if $rd (i32.ge_u (local.get $i) (global.get $uc_ninsn)))
      (local.set $R (i32.add (global.get $UC_INSN) (i32.shl (local.get $i) (i32.const 8))))
      ;; --uop-opt 0x002: a RET whose return address no call in the region
      ;; names (or more than two name) stays with no successors;
      ;; $uc_emit_ret lowers it as an exit at the RET itself, which the
      ;; threaded RET then executes -- no stack assumption is made.
      (if (i32.and (i32.eq (call $uc_kind (local.get $R)) (i32.const 24))
                   (call $uc_retx_ok))
        (then (if (i32.gt_u (i32.load offset=240 (local.get $R)) (i32.const 2))
                (then (i32.store offset=240 (local.get $R) (i32.const 0))))))
      (if (i32.and (i32.eq (call $uc_kind (local.get $R)) (i32.const 24))
                   (i32.eqz (call $uc_retx_ok)))
        (then (if (i32.or (i32.eqz (i32.load offset=240 (local.get $R)))
                          (i32.gt_u (i32.load offset=240 (local.get $R)) (i32.const 2)))
                (then (call $uc_unsup (local.get $R))))))
      (local.set $i (i32.add (local.get $i) (i32.const 1)))
      (br $rl))))

  ;; The decoded record that runs straight into a, or 0: a record whose next
  ;; is a and that does not transfer unconditionally.
  (func $uc_jt_prev (param $a i32) (result i32)
    (local $i i32) (local $R i32) (local $k i32)
    (block $d (loop $l
      (br_if $d (i32.ge_u (local.get $i) (global.get $uc_ninsn)))
      (local.set $R (i32.add (global.get $UC_INSN) (i32.shl (local.get $i) (i32.const 8))))
      (local.set $i (i32.add (local.get $i) (i32.const 1)))
      (local.set $k (call $uc_kind (local.get $R)))
      (br_if $l (i32.ne (i32.load offset=4 (local.get $R)) (local.get $a)))
      (br_if $l (i32.or (i32.or (i32.eqz (local.get $k)) (i32.eq (local.get $k) (i32.const 16)))
                        (i32.ge_u (local.get $k) (i32.const 23))))
      (return (local.get $R))))
    (i32.const 0))

  ;; A table jump's targets (kind 28, 0xFF /4 [disp + r*4]). The table's
  ;; length comes from the bound check the compiler put in front of it,
  ;;   cmp r, N-1 ; ja default ; [movzx r, byte [r' + btab]] ; jmp [tbl + r*4]
  ;; walking back over instructions that write neither the flags nor the
  ;; index; with the byte-table form the dword table's length is the largest
  ;; byte in btab[0..N-1], plus one. The targets are what the table holds NOW:
  ;; the program re-checks the entry it loads against this snapshot and exits
  ;; on any other value or any index past the length, so this is a guess about
  ;; the common path, never a premise (like $uc_ret_targets).
  ;; +140 table length (at most 16), +160 distinct targets, count +224.
  ;; No bound found, or too many entries: unsup, the threaded op keeps it.
  (func $uc_jt_targets (param $R i32)
    (local $idx i32) (local $a i32) (local $P i32) (local $k i32) (local $steps i32)
    (local $ja i32) (local $btab i32) (local $n i32) (local $j i32) (local $t i32)
    (local $m i32) (local $tbl i32) (local $nt i32)
    (local.set $idx (i32.load offset=64 (local.get $R)))
    (local.set $a (i32.load (local.get $R)))
    (local.set $btab (i32.const -1))
    (block $fail
      (block $found
        (loop $l
          (br_if $fail (i32.ge_u (local.get $steps) (i32.const 8)))
          (local.set $steps (i32.add (local.get $steps) (i32.const 1)))
          (local.set $P (call $uc_jt_prev (local.get $a)))
          (br_if $fail (i32.eqz (local.get $P)))
          (local.set $a (i32.load (local.get $P)))
          (local.set $k (call $uc_kind (local.get $P)))
          ;; ja default: from here back, the flags must survive to it
          (if (i32.and (i32.eqz (local.get $ja)) (i32.eq (local.get $k) (i32.const 15)))
            (then (br_if $fail (i32.ne (i32.load offset=20 (local.get $P)) (i32.const 7)))
                  (local.set $ja (i32.const 1))
                  (br $l)))
          ;; the byte table, between the ja and the jump: movzx idx, byte [..]
          ;; or MSVC's xor idx, idx / mov idx8, byte [..]. (The xor is only
          ;; what makes the table's bound right; the program checks the index
          ;; it actually has against n either way.)
          (if (i32.and (i32.eqz (local.get $ja))
                       (i32.or
                         (i32.and (i32.eq (local.get $k) (i32.const 17))
                                  (i32.and (i32.eq (i32.load offset=32 (local.get $P)) (i32.const 8))
                                           (i32.eqz (i32.load offset=36 (local.get $P)))))
                         (i32.and (i32.and (i32.eq (local.get $k) (i32.const 5))
                                           (i32.eq (i32.load offset=16 (local.get $P)) (i32.const 8)))
                                  (i32.and (i32.eq (i32.load offset=64 (local.get $P)) (i32.const 2))
                                           (i32.eq (i32.load offset=80 (local.get $P)) (i32.const 2))))))
            (then
              (if (i32.eq (call $uc_writes (local.get $P)) (i32.shl (i32.const 1) (local.get $idx)))
                (then
                  (br_if $fail (i32.ge_s (local.get $btab) (i32.const 0)))
                  (br_if $fail (i32.and (i32.eq (local.get $k) (i32.const 17))
                                        (i32.ne (i32.load offset=16 (local.get $P)) (i32.const 32))))
                  ;; [r' + btab] or [btab + r'*1]
                  (if (i32.and (i32.ge_s (i32.load offset=84 (local.get $P)) (i32.const 0))
                               (i32.lt_s (i32.load offset=88 (local.get $P)) (i32.const 0)))
                    (then (local.set $idx (i32.load offset=84 (local.get $P))))
                    (else
                      (br_if $fail (i32.or (i32.ge_s (i32.load offset=84 (local.get $P)) (i32.const 0))
                                           (i32.or (i32.lt_s (i32.load offset=88 (local.get $P)) (i32.const 0))
                                                   (i32.ne (i32.load offset=92 (local.get $P)) (i32.const 0)))))
                      (local.set $idx (i32.load offset=88 (local.get $P)))))
                  (local.set $btab (i32.load offset=96 (local.get $P)))
                  (br $l)))))
          ;; cmp idx, imm (full 32-bit register), after the ja
          (if (i32.and (i32.ne (local.get $ja) (i32.const 0))
                       (i32.and (i32.eq (local.get $k) (i32.const 1)) (i32.eq (i32.load offset=12 (local.get $P)) (i32.const 7))))
            (then
              (br_if $fail (i32.or (i32.ne (i32.load offset=56 (local.get $P)) (i32.const 1))
                                   (i32.or (i32.ne (i32.load offset=60 (local.get $P)) (local.get $idx))
                                           (i32.ne (i32.load offset=16 (local.get $P)) (i32.const 32)))))
              (br_if $fail (i32.ne (i32.load offset=80 (local.get $P)) (i32.const 3)))
              (local.set $n (i32.load offset=96 (local.get $P)))
              (br_if $fail (i32.gt_u (local.get $n) (i32.const 255)))
              (local.set $n (i32.add (local.get $n) (i32.const 1)))
              (br $found)))
          ;; anything else must leave the index alone, and past the ja the
          ;; flags too
          (br_if $fail (i32.ne (i32.and (call $uc_writes (local.get $P)) (i32.shl (i32.const 1) (local.get $idx)))
                               (i32.const 0)))
          (br_if $fail (i32.or (call $uc_is_branch (local.get $P))
                               (i32.and (i32.ne (local.get $ja) (i32.const 0))
                                        (i32.ne (call $uc_flag_class (local.get $P)) (i32.const 0)))))
          (br $l)))
      (br_if $fail (i32.eqz (local.get $ja)))
      ;; the dword table's length
      (if (i32.ge_s (local.get $btab) (i32.const 0))
        (then
          (local.set $m (i32.const 0))
          (local.set $j (i32.const 0))
          (block $bd (loop $bl
            (br_if $bd (i32.ge_u (local.get $j) (local.get $n)))
            (local.set $t (call $uc_rd8 (i32.add (local.get $btab) (local.get $j))))
            (if (i32.ge_u (local.get $t) (local.get $m)) (then (local.set $m (i32.add (local.get $t) (i32.const 1)))))
            (local.set $j (i32.add (local.get $j) (i32.const 1)))
            (br $bl)))
          (local.set $n (local.get $m))))
      (br_if $fail (i32.or (i32.eqz (local.get $n)) (i32.gt_u (local.get $n) (i32.const 16))))
      (i32.store offset=140 (local.get $R) (local.get $n))
      (local.set $tbl (i32.load offset=72 (local.get $R)))
      (local.set $j (i32.const 0))
      (block $td (loop $tl
        (br_if $td (i32.ge_u (local.get $j) (local.get $n)))
        (local.set $t (call $uc_rd32 (i32.add (local.get $tbl) (i32.shl (local.get $j) (i32.const 2)))))
        (local.set $m (i32.const 0))
        (block $sd (loop $sl
          (br_if $sd (i32.ge_u (local.get $m) (local.get $nt)))
          (br_if $sd (i32.eq (i32.load offset=160 (i32.add (local.get $R) (i32.shl (local.get $m) (i32.const 2))))
                             (local.get $t)))
          (local.set $m (i32.add (local.get $m) (i32.const 1)))
          (br $sl)))
        (if (i32.eq (local.get $m) (local.get $nt))
          (then (i32.store offset=160 (i32.add (local.get $R) (i32.shl (local.get $nt) (i32.const 2))) (local.get $t))
                (local.set $nt (i32.add (local.get $nt) (i32.const 1)))))
        (local.set $j (i32.add (local.get $j) (i32.const 1)))
        (br $tl)))
      (i32.store offset=224 (local.get $R) (local.get $nt))
      (return))
    (call $uc_unsup (local.get $R)))

  ;; Decode everything reachable from the head within SPAN, and keep what can
  ;; reach the head again, in address order rotated so the head is first.
  ;; Which calls $uc_lower_head's current attempt makes the region's edge:
  ;; 0 none (calls followed), 1 FF /2 inline-cache sites only, 2 every call
  ;; except the head's own instruction, 3 every call.
  (global $uc_nocall (mut i32) (i32.const 0))
  ;; FF /2 inline-cache sites (kind 23, +12 != 0) the last scan decoded
  (global $uc_nicall_seen (mut i32) (i32.const 0))
  (func $uc_form_loop (param $head i32) (result i32)
    (local $sp i32) (local $a i32) (local $R i32) (local $k i32) (local $j i32)
    (local $s i32) (local $n i32) (local $x i32) (local $changed i32) (local $S i32)
    (local $h i32) (local $pos i32) (local $d i64) (local $c i32) (local $kx i64) (local $kr i64)
    (call $uc_hm_clear (global.get $UC_HM_INSN))
    (global.set $uc_ninsn (i32.const 0))
    (global.set $uc_is_trace (i32.const 0))
    (global.set $uc_nicall_seen (i32.const 0))
    (i32.store (global.get $UC_CALLT) (i32.const 0))
    (i32.store (global.get $UC_WORK) (local.get $head))
    (global.set $uc_nctx (i32.const 1))
    (global.set $uc_r2_head (local.get $head))
    (if (global.get $uc_r2)
      (then (memory.fill (global.get $UC_CTX) (i32.const 0) (i32.const 16))
            (i32.store (global.get $UC_WORKC) (i32.const 0))))
    (local.set $sp (i32.const 1))
    (block $done (loop $l
      (br_if $done (i32.eqz (local.get $sp)))
      (local.set $sp (i32.sub (local.get $sp) (i32.const 1)))
      (local.set $a (i32.load (i32.add (global.get $UC_WORK) (i32.shl (local.get $sp) (i32.const 2)))))
      (local.set $c (i32.const 0))
      (if (global.get $uc_r2)
        (then (local.set $c (i32.load (i32.add (global.get $UC_WORKC) (i32.shl (local.get $sp) (i32.const 2)))))))
      (br_if $l (i32.ge_s (call $uc_insn_atc (local.get $a) (local.get $c)) (i32.const 0)))
      (if (i32.ge_u (global.get $uc_ninsn) (global.get $UC_MAX_SCAN)) (then (return (i32.const 1))))
      (local.set $R (i32.add (global.get $UC_INSN) (i32.shl (global.get $uc_ninsn) (i32.const 8))))
      (call $uc_decode (local.get $a) (local.get $R))
      ;; Do not run helper recognizers on a successor whose bytes are absent.
      (if (global.get $uc_err) (then (return (global.get $uc_err))))
      ;; bytes the guest keeps patching (07d $uop_vol_note): the region's edge
      (if (i32.ne (call $uc_kind (local.get $R)) (i32.const 0))
        (then (if (call $uop_vol_hit (local.get $a) (i32.load offset=4 (local.get $R)))
                (then (call $uc_unsup (local.get $R))
                      (global.set $uop_vol_cuts (i32.add (global.get $uop_vol_cuts) (i32.const 1)))))))
      (i32.store offset=228 (local.get $R) (local.get $c))
      (call $uc_hm_put (global.get $UC_HM_INSN) (call $uc_key (local.get $a) (local.get $c)) (local.get $R))
      (global.set $uc_ninsn (i32.add (global.get $uc_ninsn) (i32.const 1)))
      ;; which calls are the region's edge ($uc_nocall, $uc_lower_head's
      ;; retry ladder): 1 the FF /2 inline-cache sites, 2 every call but the
      ;; head's own, 3 every call
      (if (i32.eq (call $uc_kind (local.get $R)) (i32.const 23))
        (then
          (if (i32.lt_u (i32.sub (i32.load offset=12 (local.get $R)) (i32.const 1)) (i32.const 2))
            (then (global.set $uc_nicall_seen (i32.add (global.get $uc_nicall_seen) (i32.const 1)))))
          ;; (a class-3 call is an edge already: it adds no callee; under
          ;; 0x200000 a cut call becomes a chaining edge, $uc_call_edge)
          (if (i32.and (i32.lt_u (i32.load offset=12 (local.get $R)) (i32.const 3))
                (i32.or (i32.eq (global.get $uc_nocall) (i32.const 3))
                      (i32.or (i32.and (i32.eq (global.get $uc_nocall) (i32.const 2))
                                       (i32.ne (local.get $a) (local.get $head)))
                              (i32.and (i32.eq (global.get $uc_nocall) (i32.const 1))
                                       (i32.ne (i32.load offset=12 (local.get $R)) (i32.const 0))))))
            (then (if (i32.eqz (call $uc_call_edge (local.get $R))) (then (call $uc_unsup (local.get $R))))))))
      ;; The app's game step must be entered as threaded code every time, so
      ;; its marker paces it (09a8 $th_logical_frame): never inside a program.
      ;; A head there is declined; a loop reaching it exits to it.
      (if (i32.eq (local.get $a) (global.get $logical_frame_addr))
        (then (call $uc_unsup (local.get $R))))
      ;; A Delphi helper entry runs as its native threaded op (10-helpers-
      ;; delphi-fold.wat), so a program exits to it rather than lowering it
      ;; -- or, under --uop-opt 0x10000000, runs that op and the RET after it
      ;; as 07d DFOLD ($uc_dfold_rec).
      (if (call $dfold_at (local.get $a))
        (then (if (i32.eqz (call $uc_dfold_rec (local.get $R) (local.get $head)))
                (then (call $uc_unsup (local.get $R))))))
      ;; msvcr70 qsort runs as op 396 (10-helpers-qsort-fold.wat): a program
      ;; exits to its entry, a head inside it is declined
      (if (call $qs_at (local.get $a)) (then (call $uc_unsup (local.get $R))))
      (if (i32.eq (call $uc_kind (local.get $R)) (i32.const 28))
        (then (call $uc_jt_targets (local.get $R))))
      (br_if $l (i32.eqz (call $uc_kind (local.get $R))))
      ;; R2: a cloned callee's RET goes back to its own call site only
      (if (i32.and (i32.eq (call $uc_kind (local.get $R)) (i32.const 24)) (i32.ne (local.get $c) (i32.const 0)))
        (then (i32.store offset=24 (local.get $R)
                (i32.load offset=4 (i32.add (global.get $UC_CTX) (i32.shl (local.get $c) (i32.const 4)))))
              (i32.store offset=240 (local.get $R) (i32.const 1))))
      ;; R2: a call opens its callee's context -- unless the table is full,
      ;; the chain is deep, or the callee is already on it (recursion); then
      ;; the call is the region's edge
      (if (i32.and (global.get $uc_r2) (i32.and (i32.eq (call $uc_kind (local.get $R)) (i32.const 23))
                                                (i32.lt_u (i32.load offset=12 (local.get $R)) (i32.const 3))))
        (then
          (local.set $x (call $uc_r2_open (local.get $c) (i32.load offset=24 (local.get $R))
                                          (i32.load offset=4 (local.get $R))))
          (if (i32.lt_s (local.get $x) (i32.const 0))
            (then (if (i32.eqz (call $uc_call_edge (local.get $R))) (then (call $uc_unsup (local.get $R)))) (br $l)))
          (i32.store offset=232 (local.get $R) (local.get $x))))
      ;; a call: its callee is near code too, and the return address is
      ;; where the callee's ret goes ($uc_ret_targets); not an edge's (3, 4)
      (if (i32.and (i32.eq (call $uc_kind (local.get $R)) (i32.const 23))
                   (i32.lt_u (i32.load offset=12 (local.get $R)) (i32.const 3)))
        (then
          (local.set $x (i32.load (global.get $UC_CALLT)))
          (if (i32.lt_u (local.get $x) (i32.const 16))
            (then (i32.store (i32.add (global.get $UC_CALLT) (i32.shl (i32.add (local.get $x) (i32.const 1)) (i32.const 2)))
                             (i32.load offset=24 (local.get $R)))
                  (i32.store (global.get $UC_CALLT) (i32.add (local.get $x) (i32.const 1)))))
          (if (global.get $uc_r2)
            (then (if (i32.ge_u (local.get $sp) (i32.const 2047)) (then (return (i32.const 1))))
                  (i32.store (i32.add (global.get $UC_WORKC) (i32.shl (local.get $sp) (i32.const 2))) (local.get $c))))
          (i32.store (i32.add (global.get $UC_WORK) (i32.shl (local.get $sp) (i32.const 2))) (i32.load offset=4 (local.get $R)))
          (local.set $sp (i32.add (local.get $sp) (i32.const 1)))))
      (local.set $n (call $uc_nsucc (local.get $R)))
      (local.set $k (i32.const 0))
      (block $sd (loop $sl
        (br_if $sd (i32.ge_u (local.get $k) (local.get $n)))
        (local.set $s (call $uc_succ (local.get $R) (local.get $k)))
        (if (call $uc_near (local.get $head) (local.get $s))
          (then
            (if (global.get $uc_r2)
              (then (if (i32.ge_u (local.get $sp) (i32.const 2047)) (then (return (i32.const 1))))
                    (i32.store (i32.add (global.get $UC_WORKC) (i32.shl (local.get $sp) (i32.const 2)))
                               (call $uc_sctx (local.get $R) (local.get $k)))))
            (i32.store (i32.add (global.get $UC_WORK) (i32.shl (local.get $sp) (i32.const 2))) (local.get $s))
            (local.set $sp (i32.add (local.get $sp) (i32.const 1)))))
        (local.set $k (i32.add (local.get $k) (i32.const 1)))
        (br $sl)))
      (br $l)))
    (if (global.get $uc_err) (then (return (global.get $uc_err))))
    (call $uc_ret_targets)
    ;; Address order (insertion sort; at most MAX_SCAN records); R2: context
    ;; order first, so each clone is laid out together.
    (local.set $k (i32.const 0))
    (block $d1 (loop $l1
      (br_if $d1 (i32.ge_u (local.get $k) (global.get $uc_ninsn)))
      (local.set $R (i32.add (global.get $UC_INSN) (i32.shl (local.get $k) (i32.const 8))))
      (local.set $kr (call $uc_key (i32.load (local.get $R)) (call $uc_ctx (local.get $R))))
      (local.set $j (local.get $k))
      (block $d2 (loop $l2
        (br_if $d2 (i32.eqz (local.get $j)))
        (local.set $x (i32.load (i32.add (global.get $UC_SORT)
                                         (i32.shl (i32.sub (local.get $j) (i32.const 1)) (i32.const 2)))))
        (local.set $kx (call $uc_key (i32.load (local.get $x)) (call $uc_ctx (local.get $x))))
        (br_if $d2 (i64.le_u (local.get $kx) (local.get $kr)))
        (i32.store (i32.add (global.get $UC_SORT) (i32.shl (local.get $j) (i32.const 2))) (local.get $x))
        (local.set $j (i32.sub (local.get $j) (i32.const 1)))
        (br $l2)))
      (i32.store (i32.add (global.get $UC_SORT) (i32.shl (local.get $j) (i32.const 2))) (local.get $R))
      (local.set $k (i32.add (local.get $k) (i32.const 1)))
      (br $l1)))
    ;; Two decodes that overlap without starting at the same byte: data in
    ;; code, or a jump into the middle of an instruction. Not worth it.
    (local.set $k (i32.const 1))
    (block $d3 (loop $l3
      (br_if $d3 (i32.ge_u (local.get $k) (global.get $uc_ninsn)))
      (local.set $x (i32.load (i32.add (global.get $UC_SORT) (i32.shl (i32.sub (local.get $k) (i32.const 1)) (i32.const 2)))))
      (local.set $R (i32.load (i32.add (global.get $UC_SORT) (i32.shl (local.get $k) (i32.const 2)))))
      (if (i32.and (i32.and (i32.ne (call $uc_kind (local.get $x)) (i32.const 0))
                            (i32.eq (call $uc_ctx (local.get $x)) (call $uc_ctx (local.get $R))))
                   (i32.gt_u (i32.load offset=4 (local.get $x)) (i32.load (local.get $R))))
        (then (return (i32.const 2))))
      (local.set $k (i32.add (local.get $k) (i32.const 1)))
      (br $l3)))
    ;; Keep what can reach the head again: a supported instruction with a
    ;; supported successor already kept.
    (local.set $h (call $uc_insn_at (local.get $head)))
    (call $uc_set_flag (local.get $h) (i32.const 32))
    (local.set $changed (i32.const 1))
    (block $d4 (loop $l4
      (br_if $d4 (i32.eqz (local.get $changed)))
      (local.set $changed (i32.const 0))
      (local.set $k (global.get $uc_ninsn))
      (block $d5 (loop $l5
        (br_if $d5 (i32.eqz (local.get $k)))
        (local.set $k (i32.sub (local.get $k) (i32.const 1)))
        (local.set $R (i32.load (i32.add (global.get $UC_SORT) (i32.shl (local.get $k) (i32.const 2)))))
        (br_if $l5 (i32.eqz (call $uc_kind (local.get $R))))
        (br_if $l5 (call $uc_flag (local.get $R) (i32.const 32)))
        (local.set $n (call $uc_nsucc (local.get $R)))
        (local.set $j (i32.const 0))
        (block $d6 (loop $l6
          (br_if $d6 (i32.ge_u (local.get $j) (local.get $n)))
          (local.set $S (call $uc_insn_atc (call $uc_succ (local.get $R) (local.get $j))
                                           (call $uc_sctx (local.get $R) (local.get $j))))
          (if (i32.ge_s (local.get $S) (i32.const 0))
            (then
              (if (i32.and (i32.ne (call $uc_kind (local.get $S)) (i32.const 0))
                           (call $uc_flag (local.get $S) (i32.const 32)))
                (then (call $uc_set_flag (local.get $R) (i32.const 32))
                      (local.set $changed (i32.const 1))
                      (br $d6)))))
          (local.set $j (i32.add (local.get $j) (i32.const 1)))
          (br $l6)))
        (br $l5)))
      (br $l4)))
    (if (i32.eqz (call $uc_kind (local.get $h))) (then (return (i32.const 3))))
    ;; In the loop = kept and supported; count them and look for a back edge.
    (local.set $n (i32.const 0))
    (local.set $changed (i32.const 0))
    (local.set $k (i32.const 0))
    (block $d7 (loop $l7
      (br_if $d7 (i32.ge_u (local.get $k) (global.get $uc_ninsn)))
      (local.set $R (i32.add (global.get $UC_INSN) (i32.shl (local.get $k) (i32.const 8))))
      (if (i32.and (call $uc_flag (local.get $R) (i32.const 32)) (i32.ne (call $uc_kind (local.get $R)) (i32.const 0)))
        (then
          (call $uc_set_flag (local.get $R) (i32.const 1))
          (local.set $n (i32.add (local.get $n) (i32.const 1)))
          (local.set $j (i32.const 0))
          (block $bd (loop $bl
            (br_if $bd (i32.ge_u (local.get $j) (call $uc_nsucc (local.get $R))))
            (if (i32.and (i32.eq (call $uc_succ (local.get $R) (local.get $j)) (local.get $head))
                         (i32.eqz (call $uc_sctx (local.get $R) (local.get $j))))
              (then (local.set $changed (i32.const 1))))
            (local.set $j (i32.add (local.get $j) (i32.const 1)))
            (br $bl)))))
      (local.set $k (i32.add (local.get $k) (i32.const 1)))
      (br $l7)))
    (if (i32.eqz (local.get $changed))
      (then
        ;; a trace is formed without contexts: scan again as before
        (if (global.get $uc_r2)
          (then (global.set $uc_r2 (i32.const 0))
                (return (call $uc_form_loop (local.get $head)))))
        (if (global.get $uc_trace) (then (return (call $uc_form_trace (local.get $head)))))
        (return (i32.const 4))))
    ;; contexts pay only where a callee has two: else scan again without
    (if (i32.and (i32.ne (global.get $uc_r2) (i32.const 0)) (i32.eqz (call $uc_r2_window)))
      (then (global.set $uc_r2 (i32.const 0))
            (return (call $uc_form_loop (local.get $head)))))
    (if (i32.gt_u (local.get $n) (global.get $UC_MAX_LOOP)) (then (return (i32.const 5))))
    ;; Rotate: from the head to the end of the address order, then the rest.
    (local.set $pos (i32.const 0))
    (local.set $j (i32.const 0))
    (block $d8 (loop $l8
      (br_if $d8 (i32.ge_u (local.get $j) (i32.const 2)))
      (local.set $k (i32.const 0))
      (block $d9 (loop $l9
        (br_if $d9 (i32.ge_u (local.get $k) (global.get $uc_ninsn)))
        (local.set $R (i32.load (i32.add (global.get $UC_SORT) (i32.shl (local.get $k) (i32.const 2)))))
        (if (i32.and (call $uc_flag (local.get $R) (i32.const 1))
                     (i32.eq (i32.ge_u (i32.load (local.get $R)) (local.get $head)) (i32.eqz (local.get $j))))
          (then
            (i32.store offset=48 (local.get $R) (local.get $pos))
            (i32.store (i32.add (global.get $UC_LOOP) (i32.shl (local.get $pos) (i32.const 2))) (local.get $R))
            (local.set $pos (i32.add (local.get $pos) (i32.const 1)))))
        (local.set $k (i32.add (local.get $k) (i32.const 1)))
        (br $l9)))
      (local.set $j (i32.add (local.get $j) (i32.const 1)))
      (br $l8)))
    (global.set $uc_nloop (local.get $pos))
    (global.set $uc_head (local.get $head))
    (i32.const 0))

  ;; ------------------------------------------------------ trace heads --
  ;; --uop-trace-heads (docs/uop-tier-design.md §11.3 "coverage"): a hot
  ;; head with no back edge in its scan is not declined; the region is what
  ;; the head reaches forward instead -- straight-line code, both arms of a
  ;; branch, calls into their callees and rets back to an in-region call's
  ;; return address ($uc_ret_targets, checked at run time as for a loop).
  ;; Breadth-first from the head over supported instructions, at most
  ;; $uc_trace_max of them; every successor left out is an exit, as a loop's
  ;; are. No path comes back to the head (else the scan had a back edge), so
  ;; the lowering sees block 0 with no predecessors and never peels. The
  ;; logical-frame marker is unsupported in the scan, so a trace always
  ;; stops in front of it. Fewer than $uc_trace_min instructions stays a
  ;; no-backedge decline: the enter/exit would cost more than the trip saves.
  ;; On by default since 2026-09-28 (docs/uop-tier-design.md §13, default-on
  ;; decision); --no-uop-trace-heads / ?no-uop-trace-heads turn it off.
  (global $uc_trace (mut i32) (i32.const 1))
  (global $uc_trace_min (mut i32) (i32.const 8))
  (global $uc_trace_max (mut i32) (i32.const 160))
  (global $uc_ntraces (mut i32) (i32.const 0))
  (global $uc_is_trace (mut i32) (i32.const 0))
  ;; Straight-line cut exits (docs/uop-tier-design.md §21.3, on by default,
  ;; --no-uop-trace-cut): under --branch-clock a trace may also leave where
  ;; straight-line code runs on out of it -- past $uc_trace_max, or into an
  ;; unsupported instruction -- through an EXIT to the fall-through. The
  ;; program spends no block there, and the enter op's add-one-back around
  ;; $branch_end nets the resume to zero, which is exactly what threaded code
  ;; charges for running on. Off, or on the instruction clock (where the
  ;; threaded block the program cut into would end somewhere else), such
  ;; tails are trimmed back to the branch in front of them, as before.
  (global $uc_trace_cut (mut i32) (i32.const 1))
  (func $uc_form_trace (param $head i32) (result i32)
    (local $k i32) (local $R i32) (local $S i32) (local $j i32) (local $n i32)
    (local $qh i32) (local $qt i32) (local $pos i32) (local $h i32)
    ;; the loop pass flagged what reaches the head; start again
    (block $cd (loop $cl
      (br_if $cd (i32.ge_u (local.get $k) (global.get $uc_ninsn)))
      (local.set $R (i32.add (global.get $UC_INSN) (i32.shl (local.get $k) (i32.const 8))))
      (i32.store offset=40 (local.get $R) (i32.and (i32.load offset=40 (local.get $R)) (i32.const -2)))
      (local.set $k (i32.add (local.get $k) (i32.const 1)))
      (br $cl)))
    (local.set $h (call $uc_insn_at (local.get $head)))
    (call $uc_set_flag (local.get $h) (i32.const 1))
    (i32.store (call $uc_depth_p (local.get $h)) (i32.const 0))
    (i32.store (global.get $UC_WORK) (local.get $h))
    (local.set $qt (i32.const 1))
    (local.set $n (i32.const 1))
    (block $qd (loop $ql
      (br_if $qd (i32.ge_u (local.get $qh) (local.get $qt)))
      (local.set $R (i32.load (i32.add (global.get $UC_WORK) (i32.shl (local.get $qh) (i32.const 2)))))
      (local.set $qh (i32.add (local.get $qh) (i32.const 1)))
      (local.set $j (i32.const 0))
      (block $sd (loop $sl
        (br_if $sd (i32.ge_u (local.get $j) (call $uc_nsucc (local.get $R))))
        (local.set $S (call $uc_insn_at (call $uc_succ (local.get $R) (local.get $j))))
        (local.set $j (i32.add (local.get $j) (i32.const 1)))
        (br_if $sl (i32.lt_s (local.get $S) (i32.const 0)))
        (br_if $sl (i32.eqz (call $uc_kind (local.get $S))))
        (br_if $sl (call $uc_flag (local.get $S) (i32.const 1)))
        (br_if $sd (i32.ge_u (local.get $n) (global.get $uc_trace_max)))
        (call $uc_set_flag (local.get $S) (i32.const 1))
        ;; breadth-first, so the first path to reach S is a shortest one
        (i32.store (call $uc_depth_p (local.get $S))
                   (i32.add (i32.load (call $uc_depth_p (local.get $R))) (i32.const 1)))
        (i32.store (i32.add (global.get $UC_WORK) (i32.shl (local.get $qt) (i32.const 2))) (local.get $S))
        (local.set $qt (i32.add (local.get $qt) (i32.const 1)))
        (local.set $n (i32.add (local.get $n) (i32.const 1)))
        (br $sl)))
      (br $ql)))
    ;; A trace leaves only by a branch, as a loop does. An instruction that
    ;; runs straight on into code outside (unsupported, the logical-frame
    ;; marker, past $uc_trace_max) would exit where threaded code continues
    ;; its block -- or, at the marker, cuts it -- and the program would charge
    ;; that exit a block threaded code does not. Drop such tails back to the
    ;; branch in front of them, whose arm then becomes the exit.
    (local.set $qt (i32.const 1))
    (block $td (loop $tl
      (br_if $td (i32.eqz (local.get $qt)))
      (local.set $qt (i32.const 0))
      (local.set $k (i32.const 0))
      (block $kd (loop $kl
        (br_if $kd (i32.ge_u (local.get $k) (global.get $uc_ninsn)))
        (local.set $R (i32.add (global.get $UC_INSN) (i32.shl (local.get $k) (i32.const 8))))
        (local.set $k (i32.add (local.get $k) (i32.const 1)))
        (br_if $kl (i32.eqz (call $uc_flag (local.get $R) (i32.const 1))))
        (br_if $kl (call $uc_is_branch (local.get $R)))
        ;; a cut exit keeps the tail (not in front of the game-step marker,
        ;; which must be entered as the threaded block it paces)
        (br_if $kl (i32.and (i32.and (i32.ne (global.get $uc_trace_cut) (i32.const 0))
                                     (i32.ne (global.get $branch_clock) (i32.const 0)))
                            (i32.ne (call $uc_succ (local.get $R) (i32.const 0)) (global.get $logical_frame_addr))))
        (local.set $S (call $uc_insn_at (call $uc_succ (local.get $R) (i32.const 0))))
        (if (i32.ge_s (local.get $S) (i32.const 0))
          (then (br_if $kl (call $uc_flag (local.get $S) (i32.const 1)))))
        (i32.store offset=40 (local.get $R) (i32.and (i32.load offset=40 (local.get $R)) (i32.const -2)))
        (local.set $n (i32.sub (local.get $n) (i32.const 1)))
        (local.set $qt (i32.const 1))
        (br $kl)))
      (br $tl)))
    (if (i32.eqz (call $uc_flag (local.get $h) (i32.const 1))) (then (return (i32.const 4))))
    (if (i32.lt_u (local.get $n) (call $uc_trace_floor)) (then (return (i32.const 4))))
    ;; Head first, then address order from the head on, then the rest.
    (local.set $j (i32.const 0))
    (block $d8 (loop $l8
      (br_if $d8 (i32.ge_u (local.get $j) (i32.const 2)))
      (local.set $k (i32.const 0))
      (block $d9 (loop $l9
        (br_if $d9 (i32.ge_u (local.get $k) (global.get $uc_ninsn)))
        (local.set $R (i32.load (i32.add (global.get $UC_SORT) (i32.shl (local.get $k) (i32.const 2)))))
        (if (i32.and (call $uc_flag (local.get $R) (i32.const 1))
                     (i32.eq (i32.ge_u (i32.load (local.get $R)) (local.get $head)) (i32.eqz (local.get $j))))
          (then
            (i32.store offset=48 (local.get $R) (local.get $pos))
            (i32.store (i32.add (global.get $UC_LOOP) (i32.shl (local.get $pos) (i32.const 2))) (local.get $R))
            (local.set $pos (i32.add (local.get $pos) (i32.const 1)))))
        (local.set $k (i32.add (local.get $k) (i32.const 1)))
        (br $l9)))
      (local.set $j (i32.add (local.get $j) (i32.const 1)))
      (br $l8)))
    (global.set $uc_nloop (local.get $pos))
    (global.set $uc_head (local.get $head))
    (global.set $uc_is_trace (i32.const 1))
    ;; Every straight-line cut lands mid-way through the threaded block that
    ;; runs on past it. Name each landing to the decoder as a block boundary
    ;; before it is ever entered (07d $uop_cut_note, section 21.6).
    (if (i32.and (i32.ne (global.get $uc_trace_cut) (i32.const 0))
                 (i32.ne (global.get $branch_clock) (i32.const 0)))
      (then
        (local.set $k (i32.const 0))
        (block $nd (loop $nl
          (br_if $nd (i32.ge_u (local.get $k) (global.get $uc_ninsn)))
          (local.set $R (i32.add (global.get $UC_INSN) (i32.shl (local.get $k) (i32.const 8))))
          (local.set $k (i32.add (local.get $k) (i32.const 1)))
          (br_if $nl (i32.eqz (call $uc_flag (local.get $R) (i32.const 1))))
          (br_if $nl (call $uc_is_branch (local.get $R)))
          (local.set $S (call $uc_insn_at (call $uc_succ (local.get $R) (i32.const 0))))
          (if (i32.ge_s (local.get $S) (i32.const 0))
            (then (br_if $nl (call $uc_flag (local.get $S) (i32.const 1)))))
          (call $uop_cut_note (call $uc_succ (local.get $R) (i32.const 0)))
          (if (global.get $uop_census)
            (then (call $uop_census_ev (i32.const 16) (local.get $head)
                    (call $uc_succ (local.get $R) (i32.const 0)) (i32.const 0) (i32.const 0))))
          (br $nl)))))
    (i32.const 0))

  ;; The fewest instructions a trace is worth. --uop-opt 0x400000 (with
  ;; 0x200000): a trace holding a RET or a class-3..5 call edge is entered
  ;; and left by chains (EXITC/EXITI in, EXITR out) that cost no enter and
  ;; no exit, so $uc_trace_min_chained of them already pay; one entered
  ;; from threaded code and doing nothing is still retired by
  ;; $uop_poor_check.
  (global $uc_trace_min_chained (mut i32) (i32.const 3))
  (func $uc_trace_floor (result i32)
    (local $k i32) (local $R i32)
    (if (i32.ne (i32.and (global.get $uop_opt) (i32.const 0x600000)) (i32.const 0x600000))
      (then (return (global.get $uc_trace_min))))
    (block $d (loop $l
      (br_if $d (i32.ge_u (local.get $k) (global.get $uc_ninsn)))
      (local.set $R (i32.add (global.get $UC_INSN) (i32.shl (local.get $k) (i32.const 8))))
      (local.set $k (i32.add (local.get $k) (i32.const 1)))
      (br_if $l (i32.eqz (call $uc_flag (local.get $R) (i32.const 1))))
      (if (i32.or (i32.eq (call $uc_kind (local.get $R)) (i32.const 24))
                  (i32.and (i32.eq (call $uc_kind (local.get $R)) (i32.const 23))
                           (i32.ge_u (i32.load offset=12 (local.get $R)) (i32.const 3))))
        (then (return (select (global.get $uc_trace_min_chained) (global.get $uc_trace_min)
                              (i32.lt_u (global.get $uc_trace_min_chained) (global.get $uc_trace_min))))))
      (br $l)))
    (global.get $uc_trace_min))

  (func $uc_depth_p (param $R i32) (result i32)
    (i32.add (global.get $UC_DEPTH)
             (i32.shr_u (i32.sub (local.get $R) (global.get $UC_INSN)) (i32.const 6))))

  ;; The x86 instructions a trace has retired, at the least, when it leaves
  ;; to eip (docs/uop-tier-design.md §21.1): a member's own depth when eip is
  ;; in the trace (a deopt stub re-runs that instruction threaded), else one
  ;; more than the shallowest member whose successor it is. 0 for a loop,
  ;; whose work is its trips, which the blocks count already.
  (func $uc_exit_work (param $eip i32) (result i32)
    (local $r i32) (local $k i32) (local $j i32) (local $R i32) (local $best i32) (local $d i32)
    (if (i32.eqz (global.get $uc_is_trace)) (then (return (i32.const 0))))
    (local.set $r (call $uc_in_loop (local.get $eip)))
    (if (local.get $r) (then (return (i32.load (call $uc_depth_p (local.get $r))))))
    (local.set $best (i32.const -1))
    (block $d1 (loop $l1
      (br_if $d1 (i32.ge_u (local.get $k) (global.get $uc_nloop)))
      (local.set $R (call $uc_loop_insn (local.get $k)))
      (local.set $j (i32.const 0))
      (block $d2 (loop $l2
        (br_if $d2 (i32.ge_u (local.get $j) (call $uc_nsucc (local.get $R))))
        (if (i32.eq (call $uc_succ (local.get $R) (local.get $j)) (local.get $eip))
          (then
            (local.set $d (i32.add (i32.load (call $uc_depth_p (local.get $R))) (i32.const 1)))
            (if (i32.lt_u (local.get $d) (local.get $best)) (then (local.set $best (local.get $d))))))
        (local.set $j (i32.add (local.get $j) (i32.const 1)))
        (br $l2)))
      (local.set $k (i32.add (local.get $k) (i32.const 1)))
      (br $l1)))
    (select (i32.const 0) (local.get $best) (i32.eq (local.get $best) (i32.const -1))))

  ;; ------------------------------------------------------------ blocks --
  ;; Block record (64 bytes, $UC_BLK + k*64): +0 start +4 first loop position
  ;; +8 count +12 npred +16 first pred slot in $UC_PRED +20 context
  ;; +24 palette continuation block (or 0) +28 palette register descriptor
  ;; (bit 16 marks a counted loop)
  ;; +32 flags (1 entry, 2 cut) +36 tOut page +40 tOut n +44 tOut set
  ;; +48 pred fill cursor +52 incoming palette edge +56 palette displacement
  ;; +60 counted loop stack displacement

  (func $uc_blk (param $k i32) (result i32)
    (i32.add (global.get $UC_BLK) (i32.shl (local.get $k) (i32.const 6))))
  (func $uc_loop_insn (param $pos i32) (result i32)
    (i32.load (i32.add (global.get $UC_LOOP) (i32.shl (local.get $pos) (i32.const 2)))))
  (func $uc_blk_last (param $B i32) (result i32)
    (call $uc_loop_insn (i32.sub (i32.add (i32.load offset=4 (local.get $B)) (i32.load offset=8 (local.get $B)))
                                 (i32.const 1))))
  (func $uc_pred (param $B i32) (param $j i32) (result i32)
    (i32.load (i32.add (global.get $UC_PRED)
                       (i32.shl (i32.add (i32.load offset=16 (local.get $B)) (local.get $j)) (i32.const 2)))))

  (func $uc_build_blocks
    (local $k i32) (local $R i32) (local $P i32) (local $B i32) (local $nb i32)
    (local $s i32) (local $j i32) (local $t i32) (local $off i32) (local $L i32)
    ;; leaders
    (call $uc_set_flag (call $uc_loop_insn (i32.const 0)) (i32.const 2))
    (local.set $k (i32.const 0))
    (block $d (loop $l
      (br_if $d (i32.ge_u (local.get $k) (global.get $uc_nloop)))
      (local.set $R (call $uc_loop_insn (local.get $k)))
      (if (call $uc_is_branch (local.get $R))
        (then
          (local.set $j (i32.const 0))
          (block $sd (loop $sl
            (br_if $sd (i32.ge_u (local.get $j) (call $uc_nsucc (local.get $R))))
            (local.set $t (call $uc_succ_rec (local.get $R) (local.get $j)))
            (if (local.get $t) (then (call $uc_set_flag (local.get $t) (i32.const 2))))
            (local.set $j (i32.add (local.get $j) (i32.const 1)))
            (br $sl)))))
      (local.set $k (i32.add (local.get $k) (i32.const 1)))
      (br $l)))
    ;; blocks, in loop order
    (call $uc_hm_clear (global.get $UC_HM_BLK))
    (local.set $nb (i32.const 0))
    (local.set $k (i32.const 0))
    (block $d2 (loop $l2
      (br_if $d2 (i32.ge_u (local.get $k) (global.get $uc_nloop)))
      (local.set $R (call $uc_loop_insn (local.get $k)))
      (if (i32.or (i32.or (i32.eqz (local.get $k)) (call $uc_flag (local.get $R) (i32.const 2)))
                  (i32.or (i32.or (i32.ne (i32.load offset=4 (local.get $P)) (i32.load (local.get $R)))
                                  (i32.ne (call $uc_ctx (local.get $P)) (call $uc_ctx (local.get $R))))
                          (call $uc_is_branch (local.get $P))))
        (then
          (local.set $B (call $uc_blk (local.get $nb)))
          (memory.fill (local.get $B) (i32.const 0) (i32.const 64))
          (i32.store (local.get $B) (i32.load (local.get $R)))
          (i32.store offset=4 (local.get $B) (local.get $k))
          (i32.store offset=20 (local.get $B) (call $uc_ctx (local.get $R)))
          (call $uc_hm_put (global.get $UC_HM_BLK) (call $uc_key (i32.load (local.get $R)) (call $uc_ctx (local.get $R)))
                           (local.get $nb))
          (local.set $nb (i32.add (local.get $nb) (i32.const 1)))))
      (i32.store offset=8 (local.get $B) (i32.add (i32.load offset=8 (local.get $B)) (i32.const 1)))
      (i32.store offset=44 (local.get $R) (i32.sub (local.get $nb) (i32.const 1)))
      (local.set $P (local.get $R))
      (local.set $k (i32.add (local.get $k) (i32.const 1)))
      (br $l2)))
    (global.set $uc_nblk (local.get $nb))
    ;; successors, and pred counts
    (local.set $k (i32.const 0))
    (block $d3 (loop $l3
      (br_if $d3 (i32.ge_u (local.get $k) (local.get $nb)))
      (local.set $B (call $uc_blk (local.get $k)))
      (local.set $L (call $uc_blk_last (local.get $B)))
      (local.set $j (i32.const 0))
      (block $d4 (loop $l4
        (br_if $d4 (i32.ge_u (local.get $j) (call $uc_nsucc (local.get $L))))
        (local.set $s (call $uc_hm_get (global.get $UC_HM_BLK)
                        (call $uc_key (call $uc_succ (local.get $L) (local.get $j)) (call $uc_sctx (local.get $L) (local.get $j)))))
        (if (i32.ge_s (local.get $s) (i32.const 0))
          (then
            (local.set $t (call $uc_blk (local.get $s)))
            (i32.store offset=12 (local.get $t) (i32.add (i32.load offset=12 (local.get $t)) (i32.const 1)))))
        (local.set $j (i32.add (local.get $j) (i32.const 1)))
        (br $l4)))
      (local.set $k (i32.add (local.get $k) (i32.const 1)))
      (br $l3)))
    ;; pred slots, each block's in (predecessor, successor) order
    (local.set $off (i32.const 0))
    (local.set $k (i32.const 0))
    (block $d5 (loop $l5
      (br_if $d5 (i32.ge_u (local.get $k) (local.get $nb)))
      (local.set $B (call $uc_blk (local.get $k)))
      (i32.store offset=16 (local.get $B) (local.get $off))
      (i32.store offset=48 (local.get $B) (local.get $off))
      (local.set $off (i32.add (local.get $off) (i32.load offset=12 (local.get $B))))
      (local.set $k (i32.add (local.get $k) (i32.const 1)))
      (br $l5)))
    (local.set $k (i32.const 0))
    (block $d6 (loop $l6
      (br_if $d6 (i32.ge_u (local.get $k) (local.get $nb)))
      (local.set $B (call $uc_blk (local.get $k)))
      (local.set $L (call $uc_blk_last (local.get $B)))
      (local.set $j (i32.const 0))
      (block $d7 (loop $l7
        (br_if $d7 (i32.ge_u (local.get $j) (call $uc_nsucc (local.get $L))))
        (local.set $s (call $uc_hm_get (global.get $UC_HM_BLK)
                        (call $uc_key (call $uc_succ (local.get $L) (local.get $j)) (call $uc_sctx (local.get $L) (local.get $j)))))
        (if (i32.ge_s (local.get $s) (i32.const 0))
          (then
            (local.set $t (call $uc_blk (local.get $s)))
            (i32.store (i32.add (global.get $UC_PRED) (i32.shl (i32.load offset=48 (local.get $t)) (i32.const 2)))
                       (local.get $k))
            (i32.store offset=48 (local.get $t) (i32.add (i32.load offset=48 (local.get $t)) (i32.const 1)))))
        (local.set $j (i32.add (local.get $j) (i32.const 1)))
        (br $l7)))
      (local.set $k (i32.add (local.get $k) (i32.const 1)))
      (br $l6))))

  ;; ---- threaded block ends that are not branches ----
  ;; $decode_block also ends a block at a page seam (an instruction on a
  ;; different page from the block's first) and after 256 instructions, and
  ;; each such end costs a block. Where a threaded block starts depends on the
  ;; path: a charged transfer starts one at its target, straight-line flow
  ;; continues the current one. A merge whose paths disagree on the page
  ;; would need a seam on one path only; decline those.
  ;; A block is also an ENTRY -- a threaded block starts there -- when any
  ;; path reaches it by a branch: once threaded code has decoded a block there,
  ;; the decoder ends every block that runs into it ($fuse_stop), and that
  ;; fall-through costs a block too. A cut is an entry some path falls into;
  ;; the program charges it at the predecessor's end. Under --branch-clock a
  ;; cut costs nothing, so neither seams nor cuts are charged.
  (func $uc_block_ends (result i32)
    (local $k i32) (local $j i32) (local $B i32) (local $P i32) (local $L i32)
    (local $nb i32) (local $entry i32) (local $fall i32) (local $pass i32)
    (local $changed i32) (local $cnt i32) (local $page0 i32) (local $maxn i32)
    (local $bad i32) (local $pg i32) (local $tn i32) (local $tp i32) (local $q i32) (local $R i32)
    (local.set $nb (global.get $uc_nblk))
    (local.set $k (i32.const 0))
    (block $d (loop $l
      (br_if $d (i32.ge_u (local.get $k) (local.get $nb)))
      (local.set $B (call $uc_blk (local.get $k)))
      (local.set $entry (i32.eqz (local.get $k)))
      (local.set $fall (i32.const 0))
      (local.set $j (i32.const 0))
      (block $d2 (loop $l2
        (br_if $d2 (i32.ge_u (local.get $j) (i32.load offset=12 (local.get $B))))
        (if (call $uc_is_branch (call $uc_blk_last (call $uc_blk (call $uc_pred (local.get $B) (local.get $j)))))
          (then (local.set $entry (i32.const 1)))
          (else (local.set $fall (i32.const 1))))
        (local.set $j (i32.add (local.get $j) (i32.const 1)))
        (br $l2)))
      (i32.store offset=32 (local.get $B)
        (i32.or (local.get $entry)
                (i32.shl (i32.and (i32.and (local.get $entry) (local.get $fall))
                                  (i32.eqz (global.get $branch_clock)))
                         (i32.const 1))))
      (if (i32.and (i32.and (local.get $entry) (local.get $fall)) (i32.eqz (global.get $branch_clock)))
        (then (call $uc_set_flag (call $uc_loop_insn (i32.load offset=4 (local.get $B))) (i32.const 16))))
      (local.set $k (i32.add (local.get $k) (i32.const 1)))
      (br $l)))
    (if (global.get $branch_clock) (then (return (i32.const 0))))
    (block $pd (loop $pl
      (br_if $pd (i32.ge_u (local.get $pass) (i32.const 20)))
      (local.set $changed (i32.const 0))
      (local.set $k (i32.const 0))
      (block $d3 (loop $l3
        (br_if $d3 (i32.ge_u (local.get $k) (local.get $nb)))
        (local.set $B (call $uc_blk (local.get $k)))
        (local.set $cnt (i32.const 0))
        (local.set $bad (i32.const 0))
        (local.set $maxn (i32.const 0))
        (local.set $entry (i32.and (i32.load offset=32 (local.get $B)) (i32.const 1)))
        (if (local.get $entry)
          (then (local.set $cnt (i32.const 1))
                (local.set $page0 (i32.shr_u (i32.load (local.get $B)) (i32.const 12)))))
        (if (i32.eqz (local.get $entry))
          (then
            (local.set $j (i32.const 0))
            (block $d4 (loop $l4
              (br_if $d4 (i32.ge_u (local.get $j) (i32.load offset=12 (local.get $B))))
              (local.set $P (call $uc_blk (call $uc_pred (local.get $B) (local.get $j))))
              (local.set $pg (i32.const -1))
              (if (call $uc_is_branch (call $uc_blk_last (local.get $P)))
                (then (local.set $pg (i32.shr_u (i32.load (local.get $B)) (i32.const 12)))
                      (local.set $tn (i32.const 0)))
                (else
                  (if (i32.load offset=44 (local.get $P))
                    (then (local.set $pg (i32.load offset=36 (local.get $P)))
                          (local.set $tn (i32.load offset=40 (local.get $P)))))))
              (if (i32.ne (local.get $pg) (i32.const -1))
                (then
                  (if (i32.eqz (local.get $cnt))
                    (then (local.set $page0 (local.get $pg)))
                    (else (if (i32.ne (local.get $pg) (local.get $page0)) (then (local.set $bad (i32.const 1))))))
                  (if (i32.gt_s (local.get $tn) (local.get $maxn)) (then (local.set $maxn (local.get $tn))))
                  (local.set $cnt (i32.add (local.get $cnt) (i32.const 1)))))
              (local.set $j (i32.add (local.get $j) (i32.const 1)))
              (br $l4)))))
        (if (local.get $cnt)
          (then
            (if (local.get $bad) (then (return (i32.const 6))))
            (local.set $tp (local.get $page0))
            (local.set $tn (local.get $maxn))
            (local.set $q (i32.const 0))
            (block $d5 (loop $l5
              (br_if $d5 (i32.ge_u (local.get $q) (i32.load offset=8 (local.get $B))))
              (local.set $R (call $uc_loop_insn (i32.add (i32.load offset=4 (local.get $B)) (local.get $q))))
              (if (i32.ne (i32.shr_u (i32.load (local.get $R)) (i32.const 12)) (local.get $tp))
                (then (call $uc_set_flag (local.get $R) (i32.const 4))
                      (local.set $tp (i32.shr_u (i32.load (local.get $R)) (i32.const 12)))
                      (local.set $tn (i32.const 0))))
              (local.set $tn (i32.add (local.get $tn) (i32.const 1)))
              (if (i32.gt_s (local.get $tn) (i32.const 200)) (then (return (i32.const 7))))
              (local.set $q (i32.add (local.get $q) (i32.const 1)))
              (br $l5)))
            (if (i32.or (i32.eqz (i32.load offset=44 (local.get $B)))
                        (i32.or (i32.ne (i32.load offset=36 (local.get $B)) (local.get $tp))
                                (i32.ne (i32.load offset=40 (local.get $B)) (local.get $tn))))
              (then
                (i32.store offset=36 (local.get $B) (local.get $tp))
                (i32.store offset=40 (local.get $B) (local.get $tn))
                (i32.store offset=44 (local.get $B) (i32.const 1))
                (local.set $changed (i32.const 1))))))
        (local.set $k (i32.add (local.get $k) (i32.const 1)))
        (br $l3)))
      (br_if $pd (i32.eqz (local.get $changed)))
      (local.set $pass (i32.add (local.get $pass) (i32.const 1)))
      (br $pl)))
    (i32.const 0))

  ;; Are the flags live after R? (Any exit counts; see $uc_liveness.)
  (func $uc_live_out (param $R i32) (result i32)
    (local $j i32) (local $S i32)
    (block $d (loop $l
      (br_if $d (i32.ge_u (local.get $j) (call $uc_nsucc (local.get $R))))
      (local.set $S (call $uc_succ_rec (local.get $R) (local.get $j)))
      (if (i32.eqz (local.get $S)) (then (return (i32.const 1))))
      (if (call $uc_flag (local.get $S) (i32.const 8)) (then (return (i32.const 1))))
      (local.set $j (i32.add (local.get $j) (i32.const 1)))
      (br $l)))
    (i32.const 0))

  ;; Does R (flag class 3) skip writing its flag record? Shift-by-CL (18),
  ;; shld/shrd imm (37) and mul (25) drop the record when no consumer reads the flags after
  ;; them (their lowerings test the same $uc_live_out). $uc_step then marks
  ;; the state D, not G, so a consumer the liveness pass missed declines
  ;; instead of reading an older record out of the globals. adc/sbb (20)
  ;; always writes its record (docs/uop-tier-design.md §15.2).
  (func $uc_rec_skip (param $R i32) (result i32)
    (local $k i32)
    (local.set $k (call $uc_kind (local.get $R)))
    (if (i32.eqz (i32.or (i32.or (i32.eq (local.get $k) (i32.const 18)) (i32.eq (local.get $k) (i32.const 25)))
                         (i32.or (i32.eq (local.get $k) (i32.const 37)) (i32.eq (local.get $k) (i32.const 38)))))
      (then (return (i32.const 0))))
    (i32.eqz (call $uc_live_out (local.get $R))))

  ;; ---- flag liveness (per instruction, backward) ----
  ;; Consumers: a Jcc; anything that can exit (a memory access that may
  ;; deopt, a budget check before a charged transfer, seam or cut).
  (func $uc_liveness
    (local $changed i32) (local $k i32) (local $R i32) (local $j i32) (local $S i32)
    (local $out i32) (local $li i32)
    (local.set $changed (i32.const 1))
    (block $d (loop $l
      (br_if $d (i32.eqz (local.get $changed)))
      (local.set $changed (i32.const 0))
      (local.set $k (global.get $uc_nloop))
      (block $d2 (loop $l2
        (br_if $d2 (i32.eqz (local.get $k)))
        (local.set $k (i32.sub (local.get $k) (i32.const 1)))
        (local.set $R (call $uc_loop_insn (local.get $k)))
        (local.set $out (i32.const 0))
        (local.set $j (i32.const 0))
        (block $d3 (loop $l3
          (br_if $d3 (i32.ge_u (local.get $j) (call $uc_nsucc (local.get $R))))
          (local.set $S (call $uc_succ_rec (local.get $R) (local.get $j)))
          (if (local.get $S)
            (then (if (call $uc_flag (local.get $S) (i32.const 8)) (then (local.set $out (i32.const 1)))))
            (else (local.set $out (i32.const 1))))
          (local.set $j (i32.add (local.get $j) (i32.const 1)))
          (br $l3)))
        (local.set $li
          (i32.or (i32.or (call $uc_is_branch (local.get $R)) (call $uc_touches_mem (local.get $R)))
                  (i32.or (i32.or (call $uc_flag (local.get $R) (i32.const 4)) (call $uc_flag (local.get $R) (i32.const 16)))
                          (i32.and (i32.ne (local.get $out) (i32.const 0))
                                   (i32.and (i32.ne (call $uc_flag_class (local.get $R)) (i32.const 2))
                                            ;; shld/shrd imm (37) overwrites the
                                            ;; whole record and reads none of it
                                            (i32.ne (call $uc_kind (local.get $R)) (i32.const 37)))))))
        (if (i32.ne (local.get $li) (call $uc_flag (local.get $R) (i32.const 8)))
          (then
            (i32.store offset=40 (local.get $R) (i32.xor (i32.load offset=40 (local.get $R)) (i32.const 8)))
            (local.set $changed (i32.const 1))))
        (br $l2)))
      (br $l))))

  ;; ---- flag source dataflow with merge materialization ----
  ;; Flow slot F (0xA000 bytes): +0 in states (24 bytes per block: m md c cd
  ;; conflict set) +0x2800 out states (24: m md c cd - set) +0x5000 record at
  ;; end (4 per block) +0x5800 state entering each loop position (16)
  ;; +0x7800 the head's latch out states (16 each), count at +0x9FFC.
  ;; `hin` are the states entering the head from outside this copy of the
  ;; loop; `back` says whether this copy's own latches reach it.

  ;; slots 0-2 in $UOP_CSCRATCH; 3-9 (C2's later copies) in $UOP_C2SCRATCH
  (func $uc_flow_slot (param $i i32) (result i32)
    (if (i32.ge_u (local.get $i) (i32.const 3))
      (then (return (i32.add (global.get $UC_C2_FLOW)
                             (i32.mul (i32.sub (local.get $i) (i32.const 3)) (i32.const 0xA000))))))
    (i32.add (global.get $UC_FLOW) (i32.mul (local.get $i) (i32.const 0xA000))))

  (func $uc_flow (param $F i32) (param $hin i32) (param $nhin i32) (param $back i32) (result i32)
    (local $iter i32) (local $pass i32) (local $changed i32) (local $grew i32)
    (local $k i32) (local $j i32) (local $B i32) (local $cnt i32) (local $same i32)
    (local $m0 i32) (local $c0 i32) (local $md i32) (local $cd i32) (local $own i32)
    (local $I i32) (local $O i32) (local $q i32) (local $st i32) (local $conf i32) (local $nb i32)
    (local $p i32) (local $n i32)
    (local.set $nb (global.get $uc_nblk))
    (memory.fill (i32.add (local.get $F) (i32.const 0x5000)) (i32.const 0) (i32.shl (local.get $nb) (i32.const 2)))
    (block $id (loop $il
      (br_if $id (i32.ge_u (local.get $iter) (i32.const 20)))
      (local.set $k (i32.const 0))
      (block $cd (loop $cl
        (br_if $cd (i32.ge_u (local.get $k) (local.get $nb)))
        (i32.store offset=20 (i32.add (local.get $F) (i32.mul (local.get $k) (i32.const 24))) (i32.const 0))
        (i32.store offset=20 (i32.add (i32.add (local.get $F) (i32.const 0x2800)) (i32.mul (local.get $k) (i32.const 24)))
                   (i32.const 0))
        (local.set $k (i32.add (local.get $k) (i32.const 1)))
        (br $cl)))
      (local.set $pass (i32.const 0))
      (block $pd (loop $pl
        (br_if $pd (i32.ge_u (local.get $pass) (i32.const 50)))
        (local.set $changed (i32.const 0))
        (local.set $k (i32.const 0))
        (block $bd (loop $bl
          (br_if $bd (i32.ge_u (local.get $k) (local.get $nb)))
          (local.set $B (call $uc_blk (local.get $k)))
          (local.set $cnt (i32.const 0))
          (local.set $same (i32.const 1))
          (local.set $md (i32.const 0))
          (local.set $cd (i32.const 0))
          ;; A palette service arrives with architectural flags in the globals.
          ;; Merge that input normally so ordinary predecessors record flags
          ;; whenever the continuation reads them.
          (if (i32.load offset=52 (local.get $B))
            (then
              (local.set $cnt (i32.const 1))
              (local.set $m0 (global.get $UC_G))
              (local.set $c0 (global.get $UC_G))))
          (local.set $own (i32.or (i32.ne (local.get $k) (i32.const 0)) (local.get $back)))
          (if (local.get $own)
            (then
              (local.set $j (i32.const 0))
              (block $qd (loop $ql
                (br_if $qd (i32.ge_u (local.get $j) (i32.load offset=12 (local.get $B))))
                (local.set $O (i32.add (i32.add (local.get $F) (i32.const 0x2800))
                                       (i32.mul (call $uc_pred (local.get $B) (local.get $j)) (i32.const 24))))
                (if (i32.load offset=20 (local.get $O))
                  (then
                    (if (i32.eqz (local.get $cnt))
                      (then (local.set $m0 (i32.load (local.get $O))) (local.set $c0 (i32.load offset=8 (local.get $O))))
                      (else (if (i32.or (i32.ne (i32.load (local.get $O)) (local.get $m0))
                                        (i32.ne (i32.load offset=8 (local.get $O)) (local.get $c0)))
                              (then (local.set $same (i32.const 0))))))
                    (local.set $md (i32.or (local.get $md) (i32.load offset=4 (local.get $O))))
                    (local.set $cd (i32.or (local.get $cd) (i32.load offset=12 (local.get $O))))
                    (local.set $cnt (i32.add (local.get $cnt) (i32.const 1)))))
                (local.set $j (i32.add (local.get $j) (i32.const 1)))
                (br $ql)))))
          (if (i32.eqz (local.get $k))
            (then
              (local.set $j (i32.const 0))
              (block $hd (loop $hl
                (br_if $hd (i32.ge_u (local.get $j) (local.get $nhin)))
                (local.set $O (i32.add (local.get $hin) (i32.shl (local.get $j) (i32.const 4))))
                (if (i32.eqz (local.get $cnt))
                  (then (local.set $m0 (i32.load (local.get $O))) (local.set $c0 (i32.load offset=8 (local.get $O))))
                  (else (if (i32.or (i32.ne (i32.load (local.get $O)) (local.get $m0))
                                    (i32.ne (i32.load offset=8 (local.get $O)) (local.get $c0)))
                          (then (local.set $same (i32.const 0))))))
                (local.set $md (i32.or (local.get $md) (i32.load offset=4 (local.get $O))))
                (local.set $cd (i32.or (local.get $cd) (i32.load offset=12 (local.get $O))))
                (local.set $cnt (i32.add (local.get $cnt) (i32.const 1)))
                (local.set $j (i32.add (local.get $j) (i32.const 1)))
                (br $hl)))))
          (if (local.get $cnt)
            (then
              (local.set $conf (i32.const 0))
              (if (local.get $same)
                (then (global.set $uc_sm (local.get $m0)) (global.set $uc_smd (local.get $md))
                      (global.set $uc_sc (local.get $c0)) (global.set $uc_scd (local.get $cd)))
                (else
                  (global.set $uc_smd (i32.const 0)) (global.set $uc_scd (i32.const 0))
                  (if (call $uc_flag (call $uc_loop_insn (i32.load offset=4 (local.get $B))) (i32.const 8))
                    (then (global.set $uc_sm (global.get $UC_G)) (global.set $uc_sc (global.get $UC_G))
                          (local.set $conf (i32.const 1)))
                    (else (global.set $uc_sm (global.get $UC_D)) (global.set $uc_sc (global.get $UC_D))))))
              (local.set $I (i32.add (local.get $F) (i32.mul (local.get $k) (i32.const 24))))
              (if (i32.or (i32.or (i32.eqz (i32.load offset=20 (local.get $I)))
                                  (i32.ne (i32.load offset=16 (local.get $I)) (local.get $conf)))
                          (i32.or (i32.or (i32.ne (i32.load (local.get $I)) (global.get $uc_sm))
                                          (i32.ne (i32.load offset=4 (local.get $I)) (global.get $uc_smd)))
                                  (i32.or (i32.ne (i32.load offset=8 (local.get $I)) (global.get $uc_sc))
                                          (i32.ne (i32.load offset=12 (local.get $I)) (global.get $uc_scd)))))
                (then
                  (call $uc_state_store (local.get $I))
                  (i32.store offset=16 (local.get $I) (local.get $conf))
                  (i32.store offset=20 (local.get $I) (i32.const 1))
                  (local.set $changed (i32.const 1))))
              (local.set $q (i32.const 0))
              (block $sd (loop $sl
                (br_if $sd (i32.ge_u (local.get $q) (i32.load offset=8 (local.get $B))))
                (call $uc_step (call $uc_loop_insn (i32.add (i32.load offset=4 (local.get $B)) (local.get $q))))
                (local.set $q (i32.add (local.get $q) (i32.const 1)))
                (br $sl)))
              (if (i32.load (i32.add (i32.add (local.get $F) (i32.const 0x5000)) (i32.shl (local.get $k) (i32.const 2))))
                (then (call $uc_state_load (global.get $UC_MISC))))
              (local.set $O (i32.add (i32.add (local.get $F) (i32.const 0x2800)) (i32.mul (local.get $k) (i32.const 24))))
              (if (i32.or (i32.eqz (i32.load offset=20 (local.get $O)))
                          (i32.or (i32.or (i32.ne (i32.load (local.get $O)) (global.get $uc_sm))
                                          (i32.ne (i32.load offset=4 (local.get $O)) (global.get $uc_smd)))
                                  (i32.or (i32.ne (i32.load offset=8 (local.get $O)) (global.get $uc_sc))
                                          (i32.ne (i32.load offset=12 (local.get $O)) (global.get $uc_scd)))))
                (then
                  (call $uc_state_store (local.get $O))
                  (i32.store offset=20 (local.get $O) (i32.const 1))
                  (local.set $changed (i32.const 1))))))
          (local.set $k (i32.add (local.get $k) (i32.const 1)))
          (br $bl)))
        (br_if $pd (i32.eqz (local.get $changed)))
        (local.set $pass (i32.add (local.get $pass) (i32.const 1)))
        (br $pl)))
      ;; A live merge whose inputs disagree becomes 'G': every predecessor in
      ;; this copy that does not already leave the globals current records
      ;; its flags at its end.
      (local.set $grew (i32.const 0))
      (local.set $k (i32.const 0))
      (block $gd (loop $gl
        (br_if $gd (i32.ge_u (local.get $k) (local.get $nb)))
        (local.set $I (i32.add (local.get $F) (i32.mul (local.get $k) (i32.const 24))))
        (if (i32.and (i32.ne (i32.load offset=20 (local.get $I)) (i32.const 0))
                     (i32.and (i32.ne (i32.load offset=16 (local.get $I)) (i32.const 0))
                              (i32.or (i32.ne (local.get $k) (i32.const 0)) (local.get $back))))
          (then
            (local.set $B (call $uc_blk (local.get $k)))
            (local.set $j (i32.const 0))
            (block $rd (loop $rl
              (br_if $rd (i32.ge_u (local.get $j) (i32.load offset=12 (local.get $B))))
              (local.set $p (call $uc_pred (local.get $B) (local.get $j)))
              (local.set $O (i32.add (i32.add (local.get $F) (i32.const 0x2800)) (i32.mul (local.get $p) (i32.const 24))))
              (local.set $q (i32.add (i32.add (local.get $F) (i32.const 0x5000)) (i32.shl (local.get $p) (i32.const 2))))
              (if (i32.and (i32.and (i32.ne (i32.load offset=20 (local.get $O)) (i32.const 0))
                                    (i32.ne (i32.load (local.get $O)) (global.get $UC_G)))
                           (i32.eqz (i32.load (local.get $q))))
                (then (i32.store (local.get $q) (i32.const 1)) (local.set $grew (i32.const 1))))
              (local.set $j (i32.add (local.get $j) (i32.const 1)))
              (br $rl)))))
        (local.set $k (i32.add (local.get $k) (i32.const 1)))
        (br $gl)))
      (br_if $id (i32.eqz (local.get $grew)))
      (local.set $iter (i32.add (local.get $iter) (i32.const 1)))
      (br $il)))
    ;; the state entering each instruction
    (local.set $k (i32.const 0))
    (block $ed (loop $el
      (br_if $ed (i32.ge_u (local.get $k) (local.get $nb)))
      (local.set $B (call $uc_blk (local.get $k)))
      (local.set $I (i32.add (local.get $F) (i32.mul (local.get $k) (i32.const 24))))
      (if (i32.eqz (i32.load offset=20 (local.get $I))) (then (return (i32.const 0))))
      (call $uc_state_load (local.get $I))
      (local.set $q (i32.const 0))
      (block $sd2 (loop $sl2
        (br_if $sd2 (i32.ge_u (local.get $q) (i32.load offset=8 (local.get $B))))
        (local.set $n (i32.add (i32.load offset=4 (local.get $B)) (local.get $q)))
        (call $uc_state_store (i32.add (i32.add (local.get $F) (i32.const 0x5800)) (i32.shl (local.get $n) (i32.const 4))))
        (call $uc_step (call $uc_loop_insn (local.get $n)))
        (local.set $q (i32.add (local.get $q) (i32.const 1)))
        (br $sl2)))
      (local.set $k (i32.add (local.get $k) (i32.const 1)))
      (br $el)))
    ;; the head's latch out states
    (local.set $B (call $uc_blk (i32.const 0)))
    (local.set $n (i32.const 0))
    (local.set $j (i32.const 0))
    (block $ld (loop $ll
      (br_if $ld (i32.ge_u (local.get $j) (i32.load offset=12 (local.get $B))))
      (local.set $O (i32.add (i32.add (local.get $F) (i32.const 0x2800))
                             (i32.mul (call $uc_pred (local.get $B) (local.get $j)) (i32.const 24))))
      (if (i32.load offset=20 (local.get $O))
        (then
          (memory.copy (i32.add (i32.add (local.get $F) (i32.const 0x7800)) (i32.shl (local.get $n) (i32.const 4)))
                       (local.get $O) (i32.const 16))
          (local.set $n (i32.add (local.get $n) (i32.const 1)))))
      (local.set $j (i32.add (local.get $j) (i32.const 1)))
      (br $ll)))
    (i32.store (i32.add (local.get $F) (i32.const 0x9FFC)) (local.get $n))
    (i32.const 1))

  ;; Does any predecessor of the head record its flags at its end in slot F?
  (func $uc_head_pred_rec (param $F i32) (result i32)
    (local $B i32) (local $j i32)
    (local.set $B (call $uc_blk (i32.const 0)))
    (block $d (loop $l
      (br_if $d (i32.ge_u (local.get $j) (i32.load offset=12 (local.get $B))))
      (if (i32.load (i32.add (i32.add (local.get $F) (i32.const 0x5000))
                             (i32.shl (call $uc_pred (local.get $B) (local.get $j)) (i32.const 2))))
        (then (return (i32.const 1))))
      (local.set $j (i32.add (local.get $j) (i32.const 1)))
      (br $l)))
    (i32.const 0))

  ;; -------------------------------------------------------- the emitter --
  ;; Ops stay symbolic until encoding. An argument is an i64: bits 56-59 its
  ;; type (1 number, 2 guest register, 3 temp, 4 pooled constant, 5 code
  ;; label, 6 window slot), bits 32-39 a temp tag or label kind, bits 0-31 the
  ;; value. Label kinds: 1 block of the peeled copy, 2 block of the steady
  ;; copy, 3/4 their seams, 5 stub, 6 a stub's taken arm, 7 a forward label
  ;; inside one instruction ($uc_nlocal).
  ;; Item stream: [code, nargs, args (8 bytes each)]; a label is code -1 with
  ;; its key as the one argument.

  (func $uc_aN (param $v i32) (result i64)
    (i64.or (i64.const 0x0100000000000000) (i64.extend_i32_u (local.get $v))))
  (func $uc_aR (param $r i32) (result i64)
    (i64.or (i64.const 0x0200000000000000) (i64.extend_i32_u (local.get $r))))
  (func $uc_aT (param $tag i32) (param $v i32) (result i64)
    (i64.or (i64.or (i64.const 0x0300000000000000) (i64.shl (i64.extend_i32_u (local.get $tag)) (i64.const 32)))
            (i64.extend_i32_u (local.get $v))))
  (func $uc_aC (param $v i32) (result i64)
    (i64.or (i64.const 0x0400000000000000) (i64.extend_i32_u (local.get $v))))
  (func $uc_aL (param $kind i32) (param $v i32) (result i64)
    (i64.or (i64.or (i64.const 0x0500000000000000) (i64.shl (i64.extend_i32_u (local.get $kind)) (i64.const 32)))
            (i64.extend_i32_u (local.get $v))))
  (func $uc_aW (param $v i32) (result i64)
    (i64.or (i64.const 0x0600000000000000) (i64.extend_i32_u (local.get $v))))
  ;; aM: an MMX cell of $MMX_FILE (0-7 MMn, 8 the staging cell).
  (func $uc_aM (param $v i32) (result i64)
    (i64.or (i64.const 0x0700000000000000) (i64.extend_i32_u (local.get $v))))
  (func $uc_atype (param $a i64) (result i32)
    (i32.wrap_i64 (i64.shr_u (local.get $a) (i64.const 56))))

  (func $uc_emit (param $code i32) (param $n i32)
      (param $a1 i64) (param $a2 i64) (param $a3 i64) (param $a4 i64)
      (param $a5 i64) (param $a6 i64) (param $a7 i64)
    (local $p i32)
    (if (i32.gt_u (i32.add (global.get $uc_nitems) (i32.add (i32.const 8) (i32.shl (local.get $n) (i32.const 3))))
                  (global.get $UC_ITEMS_BYTES))
      (then (call $uc_fail (i32.const 26)) (return)))
    (global.set $uc_last_at (global.get $uc_nitems))
    (local.set $p (i32.add (global.get $UC_ITEMS) (global.get $uc_nitems)))
    (i32.store (local.get $p) (local.get $code))
    (i32.store offset=4 (local.get $p) (local.get $n))
    (i64.store offset=8 (local.get $p) (local.get $a1))
    (i64.store offset=16 (local.get $p) (local.get $a2))
    (i64.store offset=24 (local.get $p) (local.get $a3))
    (i64.store offset=32 (local.get $p) (local.get $a4))
    (i64.store offset=40 (local.get $p) (local.get $a5))
    (i64.store offset=48 (local.get $p) (local.get $a6))
    (i64.store offset=56 (local.get $p) (local.get $a7))
    (global.set $uc_nitems (i32.add (global.get $uc_nitems) (i32.add (i32.const 8) (i32.shl (local.get $n) (i32.const 3)))))
    (if (i32.ge_s (local.get $code) (i32.const 0))
      (then (global.set $uc_nops (i32.add (global.get $uc_nops) (i32.const 1))))))

  ;; ESP += d after a push's store (d -4) or a pop's load (d 4).
  ;; --uop-opt 0x20000000 PPF: when the item just emitted is that very
  ;; access -- STX32 / LDX32 at [ESP + 0, idx none] with disp -4 / 0 (a
  ;; pop not into ESP) -- it becomes 07d's 117 PUSH32 / 118 POP32, the
  ;; access and the ESP step in one op, and no ADDI follows. Same 7-word
  ;; layout, same window and deopt stub; the op moves ESP only after the
  ;; access succeeded, so a miss or deopt leaves what the pair left there.
  ;; A push or pop whose access is not that item (aggressive-stack or
  ;; forwarded temps, an M1 hit) keeps the ADDI.
  (func $uc_esp_step (param $d i32)
    (local $p i32)
    (if (i32.and
          (i32.and (i32.ne (i32.and (global.get $uop_opt) (i32.shl (i32.const 1) (i32.const 29))) (i32.const 0))
                   (i32.ge_s (global.get $uc_last_at) (i32.const 0)))
          (i32.eq (i32.add (global.get $uc_last_at) (i32.const 64)) (global.get $uc_nitems)))
      (then
        (local.set $p (i32.add (global.get $UC_ITEMS) (global.get $uc_last_at)))
        (if (i32.and
              (i32.and
                (i32.and (i32.eq (i32.load (local.get $p)) (select (i32.const 38) (i32.const 33) (i32.lt_s (local.get $d) (i32.const 0))))
                         (i32.eq (i32.load offset=4 (local.get $p)) (i32.const 7)))
                (i32.and (i64.eq (i64.load offset=16 (local.get $p)) (call $uc_aR (i32.const 4)))
                         (i64.eq (i64.load offset=24 (local.get $p)) (call $uc_aC (i32.const 0)))))
              (i32.and
                (i32.and (i64.eq (i64.load offset=32 (local.get $p)) (call $uc_aN (i32.const 0)))
                         (i64.eq (i64.load offset=40 (local.get $p))
                                 (call $uc_aN (select (i32.const -4) (i32.const 0) (i32.lt_s (local.get $d) (i32.const 0))))))
                (i32.or (i32.lt_s (local.get $d) (i32.const 0))
                        (i64.ne (i64.load offset=8 (local.get $p)) (call $uc_aR (i32.const 4))))))
          (then
            (i32.store (local.get $p) (select (i32.const 117) (i32.const 118) (i32.lt_s (local.get $d) (i32.const 0))))
            (global.set $uc_n_ppf (i32.add (global.get $uc_n_ppf) (i32.const 1)))
            (return)))))
    (call $uc_o3 (i32.const 8) (call $uc_aR (i32.const 4)) (call $uc_aR (i32.const 4)) (call $uc_aN (local.get $d))))

  (func $uc_label (param $l i64)
    (call $uc_emit (i32.const -1) (i32.const 1) (local.get $l) (i64.const 0) (i64.const 0)
                   (i64.const 0) (i64.const 0) (i64.const 0) (i64.const 0)))
  (func $uc_o1 (param $c i32) (param $a i64)
    (call $uc_emit (local.get $c) (i32.const 1) (local.get $a) (i64.const 0) (i64.const 0)
                   (i64.const 0) (i64.const 0) (i64.const 0) (i64.const 0)))
  (func $uc_o2 (param $c i32) (param $a i64) (param $b i64)
    (call $uc_emit (local.get $c) (i32.const 2) (local.get $a) (local.get $b) (i64.const 0)
                   (i64.const 0) (i64.const 0) (i64.const 0) (i64.const 0)))
  (func $uc_o3 (param $c i32) (param $a i64) (param $b i64) (param $d i64)
    (call $uc_emit (local.get $c) (i32.const 3) (local.get $a) (local.get $b) (local.get $d)
                   (i64.const 0) (i64.const 0) (i64.const 0) (i64.const 0)))
  (func $uc_o4 (param $c i32) (param $a i64) (param $b i64) (param $d i64) (param $e i64)
    (call $uc_emit (local.get $c) (i32.const 4) (local.get $a) (local.get $b) (local.get $d)
                   (local.get $e) (i64.const 0) (i64.const 0) (i64.const 0)))
  (func $uc_o5 (param $c i32) (param $a i64) (param $b i64) (param $d i64) (param $e i64) (param $f i64)
    (call $uc_emit (local.get $c) (i32.const 5) (local.get $a) (local.get $b) (local.get $d)
                   (local.get $e) (local.get $f) (i64.const 0) (i64.const 0)))

  (func $uc_scratch (result i64)
    (global.set $uc_nscr (i32.add (global.get $uc_nscr) (i32.const 1)))
    (call $uc_aT (i32.const 13) (i32.sub (global.get $uc_nscr) (i32.const 1))))

  (func $uc_win (param $o i32) (param $store i32) (result i64)
    (local $k i64) (local $id i32)
    (local.set $k
      (i64.or (i64.extend_i32_u (i32.shr_s (i32.load offset=16 (local.get $o)) (i32.const 12)))
              (i64.shl (i64.extend_i32_u
                         (i32.or (i32.or (i32.add (i32.load offset=4 (local.get $o)) (i32.const 1))
                                         (i32.shl (i32.add (i32.load offset=8 (local.get $o)) (i32.const 1)) (i32.const 4)))
                                 (i32.or (i32.shl (i32.load offset=12 (local.get $o)) (i32.const 8))
                                         (i32.shl (local.get $store) (i32.const 10)))))
                       (i64.const 32))))
    (local.set $id (call $uc_hm_get (global.get $UC_HM_WIN) (local.get $k)))
    (if (i32.lt_s (local.get $id) (i32.const 0))
      (then (local.set $id (global.get $uc_nwin))
            (call $uc_hm_put (global.get $UC_HM_WIN) (local.get $k) (local.get $id))
            (global.set $uc_nwin (i32.add (global.get $uc_nwin) (i32.const 1)))))
    (call $uc_aW (local.get $id)))

  ;; ---- demand: the snapshots, CF values and overflow values some consumer
  ;; asked for; they persist across emission rounds. Key: kind<<40 | name<<32
  ;; | producer address (kind 1 snap with name 1 A 2 B 3 R, 2 cfv, 3 ofv).
  (func $uc_dkey (param $kind i32) (param $name i32) (param $a i32) (result i64)
    (i64.or (i64.or (i64.shl (i64.extend_i32_u (local.get $kind)) (i64.const 40))
                    (i64.shl (i64.extend_i32_u (local.get $name)) (i64.const 32)))
            (i64.extend_i32_u (local.get $a))))
  (func $uc_demand_add (param $kind i32) (param $name i32) (param $a i32)
    (call $uc_hm_put (global.get $UC_HM_DEM) (call $uc_dkey (local.get $kind) (local.get $name) (local.get $a)) (i32.const 1)))
  (func $uc_demand_has (param $kind i32) (param $name i32) (param $a i32) (result i32)
    (i32.ge_s (call $uc_hm_get (global.get $UC_HM_DEM) (call $uc_dkey (local.get $kind) (local.get $name) (local.get $a)))
              (i32.const 0)))

  ;; ---- values ----
  ;; valOf: a vreg holding ref's value at width w, zero- or sign-extended,
  ;; emitting whatever ops that takes.
  (func $uc_valof (param $r i32) (param $w i32) (param $sg i32) (result i64)
    (local $v i32) (local $src i64) (local $t i64)
    (if (i32.eq (i32.load (local.get $r)) (i32.const 2))
      (then
        (local.set $v (i32.load offset=4 (local.get $r)))
        (if (i32.eq (local.get $w) (i32.const 8))
          (then (local.set $v (select (call $imp_sx8 (local.get $v)) (i32.and (local.get $v) (i32.const 0xFF)) (local.get $sg)))))
        (if (i32.eq (local.get $w) (i32.const 16))
          (then (local.set $v (select (call $win16_short (local.get $v)) (i32.and (local.get $v) (i32.const 0xFFFF)) (local.get $sg)))))
        (return (call $uc_aC (local.get $v)))))
    (local.set $src
      (if (result i64) (i32.eqz (i32.load (local.get $r)))
        (then (call $uc_aR (i32.load offset=4 (local.get $r))))
        (else (call $uc_aT (i32.load offset=8 (local.get $r)) (i32.load offset=4 (local.get $r))))))
    (if (i32.and (i32.eqz (i32.load offset=12 (local.get $r))) (i32.eq (local.get $w) (i32.const 32)))
      (then (return (local.get $src))))
    (if (i32.eq (i32.load offset=12 (local.get $r)) (i32.const 3))
      (then (local.set $t (call $uc_scratch))
            (call $uc_o2 (i32.const 60) (local.get $t) (local.get $src))
            (local.set $src (local.get $t))))
    (if (i32.eq (local.get $w) (i32.const 32)) (then (return (local.get $src))))
    (if (i32.and (i32.eq (i32.load offset=16 (local.get $r)) (local.get $w)) (i32.eqz (local.get $sg)))
      (then (return (local.get $src))))
    (local.set $t (call $uc_scratch))
    (if (i32.eq (local.get $w) (i32.const 8))
      (then
        (if (local.get $sg)
          (then (call $uc_o2 (i32.const 47) (local.get $t) (local.get $src)))
          (else (call $uc_o3 (i32.const 9) (local.get $t) (local.get $src) (call $uc_aN (i32.const 0xFF))))))
      (else
        (if (local.get $sg)
          (then (call $uc_o2 (i32.const 48) (local.get $t) (local.get $src)))
          (else (call $uc_o3 (i32.const 9) (local.get $t) (local.get $src) (call $uc_aN (i32.const 0xFFFF)))))))
    (local.get $t))

  ;; rawOf: the raw 32-bit vreg an operand's low bits live in (no masking):
  ;; enough for add/sub/and/or/xor whose result is masked or merged after.
  (func $uc_rawof (param $r i32) (result i64)
    (local $src i64) (local $t i64)
    (if (i32.eq (i32.load (local.get $r)) (i32.const 2))
      (then (return (call $uc_aC (i32.load offset=4 (local.get $r))))))
    (local.set $src
      (if (result i64) (i32.eqz (i32.load (local.get $r)))
        (then (call $uc_aR (i32.load offset=4 (local.get $r))))
        (else (call $uc_aT (i32.load offset=8 (local.get $r)) (i32.load offset=4 (local.get $r))))))
    (if (i32.eq (i32.load offset=12 (local.get $r)) (i32.const 3))
      (then (local.set $t (call $uc_scratch))
            (call $uc_o2 (i32.const 60) (local.get $t) (local.get $src))
            (return (local.get $t))))
    (local.get $src))

  ;; ---- operands ----
  (func $uc_mbase (param $o i32) (result i64)
    (if (result i64) (i32.ge_s (i32.load offset=4 (local.get $o)) (i32.const 0))
      (then (call $uc_aR (i32.load offset=4 (local.get $o)))) (else (call $uc_aC (i32.const 0)))))
  (func $uc_midx (param $o i32) (result i64)
    (if (result i64) (i32.ge_s (i32.load offset=8 (local.get $o)) (i32.const 0))
      (then (call $uc_aR (i32.load offset=8 (local.get $o)))) (else (call $uc_aC (i32.const 0)))))

  ;; ==== --uop-opt F1 / F2 / C1 (docs/design/uop-optimizer-pipeline.md) ====
  ;; F2 (0x080): a pure-source load from a constant address inside a PE
  ;; section of the main image that is not IMAGE_SCN_MEM_WRITE lowers to its
  ;; value at compile time. Soundness does not rest on the section flag:
  ;; every dword folded (by a load or by F1 below) is noted here and
  ;; registered as one of the program's ranges ($uc_compile_locked), so any
  ;; guest write to it kills the program like a write to its code, as do a
  ;; VirtualProtect over it and a page release ($uop_code_write from both).
  ;; The flag only keeps mutable data from being folded and killed over and
  ;; over. A write is checked against the WRITING instance's ranges only, so
  ;; the program also records the shared fold epoch (stamp 4, read before any
  ;; dword was) and its pages join the shared fold-page set: another
  ;; instance's write bumps the epoch (07d $uop_fold_hit). Stamp 1 drops it
  ;; if LOCK_MODE (truly parallel instances) turns on.
  ;; F1 (0x040): one forward pass over the blocks in loop order. Each loop
  ;; position's entry state is {mask, 8 values}: register r is the constant
  ;; values[r] on every path when mask bit r is set. Block 0 (entered from
  ;; outside and by back edges) and any block with a predecessor at or after
  ;; it in loop order start with nothing known; others meet their
  ;; predecessors' exits (equal constants survive). ESP is never known.
  ;; C1 (0x100): a Jcc whose flag producer's operands F1 knows (32-bit
  ;; add/or/and/sub/xor/cmp/test) is a JMP to the side it always takes --
  ;; one charged block, as the Jcc was ($uc_emit_program).
  (global $UC_FOLDS i32 (region.addr $UOP_CSCRATCH 0x060A00)) ;; 64 x 4
  (global $UC_LAT   i32 (region.addr $UOP_CSCRATCH 0x061000)) ;; 401 x 36
  ;; C2 (0x400): iteration copies, each with its own lattice table. Flow
  ;; slots 3-9 and tables 0-7 in $UOP_C2SCRATCH; per-block reached flags and
  ;; two 36-byte states (meet accumulator, a copy's entry facts).
  (global $UOP_C2SCRATCH i32 (region.addr $UOP_C2SCRATCH 0))
  (global $UOP_C2SCRATCH_SIZE i32 (region.size $UOP_C2SCRATCH))
  (global $UC_C2_FLOW  i32 (region.addr $UOP_C2SCRATCH 0x000000)) ;; 7 x 0xA000
  (global $UC_LAT_TABS i32 (region.addr $UOP_C2SCRATCH 0x046000)) ;; 8 x 0x3900
  (global $UC_LAT_SEEN i32 (region.addr $UOP_C2SCRATCH 0x062800)) ;; 1 per block
  (global $UC_LAT_ACC  i32 (region.addr $UOP_C2SCRATCH 0x063000))
  (global $UC_C2_E     i32 (region.addr $UOP_C2SCRATCH 0x063040))
  ;; R2 (0x800): call contexts, 16 bytes each (+0 parent, +4 return
  ;; address, +8 depth, +12 call target), and the scan's context stack
  ;; beside $UC_WORK's addresses
  (global $UC_CTX      i32 (region.addr $UOP_C2SCRATCH 0x063100)) ;; 64 x 16
  (global $UC_WORKC    i32 (region.addr $UOP_C2SCRATCH 0x064000)) ;; 2048 x 4
  (global $UC_MAX_CTX  i32 (i32.const 48))
  (global $UC_R2_DEPTH i32 (i32.const 4))
  (global $uc_r2 (mut i32) (i32.const 0))
  (global $uc_r2_off (mut i32) (i32.const 0))
  (global $uc_nctx (mut i32) (i32.const 1))
  (global $uc_r2_head (mut i32) (i32.const 0))
  (global $uc_t_r2 (mut i32) (i32.const 0))
  (global $uc_t_r2p (mut i32) (i32.const 0))
  ;; the table $uc_lat reads: $UC_LAT, or a C2 copy's during its emission
  (global $uc_lat_tab (mut i32) (region.addr $UOP_CSCRATCH 0x061000))
  ;; C2 bounds: at most this many peeled iterations, and copies x loop
  ;; instructions at most $uc_c2_ins (set_uop_c2)
  (global $uc_c2_max (mut i32) (i32.const 4))
  (global $uc_c2_ins (mut i32) (i32.const 1200))
  ;; per attempt: the seed F1 dropped at block 0 (C2 wants copies), a retry
  ;; without C2 after a failure, and whether this attempt's program has them
  (global $uc_c2_want (mut i32) (i32.const 0))
  (global $uc_c2_off (mut i32) (i32.const 0))
  (global $uc_c2_used (mut i32) (i32.const 0))
  (global $uc_n_c2 (mut i32) (i32.const 0))
  (global $uc_t_c2 (mut i32) (i32.const 0))
  (global $uc_t_c2p (mut i32) (i32.const 0))
  ;; emitting a copy with its own table: the flags state entering its head.
  ;; A Jcc whose producer is that state's may read the previous iteration's
  ;; flags, which this table does not describe ($uc_c1_eval).
  (global $uc_c_guard (mut i32) (i32.const 0))
  (global $uc_c_hm (mut i32) (i32.const 0))
  (global $uc_c_hc (mut i32) (i32.const 0))
  (global $UC_MAX_FOLDS i32 (i32.const 64))
  (global $uc_nfold (mut i32) (i32.const 0))
  (global $uc_lat_on (mut i32) (i32.const 0))
  (global $uc_lat_v (mut i32) (i32.const 0))
  ;; S1 (0x200): the register a variant knows at entry and its value (-1:
  ;; not a variant; set only around the engine's variant compile, 07d
  ;; $uop_s1_pick), and the wish registers of the program being compiled.
  (global $uc_seed_r (mut i32) (i32.const -1))
  (global $uc_seed_v (mut i32) (i32.const 0))
  (global $uc_s1_w (mut i32) (i32.const 0))
  (global $uc_cur_R (mut i32) (i32.const 0))
  ;; per attempt, added to the totals when the program is placed
  (global $uc_n_lock (mut i32) (i32.const 0))
  (global $uc_n_sahf (mut i32) (i32.const 0))
  ;; --uop-opt2 0x80: LAHF / RDTSC service ops emitted (kind 39)
  (global $uc_n_svc39 (mut i32) (i32.const 0))
  (global $uc_n_retx (mut i32) (i32.const 0))
  ;; RETs left to the popped address (0x800 RETX): stat 16
  (global $uc_n_retd (mut i32) (i32.const 0))
  (global $uc_t_retd (mut i32) (i32.const 0))
  ;; 0x200000: calls lowered to EXITC (E8 / a guarded FF /2 whose callee the
  ;; region does not hold) and to ICHK + EXITI (class 3)
  (global $uc_n_callc (mut i32) (i32.const 0))
  (global $uc_t_callc (mut i32) (i32.const 0))
  (global $uc_n_calli (mut i32) (i32.const 0))
  (global $uc_t_calli (mut i32) (i32.const 0))
  (global $uc_n_fold (mut i32) (i32.const 0))
  (global $uc_n_cfold (mut i32) (i32.const 0))
  (global $uc_t_lock (mut i32) (i32.const 0))
  (global $uc_t_sahf (mut i32) (i32.const 0))
  (global $uc_t_retx (mut i32) (i32.const 0))
  (global $uc_t_fold (mut i32) (i32.const 0))
  (global $uc_t_cfold (mut i32) (i32.const 0))
  (global $uc_t_fs (mut i32) (i32.const 0))
  (global $uc_t_fdw (mut i32) (i32.const 0))
  ;; 07d uop_call_stat 6+k: 0 EXITC sites placed, 1 EXITI sites placed
  (func $uc_call_stat (param $k i32) (result i32)
    (if (i32.eqz (local.get $k)) (then (return (global.get $uc_t_callc))))
    (if (i32.eq (local.get $k) (i32.const 1)) (then (return (global.get $uc_t_calli))))
    (i32.const 0))
  ;; 07d uop_opt_stat 4+k: 0 LOCK/XCHG sites, 1 SAHF sites, 2 RET exits,
  ;; 3 loads folded, 4 Jcc folded, 5 FS-stamped programs, 6 dwords registered
  (func $uc_opt_stat (param $k i32) (result i32)
    (if (i32.eqz (local.get $k)) (then (return (global.get $uc_t_lock))))
    (if (i32.eq (local.get $k) (i32.const 1)) (then (return (global.get $uc_t_sahf))))
    (if (i32.eq (local.get $k) (i32.const 2)) (then (return (global.get $uc_t_retx))))
    (if (i32.eq (local.get $k) (i32.const 3)) (then (return (global.get $uc_t_fold))))
    (if (i32.eq (local.get $k) (i32.const 4)) (then (return (global.get $uc_t_cfold))))
    (if (i32.eq (local.get $k) (i32.const 5)) (then (return (global.get $uc_t_fs))))
    (if (i32.eq (local.get $k) (i32.const 6)) (then (return (global.get $uc_t_fdw))))
    ;; 10 C2 iteration copies, 11 programs with them
    (if (i32.eq (local.get $k) (i32.const 10)) (then (return (global.get $uc_t_c2))))
    (if (i32.eq (local.get $k) (i32.const 11)) (then (return (global.get $uc_t_c2p))))
    ;; 12 R2 callee contexts, 13 programs with them
    (if (i32.eq (local.get $k) (i32.const 12)) (then (return (global.get $uc_t_r2))))
    (if (i32.eq (local.get $k) (i32.const 13)) (then (return (global.get $uc_t_r2p))))
    ;; 14 Jcc read off AH after an inline SAHF (0x4000)
    (if (i32.eq (local.get $k) (i32.const 14)) (then (return (global.get $uc_t_ahcc))))
    ;; 15 loads M1 replaced by a register MOV (0x1000)
    (if (i32.eq (local.get $k) (i32.const 15)) (then (return (global.get $uc_t_m1))))
    ;; 16 RETs that leave to the popped address (0x800 RETX)
    (if (i32.eq (local.get $k) (i32.const 16)) (then (return (global.get $uc_t_retd))))
    ;; 17 RETX transfers that continued into the next program (07d $uop_ret_chain)
    (if (i32.eq (local.get $k) (i32.const 17)) (then (return (global.get $uop_ret_chains))))
    ;; 18 V2c FNSTSW+SAHF pairs fused into XSWSAHF (0x10000), 19 C3 block-end
    ;; records moved onto the one edge that needs them or dropped (0x40000),
    ;; 20 C3 records whose operand arithmetic went into the record op (0x20000)
    (if (i32.eq (local.get $k) (i32.const 18)) (then (return (global.get $uc_t_v2c))))
    (if (i32.eq (local.get $k) (i32.const 19)) (then (return (global.get $uc_t_c3e))))
    (if (i32.eq (local.get $k) (i32.const 20)) (then (return (global.get $uc_t_c3r))))
    ;; 21 X87CB compare-branch sites marked (0x100000)
    (if (i32.eq (local.get $k) (i32.const 21)) (then (return (global.get $uc_t_x87cb))))
    ;; 22 of the M1 MOVs, those forwarded from a store (M2, 0x1000000)
    (if (i32.eq (local.get $k) (i32.const 22)) (then (return (global.get $uc_t_m2))))
    ;; 23 block labels M2 carried M1's table across
    (if (i32.eq (local.get $k) (i32.const 23)) (then (return (global.get $uc_t_m2c))))
    ;; 24 push/pop pairs fused into PUSH32 / POP32 (0x20000000 PPF)
    (if (i32.eq (local.get $k) (i32.const 24)) (then (return (global.get $uc_t_ppf))))
    (i32.const 0))
  ;; --uop-opt 0x002's RET exit, under the branch clock only. The exit
  ;; deopts to the RET mid-block on every entry, and threaded code resuming
  ;; there makes a block head at the RET; the block clock charges the cut
  ;; that head later causes, which tier-off threaded code never makes
  ;; (test-uop-compiler.js trace-callee under UOP_OPT=0x2). The branch clock
  ;; charges transfers only, so it is exact there. Stamp 8 drops such a
  ;; program if the clock is switched off after it compiled.
  (func $uc_retx_on (result i32)
    (i32.and (i32.ne (i32.and (global.get $uop_opt) (i32.const 2)) (i32.const 0))
             (i32.ne (global.get $branch_clock) (i32.const 0))))
  ;; A RET with no named return address is kept: on the branch clock, or on
  ;; the block clock when 0x800 RETX pops it and leaves to the popped address
  ;; (the threaded RET's own transfer, so no head at the RET). Where RETX
  ;; cannot be emitted off the branch clock, $uc_emit_ret declines.
  (func $uc_retx_ok (result i32)
    (i32.or (call $uc_retx_on)
            (i32.and (i32.eq (i32.and (global.get $uop_opt) (i32.const 0x802)) (i32.const 0x802))
                     (i32.eqz (global.get $uc_aggr)))))

  (func $uc_opt_reset
    (global.set $uc_nfold (i32.const 0))
    (global.set $uc_lat_on (i32.const 0))
    (global.set $uc_cur_R (i32.const 0))
    (global.set $uc_st_lock (i32.const 0))
    (global.set $uc_st_fs (i32.const 0))
    (global.set $uc_n_lock (i32.const 0))
    (global.set $uc_n_sahf (i32.const 0))
    (global.set $uc_n_m1 (i32.const 0))
    (global.set $uc_n_ppf (i32.const 0))
    (global.set $uc_n_m2 (i32.const 0))
    (global.set $uc_n_m2c (i32.const 0))
    (global.set $uc_n_ahcc (i32.const 0))
    (global.set $uc_sahf_next (i32.const 0))
    (global.set $uc_n_v2c (i32.const 0))
    (global.set $uc_v2c_eip (i32.const 0))
    (global.set $uc_cb_at (i32.const -1))
    (global.set $uc_cb_sw (i32.const -1))
    (global.set $uc_cb_143 (i32.const -1))
    (global.set $uc_n_x87cb (i32.const 0))
    (global.set $uc_lo_at (i32.const -1))
    (global.set $uc_n_c3e (i32.const 0))
    (global.set $uc_n_c3r (i32.const 0))
    (global.set $uc_n_retx (i32.const 0))
    (global.set $uc_n_retd (i32.const 0))
    (global.set $uc_n_callc (i32.const 0))
    (global.set $uc_n_calli (i32.const 0))
    (global.set $uc_n_fold (i32.const 0))
    (global.set $uc_n_cfold (i32.const 0))
    (global.set $uc_lat_tab (global.get $UC_LAT))
    (global.set $uc_c2_want (i32.const 0))
    (global.set $uc_c2_used (i32.const 0))
    (global.set $uc_n_c2 (i32.const 0))
    (global.set $uc_c_guard (i32.const 0)))
  ;; Is [a, a+4) inside one non-writable section of the main image?
  (func $uc_ro_addr (param $a i32) (result i32)
    (local $pe i32) (local $n i32) (local $s i32) (local $i i32) (local $lo i32)
    (if (i32.eqz (global.get $image_base)) (then (return (i32.const 0))))
    (if (i32.lt_u (local.get $a) (global.get $image_base)) (then (return (i32.const 0))))
    (if (i32.ne (call $gl16 (global.get $image_base)) (i32.const 0x5A4D)) (then (return (i32.const 0))))
    (local.set $pe (i32.add (global.get $image_base) (call $gl32 (i32.add (global.get $image_base) (i32.const 0x3C)))))
    (if (i32.ne (call $gl32 (local.get $pe)) (i32.const 0x4550)) (then (return (i32.const 0))))
    (local.set $n (call $gl16 (i32.add (local.get $pe) (i32.const 6))))
    (if (i32.gt_u (local.get $n) (i32.const 96)) (then (return (i32.const 0))))
    (local.set $s (i32.add (i32.add (local.get $pe) (i32.const 24)) (call $gl16 (i32.add (local.get $pe) (i32.const 20)))))
    (block $d (loop $l
      (br_if $d (i32.ge_u (local.get $i) (local.get $n)))
      (local.set $lo (i32.add (global.get $image_base) (call $gl32 (i32.add (local.get $s) (i32.const 12)))))
      (if (i32.and (i32.ge_u (local.get $a) (local.get $lo))
                   (i32.le_u (i32.add (local.get $a) (i32.const 4))
                             (i32.add (local.get $lo) (call $gl32 (i32.add (local.get $s) (i32.const 8))))))
        (then (return (i32.eqz (i32.and (call $gl32 (i32.add (local.get $s) (i32.const 36))) (i32.const 0x80000000))))))
      (local.set $s (i32.add (local.get $s) (i32.const 40)))
      (local.set $i (i32.add (local.get $i) (i32.const 1)))
      (br $l)))
    (i32.const 0))
  ;; May a load of w bits at a be folded? Notes its dword (deduplicated).
  (func $uc_fold_ok (param $a i32) (param $w i32) (result i32)
    (local $d i32) (local $k i32)
    (if (i32.eqz (i32.and (global.get $uop_opt) (i32.const 0x80))) (then (return (i32.const 0))))
    (if (i32.ne (i32.load (global.get $LOCK_MODE)) (i32.const 0)) (then (return (i32.const 0))))
    ;; a load that straddles two dwords is not folded
    (if (i32.gt_u (i32.add (i32.and (local.get $a) (i32.const 3)) (i32.shr_u (local.get $w) (i32.const 3)))
                  (i32.const 4))
      (then (return (i32.const 0))))
    (local.set $d (i32.and (local.get $a) (i32.const -4)))
    (if (i32.eqz (call $uc_ro_addr (local.get $d))) (then (return (i32.const 0))))
    (if (call $uop_fold_was_written (local.get $d)) (then (return (i32.const 0))))
    (block $new (loop $l
      (br_if $new (i32.ge_u (local.get $k) (global.get $uc_nfold)))
      (if (i32.eq (i32.load (i32.add (global.get $UC_FOLDS) (i32.shl (local.get $k) (i32.const 2)))) (local.get $d))
        (then (return (i32.const 1))))
      (local.set $k (i32.add (local.get $k) (i32.const 1)))
      (br $l)))
    (if (i32.ge_u (global.get $uc_nfold) (global.get $UC_MAX_FOLDS)) (then (return (i32.const 0))))
    (i32.store (i32.add (global.get $UC_FOLDS) (i32.shl (global.get $uc_nfold) (i32.const 2))) (local.get $d))
    (global.set $uc_nfold (i32.add (global.get $uc_nfold) (i32.const 1)))
    (i32.const 1))
  ;; The value a folded load of w bits at a produces (zero- or sign-extended).
  (func $uc_fold_val (param $a i32) (param $w i32) (param $sg i32) (result i32)
    (local $v i32)
    (local.set $v (call $gl32 (local.get $a)))
    (if (i32.eq (local.get $w) (i32.const 16))
      (then (local.set $v (select (call $win16_short (local.get $v)) (i32.and (local.get $v) (i32.const 0xFFFF)) (local.get $sg)))))
    (if (i32.eq (local.get $w) (i32.const 8))
      (then (local.set $v (select (call $imp_sx8 (local.get $v)) (i32.and (local.get $v) (i32.const 0xFF)) (local.get $sg)))))
    (local.get $v))

  (func $uc_lat (param $pos i32) (result i32)
    (i32.add (global.get $uc_lat_tab) (i32.mul (local.get $pos) (i32.const 36))))
  ;; Operand o's value in state S, into $uc_lat_v: an immediate, a known
  ;; 32-bit register, or a 32-bit load F2 may fold at a known address.
  (func $uc_lat_val (param $S i32) (param $o i32) (result i32)
    (local $t i32) (local $r i32)
    (local.set $t (i32.load (local.get $o)))
    (if (i32.eq (local.get $t) (i32.const 3))
      (then (global.set $uc_lat_v (i32.load offset=16 (local.get $o))) (return (i32.const 1))))
    (if (i32.eq (local.get $t) (i32.const 1))
      (then
        (local.set $r (i32.load offset=4 (local.get $o)))
        (if (i32.or (i32.ne (i32.load offset=8 (local.get $o)) (i32.const 0))
                    (i32.ne (i32.load offset=20 (local.get $o)) (i32.const 32)))
          (then (return (i32.const 0))))
        (if (i32.eqz (i32.and (i32.load (local.get $S)) (i32.shl (i32.const 1) (local.get $r))))
          (then (return (i32.const 0))))
        (global.set $uc_lat_v (i32.load offset=4 (i32.add (local.get $S) (i32.shl (local.get $r) (i32.const 2)))))
        (return (i32.const 1))))
    (if (i32.and (i32.eq (local.get $t) (i32.const 2)) (i32.eq (i32.load offset=20 (local.get $o)) (i32.const 32)))
      (then
        (if (i32.eqz (call $uc_lat_addr (local.get $S) (local.get $o))) (then (return (i32.const 0))))
        (if (i32.eqz (call $uc_fold_ok (global.get $uc_lat_v) (i32.const 32))) (then (return (i32.const 0))))
        (global.set $uc_lat_v (call $gl32 (global.get $uc_lat_v)))
        (return (i32.const 1))))
    (i32.const 0))
  ;; As $uc_lat_val at any width: a known register's low word, low byte or
  ;; high byte, and an 8/16/32-bit load F2 may fold, zero-extended.
  (func $uc_lat_valw (param $S i32) (param $o i32) (result i32)
    (local $t i32) (local $r i32) (local $p i32) (local $w i32) (local $v i32)
    (local.set $t (i32.load (local.get $o)))
    (local.set $w (i32.load offset=20 (local.get $o)))
    (if (i32.eq (local.get $t) (i32.const 3))
      (then (global.set $uc_lat_v (i32.load offset=16 (local.get $o))) (return (i32.const 1))))
    (if (i32.eq (local.get $t) (i32.const 1))
      (then
        (local.set $r (i32.load offset=4 (local.get $o)))
        (local.set $p (i32.load offset=8 (local.get $o)))
        (if (i32.or (i32.gt_u (local.get $p) (i32.const 3)) (i32.ge_u (local.get $r) (i32.const 8)))
          (then (return (i32.const 0))))
        ;; mask bit 8+r: only r's low byte is known (a byte MOV into an
        ;; unknown register), enough for a low-byte operand
        (if (i32.eqz (i32.and (i32.load (local.get $S)) (i32.shl (i32.const 1) (local.get $r))))
          (then (if (i32.or (i32.ne (local.get $p) (i32.const 2))
                            (i32.eqz (i32.and (i32.load (local.get $S)) (i32.shl (i32.const 0x100) (local.get $r)))))
                  (then (return (i32.const 0))))))
        (local.set $v (i32.load offset=4 (i32.add (local.get $S) (i32.shl (local.get $r) (i32.const 2)))))
        (if (i32.eq (local.get $p) (i32.const 1)) (then (local.set $v (i32.and (local.get $v) (i32.const 0xFFFF)))))
        (if (i32.eq (local.get $p) (i32.const 2)) (then (local.set $v (i32.and (local.get $v) (i32.const 0xFF)))))
        (if (i32.eq (local.get $p) (i32.const 3))
          (then (local.set $v (i32.and (i32.shr_u (local.get $v) (i32.const 8)) (i32.const 0xFF)))))
        (global.set $uc_lat_v (local.get $v))
        (return (i32.const 1))))
    (if (i32.eq (local.get $t) (i32.const 2))
      (then
        (if (i32.eqz (i32.or (i32.eq (local.get $w) (i32.const 32))
                             (i32.or (i32.eq (local.get $w) (i32.const 16)) (i32.eq (local.get $w) (i32.const 8)))))
          (then (return (i32.const 0))))
        (if (i32.eqz (call $uc_lat_addr (local.get $S) (local.get $o))) (then (return (i32.const 0))))
        (if (i32.eqz (call $uc_fold_ok (global.get $uc_lat_v) (local.get $w))) (then (return (i32.const 0))))
        (global.set $uc_lat_v (call $uc_fold_val (global.get $uc_lat_v) (local.get $w) (i32.const 0)))
        (return (i32.const 1))))
    (i32.const 0))
  ;; Full register value pv with part p (1 low word, 2 low byte, 3 high
  ;; byte) replaced by x.
  (func $uc_merge_part (param $pv i32) (param $x i32) (param $p i32) (result i32)
    (if (i32.eq (local.get $p) (i32.const 1))
      (then (return (i32.or (i32.and (local.get $pv) (i32.const 0xFFFF0000)) (i32.and (local.get $x) (i32.const 0xFFFF))))))
    (if (i32.eq (local.get $p) (i32.const 2))
      (then (return (i32.or (i32.and (local.get $pv) (i32.const 0xFFFFFF00)) (i32.and (local.get $x) (i32.const 0xFF))))))
    (i32.or (i32.and (local.get $pv) (i32.const 0xFFFF00FF))
            (i32.shl (i32.and (local.get $x) (i32.const 0xFF)) (i32.const 8))))
  ;; Memory operand o's address in state S, into $uc_lat_v.
  (func $uc_lat_addr (param $S i32) (param $o i32) (result i32)
    (local $a i32) (local $b i32) (local $x i32)
    (local.set $a (i32.load offset=16 (local.get $o)))
    (local.set $b (i32.load offset=4 (local.get $o)))
    (local.set $x (i32.load offset=8 (local.get $o)))
    (if (i32.ge_s (local.get $b) (i32.const 0))
      (then
        (if (i32.eqz (i32.and (i32.load (local.get $S)) (i32.shl (i32.const 1) (local.get $b))))
          (then (return (i32.const 0))))
        (local.set $a (i32.add (local.get $a)
          (i32.load offset=4 (i32.add (local.get $S) (i32.shl (local.get $b) (i32.const 2))))))))
    (if (i32.ge_s (local.get $x) (i32.const 0))
      (then
        (if (i32.eqz (i32.and (i32.load (local.get $S)) (i32.shl (i32.const 1) (local.get $x))))
          (then (return (i32.const 0))))
        (local.set $a (i32.add (local.get $a)
          (i32.shl (i32.load offset=4 (i32.add (local.get $S) (i32.shl (local.get $x) (i32.const 2))))
                   (i32.load offset=12 (local.get $o)))))))
    (global.set $uc_lat_v (local.get $a))
    (i32.const 1))
  ;; State S through instruction R, in place.
  (func $uc_lat_xfer (param $S i32) (param $R i32)
    (local $k i32) (local $O0 i32) (local $O1 i32) (local $d i32) (local $ok i32) (local $v i32)
    (local $a i32) (local $op i32) (local $pd i32) (local $pv i32) (local $lo8 i32) (local $wm i32)
    (local.set $k (call $uc_kind (local.get $R)))
    (local.set $O0 (i32.add (local.get $R) (i32.const 56)))
    (local.set $O1 (i32.add (local.get $R) (i32.const 80)))
    (local.set $d (i32.const -1))
    (if (i32.and (i32.and (i32.eq (i32.load (local.get $O0)) (i32.const 1))
                          (i32.eqz (i32.load offset=8 (local.get $O0))))
                 (i32.eq (i32.load offset=20 (local.get $O0)) (i32.const 32)))
      (then
        (local.set $d (i32.load offset=4 (local.get $O0)))
        (if (i32.eq (local.get $k) (i32.const 5))
          (then (local.set $ok (call $uc_lat_val (local.get $S) (local.get $O1)))
                (local.set $v (global.get $uc_lat_v))))
        (if (i32.eq (local.get $k) (i32.const 6))
          (then (local.set $ok (call $uc_lat_addr (local.get $S) (local.get $O1)))
                (local.set $v (global.get $uc_lat_v))))
        (if (i32.or (i32.eq (local.get $k) (i32.const 2)) (i32.eq (local.get $k) (i32.const 3)))
          (then (local.set $ok (call $uc_lat_val (local.get $S) (local.get $O0)))
                (local.set $v (i32.add (global.get $uc_lat_v)
                                       (select (i32.const 1) (i32.const -1) (i32.eq (local.get $k) (i32.const 2)))))))
        (if (i32.eq (local.get $k) (i32.const 1))
          (then
            (local.set $op (i32.load offset=12 (local.get $R)))
            (if (i32.and (i32.or (i32.eq (local.get $op) (i32.const 5)) (i32.eq (local.get $op) (i32.const 6)))
                         (i32.and (i32.eq (i32.load (local.get $O1)) (i32.const 1))
                                  (i32.and (i32.eqz (i32.load offset=8 (local.get $O1)))
                                           (i32.eq (i32.load offset=4 (local.get $O1)) (local.get $d)))))
              (then (local.set $ok (i32.const 1)) (local.set $v (i32.const 0)))
              (else
                (if (i32.or (i32.or (i32.eqz (local.get $op)) (i32.eq (local.get $op) (i32.const 1)))
                            (i32.or (i32.eq (local.get $op) (i32.const 4))
                                    (i32.or (i32.eq (local.get $op) (i32.const 5)) (i32.eq (local.get $op) (i32.const 6)))))
                  (then
                    (if (call $uc_lat_val (local.get $S) (local.get $O0))
                      (then
                        (local.set $a (global.get $uc_lat_v))
                        (if (call $uc_lat_val (local.get $S) (local.get $O1))
                          (then
                            (local.set $ok (i32.const 1))
                            (local.set $v (global.get $uc_lat_v))
                            (if (i32.eqz (local.get $op)) (then (local.set $v (i32.add (local.get $a) (local.get $v)))))
                            (if (i32.eq (local.get $op) (i32.const 1)) (then (local.set $v (i32.or (local.get $a) (local.get $v)))))
                            (if (i32.eq (local.get $op) (i32.const 4)) (then (local.set $v (i32.and (local.get $a) (local.get $v)))))
                            (if (i32.eq (local.get $op) (i32.const 5)) (then (local.set $v (i32.sub (local.get $a) (local.get $v)))))
                            (if (i32.eq (local.get $op) (i32.const 6)) (then (local.set $v (i32.xor (local.get $a) (local.get $v)))))))))))))))))
    ;; a MOV into part of a known register: the merge is known
    (if (i32.and (i32.eq (local.get $k) (i32.const 5))
                 (i32.and (i32.eq (i32.load (local.get $O0)) (i32.const 1))
                          (i32.and (i32.ge_u (i32.load offset=8 (local.get $O0)) (i32.const 1))
                                   (i32.le_u (i32.load offset=8 (local.get $O0)) (i32.const 3)))))
      (then
        (local.set $pd (i32.load offset=4 (local.get $O0)))
        (if (i32.and (i32.eq (i32.load offset=8 (local.get $O0)) (i32.const 2))
                     (i32.eqz (i32.and (i32.load (local.get $S)) (i32.shl (i32.const 1) (local.get $pd)))))
          (then (if (call $uc_lat_valw (local.get $S) (local.get $O1))
                  (then (local.set $d (local.get $pd)) (local.set $ok (i32.const 1)) (local.set $lo8 (i32.const 1))
                        (local.set $v (i32.and (global.get $uc_lat_v) (i32.const 0xFF)))))))
        (if (i32.ne (i32.and (i32.load (local.get $S)) (i32.shl (i32.const 1) (local.get $pd))) (i32.const 0))
          (then
            (local.set $pv (i32.load offset=4 (i32.add (local.get $S) (i32.shl (local.get $pd) (i32.const 2)))))
            (if (call $uc_lat_valw (local.get $S) (local.get $O1))
              (then
                (local.set $d (local.get $pd))
                (local.set $ok (i32.const 1))
                (local.set $v (call $uc_merge_part (local.get $pv) (global.get $uc_lat_v)
                                (i32.load offset=8 (local.get $O0))))))))))
    ;; what it writes is unknown, ESP always
    (local.set $wm (i32.and (i32.or (call $uc_writes (local.get $R)) (i32.const 16)) (i32.const 0xFF)))
    (i32.store (local.get $S) (i32.and (i32.load (local.get $S))
      (i32.xor (i32.or (local.get $wm) (i32.shl (local.get $wm) (i32.const 8))) (i32.const -1))))
    (if (i32.and (i32.ne (local.get $ok) (i32.const 0)) (i32.ne (local.get $d) (i32.const 4)))
      (then
        ;; a known register's low byte is known too (bit 8+d)
        (i32.store (local.get $S) (i32.or (i32.load (local.get $S))
          (select (i32.shl (i32.const 0x100) (local.get $d)) (i32.shl (i32.const 0x101) (local.get $d)) (local.get $lo8))))
        (i32.store offset=4 (i32.add (local.get $S) (i32.shl (local.get $d) (i32.const 2))) (local.get $v)))))
  ;; A state's values agree with its mask: a register known in full keeps its
  ;; value, one whose low byte alone is known keeps that byte, others are 0,
  ;; so two states with the same facts compare equal byte for byte.
  (func $uc_lat_norm (param $S i32)
    (local $r i32) (local $m i32) (local $p i32)
    (local.set $m (i32.load (local.get $S)))
    (block $d (loop $l
      (br_if $d (i32.ge_u (local.get $r) (i32.const 8)))
      (local.set $p (i32.add (local.get $S) (i32.shl (local.get $r) (i32.const 2))))
      (if (i32.eqz (i32.and (local.get $m) (i32.shl (i32.const 1) (local.get $r))))
        (then
          (i32.store offset=4 (local.get $p)
            (select (i32.and (i32.load offset=4 (local.get $p)) (i32.const 0xFF)) (i32.const 0)
                    (i32.ne (i32.and (local.get $m) (i32.shl (i32.const 0x100) (local.get $r))) (i32.const 0))))))
      (local.set $r (i32.add (local.get $r) (i32.const 1)))
      (br $l))))
  ;; S := S meet T: a fact survives when both states hold it with one value.
  (func $uc_lat_meet (param $S i32) (param $T i32)
    (local $m i32) (local $r i32) (local $a i32) (local $b i32)
    (local.set $m (i32.and (i32.load (local.get $S)) (i32.load (local.get $T))))
    (block $d (loop $l
      (br_if $d (i32.ge_u (local.get $r) (i32.const 8)))
      (local.set $a (i32.load offset=4 (i32.add (local.get $S) (i32.shl (local.get $r) (i32.const 2)))))
      (local.set $b (i32.load offset=4 (i32.add (local.get $T) (i32.shl (local.get $r) (i32.const 2)))))
      (if (i32.ne (local.get $a) (local.get $b))
        (then (local.set $m (i32.and (local.get $m) (i32.xor (i32.shl (i32.const 1) (local.get $r)) (i32.const -1))))))
      (if (i32.and (i32.xor (local.get $a) (local.get $b)) (i32.const 0xFF))
        (then (local.set $m (i32.and (local.get $m) (i32.xor (i32.shl (i32.const 0x100) (local.get $r)) (i32.const -1))))))
      (local.set $r (i32.add (local.get $r) (i32.const 1)))
      (br $l)))
    (i32.store (local.get $S) (local.get $m))
    (call $uc_lat_norm (local.get $S)))
  ;; Predecessor block p's exit state into T: its last position, through it.
  (func $uc_lat_exit (param $p i32) (param $T i32)
    (local $Q i32) (local $n i32)
    (local.set $Q (call $uc_blk (local.get $p)))
    (local.set $n (i32.sub (i32.add (i32.load offset=4 (local.get $Q)) (i32.load offset=8 (local.get $Q))) (i32.const 1)))
    (memory.copy (local.get $T) (call $uc_lat (local.get $n)) (i32.const 36))
    (call $uc_lat_xfer (local.get $T) (call $uc_loop_insn (local.get $n)))
    (call $uc_lat_norm (local.get $T)))
  ;; One F1 table ($uc_lat_tab): forward constant propagation to a fixed
  ;; point. Block 0 meets the entry facts E (0: none) with -- when `back` --
  ;; the back edges into it; every other block meets the predecessors reached
  ;; so far, so a merge with a later block in loop order (a callee's RET, an
  ;; inner loop's back edge) keeps what all its inputs agree on. The facts
  ;; only shrink once a block is reached, so it converges; 0 if it does not
  ;; within the pass bound (the caller then trusts no table).
  (func $uc_lat_pass (param $E i32) (param $back i32) (result i32)
    (local $k i32) (local $B i32) (local $n i32) (local $j i32) (local $p i32) (local $S i32)
    (local $T i32) (local $A i32) (local $first i32) (local $pass i32) (local $changed i32)
    (local.set $T (call $uc_lat (global.get $UC_MAX_LOOP)))
    (local.set $A (global.get $UC_LAT_ACC))
    (memory.fill (global.get $UC_LAT_SEEN) (i32.const 0) (global.get $uc_nblk))
    (block $done (loop $again
      (local.set $changed (i32.const 0))
      (local.set $k (i32.const 0))
      (block $bd (loop $bl
        (br_if $bd (i32.ge_u (local.get $k) (global.get $uc_nblk)))
        (local.set $B (call $uc_blk (local.get $k)))
        (local.set $first (i32.const 1))
        (if (i32.eqz (local.get $k))
          (then
            (if (local.get $E)
              (then (memory.copy (local.get $A) (local.get $E) (i32.const 36))
                    (call $uc_lat_norm (local.get $A)))
              (else (memory.fill (local.get $A) (i32.const 0) (i32.const 36))))
            (local.set $first (i32.const 0))))
        (local.set $j (i32.const 0))
        (block $pd (loop $pl
          (br_if $pd (i32.ge_u (local.get $j) (i32.load offset=12 (local.get $B))))
          (local.set $p (call $uc_pred (local.get $B) (local.get $j)))
          (local.set $j (i32.add (local.get $j) (i32.const 1)))
          (br_if $pl (i32.and (i32.eqz (local.get $k)) (i32.eqz (local.get $back))))
          (br_if $pl (i32.eqz (i32.load8_u (i32.add (global.get $UC_LAT_SEEN) (local.get $p)))))
          (call $uc_lat_exit (local.get $p) (local.get $T))
          (if (local.get $first)
            (then (memory.copy (local.get $A) (local.get $T) (i32.const 36)) (local.set $first (i32.const 0)))
            (else (call $uc_lat_meet (local.get $A) (local.get $T))))
          (br $pl)))
        (if (i32.eqz (local.get $first))
          (then
            (local.set $S (call $uc_lat (i32.load offset=4 (local.get $B))))
            (if (i32.or (i32.eqz (i32.load8_u (i32.add (global.get $UC_LAT_SEEN) (local.get $k))))
                        (i32.ne (call $uc_lat_eq (local.get $S) (local.get $A)) (i32.const 1)))
              (then
                (memory.copy (local.get $S) (local.get $A) (i32.const 36))
                (i32.store8 (i32.add (global.get $UC_LAT_SEEN) (local.get $k)) (i32.const 1))
                (local.set $changed (i32.const 1))
                ;; through the block
                (local.set $n (i32.const 1))
                (block $id (loop $il
                  (br_if $id (i32.ge_u (local.get $n) (i32.load offset=8 (local.get $B))))
                  (local.set $p (i32.add (i32.load offset=4 (local.get $B)) (local.get $n)))
                  (memory.copy (call $uc_lat (local.get $p)) (call $uc_lat (i32.sub (local.get $p) (i32.const 1))) (i32.const 36))
                  (call $uc_lat_xfer (call $uc_lat (local.get $p)) (call $uc_loop_insn (i32.sub (local.get $p) (i32.const 1))))
                  (local.set $n (i32.add (local.get $n) (i32.const 1)))
                  (br $il)))))))
        (local.set $k (i32.add (local.get $k) (i32.const 1)))
        (br $bl)))
      (br_if $done (i32.eqz (local.get $changed)))
      (local.set $pass (i32.add (local.get $pass) (i32.const 1)))
      (if (i32.gt_u (local.get $pass) (i32.const 64)) (then (return (i32.const 0))))
      (br $again)))
    ;; a block no path reaches knows nothing (its positions hold an older
    ;; compile's states otherwise)
    (local.set $k (i32.const 0))
    (block $ud (loop $ul
      (br_if $ud (i32.ge_u (local.get $k) (global.get $uc_nblk)))
      (if (i32.eqz (i32.load8_u (i32.add (global.get $UC_LAT_SEEN) (local.get $k))))
        (then
          (local.set $B (call $uc_blk (local.get $k)))
          (memory.fill (call $uc_lat (i32.load offset=4 (local.get $B))) (i32.const 0)
                       (i32.mul (i32.load offset=8 (local.get $B)) (i32.const 36)))))
      (local.set $k (i32.add (local.get $k) (i32.const 1)))
      (br $ul)))
    (i32.const 1))
  (func $uc_lat_eq (param $S i32) (param $T i32) (result i32)
    (local $k i32)
    (block $d (loop $l
      (br_if $d (i32.ge_u (local.get $k) (i32.const 36)))
      (if (i32.ne (i32.load (i32.add (local.get $S) (local.get $k))) (i32.load (i32.add (local.get $T) (local.get $k))))
        (then (return (i32.const 0))))
      (local.set $k (i32.add (local.get $k) (i32.const 4)))
      (br $l)))
    (i32.const 1))
  ;; F1 over the program: the shared table $UC_LAT. S1: a variant enters
  ;; block 0 knowing its register; the back edges meet it, so it is kept
  ;; only if every one of them brings the same value. When they do not, C2
  ;; (0x400) wants iteration copies that keep it ($uc_c2_chain).
  (func $uc_lat_run
    (if (i32.eqz (i32.and (global.get $uop_opt) (i32.const 0x40))) (then (return)))
    (if (i32.gt_u (global.get $uc_nloop) (global.get $UC_MAX_LOOP)) (then (return)))
    (global.set $uc_lat_tab (global.get $UC_LAT))
    (memory.fill (global.get $UC_C2_E) (i32.const 0) (i32.const 36))
    (if (i32.ge_s (global.get $uc_seed_r) (i32.const 0))
      (then (i32.store (global.get $UC_C2_E) (i32.shl (i32.const 0x101) (global.get $uc_seed_r)))
            (i32.store offset=4 (i32.add (global.get $UC_C2_E) (i32.shl (global.get $uc_seed_r) (i32.const 2)))
              (global.get $uc_seed_v))))
    (if (i32.eqz (call $uc_lat_pass (global.get $UC_C2_E) (i32.const 1))) (then (return)))
    (global.set $uc_c2_want
      (i32.and (i32.and (i32.ge_s (global.get $uc_seed_r) (i32.const 0))
                        (i32.eqz (global.get $uc_c2_off)))
               (i32.and (i32.eq (i32.and (global.get $uop_opt) (i32.const 0x400)) (i32.const 0x400))
                        (i32.eqz (i32.and (i32.load (call $uc_lat (i32.const 0)))
                                          (i32.shl (i32.const 1) (global.get $uc_seed_r)))))))
    (global.set $uc_lat_on (i32.const 1)))
  ;; C2: up to $uc_c2_max copies of the whole program, each one iteration
  ;; entered only from the one before (copy 0 from outside, with the seed),
  ;; each with its own table whose block 0 knows what the previous copy's
  ;; back edges agree on (EDI += 8: the next record; a register the loop
  ;; redefines: what it was set to). The last copy's back edges enter the
  ;; steady copy, which knows nothing at its head (the shared table). Each
  ;; copy also has its own flag flow, entered with the previous copy's latch
  ;; states; a copy head that would have to merge disagreeing flags, or a
  ;; flow that fails, gives up C2 for this attempt. 1 when the copies are set.
  (func $uc_c2_chain (result i32)
    (local $i i32) (local $F i32) (local $hin i32) (local $nh i32) (local $tab i32)
    (local $cp i32) (local $B i32) (local $j i32) (local $first i32) (local $Fs i32)
    (local.set $cp (i32.add (global.get $UC_MISC) (i32.const 0xD00)))
    (local.set $hin (global.get $UC_MISC))
    (local.set $nh (i32.const 1))
    (local.set $B (call $uc_blk (i32.const 0)))
    (block $chain (loop $cl
      (br_if $chain (i32.ge_u (local.get $i) (global.get $uc_c2_max)))
      (br_if $chain (i32.gt_u (i32.mul (global.get $uc_nloop) (i32.add (local.get $i) (i32.const 2)))
                              (global.get $uc_c2_ins)))
      (local.set $tab (i32.add (global.get $UC_LAT_TABS) (i32.mul (local.get $i) (i32.const 0x3900))))
      (global.set $uc_lat_tab (local.get $tab))
      (if (i32.eqz (call $uc_lat_pass (global.get $UC_C2_E) (i32.const 0))) (then (br $chain)))
      (local.set $F (call $uc_flow_slot (select (i32.const 1) (i32.add (local.get $i) (i32.const 2)) (i32.eqz (local.get $i)))))
      (br_if $chain (i32.eqz (call $uc_flow (local.get $F) (local.get $hin) (local.get $nh) (i32.const 0))))
      (br_if $chain (i32.ne (i32.load offset=16 (local.get $F)) (i32.const 0)))
      ;; copy i: kind 1 (the peeled copy's), then 16, 20, ... (their seams +2)
      (i32.store (i32.add (local.get $cp) (i32.shl (local.get $i) (i32.const 4)))
        (select (i32.const 1) (i32.add (i32.const 12) (i32.shl (local.get $i) (i32.const 2))) (i32.eqz (local.get $i))))
      (i32.store offset=4 (i32.add (local.get $cp) (i32.shl (local.get $i) (i32.const 4))) (local.get $F))
      (i32.store offset=12 (i32.add (local.get $cp) (i32.shl (local.get $i) (i32.const 4))) (local.get $tab))
      (local.set $i (i32.add (local.get $i) (i32.const 1)))
      (local.set $hin (i32.add (local.get $F) (i32.const 0x7800)))
      (local.set $nh (i32.load (i32.add (local.get $F) (i32.const 0x9FFC))))
      ;; the next copy's entry: what this copy's back edges agree on
      (local.set $first (i32.const 1))
      (local.set $j (i32.const 0))
      (block $pd (loop $pl
        (br_if $pd (i32.ge_u (local.get $j) (i32.load offset=12 (local.get $B))))
        (if (i32.load8_u (i32.add (global.get $UC_LAT_SEEN) (call $uc_pred (local.get $B) (local.get $j))))
          (then
            (call $uc_lat_exit (call $uc_pred (local.get $B) (local.get $j)) (call $uc_lat (global.get $UC_MAX_LOOP)))
            (if (local.get $first)
              (then (memory.copy (global.get $UC_C2_E) (call $uc_lat (global.get $UC_MAX_LOOP)) (i32.const 36))
                    (local.set $first (i32.const 0)))
              (else (call $uc_lat_meet (global.get $UC_C2_E) (call $uc_lat (global.get $UC_MAX_LOOP)))))))
        (local.set $j (i32.add (local.get $j) (i32.const 1)))
        (br $pl)))
      (br_if $chain (local.get $first))
      (br_if $chain (i32.eqz (i32.and (i32.load (global.get $UC_C2_E)) (i32.const 0xFFEF))))
      (br $cl)))
    (global.set $uc_lat_tab (global.get $UC_LAT))
    (if (i32.eqz (local.get $i)) (then (return (i32.const 0))))
    ;; the steady copy: entered by the last copy's latches and its own
    (local.set $Fs (call $uc_flow_slot (i32.const 2)))
    (if (i32.eqz (local.get $nh)) (then (return (i32.const 0))))
    (if (i32.eqz (call $uc_flow (local.get $Fs) (local.get $hin) (local.get $nh) (i32.const 1))) (then (return (i32.const 0))))
    (if (i32.load offset=16 (local.get $Fs)) (then (return (i32.const 0))))
    (i32.store (i32.add (local.get $cp) (i32.shl (local.get $i) (i32.const 4))) (i32.const 2))
    (i32.store offset=4 (i32.add (local.get $cp) (i32.shl (local.get $i) (i32.const 4))) (local.get $Fs))
    (i32.store offset=8 (i32.add (local.get $cp) (i32.shl (local.get $i) (i32.const 4))) (i32.const 0))
    (i32.store offset=12 (i32.add (local.get $cp) (i32.shl (local.get $i) (i32.const 4))) (i32.const 0))
    ;; each copy's back edges go to the next one's head
    (local.set $j (i32.const 0))
    (block $nd (loop $nl
      (br_if $nd (i32.ge_u (local.get $j) (local.get $i)))
      (i32.store offset=8 (i32.add (local.get $cp) (i32.shl (local.get $j) (i32.const 4)))
        (i32.load (i32.add (local.get $cp) (i32.shl (i32.add (local.get $j) (i32.const 1)) (i32.const 4)))))
      (local.set $j (i32.add (local.get $j) (i32.const 1)))
      (br $nl)))
    (global.set $uc_ncopies (i32.add (local.get $i) (i32.const 1)))
    (global.set $uc_c2_used (i32.const 1))
    (global.set $uc_n_c2 (local.get $i))
    (i32.const 1))
  ;; C1: -1 unknown, else whether the Jcc R (flags from (m, c)) is taken.
  (func $uc_c1_eval (param $R i32) (param $m i32) (param $c i32) (result i32)
    (local $P i32) (local $S i32) (local $k i32) (local $op i32) (local $O0 i32) (local $O1 i32)
    (local $a i32) (local $b i32) (local $r i32) (local $cf i32) (local $of i32) (local $zf i32)
    (local $sf i32) (local $pf i32) (local $cc i32) (local $t i32) (local $w i32) (local $sh i32)
    (if (i32.or (i32.eqz (i32.and (global.get $uop_opt) (i32.const 0x100))) (i32.eqz (global.get $uc_lat_on)))
      (then (return (i32.const -1))))
    (if (i32.or (i32.ne (local.get $m) (local.get $c)) (i32.le_u (local.get $m) (i32.const 2)))
      (then (return (i32.const -1))))
    (local.set $P (call $uc_prod_rec (local.get $m)))
    (if (i32.lt_s (local.get $P) (i32.const 0)) (then (return (i32.const -1))))
    (if (i32.eqz (call $uc_flag (local.get $P) (i32.const 1))) (then (return (i32.const -1))))
    (if (i32.and (global.get $uc_c_guard)
                 (i32.or (i32.eq (local.get $m) (global.get $uc_c_hm)) (i32.eq (local.get $m) (global.get $uc_c_hc))))
      (then (return (i32.const -1))))
    (local.set $k (call $uc_kind (local.get $P)))
    (local.set $op (select (i32.const 4) (i32.load offset=12 (local.get $P)) (i32.eq (local.get $k) (i32.const 4))))
    (if (i32.eqz (i32.or (i32.eq (local.get $k) (i32.const 4))
                         (i32.and (i32.eq (local.get $k) (i32.const 1))
                                  (i32.and (i32.ne (local.get $op) (i32.const 2)) (i32.ne (local.get $op) (i32.const 3))))))
      (then (return (i32.const -1))))
    (local.set $O0 (i32.add (local.get $P) (i32.const 56)))
    (local.set $O1 (i32.add (local.get $P) (i32.const 80)))
    ;; 8- and 16-bit: both operands shifted to the top, so the 32-bit
    ;; flags below are the narrow ones (PF from the shifted-back low byte)
    (local.set $w (i32.load offset=20 (local.get $O0)))
    (if (i32.eqz (i32.or (i32.eq (local.get $w) (i32.const 32))
                         (i32.or (i32.eq (local.get $w) (i32.const 16)) (i32.eq (local.get $w) (i32.const 8)))))
      (then (return (i32.const -1))))
    (local.set $sh (i32.sub (i32.const 32) (local.get $w)))
    ;; a memory destination is read-modify-write: only cmp / test read it purely
    (if (i32.and (call $uc_is_mem (local.get $O0))
                 (i32.and (i32.ne (local.get $k) (i32.const 4)) (i32.ne (local.get $op) (i32.const 7))))
      (then (return (i32.const -1))))
    (local.set $S (call $uc_lat (i32.load offset=48 (local.get $P))))
    (if (i32.and (i32.or (i32.eq (local.get $op) (i32.const 5)) (i32.or (i32.eq (local.get $op) (i32.const 6)) (i32.eq (local.get $op) (i32.const 7))))
                 (i32.and (i32.and (i32.eq (i32.load (local.get $O0)) (i32.const 1)) (i32.eq (i32.load (local.get $O1)) (i32.const 1)))
                          (i32.and (i32.eq (i32.load offset=4 (local.get $O0)) (i32.load offset=4 (local.get $O1)))
                                   (i32.eqz (i32.or (i32.load offset=8 (local.get $O0)) (i32.load offset=8 (local.get $O1)))))))
      (then (local.set $a (i32.const 0)) (local.set $b (i32.const 0)))
      (else
        (if (i32.eqz (call $uc_lat_valw (local.get $S) (local.get $O0))) (then (return (i32.const -1))))
        (local.set $a (global.get $uc_lat_v))
        (if (i32.eqz (call $uc_lat_valw (local.get $S) (local.get $O1))) (then (return (i32.const -1))))
        (local.set $b (global.get $uc_lat_v))))
    (local.set $a (i32.shl (local.get $a) (local.get $sh)))
    (local.set $b (i32.shl (local.get $b) (local.get $sh)))
    (if (i32.eqz (local.get $op))
      (then (local.set $r (i32.add (local.get $a) (local.get $b)))
            (local.set $cf (i32.lt_u (local.get $r) (local.get $a)))
            (local.set $of (i32.shr_u (i32.and (i32.xor (local.get $a) (local.get $r)) (i32.xor (local.get $b) (local.get $r))) (i32.const 31)))))
    (if (i32.or (i32.eq (local.get $op) (i32.const 5)) (i32.eq (local.get $op) (i32.const 7)))
      (then (local.set $r (i32.sub (local.get $a) (local.get $b)))
            (local.set $cf (i32.lt_u (local.get $a) (local.get $b)))
            (local.set $of (i32.shr_u (i32.and (i32.xor (local.get $a) (local.get $b)) (i32.xor (local.get $a) (local.get $r))) (i32.const 31)))))
    (if (i32.eq (local.get $op) (i32.const 1)) (then (local.set $r (i32.or (local.get $a) (local.get $b)))))
    (if (i32.eq (local.get $op) (i32.const 4)) (then (local.set $r (i32.and (local.get $a) (local.get $b)))))
    (if (i32.eq (local.get $op) (i32.const 6)) (then (local.set $r (i32.xor (local.get $a) (local.get $b)))))
    (local.set $zf (i32.eqz (local.get $r)))
    (local.set $sf (i32.shr_u (local.get $r) (i32.const 31)))
    (local.set $pf (i32.eqz (i32.and (i32.popcnt (i32.and (i32.shr_u (local.get $r) (local.get $sh)) (i32.const 0xFF))) (i32.const 1))))
    (local.set $cc (i32.load offset=20 (local.get $R)))
    (local.set $t (i32.shr_u (local.get $cc) (i32.const 1)))
    (local.set $t
      (if (result i32) (i32.eqz (local.get $t)) (then (local.get $of))
      (else (if (result i32) (i32.eq (local.get $t) (i32.const 1)) (then (local.get $cf))
      (else (if (result i32) (i32.eq (local.get $t) (i32.const 2)) (then (local.get $zf))
      (else (if (result i32) (i32.eq (local.get $t) (i32.const 3)) (then (i32.or (local.get $cf) (local.get $zf)))
      (else (if (result i32) (i32.eq (local.get $t) (i32.const 4)) (then (local.get $sf))
      (else (if (result i32) (i32.eq (local.get $t) (i32.const 5)) (then (local.get $pf))
      (else (if (result i32) (i32.eq (local.get $t) (i32.const 6)) (then (i32.ne (local.get $sf) (local.get $of)))
      (else (i32.or (local.get $zf) (i32.ne (local.get $sf) (local.get $of))))))))))))))))))
    (i32.xor (local.get $t) (i32.and (local.get $cc) (i32.const 1))))
  ;; F2 at a load: operand o of the instruction being lowered ($uc_cur_R)
  ;; when that instruction only reads it, the address absolute or known to
  ;; F1. Answers the address folded, or -1... as a flag: 1 with $uc_lat_v.
  (func $uc_fold_try (param $o i32) (param $w i32) (result i32)
    (local $R i32) (local $k i32)
    (if (i32.eqz (i32.and (global.get $uop_opt) (i32.const 0x80))) (then (return (i32.const 0))))
    (local.set $R (global.get $uc_cur_R))
    (if (i32.eqz (local.get $R)) (then (return (i32.const 0))))
    (if (i32.or (i32.lt_u (local.get $o) (i32.add (local.get $R) (i32.const 56)))
                (i32.ge_u (local.get $o) (i32.add (local.get $R) (i32.const 128))))
      (then (return (i32.const 0))))
    (local.set $k (call $uc_kind (local.get $R)))
    (if (i32.eqz (i32.or (i32.or (i32.eq (local.get $k) (i32.const 4)) (i32.eq (local.get $k) (i32.const 5)))
                         (i32.or (i32.or (i32.eq (local.get $k) (i32.const 14)) (i32.eq (local.get $k) (i32.const 17)))
                                 (i32.and (i32.eq (local.get $k) (i32.const 1))
                                          (i32.or (i32.eqz (call $uc_is_mem (i32.add (local.get $R) (i32.const 56))))
                                                  (i32.eq (i32.load offset=12 (local.get $R)) (i32.const 7)))))))
      (then (return (i32.const 0))))
    (if (i32.and (i32.lt_s (i32.load offset=4 (local.get $o)) (i32.const 0))
                 (i32.lt_s (i32.load offset=8 (local.get $o)) (i32.const 0)))
      (then (global.set $uc_lat_v (i32.load offset=16 (local.get $o))))
      (else
        (if (i32.eqz (global.get $uc_lat_on)) (then (return (i32.const 0))))
        (if (i32.eqz (call $uc_lat_addr (call $uc_lat (i32.load offset=48 (local.get $R))) (local.get $o)))
          (then (return (i32.const 0))))))
    (call $uc_fold_ok (global.get $uc_lat_v) (local.get $w)))

  ;; ==== --uop-opt 0x1000 M1: redundant loads ====
  ;; Within one straight-line run of a block (reset at every label, at an
  ;; MCOPY run and at any instruction it does not model), a load into a
  ;; full register (mov r32,[m]; movzx/movsx r32,[m]; pop r32) leaves an
  ;; entry {base, idx, sc, disp, w, sg, holder}. A later load with the same
  ;; key is a MOV from the holder while the holder, base and index are
  ;; unwritten and no store can have reached the bytes: a store kills every
  ;; entry but one off the same base register, no index, disjoint bytes.
  ;; Only kinds whose lowering is straight-line and whose one memory read
  ;; comes before any store look entries up or leave them ($uc_m1_kind);
  ;; anything else, any LOCK form, kills the table. The value is the one the
  ;; load would have read: no exit, call or other instance runs in between,
  ;; and the access's window passed for the same address.
  ;; Entry (32 bytes): +0 base +4 idx +8 sc +12 disp +16 w +20 sg +24 holder.
  ;; Live entries 0-7, this instruction's pending ones 8-11.
  (global $UC_M1 i32 (region.addr $UOP_C2SCRATCH 0x063800)) ;; 12 x 32
  (global $uc_m1_n (mut i32) (i32.const 0))
  (global $uc_m1_p (mut i32) (i32.const 0))
  (global $uc_m1_on (mut i32) (i32.const 0))
  (global $uc_n_m1 (mut i32) (i32.const 0))
  (global $uc_t_m1 (mut i32) (i32.const 0))
  (func $uc_m1_reset (global.set $uc_m1_n (i32.const 0)) (global.set $uc_m1_p (i32.const 0))
    (global.set $uc_m2_r (i32.const -1)))
  ;; ==== --uop-opt 0x1000000 M2: store->load forwarding (mem2reg) ====
  ;; On top of M1's table: a `mov [m], r32` whose value is a full register
  ;; leaves an entry {m -> r} exactly like a load into r would, so a later
  ;; 32-bit load of the same key (spill/reload of a Delphi/MSVC stack slot,
  ;; a field written then read back) is a MOV from r. The same kill rules
  ;; hold: r, base or index written, or any store that can reach the bytes.
  ;; The store itself is kept (every exit observes memory); only the reload
  ;; goes. Program order is the x86 order, so the value is the one the load
  ;; would read: the store's own window check runs first and exits on a miss
  ;; before the reload is reached. Entry +28 marks M2 entries for the ledger.
  (global $uc_m2_r (mut i32) (i32.const -1))
  (global $uc_m2_o (mut i32) (i32.const 0))
  (global $uc_n_m2 (mut i32) (i32.const 0))
  (global $uc_t_m2 (mut i32) (i32.const 0))
  (global $uc_m1_last (mut i32) (i32.const 0))
  (global $uc_n_m2c (mut i32) (i32.const 0))
  (global $uc_t_m2c (mut i32) (i32.const 0))
  ;; M2 snapshot ring: at label k the live table is block k-1's exit table
  ;; (taken after its last modelled instruction, or before its closing
  ;; Jcc/JMP, which write no register or memory and skip $uc_m1_after). It
  ;; is saved in slot (k-1)&15: +0 owner block (-1 none) +4 count +32 eight
  ;; 32-byte entries. Block k starts with its predecessor p's exit table when
  ;; every in-region edge into k comes from p, p was emitted before k in this
  ;; copy and its slot still holds it. Nothing else reaches a block label:
  ;; programs are entered only at the head (block 0, never carried), and a
  ;; service op either resumes at the next op or leaves the program (the
  ;; block record's flag 1 is the branch-clock charge mark, not an outside
  ;; entry, so a Jcc's successor still carries). A block ending in a call, RET or table
  ;; jump saves nothing: a call that lands in the region (call $+5) wrote ESP
  ;; and the stack without $uc_m1_after. In $UOP_CSCRATCH's free tail after
  ;; $UC_LAT (401 x 36 ends at 0x064864; $UC_CONST starts at 0x068000).
  (global $UC_M1_RING i32 (region.addr $UOP_CSCRATCH 0x065000)) ;; 16 x 0x120
  (func $uc_m1_carry (param $k i32) (result i32)
    (local $B i32) (local $j i32) (local $n i32) (local $p i32) (local $s i32)
    (if (i32.or (i32.eqz (i32.and (global.get $uop_opt) (i32.const 0x1000000)))
                (i32.or (global.get $pending_armed) (global.get $uc_aggr)))
      (then (return (i32.const 0))))
    (if (i32.eqz (local.get $k))
      (then
        (block $cd (loop $cl
          (br_if $cd (i32.ge_u (local.get $j) (i32.const 16)))
          (i32.store (i32.add (global.get $UC_M1_RING) (i32.mul (local.get $j) (i32.const 0x120))) (i32.const -1))
          (local.set $j (i32.add (local.get $j) (i32.const 1)))
          (br $cl)))
        (return (i32.const 0))))
    ;; save k-1's exit table
    (local.set $p (i32.sub (local.get $k) (i32.const 1)))
    (local.set $s (i32.add (global.get $UC_M1_RING) (i32.mul (i32.and (local.get $p) (i32.const 15)) (i32.const 0x120))))
    (local.set $j (call $uc_kind (call $uc_blk_last (call $uc_blk (local.get $p)))))
    (i32.store (local.get $s)
      (select (i32.const -1) (local.get $p)
              (i32.or (i32.eq (local.get $j) (i32.const 23))
                      (i32.or (i32.eq (local.get $j) (i32.const 24)) (i32.eq (local.get $j) (i32.const 28))))))
    (i32.store offset=4 (local.get $s) (global.get $uc_m1_n))
    (memory.copy (i32.add (local.get $s) (i32.const 32)) (global.get $UC_M1) (i32.shl (global.get $uc_m1_n) (i32.const 5)))
    ;; k's predecessors: all one block p < k
    (local.set $B (call $uc_blk (local.get $k)))
    (local.set $n (i32.load offset=12 (local.get $B)))
    (if (i32.eqz (local.get $n)) (then (return (i32.const 0))))
    (local.set $p (call $uc_pred (local.get $B) (i32.const 0)))
    (if (i32.ge_u (local.get $p) (local.get $k)) (then (return (i32.const 0))))
    (local.set $j (i32.const 1))
    (block $d (loop $l
      (br_if $d (i32.ge_u (local.get $j) (local.get $n)))
      (if (i32.ne (call $uc_pred (local.get $B) (local.get $j)) (local.get $p))
        (then (return (i32.const 0))))
      (local.set $j (i32.add (local.get $j) (i32.const 1)))
      (br $l)))
    (local.set $s (i32.add (global.get $UC_M1_RING) (i32.mul (i32.and (local.get $p) (i32.const 15)) (i32.const 0x120))))
    (if (i32.ne (i32.load (local.get $s)) (local.get $p)) (then (return (i32.const 0))))
    (if (i32.eqz (i32.load offset=4 (local.get $s))) (then (return (i32.const 0))))
    (global.set $uc_m1_n (i32.load offset=4 (local.get $s)))
    (memory.copy (global.get $UC_M1) (i32.add (local.get $s) (i32.const 32)) (i32.shl (global.get $uc_m1_n) (i32.const 5)))
    (global.set $uc_n_m2c (i32.add (global.get $uc_n_m2c) (i32.const 1)))
    (global.set $uc_m1_p (i32.const 0))
    (global.set $uc_m2_r (i32.const -1))
    (i32.const 1))
  ;; does R's kind take part (lookups and entries)? alu, inc, dec, test, mov,
  ;; lea, cwde, cdq, shift, not, neg, imul, movx, shift-by-cl, setcc, adc/sbb, pop
  (func $uc_m1_kind (param $R i32) (result i32)
    (local $k i32)
    (if (i32.ne (i32.and (i32.load offset=40 (local.get $R)) (i32.const 0x100)) (i32.const 0)) (then (return (i32.const 0))))
    (local.set $k (call $uc_kind (local.get $R)))
    (if (i32.and (i32.ge_u (local.get $k) (i32.const 1)) (i32.le_u (local.get $k) (i32.const 6))) (then (return (i32.const 1))))
    (if (i32.and (i32.ge_u (local.get $k) (i32.const 9)) (i32.le_u (local.get $k) (i32.const 14))) (then (return (i32.const 1))))
    (if (i32.and (i32.ge_u (local.get $k) (i32.const 17)) (i32.le_u (local.get $k) (i32.const 20))) (then (return (i32.const 1))))
    (i32.and (i32.eq (local.get $k) (i32.const 22)) (i32.eqz (call $uc_is_mem (i32.add (local.get $R) (i32.const 56))))))
  (func $uc_m1_eq (param $e i32) (param $o i32) (param $w i32) (param $sg i32) (result i32)
    (i32.and
      (i32.and (i32.eq (i32.load (local.get $e)) (i32.load offset=4 (local.get $o)))
               (i32.eq (i32.load offset=4 (local.get $e)) (i32.load offset=8 (local.get $o))))
      (i32.and
        (i32.and (i32.eq (i32.load offset=8 (local.get $e)) (i32.load offset=12 (local.get $o)))
                 (i32.eq (i32.load offset=12 (local.get $e)) (i32.load offset=16 (local.get $o))))
        (i32.and (i32.eq (i32.load offset=16 (local.get $e)) (local.get $w))
                 (i32.eq (i32.load offset=20 (local.get $e)) (local.get $sg))))))
  (func $uc_m1_find (param $o i32) (param $w i32) (param $sg i32) (result i32)
    (local $i i32) (local $e i32)
    (block $d (loop $l
      (br_if $d (i32.ge_u (local.get $i) (global.get $uc_m1_n)))
      (local.set $e (i32.add (global.get $UC_M1) (i32.shl (local.get $i) (i32.const 5))))
      (if (call $uc_m1_eq (local.get $e) (local.get $o) (local.get $w) (local.get $sg))
        (then (global.set $uc_m1_last (local.get $e))
              (return (i32.load offset=24 (local.get $e)))))
      (local.set $i (i32.add (local.get $i) (i32.const 1)))
      (br $l)))
    (i32.const -1))
  (func $uc_m1_note (param $o i32) (param $w i32) (param $sg i32) (param $r i32)
    (local $e i32)
    (if (i32.ge_u (global.get $uc_m1_p) (i32.const 4)) (then (return)))
    (local.set $e (i32.add (global.get $UC_M1) (i32.shl (i32.add (i32.const 8) (global.get $uc_m1_p)) (i32.const 5))))
    (i32.store (local.get $e) (i32.load offset=4 (local.get $o)))
    (i32.store offset=4 (local.get $e) (i32.load offset=8 (local.get $o)))
    (i32.store offset=8 (local.get $e) (i32.load offset=12 (local.get $o)))
    (i32.store offset=12 (local.get $e) (i32.load offset=16 (local.get $o)))
    (i32.store offset=16 (local.get $e) (local.get $w))
    (i32.store offset=20 (local.get $e) (local.get $sg))
    (i32.store offset=24 (local.get $e) (local.get $r))
    (i32.store offset=28 (local.get $e) (i32.const 0))
    (global.set $uc_m1_p (i32.add (global.get $uc_m1_p) (i32.const 1))))
  ;; is entry e's base or index register, or (unless pending) its holder, in defs?
  (func $uc_m1_hit (param $e i32) (param $defs i32) (param $own i32) (result i32)
    (i32.or
      (i32.or
        (i32.and (i32.ge_s (i32.load (local.get $e)) (i32.const 0))
                 (i32.ne (i32.and (local.get $defs) (i32.shl (i32.const 1) (i32.load (local.get $e)))) (i32.const 0)))
        (i32.and (i32.ge_s (i32.load offset=4 (local.get $e)) (i32.const 0))
                 (i32.ne (i32.and (local.get $defs) (i32.shl (i32.const 1) (i32.load offset=4 (local.get $e)))) (i32.const 0))))
      (i32.and (i32.eqz (local.get $own))
               (i32.ne (i32.and (local.get $defs) (i32.shl (i32.const 1) (i32.load offset=24 (local.get $e)))) (i32.const 0)))))
  ;; after R: its stores and register writes kill, then its own loads enter
  (func $uc_m1_after (param $R i32)
    (local $defs i32) (local $st i32) (local $O i32) (local $k i32) (local $i i32) (local $j i32) (local $e i32)
    (local $keep i32) (local $sb i32) (local $sw i32)
    (if (i32.eqz (call $uc_m1_kind (local.get $R))) (then (call $uc_m1_reset) (return)))
    (local.set $defs (call $uc_writes (local.get $R)))
    (local.set $O (i32.add (local.get $R) (i32.const 56)))
    (local.set $k (call $uc_kind (local.get $R)))
    ;; a store: O0 in memory, by any kind here but test and cmp
    (local.set $st (i32.and (call $uc_is_mem (local.get $O))
                            (i32.and (i32.ne (local.get $k) (i32.const 4))
                                     (i32.eqz (i32.and (i32.eq (local.get $k) (i32.const 1))
                                                       (i32.eq (i32.load offset=12 (local.get $R)) (i32.const 7)))))))
    (if (i32.and (local.get $st) (i32.eq (local.get $k) (i32.const 6))) (then (local.set $st (i32.const 0))))
    (local.set $sb (i32.load offset=4 (local.get $O)))
    (local.set $sw (i32.shr_u (i32.load offset=20 (local.get $O)) (i32.const 3)))
    (if (local.get $st) (then (global.set $uc_m1_p (i32.const 0))))
    (block $d (loop $l
      (br_if $d (i32.ge_u (local.get $i) (global.get $uc_m1_n)))
      (local.set $e (i32.add (global.get $UC_M1) (i32.shl (local.get $i) (i32.const 5))))
      (local.set $keep (i32.eqz (call $uc_m1_hit (local.get $e) (local.get $defs) (i32.const 0))))
      (if (local.get $st)
        (then
          (if (i32.eqz (i32.and
                (i32.and (i32.ge_s (local.get $sb) (i32.const 0)) (i32.eq (local.get $sb) (i32.load (local.get $e))))
                (i32.and (i32.and (i32.lt_s (i32.load offset=8 (local.get $O)) (i32.const 0))
                                  (i32.lt_s (i32.load offset=4 (local.get $e)) (i32.const 0)))
                         (i32.or (i32.le_s (i32.add (i32.load offset=16 (local.get $O)) (local.get $sw)) (i32.load offset=12 (local.get $e)))
                                 (i32.le_s (i32.add (i32.load offset=12 (local.get $e)) (i32.shr_u (i32.load offset=16 (local.get $e)) (i32.const 3)))
                                           (i32.load offset=16 (local.get $O)))))))
            (then (local.set $keep (i32.const 0))))))
      (if (local.get $keep)
        (then (if (i32.ne (local.get $i) (local.get $j))
                (then (memory.copy (i32.add (global.get $UC_M1) (i32.shl (local.get $j) (i32.const 5))) (local.get $e) (i32.const 32))))
              (local.set $j (i32.add (local.get $j) (i32.const 1)))))
      (local.set $i (i32.add (local.get $i) (i32.const 1)))
      (br $l)))
    (global.set $uc_m1_n (local.get $j))
    (local.set $i (i32.const 0))
    (block $d2 (loop $l2
      (br_if $d2 (i32.ge_u (local.get $i) (global.get $uc_m1_p)))
      (local.set $e (i32.add (global.get $UC_M1) (i32.shl (i32.add (i32.const 8) (local.get $i)) (i32.const 5))))
      (if (i32.and (i32.lt_u (global.get $uc_m1_n) (i32.const 8))
                   (i32.eqz (call $uc_m1_hit (local.get $e) (local.get $defs) (i32.const 1))))
        (then (memory.copy (i32.add (global.get $UC_M1) (i32.shl (global.get $uc_m1_n) (i32.const 5))) (local.get $e) (i32.const 32))
              (global.set $uc_m1_n (i32.add (global.get $uc_m1_n) (i32.const 1)))))
      (local.set $i (i32.add (local.get $i) (i32.const 1)))
      (br $l2)))
    (global.set $uc_m1_p (i32.const 0))
    ;; M2: the register this instruction stored, keyed by the bytes it wrote
    (if (i32.and (i32.ge_s (global.get $uc_m2_r) (i32.const 0))
                 (i32.lt_u (global.get $uc_m1_n) (i32.const 8)))
      (then
        (local.set $e (i32.add (global.get $UC_M1) (i32.shl (global.get $uc_m1_n) (i32.const 5))))
        (i32.store (local.get $e) (i32.load offset=4 (global.get $uc_m2_o)))
        (i32.store offset=4 (local.get $e) (i32.load offset=8 (global.get $uc_m2_o)))
        (i32.store offset=8 (local.get $e) (i32.load offset=12 (global.get $uc_m2_o)))
        (i32.store offset=12 (local.get $e) (i32.load offset=16 (global.get $uc_m2_o)))
        (i32.store offset=16 (local.get $e) (i32.const 32))
        (i32.store offset=20 (local.get $e) (i32.const 0))
        (i32.store offset=24 (local.get $e) (global.get $uc_m2_r))
        (i32.store offset=28 (local.get $e) (i32.const 1))
        (if (i32.eqz (call $uc_m1_hit (local.get $e) (local.get $defs) (i32.const 0)))
          (then (global.set $uc_m1_n (i32.add (global.get $uc_m1_n) (i32.const 1)))))))
    (global.set $uc_m2_r (i32.const -1)))

  (func $uc_load (param $o i32) (param $w i32) (param $sg i32) (param $dst i64)
    (local $code i32) (local $wa i64) (local $a i32)
    (if (i32.eq (global.get $uc_fwd_kind) (i32.const 1))
      (then (if (i32.ne (local.get $w) (i32.const 32)) (then (call $uc_fail (i32.const 22)) (return)))
            (call $uc_o2 (i32.const 2) (local.get $dst) (call $uc_aT (i32.const 20) (global.get $uc_fwd_a)))
            (return)))
    (if (call $uc_fold_try (local.get $o) (local.get $w))
      (then
        (local.set $a (global.get $uc_lat_v))
        (global.set $uc_n_fold (i32.add (global.get $uc_n_fold) (i32.const 1)))
        (call $uc_o2 (i32.const 2) (local.get $dst)
          (call $uc_aC (call $uc_fold_val (local.get $a) (local.get $w) (local.get $sg))))
        (return)))
    (if (global.get $uc_m1_on)
      (then
        (local.set $a (call $uc_m1_find (local.get $o) (local.get $w) (local.get $sg)))
        (if (i32.ge_s (local.get $a) (i32.const 0))
          (then
            (global.set $uc_n_m1 (i32.add (global.get $uc_n_m1) (i32.const 1)))
            (if (i32.load offset=28 (global.get $uc_m1_last))
              (then (global.set $uc_n_m2 (i32.add (global.get $uc_n_m2) (i32.const 1)))))
            (if (i64.ne (local.get $dst) (call $uc_aR (local.get $a)))
              (then (call $uc_o2 (i32.const 2) (local.get $dst) (call $uc_aR (local.get $a)))))
            (return)))
        ;; a full register: this load's value stays there until it is written
        (if (i64.lt_u (i64.sub (local.get $dst) (i64.const 0x0200000000000000)) (i64.const 8))
          (then (call $uc_m1_note (local.get $o) (local.get $w) (local.get $sg)
                                  (i32.wrap_i64 (i64.sub (local.get $dst) (i64.const 0x0200000000000000))))))))
    (local.set $code
      (if (result i32) (i32.eq (local.get $w) (i32.const 32)) (then (i32.const 33))
        (else (if (result i32) (i32.eq (local.get $w) (i32.const 16))
                (then (select (i32.const 35) (i32.const 34) (local.get $sg)))
                (else (select (i32.const 37) (i32.const 36) (local.get $sg)))))))
    (local.set $wa (call $uc_win (local.get $o) (i32.const 0)))
    (call $uc_emit (local.get $code) (i32.const 7) (local.get $dst)
      (call $uc_mbase (local.get $o)) (call $uc_midx (local.get $o))
      (call $uc_aN (i32.load offset=12 (local.get $o))) (call $uc_aN (i32.load offset=16 (local.get $o)))
      (local.get $wa) (call $uc_xstub)))

  (func $uc_store (param $o i32) (param $w i32) (param $v i64)
    (local $code i32) (local $wa i64)
    (if (i32.eq (global.get $uc_fwd_kind) (i32.const 2))
      (then (if (i32.ne (local.get $w) (i32.const 32)) (then (call $uc_fail (i32.const 22)) (return)))
            (call $uc_o2 (i32.const 2) (call $uc_aT (i32.const 20) (global.get $uc_fwd_a)) (local.get $v))
            (return)))
    ;; M2 (0x1000000): a full 32-bit register stored enters M1's table
    (if (i32.and (i32.and (global.get $uc_m1_on)
                          (i32.ne (i32.and (global.get $uop_opt) (i32.const 0x1000000)) (i32.const 0)))
                 (i32.and (i32.eq (local.get $w) (i32.const 32))
                          (i64.lt_u (i64.sub (local.get $v) (i64.const 0x0200000000000000)) (i64.const 8))))
      (then (global.set $uc_m2_o (local.get $o))
            (global.set $uc_m2_r (i32.wrap_i64 (i64.sub (local.get $v) (i64.const 0x0200000000000000))))))
    (local.set $code (select (i32.const 38) (select (i32.const 39) (i32.const 40) (i32.eq (local.get $w) (i32.const 16)))
                             (i32.eq (local.get $w) (i32.const 32))))
    (local.set $wa (call $uc_win (local.get $o) (i32.const 1)))
    (call $uc_emit (local.get $code) (i32.const 7) (local.get $v)
      (call $uc_mbase (local.get $o)) (call $uc_midx (local.get $o))
      (call $uc_aN (i32.load offset=12 (local.get $o))) (call $uc_aN (i32.load offset=16 (local.get $o)))
      (local.get $wa) (call $uc_xstub)))

  ;; Read an operand into a ref. Memory is loaded (zero-extended) into a temp
  ;; named after the instruction, so later consumers can find it.
  (func $uc_read (param $o i32) (param $R i32) (param $tag i32) (result i32)
    (if (i32.eq (i32.load (local.get $o)) (i32.const 3))
      (then (return (call $uc_ref_new (i32.const 2) (i32.load offset=16 (local.get $o)) (i32.const 0) (i32.const 0) (i32.const 0)))))
    (if (i32.eq (i32.load (local.get $o)) (i32.const 1))
      (then (return (call $uc_ref_new (i32.const 0) (i32.load offset=4 (local.get $o)) (i32.const 0)
                                      (i32.load offset=8 (local.get $o)) (i32.const 0)))))
    (call $uc_load (local.get $o) (i32.load offset=20 (local.get $o)) (i32.const 0)
                   (call $uc_aT (local.get $tag) (call $uc_pid (local.get $R))))
    (call $uc_ref_new (i32.const 1) (call $uc_pid (local.get $R)) (local.get $tag) (i32.const 0)
                      (i32.load offset=20 (local.get $o))))

  (func $uc_write_reg (param $o i32) (param $v i64)
    (local $r i64) (local $part i32)
    (local.set $r (call $uc_aR (i32.load offset=4 (local.get $o))))
    (local.set $part (i32.load offset=8 (local.get $o)))
    (if (i32.eqz (local.get $part))
      (then (if (i64.ne (local.get $v) (local.get $r))
              (then (call $uc_o2 (i32.const 2) (local.get $r) (local.get $v))))
            (return)))
    (call $uc_o3 (select (i32.const 20) (select (i32.const 50) (i32.const 49) (i32.eq (local.get $part) (i32.const 3)))
                         (i32.eq (local.get $part) (i32.const 2)))
                 (local.get $r) (local.get $r) (local.get $v)))

  (func $uc_write (param $o i32) (param $v i64)
    (if (i32.eq (i32.load (local.get $o)) (i32.const 1))
      (then (call $uc_write_reg (local.get $o) (local.get $v)))
      (else (call $uc_store (local.get $o) (i32.load offset=20 (local.get $o)) (local.get $v)))))

  (func $uc_ref_is_reg32 (param $o i32) (result i32)
    (i32.and (i32.eq (i32.load (local.get $o)) (i32.const 1)) (i32.eqz (i32.load offset=8 (local.get $o)))))

  ;; snapAfter: a later exit needs this operand of R after the loop has
  ;; overwritten its register, so keep a copy.
  (func $uc_snap_after (param $R i32) (param $name i32) (param $ref i32)
    (if (i32.and (call $uc_demand_has (i32.const 1) (local.get $name) (call $uc_pid (local.get $R)))
                 (i32.eqz (i32.load (local.get $ref))))
      (then (call $uc_o2 (i32.const 2) (call $uc_aT (i32.add (i32.const 9) (local.get $name)) (call $uc_pid (local.get $R)))
                     (call $uc_aR (i32.load offset=4 (local.get $ref)))))))

  ;; ---- instructions ----
  (func $uc_insn (param $R i32) (result i32)
    (local $k i32) (local $O0 i32) (local $O1 i32) (local $O2 i32) (local $a i32)
    (local $A i32) (local $B i32) (local $v i64) (local $t i64) (local $r32 i32)
    (local $src i64) (local $w i32) (local $op i32) (local $vx i64) (local $vy i64) (local $n i32)
    (local $vl1 i64) (local $vl2 i64)
    (local.set $k (call $uc_kind (local.get $R)))
    (local.set $a (call $uc_pid (local.get $R)))
    (local.set $O0 (i32.add (local.get $R) (i32.const 56)))
    (local.set $O1 (i32.add (local.get $R) (i32.const 80)))
    (local.set $O2 (i32.add (local.get $R) (i32.const 104)))
    ;; FWAIT emits nothing. X87CB: an FWAIT straight after the remembered
    ;; compare moves the address its FNSTSW must start at past itself, so
    ;; FSTSW AX (9B DF E0: every Delphi / GameMaker compare) still fuses --
    ;; the program's ops are the same with or without it.
    (if (i32.eq (local.get $k) (i32.const 7))
      (then
        (if (i32.and (i32.ge_s (global.get $uc_cb_at) (i32.const 0))
                     (i32.eq (global.get $uc_cb_eip) (i32.load (local.get $R))))
          (then (global.set $uc_cb_eip (i32.load offset=4 (local.get $R)))))
        (return (i32.const 0))))
    ;; --uop-opt 0x008: a LOCK / memory-XCHG form lowered as plain RMW. The
    ;; shared heap (0x80000000 up, $shared_heap_address) is the host's
    ;; serialised CAS in threaded code: any address with the top bit set
    ;; leaves at the instruction, before it reads anything.
    (if (i32.ne (i32.and (i32.load offset=40 (local.get $R)) (i32.const 0x100)) (i32.const 0))
      (then
        (if (global.get $uc_fwd_kind) (then (return (i32.const 30))))
        (local.set $vx (call $uc_scratch))
        (call $uc_o5 (i32.const 32) (local.get $vx) (call $uc_mbase (local.get $O0)) (call $uc_midx (local.get $O0))
          (call $uc_aN (i32.load offset=12 (local.get $O0))) (call $uc_aN (i32.load offset=16 (local.get $O0))))
        (call $uc_o3 (i32.const 9) (local.get $vx) (local.get $vx) (call $uc_aN (i32.const 0x80000000)))
        (call $uc_o2 (i32.const 64) (local.get $vx) (call $uc_xstub))
        (global.set $uc_n_lock (i32.add (global.get $uc_n_lock) (i32.const 1)))))
    ;; --uop-opt 0x010 SAHF: the incoming record into the globals, then the
    ;; threaded handler itself (SSER: handler 212, which ignores its operand)
    (if (i32.eq (local.get $k) (i32.const 35))
      (then
        ;; --uop-opt 0x10000 V2c: an FNSTSW AX whose op 107 is the last item
        ;; (no label, check or op in between) is taken back, and this SAHF
        ;; becomes XSWSAHF, both in one op with no flag calls but $get_of.
        ;; The record below still runs first; it reads only flag-producer
        ;; operands (snapshotted at their producer), never the AX written.
        (local.set $a
          (i32.and (i32.ne (i32.and (global.get $uop_opt) (i32.const 0x10000)) (i32.const 0))
                   (i32.and (i32.eq (global.get $uc_v2c_eip) (global.get $uc_x_eip))
                            (i32.and (i32.eq (i32.add (global.get $uc_v2c_at) (i32.const 16)) (global.get $uc_nitems))
                                     (i32.eq (i32.load (i32.add (global.get $UC_ITEMS) (global.get $uc_v2c_at)))
                                             (i32.const 107))))))
        (global.set $uc_v2c_eip (i32.const 0))
        (if (local.get $a)
          (then (global.set $uc_nitems (global.get $uc_v2c_at))
                (global.set $uc_nops (i32.sub (global.get $uc_nops) (i32.const 1)))))
        (local.set $n (call $uc_rec (global.get $uc_x_m) (global.get $uc_x_md)
                                    (global.get $uc_x_c) (global.get $uc_x_cd)))
        (if (local.get $n) (then (return (local.get $n))))
        (if (local.get $a)
          (then ;; X87CB: the compare the FNSTSW carried, if it still ends right here
                (global.set $uc_cb_143 (i32.const -1))
                (if (i32.ge_s (global.get $uc_cb_sw) (i32.const 0))
                  (then (if (i32.eq (i32.add (global.get $uc_cb_sw) (call $uc_item_len (global.get $uc_cb_sw)))
                                    (global.get $uc_v2c_at))
                          (then (call $uc_cb_hoist_rec)))))
                (call $uc_emit (i32.const 143) (i32.const 0) (i64.const 0) (i64.const 0) (i64.const 0)
                               (i64.const 0) (i64.const 0) (i64.const 0) (i64.const 0))
                (global.set $uc_n_v2c (i32.add (global.get $uc_n_v2c) (i32.const 1)))
                (global.set $uc_n_sahf (i32.add (global.get $uc_n_sahf) (i32.const 1)))
                (global.set $uc_sahf_next (i32.load offset=4 (local.get $R)))
                (return (i32.const 0))))
        ;; --uop-opt 0x4000: the handler's body as one inline op (SAHFI), and
        ;; the next instruction, if a Jcc, reads its condition off AH
        (if (i32.ne (i32.and (global.get $uop_opt) (i32.const 0x4000)) (i32.const 0))
          (then (call $uc_emit (i32.const 111) (i32.const 0) (i64.const 0) (i64.const 0) (i64.const 0)
                               (i64.const 0) (i64.const 0) (i64.const 0) (i64.const 0))
                (global.set $uc_sahf_next (i32.load offset=4 (local.get $R))))
          (else (call $uc_o2 (i32.const 108) (call $uc_aN (i32.const 0)) (call $uc_aN (i32.const 212)))))
        (global.set $uc_n_sahf (i32.add (global.get $uc_n_sahf) (i32.const 1)))
        (return (i32.const 0))))
    ;; --uop-opt2 0x80: LAHF (handler 213) after the incoming record goes to
    ;; the globals; RDTSC ($th_rdtsc) with no flags. Both run through 108
    ;; SSER, $uop_sse_rr's call_indirect with $steps 0, operand ignored.
    (if (i32.eq (local.get $k) (i32.const 39))
      (then
        (if (i32.eqz (i32.load offset=12 (local.get $R)))
          (then
            (local.set $n (call $uc_rec (global.get $uc_x_m) (global.get $uc_x_md)
                                        (global.get $uc_x_c) (global.get $uc_x_cd)))
            (if (local.get $n) (then (return (local.get $n))))
            (call $uc_o2 (i32.const 108) (call $uc_aN (i32.const 0)) (call $uc_aN (i32.const 213))))
          (else
            (call $uc_o2 (i32.const 108) (call $uc_aN (i32.const 0)) (call $uc_aN (i32.const 426)))))
        (global.set $uc_n_svc39 (i32.add (global.get $uc_n_svc39) (i32.const 1)))
        (return (i32.const 0))))
    (if (i32.eq (local.get $k) (i32.const 29))
      (then
        ;; Both accesses can deopt at the original instruction. Do not move
        ;; either pointer until the guarded store has completed successfully.
        (local.set $v (call $uc_scratch))
        (call $uc_load (local.get $O1) (i32.const 32) (i32.const 0) (local.get $v))
        (call $uc_store (local.get $O0) (i32.const 32) (local.get $v))
        (call $uc_o2 (i32.const 78) (call $uc_aR (i32.const 6)) (call $uc_aR (i32.const 7)))
        (return (i32.const 0))))
    ;; rep movs / rep stos: one COPY / FILL over EDI, ESI, ECX (07d 82/83).
    ;; The op leaves every register as the threaded rep does, and its deopt
    ;; stub is this instruction, taken before anything is written.
    (if (i32.eq (local.get $k) (i32.const 30))
      (then
        (if (global.get $uc_fwd_kind) (then (return (i32.const 30))))
        (local.set $w (i32.shr_u (i32.load offset=16 (local.get $R)) (i32.const 3)))
        (if (i32.load offset=12 (local.get $R))
          (then
            (call $uc_emit (i32.const 83) (i32.const 6)
              (call $uc_aR (i32.const 7)) (call $uc_aR (i32.const 0)) (call $uc_aR (i32.const 1))
              (call $uc_aN (local.get $w)) (call $uc_win (local.get $O0) (i32.const 1))
              (call $uc_xstub) (i64.const 0)))
          (else
            (call $uc_emit (i32.const 82) (i32.const 7)
              (call $uc_aR (i32.const 7)) (call $uc_aR (i32.const 6)) (call $uc_aR (i32.const 1))
              (call $uc_aN (local.get $w)) (call $uc_win (local.get $O0) (i32.const 1))
              (call $uc_win (local.get $O1) (i32.const 0)) (call $uc_xstub))))
        (return (i32.const 0))))
    ;; push: the store first, so a deopt re-executes the whole push
    (if (i32.eq (local.get $k) (i32.const 21))
      (then
        (local.set $v (if (result i64) (i32.eq (i32.load (local.get $O0)) (i32.const 3))
                        (then (call $uc_aC (i32.load offset=16 (local.get $O0))))
                        (else (if (result i64) (call $uc_is_mem (local.get $O0))
                          ;; FF /6 (0x400000): the load first, before ESP moves
                          (then (call $uc_rawof (call $uc_read (local.get $O0) (local.get $R) (i32.const 1))))
                          (else (call $uc_aR (i32.load offset=4 (local.get $O0))))))))
        ;; elided (--aggressive-stack): the slot lives in temp (20, a)
        (if (i32.and (i32.load offset=252 (local.get $R)) (i32.const 1))
          (then (call $uc_o2 (i32.const 2) (call $uc_aT (i32.const 20) (local.get $a)) (local.get $v)))
          (else (call $uc_store (local.get $O1) (i32.const 32) (local.get $v))))
        (call $uc_esp_step (i32.const -4))
        (return (i32.const 0))))
    (if (i32.eq (local.get $k) (i32.const 22))
      (then
        (if (i32.and (i32.load offset=252 (local.get $R)) (i32.const 2))
          (then (call $uc_o2 (i32.const 2) (call $uc_aR (i32.load offset=4 (local.get $O0)))
                  (call $uc_aT (i32.const 20)
                    (i32.load (call $uc_loop_insn (i32.and (i32.load offset=248 (local.get $R)) (i32.const 0xFFFF)))))))
          (else
            (call $uc_load (local.get $O1) (i32.const 32) (i32.const 0) (call $uc_aR (i32.load offset=4 (local.get $O0))))))
        (call $uc_esp_step (i32.const 4))
        (return (i32.const 0))))
    ;; pushad: the eight stores first -- EAX ECX EDX EBX, ESP as it was,
    ;; EBP ESI EDI, from [esp-4] down -- then ESP -= 32, so a deopt at any
    ;; store re-executes the whole pushad over the same bytes (all below ESP).
    ;; popad: all seven loads into temps first (the ESP slot is skipped), and
    ;; only then the registers and ESP += 32, so a deopt at any load leaves
    ;; every register as it was. O1's disp is walked and put back: the
    ;; instruction is lowered once per copy.
    (if (i32.eq (local.get $k) (i32.const 31))
      (then
        (if (global.get $uc_fwd_kind) (then (return (i32.const 30))))
        (local.set $n (i32.load offset=16 (local.get $O1)))
        (if (i32.eqz (i32.load offset=12 (local.get $R)))
          (then
            (local.set $r32 (i32.const 0))
            (block $pd (loop $pl
              (br_if $pd (i32.ge_u (local.get $r32) (i32.const 8)))
              (i32.store offset=16 (local.get $O1) (i32.sub (i32.const -4) (i32.shl (local.get $r32) (i32.const 2))))
              (call $uc_store (local.get $O1) (i32.const 32) (call $uc_aR (local.get $r32)))
              (local.set $r32 (i32.add (local.get $r32) (i32.const 1)))
              (br $pl)))
            (i32.store offset=16 (local.get $O1) (local.get $n))
            (call $uc_o3 (i32.const 8) (call $uc_aR (i32.const 4)) (call $uc_aR (i32.const 4)) (call $uc_aN (i32.const -32)))
            (return (i32.const 0))))
        (local.set $r32 (i32.const 0))
        (block $qd (loop $ql
          (br_if $qd (i32.ge_u (local.get $r32) (i32.const 8)))
          (if (i32.ne (local.get $r32) (i32.const 4))
            (then
              (i32.store offset=16 (local.get $O1) (i32.sub (i32.const 28) (i32.shl (local.get $r32) (i32.const 2))))
              (call $uc_load (local.get $O1) (i32.const 32) (i32.const 0) (call $uc_aT (i32.const 21) (local.get $r32)))))
          (local.set $r32 (i32.add (local.get $r32) (i32.const 1)))
          (br $ql)))
        (i32.store offset=16 (local.get $O1) (local.get $n))
        (local.set $r32 (i32.const 0))
        (block $md (loop $ml
          (br_if $md (i32.ge_u (local.get $r32) (i32.const 8)))
          (if (i32.ne (local.get $r32) (i32.const 4))
            (then (call $uc_o2 (i32.const 2) (call $uc_aR (local.get $r32)) (call $uc_aT (i32.const 21) (local.get $r32)))))
          (local.set $r32 (i32.add (local.get $r32) (i32.const 1)))
          (br $ml)))
        (call $uc_o3 (i32.const 8) (call $uc_aR (i32.const 4)) (call $uc_aR (i32.const 4)) (call $uc_aN (i32.const 32)))
        (return (i32.const 0))))
    (if (i32.eq (local.get $k) (i32.const 5))
      (then
        (if (i32.and (call $uc_is_mem (local.get $O1)) (call $uc_ref_is_reg32 (local.get $O0)))
          (then (call $uc_load (local.get $O1) (i32.const 32) (i32.const 0) (call $uc_aR (i32.load offset=4 (local.get $O0))))
                (return (i32.const 0))))
        (if (i32.eq (i32.load (local.get $O1)) (i32.const 3))
          (then (local.set $v (call $uc_aC (i32.load offset=16 (local.get $O1)))))
          (else (local.set $v (call $uc_rawof (call $uc_read (local.get $O1) (local.get $R) (i32.const 3))))))
        (if (i32.and (call $uc_ref_is_reg32 (local.get $O0)) (i32.eq (i32.load (local.get $O1)) (i32.const 3)))
          (then (call $uc_o2 (i32.const 1) (call $uc_aR (i32.load offset=4 (local.get $O0)))
                             (call $uc_aN (i32.load offset=16 (local.get $O1))))
                (return (i32.const 0))))
        (call $uc_write (local.get $O0) (local.get $v))
        (return (i32.const 0))))
    (if (i32.eq (local.get $k) (i32.const 17))
      (then
        (if (call $uc_is_mem (local.get $O1))
          (then
            (local.set $v (if (result i64) (i32.eqz (i32.load offset=8 (local.get $O0)))
                            (then (call $uc_aR (i32.load offset=4 (local.get $O0)))) (else (call $uc_scratch))))
            (call $uc_load (local.get $O1) (i32.load offset=32 (local.get $R)) (i32.load offset=36 (local.get $R)) (local.get $v)))
          (else
            (local.set $v (call $uc_valof
              (call $uc_ref_new (i32.const 0) (i32.load offset=4 (local.get $O1)) (i32.const 0)
                                (i32.load offset=8 (local.get $O1)) (i32.const 0))
              (i32.load offset=32 (local.get $R)) (i32.load offset=36 (local.get $R))))))
        (call $uc_write_reg (local.get $O0) (local.get $v))
        (return (i32.const 0))))
    (if (i32.eq (local.get $k) (i32.const 6))
      (then
        (local.set $v (if (result i64) (i32.eqz (i32.load offset=8 (local.get $O0)))
                        (then (call $uc_aR (i32.load offset=4 (local.get $O0)))) (else (call $uc_scratch))))
        (call $uc_o5 (i32.const 32) (local.get $v) (call $uc_mbase (local.get $O1)) (call $uc_midx (local.get $O1))
                     (call $uc_aN (i32.load offset=12 (local.get $O1))) (call $uc_aN (i32.load offset=16 (local.get $O1))))
        (if (i32.load offset=8 (local.get $O0)) (then (call $uc_write_reg (local.get $O0) (local.get $v))))
        (return (i32.const 0))))
    (if (i32.eq (local.get $k) (i32.const 10))
      (then (call $uc_o3 (i32.const 12) (call $uc_aR (i32.const 2)) (call $uc_aR (i32.const 0)) (call $uc_aN (i32.const 31)))
            (return (i32.const 0))))
    (if (i32.eq (local.get $k) (i32.const 9))
      (then (call $uc_o2 (i32.const 48) (call $uc_aR (i32.const 0)) (call $uc_aR (i32.const 0)))
            (return (i32.const 0))))
    (if (i32.and (i32.eq (local.get $k) (i32.const 8)) (call $uc_is_mem (local.get $O0)))
      (then
        (if (global.get $uc_fwd_kind) (then (return (i32.const 30))))
        (local.set $t (call $uc_scratch))
        (call $uc_load (local.get $O0) (i32.const 32) (i32.const 0) (local.get $t))
        (call $uc_store (local.get $O0) (i32.const 32) (call $uc_aR (i32.load offset=4 (local.get $O1))))
        (call $uc_o2 (i32.const 2) (call $uc_aR (i32.load offset=4 (local.get $O1))) (local.get $t))
        (return (i32.const 0))))
    (if (i32.eq (local.get $k) (i32.const 8))
      (then
        (if (i32.eq (i32.load offset=4 (local.get $O0)) (i32.load offset=4 (local.get $O1))) (then (return (i32.const 0))))
        (local.set $t (call $uc_scratch))
        (call $uc_o2 (i32.const 2) (local.get $t) (call $uc_aR (i32.load offset=4 (local.get $O0))))
        (call $uc_o2 (i32.const 2) (call $uc_aR (i32.load offset=4 (local.get $O0))) (call $uc_aR (i32.load offset=4 (local.get $O1))))
        (call $uc_o2 (i32.const 2) (call $uc_aR (i32.load offset=4 (local.get $O1))) (local.get $t))
        (return (i32.const 0))))
    ;; bswap r32: 07d BSWAP straight into the register ($th_bswap, no flags)
    (if (i32.eq (local.get $k) (i32.const 36))
      (then
        (local.set $A (call $uc_read (local.get $O0) (local.get $R) (i32.const 1)))
        (call $uc_o2 (i32.const 115) (call $uc_aR (i32.load offset=4 (local.get $O0))) (call $uc_rawof (local.get $A)))
        (return (i32.const 0))))
    ;; rol / ror r32 by n (an immediate 1..31, or CL & 31), as $do_shift:
    ;;   rol r = x<<n | x>>(32-n)   CF = bit 0 of r   OF = bit 31 of r ^ CF
    ;;   ror r = x>>n | x<<(32-n)   CF = bit 31 of r  OF = bit 31 ^ bit 30 of r
    ;; The engine's variable shifts mask their count like wasm's, so a CL
    ;; count of 0 gives x | x = x. ZF/SF/PF/AF are the incoming record's: when
    ;; the flags are live after it, that record is written to the globals
    ;; and ROTF packs the four with the new CF/OF ($set_flags_rotate); a
    ;; count of 0 leaves it as it was. Else no record (state D).
    (if (i32.eq (local.get $k) (i32.const 38))
      (then
        (local.set $op (i32.load offset=12 (local.get $R)))
        (local.set $n (i32.load offset=28 (local.get $R)))
        (local.set $A (call $uc_read (local.get $O0) (local.get $R) (i32.const 1)))
        (local.set $src (call $uc_rawof (local.get $A)))
        (local.set $vx (call $uc_scratch))
        (local.set $vy (call $uc_scratch))
        (local.set $t (call $uc_aT (i32.const 6) (local.get $a)))
        (if (local.get $n)
          (then
            (call $uc_o3 (select (i32.const 11) (i32.const 10) (local.get $op)) (local.get $vx) (local.get $src) (call $uc_aN (local.get $n)))
            (call $uc_o3 (select (i32.const 10) (i32.const 11) (local.get $op)) (local.get $vy) (local.get $src)
                         (call $uc_aN (i32.sub (i32.const 32) (local.get $n))))
            (call $uc_o3 (i32.const 6) (local.get $t) (local.get $vx) (local.get $vy))
            (local.set $vl1 (call $uc_aC (local.get $n))))
          (else
            (local.set $vl1 (call $uc_scratch))
            (call $uc_o3 (i32.const 9) (local.get $vl1) (call $uc_aR (i32.const 1)) (call $uc_aN (i32.const 31)))
            (call $uc_o3 (i32.const 4) (local.get $vy) (call $uc_aC (i32.const 32)) (local.get $vl1))
            (call $uc_o3 (select (i32.const 44) (i32.const 43) (local.get $op)) (local.get $vx) (local.get $src) (local.get $vl1))
            (call $uc_o3 (select (i32.const 43) (i32.const 44) (local.get $op)) (local.get $vy) (local.get $src) (local.get $vy))
            (call $uc_o3 (i32.const 6) (local.get $t) (local.get $vx) (local.get $vy))))
        (if (call $uc_live_out (local.get $R))
          (then
            (local.set $n (call $uc_rec (global.get $uc_x_m) (global.get $uc_x_md)
                                        (global.get $uc_x_c) (global.get $uc_x_cd)))
            (if (local.get $n) (then (return (local.get $n))))
            (local.set $v (call $uc_scratch))
            (local.set $vx (call $uc_scratch))
            (if (local.get $op)
              (then
                (call $uc_o3 (i32.const 11) (local.get $v) (local.get $t) (call $uc_aN (i32.const 31)))
                (call $uc_o3 (i32.const 11) (local.get $vx) (local.get $t) (call $uc_aN (i32.const 30)))
                (call $uc_o3 (i32.const 7) (local.get $vx) (local.get $vx) (local.get $v)))
              (else
                (call $uc_o3 (i32.const 9) (local.get $v) (local.get $t) (call $uc_aN (i32.const 1)))
                (call $uc_o3 (i32.const 11) (local.get $vx) (local.get $t) (call $uc_aN (i32.const 31)))
                (call $uc_o3 (i32.const 7) (local.get $vx) (local.get $vx) (local.get $v))))
            (call $uc_o3 (i32.const 116) (local.get $v) (local.get $vx) (local.get $vl1))))
        (call $uc_write (local.get $O0) (local.get $t))
        (return (i32.const 0))))
    ;; shld / shrd r32, r32, n (1 <= n <= 31), as $th_shld / $th_shrd:
    ;;   shrd r = dst>>n | src<<(32-n)   CF = bit n-1 of dst
    ;;   shld r = dst<<n | src>>(32-n)   CF = bit 32-n of dst
    ;; and $set_flags_double_shift's record: flag_op 8, a CF, b OF =
    ;; ((dst^r)>>31)&1, res r, sign shift 31 -- the five fields REC writes,
    ;; so no incoming record is needed. Only when the flags are live after
    ;; it ($uc_rec_skip says the same).
    (if (i32.eq (local.get $k) (i32.const 37))
      (then
        (local.set $op (i32.load offset=12 (local.get $R)))
        (local.set $n (i32.load offset=28 (local.get $R)))
        (local.set $A (call $uc_read (local.get $O0) (local.get $R) (i32.const 1)))
        (local.set $B (call $uc_read (local.get $O1) (local.get $R) (i32.const 2)))
        (local.set $src (call $uc_rawof (local.get $A)))
        (local.set $vx (call $uc_scratch))
        (local.set $vy (call $uc_scratch))
        (call $uc_o3 (select (i32.const 11) (i32.const 10) (local.get $op)) (local.get $vx) (local.get $src) (call $uc_aN (local.get $n)))
        (call $uc_o3 (select (i32.const 10) (i32.const 11) (local.get $op)) (local.get $vy) (call $uc_rawof (local.get $B))
                     (call $uc_aN (i32.sub (i32.const 32) (local.get $n))))
        (local.set $t (call $uc_aT (i32.const 6) (local.get $a)))
        (call $uc_o3 (i32.const 6) (local.get $t) (local.get $vx) (local.get $vy))
        (if (call $uc_live_out (local.get $R))
          (then
            (local.set $v (call $uc_scratch))
            (call $uc_o3 (i32.const 11) (local.get $v) (local.get $src)
                         (call $uc_aN (select (i32.sub (local.get $n) (i32.const 1)) (i32.sub (i32.const 32) (local.get $n)) (local.get $op))))
            (call $uc_o3 (i32.const 9) (local.get $v) (local.get $v) (call $uc_aN (i32.const 1)))
            (local.set $vx (call $uc_scratch))
            (call $uc_o3 (i32.const 7) (local.get $vx) (local.get $src) (local.get $t))
            (call $uc_o3 (i32.const 11) (local.get $vx) (local.get $vx) (call $uc_aN (i32.const 31)))
            (call $uc_o5 (i32.const 28) (call $uc_aN (i32.const 8)) (local.get $v) (local.get $vx) (local.get $t) (call $uc_aN (i32.const 31)))))
        (call $uc_write (local.get $O0) (local.get $t))
        (return (i32.const 0))))
    (if (i32.eq (local.get $k) (i32.const 12))
      (then
        (local.set $A (call $uc_read (local.get $O0) (local.get $R) (i32.const 1)))
        (local.set $r32 (call $uc_ref_is_reg32 (local.get $O0)))
        (local.set $t (if (result i64) (local.get $r32)
                        (then (call $uc_aR (i32.load offset=4 (local.get $O0)))) (else (call $uc_scratch))))
        (call $uc_o3 (i32.const 42) (local.get $t) (call $uc_rawof (local.get $A)) (call $uc_aN (i32.const -1)))
        (if (i32.eqz (local.get $r32)) (then (call $uc_write (local.get $O0) (local.get $t))))
        (return (i32.const 0))))
    (if (i32.eq (local.get $k) (i32.const 4))
      (then
        (local.set $A (call $uc_read (local.get $O0) (local.get $R) (i32.const 1)))
        (local.set $B (call $uc_read (local.get $O1) (local.get $R) (i32.const 2)))
        (call $uc_snap_after (local.get $R) (i32.const 1) (local.get $A))
        (call $uc_snap_after (local.get $R) (i32.const 2) (local.get $B))
        (return (i32.const 0))))
    (if (i32.eq (local.get $k) (i32.const 1)) (then (return (call $uc_alu (local.get $R)))))
    (if (i32.or (i32.eq (local.get $k) (i32.const 2)) (i32.eq (local.get $k) (i32.const 3)))
      (then
        (local.set $r32 (call $uc_ref_is_reg32 (local.get $O0)))
        (if (local.get $r32)
          (then
            (call $uc_o3 (i32.const 8) (call $uc_aR (i32.load offset=4 (local.get $O0)))
                         (call $uc_aR (i32.load offset=4 (local.get $O0)))
                         (call $uc_aN (select (i32.const -1) (i32.const 1) (i32.eq (local.get $k) (i32.const 3)))))
            (local.set $B (call $uc_ref_new (i32.const 0) (i32.load offset=4 (local.get $O0)) (i32.const 0) (i32.const 0) (i32.const 0))))
          (else
            (local.set $A (call $uc_read (local.get $O0) (local.get $R) (i32.const 1)))
            (local.set $t (call $uc_aT (i32.const 6) (local.get $a)))
            (local.set $v (call $uc_rawof (local.get $A)))
            (call $uc_o3 (i32.const 8) (local.get $t) (local.get $v)
                         (call $uc_aN (select (i32.const -1) (i32.const 1) (i32.eq (local.get $k) (i32.const 3)))))
            (call $uc_write (local.get $O0) (local.get $t))
            (local.set $B (call $uc_ref_new (i32.const 1) (local.get $a) (i32.const 6) (i32.const 0) (i32.const 0)))))
        (call $uc_snap_after (local.get $R) (i32.const 3) (local.get $B))
        (return (i32.const 0))))
    (if (i32.eq (local.get $k) (i32.const 13))
      (then
        (local.set $A (call $uc_read (local.get $O0) (local.get $R) (i32.const 1)))
        (local.set $t (call $uc_aT (i32.const 6) (local.get $a)))
        (local.set $v (call $uc_rawof (local.get $A)))
        (call $uc_o3 (i32.const 4) (local.get $t) (call $uc_aC (i32.const 0)) (local.get $v))
        (call $uc_write (local.get $O0) (local.get $t))
        (return (i32.const 0))))
    (if (i32.eq (local.get $k) (i32.const 11))
      (then
        (local.set $A (call $uc_read (local.get $O0) (local.get $R) (i32.const 1)))
        (local.set $w (i32.load offset=16 (local.get $R)))
        (local.set $op (i32.load offset=12 (local.get $R)))
        (local.set $src (call $uc_valof (local.get $A) (local.get $w) (i32.eq (local.get $op) (i32.const 2))))
        ;; rol (3) / ror (4) by n, 0 < n < w: two shifts and an or. CF is
        ;; bit 0 of the result for rol and its top bit for ror ($do_shift).
        (if (i32.ge_u (local.get $op) (i32.const 3))
          (then
            (local.set $n (i32.load offset=28 (local.get $R)))
            (local.set $vx (call $uc_scratch))
            (local.set $vy (call $uc_scratch))
            (call $uc_o3 (select (i32.const 10) (i32.const 11) (i32.eq (local.get $op) (i32.const 3)))
                         (local.get $vx) (local.get $src) (call $uc_aN (local.get $n)))
            (call $uc_o3 (select (i32.const 11) (i32.const 10) (i32.eq (local.get $op) (i32.const 3)))
                         (local.get $vy) (local.get $src) (call $uc_aN (i32.sub (local.get $w) (local.get $n))))
            (local.set $t (call $uc_aT (i32.const 6) (local.get $a)))
            (call $uc_o3 (i32.const 6) (local.get $t) (local.get $vx) (local.get $vy))
            (if (call $uc_demand_has (i32.const 2) (i32.const 0) (local.get $a))
              (then
                (local.set $v (call $uc_aT (i32.const 8) (local.get $a)))
                (if (i32.eq (local.get $op) (i32.const 3))
                  (then (call $uc_o3 (i32.const 9) (local.get $v) (local.get $t) (call $uc_aN (i32.const 1))))
                  (else
                    (call $uc_o3 (i32.const 11) (local.get $v) (local.get $t) (call $uc_aN (i32.sub (local.get $w) (i32.const 1))))
                    (call $uc_o3 (i32.const 9) (local.get $v) (local.get $v) (call $uc_aN (i32.const 1)))))))
            (call $uc_write (local.get $O0) (local.get $t))
            (return (i32.const 0))))
        (if (call $uc_demand_has (i32.const 2) (i32.const 0) (local.get $a))
          (then
            (local.set $t (call $uc_aT (i32.const 8) (local.get $a)))
            (local.set $v (if (result i64) (i32.eq (local.get $op) (i32.const 2))
                            (then (call $uc_valof (local.get $A) (local.get $w) (i32.const 0)))
                            (else (local.get $src))))
            (call $uc_o3 (i32.const 11) (local.get $t) (local.get $v)
              (call $uc_aN (select (i32.sub (local.get $w) (i32.load offset=28 (local.get $R)))
                                   (i32.sub (i32.load offset=28 (local.get $R)) (i32.const 1))
                                   (i32.eqz (local.get $op)))))
            (call $uc_o3 (i32.const 9) (local.get $t) (local.get $t) (call $uc_aN (i32.const 1)))))
        (local.set $t (call $uc_aT (i32.const 6) (local.get $a)))
        (call $uc_o3 (select (i32.const 10) (select (i32.const 11) (i32.const 12) (i32.eq (local.get $op) (i32.const 1)))
                             (i32.eqz (local.get $op)))
                     (local.get $t) (local.get $src) (call $uc_aN (i32.load offset=28 (local.get $R))))
        ;; OF as $do_shift records it (flag_b of $set_flags_basic_shift):
        ;; shl bit w-1 of the result ^ CF, shr bit w-1 of the operand, sar 0.
        ;; Only shr's needs the operand, which the result no longer holds, so
        ;; only shr pays here (one op: src is zero-extended at w); $uc_rec's
        ;; kind 9 derives shl's and sar's when it writes the record.
        (if (i32.and (i32.eq (local.get $op) (i32.const 1))
                     (call $uc_demand_has (i32.const 3) (i32.const 0) (local.get $a)))
          (then
            (call $uc_o3 (i32.const 11) (call $uc_aT (i32.const 9) (local.get $a)) (local.get $src)
                         (call $uc_aN (i32.sub (local.get $w) (i32.const 1))))))
        (call $uc_write (local.get $O0) (local.get $t))
        (return (i32.const 0))))
    ;; shl/shr/sar r/m, cl, as $do_shift computes it for every masked count:
    ;; the engine's shifts mask their count like wasm's, which is what the
    ;; threaded handler's own i32 shifts do, so a count >= w below 32 bits
    ;; needs no case of its own. A count of 0 leaves the flags alone: the
    ;; record is written here either way, the incoming one on that path, and
    ;; the state after is 'G' ($uc_flag_class 3). Below 32 bits the threaded
    ;; handler also sets flag_sign_shift to w-1 at count 0 (SETSS). The
    ;; branches here are layout (BNZL/GOTO): no x86 transfer, no block.
    (if (i32.eq (local.get $k) (i32.const 18))
      (then
        (local.set $w (i32.load offset=16 (local.get $R)))
        (local.set $op (i32.load offset=12 (local.get $R)))
        (local.set $vx (call $uc_scratch))
        (call $uc_o3 (i32.const 9) (local.get $vx) (call $uc_aR (i32.const 1)) (call $uc_aN (i32.const 31)))
        (local.set $A (call $uc_read (local.get $O0) (local.get $R) (i32.const 1)))
        (local.set $src (call $uc_valof (local.get $A) (local.get $w) (i32.eq (local.get $op) (i32.const 2))))
        (local.set $t (call $uc_aT (i32.const 6) (local.get $a)))
        (call $uc_o3 (i32.add (i32.const 43) (local.get $op)) (local.get $t) (local.get $src) (local.get $vx))
        (if (call $uc_live_out (local.get $R))
          (then
            (local.set $vl1 (call $uc_aL (i32.const 7) (global.get $uc_nlocal)))
            (local.set $vl2 (call $uc_aL (i32.const 7) (i32.add (global.get $uc_nlocal) (i32.const 1))))
            (global.set $uc_nlocal (i32.add (global.get $uc_nlocal) (i32.const 2)))
            (call $uc_o2 (i32.const 64) (local.get $vx) (local.get $vl1))
            (local.set $n (call $uc_rec (global.get $uc_x_m) (global.get $uc_x_md)
                                        (global.get $uc_x_c) (global.get $uc_x_cd)))
            (if (local.get $n) (then (return (local.get $n))))
            (if (i32.lt_u (local.get $w) (i32.const 32))
              (then (call $uc_o1 (i32.const 65) (call $uc_aN (i32.sub (local.get $w) (i32.const 1))))))
            (call $uc_o1 (i32.const 62) (local.get $vl2))
            (call $uc_label (local.get $vl1))
            ;; CF: shl bit (w - n) of the operand, shr/sar bit (n - 1) of
            ;; it -- sign-extended for sar, as $do_shift has it by then.
            (local.set $vy (call $uc_scratch))
            (if (i32.eqz (local.get $op))
              (then (call $uc_o3 (i32.const 4) (local.get $vy) (call $uc_aC (local.get $w)) (local.get $vx)))
              (else (call $uc_o3 (i32.const 8) (local.get $vy) (local.get $vx) (call $uc_aN (i32.const -1)))))
            (local.set $v (call $uc_scratch))
            (call $uc_o3 (i32.const 44) (local.get $v) (local.get $src) (local.get $vy))
            (call $uc_o3 (i32.const 9) (local.get $v) (local.get $v) (call $uc_aN (i32.const 1)))
            (local.set $vx (local.get $t))
            (if (i32.lt_u (local.get $w) (i32.const 32))
              (then (local.set $vx (call $uc_scratch))
                    (call $uc_o3 (i32.const 9) (local.get $vx) (local.get $t) (call $uc_aN (call $uc_mask (local.get $w))))))
            ;; OF ($set_flags_basic_shift's flag_b): shl bit w-1 of the
            ;; result ^ CF, shr bit w-1 of the operand, sar 0
            (local.set $vy (call $uc_aC (i32.const 0)))
            (if (i32.lt_u (local.get $op) (i32.const 2))
              (then
                (local.set $vy (call $uc_scratch))
                (call $uc_o3 (i32.const 11) (local.get $vy) (select (local.get $vx) (local.get $src) (i32.eqz (local.get $op)))
                             (call $uc_aN (i32.sub (local.get $w) (i32.const 1))))
                ;; (vx is the w-bit result, src zero-extended: already 0/1)
                (if (i32.eqz (local.get $op)) (then (call $uc_o3 (i32.const 7) (local.get $vy) (local.get $vy) (local.get $v))))))
            (call $uc_o5 (i32.const 28) (call $uc_aN (i32.const 8)) (local.get $v) (local.get $vy)
                         (local.get $vx) (call $uc_aN (i32.sub (local.get $w) (i32.const 1))))
            (call $uc_label (local.get $vl2))))
        (call $uc_write (local.get $O0) (local.get $t))
        (return (i32.const 0))))
    ;; setcc r/m8: the condition as a 0/1 value, forwarded from the producer
    ;; where $uc_setv knows how, else from the record ($eval_cc, a service op).
    (if (i32.eq (local.get $k) (i32.const 19))
      (then
        (local.set $v (call $uc_scratch))
        (local.set $n (call $uc_setv (global.get $uc_x_m) (global.get $uc_x_md) (global.get $uc_x_c)
                                     (global.get $uc_x_cd) (i32.load offset=20 (local.get $R)) (local.get $v)))
        (if (local.get $n) (then (return (local.get $n))))
        (call $uc_write (local.get $O0) (local.get $v))
        (return (i32.const 0))))
    ;; adc / sbb (32-bit, +12 2 / 3): r = a +/- (b + CF), recorded as
    ;; $do_alu32 and the register-form handlers record it:
    ;;   sbb  $set_flags_sub(a, b+CF, r); when b+CF wraps, flag_a 0 and
    ;;        flag_b 1 (so CF reads 1) -- done arithmetically below;
    ;;   adc  $set_flags_add(a, b+CF, r); when b+CF wraps, raw mode: flag_op
    ;;        8, flag_a 1 (CF), flag_b 0 (OF), flag_res still r -- a different
    ;;        op, so two RECs behind a layout branch (BNZL/GOTO, no block).
    ;; The state after is 'G' ($uc_flag_class 3), and the record is written
    ;; EVERY time. Skipping it when $uc_live_out said the flags were dead
    ;; once broke Heroes III (a NULL call at batch 3651), but the skip was
    ;; not the bug: it only moved program sizes so the arena reuse that
    ;; 553db124 fixed (entering a freed program) forged a live header. With
    ;; that fix the skip is frame-identical on H3; it stays off because no
    ;; CPU gain was measured for it (docs/uop-tier-design.md §15.2).
    ;; A memory destination is stored BEFORE the record: a
    ;; store that deopts re-executes this instruction in threaded code from
    ;; the entry state, and with CF coming from the globals ('G') a record
    ;; already written would hand it the wrong carry.
    (if (i32.eq (local.get $k) (i32.const 20))
      (then
        (local.set $op (i32.load offset=12 (local.get $R)))
        (local.set $vx (call $uc_scratch))
        (local.set $n (call $uc_cf_into (global.get $uc_x_c) (global.get $uc_x_cd) (local.get $vx)))
        (if (local.get $n) (then (return (local.get $n))))
        (local.set $A (call $uc_read (local.get $O0) (local.get $R) (i32.const 1)))
        (local.set $B (call $uc_read (local.get $O1) (local.get $R) (i32.const 2)))
        (local.set $src (call $uc_rawof (local.get $A)))
        (local.set $vy (call $uc_rawof (local.get $B)))
        (local.set $vl1 (call $uc_scratch))
        (call $uc_o3 (i32.const 3) (local.get $vl1) (local.get $vy) (local.get $vx))
        (local.set $t (call $uc_aT (i32.const 6) (local.get $a)))
        (call $uc_o3 (select (i32.const 3) (i32.const 4) (i32.eq (local.get $op) (i32.const 2)))
                     (local.get $t) (local.get $src) (local.get $vl1))
        (if (call $uc_is_mem (local.get $O0)) (then (call $uc_write (local.get $O0) (local.get $t))))
        (block
          (block
            ;; wrapped = (b+CF) <u b
            (local.set $vl2 (call $uc_scratch))
            (call $uc_o3 (i32.const 54) (local.get $vl2) (local.get $vl1) (local.get $vy))
            (if (i32.eq (local.get $op) (i32.const 2))
              (then
                (local.set $vx (call $uc_aL (i32.const 7) (global.get $uc_nlocal)))
                (local.set $v (call $uc_aL (i32.const 7) (i32.add (global.get $uc_nlocal) (i32.const 1))))
                (global.set $uc_nlocal (i32.add (global.get $uc_nlocal) (i32.const 2)))
                (call $uc_o2 (i32.const 64) (local.get $vl2) (local.get $vx))
                (call $uc_o5 (i32.const 28) (call $uc_aN (i32.const 1)) (local.get $src) (local.get $vl1)
                             (local.get $t) (call $uc_aN (i32.const 31)))
                (call $uc_o1 (i32.const 62) (local.get $v))
                (call $uc_label (local.get $vx))
                (call $uc_o5 (i32.const 28) (call $uc_aN (i32.const 8)) (call $uc_aC (i32.const 1))
                             (call $uc_aC (i32.const 0)) (local.get $t) (call $uc_aN (i32.const 31)))
                (call $uc_label (local.get $v)))
              (else
                ;; keep = wrapped - 1 (all ones unless wrapped)
                (local.set $v (call $uc_scratch))
                (call $uc_o3 (i32.const 8) (local.get $v) (local.get $vl2) (call $uc_aN (i32.const -1)))
                (local.set $vx (call $uc_scratch))
                (call $uc_o3 (i32.const 5) (local.get $vx) (local.get $src) (local.get $v))
                (local.set $vy (call $uc_scratch))
                (call $uc_o3 (i32.const 5) (local.get $vy) (local.get $vl1) (local.get $v))
                (call $uc_o3 (i32.const 6) (local.get $vy) (local.get $vy) (local.get $vl2))
                (call $uc_o5 (i32.const 28) (call $uc_aN (i32.const 2)) (local.get $vx) (local.get $vy)
                             (local.get $t) (call $uc_aN (i32.const 31)))))))
        (if (i32.eqz (call $uc_is_mem (local.get $O0))) (then (call $uc_write (local.get $O0) (local.get $t))))
        (return (i32.const 0))))
    (if (i32.eq (local.get $k) (i32.const 14))
      (then
        (local.set $A (call $uc_read (local.get $O1) (local.get $R) (i32.const 4)))
        (local.set $B (call $uc_read (local.get $O2) (local.get $R) (i32.const 5)))
        (local.set $vx (call $uc_rawof (local.get $A)))
        (local.set $vy (call $uc_rawof (local.get $B)))
        (if (call $uc_demand_has (i32.const 3) (i32.const 0) (local.get $a))
          (then (call $uc_o3 (i32.const 59) (call $uc_aT (i32.const 9) (local.get $a)) (local.get $vx) (local.get $vy))))
        (call $uc_o3 (i32.const 46) (call $uc_aR (i32.load offset=4 (local.get $O0))) (local.get $vx) (local.get $vy))
        (call $uc_snap_after (local.get $R) (i32.const 3)
          (call $uc_ref_new (i32.const 0) (i32.load offset=4 (local.get $O0)) (i32.const 0) (i32.const 0) (i32.const 0)))
        (return (i32.const 0))))
    ;; mul/imul r/m32 (--uop-muldiv): EDX:EAX = EAX * src. $set_flags_mul
    ;; writes op, b and res but keeps flag_a and the sign shift, so when the
    ;; flags are live the incoming record goes to the globals first (before
    ;; EAX changes under it) and SETMULF finishes it: the state after is 'G'
    ;; ($uc_flag_class 3), as for shift-by-CL.
    (if (i32.eq (local.get $k) (i32.const 25))
      (then
        (local.set $op (i32.load offset=12 (local.get $R)))
        (local.set $A (call $uc_read (local.get $O0) (local.get $R) (i32.const 1)))
        (local.set $src (call $uc_rawof (local.get $A)))
        (local.set $n (call $uc_live_out (local.get $R)))
        (if (local.get $n)
          (then
            (local.set $w (call $uc_rec (global.get $uc_x_m) (global.get $uc_x_md)
                                        (global.get $uc_x_c) (global.get $uc_x_cd)))
            (if (local.get $w) (then (return (local.get $w))))))
        (call $uc_o5 (i32.const 68) (call $uc_aR (i32.const 0)) (call $uc_aR (i32.const 2))
                     (call $uc_aR (i32.const 0)) (local.get $src) (call $uc_aN (local.get $op)))
        (if (local.get $n)
          (then (call $uc_o3 (i32.const 69) (call $uc_aN (local.get $op))
                             (call $uc_aR (i32.const 0)) (call $uc_aR (i32.const 2)))))
        (return (i32.const 0))))
    ;; div/idiv r/m32: DIVW leaves to this instruction's deopt stub on every
    ;; case the threaded handler raises #DE in, so the exception is raised
    ;; there, at the right eip, with the entry flags. No flags written.
    (if (i32.eq (local.get $k) (i32.const 26))
      (then
        (local.set $A (call $uc_read (local.get $O0) (local.get $R) (i32.const 1)))
        (local.set $src (call $uc_rawof (local.get $A)))
        (call $uc_emit (i32.const 70) (i32.const 7)
              (call $uc_aR (i32.const 0)) (call $uc_aR (i32.const 2))
              (call $uc_aR (i32.const 0)) (call $uc_aR (i32.const 2))
              (local.get $src) (call $uc_aN (i32.load offset=12 (local.get $R)))
              (call $uc_xstub))
        (return (i32.const 0))))
    (if (i32.eq (local.get $k) (i32.const 27))
      (then (return (call $uc_mmx_insn (local.get $R)))))
    (if (i32.eq (local.get $k) (i32.const 32))
      (then (return (call $uc_x87_insn (local.get $R)))))
    (if (i32.eq (local.get $k) (i32.const 34))
      (then (return (call $uc_sse_insn (local.get $R)))))
    ;; leave: the load into a scratch first (its deopt re-runs the leave
    ;; with nothing changed), then ESP and EBP
    (if (i32.eq (local.get $k) (i32.const 33))
      (then
        (if (global.get $uc_fwd_kind) (then (return (i32.const 30))))
        (local.set $v (call $uc_scratch))
        (call $uc_load (local.get $O1) (i32.const 32) (i32.const 0) (local.get $v))
        (call $uc_o3 (i32.const 8) (call $uc_aR (i32.const 4)) (call $uc_aR (i32.const 5)) (call $uc_aN (i32.const 4)))
        (call $uc_o2 (i32.const 2) (call $uc_aR (i32.const 5)) (local.get $v))
        (return (i32.const 0))))
    (i32.const 19))

  ;; Kind 32: one 07d op per x87 instruction. A memory form proves its
  ;; access in a window first (07d $uop_x87: a miss re-guards, else exits to
  ;; this instruction's stub with nothing changed) and only then runs
  ;; $fpu_exec_mem, so the deopt re-runs the whole instruction threaded.
  ;; The 07d native x87 op for a kind-32 instruction, with the fast arm's
  ;; code bits (16 and up, 07d's "native x87" header) above it: op | bits,
  ;; or 0 for the 88-90 service op. $code is 88-90's code word, $mem
  ;; whether the form has a memory operand. Every form here has one 06 arm
  ;; whose arithmetic the 07d arm repeats; FTST, the constants, the
  ;; transcendentals, FFREE, the DA/DE integer memory forms and the m16/m80
  ;; forms stay service ops.
  (func $uc_x87_native_op (param $code i32) (param $mem i32) (result i32)
    (local $g i32) (local $r i32) (local $rm i32) (local $a i32)
    ;; --uop-opt 0x80000 X87N only: without it every form is a service op
    ;; (07d's arms are exact since 20261127; d1c84808 had turned them off)
    (if (i32.eqz (i32.and (global.get $uop_opt) (i32.const 0x80000))) (then (return (i32.const 0))))
    (local.set $g (i32.and (i32.shr_u (local.get $code) (i32.const 8)) (i32.const 7)))
    (local.set $r (i32.and (i32.shr_u (local.get $code) (i32.const 4)) (i32.const 7)))
    (local.set $rm (i32.and (local.get $code) (i32.const 7)))
    ;; $fpu_arith's operation r (D8 / DC memory, D8 register): kind, swap
    ;; for the reversed forms, ZE for the divides, a pop for FCOMP
    (local.set $a
      (if (result i32) (i32.lt_u (i32.sub (local.get $r) (i32.const 2)) (i32.const 2))
        (then (i32.or (i32.const 0x40000) (i32.shl (i32.sub (local.get $r) (i32.const 2)) (i32.const 22))))
        (else (i32.or (i32.or
          (i32.shl (select (local.get $r)
                           (i32.add (i32.const 2) (i32.shr_u (i32.sub (local.get $r) (i32.const 4)) (i32.const 1)))
                           (i32.lt_u (local.get $r) (i32.const 2)))
                   (i32.const 16))
          (select (i32.const 0x80000) (i32.const 0) (i32.and (local.get $r) (i32.const 1))))
          (select (i32.const 0x100000) (i32.const 0) (i32.ge_u (local.get $r) (i32.const 6)))))))
    ;; r0 add / r1 mul carry no swap even though r is odd: r1's bit is the kind
    (if (i32.eq (local.get $r) (i32.const 1)) (then (local.set $a (i32.const 0x10000))))
    (if (local.get $mem)
      (then
        (if (i32.eqz (local.get $g)) (then (return (i32.or (i32.const 98) (local.get $a)))))
        (if (i32.eq (local.get $g) (i32.const 4)) (then (return (i32.or (i32.const 99) (local.get $a)))))
        (if (i32.eq (local.get $g) (i32.const 1))
          (then
            (if (i32.eqz (local.get $r)) (then (return (i32.const 91))))
            (if (i32.eq (local.get $r) (i32.const 2)) (then (return (i32.const 94))))
            (if (i32.eq (local.get $r) (i32.const 3)) (then (return (i32.const 0x1005E))))
            (if (i32.eq (local.get $r) (i32.const 5)) (then (return (i32.const 100))))
            (if (i32.eq (local.get $r) (i32.const 7)) (then (return (i32.const 101))))
            (return (i32.const 0))))
        (if (i32.eq (local.get $g) (i32.const 5))
          (then
            (if (i32.eqz (local.get $r)) (then (return (i32.const 92))))
            (if (i32.eq (local.get $r) (i32.const 2)) (then (return (i32.const 95))))
            (if (i32.eq (local.get $r) (i32.const 3)) (then (return (i32.const 0x1005F))))
            (return (i32.const 0))))
        (if (i32.eq (local.get $g) (i32.const 3))
          (then
            (if (i32.eqz (local.get $r)) (then (return (i32.const 93))))
            (if (i32.eq (local.get $r) (i32.const 2)) (then (return (i32.const 96))))
            (if (i32.eq (local.get $r) (i32.const 3)) (then (return (i32.const 0x10060))))
            (return (i32.const 0))))
        ;; DF /5 FILD m64 (93 bit 16), DF /7 FISTP m64
        (if (i32.eq (local.get $g) (i32.const 7))
          (then
            (if (i32.eq (local.get $r) (i32.const 5)) (then (return (i32.const 0x1005D))))
            (if (i32.eq (local.get $r) (i32.const 7)) (then (return (i32.const 97))))))
        (return (i32.const 0))))
    ;; register forms. 105's bit 24: the 8-byte layout
    ;; D8: $fpu_arith on ST(0), ST(rm), as the memory forms
    (if (i32.eqz (local.get $g)) (then (return (i32.or (i32.const 0x1000069) (local.get $a)))))
    ;; DC / DE: ST(rm) = ST(0) op ST(rm) with no ZE; add and mul are
    ;; v op ST(0) (swapped, as 06 writes them); DE pops. DC/2-3 (the FCOM /
    ;; FCOMP aliases, 06's f64 $fpu_compare, not the image's) stay service
    ;; ops; DE/3 rm 1 is FCOMPP.
    (if (i32.or (i32.eq (local.get $g) (i32.const 4)) (i32.eq (local.get $g) (i32.const 6)))
      (then
        (if (i32.lt_u (i32.sub (local.get $r) (i32.const 2)) (i32.const 2))
          (then
            (if (i32.and (i32.eq (local.get $g) (i32.const 6))
                         (i32.and (i32.eq (local.get $r) (i32.const 3)) (i32.eq (local.get $rm) (i32.const 1))))
              (then (return (i32.const 0x1840069))))
            (return (i32.const 0))))
        (return (i32.or (i32.or (i32.const 0x1200069)
                                (select (i32.const 0x400000) (i32.const 0) (i32.eq (local.get $g) (i32.const 6))))
                        (i32.or (i32.and (local.get $a) (i32.const 0x70000))
                                (select (i32.const 0x80000) (i32.const 0)
                                        (i32.or (i32.lt_u (local.get $r) (i32.const 2))
                                                (i32.and (local.get $r) (i32.const 1)))))))))
    ;; D9 C0+i FLD ST(i) / C8+i FXCH: 07d's exact moves 102 / 103
    (if (i32.eq (local.get $g) (i32.const 1))
      (then
        (if (i32.eqz (local.get $r)) (then (return (i32.const 102))))
        (if (i32.eq (local.get $r) (i32.const 1)) (then (return (i32.const 103))))
        (return (i32.const 0))))
    ;; DD /4-5 FUCOM / FUCOMP: the image compare (kind 1 answers as kind 0);
    ;; DD /2-3 FST / FSTP ST(i): 104 (code bit 4 is the pop)
    (if (i32.eq (local.get $g) (i32.const 5))
      (then
        (if (i32.lt_u (i32.sub (local.get $r) (i32.const 2)) (i32.const 2)) (then (return (i32.const 104))))
        (if (i32.eq (local.get $r) (i32.const 4)) (then (return (i32.const 0x1040069))))
        (if (i32.eq (local.get $r) (i32.const 5)) (then (return (i32.const 0x1440069))))
        (return (i32.const 0))))
    ;; DA E9 FUCOMPP
    (if (i32.and (i32.eq (local.get $g) (i32.const 2))
                 (i32.and (i32.eq (local.get $r) (i32.const 5)) (i32.eq (local.get $rm) (i32.const 1))))
      (then (return (i32.const 0x1840069))))
    (if (i32.and (i32.eq (local.get $g) (i32.const 7))
                 (i32.and (i32.eq (local.get $r) (i32.const 4)) (i32.eqz (local.get $rm))))
      (then (return (i32.const 107))))
    (i32.const 0))

  (func $uc_x87_insn (param $R i32) (result i32)
    (local $O0 i32) (local $form i32) (local $code i32) (local $nat i32)
    (local.set $O0 (i32.add (local.get $R) (i32.const 56)))
    (local.set $form (i32.load offset=28 (local.get $R)))
    ;; $uc_sp_role gives kind 32 no role, so no slot is forwarded to it
    (if (global.get $uc_fwd_kind) (then (return (i32.const 30))))
    (local.set $code (i32.load offset=12 (local.get $R)))
    (if (global.get $uc_x87_native)
      (then (local.set $nat (call $uc_x87_native_op (local.get $code) (i32.ne (local.get $form) (i32.const 0))))))
    ;; Mode B (--x87-double): the register moves 102-104 compile without
    ;; their exactness test (07d ux-mv-bad; uop-tier-design 49)
    (if (i32.and (global.get $x87_double)
                 (i32.lt_u (i32.sub (local.get $nat) (i32.const 102)) (i32.const 3)))
      (then (local.set $nat (i32.or (local.get $nat) (i32.const 0x20000)))))
    (if (local.get $nat)
      (then (local.set $code (i32.or (i32.and (local.get $code) (i32.const 0xFFFF))
                                     (i32.and (local.get $nat) (i32.const 0xFFFF0000))))))
    ;; X87CB: a native compare (kind 4) remembered for the FNSTSW AX after
    ;; it; an FNSTSW AX straight after (no item between, the next address)
    ;; takes the compare over; anything else forgets it
    (global.set $uc_cb_sw (i32.const -1))
    (if (i32.and (i32.eq (local.get $nat) (i32.const 107))
                 (i32.and (i32.ge_s (global.get $uc_cb_at) (i32.const 0))
                          (i32.eq (global.get $uc_cb_eip) (i32.load (local.get $R)))))
      (then (if (i32.eq (i32.add (global.get $uc_cb_at) (call $uc_item_len (global.get $uc_cb_at)))
                        (global.get $uc_nitems))
              (then (global.set $uc_cb_sw (global.get $uc_cb_at))))))
    (global.set $uc_cb_at (i32.const -1))
    (if (i32.and (i32.ne (i32.and (global.get $uop_opt) (i32.const 0x100000)) (i32.const 0))
                 (i32.and (i32.eq (i32.and (i32.shr_u (local.get $nat) (i32.const 16)) (i32.const 7)) (i32.const 4))
                          (i32.or (i32.eq (i32.and (local.get $nat) (i32.const 0xFF)) (i32.const 105))
                                  (i32.lt_u (i32.sub (i32.and (local.get $nat) (i32.const 0xFF)) (i32.const 98)) (i32.const 2)))))
      (then (global.set $uc_cb_at (global.get $uc_nitems))
            (global.set $uc_cb_eip (i32.load offset=4 (local.get $R)))))
    ;; XLDOP: FADD/FMUL/FSUB(R)/FDIV(R) m32/m64 (98/99, kind 0-3, no pop)
    ;; right after a native FLD m32/m64 (no item between, the next address)
    (if (i32.and (i32.and (i32.ne (i32.and (global.get $uop_opt) (i32.shl (i32.const 1) (i32.const 27))) (i32.const 0))
                          (i32.ge_s (global.get $uc_lo_at) (i32.const 0)))
                 (i32.and (i32.lt_u (i32.sub (i32.and (local.get $nat) (i32.const 0xFF)) (i32.const 98)) (i32.const 2))
                          (i32.eqz (i32.and (local.get $nat) (i32.const 0xC40000)))))
      (then
        (if (i32.and (i32.eq (global.get $uc_lo_eip) (i32.load (local.get $R)))
                     (i32.eq (i32.add (global.get $uc_lo_at) (call $uc_item_len (global.get $uc_lo_at)))
                             (global.get $uc_nitems)))
          (then (i32.store offset=8 (i32.add (global.get $UC_ITEMS) (global.get $uc_lo_at))
                  (i32.or (i32.load offset=8 (i32.add (global.get $UC_ITEMS) (global.get $uc_lo_at))) (i32.const 0x20000)))))))
    (global.set $uc_lo_at (i32.const -1))
    (if (i32.and (i32.ne (local.get $form) (i32.const 0))
                 (i32.lt_u (i32.sub (local.get $nat) (i32.const 91)) (i32.const 2)))
      (then (global.set $uc_lo_at (global.get $uc_nitems))
            (global.set $uc_lo_eip (i32.load offset=4 (local.get $R)))))
    (if (i32.eqz (local.get $form))
      (then
        (if (i32.eq (local.get $nat) (i32.const 107))
          (then (global.set $uc_v2c_at (global.get $uc_nitems))
                (global.set $uc_v2c_eip (i32.load offset=4 (local.get $R)))))
        (call $uc_o1 (select (i32.and (local.get $nat) (i32.const 0xFF)) (i32.const 90) (local.get $nat))
                     (call $uc_aN (local.get $code)))
        (return (i32.const 0))))
    (call $uc_emit (select (i32.and (local.get $nat) (i32.const 0xFF))
                           (select (i32.const 89) (i32.const 88) (i32.eq (local.get $form) (i32.const 2)))
                           (local.get $nat))
      (i32.const 7)
      (call $uc_aN (local.get $code))
      (call $uc_mbase (local.get $O0)) (call $uc_midx (local.get $O0))
      (call $uc_aN (i32.load offset=12 (local.get $O0))) (call $uc_aN (i32.load offset=16 (local.get $O0)))
      (call $uc_win (local.get $O0) (i32.eq (local.get $form) (i32.const 2))) (call $uc_xstub))
    (i32.const 0))

  ;; Kind 34: one 07d op per SSE instruction, calling the 06c handler
  ;; 07-decoder would have emitted for it. A memory form proves its access
  ;; in a window first (07d: a miss re-guards, else exits to this
  ;; instruction's stub with nothing changed), so the handler never faults
  ;; and a deopt re-runs the whole instruction threaded. The code word is
  ;; the handler's operand word | bytes << 24; the handler index rides in
  ;; the scale word above the scale (sc | h << 8: wasm's shift count is
  ;; taken mod 32, so the shared guard reads the scale unchanged).
  ;; ---- --uop-sse-native: the hot forms as 07d ops of their own ----
  ;; The subop of a kind-34 record: the operand word's bits 8-15, except
  ;; where $uc_sse_decode chose a dedicated scalar handler, whose word keeps
  ;; only the low byte -- the handler names the subop then.
  (func $uc_sse_sub (param $R i32) (result i32)
    (local $h i32)
    (local.set $h (i32.load offset=32 (local.get $R)))
    (if (i32.lt_u (i32.sub (local.get $h) (i32.const 486)) (i32.const 3)) (then (return (i32.const 2))))
    (if (i32.lt_u (i32.sub (local.get $h) (i32.const 478)) (i32.const 2)) (then (return (i32.const 10))))
    (if (i32.lt_u (i32.sub (local.get $h) (i32.const 480)) (i32.const 2)) (then (return (i32.const 14))))
    (if (i32.lt_u (i32.sub (local.get $h) (i32.const 482)) (i32.const 2)) (then (return (i32.const 11))))
    (if (i32.lt_u (i32.sub (local.get $h) (i32.const 484)) (i32.const 2)) (then (return (i32.const 13))))
    (if (i32.lt_u (i32.sub (local.get $h) (i32.const 489)) (i32.const 2)) (then (return (i32.const 12))))
    (i32.and (i32.shr_u (i32.load offset=12 (local.get $R)) (i32.const 8)) (i32.const 0xFF)))

  ;; The 07d native op for a kind-34 record, or 0 (the handler-calling
  ;; 108-110). Each native op is the arm of the handler $uc_sse_decode
  ;; picked, written out on the XMM file (see 07d "native SSE"), so the
  ;; result is the threaded one bit for bit; test-uop-compiler's
  ;; sse-native-* cases and test-uop-sse-native.js check it. Register forms:
  ;;   120 mov 0 (MOVAPS/MOVUPS/MOVAPD/MOVDQA)  121 MOVSS 2  122 CVTSS2SD 39
  ;;   123 CVTPS2PD 38  124 CVTSD2SS 76  125 CVTPD2PS 44  126 ADD/MUL/SUBSD
  ;;   40-42  127 ADD/MUL/DIV/SUBSS 10 11 13 14  128 (U)COMISS 12
  ;;   129 (U)COMISD 56  130 CVTSI2SS 17  131 CVTSI2SD 72  132 CVTTSS2SI 6
  ;;   133 XORPS/ANDPS/ANDNPS/ORPS 1 22 23 24  142 MOVSD/MOVQ 37
  ;; memory forms (109's layout, so a window miss is 109's service op):
  ;;   134 MOVSS load 2  135 MOVSS store 2  136 MOVSD/MOVQ load 37
  ;;   137 MOVSD/MOVQ store 37  138 m128 load 0  139 m128 store 0
  ;;   140 ADD/MUL/DIV/SUBSS m32 10 11 13 14  141 CVTSS2SD m32 39
  ;;   119 MOVLPS 30 / MOVHPS 4 m64 load, ADD/MUL/DIV/SUBPS m128 8 9 15 16
  ;; and 133 takes ADD/MUL/DIV/SUBPS 8 9 15 16 and SHUFPS 7 between
  ;; registers (uop-tier-design 44)
  ;; Subops 07d's ux-ps-op runs beyond section 44's set (133 between
  ;; registers, 119 from m128; uop-tier-design 48): UNPCKLPS 3, SQRT/
  ;; RSQRT/RCPPS 19-21, MAXPS 25, MINPS 26, CMPPS 31, and XORPS 1 / ANDPS /
  ;; ANDNPS / ORPS 22-24 from m128 too; register only (lane
  ;; 0, or a register-only opcode): MOVLHPS 4, SQRTSS 27 RSQRTSS 28 RCPSS
  ;; 29, MOVMSKPS 32 (a general destination), MINSS 46 MAXSS 47 CMPSS 48,
  ;; UNPCKHPS 49, MOVHLPS 50. UNPCKHPS m128 stays threaded (06c checks its
  ;; alignment); SHUFPS m128 joins 119 too, and SHUFPS 7 between
  ;; registers with an imm8 of 0. Off under --no-uop-sse-packed and under
  ;; --uop-opt without 0x40000000 (S48).
  (func $uc_sse48 (result i32)
    (i32.and (i32.eq (global.get $uc_sse_native) (i32.const 1))
             (i32.ne (i32.and (global.get $uop_opt) (i32.const 0x40000000)) (i32.const 0))))
  (func $uc_ssen_ps (param $sub i32) (param $mem i32) (result i32)
    (if (i32.eqz (call $uc_sse48)) (then (return (i32.const 0))))
    (if (i32.or (i32.or (i32.or (i32.eq (local.get $sub) (i32.const 3)) (i32.eq (local.get $sub) (i32.const 7)))
                        (i32.eq (local.get $sub) (i32.const 31)))
                (i32.or (i32.or (i32.lt_u (i32.sub (local.get $sub) (i32.const 19)) (i32.const 6))
                                (i32.eq (local.get $sub) (i32.const 1)))
                        (i32.lt_u (i32.sub (local.get $sub) (i32.const 25)) (i32.const 2))))
      (then (return (i32.const 1))))
    (if (local.get $mem) (then (return (i32.const 0))))
    (i32.or (i32.or (i32.eq (local.get $sub) (i32.const 4)) (i32.eq (local.get $sub) (i32.const 32)))
            (i32.or (i32.lt_u (i32.sub (local.get $sub) (i32.const 27)) (i32.const 3))
                    (i32.lt_u (i32.sub (local.get $sub) (i32.const 46)) (i32.const 5)))))

  (func $uc_ssen_op (param $R i32) (result i32)
    (local $sub i32) (local $form i32)
    (if (i32.eqz (global.get $uc_sse_native)) (then (return (i32.const 0))))
    (local.set $sub (call $uc_sse_sub (local.get $R)))
    (local.set $form (i32.load offset=28 (local.get $R)))
    ;; an imm8 form keeps the handler, but for SHUFPS between registers
    ;; (133, the imm8 in its k word)
    (if (i32.ne (i32.and (i32.load offset=12 (local.get $R)) (i32.const 0xFF0000)) (i32.const 0))
      (then
        (if (i32.and (i32.eqz (local.get $form)) (i32.eq (local.get $sub) (i32.const 7)))
          (then (return (select (i32.const 133) (i32.const 0) (i32.ne (global.get $uc_sse_native) (i32.const 2))))))
        ;; SHUFPS m128, CMPPS, CMPSS (S48): the predicate / imm8 rides along
        (if (i32.or (i32.eqz (call $uc_sse48))
                    (i32.eqz (i32.or (i32.or (i32.eq (local.get $sub) (i32.const 7)) (i32.eq (local.get $sub) (i32.const 31)))
                                     (i32.eq (local.get $sub) (i32.const 48)))))
          (then (return (i32.const 0))))))
    (if (call $uc_ssen_ps (local.get $sub) (i32.ne (local.get $form) (i32.const 0)))
      (then (return (select (i32.const 133) (select (i32.const 0) (i32.const 119) (i32.eq (local.get $form) (i32.const 2)))
                            (i32.eqz (local.get $form))))))
    (if (i32.eqz (local.get $form))
      (then
        (if (i32.eqz (local.get $sub)) (then (return (i32.const 120))))
        (if (i32.eq (local.get $sub) (i32.const 2)) (then (return (i32.const 121))))
        (if (i32.eq (local.get $sub) (i32.const 39)) (then (return (i32.const 122))))
        (if (i32.eq (local.get $sub) (i32.const 38)) (then (return (i32.const 123))))
        (if (i32.eq (local.get $sub) (i32.const 76)) (then (return (i32.const 124))))
        (if (i32.eq (local.get $sub) (i32.const 44)) (then (return (i32.const 125))))
        (if (i32.lt_u (i32.sub (local.get $sub) (i32.const 40)) (i32.const 3)) (then (return (i32.const 126))))
        (if (i32.or (i32.lt_u (i32.sub (local.get $sub) (i32.const 10)) (i32.const 2))
                    (i32.lt_u (i32.sub (local.get $sub) (i32.const 13)) (i32.const 2)))
          (then (return (i32.const 127))))
        (if (i32.eq (local.get $sub) (i32.const 12)) (then (return (i32.const 128))))
        (if (i32.eq (local.get $sub) (i32.const 56)) (then (return (i32.const 129))))
        (if (i32.eq (local.get $sub) (i32.const 17)) (then (return (i32.const 130))))
        (if (i32.eq (local.get $sub) (i32.const 72)) (then (return (i32.const 131))))
        (if (i32.eq (local.get $sub) (i32.const 6)) (then (return (i32.const 132))))
        (if (i32.eq (local.get $sub) (i32.const 37)) (then (return (i32.const 142))))
        (if (i32.or (i32.eq (local.get $sub) (i32.const 1))
                    (i32.lt_u (i32.sub (local.get $sub) (i32.const 22)) (i32.const 3)))
          (then (return (i32.const 133))))
        ;; ADDPS 8 MULPS 9 DIVPS 15 SUBPS 16 (and SHUFPS 7, above)
        (if (i32.and (i32.or (i32.lt_u (i32.sub (local.get $sub) (i32.const 8)) (i32.const 2))
                             (i32.lt_u (i32.sub (local.get $sub) (i32.const 15)) (i32.const 2)))
                     (i32.ne (global.get $uc_sse_native) (i32.const 2)))
          (then (return (i32.const 133))))
        (return (i32.const 0))))
    (if (i32.eq (local.get $form) (i32.const 2))
      (then
        (if (i32.eq (local.get $sub) (i32.const 2)) (then (return (i32.const 135))))
        (if (i32.eq (local.get $sub) (i32.const 37)) (then (return (i32.const 137))))
        (if (i32.eqz (local.get $sub)) (then (return (i32.const 139))))
        (return (i32.const 0))))
    (if (i32.eq (local.get $sub) (i32.const 2)) (then (return (i32.const 134))))
    (if (i32.eq (local.get $sub) (i32.const 37)) (then (return (i32.const 136))))
    (if (i32.eqz (local.get $sub)) (then (return (i32.const 138))))
    (if (i32.or (i32.lt_u (i32.sub (local.get $sub) (i32.const 10)) (i32.const 2))
                (i32.lt_u (i32.sub (local.get $sub) (i32.const 13)) (i32.const 2)))
      (then (return (i32.const 140))))
    (if (i32.eq (local.get $sub) (i32.const 39)) (then (return (i32.const 141))))
    ;; 119 XPMEM: MOVLPS 30 / MOVHPS 4 m64 loads, ADDPS 8 MULPS 9 DIVPS 15
    ;; SUBPS 16 m128
    (if (i32.and (i32.or (i32.or (i32.eq (local.get $sub) (i32.const 30)) (i32.eq (local.get $sub) (i32.const 4)))
                         (i32.or (i32.lt_u (i32.sub (local.get $sub) (i32.const 8)) (i32.const 2))
                                 (i32.lt_u (i32.sub (local.get $sub) (i32.const 15)) (i32.const 2))))
                 (i32.ne (global.get $uc_sse_native) (i32.const 2)))
      (then (return (i32.const 119))))
    (i32.const 0))

  (func $uc_sse_insn (param $R i32) (result i32)
    (local $O i32) (local $form i32) (local $code i32) (local $h i32) (local $nat i32) (local $w i32)
    (local $sub i32) (local $a i64) (local $b i64)
    (if (global.get $uc_fwd_kind) (then (return (i32.const 30))))
    (local.set $form (i32.load offset=28 (local.get $R)))
    (local.set $h (i32.load offset=32 (local.get $R)))
    (local.set $code (i32.or (i32.and (i32.load offset=12 (local.get $R)) (i32.const 0xFFFFFF))
                             (i32.shl (i32.and (i32.load offset=36 (local.get $R)) (i32.const 0xFF)) (i32.const 24))))
    (local.set $nat (call $uc_ssen_op (local.get $R)))
    (local.set $sub (call $uc_sse_sub (local.get $R)))
    ;; native register form: op d s [k], d / s the XMM byte offsets in the
    ;; file (n * 16), a general register as its slot (aR); k the subop
    (if (i32.and (i32.eqz (local.get $form)) (i32.ne (local.get $nat) (i32.const 0)))
      (then
        (local.set $w (i32.load offset=12 (local.get $R)))
        (local.set $a (call $uc_aN (i32.and (local.get $w) (i32.const 0x70))))
        (local.set $b (call $uc_aN (i32.shl (i32.and (local.get $w) (i32.const 7)) (i32.const 4))))
        ;; CVTTSS2SI 132, MOVMSKPS (133 sub 32): a general destination
        (if (i32.or (i32.eq (local.get $nat) (i32.const 132))
                    (i32.and (i32.eq (local.get $nat) (i32.const 133)) (i32.eq (local.get $sub) (i32.const 32))))
          (then (local.set $a (call $uc_aR (i32.and (i32.shr_u (local.get $w) (i32.const 4)) (i32.const 7))))))
        (if (i32.or (i32.eq (local.get $nat) (i32.const 130)) (i32.eq (local.get $nat) (i32.const 131)))
          (then (local.set $b (call $uc_aR (i32.and (local.get $w) (i32.const 7))))))
        (if (i32.or (i32.or (i32.eq (local.get $nat) (i32.const 126)) (i32.eq (local.get $nat) (i32.const 127)))
                    (i32.eq (local.get $nat) (i32.const 133)))
          (then (call $uc_o3 (local.get $nat) (local.get $a) (local.get $b)
                  ;; 133's k: the subop, SHUFPS's imm8 in bits 8-15
                  (call $uc_aN (i32.or (local.get $sub)
                                       (i32.shl (i32.and (i32.shr_u (i32.load offset=12 (local.get $R)) (i32.const 16)) (i32.const 0xFF))
                                                (i32.const 8))))))
          (else (call $uc_o2 (local.get $nat) (local.get $a) (local.get $b))))
        (return (i32.const 0))))
    ;; a native memory form names its subop in the code word's bits 8-15,
    ;; where a dedicated handler's word (low byte only) has nothing
    (if (local.get $nat)
      (then (local.set $code (i32.or (local.get $code) (i32.shl (local.get $sub) (i32.const 8))))))
    (if (i32.eqz (local.get $form))
      (then (call $uc_o2 (i32.const 108) (call $uc_aN (local.get $code)) (call $uc_aN (local.get $h)))
            (return (i32.const 0))))
    (local.set $O (i32.add (local.get $R) (select (i32.const 56) (i32.const 80) (i32.eq (local.get $form) (i32.const 2)))))
    (call $uc_emit (if (result i32) (local.get $nat) (then (local.get $nat))
                     (else (select (i32.const 110) (i32.const 109) (i32.eq (local.get $form) (i32.const 2)))))
      (i32.const 7)
      (call $uc_aN (local.get $code))
      (call $uc_mbase (local.get $O)) (call $uc_midx (local.get $O))
      (call $uc_aN (i32.or (i32.load offset=12 (local.get $O)) (i32.shl (local.get $h) (i32.const 8))))
      (call $uc_aN (i32.load offset=16 (local.get $O)))
      (call $uc_win (local.get $O) (i32.eq (local.get $form) (i32.const 2))) (call $uc_xstub))
    (i32.const 0))

  ;; Kind 27. Each form makes at most one guest memory access, and makes it
  ;; first, so its deopt stub re-runs the whole instruction in threaded code
  ;; with nothing yet changed. A memory source is staged in cell 8 so the
  ;; destination is written only after the load succeeded. The 07d ops keep
  ;; 06c's physical-image contract themselves: the op that completes an
  ;; instruction publishes the destination's image and sets TOP 0 / all tags
  ;; valid, after the instruction's last possible exit (07d "MMX").
  (func $uc_mmx_insn (param $R i32) (result i32)
    (local $sub i32) (local $form i32)
    ;; --uop-mmx=decline: the tier as it was from d1c848083 until the 07d
    ;; ops published the image (every MMX instruction refused)
    (if (i32.eq (global.get $uc_mmx) (i32.const 2)) (then (return (i32.const 28))))
    (local.set $sub (i32.load offset=12 (local.get $R)))
    (local.set $form (i32.load offset=28 (local.get $R)))
    ;; a form lowered to MXOP whose subop 07d's br_table has no arm for
    (if (i32.and (i32.lt_u (local.get $form) (i32.const 2))
                 (i32.and (i32.ne (local.get $sub) (i32.const 1)) (i32.ne (local.get $sub) (i32.const 2))))
      (then (if (i32.eqz (call $uc_mx_sub_ok (local.get $sub))) (then (return (i32.const 29))))))
    (call $uc_mmx_body (local.get $R)))

  ;; The subops 07d's MXOP/MXSHI br_table has an arm for: under 64 a bit of
  ;; the mask, then pminub..pavgw and the shift groups.
  (func $uc_mx_sub_ok (param $sub i32) (result i32)
    (if (i32.lt_u (local.get $sub) (i32.const 64))
      (then (return (i32.wrap_i64 (i64.and (i64.shr_u (i64.const 0x773333FF000FFFF9)
                                                      (i64.extend_i32_u (local.get $sub))) (i64.const 1))))))
    (i32.or (i32.or (i32.or (i32.eq (local.get $sub) (i32.const 64)) (i32.eq (local.get $sub) (i32.const 68)))
                    (i32.or (i32.eq (local.get $sub) (i32.const 73)) (i32.eq (local.get $sub) (i32.const 77))))
            (i32.or (i32.lt_u (i32.sub (local.get $sub) (i32.const 80)) (i32.const 2))
                    (i32.and (i32.lt_u (i32.sub (local.get $sub) (i32.const 129)) (i32.const 10))
                             (i32.ne (i32.and (i32.sub (local.get $sub) (i32.const 128)) (i32.const 3)) (i32.const 0))))))

  (func $uc_mmx_body (param $R i32) (result i32)
    (local $O0 i32) (local $O1 i32) (local $sub i32) (local $form i32) (local $t i64)
    (local.set $O0 (i32.add (local.get $R) (i32.const 56)))
    (local.set $O1 (i32.add (local.get $R) (i32.const 80)))
    (local.set $sub (i32.load offset=12 (local.get $R)))
    (local.set $form (i32.load offset=28 (local.get $R)))
    ;; a stack slot forwarded to an elided push's temp: the MMX forms do not
    ;; take one ($uc_sp_role gives kind 27 no role, so this does not happen)
    (if (global.get $uc_fwd_kind) (then (return (i32.const 30))))
    ;; EMMS
    (if (i32.eq (local.get $form) (i32.const 4))
      (then
        (call $uc_emit (i32.const 86) (i32.const 0) (i64.const 0) (i64.const 0) (i64.const 0)
              (i64.const 0) (i64.const 0) (i64.const 0) (i64.const 0))
        (return (i32.const 0))))
    ;; mm, imm8: the 71-73 shifts
    (if (i32.eq (local.get $form) (i32.const 3))
      (then
        (call $uc_emit (i32.const 75) (i32.const 4) (call $uc_aN (local.get $sub))
              (call $uc_aM (i32.load offset=4 (local.get $O0))) (call $uc_aM (i32.load offset=4 (local.get $O0)))
              (call $uc_aN (i32.and (i32.load offset=16 (local.get $O1)) (i32.const 0xFF)))
              (i64.const 0) (i64.const 0) (i64.const 0))
        (return (i32.const 0))))
    ;; register forms
    (if (i32.eqz (local.get $form))
      (then
        ;; movd mm, r32
        (if (i32.eq (local.get $sub) (i32.const 1))
          (then (call $uc_o2 (i32.const 76) (call $uc_aM (i32.load offset=4 (local.get $O0)))
                             (call $uc_aR (i32.load offset=4 (local.get $O1))))
                (return (i32.const 0))))
        ;; movd r32, mm
        (if (i32.eq (local.get $sub) (i32.const 2))
          (then (call $uc_o2 (i32.const 77) (call $uc_aR (i32.load offset=4 (local.get $O0)))
                             (call $uc_aM (i32.load offset=4 (local.get $O1))))
                (return (i32.const 0))))
        (call $uc_mx_op (local.get $sub) (i32.load offset=4 (local.get $O0))
                        (call $uc_aM (i32.load offset=4 (local.get $O1))))
        (return (i32.const 0))))
    ;; mm, mem
    (if (i32.eq (local.get $form) (i32.const 1))
      (then
        (if (i32.eq (local.get $sub) (i32.const 1))
          (then ;; movd mm, m32: 4 bytes, zero-extended
            (local.set $t (call $uc_scratch))
            (call $uc_load (local.get $O1) (i32.const 32) (i32.const 0) (local.get $t))
            (call $uc_o2 (i32.const 76) (call $uc_aM (i32.load offset=4 (local.get $O0))) (local.get $t))
            (return (i32.const 0))))
        ;; every other memory source is 8 bytes, as 06c's $mmx_load64 reads it
        ;; (punpckl* included); movq loads straight into its destination
        (call $uc_ldx64 (local.get $O1)
          (call $uc_aM (select (i32.load offset=4 (local.get $O0)) (i32.const 8) (i32.eqz (local.get $sub)))))
        (if (local.get $sub)
          (then (call $uc_mx_op (local.get $sub) (i32.load offset=4 (local.get $O0)) (call $uc_aM (i32.const 8)))))
        (return (i32.const 0))))
    ;; mem, mm: movd m32 (MXST32) / movq m64 / movntq m64 (STX64), one op
    ;; each so that the store is the instruction's last possible exit
    (call $uc_emit (select (i32.const 114) (i32.const 73) (i32.eq (local.get $sub) (i32.const 2))) (i32.const 7) (call $uc_aM (i32.load offset=4 (local.get $O1)))
      (call $uc_mbase (local.get $O0)) (call $uc_midx (local.get $O0))
      (call $uc_aN (i32.load offset=12 (local.get $O0))) (call $uc_aN (i32.load offset=16 (local.get $O0)))
      (call $uc_win (local.get $O0) (i32.const 1)) (call $uc_xstub))
    (i32.const 0))

  ;; MXOP sub: cell d = op(cell d, src)
  (func $uc_mx_op (param $sub i32) (param $d i32) (param $src i64)
    (call $uc_emit (i32.const 74) (i32.const 4) (call $uc_aN (local.get $sub))
          (call $uc_aM (local.get $d)) (call $uc_aM (local.get $d)) (local.get $src)
          (i64.const 0) (i64.const 0) (i64.const 0)))

  ;; LDX64: the 8 bytes at memory operand o into cell dst
  (func $uc_ldx64 (param $o i32) (param $dst i64)
    (call $uc_emit (i32.const 72) (i32.const 7) (local.get $dst)
      (call $uc_mbase (local.get $o)) (call $uc_midx (local.get $o))
      (call $uc_aN (i32.load offset=12 (local.get $o))) (call $uc_aN (i32.load offset=16 (local.get $o)))
      (call $uc_win (local.get $o) (i32.const 0)) (call $uc_xstub)))

  (func $uc_alu (param $R i32) (result i32)
    (local $O0 i32) (local $A i32) (local $B i32) (local $op i32) (local $w i32)
    (local $a i32) (local $r32 i32) (local $dst i64) (local $va i64) (local $vb i64) (local $imm i32)
    (local.set $O0 (i32.add (local.get $R) (i32.const 56)))
    (local.set $a (call $uc_pid (local.get $R)))
    (local.set $op (i32.load offset=12 (local.get $R)))
    (local.set $w (i32.load offset=16 (local.get $R)))
    (local.set $A (call $uc_read (local.get $O0) (local.get $R) (i32.const 1)))
    (local.set $B (call $uc_read (i32.add (local.get $R) (i32.const 80)) (local.get $R) (i32.const 2)))
    (if (i32.eq (local.get $op) (i32.const 7))
      (then (call $uc_snap_after (local.get $R) (i32.const 1) (local.get $A))
            (call $uc_snap_after (local.get $R) (i32.const 2) (local.get $B))
            (return (i32.const 0))))
    ;; The source register is also the destination: keep its old value.
    (if (i32.and (i32.and (i32.eqz (i32.load (local.get $B))) (i32.eq (i32.load (local.get $O0)) (i32.const 1)))
                 (i32.eq (i32.load offset=4 (local.get $B)) (i32.load offset=4 (local.get $O0))))
      (then
        (call $uc_o2 (i32.const 2) (call $uc_aT (i32.const 7) (local.get $a)) (call $uc_aR (i32.load offset=4 (local.get $B))))
        (local.set $B (call $uc_ref_new (i32.const 1) (local.get $a) (i32.const 7) (i32.load offset=12 (local.get $B)) (i32.const 0)))))
    (local.set $r32 (i32.and (call $uc_ref_is_reg32 (local.get $O0)) (i32.eq (local.get $w) (i32.const 32))))
    (local.set $dst (if (result i64) (local.get $r32)
                      (then (call $uc_aR (i32.load offset=4 (local.get $O0)))) (else (call $uc_aT (i32.const 6) (local.get $a)))))
    (local.set $va (call $uc_rawof (local.get $A)))
    (if (i32.eq (i32.load (local.get $B)) (i32.const 2))
      (then
        (local.set $imm (i32.load offset=4 (local.get $B)))
        (call $uc_o3
          (if (result i32) (i32.or (i32.eqz (local.get $op)) (i32.eq (local.get $op) (i32.const 5))) (then (i32.const 8))
            (else (if (result i32) (i32.eq (local.get $op) (i32.const 4)) (then (i32.const 9))
              (else (select (i32.const 41) (i32.const 42) (i32.eq (local.get $op) (i32.const 1)))))))
          (local.get $dst) (local.get $va)
          (call $uc_aN (select (i32.sub (i32.const 0) (local.get $imm)) (local.get $imm) (i32.eq (local.get $op) (i32.const 5))))))
      (else
        (local.set $vb (call $uc_rawof (local.get $B)))
        (call $uc_o3
          (if (result i32) (i32.eqz (local.get $op)) (then (i32.const 3))
            (else (if (result i32) (i32.eq (local.get $op) (i32.const 5)) (then (i32.const 4))
              (else (if (result i32) (i32.eq (local.get $op) (i32.const 4)) (then (i32.const 5))
                (else (select (i32.const 6) (i32.const 7) (i32.eq (local.get $op) (i32.const 1)))))))))
          (local.get $dst) (local.get $va) (local.get $vb))))
    (if (i32.eqz (local.get $r32)) (then (call $uc_write (local.get $O0) (local.get $dst))))
    (call $uc_snap_after (local.get $R) (i32.const 3)
      (if (result i32) (local.get $r32)
        (then (call $uc_ref_new (i32.const 0) (i32.load offset=4 (local.get $O0)) (i32.const 0) (i32.const 0) (i32.const 0)))
        (else (call $uc_ref_new (i32.const 1) (local.get $a) (i32.const 6) (i32.const 0) (i32.const 0)))))
    (call $uc_snap_after (local.get $R) (i32.const 2) (local.get $B))
    (i32.const 0))

  ;; ---- flags ----
  ;; A producer's ref (name 1 A, 2 B, 3 R) at a consumer whose state says
  ;; `dirty` registers were written since the producer ran.
  (func $uc_pref (param $p i32) (param $name i32) (param $dirty i32) (result i32)
    (local $R i32) (local $ref i32)
    (local.set $R (call $uc_prod_rec (local.get $p)))
    (local.set $ref (i32.add (local.get $R)
      (select (i32.const 136) (select (i32.const 156) (i32.const 176) (i32.eq (local.get $name) (i32.const 2)))
              (i32.eq (local.get $name) (i32.const 1)))))
    (if (i32.and (i32.eqz (i32.load (local.get $ref)))
                 (i32.and (i32.shr_u (local.get $dirty) (i32.load offset=4 (local.get $ref))) (i32.const 1)))
      (then
        (call $uc_demand_add (i32.const 1) (local.get $name) (local.get $p))
        (return (call $uc_ref_new (i32.const 1) (local.get $p) (i32.add (i32.const 9) (local.get $name))
                                  (i32.load offset=12 (local.get $ref)) (i32.const 0)))))
    (local.get $ref))

  (func $uc_rkind (param $p i32) (result i32)
    (local $R i32)
    (local.set $R (call $uc_prod_rec (local.get $p)))
    (if (i32.lt_s (local.get $R) (i32.const 0)) (then (return (i32.const 0))))
    (i32.load offset=128 (local.get $R)))
  (func $uc_rw (param $p i32) (result i32)
    (i32.load offset=132 (call $uc_prod_rec (local.get $p))))
  (func $uc_mask (param $w i32) (result i32)
    (select (i32.const 0xFF) (i32.const 0xFFFF) (i32.eq (local.get $w) (i32.const 8))))

  (func $uc_aofsub (param $q i32) (param $dirty i32) (param $w i32) (param $bv i64) (result i64)
    (local $t i64)
    (local.set $t (call $uc_scratch))
    (call $uc_o3 (i32.const 3) (local.get $t) (call $uc_rawof (call $uc_pref (local.get $q) (i32.const 3) (local.get $dirty)))
                 (local.get $bv))
    (if (i32.eq (local.get $w) (i32.const 32)) (then (return (local.get $t))))
    (call $uc_o3 (i32.const 9) (local.get $t) (local.get $t) (call $uc_aN (call $uc_mask (local.get $w))))
    (local.get $t))

  ;; CF of state (c, cd) into vreg t.
  (func $uc_cf_into (param $c i32) (param $cd i32) (param $t i64) (result i32)
    (local $rk i32) (local $w i32) (local $x i64) (local $y i64)
    (if (i32.eq (local.get $c) (global.get $UC_G)) (then (call $uc_o1 (i32.const 55) (local.get $t)) (return (i32.const 0))))
    (if (i32.eq (local.get $c) (global.get $UC_D)) (then (return (i32.const 12))))
    (local.set $rk (call $uc_rkind (local.get $c)))
    (if (i32.eqz (local.get $rk)) (then (return (i32.const 13))))
    (local.set $w (call $uc_rw (local.get $c)))
    (if (i32.eq (local.get $rk) (i32.const 3))
      (then
        (local.set $x (call $uc_valof (call $uc_pref (local.get $c) (i32.const 3) (local.get $cd)) (local.get $w) (i32.const 0)))
        (local.set $y (call $uc_valof (call $uc_pref (local.get $c) (i32.const 2) (local.get $cd)) (local.get $w) (i32.const 0)))
        (call $uc_o3 (i32.const 54) (local.get $t) (local.get $x) (local.get $y)) (return (i32.const 0))))
    (if (i32.eq (local.get $rk) (i32.const 4))
      (then
        (local.set $y (call $uc_valof (call $uc_pref (local.get $c) (i32.const 2) (local.get $cd)) (local.get $w) (i32.const 0)))
        (local.set $x (call $uc_aofsub (local.get $c) (local.get $cd) (local.get $w) (local.get $y)))
        (call $uc_o3 (i32.const 54) (local.get $t) (local.get $x) (local.get $y)) (return (i32.const 0))))
    (if (i32.eq (local.get $rk) (i32.const 2))
      (then
        (local.set $x (call $uc_valof (call $uc_pref (local.get $c) (i32.const 1) (local.get $cd)) (local.get $w) (i32.const 0)))
        (local.set $y (call $uc_valof (call $uc_pref (local.get $c) (i32.const 2) (local.get $cd)) (local.get $w) (i32.const 0)))
        (call $uc_o3 (i32.const 54) (local.get $t) (local.get $x) (local.get $y)) (return (i32.const 0))))
    (if (i32.eq (local.get $rk) (i32.const 8))
      (then
        (local.set $y (call $uc_valof (call $uc_pref (local.get $c) (i32.const 3) (local.get $cd)) (local.get $w) (i32.const 0)))
        (call $uc_o3 (i32.const 54) (local.get $t) (call $uc_aC (i32.const 0)) (local.get $y)) (return (i32.const 0))))
    (if (i32.or (i32.eq (local.get $rk) (i32.const 5)) (i32.eq (local.get $rk) (i32.const 1)))
      (then (call $uc_o2 (i32.const 1) (local.get $t) (call $uc_aN (i32.const 0))) (return (i32.const 0))))
    (if (i32.eq (local.get $rk) (i32.const 9))
      (then (call $uc_demand_add (i32.const 2) (i32.const 0) (local.get $c))
            (call $uc_o2 (i32.const 2) (local.get $t) (call $uc_aT (i32.const 8) (local.get $c))) (return (i32.const 0))))
    (if (i32.eq (local.get $rk) (i32.const 10))
      (then (call $uc_demand_add (i32.const 3) (i32.const 0) (local.get $c))
            (call $uc_o2 (i32.const 2) (local.get $t) (call $uc_aT (i32.const 9) (local.get $c))) (return (i32.const 0))))
    (i32.const 14))

  ;; Write the lazy flag record for state (m, md, c, cd) into the globals.
  (func $uc_rec (param $m i32) (param $md i32) (param $c i32) (param $cd i32) (result i32)
    (local $rk i32) (local $w i32) (local $sh i64) (local $Z i64) (local $A i64) (local $B i64)
    (local $Rv i64) (local $cf i64) (local $err i32) (local $pa i32) (local $pb i32) (local $op i32)
    (if (i32.eq (local.get $m) (global.get $UC_G)) (then (return (i32.const 0))))
    (if (i32.eq (local.get $m) (global.get $UC_D)) (then (return (i32.const 15))))
    (local.set $rk (call $uc_rkind (local.get $m)))
    (if (i32.eqz (local.get $rk)) (then (return (i32.const 16))))
    (local.set $w (call $uc_rw (local.get $m)))
    (local.set $sh (call $uc_aN (i32.sub (local.get $w) (i32.const 1))))
    (local.set $Z (call $uc_aC (i32.const 0)))
    (if (i32.eq (local.get $rk) (i32.const 3))
      (then
        (local.set $Rv (call $uc_valof (call $uc_pref (local.get $m) (i32.const 3) (local.get $md)) (local.get $w) (i32.const 0)))
        (local.set $B (call $uc_valof (call $uc_pref (local.get $m) (i32.const 2) (local.get $md)) (local.get $w) (i32.const 0)))
        ;; --uop-opt 0x20000 C3: RECADD derives the addend itself
        (if (call $uc_c3r_on)
          (then (call $uc_o4 (i32.const 145) (local.get $Rv) (local.get $B) (local.get $sh) (call $uc_aN (call $uc_c3_mask (local.get $w))))
                (return (i32.const 0))))
        (local.set $A (call $uc_scratch))
        (call $uc_o3 (i32.const 4) (local.get $A) (local.get $Rv) (local.get $B))
        (if (i32.lt_u (local.get $w) (i32.const 32))
          (then (call $uc_o3 (i32.const 9) (local.get $A) (local.get $A) (call $uc_aN (call $uc_mask (local.get $w))))))
        (call $uc_o5 (i32.const 28) (call $uc_aN (i32.const 1)) (local.get $A) (local.get $B) (local.get $Rv) (local.get $sh))
        (return (i32.const 0))))
    (if (i32.eq (local.get $rk) (i32.const 4))
      (then
        (local.set $B (call $uc_valof (call $uc_pref (local.get $m) (i32.const 2) (local.get $md)) (local.get $w) (i32.const 0)))
        (local.set $Rv (call $uc_valof (call $uc_pref (local.get $m) (i32.const 3) (local.get $md)) (local.get $w) (i32.const 0)))
        (local.set $A (call $uc_aofsub (local.get $m) (local.get $md) (local.get $w) (local.get $B)))
        (call $uc_o5 (i32.const 28) (call $uc_aN (i32.const 2)) (local.get $A) (local.get $B) (local.get $Rv) (local.get $sh))
        (return (i32.const 0))))
    (if (i32.eq (local.get $rk) (i32.const 2))
      (then
        (local.set $A (call $uc_valof (call $uc_pref (local.get $m) (i32.const 1) (local.get $md)) (local.get $w) (i32.const 0)))
        (local.set $B (call $uc_valof (call $uc_pref (local.get $m) (i32.const 2) (local.get $md)) (local.get $w) (i32.const 0)))
        ;; --uop-opt 0x20000 C3: RECSUB derives the difference itself
        (if (call $uc_c3r_on)
          (then (call $uc_o4 (i32.const 144) (local.get $A) (local.get $B) (local.get $sh) (call $uc_aN (call $uc_c3_mask (local.get $w))))
                (return (i32.const 0))))
        (local.set $Rv (call $uc_scratch))
        (call $uc_o3 (i32.const 4) (local.get $Rv) (local.get $A) (local.get $B))
        (if (i32.lt_u (local.get $w) (i32.const 32))
          (then (call $uc_o3 (i32.const 9) (local.get $Rv) (local.get $Rv) (call $uc_aN (call $uc_mask (local.get $w))))))
        (call $uc_o5 (i32.const 28) (call $uc_aN (i32.const 2)) (local.get $A) (local.get $B) (local.get $Rv) (local.get $sh))
        (return (i32.const 0))))
    (if (i32.eq (local.get $rk) (i32.const 5))
      (then
        (local.set $Rv (call $uc_valof (call $uc_pref (local.get $m) (i32.const 3) (local.get $md)) (local.get $w) (i32.const 0)))
        (call $uc_o5 (i32.const 28) (call $uc_aN (i32.const 3)) (local.get $Z) (local.get $Z) (local.get $Rv) (local.get $sh))
        (return (i32.const 0))))
    (if (i32.eq (local.get $rk) (i32.const 1))
      (then
        ;; --uop-opt 0x20000 C3: RECAND ands the two operands itself (TEST
        ;; of a register with itself needs no AND and keeps REC)
        (if (call $uc_c3r_on)
          (then
            (local.set $pa (call $uc_pref (local.get $m) (i32.const 1) (local.get $md)))
            (local.set $pb (call $uc_pref (local.get $m) (i32.const 2) (local.get $md)))
            (if (i32.eqz (i32.and (i32.and (i32.eqz (i32.load (local.get $pa))) (i32.eqz (i32.load (local.get $pb))))
                                  (i32.and (i32.eq (i32.load offset=4 (local.get $pa)) (i32.load offset=4 (local.get $pb)))
                                           (i32.eq (i32.load offset=12 (local.get $pa)) (i32.load offset=12 (local.get $pb))))))
              (then
                (call $uc_o3 (i32.const 146)
                  (call $uc_valof (local.get $pa) (local.get $w) (i32.const 0))
                  (if (result i64) (i32.eq (i32.load (local.get $pb)) (i32.const 2))
                    (then (call $uc_aC (i32.and (i32.load offset=4 (local.get $pb)) (call $uc_c3_mask (local.get $w)))))
                    (else (call $uc_valof (local.get $pb) (local.get $w) (i32.const 0))))
                  (local.get $sh))
                (return (i32.const 0))))))
        (local.set $Rv (call $uc_test_res (local.get $m) (local.get $md) (local.get $w)))
        (call $uc_o5 (i32.const 28) (call $uc_aN (i32.const 3)) (local.get $Z) (local.get $Z) (local.get $Rv) (local.get $sh))
        (return (i32.const 0))))
    (if (i32.or (i32.eq (local.get $rk) (i32.const 6)) (i32.eq (local.get $rk) (i32.const 7)))
      (then
        (local.set $Rv (call $uc_valof (call $uc_pref (local.get $m) (i32.const 3) (local.get $md)) (local.get $w) (i32.const 0)))
        (local.set $A (call $uc_scratch))
        (call $uc_o3 (i32.const 8) (local.get $A) (local.get $Rv)
                     (call $uc_aN (select (i32.const -1) (i32.const 1) (i32.eq (local.get $rk) (i32.const 6)))))
        (if (i32.lt_u (local.get $w) (i32.const 32))
          (then (call $uc_o3 (i32.const 9) (local.get $A) (local.get $A) (call $uc_aN (call $uc_mask (local.get $w))))))
        (local.set $cf (call $uc_scratch))
        (local.set $err (call $uc_cf_into (local.get $c) (local.get $cd) (local.get $cf)))
        (if (local.get $err) (then (return (local.get $err))))
        (call $uc_emit (i32.const 56) (i32.const 6)
          (call $uc_aN (select (i32.const 4) (i32.const 5) (i32.eq (local.get $rk) (i32.const 6))))
          (local.get $A) (call $uc_aC (i32.const 1)) (local.get $Rv) (local.get $sh) (local.get $cf) (i64.const 0))
        (return (i32.const 0))))
    (if (i32.eq (local.get $rk) (i32.const 8))
      (then
        (local.set $Rv (call $uc_valof (call $uc_pref (local.get $m) (i32.const 3) (local.get $md)) (local.get $w) (i32.const 0)))
        (local.set $B (call $uc_scratch))
        (call $uc_o3 (i32.const 4) (local.get $B) (local.get $Z) (local.get $Rv))
        (if (i32.lt_u (local.get $w) (i32.const 32))
          (then (call $uc_o3 (i32.const 9) (local.get $B) (local.get $B) (call $uc_aN (call $uc_mask (local.get $w))))))
        (call $uc_o5 (i32.const 28) (call $uc_aN (i32.const 2)) (local.get $Z) (local.get $B) (local.get $Rv) (local.get $sh))
        (return (i32.const 0))))
    (if (i32.eq (local.get $rk) (i32.const 9))
      (then
        ;; $set_flags_basic_shift: raw mode 8, flag_a CF, flag_b OF, sign
        ;; shift 31; the 8/16-bit handlers then set 7/15.
        ;; OF: sar 0; shr the shift's own temp (bit w-1 of the operand);
        ;; shl bit w-1 of the result ^ CF, derived here so a loop whose
        ;; record is only written at its exits pays nothing per iteration.
        (call $uc_demand_add (i32.const 2) (i32.const 0) (local.get $m))
        (local.set $Rv (call $uc_valof (call $uc_pref (local.get $m) (i32.const 3) (local.get $md)) (local.get $w) (i32.const 0)))
        (local.set $op (i32.load offset=12 (call $uc_prod_rec (local.get $m))))
        (local.set $B (local.get $Z))
        (if (i32.eq (local.get $op) (i32.const 1))
          (then (call $uc_demand_add (i32.const 3) (i32.const 0) (local.get $m))
                (local.set $B (call $uc_aT (i32.const 9) (local.get $m)))))
        (if (i32.eqz (local.get $op))
          (then (local.set $B (call $uc_scratch))
                (call $uc_o3 (i32.const 11) (local.get $B) (local.get $Rv) (local.get $sh))
                (call $uc_o3 (i32.const 7) (local.get $B) (local.get $B) (call $uc_aT (i32.const 8) (local.get $m)))))
        (call $uc_o5 (i32.const 28) (call $uc_aN (i32.const 8)) (call $uc_aT (i32.const 8) (local.get $m))
                     (local.get $B) (local.get $Rv) (local.get $sh))
        (return (i32.const 0))))
    (if (i32.eq (local.get $rk) (i32.const 10))
      (then
        (call $uc_demand_add (i32.const 3) (i32.const 0) (local.get $m))
        (local.set $Rv (call $uc_valof (call $uc_pref (local.get $m) (i32.const 3) (local.get $md)) (i32.const 32) (i32.const 0)))
        (call $uc_o5 (i32.const 28) (call $uc_aN (i32.const 6)) (local.get $Z) (call $uc_aT (i32.const 9) (local.get $m))
                     (local.get $Rv) (call $uc_aN (i32.const 31)))
        (return (i32.const 0))))
    (i32.const 17))

  (func $uc_c3r_on (result i32)
    (if (result i32) (i32.and (global.get $uop_opt) (i32.const 0x20000))
      (then (global.set $uc_n_c3r (i32.add (global.get $uc_n_c3r) (i32.const 1))) (i32.const 1))
      (else (i32.const 0))))
  (func $uc_c3_mask (param $w i32) (result i32)
    (select (i32.const -1) (call $uc_mask (local.get $w)) (i32.ge_u (local.get $w) (i32.const 32))))
  (func $uc_test_res (param $p i32) (param $d i32) (param $w i32) (result i64)
    (local $A i32) (local $B i32) (local $t i64) (local $x i64) (local $y i64)
    (local.set $A (call $uc_pref (local.get $p) (i32.const 1) (local.get $d)))
    (local.set $B (call $uc_pref (local.get $p) (i32.const 2) (local.get $d)))
    (if (i32.and (i32.and (i32.eqz (i32.load (local.get $A))) (i32.eqz (i32.load (local.get $B))))
                 (i32.and (i32.eq (i32.load offset=4 (local.get $A)) (i32.load offset=4 (local.get $B)))
                          (i32.eq (i32.load offset=12 (local.get $A)) (i32.load offset=12 (local.get $B)))))
      (then (return (call $uc_valof (local.get $A) (local.get $w) (i32.const 0)))))
    (local.set $t (call $uc_scratch))
    (if (i32.eq (i32.load (local.get $B)) (i32.const 2))
      (then
        (call $uc_o3 (i32.const 9) (local.get $t) (call $uc_valof (local.get $A) (local.get $w) (i32.const 0))
          (call $uc_aN (i32.and (i32.load offset=4 (local.get $B))
                                (select (i32.const -1) (call $uc_mask (local.get $w)) (i32.eq (local.get $w) (i32.const 32)))))))
      (else
        (local.set $x (call $uc_valof (local.get $A) (local.get $w) (i32.const 0)))
        (local.set $y (call $uc_valof (local.get $B) (local.get $w) (i32.const 0)))
        (call $uc_o3 (i32.const 5) (local.get $t) (local.get $x) (local.get $y))))
    (local.get $t))

  (func $uc_sext (param $w i32) (param $v i64) (result i64)
    (local $t i64)
    (if (i32.eq (local.get $w) (i32.const 32)) (then (return (local.get $v))))
    (local.set $t (call $uc_scratch))
    (call $uc_o2 (select (i32.const 47) (i32.const 48) (i32.eq (local.get $w) (i32.const 8))) (local.get $t) (local.get $v))
    (local.get $t))

  ;; The EAX bits a SAHF'd condition pair i = (cc - 2) / 2 reads: B/AE CF,
  ;; E/NE ZF, BE/A CF|ZF, S/NS SF, P/NP PF (AH bits 0, 6, 7, 2).
  (global $uc_sahf_next (mut i32) (i32.const 0))
  (global $uc_n_ahcc (mut i32) (i32.const 0))
  (global $uc_t_ahcc (mut i32) (i32.const 0))
  ;; --uop-opt 0x10000 V2c: where the last FNSTSW AX's op 107 item starts
  ;; and the address after it, so a SAHF right behind it can take it back
  (global $uc_v2c_at (mut i32) (i32.const 0))
  (global $uc_v2c_eip (mut i32) (i32.const 0))
  (global $uc_n_v2c (mut i32) (i32.const 0))
  (global $uc_t_v2c (mut i32) (i32.const 0))
  ;; --uop-opt 0x100000 X87CB (07d $xar): the last native compare's item
  ;; and the address after it; the compare an FNSTSW AX right behind it
  ;; carries; the compare a V2c XSWSAHF right behind that carries and where
  ;; the XSWSAHF item starts. -1 when there is none. A Jcc whose SAHFI test
  ;; (ANDI + BNEZ/BEQZ) comes straight after marks the compare's code word
  ;; (bit 25), and 07d runs the four as one when it finds them in order.
  (global $uc_cb_at (mut i32) (i32.const -1))
  (global $uc_cb_eip (mut i32) (i32.const 0))
  (global $uc_cb_sw (mut i32) (i32.const -1))
  (global $uc_cb_cmp (mut i32) (i32.const -1))
  (global $uc_cb_143 (mut i32) (i32.const -1))
  (global $uc_n_x87cb (mut i32) (i32.const 0))
  (global $uc_t_x87cb (mut i32) (i32.const 0))
  ;; --uop-opt 0x8000000 XLDOP: the last native FLD m32/m64 item (-1: none)
  ;; and the address after it; an arithmetic m32/m64 op straight after it
  ;; marks the FLD's code word (bit 17) and 07d runs the two as one.
  (global $uc_lo_at (mut i32) (i32.const -1))
  (global $uc_lo_eip (mut i32) (i32.const 0))
  ;; the size of the item at offset i of the stream
  (func $uc_item_len (param $i i32) (result i32)
    (i32.add (i32.const 8) (i32.shl (i32.load offset=4 (i32.add (global.get $UC_ITEMS) (local.get $i))) (i32.const 3))))
  ;; At a V2c SAHF whose FNSTSW carried compare $uc_cb_sw: the SAHF's own
  ;; flag record (items $uc_v2c_at..$uc_nitems, the incoming state written
  ;; out because SAHF keeps OF) moves in front of the compare, so the
  ;; compare and the XSWSAHF about to be emitted are adjacent. The record
  ;; reads only the flag producer's snapshotted operands and writes the flag
  ;; globals and its own scratch; the compare reads and writes x87 state
  ;; alone, and a compare that leaves (window miss: its stub) finds the
  ;; record already written with the values the stub would write. Only
  ;; plain ops move (a label or anything else keeps the order, no fusion).
  (func $uc_cb_hoist_rec
    (local $i i32) (local $L i32) (local $n i32) (local $b i32)
    (local.set $L (call $uc_item_len (global.get $uc_cb_sw)))
    (local.set $n (i32.sub (global.get $uc_nitems) (global.get $uc_v2c_at)))
    (local.set $i (global.get $uc_v2c_at))
    (block $no
      (loop $l
        (if (i32.lt_u (local.get $i) (global.get $uc_nitems))
          (then
            (br_if $no (i32.lt_s (i32.load (i32.add (global.get $UC_ITEMS) (local.get $i))) (i32.const 0)))
            (local.set $i (i32.add (local.get $i) (call $uc_item_len (local.get $i))))
            (br $l))))
      (br_if $no (i32.gt_u (i32.add (global.get $uc_nitems) (local.get $L)) (global.get $UC_ITEMS_BYTES)))
      (if (local.get $n)
        (then
          (local.set $b (global.get $UC_ITEMS))
          (memory.copy (i32.add (local.get $b) (global.get $uc_nitems)) (i32.add (local.get $b) (global.get $uc_cb_sw)) (local.get $L))
          (memory.copy (i32.add (local.get $b) (global.get $uc_cb_sw)) (i32.add (local.get $b) (global.get $uc_v2c_at)) (local.get $n))
          (memory.copy (i32.add (i32.add (local.get $b) (global.get $uc_cb_sw)) (local.get $n))
                       (i32.add (local.get $b) (global.get $uc_nitems)) (local.get $L))))
      (global.set $uc_cb_cmp (i32.add (global.get $uc_cb_sw) (local.get $n)))
      (global.set $uc_cb_143 (global.get $uc_nitems))))
  (global $uc_n_c3e (mut i32) (i32.const 0))
  (global $uc_t_c3e (mut i32) (i32.const 0))
  (global $uc_n_c3r (mut i32) (i32.const 0))
  (global $uc_t_c3r (mut i32) (i32.const 0))
  ;; --uop-opt 0x40000: does the block that starts at instruction t never
  ;; look at the flags it is entered with? Only when its first instruction
  ;; writes the whole record from registers alone (ALU other than ADC/SBB,
  ;; TEST) and nothing there can exit (liveness bit 8 clear): then nothing
  ;; reads, materializes or keys a stub on the entry state.
  (func $uc_c3_dead_in (param $t i32) (result i32)
    (local $k i32)
    (if (i32.eqz (local.get $t)) (then (return (i32.const 1))))
    (if (call $uc_flag (local.get $t) (i32.const 8)) (then (return (i32.const 0))))
    (local.set $k (call $uc_kind (local.get $t)))
    (if (i32.eq (local.get $k) (i32.const 4)) (then (return (i32.const 1))))
    (i32.and (i32.eq (local.get $k) (i32.const 1))
             (i32.ge_u (i32.sub (i32.load offset=12 (local.get $t)) (i32.const 2)) (i32.const 2))))
  (func $uc_ahmask (param $i i32) (result i32)
    (if (i32.eqz (local.get $i)) (then (return (i32.const 0x100))))
    (if (i32.eq (local.get $i) (i32.const 1)) (then (return (i32.const 0x4000))))
    (if (i32.eq (local.get $i) (i32.const 2)) (then (return (i32.const 0x4100))))
    (if (i32.eq (local.get $i) (i32.const 3)) (then (return (i32.const 0x8000))))
    (i32.const 0x400))
  ;; Branch to `target` if condition cc holds in state (m, md, c, cd); srm is
  ;; the record state after a REC that already ran before the branch.
  (func $uc_cond (param $srm i32) (param $m i32) (param $md i32) (param $c i32) (param $cd i32)
      (param $cc i32) (param $target i64) (result i32)
    (local $rk i32) (local $w i32) (local $Z i64) (local $Bu i64) (local $Au i64) (local $hasA i32)
    (local $As i64) (local $Bs i64) (local $Rv i64) (local $t i64) (local $One i64)
    ;; --uop-opt 0x4000: a Jcc straight after a SAHFI tests AH, which the
    ;; flags were just loaded from: CF bit 8, PF 10, ZF 14, SF 15 of EAX
    ;; (B/AE E/NE BE/A S/NS P/NP; OF-reading forms stay on the globals)
    (if (i32.and (i32.eq (local.get $m) (global.get $UC_G))
                 (i32.and (i32.eq (global.get $uc_sahf_next) (global.get $uc_x_eip))
                          (i32.lt_u (i32.sub (local.get $cc) (i32.const 2)) (i32.const 10))))
      (then
        ;; X87CB: the XSWSAHF the compare carried is followed only by the
        ;; Jcc's CHK (58, one argument), so the compare, XSWSAHF, CHK and the
        ;; ANDI + Bcc below lie in order: mark it
        (if (i32.and (i32.and (i32.ge_s (global.get $uc_cb_143) (i32.const 0))
                              (i32.eq (i32.add (global.get $uc_cb_143) (i32.const 24)) (global.get $uc_nitems)))
                     (i32.eq (i32.load (i32.add (global.get $UC_ITEMS) (i32.add (global.get $uc_cb_143) (i32.const 8))))
                             (i32.const 58)))
          (then
            (local.set $w (i32.add (global.get $UC_ITEMS) (global.get $uc_cb_cmp)))
            (if (i32.and (i32.eq (i32.and (i32.shr_u (i32.load offset=8 (local.get $w)) (i32.const 16)) (i32.const 7))
                                 (i32.const 4))
                         (i32.or (i32.eq (i32.load (local.get $w)) (i32.const 105))
                                 (i32.lt_u (i32.sub (i32.load (local.get $w)) (i32.const 98)) (i32.const 2))))
              (then
                (i32.store offset=8 (local.get $w) (i32.or (i32.load offset=8 (local.get $w)) (i32.const 0x2000000)))
                (global.set $uc_n_x87cb (i32.add (global.get $uc_n_x87cb) (i32.const 1)))))))
        (global.set $uc_cb_143 (i32.const -1))
        (local.set $t (call $uc_scratch))
        (call $uc_o3 (i32.const 9) (local.get $t) (call $uc_aR (i32.const 0))
          (call $uc_aN (call $uc_ahmask (i32.shr_u (i32.sub (local.get $cc) (i32.const 2)) (i32.const 1)))))
        (call $uc_o2 (select (i32.const 22) (i32.const 21) (i32.and (local.get $cc) (i32.const 1))) (local.get $t) (local.get $target))
        (global.set $uc_n_ahcc (i32.add (global.get $uc_n_ahcc) (i32.const 1)))
        (return (i32.const 0))))
    (if (i32.eq (local.get $m) (global.get $UC_G))
      (then (call $uc_o2 (i32.const 57) (call $uc_aN (local.get $cc)) (local.get $target)) (return (i32.const 0))))
    (if (i32.eq (local.get $m) (global.get $UC_D)) (then (return (i32.const 18))))
    (local.set $rk (call $uc_rkind (local.get $m)))
    (local.set $w (call $uc_rw (local.get $m)))
    (local.set $Z (call $uc_aC (i32.const 0)))
    (block $generic
      (if (i32.or (i32.eq (local.get $rk) (i32.const 2)) (i32.eq (local.get $rk) (i32.const 4)))
        (then
          (local.set $Bu (call $uc_valof (call $uc_pref (local.get $m) (i32.const 2) (local.get $md)) (local.get $w) (i32.const 0)))
          (if (i32.eq (local.get $rk) (i32.const 2))
            (then (local.set $Au (call $uc_valof (call $uc_pref (local.get $m) (i32.const 1) (local.get $md)) (local.get $w) (i32.const 0)))
                  (local.set $hasA (i32.const 1))))
          (if (i32.or (i32.eq (local.get $cc) (i32.const 4)) (i32.eq (local.get $cc) (i32.const 5)))
            (then
              (if (i32.eq (local.get $rk) (i32.const 4))
                (then
                  (local.set $Rv (call $uc_valof (call $uc_pref (local.get $m) (i32.const 3) (local.get $md)) (local.get $w) (i32.const 0)))
                  (call $uc_o2 (select (i32.const 21) (i32.const 22) (i32.eq (local.get $cc) (i32.const 5))) (local.get $Rv) (local.get $target))
                  (return (i32.const 0))))
              (call $uc_o3 (select (i32.const 51) (i32.const 23) (i32.eq (local.get $cc) (i32.const 4)))
                           (local.get $Au) (local.get $Bu) (local.get $target))
              (return (i32.const 0))))
          (if (i32.or (i32.or (i32.eq (local.get $cc) (i32.const 2)) (i32.eq (local.get $cc) (i32.const 3)))
                      (i32.or (i32.eq (local.get $cc) (i32.const 6)) (i32.eq (local.get $cc) (i32.const 7))))
            (then
              (if (i32.eqz (local.get $hasA))
                (then (local.set $Au (call $uc_aofsub (local.get $m) (local.get $md) (local.get $w) (local.get $Bu)))))
              (if (i32.eq (local.get $cc) (i32.const 2)) (then (call $uc_o3 (i32.const 24) (local.get $Au) (local.get $Bu) (local.get $target))))
              (if (i32.eq (local.get $cc) (i32.const 3)) (then (call $uc_o3 (i32.const 30) (local.get $Au) (local.get $Bu) (local.get $target))))
              (if (i32.eq (local.get $cc) (i32.const 6)) (then (call $uc_o3 (i32.const 30) (local.get $Bu) (local.get $Au) (local.get $target))))
              (if (i32.eq (local.get $cc) (i32.const 7)) (then (call $uc_o3 (i32.const 24) (local.get $Bu) (local.get $Au) (local.get $target))))
              (return (i32.const 0))))
          (if (i32.ge_u (local.get $cc) (i32.const 12))
            (then
              (if (i32.eq (local.get $w) (i32.const 32))
                (then
                  (local.set $Bs (local.get $Bu))
                  (local.set $As (if (result i64) (local.get $hasA) (then (local.get $Au))
                                   (else (call $uc_aofsub (local.get $m) (local.get $md) (local.get $w) (local.get $Bu))))))
                (else
                  (local.set $Bs (call $uc_valof (call $uc_pref (local.get $m) (i32.const 2) (local.get $md)) (local.get $w) (i32.const 1)))
                  (if (i32.eq (local.get $rk) (i32.const 2))
                    (then (local.set $As (call $uc_valof (call $uc_pref (local.get $m) (i32.const 1) (local.get $md)) (local.get $w) (i32.const 1))))
                    (else
                      (local.set $t (call $uc_aofsub (local.get $m) (local.get $md) (local.get $w) (local.get $Bu)))
                      (local.set $As (call $uc_scratch))
                      (call $uc_o2 (select (i32.const 47) (i32.const 48) (i32.eq (local.get $w) (i32.const 8))) (local.get $As) (local.get $t))))))
              (if (i32.eq (local.get $cc) (i32.const 12)) (then (call $uc_o3 (i32.const 52) (local.get $As) (local.get $Bs) (local.get $target))))
              (if (i32.eq (local.get $cc) (i32.const 13)) (then (call $uc_o3 (i32.const 53) (local.get $As) (local.get $Bs) (local.get $target))))
              (if (i32.eq (local.get $cc) (i32.const 14)) (then (call $uc_o3 (i32.const 53) (local.get $Bs) (local.get $As) (local.get $target))))
              (if (i32.eq (local.get $cc) (i32.const 15)) (then (call $uc_o3 (i32.const 52) (local.get $Bs) (local.get $As) (local.get $target))))
              (return (i32.const 0))))
          (if (i32.or (i32.eq (local.get $cc) (i32.const 8)) (i32.eq (local.get $cc) (i32.const 9)))
            (then
              (if (i32.eq (local.get $rk) (i32.const 4))
                (then (local.set $Rv (call $uc_valof (call $uc_pref (local.get $m) (i32.const 3) (local.get $md)) (local.get $w) (i32.const 0))))
                (else (local.set $Rv (call $uc_scratch))
                      (call $uc_o3 (i32.const 4) (local.get $Rv) (local.get $Au) (local.get $Bu))))
              (call $uc_sign (local.get $w) (local.get $Rv) (i32.eq (local.get $cc) (i32.const 9)) (local.get $Z) (local.get $target))
              (return (i32.const 0))))
          (br $generic)))
      (if (i32.or (i32.eq (local.get $rk) (i32.const 6)) (i32.eq (local.get $rk) (i32.const 7)))
        (then
          (local.set $Rv (call $uc_valof (call $uc_pref (local.get $m) (i32.const 3) (local.get $md)) (local.get $w) (i32.const 0)))
          (if (i32.or (i32.eq (local.get $cc) (i32.const 4)) (i32.eq (local.get $cc) (i32.const 5)))
            (then (call $uc_o2 (select (i32.const 21) (i32.const 22) (i32.eq (local.get $cc) (i32.const 5))) (local.get $Rv) (local.get $target))
                  (return (i32.const 0))))
          (if (i32.or (i32.eq (local.get $cc) (i32.const 8)) (i32.eq (local.get $cc) (i32.const 9)))
            (then (call $uc_sign (local.get $w) (local.get $Rv) (i32.eq (local.get $cc) (i32.const 9)) (local.get $Z) (local.get $target))
                  (return (i32.const 0))))
          (if (i32.and (i32.eq (local.get $rk) (i32.const 7)) (i32.ge_u (local.get $cc) (i32.const 12)))
            (then
              ;; flags of dec == flags of sub(A, 1) except CF
              (local.set $t (call $uc_scratch))
              (call $uc_o3 (i32.const 8) (local.get $t) (local.get $Rv) (call $uc_aN (i32.const 1)))
              (local.set $As (local.get $t))
              (if (i32.lt_u (local.get $w) (i32.const 32))
                (then (local.set $As (call $uc_scratch))
                      (call $uc_o2 (select (i32.const 47) (i32.const 48) (i32.eq (local.get $w) (i32.const 8))) (local.get $As) (local.get $t))))
              (local.set $One (call $uc_aC (i32.const 1)))
              (if (i32.eq (local.get $cc) (i32.const 12)) (then (call $uc_o3 (i32.const 52) (local.get $As) (local.get $One) (local.get $target))))
              (if (i32.eq (local.get $cc) (i32.const 13)) (then (call $uc_o3 (i32.const 53) (local.get $As) (local.get $One) (local.get $target))))
              (if (i32.eq (local.get $cc) (i32.const 14)) (then (call $uc_o3 (i32.const 53) (local.get $One) (local.get $As) (local.get $target))))
              (if (i32.eq (local.get $cc) (i32.const 15)) (then (call $uc_o3 (i32.const 52) (local.get $One) (local.get $As) (local.get $target))))
              (return (i32.const 0))))
          (br $generic)))
      (if (i32.eq (local.get $rk) (i32.const 3))
        (then
          (local.set $Rv (call $uc_valof (call $uc_pref (local.get $m) (i32.const 3) (local.get $md)) (local.get $w) (i32.const 0)))
          (if (i32.or (i32.eq (local.get $cc) (i32.const 4)) (i32.eq (local.get $cc) (i32.const 5)))
            (then (call $uc_o2 (select (i32.const 21) (i32.const 22) (i32.eq (local.get $cc) (i32.const 5))) (local.get $Rv) (local.get $target))
                  (return (i32.const 0))))
          (if (i32.or (i32.eq (local.get $cc) (i32.const 8)) (i32.eq (local.get $cc) (i32.const 9)))
            (then (call $uc_sign (local.get $w) (local.get $Rv) (i32.eq (local.get $cc) (i32.const 9)) (local.get $Z) (local.get $target))
                  (return (i32.const 0))))
          (if (i32.or (i32.eq (local.get $cc) (i32.const 2)) (i32.eq (local.get $cc) (i32.const 3)))
            (then
              (local.set $Bu (call $uc_valof (call $uc_pref (local.get $m) (i32.const 2) (local.get $md)) (local.get $w) (i32.const 0)))
              (call $uc_o3 (select (i32.const 24) (i32.const 30) (i32.eq (local.get $cc) (i32.const 2))) (local.get $Rv) (local.get $Bu) (local.get $target))
              (return (i32.const 0))))
          (br $generic)))
      (if (i32.or (i32.eq (local.get $rk) (i32.const 5)) (i32.eq (local.get $rk) (i32.const 1)))
        (then
          (local.set $Rv
            (if (result i64) (i32.eq (local.get $rk) (i32.const 1))
              (then (call $uc_test_res (local.get $m) (local.get $md) (local.get $w)))
              (else (call $uc_valof (call $uc_pref (local.get $m) (i32.const 3) (local.get $md)) (local.get $w) (i32.const 0)))))
          (if (i32.or (i32.eq (local.get $cc) (i32.const 4)) (i32.eq (local.get $cc) (i32.const 6)))
            (then (call $uc_o2 (i32.const 22) (local.get $Rv) (local.get $target)) (return (i32.const 0))))
          (if (i32.or (i32.eq (local.get $cc) (i32.const 5)) (i32.eq (local.get $cc) (i32.const 7)))
            (then (call $uc_o2 (i32.const 21) (local.get $Rv) (local.get $target)) (return (i32.const 0))))
          (if (i32.or (i32.eq (local.get $cc) (i32.const 8)) (i32.eq (local.get $cc) (i32.const 12)))
            (then (call $uc_sign (local.get $w) (local.get $Rv) (i32.const 0) (local.get $Z) (local.get $target)) (return (i32.const 0))))
          (if (i32.or (i32.eq (local.get $cc) (i32.const 9)) (i32.eq (local.get $cc) (i32.const 13)))
            (then (call $uc_sign (local.get $w) (local.get $Rv) (i32.const 1) (local.get $Z) (local.get $target)) (return (i32.const 0))))
          (if (i32.or (i32.eq (local.get $cc) (i32.const 3)) (i32.eq (local.get $cc) (i32.const 1)))
            (then (call $uc_o1 (i32.const 25) (local.get $target)) (return (i32.const 0))))
          (if (i32.or (i32.eq (local.get $cc) (i32.const 14)) (i32.eq (local.get $cc) (i32.const 15)))
            (then
              (local.set $t (call $uc_sext (local.get $w) (local.get $Rv)))
              (call $uc_o3 (select (i32.const 53) (i32.const 52) (i32.eq (local.get $cc) (i32.const 14)))
                           (local.get $Z) (local.get $t) (local.get $target))
              (return (i32.const 0))))
          (br $generic)))
      (if (i32.or (i32.eq (local.get $rk) (i32.const 8)) (i32.or (i32.eq (local.get $rk) (i32.const 9)) (i32.eq (local.get $rk) (i32.const 10))))
        (then
          (if (i32.or (i32.eq (local.get $cc) (i32.const 4)) (i32.eq (local.get $cc) (i32.const 5)))
            (then
              (local.set $Rv (call $uc_valof (call $uc_pref (local.get $m) (i32.const 3) (local.get $md)) (local.get $w) (i32.const 0)))
              (call $uc_o2 (select (i32.const 21) (i32.const 22) (i32.eq (local.get $cc) (i32.const 5))) (local.get $Rv) (local.get $target))
              (return (i32.const 0))))
          (br $generic))))
    ;; generic: the record, then BCC on it
    (if (i32.ne (local.get $srm) (global.get $UC_G))
      (then
        (local.set $rk (call $uc_rec (local.get $m) (local.get $md) (local.get $c) (local.get $cd)))
        (if (local.get $rk) (then (return (local.get $rk))))))
    (call $uc_o2 (i32.const 57) (call $uc_aN (local.get $cc)) (local.get $target))
    (i32.const 0))

  ;; branch on the sign of v (at width w)
  (func $uc_sign (param $w i32) (param $v i64) (param $neg i32) (param $Z i64) (param $target i64)
    (local $t i64)
    (local.set $t (call $uc_sext (local.get $w) (local.get $v)))
    (call $uc_o3 (select (i32.const 53) (i32.const 52) (local.get $neg)) (local.get $t) (local.get $Z) (local.get $target)))

  ;; setcc: condition cc of state (m, md, c, cd) as 0/1 into vreg d. The
  ;; forwarded forms mirror $uc_cond's, with SLTU/SLT for its compare-branches
  ;; (a setcc is no x86 transfer, so it must not spend a block the way a
  ;; branch op does); anything else writes the record and reads it back.
  (func $uc_setv (param $m i32) (param $md i32) (param $c i32) (param $cd i32)
      (param $cc i32) (param $d i64) (result i32)
    (local $rk i32) (local $w i32) (local $Z i64) (local $One i64) (local $Bu i64) (local $Au i64)
    (local $hasA i32) (local $As i64) (local $Bs i64) (local $Rv i64) (local $t i64) (local $inv i32)
    (local $err i32)
    (if (i32.eq (local.get $m) (global.get $UC_D)) (then (return (i32.const 18))))
    (local.set $Z (call $uc_aC (i32.const 0)))
    (local.set $One (call $uc_aC (i32.const 1)))
    ;; odd cc is the negation of the even one below it
    (local.set $inv (i32.and (local.get $cc) (i32.const 1)))
    (block $generic
      (br_if $generic (i32.eq (local.get $m) (global.get $UC_G)))
      (local.set $rk (call $uc_rkind (local.get $m)))
      (local.set $w (call $uc_rw (local.get $m)))
      (if (i32.or (i32.eq (local.get $rk) (i32.const 2)) (i32.eq (local.get $rk) (i32.const 4)))
        (then
          (local.set $Bu (call $uc_valof (call $uc_pref (local.get $m) (i32.const 2) (local.get $md)) (local.get $w) (i32.const 0)))
          (if (i32.eq (local.get $rk) (i32.const 2))
            (then (local.set $Au (call $uc_valof (call $uc_pref (local.get $m) (i32.const 1) (local.get $md)) (local.get $w) (i32.const 0)))
                  (local.set $hasA (i32.const 1))))
          (block $done
            ;; z / nz: the difference is zero
            (if (i32.or (i32.eq (local.get $cc) (i32.const 4)) (i32.eq (local.get $cc) (i32.const 5)))
              (then
                (if (i32.eq (local.get $rk) (i32.const 4))
                  (then (local.set $t (call $uc_valof (call $uc_pref (local.get $m) (i32.const 3) (local.get $md)) (local.get $w) (i32.const 0))))
                  (else (local.set $t (call $uc_scratch))
                        (call $uc_o3 (i32.const 7) (local.get $t) (local.get $Au) (local.get $Bu))))
                (call $uc_o3 (i32.const 54) (local.get $d) (local.get $t) (local.get $One))
                (br $done)))
            ;; b / ae: A <u B;  be / a: B <u A negated / not
            (if (i32.or (i32.or (i32.eq (local.get $cc) (i32.const 2)) (i32.eq (local.get $cc) (i32.const 3)))
                        (i32.or (i32.eq (local.get $cc) (i32.const 6)) (i32.eq (local.get $cc) (i32.const 7))))
              (then
                (if (i32.eqz (local.get $hasA))
                  (then (local.set $Au (call $uc_aofsub (local.get $m) (local.get $md) (local.get $w) (local.get $Bu)))))
                (if (i32.lt_u (local.get $cc) (i32.const 4))
                  (then (call $uc_o3 (i32.const 54) (local.get $d) (local.get $Au) (local.get $Bu)))
                  (else (call $uc_o3 (i32.const 54) (local.get $d) (local.get $Bu) (local.get $Au))
                        (local.set $inv (i32.eqz (local.get $inv)))))
                (br $done)))
            ;; l / ge: A <s B;  le / g: B <s A negated / not
            (if (i32.ge_u (local.get $cc) (i32.const 12))
              (then
                (if (i32.eq (local.get $w) (i32.const 32))
                  (then
                    (local.set $Bs (local.get $Bu))
                    (local.set $As (if (result i64) (local.get $hasA) (then (local.get $Au))
                                     (else (call $uc_aofsub (local.get $m) (local.get $md) (local.get $w) (local.get $Bu))))))
                  (else
                    (local.set $Bs (call $uc_valof (call $uc_pref (local.get $m) (i32.const 2) (local.get $md)) (local.get $w) (i32.const 1)))
                    (if (i32.eq (local.get $rk) (i32.const 2))
                      (then (local.set $As (call $uc_valof (call $uc_pref (local.get $m) (i32.const 1) (local.get $md)) (local.get $w) (i32.const 1))))
                      (else
                        (local.set $t (call $uc_aofsub (local.get $m) (local.get $md) (local.get $w) (local.get $Bu)))
                        (local.set $As (call $uc_sext (local.get $w) (local.get $t)))))))
                (if (i32.lt_u (local.get $cc) (i32.const 14))
                  (then (call $uc_o3 (i32.const 61) (local.get $d) (local.get $As) (local.get $Bs)))
                  (else (call $uc_o3 (i32.const 61) (local.get $d) (local.get $Bs) (local.get $As))
                        (local.set $inv (i32.eqz (local.get $inv)))))
                (br $done)))
            ;; s / ns: the sign of the difference
            (if (i32.or (i32.eq (local.get $cc) (i32.const 8)) (i32.eq (local.get $cc) (i32.const 9)))
              (then
                (if (i32.eq (local.get $rk) (i32.const 4))
                  (then (local.set $Rv (call $uc_valof (call $uc_pref (local.get $m) (i32.const 3) (local.get $md)) (local.get $w) (i32.const 0))))
                  (else (local.set $Rv (call $uc_scratch))
                        (call $uc_o3 (i32.const 4) (local.get $Rv) (local.get $Au) (local.get $Bu))))
                (call $uc_o3 (i32.const 61) (local.get $d) (call $uc_sext (local.get $w) (local.get $Rv)) (local.get $Z))
                (br $done)))
            (br $generic))
          (if (local.get $inv) (then (call $uc_o3 (i32.const 42) (local.get $d) (local.get $d) (call $uc_aN (i32.const 1)))))
          (return (i32.const 0))))
      ;; logic / test (CF = OF = 0), inc / dec / add (ZF, SF from the result)
      (if (i32.or (i32.or (i32.eq (local.get $rk) (i32.const 5)) (i32.eq (local.get $rk) (i32.const 1)))
                  (i32.or (i32.or (i32.eq (local.get $rk) (i32.const 6)) (i32.eq (local.get $rk) (i32.const 7)))
                          (i32.eq (local.get $rk) (i32.const 3))))
        (then
          (local.set $Rv
            (if (result i64) (i32.eq (local.get $rk) (i32.const 1))
              (then (call $uc_test_res (local.get $m) (local.get $md) (local.get $w)))
              (else (call $uc_valof (call $uc_pref (local.get $m) (i32.const 3) (local.get $md)) (local.get $w) (i32.const 0)))))
          (block $done2
            (if (i32.or (i32.eq (local.get $cc) (i32.const 4)) (i32.eq (local.get $cc) (i32.const 5)))
              (then (call $uc_o3 (i32.const 54) (local.get $d) (local.get $Rv) (local.get $One)) (br $done2)))
            (if (i32.or (i32.eq (local.get $cc) (i32.const 8)) (i32.eq (local.get $cc) (i32.const 9)))
              (then (call $uc_o3 (i32.const 61) (local.get $d) (call $uc_sext (local.get $w) (local.get $Rv)) (local.get $Z))
                    (br $done2)))
            ;; the rest need CF = OF = 0: logic and test only
            (br_if $generic (i32.eqz (i32.or (i32.eq (local.get $rk) (i32.const 5)) (i32.eq (local.get $rk) (i32.const 1)))))
            ;; be == z, a == nz
            (if (i32.or (i32.eq (local.get $cc) (i32.const 6)) (i32.eq (local.get $cc) (i32.const 7)))
              (then (call $uc_o3 (i32.const 54) (local.get $d) (local.get $Rv) (local.get $One)) (br $done2)))
            ;; l == s, ge == ns
            (if (i32.or (i32.eq (local.get $cc) (i32.const 12)) (i32.eq (local.get $cc) (i32.const 13)))
              (then (call $uc_o3 (i32.const 61) (local.get $d) (call $uc_sext (local.get $w) (local.get $Rv)) (local.get $Z))
                    (br $done2)))
            ;; le == (r <=s 0), g its negation
            (if (i32.or (i32.eq (local.get $cc) (i32.const 14)) (i32.eq (local.get $cc) (i32.const 15)))
              (then (call $uc_o3 (i32.const 61) (local.get $d) (call $uc_sext (local.get $w) (local.get $Rv)) (local.get $One))
                    (br $done2)))
            ;; o / no, b / ae: CF and OF are 0
            (if (i32.lt_u (local.get $cc) (i32.const 4))
              (then (call $uc_o2 (i32.const 1) (local.get $d) (call $uc_aN (i32.const 0))) (br $done2)))
            (br $generic))
          (if (local.get $inv) (then (call $uc_o3 (i32.const 42) (local.get $d) (local.get $d) (call $uc_aN (i32.const 1)))))
          (return (i32.const 0)))))
    ;; generic: the record, then $eval_cc on it
    (local.set $err (call $uc_rec (local.get $m) (local.get $md) (local.get $c) (local.get $cd)))
    (if (local.get $err) (then (return (local.get $err))))
    (call $uc_o2 (i32.const 66) (local.get $d) (call $uc_aN (local.get $cc)))
    (i32.const 0))

  ;; ---- stubs ----
  ;; Stub record (32 bytes): +0 kind (0 deopt to eip, 1 budget 'to' eip,
  ;; 2 budget at a Jcc) +4 eip | cc +8 taken +12 next +16 m +20 md +24 c +28 cd.
  ;; Its label is (5, index); a Jcc budget stub's taken arm is (6, index).
  (func $uc_stub_get (param $kind i32) (param $f1 i32) (param $f2 i32) (param $f3 i32)
      (param $m i32) (param $md i32) (param $c i32) (param $cd i32) (result i64)
    (local $M i32) (local $cap i32) (local $st i32) (local $h i32) (local $e i32) (local $i i32)
    (local $S i32) (local $k i64)
    (local.set $M (global.get $UC_HM_STUB))
    (local.set $cap (i32.load (local.get $M)))
    (local.set $st (i32.load offset=4 (local.get $M)))
    (local.set $k (i64.xor (i64.xor (i64.extend_i32_u (local.get $kind))
                                    (i64.mul (i64.extend_i32_u (local.get $f1)) (i64.const 0x100000001B3)))
                           (i64.xor (i64.mul (i64.extend_i32_u (local.get $f2)) (i64.const 0xC2B2AE3D27D4EB4F))
                                    (i64.mul (i64.extend_i32_u (local.get $f3)) (i64.const 0x165667B19E3779F9)))))
    (local.set $k (i64.xor (local.get $k)
      (i64.xor (i64.xor (i64.mul (i64.extend_i32_u (local.get $m)) (i64.const 0x27D4EB2F165667C5))
                        (i64.mul (i64.extend_i32_u (local.get $md)) (i64.const 0x85EBCA77C2B2AE63)))
               (i64.xor (i64.mul (i64.extend_i32_u (local.get $c)) (i64.const 0x94D049BB133111EB))
                        (i64.mul (i64.extend_i32_u (local.get $cd)) (i64.const 0xBF58476D1CE4E5B9))))))
    (local.set $h (call $uc_hash (local.get $k) (local.get $cap)))
    (loop $l
      (local.set $e (i32.add (i32.add (local.get $M) (i32.const 16)) (i32.shl (local.get $h) (i32.const 4))))
      (if (i32.eq (i32.load offset=12 (local.get $e)) (local.get $st))
        (then
          (local.set $i (i32.load offset=8 (local.get $e)))
          (local.set $S (i32.add (global.get $UC_STUB) (i32.shl (local.get $i) (i32.const 5))))
          (if (i32.and
                (i32.and (i32.and (i32.eq (i32.load (local.get $S)) (local.get $kind))
                                  (i32.eq (i32.load offset=4 (local.get $S)) (local.get $f1)))
                         (i32.and (i32.eq (i32.load offset=8 (local.get $S)) (local.get $f2))
                                  (i32.eq (i32.load offset=12 (local.get $S)) (local.get $f3))))
                (i32.and (i32.and (i32.eq (i32.load offset=16 (local.get $S)) (local.get $m))
                                  (i32.eq (i32.load offset=20 (local.get $S)) (local.get $md)))
                         (i32.and (i32.eq (i32.load offset=24 (local.get $S)) (local.get $c))
                                  (i32.eq (i32.load offset=28 (local.get $S)) (local.get $cd)))))
            (then (return (call $uc_aL (i32.const 5) (local.get $i)))))
          (local.set $h (i32.and (i32.add (local.get $h) (i32.const 1)) (i32.sub (local.get $cap) (i32.const 1))))
          (br $l))))
    (if (i32.or (i32.ge_u (global.get $uc_nstubs) (global.get $UC_MAX_STUBS))
                (i32.ge_u (i32.shl (i32.load offset=8 (local.get $M)) (i32.const 2)) (i32.mul (local.get $cap) (i32.const 3))))
      (then (call $uc_fail (i32.const 26)) (return (call $uc_aL (i32.const 5) (i32.const 0)))))
    (local.set $i (global.get $uc_nstubs))
    (global.set $uc_nstubs (i32.add (local.get $i) (i32.const 1)))
    (local.set $S (i32.add (global.get $UC_STUB) (i32.shl (local.get $i) (i32.const 5))))
    (i32.store (local.get $S) (local.get $kind))
    (i32.store offset=4 (local.get $S) (local.get $f1))
    (i32.store offset=8 (local.get $S) (local.get $f2))
    (i32.store offset=12 (local.get $S) (local.get $f3))
    (i32.store offset=16 (local.get $S) (local.get $m))
    (i32.store offset=20 (local.get $S) (local.get $md))
    (i32.store offset=24 (local.get $S) (local.get $c))
    (i32.store offset=28 (local.get $S) (local.get $cd))
    (i64.store (local.get $e) (local.get $k))
    (i32.store offset=8 (local.get $e) (local.get $i))
    (i32.store offset=12 (local.get $e) (local.get $st))
    (i32.store offset=8 (local.get $M) (i32.add (i32.load offset=8 (local.get $M)) (i32.const 1)))
    (call $uc_aL (i32.const 5) (local.get $i)))

  ;; The deopt stub of the instruction being lowered (re-executes it).
  (func $uc_xstub (result i64)
    (call $uc_stub_get (i32.const 0) (global.get $uc_x_eip) (i32.const 0) (i32.const 0)
      (global.get $uc_x_m) (global.get $uc_x_md) (global.get $uc_x_c) (global.get $uc_x_cd)))

  (func $uc_inline_stub (param $eip i32) (param $m i32) (param $md i32) (param $c i32) (param $cd i32) (result i32)
    (local $err i32) (local $w i32)
    (local.set $err (call $uc_rec (local.get $m) (local.get $md) (local.get $c) (local.get $cd)))
    (if (local.get $err) (then (return (local.get $err))))
    (local.set $w (call $uc_exit_work (local.get $eip)))
    (if (local.get $w) (then (call $uc_o1 (i32.const 84) (call $uc_aN (local.get $w)))))
    (if (global.get $uop_census) (then (call $uc_xtag (call $uc_xclass (local.get $eip)) (call $uc_aN (local.get $eip)) (i32.const 0))))
    (call $uc_o1 (i32.const 0) (call $uc_aN (local.get $eip)))
    (i32.const 0))

  ;; --uop-census only: 07d XTAG, the exit class of the op that follows.
  (func $uc_xtag (param $k i32) (param $a i64) (param $isptr i32)
    (call $uc_o3 (i32.const 147) (call $uc_aN (local.get $k)) (call $uc_aN (local.get $isptr)) (local.get $a)))
  ;; The class of an ordinary exit (kind-0 stub) to eip, by what is there:
  ;;  0 another side exit   3 the target of a call the region holds
  ;;  4 at an E8   5 at an FF /2   6 at a RET   8 a Delphi fold entry
  ;;  10 at an FF /4 jmp   11 at a push   12 the head   13 an unsupported
  ;;  instruction the scan decoded   14 a supported one (a deopt re-runs it)
  ;; (1 EXITC, 2 EXITI, 7 EXITR and 9 the budget are tagged where emitted.)
  (func $uc_xclass (param $eip i32) (result i32)
    (local $b i32) (local $g i32) (local $r i32) (local $k i32) (local $R i32)
    (if (i32.eq (local.get $eip) (global.get $uc_head)) (then (return (i32.const 12))))
    (if (call $dfold_at (local.get $eip)) (then (return (i32.const 8))))
    (local.set $b (call $uc_rd8 (local.get $eip)))
    (if (i32.eq (local.get $b) (i32.const 0xF3))
      (then (if (i32.eq (call $uc_rd8 (i32.add (local.get $eip) (i32.const 1))) (i32.const 0xC3))
              (then (return (i32.const 6))))))
    (if (i32.eq (local.get $b) (i32.const 0xE8)) (then (return (i32.const 4))))
    (if (i32.eq (local.get $b) (i32.const 0xFF))
      (then
        (local.set $g (i32.and (i32.shr_u (call $uc_rd8 (i32.add (local.get $eip) (i32.const 1))) (i32.const 3)) (i32.const 7)))
        (if (i32.eq (local.get $g) (i32.const 2)) (then (return (i32.const 5))))
        (if (i32.eq (local.get $g) (i32.const 4)) (then (return (i32.const 10))))
        (if (i32.eq (local.get $g) (i32.const 6)) (then (return (i32.const 11))))))
    (if (i32.or (i32.eq (local.get $b) (i32.const 0xC3)) (i32.eq (local.get $b) (i32.const 0xC2))) (then (return (i32.const 6))))
    (if (i32.or (i32.lt_u (i32.sub (local.get $b) (i32.const 0x50)) (i32.const 8))
                (i32.or (i32.eq (local.get $b) (i32.const 0x68)) (i32.eq (local.get $b) (i32.const 0x6A))))
      (then (return (i32.const 11))))
    (block $d (loop $l
      (br_if $d (i32.ge_u (local.get $k) (global.get $uc_ninsn)))
      (local.set $R (i32.add (global.get $UC_INSN) (i32.shl (local.get $k) (i32.const 8))))
      (local.set $k (i32.add (local.get $k) (i32.const 1)))
      (if (i32.and (i32.eq (call $uc_kind (local.get $R)) (i32.const 23))
                   (i32.eq (i32.load offset=24 (local.get $R)) (local.get $eip)))
        (then (return (i32.const 3))))
      (br $l)))
    (local.set $r (call $uc_insn_at (local.get $eip)))
    (if (i32.ge_s (local.get $r) (i32.const 0))
      (then (return (select (i32.const 13) (i32.const 14) (i32.eqz (call $uc_kind (local.get $r)))))))
    (i32.const 0))

  ;; Out of budget at a charged transfer: materialize the IN flags, take the
  ;; transfer, and EXITB at wherever it went.
  (func $uc_flush_stubs (result i32)
    (local $k i32) (local $S i32) (local $err i32)
    (block $d (loop $l
      (br_if $d (i32.ge_u (local.get $k) (global.get $uc_nstubs)))
      (global.set $uc_rsp (i32.const 0))
      (local.set $S (i32.add (global.get $UC_STUB) (i32.shl (local.get $k) (i32.const 5))))
      (call $uc_label (call $uc_aL (i32.const 5) (local.get $k)))
      ;; leaving before an instruction some elided push is still open across:
      ;; give the slot its memory back first
      (if (i32.lt_u (i32.load (local.get $S)) (i32.const 2))
        (then (call $uc_spill_at (i32.load offset=4 (local.get $S)))))
      (if (i32.eqz (i32.load (local.get $S)))
        (then
          (local.set $err (call $uc_inline_stub (i32.load offset=4 (local.get $S))
            (i32.load offset=16 (local.get $S)) (i32.load offset=20 (local.get $S))
            (i32.load offset=24 (local.get $S)) (i32.load offset=28 (local.get $S))))
          (if (local.get $err) (then (return (local.get $err)))))
        (else
          (local.set $err (call $uc_rec (i32.load offset=16 (local.get $S)) (i32.load offset=20 (local.get $S))
                                        (i32.load offset=24 (local.get $S)) (i32.load offset=28 (local.get $S))))
          (if (local.get $err) (then (return (local.get $err))))
          (if (global.get $uop_census)
            (then (if (i32.eq (i32.load (local.get $S)) (i32.const 3))
                    (then (call $uc_xtag (i32.const 7) (call $uc_aT (i32.const 13) (i32.load offset=4 (local.get $S))) (i32.const 1)))
                    (else (call $uc_xtag (i32.const 9) (call $uc_aN (i32.load offset=4 (local.get $S))) (i32.const 0))))))
          ;; an EXITR stub's +8 is the work a trace has done when it leaves
          ;; at its RET (the RET's depth, plus the RET), for the poor test
          (if (i32.eq (i32.load (local.get $S)) (i32.const 3))
            (then (if (i32.load offset=8 (local.get $S))
                    (then (call $uc_o1 (i32.const 84) (call $uc_aN (i32.load offset=8 (local.get $S))))))
                  (call $uc_o1 (i32.const 113) (call $uc_aT (i32.const 13) (i32.load offset=4 (local.get $S))))))
          (if (i32.eq (i32.load (local.get $S)) (i32.const 1))
            (then (call $uc_o1 (i32.const 63) (call $uc_aN (i32.load offset=4 (local.get $S)))))
            (else (if (i32.eq (i32.load (local.get $S)) (i32.const 2)) (then
              (call $uc_o2 (i32.const 57) (call $uc_aN (i32.load offset=4 (local.get $S))) (call $uc_aL (i32.const 6) (local.get $k)))
              (call $uc_o1 (i32.const 63) (call $uc_aN (i32.load offset=12 (local.get $S))))
              (call $uc_label (call $uc_aL (i32.const 6) (local.get $k)))
              (call $uc_o1 (i32.const 63) (call $uc_aN (i32.load offset=8 (local.get $S))))))))))
      (local.set $k (i32.add (local.get $k) (i32.const 1)))
      (br $l)))
    (i32.const 0))

  ;; ---- the program ----
  ;; Copies: +0x0D00 in $UC_MISC, 16 bytes each: +0 label kind (1 peeled,
  ;; 2 steady) +4 flow slot +8 peel.

  (func $uc_check (param $kind i32) (param $f1 i32) (param $f2 i32) (param $f3 i32) (result i32)
    (if (i32.or (i32.eq (global.get $uc_sm) (global.get $UC_D)) (i32.eq (global.get $uc_sc) (global.get $UC_D)))
      (then (return (i32.const 11))))
    (call $uc_o1 (i32.const 58)
      (call $uc_stub_get (local.get $kind) (local.get $f1) (local.get $f2) (local.get $f3)
        (global.get $uc_sm) (global.get $uc_smd) (global.get $uc_sc) (global.get $uc_scd)))
    (i32.const 0))

  ;; --uop-opt 0x200000 (docs/design/uop-optimizer-pipeline.md §10.12): a CALL
  ;; whose callee the region does not hold leaves through 07d EXITC (E8, or a
  ;; guarded FF /2: the target is a constant) or ICHK + EXITI (a class-3
  ;; FF /2: whatever the slot holds), which charge the transfer's block and
  ;; continue into the program compiled at the callee. The flags are
  ;; materialized first, as at any exit; the push is the ordinary in-program
  ;; store. -1: not this lowering (the region holds the callee, the mask bit
  ;; is clear, the flags cannot be materialized), else 0 or a decline reason.
  ;; A class-3 site whose flags are dead leaves at the call (its deopt stub).
  (func $uc_emit_callx (param $R i32) (param $m i32) (param $md i32) (param $c i32) (param $cd i32)
      (result i32)
    (local $cls i32) (local $tgt i32) (local $nx i32) (local $v i64) (local $w i32) (local $err i32)
    (if (i32.eqz (i32.and (global.get $uop_opt) (i32.const 0x200000))) (then (return (i32.const -1))))
    (local.set $cls (i32.load offset=12 (local.get $R)))
    (local.set $tgt (i32.load offset=24 (local.get $R)))
    (local.set $nx (i32.load offset=4 (local.get $R)))
    ;; dead flags cannot be materialized at the exit: a class-3 site leaves
    ;; at the call (its deopt stub), a class-4 one declines as $uc_check would
    (if (i32.or (i32.eq (local.get $m) (global.get $UC_D)) (i32.eq (local.get $c) (global.get $UC_D)))
      (then
        (if (i32.eq (local.get $cls) (i32.const 4)) (then (return (i32.const 11))))
        (if (i32.lt_u (local.get $cls) (i32.const 3)) (then (return (i32.const -1))))
        (call $uc_o1 (i32.const 62) (call $uc_xstub))
        (return (i32.const 0))))
    ;; (class 4 is always the edge, even to a target the region holds -- its
    ;; own head, recursing -- since its callee's RET has no candidate here)
    (if (i32.lt_u (local.get $cls) (i32.const 3))
      (then
        (if (global.get $uc_aggr) (then (return (i32.const -1))))
        (if (call $uc_in_loopc (local.get $tgt) (call $uc_sctx (local.get $R) (i32.const 0)))
          (then (return (i32.const -1))))))
    (if (i32.or (i32.eq (local.get $cls) (i32.const 3)) (i32.eq (local.get $cls) (i32.const 5)))
      (then
        (local.set $v (call $uc_rawof (call $uc_read (i32.add (local.get $R) (i32.const 104)) (local.get $R) (i32.const 1))))
        (call $uc_o2 (i32.const 149) (local.get $v) (call $uc_xstub)))
      (else
        (if (i32.and (i32.ne (local.get $cls) (i32.const 0)) (i32.lt_u (local.get $cls) (i32.const 3)))
          (then
            (call $uc_emit (i32.const 71) (i32.const 5)
                  (call $uc_rawof (call $uc_read (i32.add (local.get $R) (i32.const 104)) (local.get $R) (i32.const 1)))
                  (call $uc_aN (local.get $tgt))
                  (call $uc_aN (i32.sub (local.get $cls) (i32.const 1)))
                  (call $uc_aN (i32.load (local.get $R)))
                  (call $uc_xstub) (i64.const 0) (i64.const 0))))))
    ;; class 5, a jmp: no return address, and EXITI's nx 0 skips the seam
    (if (i32.eq (local.get $cls) (i32.const 5)) (then (local.set $nx (i32.const 0)))
      (else
        (call $uc_store (i32.add (local.get $R) (i32.const 80)) (i32.const 32) (call $uc_aC (local.get $nx)))
        (call $uc_esp_step (i32.const -4))))
    (if (i32.and (i32.lt_u (local.get $cls) (i32.const 3)) (call $uc_seams))
      (then (call $uc_o3 (i32.const 79) (call $uc_aN (local.get $tgt))
              (call $uc_aN (local.get $nx)) (call $uc_aR (i32.const 4)))))
    (local.set $err (call $uc_rec (local.get $m) (i32.or (local.get $md) (i32.const 16))
                                  (local.get $c) (i32.or (local.get $cd) (i32.const 16))))
    (if (local.get $err) (then (return (local.get $err))))
    ;; a trace's work at this exit: the call's own depth, plus the call
    (local.set $w (select (i32.add (i32.load (call $uc_depth_p (local.get $R))) (i32.const 1)) (i32.const 0)
                          (global.get $uc_is_trace)))
    (if (local.get $w) (then (call $uc_o1 (i32.const 84) (call $uc_aN (local.get $w)))))
    (if (i32.or (i32.eq (local.get $cls) (i32.const 3)) (i32.eq (local.get $cls) (i32.const 5)))
      (then
        (if (global.get $uop_census)
          (then (call $uc_o3 (i32.const 147) (call $uc_aN (i32.const 2)) (call $uc_aN (i32.const 1)) (local.get $v))))
        (call $uc_emit (i32.const 150) (i32.const 6) (local.get $v) (call $uc_aN (local.get $nx))
              (call $uc_aN (i32.const 0)) (call $uc_aN (i32.const 0)) (call $uc_aN (i32.const 0)) (call $uc_aN (i32.const 0))
              (i64.const 0))
        (global.set $uc_n_calli (i32.add (global.get $uc_n_calli) (i32.const 1))))
      (else
        (if (global.get $uop_census)
          (then (call $uc_o3 (i32.const 147) (call $uc_aN (i32.const 1)) (call $uc_aN (i32.const 0)) (call $uc_aN (local.get $tgt)))))
        (call $uc_o2 (i32.const 148) (call $uc_aN (local.get $tgt)) (call $uc_aN (i32.const 0)))
        (global.set $uc_n_callc (i32.add (global.get $uc_n_callc) (i32.const 1)))))
    (i32.const 0))

  ;; RET with its candidate return addresses (kind 24, $uc_ret_targets): pop
  ;; the address, and for each candidate it equals, release the slot (and
  ;; imm16), spend the block and go there. Any other address deopts back to
  ;; the threaded ret, ESP untouched, so the program never assumes where a
  ;; ret goes. In state (m md c cd); ESP is written after the compare.
  ;; The work a trace credits when it leaves through EXITR at the RET (or
  ;; folded RET) R: R's depth, plus R itself; 0 for a loop, as
  ;; $uc_exit_work. Without it every trace ending in a ret it cannot name
  ;; scored no work at all and was retired poor however long it ran.
  (func $uc_ret_work (param $R i32) (result i32)
    (select (i32.add (i32.load (call $uc_depth_p (local.get $R))) (i32.const 1)) (i32.const 0)
            (global.get $uc_is_trace)))

  (func $uc_emit_ret (param $R i32) (param $pfx i32) (param $peel i32) (param $rae i32)
      (param $m i32) (param $md i32) (param $c i32) (param $cd i32) (result i32)
    (local $t i64) (local $d i64) (local $j i32) (local $n i32) (local $cand i32)
    (local $alt i64) (local $dest i64) (local $err i32)
    ;; --uop-opt 0x002: no candidate -- leave at the RET, ESP untouched.
    ;; GOTO, not JMP: the deopt stub exits before the RET, which the
    ;; threaded RET then charges (a JMP would charge a phantom block with no
    ;; CHK before it and drive an exhausted budget below zero).
    ;; --uop-opt 0x800 (and no elided push open: not under
    ;; --aggressive-stack): pop it here and leave to the popped address
    ;; (07d RETX, then EXITR from a stub that materializes the flags). RETX
    ;; still goes to the deopt stub for what only $th_ret records.
    (if (i32.and (i32.eqz (call $uc_nsucc (local.get $R)))
                 (i32.and (i32.ne (i32.and (global.get $uop_opt) (i32.const 0x800)) (i32.const 0))
                          (i32.and (i32.eqz (global.get $uc_aggr))
                                   (i32.and (i32.ne (local.get $m) (global.get $UC_D)) (i32.ne (local.get $c) (global.get $UC_D))))))
      (then
        (local.set $t (call $uc_scratch))
        (call $uc_load (i32.add (local.get $R) (i32.const 80)) (i32.const 32) (i32.const 0) (local.get $t))
        (call $uc_emit (i32.const 112) (i32.const 4) (local.get $t) (call $uc_aN (i32.load offset=28 (local.get $R)))
          (call $uc_xstub)
          (call $uc_stub_get (i32.const 3) (i32.wrap_i64 (local.get $t)) (call $uc_ret_work (local.get $R)) (i32.const 0)
            (local.get $m) (i32.or (local.get $md) (i32.const 16)) (local.get $c) (i32.or (local.get $cd) (i32.const 16)))
          (i64.const 0) (i64.const 0) (i64.const 0))
        (global.set $uc_n_retx (i32.add (global.get $uc_n_retx) (i32.const 1)))
        (global.set $uc_n_retd (i32.add (global.get $uc_n_retd) (i32.const 1)))
        (return (i32.const 0))))
    (if (i32.and (i32.eqz (call $uc_nsucc (local.get $R))) (i32.eqz (call $uc_retx_on)))
      (then (return (call $uc_decline (i32.const 3)))))
    (if (i32.eqz (call $uc_nsucc (local.get $R)))
      (then (call $uc_o1 (i32.const 62) (call $uc_xstub))
            (global.set $uc_n_retx (i32.add (global.get $uc_n_retx) (i32.const 1)))
            (return (i32.const 0))))
    (local.set $t (call $uc_scratch))
    (call $uc_load (i32.add (local.get $R) (i32.const 80)) (i32.const 32) (i32.const 0) (local.get $t))
    (local.set $n (call $uc_nsucc (local.get $R)))
    (local.set $md (i32.or (local.get $md) (i32.const 16)))
    (local.set $cd (i32.or (local.get $cd) (i32.const 16)))
    (block $d (loop $l
      (br_if $d (i32.ge_u (local.get $j) (local.get $n)))
      (local.set $cand (call $uc_succ (local.get $R) (local.get $j)))
      (local.set $d (call $uc_scratch))
      (call $uc_o3 (i32.const 42) (local.get $d) (local.get $t) (call $uc_aN (local.get $cand)))
      (local.set $alt (call $uc_aLc (i32.add (local.get $pfx) (i32.const 6))
                                    (i32.add (i32.load (local.get $R)) (local.get $j)) (call $uc_ctx (local.get $R))))
      (call $uc_o2 (i32.const 64) (local.get $d)
        (if (result i64) (i32.lt_u (i32.add (local.get $j) (i32.const 1)) (local.get $n))
          (then (local.get $alt)) (else (call $uc_xstub))))
      ;; Transfer seams: unconditional without --uop-opt2 0x2, under it only
      ;; while an observer is armed ($uc_seams; arming one flushes).
      (if (call $uc_seams)
        (then (call $uc_o2 (i32.const 80) (call $uc_aN (local.get $cand)) (call $uc_aR (i32.const 4)))))
      (call $uc_o3 (i32.const 8) (call $uc_aR (i32.const 4)) (call $uc_aR (i32.const 4))
                   (call $uc_aN (i32.add (i32.const 4) (i32.load offset=28 (local.get $R)))))
      (global.set $uc_sm (local.get $m)) (global.set $uc_smd (local.get $md))
      (global.set $uc_sc (local.get $c)) (global.set $uc_scd (local.get $cd))
      (local.set $err (call $uc_check (i32.const 1) (local.get $cand) (i32.const 0) (i32.const 0)))
      (if (local.get $err) (then (return (local.get $err))))
      (if (local.get $rae)
        (then (local.set $err (call $uc_rec (local.get $m) (local.get $md) (local.get $c) (local.get $cd)))
              (if (local.get $err) (then (return (local.get $err))))))
      (local.set $dest
        (if (result i64) (call $uc_in_loopc (local.get $cand) (call $uc_sctx (local.get $R) (local.get $j)))
          (then (call $uc_tl (local.get $pfx) (local.get $peel) (local.get $cand) (call $uc_sctx (local.get $R) (local.get $j))))
          (else (call $uc_stub_get (i32.const 0) (local.get $cand) (i32.const 0) (i32.const 0)
                  (select (global.get $UC_G) (local.get $m) (local.get $rae))
                  (select (i32.const 0) (local.get $md) (local.get $rae))
                  (select (global.get $UC_G) (local.get $c) (local.get $rae))
                  (select (i32.const 0) (local.get $cd) (local.get $rae))))))
      (call $uc_o1 (i32.const 25) (local.get $dest))
      (if (i32.lt_u (i32.add (local.get $j) (i32.const 1)) (local.get $n))
        (then (call $uc_label (local.get $alt))))
      (local.set $j (i32.add (local.get $j) (i32.const 1)))
      (br $l)))
    (i32.const 0))

  ;; --uop-opt 0x10000000: a Delphi helper entry ($uc_dfold_rec) in state (m
  ;; md c cd). The incoming record goes to the globals (a native path may
  ;; keep flags it does not write); 07d DFOLD runs the helper and the RET's
  ;; pop into temp t, or leaves at the entry through the deopt stub with
  ;; nothing done. After it the flags are the globals', ESP is released, and
  ;; t is compared with each candidate as $uc_emit_ret does (CHK, JMP); any
  ;; other address leaves through EXITR from t (07d's RETX form), which
  ;; charges the RET's block.
  (func $uc_emit_dfold (param $R i32) (param $pfx i32) (param $peel i32)
      (param $m i32) (param $md i32) (param $c i32) (param $cd i32) (result i32)
    (local $t i64) (local $d i64) (local $j i32) (local $n i32) (local $cand i32)
    (local $alt i64) (local $dest i64) (local $err i32) (local $x i64) (local $ex i64)
    (local.set $x (call $uc_xstub))
    (local.set $err (call $uc_rec (local.get $m) (local.get $md) (local.get $c) (local.get $cd)))
    (if (local.get $err) (then (return (local.get $err))))
    (local.set $t (call $uc_scratch))
    (call $uc_emit (i32.const 151) (i32.const 5)
      (call $uc_aN (i32.load offset=32 (local.get $R))) (call $uc_aN (i32.load (local.get $R)))
      (call $uc_aN (i32.load offset=36 (local.get $R))) (local.get $t) (local.get $x)
      (i64.const 0) (i64.const 0))
    (global.set $uc_sm (global.get $UC_G)) (global.set $uc_smd (i32.const 0))
    (global.set $uc_sc (global.get $UC_G)) (global.set $uc_scd (i32.const 0))
    (local.set $ex (call $uc_stub_get (i32.const 3) (i32.wrap_i64 (local.get $t)) (call $uc_ret_work (local.get $R)) (i32.const 0)
                     (global.get $UC_G) (i32.const 0) (global.get $UC_G) (i32.const 0)))
    (local.set $n (call $uc_nsucc (local.get $R)))
    (if (i32.eqz (local.get $n))
      (then (call $uc_o1 (i32.const 62) (local.get $ex))
            (return (i32.const 0))))
    (block $d (loop $l
      (br_if $d (i32.ge_u (local.get $j) (local.get $n)))
      (local.set $cand (call $uc_succ (local.get $R) (local.get $j)))
      (local.set $d (call $uc_scratch))
      (call $uc_o3 (i32.const 42) (local.get $d) (local.get $t) (call $uc_aN (local.get $cand)))
      (local.set $alt (call $uc_aLc (i32.add (local.get $pfx) (i32.const 6))
                                    (i32.add (i32.load (local.get $R)) (local.get $j)) (call $uc_ctx (local.get $R))))
      (call $uc_o2 (i32.const 64) (local.get $d)
        (if (result i64) (i32.lt_u (i32.add (local.get $j) (i32.const 1)) (local.get $n))
          (then (local.get $alt)) (else (local.get $ex))))
      (global.set $uc_sm (global.get $UC_G)) (global.set $uc_smd (i32.const 0))
      (global.set $uc_sc (global.get $UC_G)) (global.set $uc_scd (i32.const 0))
      (local.set $err (call $uc_check (i32.const 1) (local.get $cand) (i32.const 0) (i32.const 0)))
      (if (local.get $err) (then (return (local.get $err))))
      (local.set $dest
        (if (result i64) (call $uc_in_loopc (local.get $cand) (call $uc_sctx (local.get $R) (local.get $j)))
          (then (call $uc_tl (local.get $pfx) (local.get $peel) (local.get $cand) (call $uc_sctx (local.get $R) (local.get $j))))
          (else (call $uc_stub_get (i32.const 0) (local.get $cand) (i32.const 0) (i32.const 0)
                  (global.get $UC_G) (i32.const 0) (global.get $UC_G) (i32.const 0)))))
      (call $uc_o1 (i32.const 25) (local.get $dest))
      (if (i32.lt_u (i32.add (local.get $j) (i32.const 1)) (local.get $n))
        (then (call $uc_label (local.get $alt))))
      (local.set $j (i32.add (local.get $j) (i32.const 1)))
      (br $l)))
    (i32.const 0))

  ;; A table jump (kind 28, $uc_jt_targets): load the entry, then
  ;;   JTBL idx n x ; GOTO arm0 ... GOTO arm(n-1)
  ;; and arm i re-checks that the entry still holds what the table held at
  ;; compile time, spends the block and goes there. An index past n, a
  ;; rewritten entry or a load outside the window deopts to the threaded
  ;; op at the jump, which reads the table itself. In state (m md c cd).
  (func $uc_emit_jtbl (param $R i32) (param $pfx i32) (param $peel i32) (param $rae i32)
      (param $m i32) (param $md i32) (param $c i32) (param $cd i32) (result i32)
    (local $t i64) (local $d i64) (local $j i32) (local $n i32) (local $cand i32)
    (local $base i32) (local $dest i64) (local $err i32) (local $tbl i32)
    (local.set $t (call $uc_scratch))
    (call $uc_load (i32.add (local.get $R) (i32.const 56)) (i32.const 32) (i32.const 0) (local.get $t))
    (local.set $n (i32.load offset=140 (local.get $R)))
    (local.set $tbl (i32.load offset=72 (local.get $R)))
    (local.set $base (global.get $uc_nlocal))
    (global.set $uc_nlocal (i32.add (global.get $uc_nlocal) (local.get $n)))
    (call $uc_o3 (i32.const 81) (call $uc_aR (i32.load offset=64 (local.get $R))) (call $uc_aN (local.get $n))
                 (call $uc_xstub))
    (local.set $j (i32.const 0))
    (block $gd (loop $gl
      (br_if $gd (i32.ge_u (local.get $j) (local.get $n)))
      (call $uc_o1 (i32.const 62) (call $uc_aL (i32.const 7) (i32.add (local.get $base) (local.get $j))))
      (local.set $j (i32.add (local.get $j) (i32.const 1)))
      (br $gl)))
    (local.set $j (i32.const 0))
    (block $d (loop $l
      (br_if $d (i32.ge_u (local.get $j) (local.get $n)))
      (call $uc_label (call $uc_aL (i32.const 7) (i32.add (local.get $base) (local.get $j))))
      (local.set $cand (call $uc_rd32 (i32.add (local.get $tbl) (i32.shl (local.get $j) (i32.const 2)))))
      (local.set $d (call $uc_scratch))
      (call $uc_o3 (i32.const 42) (local.get $d) (local.get $t) (call $uc_aN (local.get $cand)))
      (call $uc_o2 (i32.const 64) (local.get $d) (call $uc_xstub))
      (global.set $uc_sm (local.get $m)) (global.set $uc_smd (local.get $md))
      (global.set $uc_sc (local.get $c)) (global.set $uc_scd (local.get $cd))
      (local.set $err (call $uc_check (i32.const 1) (local.get $cand) (i32.const 0) (i32.const 0)))
      (if (local.get $err) (then (return (local.get $err))))
      (if (local.get $rae)
        (then (local.set $err (call $uc_rec (local.get $m) (local.get $md) (local.get $c) (local.get $cd)))
              (if (local.get $err) (then (return (local.get $err))))))
      (local.set $dest
        (if (result i64) (call $uc_in_loopc (local.get $cand) (call $uc_ctx (local.get $R)))
          (then (call $uc_tl (local.get $pfx) (local.get $peel) (local.get $cand) (call $uc_ctx (local.get $R))))
          (else (call $uc_stub_get (i32.const 0) (local.get $cand) (i32.const 0) (i32.const 0)
                  (select (global.get $UC_G) (local.get $m) (local.get $rae))
                  (select (i32.const 0) (local.get $md) (local.get $rae))
                  (select (global.get $UC_G) (local.get $c) (local.get $rae))
                  (select (i32.const 0) (local.get $cd) (local.get $rae))))))
      (call $uc_o1 (i32.const 25) (local.get $dest))
      (local.set $j (i32.add (local.get $j) (i32.const 1)))
      (br $l)))
    (i32.const 0))

  ;; The descriptor holds five 3-bit x86 register numbers and the destination
  ;; direction in bit 15. The displacement and continuation are separate.
  (func $uc_palette_reg (param $arg i32) (param $reg i32) (param $part i32) (result i32)
    (i32.and (i32.eq (i32.load (local.get $arg)) (i32.const 1))
      (i32.and (i32.eq (i32.load offset=4 (local.get $arg)) (local.get $reg))
               (i32.eq (i32.load offset=8 (local.get $arg)) (local.get $part)))))
  (func $uc_palette_mem (param $arg i32) (param $base i32) (param $index i32)
      (param $scale i32) (param $disp i32) (param $width i32) (result i32)
    (i32.and (i32.and (i32.eq (i32.load (local.get $arg)) (i32.const 2))
                      (i32.eq (i32.load offset=4 (local.get $arg)) (local.get $base)))
      (i32.and (i32.and (i32.eq (i32.load offset=8 (local.get $arg)) (local.get $index))
                        (i32.eq (i32.load offset=12 (local.get $arg)) (local.get $scale)))
        (i32.and (i32.eq (i32.load offset=16 (local.get $arg)) (local.get $disp))
                 (i32.eq (i32.load offset=20 (local.get $arg)) (local.get $width))))))
  (func $uc_palette_pixel (param $p i32) (param $registers i32) (param $disp i32)
      (param $tested i32) (result i32)
    (local $R i32) (local $inc i32) (local $dec i32) (local $dst i32)
    (local $src i32) (local $table i32) (local $scratch i32) (local $reverse i32)
    (local.set $scratch (i32.and (local.get $registers) (i32.const 7)))
    (local.set $src (i32.and (i32.shr_u (local.get $registers) (i32.const 3)) (i32.const 7)))
    (local.set $dst (i32.and (i32.shr_u (local.get $registers) (i32.const 6)) (i32.const 7)))
    (local.set $dec (i32.and (i32.shr_u (local.get $registers) (i32.const 9)) (i32.const 7)))
    (local.set $table (i32.and (i32.shr_u (local.get $registers) (i32.const 12)) (i32.const 7)))
    (local.set $reverse (i32.shr_u (local.get $registers) (i32.const 15)))
    (local.set $R (call $uc_loop_insn (local.get $p)))
    (if (i32.eqz
      (i32.and (i32.and (i32.eq (call $uc_kind (local.get $R)) (i32.const 1))
                        (i32.eq (i32.load offset=12 (local.get $R)) (i32.const 6)))
        (i32.and (call $uc_palette_reg (i32.add (local.get $R) (i32.const 56)) (local.get $scratch) (i32.const 0))
                 (call $uc_palette_reg (i32.add (local.get $R) (i32.const 80)) (local.get $scratch) (i32.const 0)))))
      (then (return (i32.const 0))))
    (local.set $R (call $uc_loop_insn (i32.add (local.get $p) (i32.const 1))))
    (if (i32.eqz
      (i32.and (i32.eq (call $uc_kind (local.get $R)) (i32.const 5))
        (i32.and (call $uc_palette_reg (i32.add (local.get $R) (i32.const 56)) (local.get $scratch) (i32.const 2))
                 (call $uc_palette_mem (i32.add (local.get $R) (i32.const 80)) (local.get $src)
                   (i32.const -1) (i32.const 0) (i32.const 0) (i32.const 8)))))
      (then (return (i32.const 0))))
    (local.set $R (call $uc_loop_insn (i32.add (local.get $p) (i32.const 2))))
    (if (i32.eqz
      (i32.and (i32.and (i32.eq (call $uc_kind (local.get $R)) (i32.const 1))
                        (i32.eq (i32.load offset=12 (local.get $R))
                          (select (i32.const 5) (i32.const 0) (local.get $reverse))))
        (i32.and (call $uc_palette_reg (i32.add (local.get $R) (i32.const 56)) (local.get $dst) (i32.const 0))
          (i32.and (i32.eq (i32.load offset=80 (local.get $R)) (i32.const 3))
                   (i32.eq (i32.load offset=96 (local.get $R)) (i32.const 2))))))
      (then (return (i32.const 0))))
    (local.set $inc (call $uc_loop_insn (i32.add (local.get $p) (i32.const 3))))
    (local.set $R (call $uc_loop_insn (i32.add (local.get $p) (i32.const 4))))
    (if (i32.eqz
      (i32.and (i32.and (i32.eq (call $uc_kind (local.get $inc)) (i32.const 2))
                        (i32.eq (call $uc_kind (local.get $R)) (i32.const 3)))
        (i32.and (call $uc_palette_reg (i32.add (local.get $inc) (i32.const 56)) (local.get $src) (i32.const 0))
                 (call $uc_palette_reg (i32.add (local.get $R) (i32.const 56)) (local.get $dec) (i32.const 0)))))
      (then (return (i32.const 0))))
    (local.set $p (i32.add (local.get $p) (i32.const 5)))
    (if (local.get $tested)
      (then
        (local.set $R (call $uc_loop_insn (local.get $p)))
        (if (i32.eqz
          (i32.and (i32.eq (call $uc_kind (local.get $R)) (i32.const 4))
            (i32.and (call $uc_palette_reg (i32.add (local.get $R) (i32.const 56)) (local.get $dec) (i32.const 0))
                     (call $uc_palette_reg (i32.add (local.get $R) (i32.const 80)) (local.get $dec) (i32.const 0)))))
          (then (return (i32.const 0))))
        (local.set $p (i32.add (local.get $p) (i32.const 1)))))
    (local.set $R (call $uc_loop_insn (local.get $p)))
    (if (i32.eqz
      (i32.and (i32.eq (call $uc_kind (local.get $R)) (i32.const 5))
        (i32.and (call $uc_palette_reg (i32.add (local.get $R) (i32.const 56)) (local.get $scratch) (i32.const 1))
                 (call $uc_palette_mem (i32.add (local.get $R) (i32.const 80)) (local.get $table)
                   (local.get $scratch) (i32.const 1) (local.get $disp) (i32.const 16)))))
      (then (return (i32.const 0))))
    (local.set $R (call $uc_loop_insn (i32.add (local.get $p) (i32.const 1))))
    (i32.and (i32.eq (call $uc_kind (local.get $R)) (i32.const 5))
      (i32.and (call $uc_palette_reg (i32.add (local.get $R) (i32.const 80)) (local.get $scratch) (i32.const 1))
               (call $uc_palette_mem (i32.add (local.get $R) (i32.const 56)) (local.get $dst)
                 (i32.const -1) (i32.const 0) (select (i32.const 0) (i32.const -2) (local.get $reverse)) (i32.const 16)))))

  ;; Seven copies followed by a JMP to one tested copy. The test falls through
  ;; to the seven-copy block or exits to another block in this compiler copy.
  ;; A 32 count runs four pairs and exits immediately after the final TEST.
  (func $uc_match_palette_span32 (param $block i32)
    (local $p i32) (local $R i32) (local $context i32) (local $test_block i32)
    (local $target i32) (local $disp i32) (local $registers i32) (local $used i32)
    (local $src i32) (local $dst i32) (local $count i32) (local $scratch i32) (local $table i32)
    (local $reverse i32) (local $i i32) (local $at i32) (local $next i32)
    (local.set $p (i32.load offset=4 (local.get $block)))
    (if (i32.ge_u (i32.add (local.get $p) (i32.const 49)) (global.get $uc_nloop)) (then (return)))
    (local.set $R (call $uc_loop_insn (i32.add (local.get $p) (i32.const 49))))
    (if (i32.ne (call $uc_kind (local.get $R)) (i32.const 16)) (then (return)))
    (local.set $context (i32.load offset=20 (local.get $block)))
    (local.set $test_block (call $uc_hm_get (global.get $UC_HM_BLK)
      (call $uc_key (i32.load offset=24 (local.get $R)) (local.get $context))))
    (if (i32.lt_s (local.get $test_block) (i32.const 0)) (then (return)))
    (local.set $test_block (call $uc_blk (local.get $test_block)))
    (if (i32.ne (i32.load offset=8 (local.get $test_block)) (i32.const 9)) (then (return)))
    (local.set $R (call $uc_blk_last (local.get $test_block)))
    (if (i32.eqz (i32.and
          (i32.and (i32.eq (call $uc_kind (local.get $R)) (i32.const 15))
                   (i32.eq (i32.load offset=20 (local.get $R)) (i32.const 14)))
          (i32.eq (i32.load offset=4 (local.get $R)) (i32.load (local.get $block))))) (then (return)))
    (local.set $target (i32.load offset=24 (local.get $R)))
    (local.set $target (call $uc_hm_get (global.get $UC_HM_BLK)
          (call $uc_key (local.get $target) (local.get $context))))
    ;; The region head may belong to the next peeled copy.
    (if (i32.le_s (local.get $target) (i32.const 0)) (then (return)))
    (local.set $p (i32.load offset=4 (local.get $block)))
    (local.set $scratch (i32.load offset=60 (call $uc_loop_insn (local.get $p))))
    (local.set $src (i32.load offset=84 (call $uc_loop_insn (i32.add (local.get $p) (i32.const 1)))))
    (local.set $R (call $uc_loop_insn (i32.add (local.get $p) (i32.const 2))))
    (local.set $dst (i32.load offset=60 (local.get $R)))
    (local.set $reverse (i32.eq (i32.load offset=12 (local.get $R)) (i32.const 5)))
    (local.set $count (i32.load offset=60 (call $uc_loop_insn (i32.add (local.get $p) (i32.const 4)))))
    (local.set $R (call $uc_loop_insn (i32.add (local.get $p) (i32.const 5))))
    (local.set $table (i32.load offset=84 (local.get $R)))
    (local.set $disp (i32.load offset=96 (local.get $R)))
    (if (i32.or (i32.gt_u (local.get $scratch) (i32.const 3))
          (i32.or (i32.gt_u (local.get $src) (i32.const 7))
            (i32.or (i32.gt_u (local.get $dst) (i32.const 7))
              (i32.or (i32.gt_u (local.get $count) (i32.const 7))
                      (i32.gt_u (local.get $table) (i32.const 7)))))) (then (return)))
    (local.set $used (i32.or (i32.shl (i32.const 1) (local.get $scratch))
      (i32.or (i32.shl (i32.const 1) (local.get $src))
        (i32.or (i32.shl (i32.const 1) (local.get $dst))
          (i32.or (i32.shl (i32.const 1) (local.get $count)) (i32.shl (i32.const 1) (local.get $table)))))))
    (if (i32.or (i32.ne (i32.popcnt (local.get $used)) (i32.const 5))
                (i32.ne (i32.and (local.get $used) (i32.const 16)) (i32.const 0))) (then (return)))
    (local.set $registers (i32.or (local.get $scratch)
      (i32.or (i32.shl (local.get $src) (i32.const 3))
        (i32.or (i32.shl (local.get $dst) (i32.const 6))
          (i32.or (i32.shl (local.get $count) (i32.const 9))
            (i32.or (i32.shl (local.get $table) (i32.const 12))
                    (i32.shl (local.get $reverse) (i32.const 15))))))))
    ;; Jump-table suffixes are leaders. Prove that the decoded instructions
    ;; through the JMP are contiguous in this context, even across those
    ;; free block splits.
    (local.set $at (local.get $p))
    (local.set $next (i32.load (local.get $block)))
    (loop $contiguous
      (local.set $R (call $uc_loop_insn (local.get $at)))
      (if (i32.or (i32.ne (i32.load (local.get $R)) (local.get $next))
                  (i32.ne (call $uc_ctx (local.get $R)) (local.get $context))) (then (return)))
      (local.set $next (i32.load offset=4 (local.get $R)))
      (local.set $at (i32.add (local.get $at) (i32.const 1)))
      (br_if $contiguous (i32.lt_u (local.get $at) (i32.add (local.get $p) (i32.const 50)))))
    (loop $pixels
      (if (i32.eqz (call $uc_palette_pixel (local.get $p) (local.get $registers) (local.get $disp) (i32.const 0)))
        (then (return)))
      (local.set $p (i32.add (local.get $p) (i32.const 7)))
      (local.set $i (i32.add (local.get $i) (i32.const 1)))
      (br_if $pixels (i32.lt_u (local.get $i) (i32.const 7))))
    (if (i32.eqz (call $uc_palette_pixel (i32.load offset=4 (local.get $test_block))
          (local.get $registers) (local.get $disp) (i32.const 1))) (then (return)))
    (local.set $target (call $uc_blk (local.get $target)))
    (i32.store offset=24 (local.get $block) (local.get $target))
    (i32.store offset=28 (local.get $block) (local.get $registers))
    (i32.store offset=56 (local.get $block) (local.get $disp))
    (i32.store offset=52 (local.get $target) (i32.const 1)))

  ;; A counted palette loop reloads its table base from ESP on each pixel.
  ;; Keep the ordinary loop for short runs and for observable reloads.
  (func $uc_match_palette_counted (param $block i32)
    (local $p i32) (local $R i32) (local $head i32) (local $tail i32) (local $context i32)
    (local $src i32) (local $dst i32) (local $count i32) (local $scratch i32) (local $table i32)
    (local $registers i32) (local $used i32) (local $disp i32) (local $stack_disp i32)
    (if (i32.ne (i32.load offset=8 (local.get $block)) (i32.const 9)) (then (return)))
    (local.set $head (i32.load (local.get $block)))
    (local.set $context (i32.load offset=20 (local.get $block)))
    (local.set $R (call $uc_blk_last (local.get $block)))
    (if (i32.eqz (i32.and (i32.and (i32.eq (call $uc_kind (local.get $R)) (i32.const 15))
              (i32.eq (i32.load offset=20 (local.get $R)) (i32.const 5)))
            (i32.eq (i32.load offset=24 (local.get $R)) (local.get $head)))) (then (return)))
    (local.set $tail (call $uc_hm_get (global.get $UC_HM_BLK)
          (call $uc_key (i32.load offset=4 (local.get $R)) (local.get $context))))
    (if (i32.le_s (local.get $tail) (i32.const 0)) (then (return)))
    (local.set $p (i32.load offset=4 (local.get $block)))
    (local.set $R (call $uc_loop_insn (local.get $p)))
    (if (i32.ne (call $uc_kind (local.get $R)) (i32.const 5)) (then (return)))
    (local.set $table (i32.load offset=60 (local.get $R)))
    (local.set $stack_disp (i32.load offset=96 (local.get $R)))
    (if (i32.eqz
          (i32.and (call $uc_palette_reg (i32.add (local.get $R) (i32.const 56)) (local.get $table) (i32.const 0))
                   (call $uc_palette_mem (i32.add (local.get $R) (i32.const 80)) (i32.const 4)
                         (i32.const -1) (i32.const 0) (local.get $stack_disp) (i32.const 32)))) (then (return)))
    (local.set $p (i32.add (local.get $p) (i32.const 1)))
    (local.set $scratch (i32.load offset=60 (call $uc_loop_insn (local.get $p))))
    (local.set $src (i32.load offset=84 (call $uc_loop_insn (i32.add (local.get $p) (i32.const 1)))))
    (local.set $dst (i32.load offset=60 (call $uc_loop_insn (i32.add (local.get $p) (i32.const 2)))))
    (local.set $count (i32.load offset=60 (call $uc_loop_insn (i32.add (local.get $p) (i32.const 4)))))
    (local.set $R (call $uc_loop_insn (i32.add (local.get $p) (i32.const 5))))
    (if (i32.ne (i32.load offset=84 (local.get $R)) (local.get $table)) (then (return)))
    (local.set $disp (i32.load offset=96 (local.get $R)))
    (if (i32.or (i32.gt_u (local.get $scratch) (i32.const 3))
          (i32.or (i32.gt_u (local.get $src) (i32.const 7))
            (i32.or (i32.gt_u (local.get $dst) (i32.const 7))
              (i32.or (i32.gt_u (local.get $count) (i32.const 7))
                      (i32.gt_u (local.get $table) (i32.const 7)))))) (then (return)))
    (local.set $used (i32.or (i32.shl (i32.const 1) (local.get $scratch))
      (i32.or (i32.shl (i32.const 1) (local.get $src))
        (i32.or (i32.shl (i32.const 1) (local.get $dst))
          (i32.or (i32.shl (i32.const 1) (local.get $count)) (i32.shl (i32.const 1) (local.get $table)))))))
    (if (i32.or (i32.ne (i32.popcnt (local.get $used)) (i32.const 5))
                (i32.ne (i32.and (local.get $used) (i32.const 16)) (i32.const 0))) (then (return)))
    (local.set $registers (i32.or (local.get $scratch)
      (i32.or (i32.shl (local.get $src) (i32.const 3))
        (i32.or (i32.shl (local.get $dst) (i32.const 6))
          (i32.or (i32.shl (local.get $count) (i32.const 9))
                  (i32.shl (local.get $table) (i32.const 12)))))))
    (if (call $uc_palette_pixel (local.get $p) (local.get $registers) (local.get $disp) (i32.const 0))
      (then
        (local.set $tail (call $uc_blk (local.get $tail)))
        (i32.store offset=24 (local.get $block) (local.get $tail))
        (i32.store offset=28 (local.get $block) (i32.or (local.get $registers) (i32.const 0x10000)))
        (i32.store offset=56 (local.get $block) (local.get $disp))
        (i32.store offset=60 (local.get $block) (local.get $stack_disp))
        (i32.store offset=52 (local.get $tail) (i32.const 1)))))

  (func $uc_mark_palette_edges
    (local $k i32) (local $B i32)
    ;; Memory forwarding and stack elision can carry data across the
    ;; skipped instructions. The palette service only restores guest state.
    ;; --uop-opt2 0x20 PALF, and never with M2 (--uop-opt 0x1000000).
    (if (i32.or (i32.eqz (i32.and (global.get $uop_opt2) (i32.const 0x20)))
                (i32.ne (i32.and (global.get $uop_opt) (i32.const 0x1000000)) (i32.const 0)))
      (then (return)))
    (if (i32.or (i32.eqz (global.get $branch_clock)) (global.get $uc_aggr)) (then (return)))
    (loop $blocks
      (local.set $B (call $uc_blk (local.get $k)))
      (call $uc_match_palette_span32 (local.get $B))
      (call $uc_match_palette_counted (local.get $B))
      (local.set $k (i32.add (local.get $k) (i32.const 1)))
      (br_if $blocks (i32.lt_u (local.get $k) (global.get $uc_nblk)))))

  (func $uc_emit_palette (param $B i32) (param $pfx i32) (param $peel i32)
    (local $target i32) (local $descriptor i32) (local $regs i64) (local $disp i64) (local $dest i64)
    (local.set $target (i32.load offset=24 (local.get $B)))
    (if (i32.eqz (local.get $target)) (then (return)))
    (local.set $descriptor (i32.load offset=28 (local.get $B)))
    (local.set $regs (call $uc_aN (i32.and (local.get $descriptor) (i32.const 0xffff))))
    (local.set $disp (call $uc_aN (i32.load offset=56 (local.get $B))))
    (local.set $dest (call $uc_tl (local.get $pfx) (local.get $peel) (i32.load (local.get $target))
                                (i32.load offset=20 (local.get $target))))
    (if (i32.and (local.get $descriptor) (i32.const 0x10000))
      (then (call $uc_o4 (i32.const 162) (local.get $regs) (local.get $disp)
              (call $uc_aN (i32.load offset=60 (local.get $B))) (local.get $dest)))
      (else (call $uc_o3 (i32.const 161) (local.get $regs) (local.get $disp) (local.get $dest)))))

  ;; --uop-opt2 0x100 SCAN: does block B head a linear dword search,
  ;;   H: cmp [p],v (39 or 3B) ; jz rel8 ; inc i ; add p,4 (either order) ;
  ;;      cmp i,n ; jl/jb H
  ;; with both blocks whole in the region (so a store into either kills the
  ;; program)? 07d SCANSKIP's register word | 0x10000, else 0. The bytes are
  ;; an instruction's start, so a prefixed form does not match.
  (func $uc_scan_regs (param $B i32) (result i32)
    (local $a i32) (local $q i32) (local $b i32) (local $p i32) (local $v i32) (local $i i32) (local $n i32)
    (local $R i32) (local $j i32) (local $added i32)
    (if (i32.or (i32.eqz (i32.and (global.get $uop_opt2) (i32.const 0x100)))
                (i32.or (global.get $uc_aggr) (global.get $code16))) (then (return (i32.const 0))))
    (if (i32.ne (i32.load offset=8 (local.get $B)) (i32.const 2)) (then (return (i32.const 0))))
    (local.set $a (i32.load (local.get $B)))
    (local.set $b (call $uc_rd8 (local.get $a)))
    (if (i32.eqz (i32.or (i32.eq (local.get $b) (i32.const 0x39)) (i32.eq (local.get $b) (i32.const 0x3B))))
      (then (return (i32.const 0))))
    (local.set $b (call $uc_rd8 (i32.add (local.get $a) (i32.const 1))))
    (local.set $p (i32.and (local.get $b) (i32.const 7)))
    (local.set $v (i32.shr_u (local.get $b) (i32.const 3)))
    ;; [reg] only: mod 0, no SIB, no disp32
    (if (i32.or (i32.gt_u (local.get $v) (i32.const 7))
                (i32.or (i32.eq (local.get $p) (i32.const 4)) (i32.eq (local.get $p) (i32.const 5))))
      (then (return (i32.const 0))))
    (if (i32.ne (call $uc_rd8 (i32.add (local.get $a) (i32.const 2))) (i32.const 0x74)) (then (return (i32.const 0))))
    (local.set $q (i32.add (local.get $a) (i32.const 4)))
    (local.set $j (call $uc_hm_get (global.get $UC_HM_BLK)
      (call $uc_key (local.get $q) (i32.load offset=20 (local.get $B)))))
    (if (i32.lt_s (local.get $j) (i32.const 0)) (then (return (i32.const 0))))
    (local.set $j (call $uc_blk (local.get $j)))
    (if (i32.ne (i32.load offset=8 (local.get $j)) (i32.const 4)) (then (return (i32.const 0))))
    (local.set $R (call $uc_blk_last (local.get $j)))
    (if (i32.or (i32.ne (call $uc_kind (local.get $R)) (i32.const 15))
                (i32.or (i32.ne (i32.load offset=24 (local.get $R)) (local.get $a))
                        (i32.and (i32.ne (i32.load offset=20 (local.get $R)) (i32.const 12))
                                 (i32.ne (i32.load offset=20 (local.get $R)) (i32.const 2)))))
      (then (return (i32.const 0))))
    (local.set $i (i32.const -1))
    (loop $two
      (local.set $b (call $uc_rd8 (local.get $q)))
      (if (i32.and (i32.eq (i32.and (local.get $b) (i32.const 0xF8)) (i32.const 0x40))
                   (i32.lt_s (local.get $i) (i32.const 0)))
        (then (local.set $i (i32.and (local.get $b) (i32.const 7)))
              (local.set $q (i32.add (local.get $q) (i32.const 1))))
        (else
          (if (i32.or (local.get $added)
                (i32.or (i32.ne (local.get $b) (i32.const 0x83))
                  (i32.or (i32.ne (call $uc_rd8 (i32.add (local.get $q) (i32.const 1)))
                                  (i32.or (i32.const 0xC0) (local.get $p)))
                          (i32.ne (call $uc_rd8 (i32.add (local.get $q) (i32.const 2))) (i32.const 4)))))
            (then (return (i32.const 0))))
          (local.set $added (i32.const 1))
          (local.set $q (i32.add (local.get $q) (i32.const 3)))))
      (br_if $two (i32.or (i32.eqz (local.get $added)) (i32.lt_s (local.get $i) (i32.const 0)))))
    ;; cmp i,n: 3B /r has i in reg, 39 /r in r/m
    (local.set $b (call $uc_rd8 (local.get $q)))
    (local.set $n (call $uc_rd8 (i32.add (local.get $q) (i32.const 1))))
    (if (i32.or (i32.lt_u (local.get $n) (i32.const 0xC0))
                (i32.eqz (i32.or (i32.eq (local.get $b) (i32.const 0x39)) (i32.eq (local.get $b) (i32.const 0x3B)))))
      (then (return (i32.const 0))))
    (if (i32.eq (local.get $b) (i32.const 0x39))
      (then (local.set $n (i32.or (i32.shl (i32.and (local.get $n) (i32.const 7)) (i32.const 3))
                                  (i32.and (i32.shr_u (local.get $n) (i32.const 3)) (i32.const 7))))))
    (if (i32.ne (i32.and (i32.shr_u (local.get $n) (i32.const 3)) (i32.const 7)) (local.get $i))
      (then (return (i32.const 0))))
    (local.set $n (i32.and (local.get $n) (i32.const 7)))
    ;; p and i are their own registers, and none is ESP
    (if (i32.or (i32.or (i32.eq (local.get $p) (local.get $i))
                        (i32.or (i32.eq (local.get $p) (local.get $v)) (i32.eq (local.get $p) (local.get $n))))
                (i32.or (i32.or (i32.eq (local.get $i) (local.get $v)) (i32.eq (local.get $i) (local.get $n)))
                        (i32.or (i32.eq (local.get $i) (i32.const 4))
                                (i32.or (i32.eq (local.get $v) (i32.const 4)) (i32.eq (local.get $n) (i32.const 4))))))
      (then (return (i32.const 0))))
    (i32.or (i32.const 0x10000)
      (i32.or (i32.or (local.get $p) (i32.shl (local.get $v) (i32.const 3)))
              (i32.or (i32.shl (local.get $i) (i32.const 6)) (i32.shl (local.get $n) (i32.const 9))))))

  (func $uc_emit_program (result i32)
    (local $ci i32) (local $cp i32) (local $pfx i32) (local $F i32) (local $peel i32)
    (local $k i32) (local $B i32) (local $n i32) (local $R i32) (local $pos i32) (local $last i32)
    (local $err i32) (local $next i64) (local $l i64) (local $rae i32) (local $dest i64)
    (local $m i32) (local $md i32) (local $c i32) (local $cd i32) (local $am i32) (local $amd i32)
    (local $ac i32) (local $acd i32) (local $tgt i32) (local $nx i32) (local $t i32)
    (local $e3 i32) (local $tT i32) (local $tN i32) (local $nT i32) (local $nN i32) (local $r3 i32)
    (block $cdone (loop $cloop
      (br_if $cdone (i32.ge_u (local.get $ci) (global.get $uc_ncopies)))
      (local.set $cp (i32.add (i32.add (global.get $UC_MISC) (i32.const 0xD00)) (i32.shl (local.get $ci) (i32.const 4))))
      (local.set $pfx (i32.load (local.get $cp)))
      (local.set $F (i32.load offset=4 (local.get $cp)))
      (local.set $peel (i32.load offset=8 (local.get $cp)))
      ;; a C2 copy reads its own F1 table; C1 there must not decide on the
      ;; flags that entered its head (the previous iteration's)
      (local.set $t (i32.load offset=12 (local.get $cp)))
      (global.set $uc_lat_tab (select (local.get $t) (global.get $UC_LAT) (local.get $t)))
      (global.set $uc_c_guard (i32.ne (local.get $t) (i32.const 0)))
      (global.set $uc_c_hm (i32.load (local.get $F)))
      (global.set $uc_c_hc (i32.load offset=8 (local.get $F)))
      (local.set $k (i32.const 0))
      (block $bdone (loop $bloop
        (br_if $bdone (i32.ge_u (local.get $k) (global.get $uc_nblk)))
        (local.set $B (call $uc_blk (local.get $k)))
        (local.set $next (i64.const 0))
        (if (i32.lt_u (i32.add (local.get $k) (i32.const 1)) (global.get $uc_nblk))
          (then (local.set $next (call $uc_aLc (local.get $pfx) (i32.load (call $uc_blk (i32.add (local.get $k) (i32.const 1))))
                                               (i32.load offset=20 (call $uc_blk (i32.add (local.get $k) (i32.const 1))))))))
        (call $uc_label (call $uc_aLc (local.get $pfx) (i32.load (local.get $B)) (i32.load offset=20 (local.get $B))))
        ;; M2 (0x1000000) starts a block whose every in-region edge comes from
        ;; one earlier block with that block's exit table ($uc_m1_carry)
        (if (i32.eqz (call $uc_m1_carry (local.get $k))) (then (call $uc_m1_reset)))
        (call $uc_emit_palette (local.get $B) (local.get $pfx) (local.get $peel))
        (local.set $t (call $uc_scan_regs (local.get $B)))
        (if (local.get $t)
          (then (call $uc_m1_reset)
                (call $uc_o1 (i32.const 163) (call $uc_aN (i32.and (local.get $t) (i32.const 0xFFFF))))))
        (if (global.get $pending_armed) (then
          (call $uc_o2 (i32.const 87) (call $uc_aN (i32.load (local.get $B))) (call $uc_aR (i32.const 4)))))
        (local.set $rae (i32.load (i32.add (i32.add (local.get $F) (i32.const 0x5000)) (i32.shl (local.get $k) (i32.const 2)))))
        (local.set $n (i32.const 0))
        (block $idone (loop $iloop
          (br_if $idone (i32.ge_u (local.get $n) (i32.load offset=8 (local.get $B))))
          (global.set $uc_rsp (i32.const 0))
          (local.set $pos (i32.add (i32.load offset=4 (local.get $B)) (local.get $n)))
          (local.set $R (call $uc_loop_insn (local.get $pos)))
          (global.set $uc_cur_R (local.get $R))
          (call $uc_state_load (i32.add (i32.add (local.get $F) (i32.const 0x5800)) (i32.shl (local.get $pos) (i32.const 4))))
          (local.set $m (global.get $uc_sm)) (local.set $md (global.get $uc_smd))
          (local.set $c (global.get $uc_sc)) (local.set $cd (global.get $uc_scd))
          (global.set $uc_x_eip (i32.load (local.get $R)))
          (global.set $uc_x_m (local.get $m)) (global.set $uc_x_md (local.get $md))
          (global.set $uc_x_c (local.get $c)) (global.set $uc_x_cd (local.get $cd))
          (local.set $last (i32.eq (local.get $n) (i32.sub (i32.load offset=8 (local.get $B)) (i32.const 1))))
          (if (call $uc_flag (local.get $R) (i32.const 4))
            (then
              (local.set $err (call $uc_check (i32.const 1) (i32.load (local.get $R)) (i32.const 0) (i32.const 0)))
              (if (local.get $err) (then (return (local.get $err))))
              (local.set $l (call $uc_aLc (i32.add (local.get $pfx) (i32.const 2)) (i32.load (local.get $R)) (call $uc_ctx (local.get $R))))
              (call $uc_o1 (i32.const 25) (local.get $l))
              (call $uc_label (local.get $l))
              (call $uc_m1_reset)))
          ;; a run of dword mov pairs: one MCOPY (§21.4)
          (local.set $t (call $uc_try_mcopy (local.get $B) (local.get $n)))
          (if (local.get $t)
            (then (if (global.get $uc_err) (then (return (global.get $uc_err))))
                  (call $uc_m1_reset)
                  (local.set $n (i32.add (local.get $n) (local.get $t)))
                  (br $iloop)))
          (local.set $tgt (i32.load offset=24 (local.get $R)))
          (local.set $nx (i32.load offset=4 (local.get $R)))
          (if (call $uc_is_branch (local.get $R))
            (then
              (if (i32.eqz (local.get $last)) (then (return (i32.const 10))))
              (if (i32.eq (call $uc_kind (local.get $R)) (i32.const 28))
                (then
                  (local.set $err (call $uc_emit_jtbl (local.get $R) (local.get $pfx) (local.get $peel) (local.get $rae)
                                                      (local.get $m) (local.get $md) (local.get $c) (local.get $cd)))
                  (if (local.get $err) (then (return (local.get $err))))
                  (local.set $n (i32.add (local.get $n) (i32.const 1)))
                  (br $iloop)))
              (if (call $uc_is_dfold (local.get $R))
                (then
                  (local.set $err (call $uc_emit_dfold (local.get $R) (local.get $pfx) (local.get $peel)
                                                       (local.get $m) (local.get $md) (local.get $c) (local.get $cd)))
                  (if (local.get $err) (then (return (local.get $err))))
                  (local.set $n (i32.add (local.get $n) (i32.const 1)))
                  (br $iloop)))
              (if (i32.eq (call $uc_kind (local.get $R)) (i32.const 24))
                (then
                  (local.set $err (call $uc_emit_ret (local.get $R) (local.get $pfx) (local.get $peel) (local.get $rae)
                                                     (local.get $m) (local.get $md) (local.get $c) (local.get $cd)))
                  (if (local.get $err) (then (return (local.get $err))))
                  (local.set $n (i32.add (local.get $n) (i32.const 1)))
                  (br $iloop)))
              ;; call: push the return address, then it is a jmp with ESP
              ;; written
              (if (i32.eq (call $uc_kind (local.get $R)) (i32.const 23))
                (then
                  ;; --uop-opt 0x200000: a call that leaves the region
                  (local.set $err (call $uc_emit_callx (local.get $R) (local.get $m) (local.get $md)
                                                       (local.get $c) (local.get $cd)))
                  (if (i32.ge_s (local.get $err) (i32.const 0))
                    (then (if (local.get $err) (then (return (local.get $err))))
                          (local.set $n (i32.add (local.get $n) (i32.const 1)))
                          (br $iloop)))
                  ;; FF /2: the slot must still hold the target followed at
                  ;; compile time; anything else leaves at the call, with the
                  ;; entry flags, before the push
                  (if (i32.load offset=12 (local.get $R))
                    (then
                      (call $uc_emit (i32.const 71) (i32.const 5)
                            (call $uc_rawof (call $uc_read (i32.add (local.get $R) (i32.const 104)) (local.get $R) (i32.const 1)))
                            (call $uc_aN (local.get $tgt))
                            (call $uc_aN (i32.sub (i32.load offset=12 (local.get $R)) (i32.const 1)))
                            (call $uc_aN (i32.load (local.get $R)))
                            (call $uc_xstub) (i64.const 0) (i64.const 0))))
                  (call $uc_store (i32.add (local.get $R) (i32.const 80)) (i32.const 32) (call $uc_aC (local.get $nx)))
                  (call $uc_esp_step (i32.const -4))
                  (if (call $uc_seams)
                    (then (call $uc_o3 (i32.const 79) (call $uc_aN (local.get $tgt))
                            (call $uc_aN (local.get $nx)) (call $uc_aR (i32.const 4)))))
                  (local.set $md (i32.or (local.get $md) (i32.const 16)))
                  (local.set $cd (i32.or (local.get $cd) (i32.const 16)))
                  (global.set $uc_smd (local.get $md))
                  (global.set $uc_scd (local.get $cd))))
              ;; --uop-opt 0x100 C1: a Jcc F1 resolves is a JMP to the side
              ;; it always takes (one charged block, as the Jcc was)
              (if (i32.eq (call $uc_kind (local.get $R)) (i32.const 15))
                (then
                  (local.set $t (call $uc_c1_eval (local.get $R) (local.get $m) (local.get $c)))
                  (if (i32.ge_s (local.get $t) (i32.const 0))
                    (then
                      (if (i32.eqz (local.get $t)) (then (local.set $tgt (local.get $nx))))
                      (local.set $err (call $uc_check (i32.const 1) (local.get $tgt) (i32.const 0) (i32.const 0)))
                      (if (local.get $err) (then (return (local.get $err))))
                      (if (local.get $rae)
                        (then (local.set $err (call $uc_rec (local.get $m) (local.get $md) (local.get $c) (local.get $cd)))
                              (if (local.get $err) (then (return (local.get $err))))))
                      (local.set $am (select (global.get $UC_G) (local.get $m) (local.get $rae)))
                      (local.set $amd (select (i32.const 0) (local.get $md) (local.get $rae)))
                      (local.set $ac (select (global.get $UC_G) (local.get $c) (local.get $rae)))
                      (local.set $acd (select (i32.const 0) (local.get $cd) (local.get $rae)))
                      (call $uc_o1 (i32.const 25)
                        (if (result i64) (call $uc_in_loopc (local.get $tgt) (call $uc_ctx (local.get $R)))
                          (then (call $uc_tl (local.get $pfx) (local.get $peel) (local.get $tgt) (call $uc_ctx (local.get $R))))
                          (else (call $uc_stub_get (i32.const 0) (local.get $tgt) (i32.const 0) (i32.const 0)
                                                   (local.get $am) (local.get $amd) (local.get $ac) (local.get $acd)))))
                      (global.set $uc_n_cfold (i32.add (global.get $uc_n_cfold) (i32.const 1)))
                      (local.set $n (i32.add (local.get $n) (i32.const 1)))
                      (br $iloop)))))
              (local.set $err
                (if (result i32) (i32.or (i32.eq (call $uc_kind (local.get $R)) (i32.const 16))
                                         (i32.eq (call $uc_kind (local.get $R)) (i32.const 23)))
                  (then (call $uc_check (i32.const 1) (local.get $tgt) (i32.const 0) (i32.const 0)))
                  (else (call $uc_check (i32.const 2) (i32.load offset=20 (local.get $R)) (local.get $tgt) (local.get $nx)))))
              (if (local.get $err) (then (return (local.get $err))))
              ;; --uop-opt 0x40000 C3: a merge this block records for is
              ;; often only one of the Jcc's two successors. e3 0: the record
              ;; before the branch, as ever; 1: neither successor ever looks
              ;; at the state it is entered with ($uc_c3_dead_in; an exit's
              ;; stub materializes from the state itself), so no record;
              ;; 2: only the taken one, so the branch is inverted to the
              ;; fall-through and the record is on the taken arm; 3: only the
              ;; fall-through, so the record follows the branch.
              (local.set $e3 (i32.const 0))
              (if (i32.and (i32.ne (local.get $rae) (i32.const 0))
                           (i32.and (i32.ne (i32.and (global.get $uop_opt) (i32.const 0x40000)) (i32.const 0))
                                    (i32.eq (call $uc_kind (local.get $R)) (i32.const 15))))
                (then
                  (local.set $tT (call $uc_in_loopc (local.get $tgt) (call $uc_sctx (local.get $R) (i32.const 0))))
                  (local.set $tN (call $uc_in_loopc (local.get $nx) (call $uc_ctx (local.get $R))))
                  (local.set $nT (i32.eqz (call $uc_c3_dead_in (local.get $tT))))
                  (local.set $nN (i32.eqz (call $uc_c3_dead_in (local.get $tN))))
                  (if (i32.eqz (i32.or (local.get $nT) (local.get $nN))) (then (local.set $e3 (i32.const 1))))
                  (if (i32.and (local.get $nT) (i32.and (i32.eqz (local.get $nN)) (i32.ne (local.get $tN) (i32.const 0))))
                    (then (local.set $e3 (i32.const 2))))
                  (if (i32.and (i32.eqz (local.get $nT)) (local.get $nN)) (then (local.set $e3 (i32.const 3))))
                  (if (local.get $e3) (then (global.set $uc_n_c3e (i32.add (global.get $uc_n_c3e) (i32.const 1)))))))
              (local.set $r3 (i32.and (i32.ne (local.get $rae) (i32.const 0)) (i32.eqz (local.get $e3))))
              (if (local.get $r3)
                (then (local.set $err (call $uc_rec (local.get $m) (local.get $md) (local.get $c) (local.get $cd)))
                      (if (local.get $err) (then (return (local.get $err))))))
              (local.set $am (select (global.get $UC_G) (local.get $m) (local.get $r3)))
              (local.set $amd (select (i32.const 0) (local.get $md) (local.get $r3)))
              (local.set $ac (select (global.get $UC_G) (local.get $c) (local.get $r3)))
              (local.set $acd (select (i32.const 0) (local.get $cd) (local.get $r3)))
              (if (i32.eq (local.get $e3) (i32.const 2))
                (then
                  (local.set $err (call $uc_cond (local.get $am) (local.get $m) (local.get $md) (local.get $c) (local.get $cd)
                                                 (i32.xor (i32.load offset=20 (local.get $R)) (i32.const 1))
                                                 (call $uc_tl (local.get $pfx) (local.get $peel) (local.get $nx) (call $uc_ctx (local.get $R)))))
                  (if (local.get $err) (then (return (local.get $err))))
                  (local.set $err (call $uc_rec (local.get $m) (local.get $md) (local.get $c) (local.get $cd)))
                  (if (local.get $err) (then (return (local.get $err))))
                  (call $uc_goto (local.get $pfx) (local.get $peel) (local.get $tgt) (call $uc_sctx (local.get $R) (i32.const 0)) (local.get $next))
                  (local.set $n (i32.add (local.get $n) (i32.const 1)))
                  (br $iloop)))
              (local.set $dest
                (if (result i64) (call $uc_in_loopc (local.get $tgt) (call $uc_sctx (local.get $R) (i32.const 0)))
                  (then (call $uc_tl (local.get $pfx) (local.get $peel) (local.get $tgt) (call $uc_sctx (local.get $R) (i32.const 0))))
                  (else (call $uc_stub_get (i32.const 0) (local.get $tgt) (i32.const 0) (i32.const 0)
                                           (local.get $am) (local.get $amd) (local.get $ac) (local.get $acd)))))
              (if (i32.or (i32.eq (call $uc_kind (local.get $R)) (i32.const 16))
                          (i32.eq (call $uc_kind (local.get $R)) (i32.const 23)))
                (then (call $uc_o1 (i32.const 25) (local.get $dest))
                      (local.set $n (i32.add (local.get $n) (i32.const 1)))
                      (br $iloop)))
              (local.set $err (call $uc_cond (local.get $am) (local.get $m) (local.get $md) (local.get $c) (local.get $cd)
                                             (i32.load offset=20 (local.get $R)) (local.get $dest)))
              (if (local.get $err) (then (return (local.get $err))))
              (if (i32.eq (local.get $e3) (i32.const 3))
                (then (local.set $err (call $uc_rec (local.get $m) (local.get $md) (local.get $c) (local.get $cd)))
                      (if (local.get $err) (then (return (local.get $err))))))
              (if (call $uc_in_loopc (local.get $nx) (call $uc_ctx (local.get $R)))
                (then (call $uc_goto (local.get $pfx) (local.get $peel) (local.get $nx) (call $uc_ctx (local.get $R)) (local.get $next)))
                (else (local.set $err (call $uc_inline_stub (local.get $nx) (local.get $am) (local.get $amd) (local.get $ac) (local.get $acd)))
                      (if (local.get $err) (then (return (local.get $err))))))
              (local.set $n (i32.add (local.get $n) (i32.const 1)))
              (br $iloop)))
          ;; a stack access $uc_sp_block forwarded to an elided push's temp
          (global.set $uc_fwd_kind
            (select (i32.const 1)
                    (select (i32.const 2) (i32.const 0) (i32.and (i32.load offset=252 (local.get $R)) (i32.const 8)))
                    (i32.and (i32.load offset=252 (local.get $R)) (i32.const 4))))
          (if (global.get $uc_fwd_kind)
            (then (global.set $uc_fwd_a
                    (call $uc_pid (call $uc_loop_insn (i32.and (i32.load offset=248 (local.get $R)) (i32.const 0xFFFF)))))))
          ;; --uop-opt 0x1000 M1 (not under --aggressive-stack, whose elided
          ;; pushes are slots memory does not hold)
          (global.set $uc_m1_on
            (i32.and (i32.and (i32.ne (i32.and (global.get $uop_opt) (i32.const 0x1000)) (i32.const 0))
                              (i32.eqz (global.get $uc_aggr)))
                     (call $uc_m1_kind (local.get $R))))
          (local.set $err (call $uc_insn (local.get $R)))
          (if (global.get $uc_m1_on) (then (call $uc_m1_after (local.get $R))) (else (call $uc_m1_reset)))
          (global.set $uc_m1_on (i32.const 0))
          (global.set $uc_fwd_kind (i32.const 0))
          (if (local.get $err) (then (return (local.get $err))))
          (if (global.get $uc_err) (then (return (global.get $uc_err))))
          (if (local.get $last)
            (then
              (global.set $uc_sm (local.get $m)) (global.set $uc_smd (local.get $md))
              (global.set $uc_sc (local.get $c)) (global.set $uc_scd (local.get $cd))
              (call $uc_step (local.get $R))
              (if (local.get $rae)
                (then (local.set $err (call $uc_rec (global.get $uc_sm) (global.get $uc_smd) (global.get $uc_sc) (global.get $uc_scd)))
                      (if (local.get $err) (then (return (local.get $err))))
                      (call $uc_state_load (global.get $UC_MISC))))
              (local.set $t (call $uc_in_loopc (local.get $nx) (call $uc_ctx (local.get $R))))
              (if (i32.and (i32.ne (local.get $t) (i32.const 0)) (call $uc_flag (local.get $t) (i32.const 16)))
                (then
                  (local.set $err (call $uc_check (i32.const 1) (local.get $nx) (i32.const 0) (i32.const 0)))
                  (if (local.get $err) (then (return (local.get $err))))
                  (call $uc_o1 (i32.const 25) (call $uc_tl (local.get $pfx) (local.get $peel) (local.get $nx) (call $uc_ctx (local.get $R))))
                  (local.set $n (i32.add (local.get $n) (i32.const 1)))
                  (br $iloop)))
              (if (local.get $t)
                (then (call $uc_goto (local.get $pfx) (local.get $peel) (local.get $nx) (call $uc_ctx (local.get $R)) (local.get $next)))
                (else (local.set $err (call $uc_inline_stub (local.get $nx) (global.get $uc_sm) (global.get $uc_smd)
                                                            (global.get $uc_sc) (global.get $uc_scd)))
                      (if (local.get $err) (then (return (local.get $err))))))))
          (local.set $n (i32.add (local.get $n) (i32.const 1)))
          (br $iloop)))
        (local.set $k (i32.add (local.get $k) (i32.const 1)))
        (br $bloop)))
      (local.set $ci (i32.add (local.get $ci) (i32.const 1)))
      (br $cloop)))
    (global.set $uc_lat_tab (global.get $UC_LAT))
    (global.set $uc_c_guard (i32.const 0))
    (call $uc_flush_stubs))

  ;; A peeled copy's back edges enter the next copy (`peel` is its label
  ;; kind: the steady copy's 2, or C2's next iteration).
  (func $uc_lab (param $pfx i32) (param $peel i32) (param $t i32) (param $c i32) (result i32)
    (select (local.get $peel) (local.get $pfx)
            (i32.and (i32.ne (local.get $peel) (i32.const 0))
                     (i32.and (i32.eq (local.get $t) (global.get $uc_head)) (i32.eqz (local.get $c))))))
  ;; the label of t in context c in copy pfx (R2: the context in bits 40-55)
  (func $uc_tl (param $pfx i32) (param $peel i32) (param $t i32) (param $c i32) (result i64)
    (call $uc_aLc (call $uc_lab (local.get $pfx) (local.get $peel) (local.get $t) (local.get $c)) (local.get $t) (local.get $c)))
  (func $uc_aLc (param $kind i32) (param $v i32) (param $c i32) (result i64)
    (i64.or (call $uc_aL (local.get $kind) (local.get $v)) (i64.shl (i64.extend_i32_u (local.get $c)) (i64.const 40))))
  (func $uc_goto (param $pfx i32) (param $peel i32) (param $t i32) (param $c i32) (param $next i64)
    (local $l i64)
    (local.set $l (call $uc_tl (local.get $pfx) (local.get $peel) (local.get $t) (local.get $c)))
    (if (i64.ne (local.get $l) (local.get $next)) (then (call $uc_o1 (i32.const 62) (local.get $l)))))

  ;; ------------------------------------------------ mov-pair runs --
  ;; docs/uop-tier-design.md §21.4 (--no-uop-mcopy). Within one compiler
  ;; block, a run of k >= 2 pairs
  ;;     mov r, [S + ds + 4i]  ;  mov [D + dd + 4i], r        (i = 0..k-1)
  ;; with one r, one source address form S (base, index, scale) and one
  ;; destination form D, and r in neither, is lowered to LEA, LEA and one
  ;; 85 MCOPY: k dwords copied forward, element by element as the pairs do
  ;; (the engine's fast arm is a memory.copy only when the extents do not
  ;; overlap), and r left holding the last dword written -- the value the
  ;; last load read. Every member is a mov, so no flag, no other register
  ;; and no address register moves inside the run, and its deopt stub is the
  ;; first load's: a page the run cannot prove leaves before anything is
  ;; written and threaded code runs every pair. Members after the first may
  ;; not be seams, the run ends before the block's last instruction (that
  ;; one's exit handling stays with the ordinary path), and no member may be
  ;; an aggressive-stack forward. Caesar III's unrolled tile blit is rows of
  ;; exactly this (docs/re-notes/caesar3-demo.md).
  (global $uc_mcopy_on (mut i32) (i32.const 1))
  (global $uc_mcopy_runs (mut i32) (i32.const 0))
  (global $uc_mcopy_pairs (mut i32) (i32.const 0))
  (func (export "set_uop_mcopy") (param $on i32)
    (global.set $uc_mcopy_on (i32.ne (local.get $on) (i32.const 0))))
  ;; 0 runs lowered, 1 pairs they took (compile-time counts, cumulative)
  (func (export "uop_mcopy_cstat") (param $k i32) (result i32)
    (select (global.get $uc_mcopy_pairs) (global.get $uc_mcopy_runs) (local.get $k)))

  ;; Operands a and b are the same address form (base, index, scale).
  (func $uc_same_form (param $a i32) (param $b i32) (result i32)
    (i32.and (i32.and (i32.eq (i32.load offset=4 (local.get $a)) (i32.load offset=4 (local.get $b)))
                      (i32.eq (i32.load offset=8 (local.get $a)) (i32.load offset=8 (local.get $b))))
             (i32.eq (i32.load offset=12 (local.get $a)) (i32.load offset=12 (local.get $b)))))

  ;; R = mov r, [m32] and S = mov [m32], r, the same full register r, which
  ;; is in neither address; neither an aggressive-stack forward. Answers r
  ;; plus one, or 0.
  (func $uc_mcopy_pair (param $R i32) (param $S i32) (result i32)
    (local $L i32) (local $M i32) (local $r i32)
    (if (i32.or (i32.ne (call $uc_kind (local.get $R)) (i32.const 5))
                (i32.ne (call $uc_kind (local.get $S)) (i32.const 5)))
      (then (return (i32.const 0))))
    (if (i32.or (i32.ne (i32.load offset=252 (local.get $R)) (i32.const 0))
                (i32.ne (i32.load offset=252 (local.get $S)) (i32.const 0)))
      (then (return (i32.const 0))))
    (local.set $L (i32.add (local.get $R) (i32.const 80)))
    (local.set $M (i32.add (local.get $S) (i32.const 56)))
    (if (i32.eqz (i32.and (call $uc_ref_is_reg32 (i32.add (local.get $R) (i32.const 56)))
                          (call $uc_ref_is_reg32 (i32.add (local.get $S) (i32.const 80)))))
      (then (return (i32.const 0))))
    (if (i32.eqz (i32.and (call $uc_is_mem (local.get $L)) (call $uc_is_mem (local.get $M))))
      (then (return (i32.const 0))))
    (if (i32.or (i32.ne (i32.load offset=20 (local.get $L)) (i32.const 32))
                (i32.ne (i32.load offset=20 (local.get $M)) (i32.const 32)))
      (then (return (i32.const 0))))
    (local.set $r (i32.load offset=60 (local.get $R)))
    (if (i32.ne (local.get $r) (i32.load offset=84 (local.get $S))) (then (return (i32.const 0))))
    (if (i32.or (i32.or (i32.eq (local.get $r) (i32.load offset=4 (local.get $L)))
                        (i32.eq (local.get $r) (i32.load offset=8 (local.get $L))))
                (i32.or (i32.eq (local.get $r) (i32.load offset=4 (local.get $M)))
                        (i32.eq (local.get $r) (i32.load offset=8 (local.get $M)))))
      (then (return (i32.const 0))))
    (i32.add (local.get $r) (i32.const 1)))

  ;; At position n of block B: lower the run starting there and answer how
  ;; many instructions it took, or 0 (nothing emitted).
  (func $uc_try_mcopy (param $B i32) (param $n i32) (result i32)
    (local $cnt i32) (local $p0 i32) (local $R0 i32) (local $S0 i32) (local $r i32)
    (local $k i32) (local $R i32) (local $S i32) (local $ts i64) (local $td i64)
    (if (i32.eqz (global.get $uc_mcopy_on)) (then (return (i32.const 0))))
    (local.set $cnt (i32.load offset=8 (local.get $B)))
    ;; room for two pairs before the block's last instruction
    (if (i32.gt_u (i32.add (local.get $n) (i32.const 5)) (local.get $cnt)) (then (return (i32.const 0))))
    (local.set $p0 (i32.add (i32.load offset=4 (local.get $B)) (local.get $n)))
    (local.set $R0 (call $uc_loop_insn (local.get $p0)))
    (local.set $S0 (call $uc_loop_insn (i32.add (local.get $p0) (i32.const 1))))
    (local.set $r (call $uc_mcopy_pair (local.get $R0) (local.get $S0)))
    (if (i32.eqz (local.get $r)) (then (return (i32.const 0))))
    (if (call $uc_flag (local.get $S0) (i32.const 4)) (then (return (i32.const 0))))
    (local.set $k (i32.const 1))
    (block $d (loop $l
      ;; pair k sits at n+2k, n+2k+1; its store must not be the block's last
      (br_if $d (i32.ge_u (i32.add (i32.add (local.get $n) (i32.shl (local.get $k) (i32.const 1))) (i32.const 2))
                          (local.get $cnt)))
      (local.set $R (call $uc_loop_insn (i32.add (local.get $p0) (i32.shl (local.get $k) (i32.const 1)))))
      (local.set $S (call $uc_loop_insn (i32.add (i32.add (local.get $p0) (i32.shl (local.get $k) (i32.const 1))) (i32.const 1))))
      (br_if $d (i32.ne (call $uc_mcopy_pair (local.get $R) (local.get $S)) (local.get $r)))
      (br_if $d (i32.or (call $uc_flag (local.get $R) (i32.const 4)) (call $uc_flag (local.get $S) (i32.const 4))))
      (br_if $d (i32.eqz (i32.and (call $uc_same_form (i32.add (local.get $R) (i32.const 80)) (i32.add (local.get $R0) (i32.const 80)))
                                  (call $uc_same_form (i32.add (local.get $S) (i32.const 56)) (i32.add (local.get $S0) (i32.const 56))))))
      (br_if $d (i32.ne (i32.load offset=96 (local.get $R))
                        (i32.add (i32.load offset=96 (local.get $R0)) (i32.shl (local.get $k) (i32.const 2)))))
      (br_if $d (i32.ne (i32.load offset=72 (local.get $S))
                        (i32.add (i32.load offset=72 (local.get $S0)) (i32.shl (local.get $k) (i32.const 2)))))
      (local.set $k (i32.add (local.get $k) (i32.const 1)))
      (br $l)))
    (if (i32.lt_u (local.get $k) (i32.const 2)) (then (return (i32.const 0))))
    (local.set $ts (call $uc_scratch))
    (local.set $td (call $uc_scratch))
    (call $uc_o5 (i32.const 32) (local.get $ts)
      (call $uc_mbase (i32.add (local.get $R0) (i32.const 80))) (call $uc_midx (i32.add (local.get $R0) (i32.const 80)))
      (call $uc_aN (i32.load offset=92 (local.get $R0))) (call $uc_aN (i32.load offset=96 (local.get $R0))))
    (call $uc_o5 (i32.const 32) (local.get $td)
      (call $uc_mbase (i32.add (local.get $S0) (i32.const 56))) (call $uc_midx (i32.add (local.get $S0) (i32.const 56)))
      (call $uc_aN (i32.load offset=68 (local.get $S0))) (call $uc_aN (i32.load offset=72 (local.get $S0))))
    (call $uc_emit (i32.const 85) (i32.const 7)
      (local.get $td) (local.get $ts) (call $uc_aN (local.get $k))
      (call $uc_aR (i32.sub (local.get $r) (i32.const 1)))
      (call $uc_win (i32.add (local.get $S0) (i32.const 56)) (i32.const 1))
      (call $uc_win (i32.add (local.get $R0) (i32.const 80)) (i32.const 0))
      (call $uc_xstub))
    (global.set $uc_mcopy_runs (i32.add (global.get $uc_mcopy_runs) (i32.const 1)))
    (global.set $uc_mcopy_pairs (i32.add (global.get $uc_mcopy_pairs) (local.get $k)))
    (i32.shl (local.get $k) (i32.const 1)))

  ;; ------------------------------------------------ aggressive stack --
  ;; --aggressive-stack. A push whose slot the same block's pop takes back
  ;; (LIFO, the pop reading exactly the slot the push wrote) is lowered to a
  ;; MOV into temp (20, push address) and the pop to a MOV out of it; ESP
  ;; still moves by 4 each time, so every register stays exact. Between the
  ;; two, per access (docs/uop-tier-design.md, "aggressive stack tier"):
  ;;   * [esp+d] / [ebp+d] (EBP from a tracked `mov ebp, esp`) at a known
  ;;     offset: no overlap leaves the pair alone; an exact 32-bit read or a
  ;;     pure 32-bit write (mov) is forwarded to the temp; a partial overlap,
  ;;     a narrower access or a read-modify-write materializes the push;
  ;;   * any other address (not statically related to ESP) materializes
  ;;     every open push -- the runtime-guard alternative is not built;
  ;;   * ESP written other than by add/sub imm, a call or a ret: all open
  ;;     pushes materialize and the offsets start again.
  ;; An escaping `lea r, [esp+d]` needs no rule of its own: the only way the
  ;; slot is reached through r is a dereference of r, an unknown address.
  ;; Every stub that leaves before an instruction an elided pair spans spills
  ;; the temps back to their slots first ($uc_spill_at).
  ;;
  ;; Record fields: +248 bits 16-31 ESP offset before the instruction
  ;; (signed, from the block's entry), bits 0-15 the partner's loop position
  ;; (push: its pop, pop: its push, forwarded access: the push). +252:
  ;; 1 push elided, 2 pop elided, 4 access reads the temp, 8 access writes
  ;; it; on a push 0x10/0x20/0x40 an access to another slot / a forwarded
  ;; read / a forwarded write came between, 0x1000 materialized with the
  ;; reason in bits 8-11.
  ;; Open list: $UC_MISC + 0xF00, 8 bytes per entry (+0 push record, +4
  ;; slot offset), at most 32. Counters: $UC_MISC + 0xE80, 20 words, per
  ;; compile; $UC_MISC + 0xB00 cumulative (committed with the program).
  ;; Counter / reason numbers: 0 pushes seen 1 pairs matched 2 elided
  ;; 3 elided with nothing between (the conservative rule's pairs) 4 rescued
  ;; (some access between) 5 rescued past an access to another slot
  ;; 6 rescued by a forwarded read 7 rescued by a forwarded write
  ;; 8 forwarded reads 9 forwarded writes 10-16 matched but materialized:
  ;; 10+1 unknown address 10+2 [ebp] with EBP unknown 10+3 partial / narrow /
  ;; read-modify-write 10+4 ESP written 10+5 released (add esp) 10+6
  ;; call/ret 10+7 list full; 18 pops with no open push to match 19 spills.

  (func $uc_sp_cnt (param $i i32)
    (local $p i32)
    (local.set $p (i32.add (i32.add (global.get $UC_MISC) (i32.const 0xE80)) (i32.shl (local.get $i) (i32.const 2))))
    (i32.store (local.get $p) (i32.add (i32.load (local.get $p)) (i32.const 1))))

  ;; Materialize open entry e (reason r) unless it already is.
  (func $uc_sp_kill (param $e i32) (param $r i32)
    (local $P i32)
    (local.set $P (i32.load (local.get $e)))
    (if (i32.eqz (i32.and (i32.load offset=252 (local.get $P)) (i32.const 0x1000)))
      (then (i32.store offset=252 (local.get $P)
              (i32.or (i32.load offset=252 (local.get $P))
                      (i32.or (i32.const 0x1000) (i32.shl (local.get $r) (i32.const 8))))))))

  (func $uc_sp_kill_all (param $n i32) (param $r i32)
    (local $i i32)
    (block $d (loop $l
      (br_if $d (i32.ge_u (local.get $i) (local.get $n)))
      (call $uc_sp_kill (i32.add (i32.add (global.get $UC_MISC) (i32.const 0xF00)) (i32.shl (local.get $i) (i32.const 3)))
                        (local.get $r))
      (local.set $i (i32.add (local.get $i) (i32.const 1)))
      (br $l))))

  ;; Operand i of R touches the slot exactly: 1 a read, 2 a pure write, 0
  ;; neither (a read-modify-write, a narrower or a sign/zero-extending one).
  (func $uc_sp_role (param $R i32) (param $i i32) (result i32)
    (local $k i32)
    (local.set $k (call $uc_kind (local.get $R)))
    (if (i32.ne (i32.load offset=20 (i32.add (i32.add (local.get $R) (i32.const 56)) (i32.mul (local.get $i) (i32.const 24))))
                (i32.const 32))
      (then (return (i32.const 0))))
    (if (i32.eqz (local.get $i))
      (then
        (if (i32.eq (local.get $k) (i32.const 5)) (then (return (i32.const 2))))
        (return (i32.or (i32.eq (local.get $k) (i32.const 4))
                        (i32.and (i32.eq (local.get $k) (i32.const 1))
                                 (i32.eq (i32.load offset=12 (local.get $R)) (i32.const 7)))))))
    (i32.or (i32.or (i32.eq (local.get $k) (i32.const 1)) (i32.eq (local.get $k) (i32.const 5)))
            (i32.or (i32.eq (local.get $k) (i32.const 4))
                    (i32.or (i32.eq (local.get $k) (i32.const 14)) (i32.eq (local.get $k) (i32.const 20))))))

  ;; One block, pass 1 (which pushes are elided) or 2 (forwarding, which
  ;; needs pass 1's final verdicts, and the rescue census).
  (func $uc_sp_block (param $B i32) (param $pass i32)
    (local $pos i32) (local $end i32) (local $R i32) (local $k i32) (local $esp i32)
    (local $ebpk i32) (local $ebpr i32) (local $n i32) (local $OL i32) (local $e i32)
    (local $P i32) (local $i i32) (local $O i32) (local $off i32) (local $wb i32)
    (local $known i32) (local $s i32) (local $role i32) (local $j i32) (local $f i32)
    (local.set $OL (i32.add (global.get $UC_MISC) (i32.const 0xF00)))
    (local.set $pos (i32.load offset=4 (local.get $B)))
    (local.set $end (i32.add (local.get $pos) (i32.load offset=8 (local.get $B))))
    (block $d (loop $l
      (br_if $d (i32.ge_u (local.get $pos) (local.get $end)))
      (local.set $R (call $uc_loop_insn (local.get $pos)))
      (local.set $k (call $uc_kind (local.get $R)))
      (if (i32.eq (local.get $pass) (i32.const 1))
        (then (i32.store offset=248 (local.get $R)
                (i32.or (i32.shl (local.get $esp) (i32.const 16))
                        (i32.and (i32.load offset=248 (local.get $R)) (i32.const 0xFFFF))))))
      (block $next
        ;; push
        (if (i32.eq (local.get $k) (i32.const 21))
          (then
            (if (i32.eq (local.get $pass) (i32.const 1)) (then (call $uc_sp_cnt (i32.const 0))))
            (local.set $esp (i32.sub (local.get $esp) (i32.const 4)))
            (if (i32.ge_u (local.get $n) (i32.const 32))
              (then (call $uc_sp_kill_all (local.get $n) (i32.const 7))
                    (local.set $n (i32.const 0))))
            (local.set $e (i32.add (local.get $OL) (i32.shl (local.get $n) (i32.const 3))))
            (i32.store (local.get $e) (local.get $R))
            (i32.store offset=4 (local.get $e) (local.get $esp))
            (local.set $n (i32.add (local.get $n) (i32.const 1)))
            (br $next)))
        ;; pop: the top entry, when it is the slot popped
        (if (i32.eq (local.get $k) (i32.const 22))
          (then
            (local.set $e (i32.add (local.get $OL) (i32.shl (i32.sub (local.get $n) (i32.const 1)) (i32.const 3))))
            (if (i32.and (i32.ne (local.get $n) (i32.const 0))
                         (i32.eq (i32.load offset=4 (local.get $e)) (local.get $esp)))
              (then
                (local.set $P (i32.load (local.get $e)))
                (local.set $n (i32.sub (local.get $n) (i32.const 1)))
                (local.set $f (i32.load offset=252 (local.get $P)))
                (if (i32.eq (local.get $pass) (i32.const 1))
                  (then
                    (call $uc_sp_cnt (i32.const 1))
                    (if (i32.and (local.get $f) (i32.const 0x1000))
                      (then (call $uc_sp_cnt (i32.add (i32.const 10) (i32.and (i32.shr_u (local.get $f) (i32.const 8)) (i32.const 15)))))
                      (else
                        (i32.store offset=252 (local.get $P) (i32.or (local.get $f) (i32.const 1)))
                        (i32.store offset=248 (local.get $P)
                          (i32.or (i32.and (i32.load offset=248 (local.get $P)) (i32.const 0xFFFF0000)) (local.get $pos)))
                        (i32.store offset=252 (local.get $R) (i32.or (i32.load offset=252 (local.get $R)) (i32.const 2)))
                        (i32.store offset=248 (local.get $R)
                          (i32.or (i32.and (i32.load offset=248 (local.get $R)) (i32.const 0xFFFF0000))
                                  (i32.load offset=48 (local.get $P)))))))
                  (else
                    (if (i32.and (local.get $f) (i32.const 1))
                      (then
                        (call $uc_sp_cnt (i32.const 2))
                        (call $uc_sp_cnt (select (i32.const 4) (i32.const 3) (i32.and (local.get $f) (i32.const 0x70))))
                        (if (i32.and (local.get $f) (i32.const 0x10)) (then (call $uc_sp_cnt (i32.const 5))))
                        (if (i32.and (local.get $f) (i32.const 0x20)) (then (call $uc_sp_cnt (i32.const 6))))
                        (if (i32.and (local.get $f) (i32.const 0x40)) (then (call $uc_sp_cnt (i32.const 7)))))))))
              (else
                ;; nothing open there: a read of a slot below whatever is
                ;; open, or of the caller's frame
                (if (i32.eq (local.get $pass) (i32.const 1)) (then (call $uc_sp_cnt (i32.const 18))))
                (call $uc_sp_kill_all (local.get $n) (i32.const 3))))
            (local.set $esp (i32.add (local.get $esp) (i32.const 4)))
            (br $next)))
        (if (i32.or (i32.eq (local.get $k) (i32.const 23)) (i32.eq (local.get $k) (i32.const 24)))
          (then (call $uc_sp_kill_all (local.get $n) (i32.const 6))
                (local.set $n (i32.const 0))
                (br $next)))
        ;; pushad / popad: eight slots at once; not tracked, start over
        (if (i32.eq (local.get $k) (i32.const 31))
          (then (call $uc_sp_kill_all (local.get $n) (i32.const 4))
                (local.set $n (i32.const 0))
                (local.set $esp (i32.const 0))
                (local.set $ebpk (i32.const 0))
                (br $next)))
        ;; memory operands
        (if (i32.and (i32.ne (local.get $k) (i32.const 6)) (i32.ne (local.get $k) (i32.const 7)))
          (then
            (local.set $i (i32.const 0))
            (block $od (loop $ol
              (br_if $od (i32.ge_u (local.get $i) (i32.const 3)))
              (local.set $O (i32.add (i32.add (local.get $R) (i32.const 56)) (i32.mul (local.get $i) (i32.const 24))))
              (if (call $uc_is_mem (local.get $O))
                (then
                  (local.set $known (i32.const 0))
                  (if (i32.lt_s (i32.load offset=8 (local.get $O)) (i32.const 0))
                    (then
                      (if (i32.eq (i32.load offset=4 (local.get $O)) (i32.const 4))
                        (then (local.set $known (i32.const 1))
                              (local.set $off (i32.add (local.get $esp) (i32.load offset=16 (local.get $O))))))
                      (if (i32.and (i32.eq (i32.load offset=4 (local.get $O)) (i32.const 5)) (local.get $ebpk))
                        (then (local.set $known (i32.const 1))
                              (local.set $off (i32.add (local.get $ebpr) (i32.load offset=16 (local.get $O))))))))
                  (if (i32.eqz (local.get $known))
                    (then (call $uc_sp_kill_all (local.get $n)
                            (select (i32.const 2) (i32.const 1)
                                    (i32.and (i32.eq (i32.load offset=4 (local.get $O)) (i32.const 5))
                                             (i32.lt_s (i32.load offset=8 (local.get $O)) (i32.const 0))))))
                    (else
                      (local.set $wb (i32.shr_u (i32.load offset=20 (local.get $O)) (i32.const 3)))
                      (if (i32.eqz (local.get $wb)) (then (local.set $wb (i32.const 4))))
                      (local.set $role (call $uc_sp_role (local.get $R) (local.get $i)))
                      (local.set $j (i32.const 0))
                      (block $ed (loop $el
                        (br_if $ed (i32.ge_u (local.get $j) (local.get $n)))
                        (local.set $e (i32.add (local.get $OL) (i32.shl (local.get $j) (i32.const 3))))
                        (local.set $s (i32.load offset=4 (local.get $e)))
                        (local.set $P (i32.load (local.get $e)))
                        (if (i32.and (i32.lt_s (local.get $off) (i32.add (local.get $s) (i32.const 4)))
                                     (i32.lt_s (local.get $s) (i32.add (local.get $off) (local.get $wb))))
                          (then
                            (if (i32.and (i32.and (i32.eq (local.get $off) (local.get $s)) (i32.eq (local.get $wb) (i32.const 4)))
                                         (i32.ne (local.get $role) (i32.const 0)))
                              (then
                                (if (i32.and (i32.eq (local.get $pass) (i32.const 2))
                                             (i32.ne (i32.and (i32.load offset=252 (local.get $P)) (i32.const 1)) (i32.const 0)))
                                  (then
                                    (i32.store offset=252 (local.get $R)
                                      (i32.or (i32.load offset=252 (local.get $R))
                                              (select (i32.const 4) (i32.const 8) (i32.eq (local.get $role) (i32.const 1)))))
                                    (i32.store offset=248 (local.get $R)
                                      (i32.or (i32.and (i32.load offset=248 (local.get $R)) (i32.const 0xFFFF0000))
                                              (i32.load offset=48 (local.get $P))))
                                    (i32.store offset=252 (local.get $P)
                                      (i32.or (i32.load offset=252 (local.get $P))
                                              (select (i32.const 0x20) (i32.const 0x40) (i32.eq (local.get $role) (i32.const 1)))))
                                    (call $uc_sp_cnt (select (i32.const 8) (i32.const 9) (i32.eq (local.get $role) (i32.const 1)))))))
                              (else (call $uc_sp_kill (local.get $e) (i32.const 3)))))
                          (else
                            (if (i32.eq (local.get $pass) (i32.const 2))
                              (then (i32.store offset=252 (local.get $P)
                                      (i32.or (i32.load offset=252 (local.get $P)) (i32.const 0x10)))))))
                        (local.set $j (i32.add (local.get $j) (i32.const 1)))
                        (br $el)))))))
              (local.set $i (i32.add (local.get $i) (i32.const 1)))
              (br $ol)))))
        ;; ESP: add/sub esp, imm move the offset; anything else starts over
        (if (i32.and (call $uc_writes (local.get $R)) (i32.const 16))
          (then
            (if (i32.and (i32.and (i32.eq (local.get $k) (i32.const 1))
                                  (call $uc_ref_is_reg32 (i32.add (local.get $R) (i32.const 56))))
                         (i32.and (i32.eq (i32.load offset=80 (local.get $R)) (i32.const 3))
                                  (i32.or (i32.eqz (i32.load offset=12 (local.get $R)))
                                          (i32.eq (i32.load offset=12 (local.get $R)) (i32.const 5)))))
              (then
                (local.set $esp (select (i32.add (local.get $esp) (i32.load offset=96 (local.get $R)))
                                        (i32.sub (local.get $esp) (i32.load offset=96 (local.get $R)))
                                        (i32.eqz (i32.load offset=12 (local.get $R)))))
                ;; slots now below ESP are released: no pop can take them
                (block $rd (loop $rl
                  (br_if $rd (i32.eqz (local.get $n)))
                  (local.set $e (i32.add (local.get $OL) (i32.shl (i32.sub (local.get $n) (i32.const 1)) (i32.const 3))))
                  (br_if $rd (i32.ge_s (i32.load offset=4 (local.get $e)) (local.get $esp)))
                  (call $uc_sp_kill (local.get $e) (i32.const 5))
                  (local.set $n (i32.sub (local.get $n) (i32.const 1)))
                  (br $rl))))
              (else
                (call $uc_sp_kill_all (local.get $n) (i32.const 4))
                (local.set $n (i32.const 0))
                (local.set $esp (i32.const 0))
                (local.set $ebpk (i32.const 0)))))))
      ;; EBP: `mov ebp, esp` ties it to the offset; any other write unties it
      (if (i32.and (call $uc_writes (local.get $R)) (i32.const 32))
        (then
          (local.set $ebpk (i32.const 0))
          (if (i32.and (i32.and (i32.eq (local.get $k) (i32.const 5))
                                (call $uc_ref_is_reg32 (i32.add (local.get $R) (i32.const 56))))
                       (i32.and (i32.eq (i32.load offset=60 (local.get $R)) (i32.const 5))
                                (i32.and (call $uc_ref_is_reg32 (i32.add (local.get $R) (i32.const 80)))
                                         (i32.eq (i32.load offset=84 (local.get $R)) (i32.const 4)))))
            (then (local.set $ebpk (i32.const 1)) (local.set $ebpr (local.get $esp))))))
      ;; the offset has to fit the record's 16 bits
      (if (i32.gt_u (i32.add (local.get $esp) (i32.const 0x7000)) (i32.const 0xE000))
        (then (call $uc_sp_kill_all (local.get $n) (i32.const 4))
              (local.set $n (i32.const 0))
              (local.set $esp (i32.const 0))
              (local.set $ebpk (i32.const 0))))
      (local.set $pos (i32.add (local.get $pos) (i32.const 1)))
      (br $l))))

  (func $uc_sp_analyze
    (local $k i32) (local $R i32)
    (memory.fill (i32.add (global.get $UC_MISC) (i32.const 0xE80)) (i32.const 0) (i32.const 0x50))
    (block $d (loop $l
      (br_if $d (i32.ge_u (local.get $k) (global.get $uc_nloop)))
      (local.set $R (call $uc_loop_insn (local.get $k)))
      (i32.store offset=248 (local.get $R) (i32.const 0))
      (i32.store offset=252 (local.get $R) (i32.const 0))
      (local.set $k (i32.add (local.get $k) (i32.const 1)))
      (br $l)))
    (if (i32.or (i32.eqz (global.get $uc_aggr)) (i32.gt_u (global.get $uc_nctx) (i32.const 1))) (then (return)))
    (local.set $k (i32.const 0))
    (block $d1 (loop $l1
      (br_if $d1 (i32.ge_u (local.get $k) (global.get $uc_nblk)))
      (call $uc_sp_block (call $uc_blk (local.get $k)) (i32.const 1))
      (call $uc_sp_block (call $uc_blk (local.get $k)) (i32.const 2))
      (local.set $k (i32.add (local.get $k) (i32.const 1)))
      (br $l1))))

  ;; Before leaving to threaded code at in-loop instruction x: store every
  ;; elided push open across x (pushed before it, popped at or after it) to
  ;; its slot, addressed off the ESP register (exact at x).
  (func $uc_spill_at (param $x i32)
    (local $R i32) (local $B i32) (local $p i32) (local $pos i32) (local $ex i32) (local $P i32)
    (if (i32.or (i32.eqz (global.get $uc_aggr)) (i32.gt_u (global.get $uc_nctx) (i32.const 1))) (then (return)))
    (local.set $R (call $uc_in_loop (local.get $x)))
    (if (i32.eqz (local.get $R)) (then (return)))
    (local.set $pos (i32.load offset=48 (local.get $R)))
    (local.set $B (call $uc_blk (i32.load offset=44 (local.get $R))))
    (local.set $ex (i32.shr_s (i32.load offset=248 (local.get $R)) (i32.const 16)))
    (local.set $p (i32.load offset=4 (local.get $B)))
    (block $d (loop $l
      (br_if $d (i32.ge_u (local.get $p) (local.get $pos)))
      (local.set $P (call $uc_loop_insn (local.get $p)))
      (if (i32.and (i32.ne (i32.and (i32.load offset=252 (local.get $P)) (i32.const 1)) (i32.const 0))
                   (i32.ge_u (i32.and (i32.load offset=248 (local.get $P)) (i32.const 0xFFFF)) (local.get $pos)))
        (then
          (call $uc_o3 (i32.const 67) (call $uc_aT (i32.const 20) (i32.load (local.get $P))) (call $uc_aR (i32.const 4))
            (call $uc_aN (i32.sub (i32.sub (i32.shr_s (i32.load offset=248 (local.get $P)) (i32.const 16)) (i32.const 4))
                                  (local.get $ex))))
          (call $uc_sp_cnt (i32.const 19))))
      (local.set $p (i32.add (local.get $p) (i32.const 1)))
      (br $l))))

  ;; ------------------------------------------------------------- lower --
  (func $uc_lower (result i32)
    (local $err i32) (local $k i32) (local $F0 i32) (local $F1 i32) (local $F2 i32)
    (local $round i32) (local $before i32) (local $cp i32)
    (call $uc_build_blocks)
    (if (global.get $uc_err) (then (return (global.get $uc_err))))
    (local.set $err (call $uc_block_ends))
    (if (local.get $err) (then (return (local.get $err))))
    (call $uc_liveness)
    (call $uc_mark_palette_edges)
    (call $uc_lat_run)
    (local.set $F0 (call $uc_flow_slot (i32.const 0)))
    (local.set $F1 (call $uc_flow_slot (i32.const 1)))
    (local.set $F2 (call $uc_flow_slot (i32.const 2)))
    (call $uc_sp_analyze)
    (if (i32.eqz (call $uc_flow (local.get $F0) (global.get $UC_MISC) (i32.const 1) (i32.const 1)))
      (then (return (i32.const 8))))
    (local.set $cp (i32.add (global.get $UC_MISC) (i32.const 0xD00)))
    (global.set $uc_ncopies (i32.const 1))
    (i32.store (local.get $cp) (i32.const 2))
    (i32.store offset=4 (local.get $cp) (local.get $F0))
    (i32.store offset=8 (local.get $cp) (i32.const 0))
    (i32.store offset=12 (local.get $cp) (i32.const 0))
    ;; C2 (0x400): iteration copies keeping the seed F1 dropped at the head
    (if (global.get $uc_c2_want)
      (then
        (if (i32.eqz (call $uc_c2_chain))
          (then (global.set $uc_ncopies (i32.const 1))
                (i32.store (local.get $cp) (i32.const 2))
                (i32.store offset=4 (local.get $cp) (local.get $F0))
                (i32.store offset=8 (local.get $cp) (i32.const 0))
                (i32.store offset=12 (local.get $cp) (i32.const 0))))))
    ;; PEELING. The head merges the entry flags (the globals) with whatever
    ;; the latch produced, so the single-copy form must record the latch's
    ;; flags every iteration just to agree with the entry. Emit the first
    ;; iteration as its own copy entered with the globals, whose back edges
    ;; land in a second copy whose head only ever sees the latch producers.
    (if (i32.and (i32.eqz (global.get $uc_c2_used)) (i32.ne (call $uc_head_pred_rec (local.get $F0)) (i32.const 0)))
      (then
        (if (call $uc_flow (local.get $F1) (global.get $UC_MISC) (i32.const 1) (i32.const 0))
          (then
            (if (call $uc_flow (local.get $F2) (i32.add (local.get $F1) (i32.const 0x7800))
                               (i32.load (i32.add (local.get $F1) (i32.const 0x9FFC))) (i32.const 1))
              (then
                (if (i32.eqz (call $uc_head_pred_rec (local.get $F2)))
                  (then
                    (global.set $uc_ncopies (i32.const 2))
                    (i32.store (local.get $cp) (i32.const 1))
                    (i32.store offset=4 (local.get $cp) (local.get $F1))
                    (i32.store offset=8 (local.get $cp) (i32.const 2))
                    (i32.store offset=16 (local.get $cp) (i32.const 2))
                    (i32.store offset=20 (local.get $cp) (local.get $F2))
                    (i32.store offset=24 (local.get $cp) (i32.const 0))
                    (i32.store offset=28 (local.get $cp) (i32.const 0))))))))))
    (local.set $k (i32.const 0))
    (block $d (loop $l
      (br_if $d (i32.ge_u (local.get $k) (global.get $uc_nloop)))
      (call $uc_recipe (call $uc_loop_insn (local.get $k)))
      (local.set $k (i32.add (local.get $k) (i32.const 1)))
      (br $l)))
    ;; emission, iterated until the demanded snapshots stop growing
    (call $uc_hm_clear (global.get $UC_HM_DEM))
    (block $rd (loop $rl
      (local.set $before (i32.load offset=8 (global.get $UC_HM_DEM)))
      (global.set $uc_nitems (i32.const 0))
      (global.set $uc_nops (i32.const 0))
      (global.set $uc_nscr (i32.const 0))
      (global.set $uc_nstubs (i32.const 0))
      (global.set $uc_nwin (i32.const 0))
      (call $uc_hm_clear (global.get $UC_HM_WIN))
      (call $uc_hm_clear (global.get $UC_HM_STUB))
      (call $uc_hm_clear (global.get $UC_HM_TEMP))
      ;; spills are counted by the round that is kept
      (i32.store offset=76 (i32.add (global.get $UC_MISC) (i32.const 0xE80)) (i32.const 0))
      (local.set $err (call $uc_emit_program))
      (if (i32.eqz (local.get $err)) (then (local.set $err (global.get $uc_err))))
      (if (local.get $err) (then (return (local.get $err))))
      (br_if $rd (i32.eq (i32.load offset=8 (global.get $UC_HM_DEM)) (local.get $before)))
      (if (i32.eq (local.get $round) (i32.const 5)) (then (return (i32.const 9))))
      (local.set $round (i32.add (local.get $round) (i32.const 1)))
      (br $rl)))
    (i32.const 0))

  ;; ----------------------------------------------------------- encoding --
  ;; Pass 1 places the labels (relative) and counts op words; pass 2 numbers
  ;; the constant pool and the temps in first-use order and checks every label
  ;; exists. After it the size is known, so pass 3 writes in place.

  ;; --uop-opt2 0x1 CHKF (uop-tier-design section 52): a 58 CHK x item
  ;; followed at once by a charged branch item (no label between, so
  ;; nothing enters between them) becomes one 07d op 152-160 with the
  ;; branch's arguments and then x. The pair ran CHK's test and then the
  ;; branch; the fused op runs the same test and the same branch, so every
  ;; exit, stub and batch end is the one the pair had. Run once, after the
  ;; last item is emitted; the stream is compacted in place.
  ;; CHK x; R; branch, R a flag record that defines every flag (28 REC of an
  ;; add, sub or logic op, 144 RECSUB, 145 RECADD, 146 RECAND), becomes R
  ;; and the fused branch. R only writes the flag globals from registers the
  ;; check does not touch, and x's stub was built from the flag state before
  ;; R, which it materializes over whatever R wrote; so the exit leaves the
  ;; flags the pair left. (Not 56 RECF: its CF is the one the globals held.)
  ;; --uop-opt2 0x4 COARSE (opt-in): a pair whose branch target is a label
  ;; placed later in the stream (a forward branch) keeps only the branch.
  (global $uc_n_chkf (mut i32) (i32.const 0))
  (global $uc_n_coarse (mut i32) (i32.const 0))
  (global $uc_n_chkrec (mut i32) (i32.const 0))
  ;; --uop-opt2 0x2 SEAMS: are the pending CALL/RET seams 79 PPUSH / 80 PPOP
  ;; emitted? Without the bit always (they are stepped over at run time
  ;; while unarmed, --uop-opt 0x004). With it only while the Drakan observer
  ;; ($dao_status) or the pending-context proof ($pending_armed) is armed at
  ;; compile time; both arms drop every program of the instance first
  ;; ($uop_observer_armed), so no seamless program outlives an arming.
  ;; ($pending_push / $pending_pop do nothing while both are 0.)
  (func $uc_seams (result i32)
    (i32.or (i32.eqz (i32.and (global.get $uop_opt2) (i32.const 2)))
            (i32.ne (i32.or (global.get $dao_status) (global.get $pending_armed)) (i32.const 0))))
  (func $uc_chk_fused_op (param $op i32) (result i32)
    (if (i32.eq (local.get $op) (i32.const 25)) (then (return (i32.const 152))))
    (if (i32.eq (local.get $op) (i32.const 21)) (then (return (i32.const 153))))
    (if (i32.eq (local.get $op) (i32.const 22)) (then (return (i32.const 154))))
    (if (i32.eq (local.get $op) (i32.const 23)) (then (return (i32.const 155))))
    (if (i32.eq (local.get $op) (i32.const 24)) (then (return (i32.const 156))))
    (if (i32.eq (local.get $op) (i32.const 30)) (then (return (i32.const 157))))
    (if (i32.eq (local.get $op) (i32.const 51)) (then (return (i32.const 158))))
    (if (i32.eq (local.get $op) (i32.const 52)) (then (return (i32.const 159))))
    (if (i32.eq (local.get $op) (i32.const 53)) (then (return (i32.const 160))))
    (i32.const 0))
  (func $uc_chk_rec_full (param $p i32) (result i32)
    (local $op i32)
    (local.set $op (i32.load (local.get $p)))
    (if (i32.and (i32.ge_u (local.get $op) (i32.const 144)) (i32.le_u (local.get $op) (i32.const 146)))
      (then (return (i32.const 1))))
    (if (i32.ne (local.get $op) (i32.const 28)) (then (return (i32.const 0))))
    ;; REC's first argument is the flag op: 1 add, 2 sub, 3 logic
    (local.set $op (i32.wrap_i64 (i64.load offset=8 (local.get $p))))
    (i32.and (i32.ge_u (local.get $op) (i32.const 1)) (i32.le_u (local.get $op) (i32.const 3))))
  ;; --uop-opt2 0x8 CHKH: an op that only computes its first argument, a
  ;; temp, from registers, temps and constants: no memory, no flags, no
  ;; exit. 1-12 MOVI..SARI, 20 MERGE8L, 32 LEA, 41-50 ORI..MERGE8H,
  ;; 54 SLTU, 60 EXTH, 61 SLT.
  (func $uc_chk_pure (param $p i32) (result i32)
    (local $op i32)
    (local.set $op (i32.load (local.get $p)))
    (if (i32.eqz (i32.or
          (i32.or (i32.lt_u (i32.sub (local.get $op) (i32.const 1)) (i32.const 12))
                  (i32.lt_u (i32.sub (local.get $op) (i32.const 41)) (i32.const 10)))
          (i32.or (i32.or (i32.eq (local.get $op) (i32.const 20)) (i32.eq (local.get $op) (i32.const 32)))
                  (i32.or (i32.eq (local.get $op) (i32.const 54))
                          (i32.lt_u (i32.sub (local.get $op) (i32.const 60)) (i32.const 2))))))
      (then (return (i32.const 0))))
    (i32.and (i32.ne (i32.load offset=4 (local.get $p)) (i32.const 0))
             (i32.eq (call $uc_atype (i64.load offset=8 (local.get $p))) (i32.const 3))))
  ;; Does stub x (its label at item offset $at, past the compaction point)
  ;; name temp $t anywhere before the next stub's label? The stubs are
  ;; flushed last, each one label then straight-line code, so this is every
  ;; item the stub runs (and possibly a few after it: only more refusals).
  (func $uc_stub_reads (param $at i32) (param $t i64) (result i32)
    (local $p i32) (local $end i32) (local $j i32) (local $n i32) (local $a i64)
    (local.set $end (i32.add (global.get $UC_ITEMS) (global.get $uc_nitems)))
    (local.set $p (i32.add (global.get $UC_ITEMS) (local.get $at)))
    (local.set $p (i32.add (local.get $p) (call $uc_item_len (local.get $at))))
    (block $d (loop $l
      (br_if $d (i32.ge_u (local.get $p) (local.get $end)))
      (local.set $n (i32.load offset=4 (local.get $p)))
      (if (i32.lt_s (i32.load (local.get $p)) (i32.const 0))
        (then
          ;; the next stub's label ends this one
          (br_if $d (i32.eq (i32.wrap_i64 (i64.shr_u (i64.load offset=8 (local.get $p)) (i64.const 32)))
                            (i32.const 0x05000005))))
        (else
          (local.set $j (i32.const 0))
          (block $ad (loop $al
            (br_if $ad (i32.ge_u (local.get $j) (local.get $n)))
            (if (i64.eq (i64.load offset=8 (i32.add (local.get $p) (i32.shl (local.get $j) (i32.const 3))))
                        (local.get $t))
              (then (return (i32.const 1))))
            (local.set $j (i32.add (local.get $j) (i32.const 1)))
            (br $al)))))
      (local.set $p (i32.add (local.get $p) (i32.add (i32.const 8) (i32.shl (local.get $n) (i32.const 3)))))
      (br $l)))
    (i32.const 0))
  (global $uc_n_chkh (mut i32) (i32.const 0))
  ;; hoists the stub-read scan refused (test-uop-opt's stub-read fixture)
  (global $uc_n_chkh_ref (mut i32) (i32.const 0))
  (func $uc_chk_fuse
    (local $r i32) (local $w i32) (local $end i32) (local $len i32) (local $nx i32)
    (local $f i32) (local $n i32) (local $x i64) (local $coarse i32) (local $fwd i32)
    (local $rl i32) (local $b i32) (local $hoist i32) (local $q i32) (local $k i32)
    (local $at i32) (local $prev i32)
    (if (i32.eqz (i32.and (global.get $uop_opt2) (i32.const 1))) (then (return)))
    (local.set $coarse (i32.ne (i32.and (global.get $uop_opt2) (i32.const 4)) (i32.const 0)))
    (local.set $hoist (i32.ne (i32.and (global.get $uop_opt2) (i32.const 8)) (i32.const 0)))
    (local.set $end (i32.add (global.get $UC_ITEMS) (global.get $uc_nitems)))
    (local.set $prev (i32.const -1))
    ;; COARSE, CHKH: every label's item offset (UC_HM_LABEL; prepare clears it)
    (if (i32.or (local.get $coarse) (local.get $hoist))
      (then
        (call $uc_hm_clear (global.get $UC_HM_LABEL))
        (local.set $r (global.get $UC_ITEMS))
        (block $ld (loop $ll
          (br_if $ld (i32.ge_u (local.get $r) (local.get $end)))
          (if (i32.lt_s (i32.load (local.get $r)) (i32.const 0))
            (then (call $uc_hm_put (global.get $UC_HM_LABEL) (i64.load offset=8 (local.get $r))
                                   (i32.sub (local.get $r) (global.get $UC_ITEMS)))))
          (local.set $r (i32.add (local.get $r) (call $uc_item_len (i32.sub (local.get $r) (global.get $UC_ITEMS)))))
          (br $ll)))))
    (local.set $r (global.get $UC_ITEMS))
    (local.set $w (global.get $UC_ITEMS))
    (block $d (loop $l
      (br_if $d (i32.ge_u (local.get $r) (local.get $end)))
      (local.set $len (call $uc_item_len (i32.sub (local.get $r) (global.get $UC_ITEMS))))
      (local.set $nx (i32.add (local.get $r) (local.get $len)))
      (if (i32.and (i32.and (i32.eq (i32.load (local.get $r)) (i32.const 58))
                            (i32.eq (i32.load offset=4 (local.get $r)) (i32.const 1)))
                   (i32.lt_u (local.get $nx) (local.get $end)))
        (then
          (local.set $b (local.get $nx))
          (local.set $rl (i32.const 0))
          (local.set $f (call $uc_chk_fused_op (i32.load (local.get $nx))))
          ;; CHKH: CHK x; up to 3 pure ops into temps x's stub never names;
          ;; [record]; branch -- the pure ops go first. Run early, they only
          ;; write temps the exit does not read. Not after 143 XSWSAHF: 07d's
          ;; X87CB runs 143, CHK, ANDI, BNEZ/BEQZ as one in that order.
          (if (i32.and (i32.and (i32.eqz (local.get $f)) (local.get $hoist))
                       (i32.ne (local.get $prev) (i32.const 143)))
            (then
              (local.set $at (call $uc_hm_get (global.get $UC_HM_LABEL) (i64.load offset=8 (local.get $r))))
              (local.set $q (local.get $nx))
              (local.set $k (i32.const 0))
              (block $hd (loop $hl
                (br_if $hd (i32.or (i32.ge_u (local.get $k) (i32.const 3))
                                   (i32.ge_u (local.get $q) (local.get $end))))
                (br_if $hd (i32.eqz (call $uc_chk_pure (local.get $q))))
                ;; the stub must lie ahead, untouched by the compaction
                (br_if $hd (i32.le_s (local.get $at) (i32.sub (local.get $r) (global.get $UC_ITEMS))))
                (if (call $uc_stub_reads (local.get $at) (i64.load offset=8 (local.get $q)))
                  (then (global.set $uc_n_chkh_ref (i32.add (global.get $uc_n_chkh_ref) (i32.const 1)))
                        (br $hd)))
                (local.set $q (i32.add (local.get $q) (call $uc_item_len (i32.sub (local.get $q) (global.get $UC_ITEMS)))))
                (local.set $k (i32.add (local.get $k) (i32.const 1)))
                (br $hl)))
              (if (i32.and (i32.ne (local.get $k) (i32.const 0)) (i32.lt_u (local.get $q) (local.get $end)))
                (then
                  (local.set $f (call $uc_chk_fused_op (i32.load (local.get $q))))
                  (if (i32.and (i32.eqz (local.get $f)) (call $uc_chk_rec_full (local.get $q)))
                    (then
                      (local.set $b (i32.add (local.get $q) (call $uc_item_len (i32.sub (local.get $q) (global.get $UC_ITEMS)))))
                      (if (i32.lt_u (local.get $b) (local.get $end))
                        (then (local.set $f (call $uc_chk_fused_op (i32.load (local.get $b)))))))
                    (else (local.set $b (local.get $q))))
                  (if (local.get $f)
                    (then
                      (local.set $rl (i32.sub (local.get $b) (local.get $nx)))
                      (global.set $uc_n_chkh (i32.add (global.get $uc_n_chkh) (i32.const 1)))))))))
          ;; CHK; full record; branch: the record goes first
          (if (i32.and (i32.eqz (local.get $f)) (call $uc_chk_rec_full (local.get $nx)))
            (then
              (local.set $rl (call $uc_item_len (i32.sub (local.get $nx) (global.get $UC_ITEMS))))
              (local.set $b (i32.add (local.get $nx) (local.get $rl)))
              (if (i32.lt_u (local.get $b) (local.get $end))
                (then (local.set $f (call $uc_chk_fused_op (i32.load (local.get $b))))))))
          (if (local.get $f)
            (then
              (local.set $x (i64.load offset=8 (local.get $r)))
              (if (local.get $rl)
                (then
                  (memory.copy (local.get $w) (local.get $nx) (local.get $rl))
                  (local.set $w (i32.add (local.get $w) (local.get $rl)))
                  (global.set $uc_n_chkrec (i32.add (global.get $uc_n_chkrec) (i32.const 1)))
                  (local.set $nx (local.get $b))))
              (local.set $n (i32.load offset=4 (local.get $nx)))
              (local.set $r (i32.add (local.get $nx) (i32.add (i32.const 8) (i32.shl (local.get $n) (i32.const 3)))))
              ;; the branch's target is its last argument
              (local.set $fwd (i32.const 0))
              (if (local.get $coarse)
                (then (local.set $fwd
                  (i32.gt_s (call $uc_hm_get (global.get $UC_HM_LABEL)
                                  (i64.load (i32.add (local.get $nx) (i32.shl (local.get $n) (i32.const 3)))))
                            (i32.sub (local.get $r) (global.get $UC_ITEMS))))))
              (memory.copy (i32.add (local.get $w) (i32.const 8)) (i32.add (local.get $nx) (i32.const 8))
                           (i32.shl (local.get $n) (i32.const 3)))
              (if (local.get $fwd)
                (then
                  (i32.store (local.get $w) (i32.load (local.get $nx)))
                  (i32.store offset=4 (local.get $w) (local.get $n))
                  (global.set $uc_n_coarse (i32.add (global.get $uc_n_coarse) (i32.const 1))))
                (else
                  (i64.store offset=8 (i32.add (local.get $w) (i32.shl (local.get $n) (i32.const 3))) (local.get $x))
                  (i32.store (local.get $w) (local.get $f))
                  (local.set $n (i32.add (local.get $n) (i32.const 1)))
                  (i32.store offset=4 (local.get $w) (local.get $n))
                  (global.set $uc_n_chkf (i32.add (global.get $uc_n_chkf) (i32.const 1)))))
              (global.set $uc_nops (i32.sub (global.get $uc_nops) (i32.const 1)))
              (local.set $w (i32.add (local.get $w) (i32.add (i32.const 8) (i32.shl (local.get $n) (i32.const 3)))))
              (local.set $prev (i32.const 0))
              (br $l)))))
      (local.set $prev (i32.load (local.get $r)))
      (if (i32.ne (local.get $w) (local.get $r))
        (then (memory.copy (local.get $w) (local.get $r) (local.get $len))))
      (local.set $w (i32.add (local.get $w) (local.get $len)))
      (local.set $r (local.get $nx))
      (br $l)))
    (global.set $uc_nitems (i32.sub (local.get $w) (global.get $UC_ITEMS))))

  (func $uc_encode_prepare (result i32)
    (local $p i32) (local $end i32) (local $n i32) (local $j i32) (local $a i64) (local $ty i32)
    (local $v i32)
    (call $uc_chk_fuse)
    (if (i32.gt_u (global.get $uc_nwin) (global.get $UC_MAX_WIN)) (then (return (i32.const 20))))
    (call $uc_hm_clear (global.get $UC_HM_LABEL))
    (local.set $p (global.get $UC_ITEMS))
    (local.set $end (i32.add (global.get $UC_ITEMS) (global.get $uc_nitems)))
    (block $d (loop $l
      (br_if $d (i32.ge_u (local.get $p) (local.get $end)))
      (if (i32.lt_s (i32.load (local.get $p)) (i32.const 0))
        (then (call $uc_hm_put (global.get $UC_HM_LABEL) (i64.load offset=8 (local.get $p)) (i32.shl (local.get $n) (i32.const 2))))
        (else (local.set $n (i32.add (local.get $n) (i32.add (i32.const 1) (i32.load offset=4 (local.get $p)))))))
      (local.set $p (i32.add (local.get $p) (i32.add (i32.const 8) (i32.shl (i32.load offset=4 (local.get $p)) (i32.const 3)))))
      (br $l)))
    (global.set $uc_enc_n (local.get $n))
    (call $uc_hm_clear (global.get $UC_HM_CONST))
    (global.set $uc_nconst (i32.const 0))
    (local.set $p (global.get $UC_ITEMS))
    (block $d2 (loop $l2
      (br_if $d2 (i32.ge_u (local.get $p) (local.get $end)))
      (if (i32.ge_s (i32.load (local.get $p)) (i32.const 0))
        (then
          (local.set $j (i32.const 0))
          (block $ad (loop $al
            (br_if $ad (i32.ge_u (local.get $j) (i32.load offset=4 (local.get $p))))
            (local.set $a (i64.load offset=8 (i32.add (local.get $p) (i32.shl (local.get $j) (i32.const 3)))))
            (local.set $ty (call $uc_atype (local.get $a)))
            (if (i32.eq (local.get $ty) (i32.const 4))
              (then
                (local.set $v (i32.wrap_i64 (local.get $a)))
                (if (i32.lt_s (call $uc_hm_get (global.get $UC_HM_CONST) (i64.extend_i32_u (local.get $v))) (i32.const 0))
                  (then
                    (if (i32.ge_u (global.get $uc_nconst) (i32.const 4096)) (then (return (i32.const 26))))
                    (call $uc_hm_put (global.get $UC_HM_CONST) (i64.extend_i32_u (local.get $v)) (global.get $uc_nconst))
                    (i32.store (i32.add (global.get $UC_CONST) (i32.shl (global.get $uc_nconst) (i32.const 2))) (local.get $v))
                    (global.set $uc_nconst (i32.add (global.get $uc_nconst) (i32.const 1)))))))
            (if (i32.eq (local.get $ty) (i32.const 3))
              (then
                (if (i32.lt_s (call $uc_hm_get (global.get $UC_HM_TEMP) (local.get $a)) (i32.const 0))
                  (then
                    (call $uc_hm_put (global.get $UC_HM_TEMP) (local.get $a) (i32.load offset=8 (global.get $UC_HM_TEMP)))))))
            (if (i32.eq (local.get $ty) (i32.const 5))
              (then (if (i32.lt_s (call $uc_hm_get (global.get $UC_HM_LABEL) (local.get $a)) (i32.const 0))
                      (then (return (i32.const 21))))))
            (local.set $j (i32.add (local.get $j) (i32.const 1)))
            (br $al)))))
      (local.set $p (i32.add (local.get $p) (i32.add (i32.const 8) (i32.shl (i32.load offset=4 (local.get $p)) (i32.const 3)))))
      (br $l2)))
    (if (global.get $uc_err) (then (return (global.get $uc_err))))
    (if (i32.gt_u (i32.load offset=8 (global.get $UC_HM_TEMP)) (global.get $UC_MAX_TEMPS)) (then (return (i32.const 23))))
    (i32.const 0))

  ;; Words the program takes (after $uc_encode_prepare).
  (func $uc_encode_words (result i32)
    (i32.add (global.get $uc_enc_n) (global.get $uc_nconst)))

  (func $uc_is_store (param $op i32) (result i32)
    (i32.or (i32.or (i32.lt_u (i32.sub (local.get $op) (i32.const 17)) (i32.const 3))
                    (i32.lt_u (i32.sub (local.get $op) (i32.const 38)) (i32.const 3)))
            (i32.or (i32.or (i32.or (i32.eq (local.get $op) (i32.const 73)) (i32.or (i32.eq (local.get $op) (i32.const 114)) (i32.eq (local.get $op) (i32.const 117))))
                            (i32.eq (local.get $op) (i32.const 89)))
                    ;; native x87 stores: 94-97 FST/FIST m32/m64, 101 FNSTCW
                    (i32.or (i32.or (i32.lt_u (i32.sub (local.get $op) (i32.const 94)) (i32.const 4))
                                    (i32.eq (local.get $op) (i32.const 101)))
                            ;; 110 SSEMS; native SSE stores 135 137 139
                            (i32.or (i32.eq (local.get $op) (i32.const 110))
                                    (i32.and (i32.lt_u (i32.sub (local.get $op) (i32.const 135)) (i32.const 5))
                                             (i32.ne (i32.and (local.get $op) (i32.const 1)) (i32.const 0))))))))

  (func $uc_encode_write (param $code i32)
    (local $p i32) (local $end i32) (local $o i32) (local $j i32) (local $a i64) (local $ty i32)
    (local $v i32) (local $cb i32) (local $tb i32) (local $wb i32)
    (local.set $cb (i32.add (local.get $code) (i32.shl (global.get $uc_enc_n) (i32.const 2))))
    (local.set $tb (i32.add (global.get $uop_arena) (global.get $uop_temps_off)))
    (local.set $wb (global.get $uc_wb))
    (local.set $o (local.get $code))
    (local.set $p (global.get $UC_ITEMS))
    (local.set $end (i32.add (global.get $UC_ITEMS) (global.get $uc_nitems)))
    (block $d (loop $l
      (br_if $d (i32.ge_u (local.get $p) (local.get $end)))
      (if (i32.ge_s (i32.load (local.get $p)) (i32.const 0))
        (then
          (i32.store (local.get $o) (i32.load (local.get $p)))
          (local.set $o (i32.add (local.get $o) (i32.const 4)))
          (local.set $j (i32.const 0))
          (block $ad (loop $al
            (br_if $ad (i32.ge_u (local.get $j) (i32.load offset=4 (local.get $p))))
            (local.set $a (i64.load offset=8 (i32.add (local.get $p) (i32.shl (local.get $j) (i32.const 3)))))
            (local.set $ty (call $uc_atype (local.get $a)))
            (local.set $v (i32.wrap_i64 (local.get $a)))
            (if (i32.eq (local.get $ty) (i32.const 2))
              (then (local.set $v (i32.add (global.get $reg_base) (i32.shl (local.get $v) (i32.const 2))))))
            (if (i32.eq (local.get $ty) (i32.const 7))
              (then (local.set $v (i32.add (global.get $mmx_base) (i32.shl (local.get $v) (i32.const 3))))))
            (if (i32.eq (local.get $ty) (i32.const 3))
              (then (local.set $v (i32.add (local.get $tb)
                                           (i32.shl (call $uc_hm_get (global.get $UC_HM_TEMP) (local.get $a)) (i32.const 2))))))
            (if (i32.eq (local.get $ty) (i32.const 4))
              (then (local.set $v (i32.add (local.get $cb)
                                           (i32.shl (call $uc_hm_get (global.get $UC_HM_CONST) (i64.extend_i32_u (local.get $v)))
                                                    (i32.const 2))))))
            (if (i32.eq (local.get $ty) (i32.const 5))
              (then (local.set $v (i32.add (local.get $code) (call $uc_hm_get (global.get $UC_HM_LABEL) (local.get $a))))))
            (if (i32.eq (local.get $ty) (i32.const 6))
              (then (local.set $v (i32.add (local.get $wb) (i32.shl (local.get $v) (i32.const 4))))
                    ;; A store's window is a written window: re-guarding it
                    ;; refuses a page that holds decoded code, so the store
                    ;; exits to threaded code, which invalidates what it hits.
                    ;; ($uc_win keys loads and stores apart: never both.)
                    ;; COPY / FILL / MCOPY (82 / 83 / 85): arg 4 is their
                    ;; store window, and it was proved read-only before.
                    (if (i32.or (call $uc_is_store (i32.load (local.get $p)))
                                (i32.and (i32.eq (local.get $j) (i32.const 4))
                                         (i32.or (i32.eq (i32.load (local.get $p)) (i32.const 85))
                                                 (i32.lt_u (i32.sub (i32.load (local.get $p)) (i32.const 82)) (i32.const 2)))))
                      (then (i32.store offset=12 (local.get $v) (i32.const 1))))))
            (i32.store (local.get $o) (local.get $v))
            (local.set $o (i32.add (local.get $o) (i32.const 4)))
            (local.set $j (i32.add (local.get $j) (i32.const 1)))
            (br $al)))))
      (local.set $p (i32.add (local.get $p) (i32.add (i32.const 8) (i32.shl (i32.load offset=4 (local.get $p)) (i32.const 3)))))
      (br $l)))
    (memory.copy (local.get $o) (global.get $UC_CONST) (i32.shl (global.get $uc_nconst) (i32.const 2))))

  ;; ------------------------------------------------------------ compile --

  ;; One compile attempt at the current $uc_span with $mode as $uc_nocall
  ;; (which calls are the region's edge): 0, or a decline reason.
  (func $uc_attempt (param $eip i32) (param $mode i32) (result i32)
    (local $err i32)
    (local.set $err (call $uc_attempt1 (local.get $eip) (local.get $mode)))
    ;; C2's copies or R2's contexts made it fail, or too big to place: the
    ;; same attempt without them
    (if (i32.and (i32.or (global.get $uc_c2_used) (global.get $uc_r2))
                 (i32.or (i32.ne (local.get $err) (i32.const 0))
                         (i32.gt_u (i32.add (i32.add (global.get $UOP_HDR) (i32.const 64))
                                            (i32.add (i32.shl (call $uc_encode_words) (i32.const 2))
                                                     (i32.shl (global.get $uc_nwin) (i32.const 4))))
                                   (call $uop_prog_cap))))
      (then
        (global.set $uc_c2_off (i32.const 1))
        (global.set $uc_r2_off (i32.const 1))
        (local.set $err (call $uc_attempt1 (local.get $eip) (local.get $mode)))
        (global.set $uc_c2_off (i32.const 0))
        (global.set $uc_r2_off (i32.const 0))))
    (local.get $err))
  (func $uc_attempt1 (param $eip i32) (param $mode i32) (result i32)
    (local $err i32)
    (global.set $uc_err (i32.const 0))
    (call $uc_opt_reset)
    (global.set $uc_nocall (local.get $mode))
    ;; R2 only where calls are followed, and never for a trace
    (global.set $uc_r2 (i32.and (i32.and (i32.ne (i32.and (global.get $uop_opt) (i32.const 0x800)) (i32.const 0))
                                         (i32.eqz (global.get $uc_r2_off)))
                                (i32.ne (global.get $uc_nocall) (i32.const 3))))
    (local.set $err (call $uc_form_loop (local.get $eip)))
    (global.set $uc_f_scans (i32.add (global.get $uc_f_scans) (i32.const 1)))
    (global.set $uc_f_insns (i32.add (global.get $uc_f_insns) (global.get $uc_ninsn)))
    (if (i32.eqz (local.get $err)) (then (local.set $err (call $uc_lower))))
    (if (i32.eqz (local.get $err)) (then (local.set $err (call $uc_encode_prepare))))
    (if (local.get $err) (then (global.set $uc_f_fails (i32.add (global.get $uc_f_fails) (i32.const 1)))))
    (local.get $err))
  ;; Formation cost (uop_cstat 39..43): compiles begun, $uc_attempt1 runs
  ;; (each one a fresh scan + decode + lowering of the region), instructions
  ;; those scans decoded, runs that failed, compiles skipped for the lock.
  (global $uc_f_compiles (mut i32) (i32.const 0))
  (global $uc_f_scans (mut i32) (i32.const 0))
  (global $uc_f_insns (mut i32) (i32.const 0))
  (global $uc_f_fails (mut i32) (i32.const 0))
  (global $uc_f_busy (mut i32) (i32.const 0))

  ;; The retry ladder (docs/uop-tier-design.md section 24; --no-uop-retry-ladder
  ;; sets 0, --uop-retry-ladder=N a mask). What a failed calls-followed attempt
  ;; tries before it gives up on following calls:
  ;;   1  once more with only the FF /2 inline-cache sites as the edge (E8
  ;;      calls still followed), when the scan met any
  ;;   2  halve the span, calls still followed, while the reason is scan-limit
  ;;      or unreached-block (the old ladder halved only after the nocall
  ;;      retry, and only on scan-limit); the nocall phase halves on both too
  ;;   4  the nocall retry keeps the head's own call (mode 2), so a head that
  ;;      IS a call compiles, its callee followed and every other call cut,
  ;;      instead of declining head-unsupported
  ;;   8  (default since 2026-12-12, §43) halve on loop-too-big too: a hot
  ;;      inner loop nested in an outer one whose region passes MAX_LOOP
  ;;      (Spelunky HD's mixer, 0x493830 inside 0x4933e0's channel loop)
  ;;      compiles once the outer back edge is past the span, a side exit.
  ;;      Only where calls are not followed (no call met, or the nocall
  ;;      rungs): halving a calls-followed region on loop-too-big replaced
  ;;      full-span nocall programs with half-span ones, +0.24% instructions
  ;;      on StarCraft (§43.3), while the nocall rungs still rescue the heads
  ;;      that would otherwise decline.
  ;; 0 is the pre-section-24 order exactly: calls followed, then every call
  ;; cut, at each span, halving on scan-limit only.
  (global $uc_ladder (mut i32) (i32.const 15))
  (global $uc_ladder_n (mut i32) (i32.const 0))   ;; compiles whose calls-followed attempt failed
  (global $uc_ladder_ok0 (mut i32) (i32.const 0)) ;; ... then succeeded with calls followed (halved)
  (global $uc_ladder_ok1 (mut i32) (i32.const 0)) ;; ... with only the icall sites cut
  (global $uc_ladder_ok2 (mut i32) (i32.const 0)) ;; ... nocall keeping the head's own call
  (global $uc_ladder_ok3 (mut i32) (i32.const 0)) ;; ... nocall
  ;; census 18 and the counters above: the attempt that ended the ladder
  (func $uc_ladder_end (param $eip i32) (param $mode i32) (param $err i32)
    (if (i32.eqz (local.get $err))
      (then
        (if (i32.eqz (local.get $mode)) (then (global.set $uc_ladder_ok0 (i32.add (global.get $uc_ladder_ok0) (i32.const 1)))))
        (if (i32.eq (local.get $mode) (i32.const 1)) (then (global.set $uc_ladder_ok1 (i32.add (global.get $uc_ladder_ok1) (i32.const 1)))))
        (if (i32.eq (local.get $mode) (i32.const 2)) (then (global.set $uc_ladder_ok2 (i32.add (global.get $uc_ladder_ok2) (i32.const 1)))))
        (if (i32.eq (local.get $mode) (i32.const 3)) (then (global.set $uc_ladder_ok3 (i32.add (global.get $uc_ladder_ok3) (i32.const 1)))))))
    (if (global.get $uop_census)
      (then (call $uop_census_ev (i32.const 18) (local.get $eip) (local.get $mode) (local.get $err) (global.get $uc_span)))))
  (func $uc_halve_on (param $err i32) (result i32)
    (i32.or (call $uc_halve_on_calls (local.get $err))
            (i32.and (i32.eq (local.get $err) (i32.const 5))
                     (i32.ne (i32.and (global.get $uc_ladder) (i32.const 8)) (i32.const 0)))))
  ;; rungs 1-2 (calls followed): scan-limit, and unreached-block under bit 2;
  ;; never loop-too-big, which the nocall rungs handle at the full span first
  (func $uc_halve_on_calls (param $err i32) (result i32)
    (i32.or (i32.eq (local.get $err) (i32.const 1))
            (i32.and (i32.eq (local.get $err) (i32.const 8))
                     (i32.ne (i32.and (global.get $uc_ladder) (i32.const 2)) (i32.const 0)))))

  ;; formLoop + lower for the head at eip: 0, or a decline reason.
  (func $uc_lower_head (param $eip i32) (result i32)
    (local $err i32) (local $e1 i32) (local $ic i32) (local $mode i32) (local $calls i32)
    (if (i32.eqz (global.get $uc_ready)) (then (call $uc_init)))
    (global.set $uc_span (global.get $UC_SPAN))
    (if (i32.eqz (global.get $uc_ladder))
      (then
        (block $done (loop $again
          (local.set $err (call $uc_attempt (local.get $eip) (i32.const 0)))
          (local.set $mode (i32.const 0))
          ;; Following calls grows the region by every callee's body, which can
          ;; cost a loop that compiled without them (scan limit, loop size, a
          ;; callee the lowering declines). Once more with calls as the region's
          ;; edge, so following them never loses a head.
          (if (i32.and (i32.ne (local.get $err) (i32.const 0))
                       (i32.ne (i32.load (global.get $UC_CALLT)) (i32.const 0)))
            (then
              ;; census 17: the calls-followed attempt's own reason, which the
              ;; nocall retry's verdict replaces (a call-headed head retries into
              ;; head-unsupported, since its own E8 is then unsupported)
              (if (global.get $uop_census)
                (then (call $uop_census_ev (i32.const 17) (local.get $eip) (local.get $err)
                        (i32.load (global.get $UC_CALLT)) (global.get $uc_is_trace))))
              (global.set $uc_ladder_n (i32.add (global.get $uc_ladder_n) (i32.const 1)))
              (local.set $calls (i32.const 1))
              (local.set $mode (i32.const 3))
              (local.set $err (call $uc_attempt (local.get $eip) (i32.const 3)))))
          ;; Scan limit: the flood from the head met more code than MAX_SCAN
          ;; before it closed -- an unrolled rasterizer (Unreal SoftDrv) whose
          ;; neighbours are all within SPAN. The loop itself is usually small;
          ;; halve the span and try again, so the far code becomes side exits.
          (br_if $done (i32.ne (local.get $err) (i32.const 1)))
          (br_if $done (i32.le_u (global.get $uc_span) (global.get $UC_SPAN_MIN)))
          (global.set $uc_span (i32.shr_u (global.get $uc_span) (i32.const 1)))
          (br $again)))
        (if (local.get $calls) (then (call $uc_ladder_end (local.get $eip) (local.get $mode) (local.get $err))))
        (global.set $uc_span (global.get $UC_SPAN))
        (return (local.get $err))))
    (local.set $err (call $uc_attempt (local.get $eip) (i32.const 0)))
    (block $done
      (br_if $done (i32.eqz (local.get $err)))
      (local.set $ic (global.get $uc_nicall_seen))
      ;; No call met: only the span can help (scan limit, section 16.2).
      (if (i32.and (i32.eqz (i32.load (global.get $UC_CALLT))) (i32.eqz (local.get $ic)))
        (then
          (block $hd (loop $hl
            (br_if $done (i32.eqz (local.get $err)))
            (br_if $hd (i32.eqz (call $uc_halve_on (local.get $err))))
            (br_if $hd (i32.le_u (global.get $uc_span) (global.get $UC_SPAN_MIN)))
            (global.set $uc_span (i32.shr_u (global.get $uc_span) (i32.const 1)))
            (local.set $err (call $uc_attempt (local.get $eip) (i32.const 0)))
            (br $hl)))
          (br $done)))
      ;; census 17: the calls-followed attempt's own reason
      (if (global.get $uop_census)
        (then (call $uop_census_ev (i32.const 17) (local.get $eip) (local.get $err)
                (i32.load (global.get $UC_CALLT)) (global.get $uc_is_trace))))
      (global.set $uc_ladder_n (i32.add (global.get $uc_ladder_n) (i32.const 1)))
      (local.set $calls (i32.const 1))
      ;; Rungs 1 and 2: calls followed (every icall site cut, when there are
      ;; any), halving the span on scan-limit / unreached-block.
      (block $ad (loop $al
        (local.set $e1 (local.get $err))
        (if (i32.and (i32.ne (i32.and (global.get $uc_ladder) (i32.const 1)) (i32.const 0))
                     (i32.ne (local.get $ic) (i32.const 0)))
          (then
            (local.set $e1 (call $uc_attempt (local.get $eip) (i32.const 1)))
            (if (i32.eqz (local.get $e1))
              (then (local.set $mode (i32.const 1)) (local.set $err (i32.const 0)) (br $done)))))
        (br_if $ad (i32.eqz (i32.and (global.get $uc_ladder) (i32.const 2))))
        (br_if $ad (i32.eqz (i32.or (call $uc_halve_on_calls (local.get $err)) (call $uc_halve_on_calls (local.get $e1)))))
        (br_if $ad (i32.le_u (global.get $uc_span) (global.get $UC_SPAN_MIN)))
        (global.set $uc_span (i32.shr_u (global.get $uc_span) (i32.const 1)))
        (local.set $err (call $uc_attempt (local.get $eip) (i32.const 0)))
        (if (i32.eqz (local.get $err)) (then (local.set $mode (i32.const 0)) (br $done)))
        (local.set $ic (global.get $uc_nicall_seen))
        (br $al)))
      ;; Rungs 3 and 4: calls as the region's edge, from the full span again
      ;; (every call, or every call but the head's own).
      (global.set $uc_span (global.get $UC_SPAN))
      (local.set $mode (select (i32.const 2) (i32.const 3)
                               (i32.ne (i32.and (global.get $uc_ladder) (i32.const 4)) (i32.const 0))))
      (block $bd (loop $bl
        (local.set $err (call $uc_attempt (local.get $eip) (local.get $mode)))
        (br_if $bd (i32.eqz (local.get $err)))
        (br_if $bd (i32.eqz (call $uc_halve_on (local.get $err))))
        (br_if $bd (i32.le_u (global.get $uc_span) (global.get $UC_SPAN_MIN)))
        (global.set $uc_span (i32.shr_u (global.get $uc_span) (i32.const 1)))
        (br $bl)))
      ;; mode 2 on a head that is not a call is plain nocall: say so
      (if (i32.eq (local.get $mode) (i32.const 2))
        (then
          (local.set $e1 (call $uc_insn_at (local.get $eip)))
          (if (i32.or (i32.lt_s (local.get $e1) (i32.const 0))
                      (i32.ne (call $uc_kind (local.get $e1)) (i32.const 23)))
            (then (local.set $mode (i32.const 3)))))))
    (if (local.get $calls) (then (call $uc_ladder_end (local.get $eip) (local.get $mode) (local.get $err))))
    (global.set $uc_span (global.get $UC_SPAN))
    (local.get $err))

  ;; 27 call-indirect: a scan-limit / head-unsupported / no-backedge whose
  ;; scan met an FF /2 it left unlowered (the head's own, for 3)
  (func $uc_why_icall (param $why i32) (result i32)
    (local $k i32) (local $R i32) (local $s i32)
    (if (i32.or (i32.eq (local.get $why) (i32.const 3))
                (i32.or (i32.eq (local.get $why) (i32.const 4)) (i32.eq (local.get $why) (i32.const 1))))
      (then
        (block $d (loop $l
          (br_if $d (i32.ge_u (local.get $k) (global.get $uc_ninsn)))
          (local.set $R (i32.add (global.get $UC_INSN) (i32.shl (local.get $k) (i32.const 8))))
          (if (i32.eqz (call $uc_kind (local.get $R)))
            (then
              (local.set $s (call $uc_sig (i32.load (local.get $R))))
              (if (i32.and (i32.eq (i32.and (local.get $s) (i32.const 0xFFFF)) (i32.const 0xFF))
                           (i32.eq (i32.and (i32.shr_u (local.get $s) (i32.const 16)) (i32.const 7)) (i32.const 2)))
                (then (return (i32.const 27))))))
          (br_if $d (i32.eq (local.get $why) (i32.const 3)))
          (local.set $k (i32.add (local.get $k) (i32.const 1)))
          (br $l)))))
    (local.get $why))
  (func $uc_decline (param $why i32) (result i32)
    (local $p i32)
    (local.set $why (call $uc_why_icall (local.get $why)))
    (global.set $uc_last_why (local.get $why))
    (global.set $uc_declined (i32.add (global.get $uc_declined) (i32.const 1)))
    (local.set $p (i32.add (i32.add (global.get $UC_MISC) (i32.const 0xC00))
                           (i32.shl (i32.and (local.get $why) (i32.const 63)) (i32.const 2))))
    (i32.store (local.get $p) (i32.add (i32.load (local.get $p)) (i32.const 1)))
    (i32.const 0))

  ;; Lower the loop at eip and place it in this instance's arena: the program
  ;; address, 0 when the head is declined, or 1 when another thread holds the
  ;; scratch (not a verdict: the head stays eligible). The caller installs it.
  ;; Guest threads are instances over one memory, and in worker mode they run
  ;; at once, so the shared scratch is taken with a try-lock -- a compile is
  ;; rare enough that skipping one beats waiting for it.
  ;; A1 (0x8000, in the default mask): the main instance's arena follows the
  ;; mask. set_uop_opt picks it when the mask changes, and a Worker main's
  ;; init_thread(0) from the initializer, but the CLI's main instance is never
  ;; told either -- the initializer already equals the default -- and kept the
  ;; 1MB arena, which Heroes III filled and flushed during its boot. So the
  ;; first compile picks, before anything is placed.
  (global $uc_arena_checked (mut i32) (i32.const 0))
  (func $uop_compile (param $eip i32) (result i32)
    (local $pc i32)
    (if (i32.eqz (global.get $uc_arena_checked))
      (then (global.set $uc_arena_checked (i32.const 1))
            (drop (call $uop_arena_pick (global.get $uop_opt)))))
    ;; a worker that keeps evicting moves to a bigger arena (07d)
    (call $uop_grow_try)
    (if (i32.atomic.rmw.cmpxchg (global.get $UC_LOCK) (i32.const 0) (i32.const 1))
      (then (global.set $uc_f_busy (i32.add (global.get $uc_f_busy) (i32.const 1)))
            (return (i32.const 1))))
    (global.set $uc_f_compiles (i32.add (global.get $uc_f_compiles) (i32.const 1)))
    (local.set $pc (call $uc_compile_locked (local.get $eip)))
    (if (i32.and (global.get $uop_census) (i32.eqz (local.get $pc)))
      (then (call $uc_census_unsup (local.get $eip))))
    (i32.atomic.store (global.get $UC_LOCK) (i32.const 0))
    (local.get $pc))

  ;; What stopped the scan: an opcode signature of the instruction at a, as
  ;; op | 0F-second-byte<<8 | ModRM.reg<<16 | first non-66 prefix<<20 | o16<<28.
  ;; (ModRM.reg is recorded whether or not the opcode has one; the census
  ;; tool shows it only for the group opcodes.)
  (func $uc_sig (param $a i32) (result i32)
    (local $b i32) (local $pfx i32) (local $o16 i32) (local $n i32) (local $s i32)
    (local.set $b (call $uc_rd8 (local.get $a)))
    (block $d (loop $l
      (br_if $d (i32.ge_u (local.get $n) (i32.const 4)))
      (if (i32.eq (local.get $b) (i32.const 0x66))
        (then (local.set $o16 (i32.const 1)))
        (else
          (br_if $d (i32.eqz (i32.or (i32.or (i32.or (i32.eq (local.get $b) (i32.const 0x26)) (i32.eq (local.get $b) (i32.const 0x2E)))
                                             (i32.or (i32.eq (local.get $b) (i32.const 0x36)) (i32.eq (local.get $b) (i32.const 0x3E))))
                                     (i32.or (i32.or (i32.or (i32.eq (local.get $b) (i32.const 0x64)) (i32.eq (local.get $b) (i32.const 0x65)))
                                                     (i32.eq (local.get $b) (i32.const 0x67)))
                                             (i32.or (i32.eq (local.get $b) (i32.const 0xF0))
                                                     (i32.or (i32.eq (local.get $b) (i32.const 0xF2)) (i32.eq (local.get $b) (i32.const 0xF3))))))))
          (if (i32.eqz (local.get $pfx)) (then (local.set $pfx (local.get $b))))))
      (local.set $a (i32.add (local.get $a) (i32.const 1)))
      (local.set $b (call $uc_rd8 (local.get $a)))
      (local.set $n (i32.add (local.get $n) (i32.const 1)))
      (br $l)))
    (local.set $s (local.get $b))
    (local.set $a (i32.add (local.get $a) (i32.const 1)))
    (if (i32.eq (local.get $b) (i32.const 0x0F))
      (then (local.set $s (i32.or (local.get $s) (i32.shl (call $uc_rd8 (local.get $a)) (i32.const 8))))
            (local.set $a (i32.add (local.get $a) (i32.const 1)))))
    (local.set $s (i32.or (local.get $s)
      (i32.shl (i32.and (i32.shr_u (call $uc_rd8 (local.get $a)) (i32.const 3)) (i32.const 7)) (i32.const 16))))
    (i32.or (i32.or (local.get $s) (i32.shl (local.get $pfx) (i32.const 20)))
            (i32.shl (local.get $o16) (i32.const 28))))

  ;; Census kind 9, after a decline: every unsupported instruction the scan
  ;; decoded (the head's own for head-unsupported; the ones that cut the loop
  ;; for no-backedge), at most 8 per head: head, signature, address, reason.
  (func $uc_census_unsup (param $eip i32)
    (local $k i32) (local $R i32) (local $n i32)
    (if (i32.eqz (i32.or (i32.or (i32.eq (global.get $uc_last_why) (i32.const 3))
                                 (i32.eq (global.get $uc_last_why) (i32.const 27)))
                         (i32.or (i32.eq (global.get $uc_last_why) (i32.const 4))
                                 (i32.eq (global.get $uc_last_why) (i32.const 1)))))
      (then (return)))
    (block $d (loop $l
      (br_if $d (i32.ge_u (local.get $k) (global.get $uc_ninsn)))
      (br_if $d (i32.ge_u (local.get $n) (i32.const 8)))
      (local.set $R (i32.add (global.get $UC_INSN) (i32.shl (local.get $k) (i32.const 8))))
      (if (i32.eqz (call $uc_kind (local.get $R)))
        (then
          (call $uop_census_ev (i32.const 9) (local.get $eip) (call $uc_sig (i32.load (local.get $R)))
                (i32.load (local.get $R)) (global.get $uc_last_why))
          (local.set $n (i32.add (local.get $n) (i32.const 1)))))
      (local.set $k (i32.add (local.get $k) (i32.const 1)))
      (br $l))))

  ;; --uop-opt F2: register the noted dwords as program pc's ranges, runs of
  ;; adjacent ones (in noting order) as one. 0 when the table is full.
  ;; S1: up to two live-in registers this program loads through, as
  ;; r0 | r1<<8 | n<<16 (0: none). A heuristic over the first 64 loop
  ;; positions: a full-register MOV carries its source's entry register, any
  ;; other write forgets it. Only a hint -- a variant is correct whatever
  ;; register it is guarded on.
  (func $uc_full_reg (param $o i32) (result i32)
    (i32.and (i32.eq (i32.load (local.get $o)) (i32.const 1))
             (i32.and (i32.eqz (i32.load offset=8 (local.get $o)))
                      (i32.eq (i32.load offset=20 (local.get $o)) (i32.const 32)))))
  (func $uc_s1_wish (result i32)
    (local $k i32) (local $R i32) (local $o i32) (local $w i32) (local $n i32) (local $e i32)
    (local $j i32) (local $q i32) (local $b i32) (local $s i32) (local $m i32) (local $r i32)
    (local.set $o (i32.const 0x76543210))
    (local.set $e (select (global.get $uc_nloop) (i32.const 64) (i32.lt_u (global.get $uc_nloop) (i32.const 64))))
    (block $d (loop $l
      (br_if $d (i32.ge_u (local.get $k) (local.get $e)))
      (local.set $R (call $uc_loop_insn (local.get $k)))
      (local.set $j (i32.const 0))
      (block $jd (loop $jl
        (br_if $jd (i32.ge_u (local.get $j) (i32.const 4)))
        ;; operand j>>1's base (j even) or index (j odd)
        (local.set $q (i32.add (local.get $R)
          (i32.add (i32.const 56) (i32.mul (i32.shr_u (local.get $j) (i32.const 1)) (i32.const 24)))))
        (if (i32.eq (i32.load (local.get $q)) (i32.const 2))
          (then
            (local.set $b (i32.load (i32.add (local.get $q)
              (select (i32.const 8) (i32.const 4) (i32.and (local.get $j) (i32.const 1))))))
            (if (i32.and (i32.ge_s (local.get $b) (i32.const 0)) (i32.lt_s (local.get $b) (i32.const 8)))
              (then
                (local.set $s (i32.and (i32.shr_u (local.get $o) (i32.shl (local.get $b) (i32.const 2))) (i32.const 15)))
                (if (i32.and (i32.lt_u (local.get $s) (i32.const 8)) (i32.ne (local.get $s) (i32.const 4)))
                  (then
                    (if (i32.eqz (local.get $n))
                      (then (local.set $w (local.get $s)) (local.set $n (i32.const 1)))
                      (else (if (i32.and (i32.eq (local.get $n) (i32.const 1))
                                         (i32.ne (i32.and (local.get $w) (i32.const 0xFF)) (local.get $s)))
                              (then (local.set $w (i32.or (local.get $w) (i32.shl (local.get $s) (i32.const 8))))
                                    (local.set $n (i32.const 2))))))))))))
        (local.set $j (i32.add (local.get $j) (i32.const 1)))
        (br $jl)))
      (local.set $s (i32.const 15))
      (if (i32.and (i32.eq (call $uc_kind (local.get $R)) (i32.const 5))
                   (i32.and (i32.ne (call $uc_full_reg (i32.add (local.get $R) (i32.const 56))) (i32.const 0))
                            (i32.ne (call $uc_full_reg (i32.add (local.get $R) (i32.const 80))) (i32.const 0))))
        (then (local.set $s (i32.and (i32.shr_u (local.get $o) (i32.shl (i32.load offset=84 (local.get $R)) (i32.const 2)))
                                     (i32.const 15)))))
      (local.set $m (call $uc_writes (local.get $R)))
      (local.set $r (i32.const 0))
      (block $rd (loop $rl
        (br_if $rd (i32.ge_u (local.get $r) (i32.const 8)))
        (if (i32.and (local.get $m) (i32.shl (i32.const 1) (local.get $r)))
          (then (local.set $o (i32.or (local.get $o) (i32.shl (i32.const 15) (i32.shl (local.get $r) (i32.const 2)))))))
        (local.set $r (i32.add (local.get $r) (i32.const 1)))
        (br $rl)))
      (if (i32.ne (local.get $s) (i32.const 15))
        (then (local.set $r (i32.load offset=60 (local.get $R)))
              (local.set $o (i32.and (local.get $o)
                (i32.xor (i32.shl (i32.const 15) (i32.shl (local.get $r) (i32.const 2))) (i32.const -1))))
              (local.set $o (i32.or (local.get $o) (i32.shl (local.get $s) (i32.shl (local.get $r) (i32.const 2)))))))
      (local.set $k (i32.add (local.get $k) (i32.const 1)))
      (br $l)))
    (if (i32.eqz (local.get $n)) (then (return (i32.const 0))))
    (i32.or (local.get $w) (i32.shl (local.get $n) (i32.const 16))))
  (func $uc_fold_ranges (param $pc i32) (result i32)
    (local $k i32) (local $lo i32) (local $hi i32) (local $a i32)
    (block $d (loop $l
      (if (i32.lt_u (local.get $k) (global.get $uc_nfold))
        (then
          (local.set $a (i32.load (i32.add (global.get $UC_FOLDS) (i32.shl (local.get $k) (i32.const 2)))))
          (call $uop_fold_page_mark (local.get $a))
          (if (i32.and (i32.ne (local.get $k) (i32.const 0)) (i32.eq (local.get $a) (local.get $hi)))
            (then (local.set $hi (i32.add (local.get $a) (i32.const 4)))
                  (local.set $k (i32.add (local.get $k) (i32.const 1)))
                  (br $l)))))
      (if (local.get $k)
        (then (if (i32.eqz (call $uop_add_range (local.get $lo) (local.get $hi) (local.get $pc)))
                (then (return (i32.const 0))))))
      (br_if $d (i32.ge_u (local.get $k) (global.get $uc_nfold)))
      (local.set $lo (i32.load (i32.add (global.get $UC_FOLDS) (i32.shl (local.get $k) (i32.const 2)))))
      (local.set $hi (i32.add (local.get $lo) (i32.const 4)))
      (local.set $k (i32.add (local.get $k) (i32.const 1)))
      (br $l)))
    (i32.const 1))

  (func $uc_compile_locked (param $eip i32) (result i32)
    (local $err i32) (local $bytes i32) (local $pc i32) (local $k i32) (local $R i32)
    (local $lo i32) (local $hi i32) (local $retried i32) (local $wofs i32) (local $stamp i32) (local $fep i32)
    (if (i32.and (i32.ne (global.get $uc_limit) (i32.const 0))
                 (i32.ge_u (global.get $uc_compiled) (global.get $uc_limit)))
      (then (return (i32.const 0))))
    ;; the fold epoch before any folded dword is read (07d $UOP_FOLD_EPOCH)
    (local.set $fep (i32.atomic.load (global.get $UOP_FOLD_EPOCH)))
    (local.set $err (call $uc_lower_head (local.get $eip)))
    ;; --uop-icall-retry: a call-indirect decline gets one more ladder with
    ;; the inline cache forced on for this head (§46)
    (if (i32.and (i32.ne (local.get $err) (i32.const 0))
                 (i32.and (i32.ne (global.get $uc_icall_retry) (i32.const 0))
                          (i32.eqz (global.get $uc_icall))))
      (then
        (if (i32.eq (call $uc_why_icall (local.get $err)) (i32.const 27))
          (then
            (global.set $uc_n_icretry (i32.add (global.get $uc_n_icretry) (i32.const 1)))
            (global.set $uc_icall_force (i32.const 1))
            (local.set $err (call $uc_lower_head (local.get $eip)))
            (global.set $uc_icall_force (i32.const 0))
            (if (i32.eqz (local.get $err))
              (then (global.set $uc_n_icretry_ok (i32.add (global.get $uc_n_icretry_ok) (i32.const 1)))))))))
    (if (local.get $err) (then (return (call $uc_decline (local.get $err)))))
    ;; header, code, then (16-aligned) the program's own window slots, so its
    ;; windows survive other programs' runs (07d, top of file)
    (local.set $wofs (i32.and (i32.add (i32.add (global.get $UOP_HDR)
                                                (i32.shl (call $uc_encode_words) (i32.const 2)))
                                       (i32.const 15))
                              (i32.const -16)))
    (local.set $bytes (i32.add (local.get $wofs) (i32.shl (global.get $uc_nwin) (i32.const 4))))
    ;; --uop-opt: what the program assumes (07d $uop_hdr_bad), in a 16-byte
    ;; block after its window slots, flagged by nwin's top bit. Not in the
    ;; header: +36..+47 are --uop-census's, and a program that assumes
    ;; nothing is laid out exactly as without --uop-opt.
    (local.set $stamp
      (i32.or (i32.or (select (i32.const 1) (i32.const 0)
                        (i32.or (global.get $uc_st_lock) (i32.ne (global.get $uc_nfold) (i32.const 0))))
                      (select (i32.const 2) (i32.const 0) (global.get $uc_st_fs)))
              (i32.or (select (i32.const 4) (i32.const 0) (i32.ne (global.get $uc_nfold) (i32.const 0)))
                      (select (i32.const 8) (i32.const 0) (i32.ne (global.get $uc_n_retx) (global.get $uc_n_retd))))))
    ;; S1 (0x200, on F1): the registers to profile, or the one this variant knows
    (global.set $uc_s1_w (i32.const 0))
    (if (i32.and (i32.eq (i32.and (global.get $uop_opt) (i32.const 0x240)) (i32.const 0x240))
                 (i32.lt_s (global.get $uc_seed_r) (i32.const 0)))
      (then (global.set $uc_s1_w (call $uc_s1_wish))))
    (local.set $stamp (i32.or (local.get $stamp)
      (i32.or (select (i32.const 16) (i32.const 0) (i32.ne (global.get $uc_s1_w) (i32.const 0)))
              (select (i32.const 32) (i32.const 0) (i32.ge_s (global.get $uc_seed_r) (i32.const 0))))))
    (if (local.get $stamp)
      (then (local.set $bytes (i32.add (local.get $bytes)
              (select (i32.const 48) (i32.const 16) (i32.ne (i32.and (local.get $stamp) (i32.const 48)) (i32.const 0)))))))
    (if (i32.gt_u (local.get $bytes) (call $uop_prog_cap))
      (then (return (call $uc_decline (i32.const 24)))))
    (block $placed (loop $retry
      ;; a full arena flushes, or with --uop-evict evicts cold tiles (07d)
      (local.set $pc (call $uop_place (local.get $bytes)))
      (memory.fill (local.get $pc) (i32.const 0) (global.get $UOP_HDR))
      (i32.store offset=48 (local.get $pc) (global.get $uop_place_ext))
      (i32.store offset=8 (local.get $pc)
        (i32.or (global.get $uc_nwin) (select (i32.const 0x80000000) (i32.const 0) (i32.ne (local.get $stamp) (i32.const 0)))))
      (global.set $uc_wb (i32.add (local.get $pc) (local.get $wofs)))
      (i32.store offset=12 (local.get $pc) (global.get $uc_wb))
      ;; every slot starts poisoned and a load window (the encoding marks the
      ;; store windows), stamped with the current epoch: poisoned is valid
      ;; under any epoch, so the first entry need not poison again
      (local.set $k (i32.const 0))
      (block $wd (loop $wl
        (br_if $wd (i32.ge_u (local.get $k) (global.get $uc_nwin)))
        (call $uop_window_poison (i32.add (global.get $uc_wb) (i32.shl (local.get $k) (i32.const 4))))
        (i32.store offset=12 (i32.add (global.get $uc_wb) (i32.shl (local.get $k) (i32.const 4))) (i32.const 0))
        (local.set $k (i32.add (local.get $k) (i32.const 1)))
        (br $wl)))
      (i32.store offset=28 (local.get $pc) (i32.atomic.load (global.get $UOP_WIN_EPOCH)))
      (if (i32.ne (i32.and (local.get $stamp) (i32.const 48)) (i32.const 0))
        (then (memory.fill (i32.add (global.get $uc_wb) (i32.shl (global.get $uc_nwin) (i32.const 4))) (i32.const 0) (i32.const 48))
              (i32.store offset=12 (i32.add (global.get $uc_wb) (i32.shl (global.get $uc_nwin) (i32.const 4)))
                (select (global.get $uc_seed_r) (global.get $uc_s1_w) (i32.and (local.get $stamp) (i32.const 32))))
              (i32.store offset=16 (i32.add (global.get $uc_wb) (i32.shl (global.get $uc_nwin) (i32.const 4)))
                (select (global.get $uc_seed_v) (i32.const 0) (i32.and (local.get $stamp) (i32.const 32))))))
      (if (local.get $stamp)
        (then (i32.store (i32.add (global.get $uc_wb) (i32.shl (global.get $uc_nwin) (i32.const 4))) (local.get $stamp))
              (i32.store offset=4 (i32.add (global.get $uc_wb) (i32.shl (global.get $uc_nwin) (i32.const 4)))
                (select (global.get $fs_base) (i32.const 0) (global.get $uc_st_fs)))
              (i32.store offset=8 (i32.add (global.get $uc_wb) (i32.shl (global.get $uc_nwin) (i32.const 4)))
                (local.get $fep))))
      (call $uc_encode_write (i32.add (local.get $pc) (global.get $UOP_HDR)))
      ;; the guest byte ranges it was lowered from: a write to any kills it
      (local.set $k (i32.const 0))
      (local.set $lo (i32.const 0))
      (local.set $hi (i32.const 0))
      (block $rd (loop $rl
        (if (i32.lt_u (local.get $k) (global.get $uc_nloop))
          (then (local.set $R (call $uc_loop_insn (local.get $k)))
                (if (i32.and (i32.ne (local.get $k) (i32.const 0)) (i32.eq (local.get $hi) (i32.load (local.get $R))))
                  (then (local.set $hi (i32.load offset=4 (local.get $R)))
                        (local.set $k (i32.add (local.get $k) (i32.const 1)))
                        (br $rl)))))
        (if (local.get $k)
          (then
            (if (i32.eqz (call $uop_add_range (local.get $lo) (local.get $hi) (local.get $pc)))
              (then
                ;; A full table is not a verdict on this head (the engine would
                ;; remember a decline): once more into the emptied table.
                (call $uop_flush)
                (global.set $uc_flushes (i32.add (global.get $uc_flushes) (i32.const 1)))
                (if (local.get $retried) (then (return (call $uc_decline (i32.const 25)))))
                (local.set $retried (i32.const 1))
                (br $retry)))))
        ;; --uop-opt F2: the dwords folded to constants are ranges too,
        ;; adjacent ones coalesced
        (if (i32.and (i32.ge_u (local.get $k) (global.get $uc_nloop)) (i32.ne (global.get $uc_nfold) (i32.const 0)))
          (then
            (if (i32.eqz (call $uc_fold_ranges (local.get $pc)))
              (then
                (call $uop_flush)
                (global.set $uc_flushes (i32.add (global.get $uc_flushes) (i32.const 1)))
                (if (local.get $retried) (then (return (call $uc_decline (i32.const 25)))))
                (local.set $retried (i32.const 1))
                (br $retry)))))
        (br_if $placed (i32.ge_u (local.get $k) (global.get $uc_nloop)))
        (local.set $R (call $uc_loop_insn (local.get $k)))
        (local.set $lo (i32.load (local.get $R)))
        (local.set $hi (i32.load offset=4 (local.get $R)))
        (local.set $k (i32.add (local.get $k) (i32.const 1)))
        (br $rl)))))
    (global.set $uop_alloc (global.get $uop_place_next))
    (global.set $uc_compiled (i32.add (global.get $uc_compiled) (i32.const 1)))
    (global.set $uc_t_lock (i32.add (global.get $uc_t_lock) (global.get $uc_n_lock)))
    (global.set $uc_t_sahf (i32.add (global.get $uc_t_sahf) (global.get $uc_n_sahf)))
    (global.set $uc_t_ahcc (i32.add (global.get $uc_t_ahcc) (global.get $uc_n_ahcc)))
    (global.set $uc_t_v2c (i32.add (global.get $uc_t_v2c) (global.get $uc_n_v2c)))
    (global.set $uc_t_c3e (i32.add (global.get $uc_t_c3e) (global.get $uc_n_c3e)))
    (global.set $uc_t_c3r (i32.add (global.get $uc_t_c3r) (global.get $uc_n_c3r)))
    (global.set $uc_t_x87cb (i32.add (global.get $uc_t_x87cb) (global.get $uc_n_x87cb)))
    (global.set $uc_t_m1 (i32.add (global.get $uc_t_m1) (global.get $uc_n_m1)))
    (global.set $uc_t_ppf (i32.add (global.get $uc_t_ppf) (global.get $uc_n_ppf)))
    (global.set $uc_t_m2 (i32.add (global.get $uc_t_m2) (global.get $uc_n_m2)))
    (global.set $uc_t_m2c (i32.add (global.get $uc_t_m2c) (global.get $uc_n_m2c)))
    (global.set $uc_t_retx (i32.add (global.get $uc_t_retx) (global.get $uc_n_retx)))
    (global.set $uc_t_retd (i32.add (global.get $uc_t_retd) (global.get $uc_n_retd)))
    (global.set $uc_t_callc (i32.add (global.get $uc_t_callc) (global.get $uc_n_callc)))
    (global.set $uc_t_calli (i32.add (global.get $uc_t_calli) (global.get $uc_n_calli)))
    (global.set $uc_t_fold (i32.add (global.get $uc_t_fold) (global.get $uc_n_fold)))
    (global.set $uc_t_cfold (i32.add (global.get $uc_t_cfold) (global.get $uc_n_cfold)))
    (global.set $uc_t_fs (i32.add (global.get $uc_t_fs) (global.get $uc_st_fs)))
    (global.set $uc_t_fdw (i32.add (global.get $uc_t_fdw) (global.get $uc_nfold)))
    (global.set $uc_t_c2 (i32.add (global.get $uc_t_c2) (global.get $uc_n_c2)))
    (global.set $uc_t_c2p (i32.add (global.get $uc_t_c2p) (i32.ne (global.get $uc_n_c2) (i32.const 0))))
    (if (global.get $uc_r2)
      (then (global.set $uc_t_r2 (i32.add (global.get $uc_t_r2) (i32.sub (global.get $uc_nctx) (i32.const 1))))
            (global.set $uc_t_r2p (i32.add (global.get $uc_t_r2p) (i32.gt_u (global.get $uc_nctx) (i32.const 1))))))
    (global.set $uc_ntraces (i32.add (global.get $uc_ntraces) (global.get $uc_is_trace)))
    (global.set $uc_insns (i32.add (global.get $uc_insns) (global.get $uc_nloop)))
    (global.set $uc_uops (i32.add (global.get $uc_uops) (global.get $uc_nops)))
    (global.set $uc_words (i32.add (global.get $uc_words) (call $uc_encode_words)))
    ;; the muldiv / icall / IAT sites the program kept
    (local.set $k (i32.const 0))
    (block $nd (loop $nl
      (br_if $nd (i32.ge_u (local.get $k) (global.get $uc_nloop)))
      (local.set $R (call $uc_loop_insn (local.get $k)))
      (if (i32.or (i32.eq (call $uc_kind (local.get $R)) (i32.const 25))
                  (i32.eq (call $uc_kind (local.get $R)) (i32.const 26)))
        (then (global.set $uc_n_muldiv (i32.add (global.get $uc_n_muldiv) (i32.const 1)))))
      (if (i32.eq (call $uc_kind (local.get $R)) (i32.const 34))
        (then (global.set $uc_n_sse (i32.add (global.get $uc_n_sse) (i32.const 1)))
              (if (call $uc_ssen_op (local.get $R))
                (then (global.set $uc_n_ssen (i32.add (global.get $uc_n_ssen) (i32.const 1)))))))
      (if (i32.eq (call $uc_kind (local.get $R)) (i32.const 23))
        (then
          (if (i32.eq (i32.load offset=12 (local.get $R)) (i32.const 1))
            (then (global.set $uc_n_icall (i32.add (global.get $uc_n_icall) (i32.const 1)))))
          (if (i32.eq (i32.load offset=12 (local.get $R)) (i32.const 2))
            (then (global.set $uc_n_iat (i32.add (global.get $uc_n_iat) (i32.const 1)))))))
      (local.set $k (i32.add (local.get $k) (i32.const 1)))
      (br $nl)))
    (if (global.get $uop_census) (then (call $uc_census_shape)))
    ;; the aggressive-stack census of the program kept
    (local.set $k (i32.const 0))
    (block $sd (loop $sl
      (br_if $sd (i32.ge_u (local.get $k) (i32.const 0x50)))
      (local.set $R (i32.add (i32.add (global.get $UC_MISC) (i32.const 0xB00)) (local.get $k)))
      (i32.store (local.get $R)
        (i32.add (i32.load (local.get $R))
                 (i32.load (i32.add (i32.add (global.get $UC_MISC) (i32.const 0xE80)) (local.get $k)))))
      (local.set $k (i32.add (local.get $k) (i32.const 4)))
      (br $sl)))
    (local.get $pc))

  ;; --uop-census only (07d kinds 14 and 15): what the program just placed
  ;; was built from -- every call it kept (E8, icall, IAT) with its target,
  ;; and its instructions as runs of consecutive addresses, so a census can
  ;; say which heads' code now runs inside another head's program.
  (func $uc_census_shape
    (local $k i32) (local $R i32) (local $lo i32) (local $hi i32)
    (block $d (loop $l
      (br_if $d (i32.ge_u (local.get $k) (global.get $uc_nloop)))
      (local.set $R (call $uc_loop_insn (local.get $k)))
      (if (i32.eq (call $uc_kind (local.get $R)) (i32.const 23))
        (then (call $uop_census_ev (i32.const 14) (global.get $uc_head) (i32.load (local.get $R))
                (if (result i32) (i32.load offset=12 (local.get $R))
                  (then (i32.load offset=24 (local.get $R)))
                  (else (call $uc_succ (local.get $R) (i32.const 0))))
                (i32.load offset=12 (local.get $R)))))
      (if (i32.and (i32.ne (local.get $k) (i32.const 0)) (i32.eq (local.get $hi) (i32.load (local.get $R))))
        (then (local.set $hi (i32.load offset=4 (local.get $R))))
        (else
          (if (local.get $k)
            (then (call $uop_census_ev (i32.const 15) (global.get $uc_head) (local.get $lo) (local.get $hi) (i32.const 0))))
          (local.set $lo (i32.load (local.get $R)))
          (local.set $hi (i32.load offset=4 (local.get $R)))))
      (local.set $k (i32.add (local.get $k) (i32.const 1)))
      (br $l)))
    (if (local.get $k)
      (then (call $uop_census_ev (i32.const 15) (global.get $uc_head) (local.get $lo) (local.get $hi) (i32.const 0)))))

  ;; 0 compiled 1 declined 2 insns 3 uops 4 flushes 5 words; 6+i the
  ;; aggressive-stack counter i ($uc_sp_cnt), summed over installed programs
  (func (export "uop_cstat") (param $which i32) (result i32)
    (if (i32.and (i32.ge_u (local.get $which) (i32.const 6)) (i32.lt_u (local.get $which) (i32.const 26)))
      (then (return (i32.load (i32.add (i32.add (global.get $UC_MISC) (i32.const 0xB00))
                                       (i32.shl (i32.sub (local.get $which) (i32.const 6)) (i32.const 2)))))))
    (if (i32.eqz (local.get $which)) (then (return (global.get $uc_compiled))))
    (if (i32.eq (local.get $which) (i32.const 1)) (then (return (global.get $uc_declined))))
    (if (i32.eq (local.get $which) (i32.const 2)) (then (return (global.get $uc_insns))))
    (if (i32.eq (local.get $which) (i32.const 3)) (then (return (global.get $uc_uops))))
    (if (i32.eq (local.get $which) (i32.const 4)) (then (return (global.get $uc_flushes))))
    (if (i32.eq (local.get $which) (i32.const 5)) (then (return (global.get $uc_words))))
    (if (i32.eq (local.get $which) (i32.const 26)) (then (return (global.get $uc_ntraces))))
    (if (i32.eq (local.get $which) (i32.const 27)) (then (return (global.get $uc_n_muldiv))))
    (if (i32.eq (local.get $which) (i32.const 28)) (then (return (global.get $uc_n_icall))))
    (if (i32.eq (local.get $which) (i32.const 29)) (then (return (global.get $uc_n_iat))))
    (if (i32.eq (local.get $which) (i32.const 30)) (then (return (global.get $uc_n_icrej))))
    (if (i32.eq (local.get $which) (i32.const 31)) (then (return (global.get $uc_n_icmega))))
    ;; the retry ladder ($uc_lower_head): 32 compiles whose calls-followed
    ;; attempt failed; 33-36 those that then compiled with calls followed at a
    ;; halved span, with only the icall sites cut, nocall keeping the head's
    ;; own call, nocall
    (if (i32.eq (local.get $which) (i32.const 32)) (then (return (global.get $uc_ladder_n))))
    (if (i32.eq (local.get $which) (i32.const 33)) (then (return (global.get $uc_ladder_ok0))))
    (if (i32.eq (local.get $which) (i32.const 34)) (then (return (global.get $uc_ladder_ok1))))
    (if (i32.eq (local.get $which) (i32.const 35)) (then (return (global.get $uc_ladder_ok2))))
    (if (i32.eq (local.get $which) (i32.const 36)) (then (return (global.get $uc_ladder_ok3))))
    ;; 37: kind-34 SSE instructions in installed programs (--uop-sse)
    (if (i32.eq (local.get $which) (i32.const 37)) (then (return (global.get $uc_n_sse))))
    ;; 38: of those, the ones lowered to a native 07d op (--uop-sse-native)
    (if (i32.eq (local.get $which) (i32.const 38)) (then (return (global.get $uc_n_ssen))))
    ;; 39..43: formation cost (see $uc_f_compiles)
    (if (i32.eq (local.get $which) (i32.const 39)) (then (return (global.get $uc_f_compiles))))
    (if (i32.eq (local.get $which) (i32.const 40)) (then (return (global.get $uc_f_scans))))
    (if (i32.eq (local.get $which) (i32.const 41)) (then (return (global.get $uc_f_insns))))
    (if (i32.eq (local.get $which) (i32.const 42)) (then (return (global.get $uc_f_fails))))
    (if (i32.eq (local.get $which) (i32.const 43)) (then (return (global.get $uc_f_busy))))
    ;; 44/45: --uop-icall-retry ladders run, and the ones that compiled
    (if (i32.eq (local.get $which) (i32.const 44)) (then (return (global.get $uc_n_icretry))))
    (if (i32.eq (local.get $which) (i32.const 45)) (then (return (global.get $uc_n_icretry_ok))))
    (i32.const 0))
  ;; --no-uop-retry-ladder (0) / --uop-retry-ladder=N: $uc_lower_head's retry
  ;; order after a failed calls-followed attempt (mask, $uc_ladder). Takes
  ;; effect for programs compiled from now on.
  (func (export "set_uop_retry_ladder") (param $mask i32)
    (global.set $uc_ladder (i32.and (local.get $mask) (i32.const 15))))
  (func (export "get_uop_retry_ladder") (result i32) (global.get $uc_ladder))
  ;; Trace heads (on by default; --no-uop-trace-heads / ?no-uop-trace-heads):
  ;; a hot head with no back edge is
  ;; lowered as a forward trace ($uc_form_trace) instead of declined. min/max
  ;; bound the trace in instructions (0 keeps the current value).
  (func (export "set_uop_trace_heads") (param $on i32)
    (global.set $uc_trace (i32.ne (local.get $on) (i32.const 0))))
  (func (export "get_uop_trace_heads") (result i32) (global.get $uc_trace))
  (func (export "set_uop_trace_cut") (param $on i32)
    (global.set $uc_trace_cut (i32.ne (local.get $on) (i32.const 0))))
  ;; chained: the floor of a trace that holds a RET or a chaining call edge
  ;; ($uc_trace_floor; 0 keeps it, as for min and max).
  (func (export "set_uop_trace_limits") (param $min i32) (param $max i32) (param $chained i32)
    (if (local.get $chained) (then (global.set $uc_trace_min_chained (local.get $chained))))
    (if (local.get $min) (then (global.set $uc_trace_min (local.get $min))))
    (if (local.get $max)
      (then (global.set $uc_trace_max
              (select (global.get $UC_MAX_LOOP) (local.get $max)
                      (i32.gt_u (local.get $max) (global.get $UC_MAX_LOOP)))))))
  ;; --aggressive-stack / ?aggressive-stack / aggressiveStack: elide
  ;; push/pop pairs in the programs compiled from now on (drops the rest).
  (func (export "set_aggressive_stack") (param $flag i32)
    (global.set $uc_aggr (i32.ne (local.get $flag) (i32.const 0)))
    (call $uop_flush))
  (func (export "get_aggressive_stack") (result i32) (global.get $uc_aggr))
  ;; --uop-muldiv / --uop-icall / --uop-iat ($uc_muldiv and friends): each
  ;; takes effect for programs compiled from now on (drops the rest).
  (func (export "set_uop_muldiv") (param $flag i32)
    (global.set $uc_muldiv (i32.and (local.get $flag) (i32.const 3)))
    (call $uop_flush))
  (func (export "get_uop_muldiv") (result i32) (global.get $uc_muldiv))
  ;; --no-uop-intx: kinds 36/37/38 (bswap, shld/shrd imm, rol/ror r32) off, from now on
  (func (export "set_uop_intx") (param $flag i32)
    (global.set $uc_intx (i32.ne (local.get $flag) (i32.const 0)))
    (call $uop_flush))
  (func (export "get_uop_intx") (result i32) (global.get $uc_intx))
  (func (export "set_uop_icall") (param $flag i32)
    (global.set $uc_icall (i32.ne (local.get $flag) (i32.const 0)))
    (call $uop_flush))
  (func (export "get_uop_icall") (result i32) (global.get $uc_icall))
  (func (export "set_uop_iat") (param $flag i32)
    (global.set $uc_iat (i32.ne (local.get $flag) (i32.const 0)))
    (call $uop_flush))
  (func (export "get_uop_iat") (result i32) (global.get $uc_iat))
  ;; --uop-icall-retry / --no-uop-icall-retry: from now on (drops the rest,
  ;; and every verdict, so declined heads are judged again)
  (func (export "set_uop_icall_retry") (param $flag i32)
    (global.set $uc_icall_retry (i32.ne (local.get $flag) (i32.const 0)))
    (call $uop_flush_all))
  (func (export "get_uop_icall_retry") (result i32) (global.get $uc_icall_retry))
  ;; --uop-sse: kind 34 for programs compiled from now on (drops the rest).
  (func (export "set_uop_sse") (param $flag i32)
    (global.set $uc_sse (i32.ne (local.get $flag) (i32.const 0)))
    (call $uop_flush))
  (func (export "get_uop_sse") (result i32) (global.get $uc_sse))
  ;; --uop-opt=MASK (07d $uop_opt): every program and verdict goes, since
  ;; the passes change what compiles and what declines.
  ;; An unchanged mask changes nothing (set_uop_opt(0) on a fresh instance is
  ;; the tier as it was: test-uop-opt-identity.js).
  (func (export "set_uop_opt") (param $mask i32)
    ;; 0x800000 is KCALL's (reserved); 0x1000000 up are the spel-compiler
    ;; passes (M2 0x1000000, ...); the sign bit stays clear
    (local.set $mask (i32.and (local.get $mask) (i32.const 0x7FFFFFFF)))
    (if (i32.eq (local.get $mask) (global.get $uop_opt)) (then (return)))
    (global.set $uop_opt (local.get $mask))
    (memory.fill (global.get $UOP_FOLD_WRITTEN) (i32.const 0) (i32.const 256))
    (memory.fill (global.get $UOP_FOLD_PAGES) (i32.const 0) (i32.const 512))
    ;; A1 (0x8000): the main instance's arena follows the bit ($uop_arena_pick
    ;; flushes everything itself when it switches)
    (if (call $uop_arena_pick (local.get $mask)) (then (return)))
    (call $uop_flush_all))
  (func (export "get_uop_opt") (result i32) (global.get $uop_opt))
  ;; --uop-opt2=MASK (07d $uop_opt2): the second mask word, same contract.
  (func (export "set_uop_opt2") (param $mask i32)
    (if (i32.eq (local.get $mask) (global.get $uop_opt2)) (then (return)))
    (global.set $uop_opt2 (local.get $mask))
    (call $uop_grow_end)
    (call $uop_flush_all))
  (func (export "get_uop_opt2") (result i32) (global.get $uop_opt2))
  ;; 0 CHK+branch pairs fused (CHKF), 1 forward pairs left unchecked (COARSE),
  ;; 2 of the fused, those with a flag record moved ahead of the check,
  ;; 3 CHKH sites, 4 CHKH hoists refused because the stub names the temp
  (func (export "uop_opt2_stat") (param $k i32) (result i32)
    (if (i32.eq (local.get $k) (i32.const 4)) (then (return (global.get $uc_n_chkh_ref))))
    (if (i32.eq (local.get $k) (i32.const 2)) (then (return (global.get $uc_n_chkrec))))
    (if (i32.eq (local.get $k) (i32.const 3)) (then (return (global.get $uc_n_chkh))))
    (select (global.get $uc_n_coarse) (global.get $uc_n_chkf) (local.get $k)))
  ;; C2's bounds (--uop-c2=COPIES[:INSNS]): peeled iterations per program
  ;; (0-8) and copies x loop instructions. Programs compiled from now on.
  (func (export "set_uop_c2") (param $copies i32) (param $insns i32)
    (global.set $uc_c2_max (select (i32.const 8) (local.get $copies) (i32.gt_u (local.get $copies) (i32.const 8))))
    (if (local.get $insns) (then (global.set $uc_c2_ins (local.get $insns))))
    (call $uop_flush))
  ;; --uop-sse-native: $uc_ssen_op's native ops for programs compiled from
  ;; now on (drops the rest). Only meaningful with --uop-sse.
  (func (export "set_uop_sse_native") (param $flag i32)
    ;; 2 (--no-uop-sse-packed): only the scalar/logical natives of section 43,
    ;; not section 44's packed arithmetic, SHUFPS and 119 XPMEM
    (global.set $uc_sse_native (select (i32.const 2) (i32.ne (local.get $flag) (i32.const 0))
                                       (i32.eq (local.get $flag) (i32.const 2))))
    (call $uop_flush))
  (func (export "get_uop_sse_native") (result i32) (global.get $uc_sse_native))
  ;; --no-uop-mmx: kind 27 off for programs compiled from now on.
  ;; 0 off, 1 lowered (default), 2 every MMX instruction declined
  ;; (reason 28; the A/B control for the pre-2026-12-10 tier)
  (func (export "set_uop_mmx") (param $flag i32)
    (global.set $uc_mmx (select (i32.const 2) (i32.ne (local.get $flag) (i32.const 0))
                                (i32.eq (local.get $flag) (i32.const 2))))
    (call $uop_flush))
  (func (export "get_uop_mmx") (result i32) (global.get $uc_mmx))
  ;; --no-uop-x87: kind 32, segment prefixes and FWAIT off for programs
  ;; compiled from now on.
  (func (export "set_uop_x87") (param $flag i32)
    (global.set $uc_x87 (i32.ne (local.get $flag) (i32.const 0)))
    (call $uop_flush))
  (func (export "get_uop_x87") (result i32) (global.get $uc_x87))
  ;; --no-uop-x87-native: kind 32 lowers every form to the 88-90 service ops
  ;; (the 20261119 shape) instead of 07d's native 91-107, for programs
  ;; compiled from now on.
  (global $uc_x87_native (mut i32) (i32.const 1))
  (func (export "set_uop_x87_native") (param $flag i32)
    (global.set $uc_x87_native (i32.ne (local.get $flag) (i32.const 0)))
    (call $uop_flush))
  ;; --no-uop-leave: kind 33 off for programs compiled from now on.
  (func (export "set_uop_leave") (param $flag i32)
    (global.set $uc_leave (i32.ne (local.get $flag) (i32.const 0)))
    (call $uop_flush))
  (func (export "get_uop_leave") (result i32) (global.get $uc_leave))
  ;; --no-uop-rep: kind 30 (rep movs/stos -> COPY/FILL) off for programs
  ;; compiled from now on.
  (func (export "set_uop_rep") (param $flag i32)
    (global.set $uc_rep (i32.ne (local.get $flag) (i32.const 0)))
    (call $uop_flush))
  (func (export "get_uop_rep") (result i32) (global.get $uc_rep))
  ;; MMn of this instance's file, for tests.
  ;; The register's 64-bit value without an MMX read's state change (no
  ;; $phys80_own): a clear slot's derived mantissa
  (func (export "get_mmx") (param $i i32) (result i64)
    (local.set $i (i32.and (local.get $i) (i32.const 7)))
    (if (i32.eqz (i32.and (i32.or (global.get $mmx_pend) (global.get $fpu_ext))
                          (i32.shl (i32.const 1) (local.get $i))))
      (then (call $phys80_materialize (local.get $i))))
    (i64.load (i32.add (global.get $mmx_base) (i32.shl (local.get $i) (i32.const 3)))))
  (func (export "set_mmx") (param $i i32) (param $v i64)
    (call $mmx_set (local.get $i) (local.get $v)) (call $mmx_flush))   ;; the host sees eager bytes
  (func (export "uop_decline_count") (param $why i32) (result i32)
    (i32.load (i32.add (i32.add (global.get $UC_MISC) (i32.const 0xC00))
                       (i32.shl (i32.and (local.get $why) (i32.const 63)) (i32.const 2)))))
  (func (export "uop_compile") (param $eip i32) (result i32)
    ;; Pre-arm compilation could otherwise leave an uninstrumented program.
    (global.set $pending_seen (i32.const 1))
    (global.set $pending_compiled_eip (local.get $eip))
    (global.set $pending_compiled_pc (call $uop_compile (local.get $eip)))
    (global.set $pending_compiled_gen (global.get $uop_gen))
    (global.get $pending_compiled_pc))
