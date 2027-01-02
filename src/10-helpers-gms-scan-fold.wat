  ;; ============================================================
  ;; GAME MAKER: STUDIO 1.x INSTANCE SCANS: ids 40-41 of the "D" fold
  ;; ============================================================
  ;; The C++ runner (Studio 1.x; the Delphi ones are 10-helpers-delphi-fold's
  ;; and 10-helpers-gm-scan-fold's) spends most of a busy room in two loops
  ;; over the room's instances that throw nearly every one of them away.
  ;;
  ;; 40, the event pass: run event (type, sub) on every live instance whose
  ;; object, or an ancestor, defines it.
  ;;   L: cmp byte [esi+a],0; jnz N          deactivated
  ;;      cmp byte [esi+a+1],0; jnz N        marked
  ;;      cmp byte [esi+a-3],0; jz N
  ;;      mov ecx,[esi+p]; test ecx,ecx; jz N          its object
  ;;      push edi (sub); push ebp|ebx (type); call EXISTS; test al,al; jz N
  ;;      (run it)
  ;;   N: mov esi,[esi+n]; test esi,esi; jnz L
  ;; EXISTS walks the object and its parents: event [o+type*8+0x50][sub]
  ;; below the count [o+type*8+0x4C], with code at +8; the parent index at
  ;; +0xC, found in the object hash map by two lookups (is it there, get
  ;; it). EXISTS and both lookups are byte for byte the same in all six
  ;; Studio programs of the corpus; a, p, n and the registers are read from
  ;; the loop, which differ. (Five of the six have this loop, one or two
  ;; copies; Verminian Trap's has type and sub built in and is not folded.)
  ;;
  ;; 41, the collision scan: a point (x, y) against every instance of an
  ;; object's list (Studio 1.4.9999's layout).
  ;;   L: test edi,edi; jz X; mov esi,[edi+8]; test esi,esi; jz X
  ;;      [cmp byte [ebp+1C],0; jz A; cmp esi,[ebp+8]; jz L]          (notme)
  ;;   A: cmp byte [esi+68],0; jnz L; cmp byte [esi+69],0; jnz L
  ;;      push precise, y, x; call BOX; test al,al; jz L; (hit)
  ;; BOX asks for the sprite's skeleton (none unless its type is 2), then
  ;; compares the bbox: right+1, left, bottom+1, top, in that order.
  ;;
  ;; Natively: every trip that ends at its loop head with nothing found. A
  ;; trip that would find something, a stale bbox, a skeleton, a NaN point,
  ;; a valid x87 slot where the call pushes, a read $gmf_xl will not vouch
  ;; for, the budget or $GMF_CHUNK stop it at L before that trip; with no
  ;; trip done it falls back. Everything 10-helpers-delphi-fold says about
  ;; exactness, threads and code writes holds here.
  ;;
  ;; Op word of 40: bit 8 p is a disp32, 9 type is in EBP (else EBX), 16-31
  ;; N's offset. Of 41: bit 8 notme. --gm-fold bit 12 the event pass, bit 13
  ;; the collision scan.

  ;; run to the end / fallen back / stopped at the head, trips: 40, then 41
  (global $gms_en (mut i32) (i32.const 0)) (global $gms_ef (mut i32) (i32.const 0))
  (global $gms_ep (mut i32) (i32.const 0)) (global $gms_et (mut i32) (i32.const 0))
  (global $gms_cn (mut i32) (i32.const 0)) (global $gms_cf (mut i32) (i32.const 0))
  (global $gms_cp (mut i32) (i32.const 0)) (global $gms_ct (mut i32) (i32.const 0))
  ;; the deepest parent chain and the longest hash chain walked natively
  (global $GMS_WALK_MAX i32 (i32.const 64))
  (func $gms_stat (param $k i32) (result i32)
    (if (i32.eqz (local.get $k)) (then (return (global.get $gms_en))))
    (if (i32.eq (local.get $k) (i32.const 1)) (then (return (global.get $gms_ef))))
    (if (i32.eq (local.get $k) (i32.const 2)) (then (return (global.get $gms_ep))))
    (if (i32.eq (local.get $k) (i32.const 3)) (then (return (global.get $gms_et))))
    (if (i32.eq (local.get $k) (i32.const 4)) (then (return (global.get $gms_cn))))
    (if (i32.eq (local.get $k) (i32.const 5)) (then (return (global.get $gms_cf))))
    (if (i32.eq (local.get $k) (i32.const 6)) (then (return (global.get $gms_cp))))
    (if (i32.eq (local.get $k) (i32.const 7)) (then (return (global.get $gms_ct))))
    (i32.const 0))

  ;; ---- recognition ---------------------------------------------------------
  ;; Is FNV-1a of [ga, ga+n) h, the dwords at the offsets in $m (one byte
  ;; each, low first, ascending, 0 ends) left out: rel32s and absolutes?
  (func $gms_sig (param $ga i32) (param $n i32) (param $m i32) (param $want i32) (result i32)
    (local $h i32) (local $i i32)
    (local.set $h (i32.const 0x811c9dc5))
    (block $d (loop $l
      (br_if $d (i32.ge_u (local.get $i) (local.get $n)))
      (if (i32.and (i32.ne (local.get $m) (i32.const 0))
                   (i32.eq (local.get $i) (i32.and (local.get $m) (i32.const 0xFF))))
        (then (local.set $m (i32.shr_u (local.get $m) (i32.const 8)))
              (local.set $i (i32.add (local.get $i) (i32.const 4)))
              (br $l)))
      (local.set $h (i32.mul (i32.xor (local.get $h) (call $gl8 (i32.add (local.get $ga) (local.get $i))))
                             (i32.const 0x01000193)))
      (local.set $i (i32.add (local.get $i) (i32.const 1)))
      (br $l)))
    (i32.eq (local.get $h) (local.get $want)))
  ;; EXISTS and its two lookups, on one object map.
  (func $gms_exists_ok (param $f i32) (result i32)
    (local $x i32) (local $g i32)
    (if (i32.eqz (call $gms_sig (local.get $f) (i32.const 0x61) (i32.const 0x4636) (i32.const 0xb8b9d702)))
      (then (return (i32.const 0))))
    (local.set $x (call $d_rel (local.get $f) (i32.const 0x36)))
    (local.set $g (call $d_rel (local.get $f) (i32.const 0x46)))
    (if (i32.eqz (call $gms_sig (local.get $x) (i32.const 0x2F) (i32.const 1) (i32.const 0x3670aca2)))
      (then (return (i32.const 0))))
    (if (i32.eqz (call $gms_sig (local.get $g) (i32.const 0x2A) (i32.const 1) (i32.const 0xac6e42ed)))
      (then (return (i32.const 0))))
    (i32.eq (call $gl32 (i32.add (local.get $x) (i32.const 1))) (call $gl32 (i32.add (local.get $g) (i32.const 1)))))
  ;; BOX as far as its compares go, its skeleton query and that one's two
  ;; sprite lookups, on one sprite table.
  (func $gms_box_ok (param $f i32) (result i32)
    (local $s i32) (local $v i32) (local $u i32)
    (if (i32.eqz (call $gms_sig (local.get $f) (i32.const 0x13) (i32.const 9) (i32.const 0x05ca1daf)))
      (then (return (i32.const 0))))
    (if (i32.eqz (call $gms_sig (i32.add (local.get $f) (i32.const 0x7F)) (i32.const 0x93) (i32.const 0x0B) (i32.const 0x5f772de3)))
      (then (return (i32.const 0))))
    (if (i32.eqz (call $gms_sig (i32.add (local.get $f) (i32.const 0x276)) (i32.const 0x0C) (i32.const 0) (i32.const 0x87fd4ce1)))
      (then (return (i32.const 0))))
    (local.set $s (call $d_rel (local.get $f) (i32.const 9)))
    (if (i32.eqz (call $gms_sig (local.get $s) (i32.const 0x58) (i32.const 0x402D1203) (i32.const 0xc3776500)))
      (then (return (i32.const 0))))
    (if (i32.eqz (call $gms_sig (i32.add (local.get $s) (i32.const 0x87)) (i32.const 0x18) (i32.const 0) (i32.const 0xee15cb65)))
      (then (return (i32.const 0))))
    (local.set $v (call $d_rel (local.get $s) (i32.const 0x2D)))
    (local.set $u (call $d_rel (local.get $s) (i32.const 0x40)))
    (if (i32.eqz (call $gms_sig (local.get $v) (i32.const 0x22) (i32.const 0x120A) (i32.const 0x72533a26)))
      (then (return (i32.const 0))))
    (if (i32.eqz (call $gms_sig (local.get $u) (i32.const 0x1D) (i32.const 0x120A) (i32.const 0x2df8227f)))
      (then (return (i32.const 0))))
    (i32.and (i32.eq (call $gl32 (i32.add (local.get $v) (i32.const 0x0A))) (call $gl32 (i32.add (local.get $u) (i32.const 0x0A))))
             (i32.eq (call $gl32 (i32.add (local.get $v) (i32.const 0x12))) (call $gl32 (i32.add (local.get $u) (i32.const 0x12))))))
  ;; The event pass whose head is $eip: its op word, or 0.
  (func $gms_ev_at (param $eip i32) (result i32)
    (local $op i32) (local $a i32) (local $t i32) (local $x i32)
    (global.set $g7_p (local.get $eip))
    (global.set $g7_to (i32.const 0))
    (local.set $op (i32.const 40))
    (local.set $a (call $gl8 (i32.add (local.get $eip) (i32.const 2))))
    (if (i32.gt_u (i32.sub (local.get $a) (i32.const 3)) (i32.const 0x7B)) (then (return (i32.const 0))))
    (if (i32.eqz (call $g7_is (i32.or (i32.const 0x7E80) (i32.shl (local.get $a) (i32.const 16))) (i32.const 4))) (then (return (i32.const 0))))
    (if (i32.eqz (call $g7_jcc (i32.const 5))) (then (return (i32.const 0))))
    (if (i32.ne (global.get $g7_p) (i32.add (local.get $eip) (i32.const 6))) (then (return (i32.const 0))))
    (if (i32.eqz (call $g7_is (i32.or (i32.const 0x7E80) (i32.shl (i32.add (local.get $a) (i32.const 1)) (i32.const 16))) (i32.const 4))) (then (return (i32.const 0))))
    (if (i32.eqz (call $g7_jcc (i32.const 5))) (then (return (i32.const 0))))
    (if (i32.eqz (call $g7_is (i32.or (i32.const 0x7E80) (i32.shl (i32.sub (local.get $a) (i32.const 3)) (i32.const 16))) (i32.const 4))) (then (return (i32.const 0))))
    (if (i32.eqz (call $g7_jcc (i32.const 4))) (then (return (i32.const 0))))
    (if (i32.ne (global.get $g7_p) (i32.add (local.get $eip) (i32.const 18))) (then (return (i32.const 0))))
    (if (call $g7_is (i32.const 0x4E8B) (i32.const 2))
      (then (global.set $g7_p (i32.add (global.get $g7_p) (i32.const 1))))
      (else
        (if (i32.eqz (call $g7_is (i32.const 0x8E8B) (i32.const 2))) (then (return (i32.const 0))))
        (local.set $op (i32.or (local.get $op) (i32.const 0x100)))
        (global.set $g7_p (i32.add (global.get $g7_p) (i32.const 4)))))
    (if (i32.eqz (call $g7_is (i32.const 0xC985) (i32.const 2))) (then (return (i32.const 0))))
    (if (i32.eqz (call $g7_jcc (i32.const 4))) (then (return (i32.const 0))))
    (if (call $g7_is (i32.const 0xE85557) (i32.const 3))
      (then (local.set $op (i32.or (local.get $op) (i32.const 0x200))))
      (else (if (i32.eqz (call $g7_is (i32.const 0xE85357) (i32.const 3))) (then (return (i32.const 0))))))
    (local.set $t (call $d_rel (global.get $g7_p) (i32.const 0)))
    (global.set $g7_p (i32.add (global.get $g7_p) (i32.const 4)))
    (if (i32.eqz (call $g7_is (i32.const 0xC084) (i32.const 2))) (then (return (i32.const 0))))
    (if (i32.eqz (call $g7_jcc (i32.const 4))) (then (return (i32.const 0))))
    ;; N, and the back edge to L
    (local.set $x (i32.sub (global.get $g7_to) (local.get $eip)))
    (if (i32.or (i32.lt_u (global.get $g7_to) (global.get $g7_p)) (i32.gt_u (local.get $x) (i32.const 0x1000)))
      (then (return (i32.const 0))))
    (global.set $g7_p (global.get $g7_to))
    (if (i32.eqz (call $g7_is (i32.const 0xB68B) (i32.const 2))) (then (return (i32.const 0))))
    (global.set $g7_p (i32.add (global.get $g7_p) (i32.const 4)))
    (if (i32.eqz (call $g7_is (i32.const 0xF685) (i32.const 2))) (then (return (i32.const 0))))
    (global.set $g7_to (local.get $eip))
    (if (i32.eqz (call $g7_jcc (i32.const 5))) (then (return (i32.const 0))))
    (if (i32.eqz (call $gms_exists_ok (local.get $t))) (then (return (i32.const 0))))
    (i32.or (local.get $op) (i32.shl (local.get $x) (i32.const 16))))
  ;; The collision scan whose head is $eip: its op word, or 0.
  (func $gms_box_at (param $eip i32) (result i32)
    (local $op i32) (local $r i32)
    (local.set $op (i32.const 0x129))
    (local.set $r (i32.const 0x43))
    (if (i32.eqz (call $gms_sig (local.get $eip) (i32.const 0x4B) (i32.const 0x43) (i32.const 0x8fe9dc63)))
      (then
        (local.set $op (i32.const 41))
        (local.set $r (i32.const 0x36))
        (if (i32.eqz (call $gms_sig (local.get $eip) (i32.const 0x3E) (i32.const 0x36) (i32.const 0x157b72d5)))
          (then (return (i32.const 0))))))
    (select (local.get $op) (i32.const 0) (call $gms_box_ok (call $d_rel (local.get $eip) (local.get $r)))))
  ;; The op word for a loop whose head is $eip, whose first dword is $w.
  (func $gms_at (param $eip i32) (param $w i32) (result i32)
    (if (i32.and (i32.eq (i32.and (local.get $w) (i32.const 0xFF00FFFF)) (i32.const 0x7E80))
                 (i32.ne (i32.and (global.get $gm_fold) (i32.const 0x1000)) (i32.const 0)))
      (then (return (call $gms_ev_at (local.get $eip)))))
    (if (i32.and (i32.eq (local.get $w) (i32.const 0x840FFF85))
                 (i32.ne (i32.and (global.get $gm_fold) (i32.const 0x2000)) (i32.const 0)))
      (then (return (call $gms_box_at (local.get $eip)))))
    (i32.const 0))
  (func $gms_reg (param $ga i32) (param $n i32) (result i32)
    (call $dfold_reg (local.get $ga) (i32.add (local.get $ga) (local.get $n))))
  ;; $dfold_op's: the same, every body it rests on registered; 0 = no room.
  (func $gms_op (param $eip i32) (result i32)
    (local $op i32) (local $f i32) (local $s i32)
    (local.set $op (call $gms_at (local.get $eip) (call $gl32 (local.get $eip))))
    (if (i32.eqz (local.get $op)) (then (return (i32.const 0))))
    (if (i32.eq (i32.and (local.get $op) (i32.const 0xFF)) (i32.const 40))
      (then
        (if (i32.eqz (call $gms_reg (local.get $eip) (i32.add (i32.shr_u (local.get $op) (i32.const 16)) (i32.const 14))))
          (then (return (i32.const 0))))
        (local.set $f (call $gms_callee (local.get $op) (local.get $eip)))
        (if (i32.eqz (call $gms_reg (local.get $f) (i32.const 0x61))) (then (return (i32.const 0))))
        (if (i32.eqz (call $gms_reg (call $d_rel (local.get $f) (i32.const 0x36)) (i32.const 0x2F))) (then (return (i32.const 0))))
        (return (select (local.get $op) (i32.const 0)
          (call $gms_reg (call $d_rel (local.get $f) (i32.const 0x46)) (i32.const 0x2A))))))
    (if (i32.eqz (call $gms_reg (local.get $eip) (i32.const 0x4B))) (then (return (i32.const 0))))
    (local.set $f (call $gms_callee (local.get $op) (local.get $eip)))
    (if (i32.eqz (call $gms_reg (local.get $f) (i32.const 0x282))) (then (return (i32.const 0))))
    (local.set $s (call $d_rel (local.get $f) (i32.const 9)))
    (if (i32.eqz (call $gms_reg (local.get $s) (i32.const 0x9F))) (then (return (i32.const 0))))
    (if (i32.eqz (call $gms_reg (call $d_rel (local.get $s) (i32.const 0x2D)) (i32.const 0x22))) (then (return (i32.const 0))))
    (select (local.get $op) (i32.const 0)
      (call $gms_reg (call $d_rel (local.get $s) (i32.const 0x40)) (i32.const 0x1D))))
  ;; EXISTS / BOX of the loop at $entry
  (func $gms_callee (param $op i32) (param $entry i32) (result i32)
    (local $b i32)
    (local.set $b (i32.and (i32.shr_u (local.get $op) (i32.const 8)) (i32.const 1)))
    (if (i32.eq (i32.and (local.get $op) (i32.const 0xFF)) (i32.const 40))
      (then (return (call $d_rel (local.get $entry) (select (i32.const 31) (i32.const 28) (local.get $b))))))
    (call $d_rel (local.get $entry) (select (i32.const 0x43) (i32.const 0x36) (local.get $b))))
  ;; the first instruction's length, and the fallback that performs it
  (func $gms_k (param $op i32) (result i32)
    (select (i32.const 4) (i32.const 2) (i32.eq (i32.and (local.get $op) (i32.const 0xFF)) (i32.const 40))))
  (func $gms_first (param $op i32) (param $entry i32) (result i32)
    (local $v i32)
    (if (i32.eq (i32.and (local.get $op) (i32.const 0xFF)) (i32.const 40))
      (then                                                 ;; cmp byte [esi+a],0
        (global.set $gms_ef (i32.add (global.get $gms_ef) (i32.const 1)))
        (local.set $v (call $gl8 (i32.add (i32.load offset=24 (global.get $reg_base))
                                          (call $gl8 (i32.add (local.get $entry) (i32.const 2))))))
        (call $set_flags_sub (local.get $v) (i32.const 0) (local.get $v))
        (global.set $flag_sign_shift (i32.const 7)))
      (else                                                 ;; test edi,edi
        (global.set $gms_cf (i32.add (global.get $gms_cf) (i32.const 1)))
        (call $set_flags_logic (i32.load offset=28 (global.get $reg_base)))))
    (i32.add (local.get $entry) (call $gms_k (local.get $op))))

  ;; ---- the native loops ----------------------------------------------------
  ;; The dword (byte) at guest GA. The direct window is one span, $gd = wasm -
  ;; guest over it and $gl the last wasm address a dword may start at (as
  ;; $gl32); anything else goes through $gmf_xl, which sets $gmf_bad when it
  ;; will not vouch for the read. Locals $gx $gd $gl.
  (defmacro (gms-wa $GA)
    (block (result i32)
      (local.set $gx (i32.add $GA (local.get $gd)))
      (if (i32.gt_u (local.get $gx) (local.get $gl))
        (then (local.set $gx (call $gms_far (i32.sub (local.get $gx) (local.get $gd))))))
      (local.get $gx)))
  (defmacro (gms-ld $GA) (i32.load (gms-wa $GA)))
  (defmacro (gms-ld8 $GA) (i32.load8_u (gms-wa $GA)))
  (func $gms_far (param $ga i32) (result i32)
    (i32.add (local.get $ga) (call $gmf_xl (local.get $ga) (i32.const 4))))

  ;; $gmf_run's for 40: 0 fall back, else the EIP to resume at.
  (func $gms_ev (param $op i32) (param $entry i32) (result i32)
    (local $gx i32) (local $gd i32) (local $gl i32)
    (local $i i32) (local $a i32) (local $pf i32) (local $nf i32) (local $to i32) (local $sub i32)
    (local $tab i32) (local $mask i32) (local $bkt i32)
    (local $eax i32) (local $ecx i32) (local $edx i32)
    (local $acc i32) (local $w i32) (local $k i32) (local $obj i32)
    ;; the last object walked: its registers after, and its branches
    (local $mo i32) (local $ma i32) (local $mc i32) (local $md i32) (local $me i32) (local $mb i32)
    (local $o i32) (local $v i32) (local $key i32) (local $n i32) (local $c i32) (local $lv i32)
    (global.set $gmf_bad (i32.const 0))
    (local.set $gd (i32.sub (global.get $GUEST_BASE) (global.get $image_base)))
    (local.set $gl (i32.sub (global.get $g2w_direct_end) (i32.const 4)))
    (local.set $eax (i32.load (global.get $reg_base)))
    (local.set $ecx (i32.load offset=4 (global.get $reg_base)))
    (local.set $edx (i32.load offset=8 (global.get $reg_base)))
    (local.set $i (i32.load offset=24 (global.get $reg_base)))
    (local.set $sub (i32.load offset=28 (global.get $reg_base)))
    (local.set $to (i32.add (i32.const 0x4C) (i32.shl
      (select (i32.load offset=20 (global.get $reg_base)) (i32.load offset=12 (global.get $reg_base))
              (i32.and (local.get $op) (i32.const 0x200)))
      (i32.const 3))))
    (local.set $a (call $gl8 (i32.add (local.get $entry) (i32.const 2))))
    (local.set $pf (if (result i32) (i32.and (local.get $op) (i32.const 0x100))
      (then (call $gl32 (i32.add (local.get $entry) (i32.const 20))))
      (else (i32.extend8_s (call $gl8 (i32.add (local.get $entry) (i32.const 20)))))))
    (local.set $nf (call $gl32 (i32.add (i32.add (local.get $entry) (i32.shr_u (local.get $op) (i32.const 16))) (i32.const 2))))
    ;; the object map: [[g]] its buckets, [[g]+4] its mask
    (local.set $tab (gms-ld (call $gl32 (i32.add
      (call $d_rel (call $gms_callee (local.get $op) (local.get $entry)) (i32.const 0x36)) (i32.const 1)))))
    (local.set $bkt (gms-ld (local.get $tab)))
    (local.set $mask (gms-ld (i32.add (local.get $tab) (i32.const 4))))
    (if (global.get $gmf_bad) (then (return (i32.const 0))))
    (block $stop (loop $trip
      (br_if $stop (i32.ge_u (local.get $k) (global.get $GMF_CHUNK)))
      (local.set $obj (i32.const 0))
      (block $skip
        (local.set $w (i32.const 2))
        (br_if $skip (gms-ld8 (i32.add (local.get $i) (local.get $a))))
        (local.set $w (i32.const 3))
        (br_if $skip (gms-ld8 (i32.add (i32.add (local.get $i) (local.get $a)) (i32.const 1))))
        (local.set $w (i32.const 4))
        (br_if $skip (i32.eqz (gms-ld8 (i32.sub (i32.add (local.get $i) (local.get $a)) (i32.const 3)))))
        (local.set $w (i32.const 5))
        (local.set $obj (gms-ld (i32.add (local.get $i) (local.get $pf))))
        (br_if $skip (i32.eqz (local.get $obj)))
        (if (i32.ne (local.get $obj) (local.get $mo))
          (then
            (local.set $mo (i32.const 0))
            (local.set $o (local.get $obj))
            (local.set $mc (local.get $obj))
            (local.set $me (i32.const 0))
            (local.set $mb (i32.const 1))                   ;; EXISTS' RET
            (local.set $lv (i32.const 0))
            (block $none (loop $level
              (br_if $stop (i32.ge_u (local.get $lv) (global.get $GMS_WALK_MAX)))
              (local.set $lv (i32.add (local.get $lv) (i32.const 1)))
              (local.set $mb (i32.add (local.get $mb) (i32.const 1)))
              (if (i32.gt_s (gms-ld (i32.add (local.get $o) (local.get $to))) (local.get $sub))
                (then
                  (local.set $mb (i32.add (local.get $mb) (i32.const 1)))
                  (local.set $v (gms-ld (i32.add (i32.add (local.get $o) (local.get $to)) (i32.const 4))))
                  (if (local.get $v)
                    (then
                      (local.set $mb (i32.add (local.get $mb) (i32.const 1)))
                      (local.set $v (gms-ld (i32.add (local.get $v) (i32.shl (local.get $sub) (i32.const 2)))))
                      (if (local.get $v)
                        (then
                          (local.set $mb (i32.add (local.get $mb) (i32.const 1)))
                          ;; defined: the guest takes this instance
                          (br_if $stop (gms-ld (i32.add (local.get $v) (i32.const 8))))))))))
              (local.set $key (gms-ld (i32.add (local.get $o) (i32.const 0x0C))))
              (local.set $mb (i32.add (local.get $mb) (i32.const 1)))
              (if (i32.lt_s (local.get $key) (i32.const 0))
                (then (local.set $ma (i32.and (local.get $key) (i32.const 0xFFFFFF00))) (br $none)))
              (local.set $mc (local.get $key))
              (local.set $md (i32.and (local.get $mask) (local.get $key)))
              (local.set $me (i32.const 1))
              (local.set $n (gms-ld (i32.add (local.get $bkt) (i32.shl (local.get $md) (i32.const 3)))))
              (local.set $c (i32.const 0))
              (block $found (loop $chain
                (br_if $stop (i32.or (global.get $gmf_bad) (i32.ge_u (local.get $c) (global.get $GMS_WALK_MAX))))
                (if (i32.eqz (local.get $n))
                  (then
                    ;; no such object: CALL jz, 2 a node, RET, jz
                    (local.set $mb (i32.add (i32.add (local.get $mb) (i32.const 4)) (i32.shl (local.get $c) (i32.const 1))))
                    (local.set $ma (i32.const 0))
                    (br $none)))
                (br_if $found (i32.eq (gms-ld (i32.add (local.get $n) (i32.const 8))) (local.get $key)))
                (local.set $c (i32.add (local.get $c) (i32.const 1)))
                (local.set $n (gms-ld (i32.add (local.get $n) (i32.const 4))))
                (br $chain)))
              (local.set $o (gms-ld (i32.add (local.get $n) (i32.const 0x0C))))
              (if (i32.eqz (local.get $o))
                (then
                  ;; a nil entry: CALL jz, 2 a node, jz jz RET, jz
                  (local.set $mb (i32.add (i32.add (local.get $mb) (i32.const 6)) (i32.shl (local.get $c) (i32.const 1))))
                  (local.set $ma (i32.and (local.get $n) (i32.const 0xFFFFFF00)))
                  (br $none)))
              ;; those 6, then the get's CALL jz, 2 a node, jz RET, and JMP
              (local.set $mb (i32.add (i32.add (local.get $mb) (i32.const 11)) (i32.shl (local.get $c) (i32.const 2))))
              (br $level)))
            (br_if $stop (global.get $gmf_bad))
            (local.set $mo (local.get $obj))))
        ;; jz CALL, EXISTS, jz and the back edge
        (local.set $w (i32.add (i32.const 7) (local.get $mb))))
      (local.set $v (gms-ld (i32.add (local.get $i) (local.get $nf))))
      (br_if $stop (global.get $gmf_bad))
      (br_if $stop (i32.eqz (call $d_can (i32.sub (i32.add (local.get $acc) (local.get $w)) (i32.const 1)))))
      (local.set $acc (i32.add (local.get $acc) (local.get $w)))
      (local.set $k (i32.add (local.get $k) (i32.const 1)))
      (local.set $i (local.get $v))
      (if (local.get $obj)
        (then
          (local.set $eax (local.get $ma))
          (local.set $ecx (local.get $mc))
          (if (local.get $me) (then (local.set $edx (local.get $md)))))
        (else (if (i32.eq (local.get $w) (i32.const 5)) (then (local.set $ecx (i32.const 0))))))
      (br_if $trip (local.get $i))))
    (if (i32.eqz (local.get $k)) (then (return (i32.const 0))))
    (i32.store (global.get $reg_base) (local.get $eax))
    (i32.store offset=4 (global.get $reg_base) (local.get $ecx))
    (i32.store offset=8 (global.get $reg_base) (local.get $edx))
    (i32.store offset=24 (global.get $reg_base) (local.get $i))
    (call $set_flags_logic (local.get $i))
    (call $d_charge (i32.sub (local.get $acc) (i32.const 1)))
    (global.set $gms_et (i32.add (global.get $gms_et) (local.get $k)))
    (if (local.get $i)
      (then
        (global.set $gms_ep (i32.add (global.get $gms_ep) (i32.const 1)))
        (call $dfold_partial_tick)
        (return (local.get $entry))))
    (global.set $gms_en (i32.add (global.get $gms_en) (i32.const 1)))
    (call $dfold_tick (i32.const 40) (i32.const 0))
    ;; past N's mov and test, and the back edge (short or near)
    (local.set $entry (i32.add (i32.add (local.get $entry) (i32.shr_u (local.get $op) (i32.const 16))) (i32.const 8)))
    (i32.add (local.get $entry) (select (i32.const 2) (i32.const 6) (i32.eq (call $gl8 (local.get $entry)) (i32.const 0x75)))))

  ;; $gmf_run's for 41: 0 fall back, else the EIP to resume at.
  (func $gms_box (param $op i32) (param $entry i32) (result i32)
    (local $gx i32) (local $gd i32) (local $gl i32)
    (local $nm i32) (local $nb i32) (local $self i32) (local $ebp i32) (local $s i32) (local $p i32)
    (local $cnt i32) (local $tab i32) (local $ecxv i32) (local $xf f32) (local $yf f32) (local $x f64) (local $y f64)
    (local $nd i32) (local $i i32) (local $v i32) (local $w i32) (local $acc i32) (local $k i32) (local $kind i32)
    (local $sp i32) (local $spw i32) (local $r i32) (local $b i32) (local $c f64) (local $e i32)
    (local $esi i32) (local $lk i32) (local $lv i32) (local $box i32)
    (local $le i32) (local $lr i32) (local $lb i32) (local $lc f64) (local $tail i32)
    (global.set $gmf_bad (i32.const 0))
    (local.set $gd (i32.sub (global.get $GUEST_BASE) (global.get $image_base)))
    (local.set $gl (i32.sub (global.get $g2w_direct_end) (i32.const 4)))
    (local.set $nm (i32.and (i32.shr_u (local.get $op) (i32.const 8)) (i32.const 1)))
    ;; the call's FLDs push into ST(-1): a valid slot there is an overflow
    (local.set $p (i32.and (i32.sub (global.get $fpu_top) (i32.const 1)) (i32.const 7)))
    (if (i32.and (i32.shr_u (global.get $fpu_tag) (local.get $p)) (i32.const 1)) (then (return (i32.const 0))))
    (local.set $ebp (i32.load offset=20 (global.get $reg_base)))
    (local.set $esi (i32.load offset=24 (global.get $reg_base)))
    (local.set $nd (i32.load offset=28 (global.get $reg_base)))
    ;; x, y: [ebp+0xC], [ebp+0x10] (notme) or [ebp+8], [ebp+0xC]
    (local.set $v (i32.add (i32.add (local.get $ebp) (i32.const 8)) (i32.shl (local.get $nm) (i32.const 2))))
    (local.set $xf (f32.reinterpret_i32 (gms-ld (local.get $v))))
    (local.set $yf (f32.reinterpret_i32 (gms-ld (i32.add (local.get $v) (i32.const 4)))))
    (if (i32.or (f32.ne (local.get $xf) (local.get $xf)) (f32.ne (local.get $yf) (local.get $yf))) (then (return (i32.const 0))))
    (local.set $x (f64.promote_f32 (local.get $xf)))
    (local.set $y (f64.promote_f32 (local.get $yf)))
    (if (local.get $nm)
      (then
        (local.set $nb (gms-ld8 (i32.add (local.get $ebp) (i32.const 0x1C))))
        (local.set $self (gms-ld (i32.add (local.get $ebp) (i32.const 8))))))
    ;; the sprite table, and ECX after the skeleton query: its stack cookie
    (local.set $s (call $d_rel (call $gms_callee (local.get $op) (local.get $entry)) (i32.const 9)))
    (local.set $v (call $d_rel (local.get $s) (i32.const 0x2D)))
    (local.set $cnt (gms-ld (call $gl32 (i32.add (local.get $v) (i32.const 0x0A)))))
    (local.set $tab (gms-ld (call $gl32 (i32.add (local.get $v) (i32.const 0x12)))))
    (local.set $ecxv (i32.xor (gms-ld (call $gl32 (i32.add (local.get $s) (i32.const 0x12))))
                              (i32.sub (i32.load offset=16 (global.get $reg_base)) (i32.const 72))))
    (if (global.get $gmf_bad) (then (return (i32.const 0))))
    (block $stop (loop $trip
      (br_if $stop (i32.ge_u (local.get $k) (global.get $GMF_CHUNK)))
      ;; the list's end: jz, or the second with a nil instance
      (local.set $tail (i32.const 1))
      (local.set $i (i32.const 0))
      (if (local.get $nd)
        (then
          (local.set $i (gms-ld (i32.add (local.get $nd) (i32.const 8))))
          (br_if $stop (global.get $gmf_bad))
          (local.set $tail (i32.const 2))))
      (if (i32.eqz (local.get $i))
        (then
          (br_if $stop (i32.eqz (call $d_can (i32.sub (i32.add (local.get $acc) (local.get $tail)) (i32.const 1)))))
          (if (i32.eq (local.get $tail) (i32.const 2)) (then (local.set $esi (i32.const 0))))
          (local.set $acc (i32.add (local.get $acc) (local.get $tail)))
          (local.set $e (i32.const 4))
          (br $stop)))
      (block $skip
        (local.set $w (i32.add (i32.const 2) (local.get $nm)))
        (if (local.get $nb)
          (then
            (local.set $w (i32.const 4))
            (local.set $kind (i32.const 0))
            (local.set $v (i32.const 0))
            (br_if $skip (i32.eq (local.get $i) (local.get $self)))))
        (local.set $kind (i32.const 1))
        (local.set $w (i32.add (local.get $w) (i32.const 1)))
        (local.set $v (gms-ld8 (i32.add (local.get $i) (i32.const 0x68))))
        (br_if $skip (local.get $v))
        (local.set $w (i32.add (local.get $w) (i32.const 1)))
        (local.set $v (gms-ld8 (i32.add (local.get $i) (i32.const 0x69))))
        (br_if $skip (local.get $v))
        (local.set $kind (i32.const 2))
        ;; a stale bbox or a skeleton the instance already has
        (br_if $stop (gms-ld8 (i32.add (local.get $i) (i32.const 0x64))))
        (br_if $stop (gms-ld (i32.add (local.get $i) (i32.const 0x88))))
        (local.set $v (gms-ld (i32.add (local.get $i) (i32.const 0x8C))))
        (if (i32.or (i32.eqz (local.get $spw)) (i32.ne (local.get $v) (local.get $sp)))
          (then
            (local.set $sp (local.get $v))
            ;; the CALLs of BOX, the query and its range check; that one's
            ;; (jl, jge, jz) RET; jz; the sprite's CALL jl jge RET, jnz; RET;
            ;; BOX's jz jz jb; the loop's jz
            (local.set $spw (i32.const 11))
            (if (i32.ge_s (local.get $v) (i32.const 0))
              (then
                (local.set $spw (i32.const 12))
                (if (i32.lt_s (local.get $v) (local.get $cnt))
                  (then
                    (local.set $spw (i32.const 13))
                    (local.set $v (gms-ld (i32.add (local.get $tab) (i32.shl (local.get $v) (i32.const 2)))))
                    (if (local.get $v)
                      (then
                        (local.set $spw (i32.const 18))
                        (if (i32.eq (gms-ld (i32.add (local.get $v) (i32.const 0x74))) (i32.const 2))
                          (then (local.set $spw (i32.const 0)) (br $stop)))))))))))
        (local.set $w (i32.add (local.get $w) (local.get $spw)))
        ;; the first compare that rejects, its branches and its RET
        (local.set $r (i32.add (gms-ld (i32.add (local.get $i) (i32.const 0xF0))) (i32.const 1)))
        (local.set $e (i32.const 0))
        (local.set $w (i32.add (local.get $w) (i32.const 1)))
        (br_if $skip (f64.ge (local.get $x) (f64.promote_f32 (f32.convert_i32_s (local.get $r)))))
        (local.set $e (i32.const 1))
        (local.set $w (i32.add (local.get $w) (i32.const 1)))
        (local.set $c (f64.promote_f32 (f32.convert_i32_s (gms-ld (i32.add (local.get $i) (i32.const 0xE8))))))
        (br_if $skip (f64.gt (local.get $c) (local.get $x)))
        (local.set $b (i32.add (gms-ld (i32.add (local.get $i) (i32.const 0xF4))) (i32.const 1)))
        (local.set $e (i32.const 2))
        (local.set $w (i32.add (local.get $w) (i32.const 1)))
        (br_if $skip (f64.ge (local.get $y) (f64.promote_f32 (f32.convert_i32_s (local.get $b)))))
        (local.set $e (i32.const 3))
        (local.set $w (i32.add (local.get $w) (i32.const 1)))
        (local.set $c (f64.promote_f32 (f32.convert_i32_s (gms-ld (i32.add (local.get $i) (i32.const 0xEC))))))
        (br_if $skip (f64.gt (local.get $c) (local.get $y)))
        (local.set $e (i32.const 0))
        (br $stop))
      (local.set $s (gms-ld (local.get $nd)))
      (br_if $stop (global.get $gmf_bad))
      (br_if $stop (i32.eqz (call $d_can (i32.sub (i32.add (local.get $acc) (local.get $w)) (i32.const 1)))))
      (local.set $nd (local.get $s))
      (local.set $acc (i32.add (local.get $acc) (local.get $w)))
      (local.set $k (i32.add (local.get $k) (i32.const 1)))
      (local.set $esi (local.get $i))
      (local.set $lk (local.get $kind))
      (local.set $lv (local.get $v))
      (if (i32.eq (local.get $kind) (i32.const 2))
        (then
          (local.set $box (i32.const 1))
          (local.set $le (local.get $e))
          (local.set $lr (local.get $r))
          (local.set $lb (local.get $b))
          (local.set $lc (local.get $c))))
      (local.set $e (i32.const 0))
      (br $trip)))
    (if (i32.eqz (local.get $acc)) (then (return (i32.const 0))))
    (i32.store offset=24 (global.get $reg_base) (local.get $esi))
    (i32.store offset=28 (global.get $reg_base) (local.get $nd))
    (if (local.get $box)
      (then
        ;; BOX's last call: EAX its AL = 0 over the skeleton (0) or bottom+1,
        ;; EDX right+1; XMM0-2 the last compare's operands
        (i32.store (global.get $reg_base)
          (select (i32.and (local.get $lb) (i32.const 0xFFFFFF00)) (i32.const 0) (i32.ge_u (local.get $le) (i32.const 2))))
        (i32.store offset=4 (global.get $reg_base) (local.get $ecxv))
        (i32.store offset=8 (global.get $reg_base) (local.get $lr))
        (v128.store (global.get $xmm_base)
          (if (result v128) (i32.and (local.get $le) (i32.const 1))
            (then (f64x2.replace_lane 0 (v128.const i64x2 0 0)
              (select (local.get $x) (local.get $y) (i32.eq (local.get $le) (i32.const 1)))))
            (else (f32x4.replace_lane 0 (v128.const i64x2 0 0)
              (select (local.get $xf) (local.get $yf) (i32.eqz (local.get $le)))))))
        (f64.store offset=16 (global.get $xmm_base)
          (select (local.get $lc) (select (local.get $x) (local.get $y) (i32.eqz (local.get $le)))
                  (i32.and (local.get $le) (i32.const 1))))
        (i64.store offset=24 (global.get $xmm_base) (i64.const 0))
        (f64.store offset=32 (global.get $xmm_base)
          (f64.promote_f32 (f32.convert_i32_s (select (local.get $lb) (local.get $lr) (i32.ge_u (local.get $le) (i32.const 2))))))
        (if (global.get $mmx_pend) (then (call $mmx_flush)))   ;; 06c lazy MMX image
        (call $fpu_set_phys (local.get $p) (local.get $x))))
    (call $d_charge (i32.sub (local.get $acc) (i32.const 1)))
    (global.set $gms_ct (i32.add (global.get $gms_ct) (local.get $k)))
    (if (i32.eq (local.get $e) (i32.const 4))
      (then
        (call $set_flags_logic (i32.const 0))
        (global.set $gms_cn (i32.add (global.get $gms_cn) (i32.const 1)))
        (call $dfold_tick (i32.const 41) (i32.const 0))
        (return (call $d_rel (local.get $entry) (i32.const 4)))))
    ;; at the head: the flags of the last trip's own jump to it
    (if (i32.eq (local.get $lk) (i32.const 1))
      (then (call $set_flags_sub (local.get $lv) (i32.const 0) (local.get $lv))
            (global.set $flag_sign_shift (i32.const 7)))
      (else (if (local.get $lk)
        (then (call $set_flags_logic (i32.const 0)))
        (else (call $set_flags_sub (local.get $self) (local.get $self) (i32.const 0))))))
    (global.set $gms_cp (i32.add (global.get $gms_cp) (i32.const 1)))
    (call $dfold_partial_tick)
    (local.get $entry))
