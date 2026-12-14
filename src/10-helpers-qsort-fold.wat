  ;; ============================================================
  ;; msvcr70.dll qsort as WAT, the comparator as its µop program
  ;; ============================================================
  ;; docs/uop-tier-design.md §54. UT2003 sorts its render lists every frame
  ;; through msvcr70's qsort, and the µop tier ran that sort's own code --
  ;; its byte-at-a-time swap loops above all -- as 62% of the program µops
  ;; in the benchmark window. Handler 396 ($th_qsort, generated into
  ;; 10-helpers-qsort-fold-gen.wat by tools/gen-qsort-fold.js) runs the very
  ;; same instructions over the guest's registers, flags and stack: the same
  ;; pivot, the same compare and swap order, the same stack of pending
  ;; partitions, so equal keys land where the DLL puts them. Swaps are native
  ;; and width-aware; each `call [esp+N]` enters the game's comparator as its
  ;; compiled µop program, in place, and continues at the return site.
  ;;
  ;; The copy is found by its bytes, never its address: a block whose entry
  ;; dword is qsort's (`mov eax,[esp+8]`) and whose next 11 bytes match is
  ;; checked by FNV-1a over the main piece and the two BBT stubs, and then
  ;; registered (up to 4 copies). Op 396 goes in front of the blocks at the
  ;; entry and at every return site of a call; the threaded code after it is
  ;; the fallback for whatever the driver declines. The uop compiler (07e)
  ;; never lowers a registered copy's bytes, so a program reaching the entry
  ;; exits to it, and the comparator's RET leaves its program at a return
  ;; site's block.
  ;;
  ;; Charging: one block per transfer, as the threaded terminators charge
  ;; ($branch_end_at, $jcc_end): Jcc taken or not, JMP, CALL, RET and every
  ;; iteration of a swap loop. Exact under --branch-clock. Off it, the
  ;; driver also charges the page seam inside the main piece and every cut
  ;; (straight-line code running into a branch target or a swap head), as
  ;; 07e $uc_block_ends charges them; threaded code cuts there only once a
  ;; block has been decoded at the target, so that clock is decode-history
  ;; dependent and the count is a steady-state one (test-qsort-fold: -1.2%
  ;; blocks over its cases), the caveat every program carries. When the
  ;; budget is spent at a transfer it leaves with $eip at the target, as
  ;; $branch_end would stop.
  ;;
  ;; Declines (the threaded block runs): any debug facility, 16-bit code,
  ;; a yield pending, the pending-context observer, DAO, the uop census
  ;; (it counts exits per program), native-store notes or a writer session,
  ;; a negative budget, or a stack window [esp-0x140, esp+0x160) that is not
  ;; one mapped affine span free of store barriers. Inside, a bail leaves at
  ;; the instruction it cannot do (a swap span that is not affine and
  ;; barrier-free, a guest stack index outside the window, #DE), charging
  ;; nothing, and threaded code does that instruction.

  ;; --uop-qsort / --no-uop-qsort (13-exports-style setter below); decode-time
  ;; like the other folds. A snapshot policy global (07d xlat_policy). ON by
  ;; default since 2026-12-13 (§54: UT2003 -3.8% / -5.4% instructions, guest
  ;; memory and frames identical, no regression on six other games).
  (global $uop_qs_fold (mut i32) (i32.const 1))
  ;; registered copies: P (main piece base), 0 = free
  (global $uop_qs_p0 (mut i32) (i32.const 0))
  (global $uop_qs_p1 (mut i32) (i32.const 0))
  (global $uop_qs_p2 (mut i32) (i32.const 0))
  (global $uop_qs_p3 (mut i32) (i32.const 0))
  ;; bumped when a guest write reaches a copy's bytes: a driver across a
  ;; comparator call checks it and leaves
  (global $uop_qs_gen (mut i32) (i32.const 0))
  ;; a swap's last iteration's bytes: [a+k-1] and [a+d+k-1] as it read them
  (global $uop_qs_ba (mut i32) (i32.const 0))
  (global $uop_qs_bd (mut i32) (i32.const 0))
  ;; counters (qsort_fold_stat)
  (global $uop_qs_runs (mut i32) (i32.const 0))      ;; driver entries
  (global $uop_qs_declines (mut i32) (i32.const 0))  ;; gate said no
  (global $uop_qs_calls (mut i32) (i32.const 0))     ;; entered at qsort's entry
  (global $uop_qs_elems (mut i32) (i32.const 0))     ;; sum of num at those
  (global $uop_qs_maxn (mut i32) (i32.const 0))
  (global $uop_qs_width (mut i32) (i32.const 0))     ;; last width
  (global $uop_qs_cmps (mut i32) (i32.const 0))      ;; comparator run as program
  (global $uop_qs_cmp_out (mut i32) (i32.const 0))   ;; no program: left at the target
  (global $uop_qs_cmp_away (mut i32) (i32.const 0))  ;; program left elsewhere
  (global $uop_qs_away_eip (mut i32) (i32.const 0))
  (global $uop_qs_out_at (mut i32) (i32.const 0))
  (global $uop_qs_away_at (mut i32) (i32.const 0))
  (global $uop_qs_away_sp (mut i32) (i32.const 0))
  (global $uop_qs_cmp_ret (mut i32) (i32.const 0))  ;; off the branch clock: the driver ran the RET
  (global $uop_qs_away_esp (mut i32) (i32.const 0))
  (global $uop_qs_away_bud (mut i32) (i32.const 0))
  (global $uop_qs_away_gen (mut i32) (i32.const 0))
  (global $uop_qs_swaps (mut i32) (i32.const 0))     ;; native swap loops
  (global $uop_qs_swap_bytes (mut i32) (i32.const 0))
  (global $uop_qs_bails (mut i32) (i32.const 0))
  (global $uop_qs_regs (mut i32) (i32.const 0))      ;; copies registered
  (global $uop_qs_caller (mut i32) (i32.const 0))    ;; last caller (return address)

  ;; The listing's two pieces: main [P, P+0x306), stubs [P+0xb6b9, +0xf).
  (func $qs_hash (param $ga i32) (param $n i32) (result i32)
    (local $h i32) (local $i i32)
    (local.set $h (i32.const 0x811c9dc5))
    (block $d (loop $l
      (br_if $d (i32.ge_u (local.get $i) (local.get $n)))
      (local.set $h (i32.mul (i32.xor (local.get $h) (call $gl8 (i32.add (local.get $ga) (local.get $i))))
                             (i32.const 0x01000193)))
      (local.set $i (i32.add (local.get $i) (i32.const 1)))
      (br $l)))
    (local.get $h))
  (func $qs_mapped (param $lo i32) (param $n i32) (result i32)
    (i32.and (call $guest_addr_mapped (local.get $lo))
             (call $guest_addr_mapped (i32.add (local.get $lo) (i32.sub (local.get $n) (i32.const 1))))))
  ;; Which registered copy holds $a (in either piece): its P, or 0.
  (func $qs_copy_of (param $a i32) (result i32)
    (local $p i32) (local $i i32)
    (loop $l
      (local.set $p (select (global.get $uop_qs_p0)
                    (select (global.get $uop_qs_p1)
                    (select (global.get $uop_qs_p2) (global.get $uop_qs_p3)
                            (i32.eq (local.get $i) (i32.const 2)))
                            (i32.eq (local.get $i) (i32.const 1)))
                            (i32.eqz (local.get $i))))
      (if (local.get $p)
        (then
          (if (i32.or (i32.lt_u (i32.sub (local.get $a) (local.get $p)) (i32.const 0x306))
                      (i32.lt_u (i32.sub (local.get $a) (i32.add (local.get $p) (i32.const 0xb6b9))) (i32.const 0xf)))
            (then (return (local.get $p))))))
      (local.set $i (i32.add (local.get $i) (i32.const 1)))
      (br_if $l (i32.lt_u (local.get $i) (i32.const 4))))
    (i32.const 0))
  ;; Is $e qsort's entry (not yet registered)? Then register its copy: mark
  ;; its pages as code, so a write reaches $qs_code_write. P, or 0.
  (func $qs_try_reg (param $e i32) (result i32)
    (local $p i32)
    (if (i32.ne (i32.and (local.get $e) (i32.const 0xFFFFF000))
                (i32.and (i32.add (local.get $e) (i32.const 11)) (i32.const 0xFFFFF000)))
      (then (if (i32.eqz (call $qs_mapped (local.get $e) (i32.const 12))) (then (return (i32.const 0))))))
    (if (i32.ne (call $gl32 (local.get $e)) (i32.const 0x0824448b)) (then (return (i32.const 0))))
    (local.set $p (i32.sub (local.get $e) (i32.const 0x1e1)))
    ;; sub esp,0x100 / cmp eax,2 / jb (rel32 back to P+0x38)
    (if (i32.or (i32.ne (call $gl32 (i32.add (local.get $e) (i32.const 4))) (i32.const 0x0100ec81))
                (i32.ne (call $gl32 (i32.add (local.get $e) (i32.const 8))) (i32.const 0xf8830000)))
      (then (return (i32.const 0))))
    (if (i32.eqz (i32.and (call $qs_mapped (local.get $p) (i32.const 0x306))
                          (call $qs_mapped (i32.add (local.get $p) (i32.const 0xb6b9)) (i32.const 0xf))))
      (then (return (i32.const 0))))
    (if (i32.or (i32.ne (call $qs_hash (local.get $p) (i32.const 0x306)) (i32.const 0x8c77e9bd))
                (i32.ne (call $qs_hash (i32.add (local.get $p) (i32.const 0xb6b9)) (i32.const 0xf)) (i32.const 0xd52ae312)))
      (then (return (i32.const 0))))
    (if (i32.eqz (global.get $uop_qs_p0)) (then (global.set $uop_qs_p0 (local.get $p)))
    (else (if (i32.eqz (global.get $uop_qs_p1)) (then (global.set $uop_qs_p1 (local.get $p)))
    (else (if (i32.eqz (global.get $uop_qs_p2)) (then (global.set $uop_qs_p2 (local.get $p)))
    (else (if (i32.eqz (global.get $uop_qs_p3)) (then (global.set $uop_qs_p3 (local.get $p)))
    (else (return (i32.const 0))))))))))
    (call $code_page_mark_span (local.get $p) (i32.add (local.get $p) (i32.const 0x306)))
    (call $code_page_mark_span (i32.add (local.get $p) (i32.const 0xb6b9)) (i32.add (local.get $p) (i32.const 0xb6c8)))
    (global.set $uop_qs_regs (i32.add (global.get $uop_qs_regs) (i32.const 1)))
    (local.get $p))
  ;; Is $a inside a qsort copy (registering one at its entry)? 07e asks for
  ;; every instruction it forms a region over; a program exits there.
  ;; The common case, on every decode and every compiled instruction of a
  ;; game without msvcr70: no copy registered and $a does not start with
  ;; qsort's first dword. One host load (the decoder loads 8 bytes at a block
  ;; entry the same way); a page-crossing entry it misreads is only declined.
  (func $qs_none_at (param $a i32) (result i32)
    (i32.and (i32.eqz (global.get $uop_qs_p0))
             (i32.ne (i32.load (call $g2w (local.get $a))) (i32.const 0x0824448b))))
  (func $qs_at (param $a i32) (result i32)
    (if (i32.or (global.get $code16) (i32.eqz (global.get $uop_qs_fold))) (then (return (i32.const 0))))
    (if (call $qs_none_at (local.get $a)) (then (return (i32.const 0))))
    (if (call $qs_copy_of (local.get $a)) (then (return (i32.const 1))))
    (i32.ne (call $qs_try_reg (local.get $a)) (i32.const 0)))
  ;; From 07-decoder $decode_block, at a block's entry: op 396 (state, then
  ;; P) in front of the blocks the driver starts at. The op index is poisoned
  ;; so no whole-block matcher rewrites the stream from its start.
  (func $qs_emit (param $eip i32)
    (local $p i32) (local $s i32)
    (if (i32.or (i32.or (global.get $code16) (global.get $instruction_watch))
                (i32.eqz (i32.and (global.get $uop_qs_fold) (global.get $uop_enabled))))
      (then (return)))
    (if (call $qs_none_at (local.get $eip)) (then (return)))
    (local.set $p (call $qs_copy_of (local.get $eip)))
    (if (i32.eqz (local.get $p)) (then (local.set $p (call $qs_try_reg (local.get $eip)))))
    (if (i32.eqz (local.get $p)) (then (return)))
    (local.set $s (call $qs_entry_state (i32.sub (local.get $eip) (local.get $p))))
    (if (i32.lt_s (local.get $s) (i32.const 0)) (then (return)))
    (call $te (i32.const 396) (local.get $s))
    (call $te_raw (local.get $p))
    (global.set $op_index_poison (i32.const 1)))
  ;; From 04-cache $invalidate_code_range: a guest write of [ga, ga+len) that
  ;; reached code. One that touches a copy drops every copy's pages and
  ;; forgets them all (a new entry decode registers again if the bytes still
  ;; match); counted in $cache_inval_hits like a retirement.
  (func $qs_code_write (param $ga i32) (param $len i32)
    (local $i i32) (local $p i32) (local $hit i32) (local $q i32)
    (if (i32.eqz (i32.or (i32.or (global.get $uop_qs_p0) (global.get $uop_qs_p1))
                         (i32.or (global.get $uop_qs_p2) (global.get $uop_qs_p3))))
      (then (return)))
    (loop $l
      (local.set $p (select (global.get $uop_qs_p0)
                    (select (global.get $uop_qs_p1)
                    (select (global.get $uop_qs_p2) (global.get $uop_qs_p3)
                            (i32.eq (local.get $i) (i32.const 2)))
                            (i32.eq (local.get $i) (i32.const 1)))
                            (i32.eqz (local.get $i))))
      (if (local.get $p)
        (then
          (if (i32.or
                (i32.and (i32.lt_u (local.get $ga) (i32.add (local.get $p) (i32.const 0x306)))
                         (i32.gt_u (i32.add (local.get $ga) (local.get $len)) (local.get $p)))
                (i32.and (i32.lt_u (local.get $ga) (i32.add (local.get $p) (i32.const 0xb6c8)))
                         (i32.gt_u (i32.add (local.get $ga) (local.get $len)) (i32.add (local.get $p) (i32.const 0xb6b9)))))
            (then (local.set $hit (i32.const 1))))))
      (local.set $i (i32.add (local.get $i) (i32.const 1)))
      (br_if $l (i32.lt_u (local.get $i) (i32.const 4))))
    (if (i32.eqz (local.get $hit)) (then (return)))
    (local.set $i (i32.const 0))
    (loop $l
      (local.set $p (select (global.get $uop_qs_p0)
                    (select (global.get $uop_qs_p1)
                    (select (global.get $uop_qs_p2) (global.get $uop_qs_p3)
                            (i32.eq (local.get $i) (i32.const 2)))
                            (i32.eq (local.get $i) (i32.const 1)))
                            (i32.eqz (local.get $i))))
      (if (local.get $p)
        (then
          (local.set $q (i32.and (local.get $p) (i32.const 0xFFFFF000)))
          (block $d (loop $pl
            (br_if $d (i32.ge_u (local.get $q) (i32.add (local.get $p) (i32.const 0x306))))
            (call $page_dir_drop (local.get $q))
            (local.set $q (i32.add (local.get $q) (i32.const 0x1000)))
            (br $pl)))
          (call $page_dir_drop (i32.and (i32.add (local.get $p) (i32.const 0xb6b9)) (i32.const 0xFFFFF000)))
          (call $page_dir_drop (i32.and (i32.add (local.get $p) (i32.const 0xb6c7)) (i32.const 0xFFFFF000)))))
      (local.set $i (i32.add (local.get $i) (i32.const 1)))
      (br_if $l (i32.lt_u (local.get $i) (i32.const 4))))
    (global.set $uop_qs_p0 (i32.const 0)) (global.set $uop_qs_p1 (i32.const 0))
    (global.set $uop_qs_p2 (i32.const 0)) (global.set $uop_qs_p3 (i32.const 0))
    (global.set $uop_qs_gen (i32.add (global.get $uop_qs_gen) (i32.const 1)))
    (global.set $cache_inval_hits (i32.add (global.get $cache_inval_hits) (i32.const 1))))

  ;; The driver's gate, at op 396: everything that would make $branch_end or
  ;; a µop enter do something other than run on, and the stack window
  ;; [wlo, wlo+0x2a0) as one affine span free of barriers. Its wasm address,
  ;; or 0 to decline. Counts the entry (and at qsort's own entry, the call).
  (func $qs_enter (param $wlo i32) (param $st i32) (result i32)
    (local $wa i32) (local $esp i32) (local $n i32)
    (if (i32.or
          (i32.or (i32.or (global.get $dbg_chain_guard) (global.get $dbg_tier_guard))
                  (i32.or (global.get $code16) (global.get $cs_enabled)))
          (i32.or (i32.or (i32.or (global.get $yield_flag) (global.get $yield_reason))
                          (i32.or (global.get $pending_armed) (global.get $dao_status)))
                  (i32.or (i32.or (global.get $uop_census) (global.get $native_store_on))
                          (i32.or (i32.lt_s (global.get $block_budget) (i32.const 0))
                                  (i32.eqz (global.get $uop_enabled))))))
      (then (global.set $uop_qs_declines (i32.add (global.get $uop_qs_declines) (i32.const 1)))
            (return (i32.const 0))))
    (if (i32.atomic.load offset=4 (global.get $WRITER_SESSION))
      (then (global.set $uop_qs_declines (i32.add (global.get $uop_qs_declines) (i32.const 1)))
            (return (i32.const 0))))
    (local.set $wa (call $g2w_affine_span (local.get $wlo) (i32.const 0x2a0)))
    (if (i32.or (i32.or (i32.eq (local.get $wa) (global.get $NULL_SENTINEL))
                        (i32.eqz (call $uop_bulk_span_ok (local.get $wlo) (i32.const 0x2a0) (i32.const 1))))
                (i32.or (call $shared_heap_address (local.get $wlo))
                        (call $shared_heap_address (i32.add (local.get $wlo) (i32.const 0x29f)))))
      (then (global.set $uop_qs_declines (i32.add (global.get $uop_qs_declines) (i32.const 1)))
            (return (i32.const 0))))
    (global.set $uop_qs_runs (i32.add (global.get $uop_qs_runs) (i32.const 1)))
    ;; qsort's entry: [esp] caller, [esp+8] num, [esp+0xc] width
    (if (i32.eq (local.get $st) (call $qs_entry_state (i32.const 0x1e1)))
      (then
        (local.set $esp (i32.add (local.get $wlo) (i32.const 0x140)))
        (local.set $n (i32.load offset=0x148 (local.get $wa)))
        (global.set $uop_qs_calls (i32.add (global.get $uop_qs_calls) (i32.const 1)))
        (global.set $uop_qs_elems (i32.add (global.get $uop_qs_elems) (local.get $n)))
        (if (i32.gt_u (local.get $n) (global.get $uop_qs_maxn)) (then (global.set $uop_qs_maxn (local.get $n))))
        (global.set $uop_qs_width (i32.load offset=0x14c (local.get $wa)))
        (global.set $uop_qs_caller (i32.load offset=0x140 (local.get $wa)))))
    (local.get $wa))
  (func $qs_leave (param $bail i32)
    (if (local.get $bail) (then (global.set $uop_qs_bails (i32.add (global.get $uop_qs_bails) (i32.const 1))))))

  ;; IMUL r32,r/m32 and SHR r32,1 as their threaded handlers leave the flags
  ;; (06b $th_imul_r_r; 05-alu $do_shift type 5, $set_flags_basic_shift).
  (func $qs_imul (param $a i32) (param $b i32) (result i32)
    (local $full i64) (local $low i32)
    (local.set $full (i64.mul (i64.extend_i32_s (local.get $a)) (i64.extend_i32_s (local.get $b))))
    (local.set $low (i32.wrap_i64 (local.get $full)))
    (global.set $flag_op (i32.const 6))
    (global.set $flag_sign_shift (i32.const 31))
    (global.set $flag_b (i64.ne (local.get $full) (i64.extend_i32_s (local.get $low))))
    (global.set $flag_res (local.get $low))
    (local.get $low))
  (func $qs_shr1 (param $v i32) (result i32)
    (local $r i32)
    (local.set $r (i32.shr_u (local.get $v) (i32.const 1)))
    (call $set_flags_basic_shift (local.get $r) (i32.and (local.get $v) (i32.const 1))
      (i32.ne (i32.and (local.get $v) (i32.const 0x80000000)) (i32.const 0)))
    (local.get $r))

  ;; k iterations of a swap loop's body at a (x = [a+j]; y = [a+j+d];
  ;; [a+j+d] = x; [a+j] = y), leaving the last x, y in $uop_qs_ba/bd. 0 when
  ;; a span is not one affine mapping, mapped and free of store barriers
  ;; (nothing written); the loop is then left to threaded code.
  (func $qs_swap (param $a i32) (param $d i32) (param $k i32) (result i32)
    (local $b i32) (local $wa i32) (local $wb i32) (local $i i32) (local $x i32) (local $y i32) (local $v i64)
    (local.set $b (i32.add (local.get $a) (local.get $d)))
    (local.set $wa (call $g2w_affine_span (local.get $a) (local.get $k)))
    (local.set $wb (call $g2w_affine_span (local.get $b) (local.get $k)))
    (if (i32.or (i32.or (i32.eq (local.get $wa) (global.get $NULL_SENTINEL))
                        (i32.eq (local.get $wb) (global.get $NULL_SENTINEL)))
                (i32.or (i32.or (call $shared_heap_address (local.get $a))
                                (call $shared_heap_address (i32.add (local.get $a) (i32.sub (local.get $k) (i32.const 1)))))
                        (i32.or (call $shared_heap_address (local.get $b))
                                (call $shared_heap_address (i32.add (local.get $b) (i32.sub (local.get $k) (i32.const 1)))))))
      (then (return (i32.const 0))))
    (if (i32.eqz (i32.and (call $uop_bulk_span_ok (local.get $a) (local.get $k) (i32.const 1))
                          (call $uop_bulk_span_ok (local.get $b) (local.get $k) (i32.const 1))))
      (then (return (i32.const 0))))
    (global.set $uop_qs_swap_bytes (i32.add (global.get $uop_qs_swap_bytes) (local.get $k)))
    (if (i32.and (i32.ge_u (local.get $d) (local.get $k))
                 (i32.ge_u (i32.sub (i32.const 0) (local.get $d)) (local.get $k)))
      (then
        ;; disjoint: what the last iteration reads is what was there
        (local.set $i (i32.sub (local.get $k) (i32.const 1)))
        (global.set $uop_qs_ba (i32.load8_u (i32.add (local.get $wa) (local.get $i))))
        (global.set $uop_qs_bd (i32.load8_u (i32.add (local.get $wb) (local.get $i))))
        (local.set $i (i32.const 0))
        (block $d8 (loop $l8
          (br_if $d8 (i32.gt_u (i32.add (local.get $i) (i32.const 8)) (local.get $k)))
          (local.set $v (i64.load (i32.add (local.get $wa) (local.get $i))))
          (i64.store (i32.add (local.get $wa) (local.get $i)) (i64.load (i32.add (local.get $wb) (local.get $i))))
          (i64.store (i32.add (local.get $wb) (local.get $i)) (local.get $v))
          (local.set $i (i32.add (local.get $i) (i32.const 8)))
          (br $l8)))
        (block $d1 (loop $l1
          (br_if $d1 (i32.ge_u (local.get $i) (local.get $k)))
          (local.set $x (i32.load8_u (i32.add (local.get $wa) (local.get $i))))
          (i32.store8 (i32.add (local.get $wa) (local.get $i)) (i32.load8_u (i32.add (local.get $wb) (local.get $i))))
          (i32.store8 (i32.add (local.get $wb) (local.get $i)) (local.get $x))
          (local.set $i (i32.add (local.get $i) (i32.const 1)))
          (br $l1)))
        (return (i32.const 1))))
    ;; overlapping (or d = 0): byte by byte in the guest's order
    (block $d (loop $l
      (br_if $d (i32.ge_u (local.get $i) (local.get $k)))
      (local.set $x (i32.load8_u (i32.add (local.get $wa) (local.get $i))))
      (local.set $y (i32.load8_u (i32.add (local.get $wb) (local.get $i))))
      (i32.store8 (i32.add (local.get $wb) (local.get $i)) (local.get $x))
      (i32.store8 (i32.add (local.get $wa) (local.get $i)) (local.get $y))
      (local.set $i (i32.add (local.get $i) (i32.const 1)))
      (br $l)))
    (global.set $uop_qs_ba (local.get $x))
    (global.set $uop_qs_bd (local.get $y))
    (i32.const 1))

  ;; The comparator at $t: the program its enter op would run (the very
  ;; tests 07d $uop_ret_chain makes for a RET into a head), or 0.
  (func $qs_cmp_prog (param $t i32) (result i32)
    (local $pc i32)
    (local.set $pc (call $uop_ret_chain (local.get $t)))
    (if (i32.eqz (local.get $pc))
      (then (global.set $uop_qs_cmp_out (i32.add (global.get $uop_qs_cmp_out) (i32.const 1)))
            (global.set $uop_qs_out_at (local.get $t))))
    (local.get $pc))
  ;; After the comparator's program ran from budget b1's caller: what
  ;; $th_uop_enter does after $uop_run (the census aside, which declines the
  ;; driver), then 0 to go on at the return site (it got there, ESP as the
  ;; call left it, the copy unchanged), 1 to end the batch (EXITB), or 2 to
  ;; leave through $branch_end with the block it will charge added back, or
  ;; 3 when the program stopped on the comparator's RET and the driver ran
  ;; it: off the branch clock a program's RET is not lowered (07e
  ;; $uc_retx_on) and the program deopts to it. Leaving there, $branch_end
  ;; would charge entering the RET's block, and the RET its transfer to the
  ;; return site, where op 396 enters again: two blocks, so with b1 >= 1 the
  ;; driver pops the return address and goes on with b1-1 (the caller
  ;; subtracts the one of answer 3; b1 is the first).
  (func $qs_cmp_after (param $t i32) (param $b1 i32) (param $ret i32) (param $esp i32) (param $gen i32) (result i32)
    (local $op i32)
    (global.set $uop_qs_cmps (i32.add (global.get $uop_qs_cmps) (i32.const 1)))
    (global.set $uop_xwork (i32.const 0))
    (if (global.get $uop_icg_retire)
      (then
        (global.set $uop_icg_retire (i32.const 0))
        (global.set $uop_icg_mkills (i32.add (global.get $uop_icg_mkills) (i32.const 1)))
        (local.set $op (call $uop_map_get (local.get $t)))
        (if (local.get $op)
          (then
            (if (i32.and (call $uop_live (local.get $op))
                         (i32.eq (i32.load offset=4 (local.get $op)) (local.get $t)))
              (then
                (call $uop_kill (local.get $op))
                (call $uop_drop_ranges (local.get $op))
                (i32.store offset=16 (local.get $op) (i32.const 0))))))))
    (if (global.get $uop_bexit)
      (then
        (global.set $uop_bexit (i32.const 0))
        (global.set $block_budget (i32.const 0))
        (return (i32.const 1))))
    (if (i32.and
          (i32.and (i32.eq (global.get $eip) (local.get $ret))
                   (i32.eq (i32.load offset=16 (global.get $reg_base)) (local.get $esp)))
          (i32.and (i32.ge_s (local.get $b1) (i32.const 0))
                   (i32.eq (global.get $uop_qs_gen) (local.get $gen))))
      (then (return (i32.const 0))))
    (if (i32.and
          (i32.and (i32.eqz (global.get $branch_clock))
                   (i32.and (i32.ge_s (local.get $b1) (i32.const 1))
                            (i32.eq (global.get $uop_qs_gen) (local.get $gen))))
          (i32.and (i32.eq (i32.load offset=16 (global.get $reg_base)) (i32.sub (local.get $esp) (i32.const 4)))
                   (i32.eq (call $gl8 (global.get $eip)) (i32.const 0xC3))))
      (then
        (if (i32.eq (call $gl32 (i32.sub (local.get $esp) (i32.const 4))) (local.get $ret))
          (then
            (i32.store offset=16 (global.get $reg_base) (local.get $esp))
            (global.set $eip (local.get $ret))
            (global.set $uop_qs_cmp_ret (i32.add (global.get $uop_qs_cmp_ret) (i32.const 1)))
            (return (i32.const 3))))))
    (global.set $uop_qs_cmp_away (i32.add (global.get $uop_qs_cmp_away) (i32.const 1)))
    (global.set $uop_qs_away_at (global.get $eip))
    (global.set $uop_qs_away_sp (i32.sub (i32.load offset=16 (global.get $reg_base)) (local.get $esp)))
    (if (i32.ne (global.get $eip) (local.get $ret))
      (then (global.set $uop_qs_away_eip (i32.add (global.get $uop_qs_away_eip) (i32.const 1))))
    (else (if (i32.ne (i32.load offset=16 (global.get $reg_base)) (local.get $esp))
      (then (global.set $uop_qs_away_esp (i32.add (global.get $uop_qs_away_esp) (i32.const 1))))
    (else (if (i32.lt_s (local.get $b1) (i32.const 0))
      (then (global.set $uop_qs_away_bud (i32.add (global.get $uop_qs_away_bud) (i32.const 1))))
      (else (global.set $uop_qs_away_gen (i32.add (global.get $uop_qs_away_gen) (i32.const 1)))))))))
    (global.set $block_budget (i32.add (local.get $b1) (i32.const 1)))
    (i32.const 2))

  (func (export "set_uop_qsort") (param $on i32)
    (global.set $uop_qs_fold (i32.ne (local.get $on) (i32.const 0))))
  (func (export "get_uop_qsort") (result i32) (global.get $uop_qs_fold))
  ;; 0 runs, 1 declines, 2 calls (entered at qsort's entry), 3 elements, 4
  ;; largest num, 5 last width, 6 comparator runs as a program, 7 no
  ;; program (left at it), 8 program left elsewhere, 9 native swaps, 10 swap
  ;; bytes, 11 bails, 12 copies registered, 13 last caller, 14-17 the
  ;; program left elsewhere: EIP not the return site / ESP / budget spent / copy dropped,
  ;; 18 the driver ran the RET a program stopped on (off the branch clock),
  ;; 19/20 the last EIP a program left at and its ESP less the expected one,
  ;; 21 the last comparator that had no program
  (func (export "qsort_fold_stat") (param $k i32) (result i32)
    (if (i32.eq (local.get $k) (i32.const 0)) (then (return (global.get $uop_qs_runs))))
    (if (i32.eq (local.get $k) (i32.const 1)) (then (return (global.get $uop_qs_declines))))
    (if (i32.eq (local.get $k) (i32.const 2)) (then (return (global.get $uop_qs_calls))))
    (if (i32.eq (local.get $k) (i32.const 3)) (then (return (global.get $uop_qs_elems))))
    (if (i32.eq (local.get $k) (i32.const 4)) (then (return (global.get $uop_qs_maxn))))
    (if (i32.eq (local.get $k) (i32.const 5)) (then (return (global.get $uop_qs_width))))
    (if (i32.eq (local.get $k) (i32.const 6)) (then (return (global.get $uop_qs_cmps))))
    (if (i32.eq (local.get $k) (i32.const 7)) (then (return (global.get $uop_qs_cmp_out))))
    (if (i32.eq (local.get $k) (i32.const 8)) (then (return (global.get $uop_qs_cmp_away))))
    (if (i32.eq (local.get $k) (i32.const 9)) (then (return (global.get $uop_qs_swaps))))
    (if (i32.eq (local.get $k) (i32.const 10)) (then (return (global.get $uop_qs_swap_bytes))))
    (if (i32.eq (local.get $k) (i32.const 11)) (then (return (global.get $uop_qs_bails))))
    (if (i32.eq (local.get $k) (i32.const 12)) (then (return (global.get $uop_qs_regs))))
    (if (i32.eq (local.get $k) (i32.const 13)) (then (return (global.get $uop_qs_caller))))
    (if (i32.eq (local.get $k) (i32.const 14)) (then (return (global.get $uop_qs_away_eip))))
    (if (i32.eq (local.get $k) (i32.const 15)) (then (return (global.get $uop_qs_away_esp))))
    (if (i32.eq (local.get $k) (i32.const 16)) (then (return (global.get $uop_qs_away_bud))))
    (if (i32.eq (local.get $k) (i32.const 17)) (then (return (global.get $uop_qs_away_gen))))
    (if (i32.eq (local.get $k) (i32.const 18)) (then (return (global.get $uop_qs_cmp_ret))))
    (if (i32.eq (local.get $k) (i32.const 19)) (then (return (global.get $uop_qs_away_at))))
    (if (i32.eq (local.get $k) (i32.const 20)) (then (return (global.get $uop_qs_away_sp))))
    (if (i32.eq (local.get $k) (i32.const 21)) (then (return (global.get $uop_qs_out_at))))
    (i32.const 0))
