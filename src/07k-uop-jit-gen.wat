  ;; ===================================================================
  ;; 07k: the §41 AOT µop-JIT slot. tools/uop-aot-jit.js overwrites this file
  ;; in benchmark trees with one wasm function per hot µop program and a
  ;; dispatch over their entry pcs; the committed file is this stub, which
  ;; hands every program to $uop_fast. $uop_run calls it only while 07j's
  ;; $uop_jit_on is set (set_uop_jit, tools/uop-jit-on-preload.cjs).
  ;; ===================================================================
  (func $uop_jit_dispatch (param $pc i32) (param $budget i32) (result i32)
    (return_call $uop_fast (local.get $pc) (local.get $budget)))
