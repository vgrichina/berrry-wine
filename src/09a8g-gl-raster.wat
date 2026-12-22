  (func $gl_source_unlimb (param $p i32) (result i32)
    (i32.or (i32.trunc_f32_u (f32.load (local.get $p)))
      (i32.shl (i32.trunc_f32_u (f32.load offset=4 (local.get $p))) (i32.const 16))))
  (func $gl_source_clip (param $dst i32) (param $src i32)
    (i32.store offset=84 (local.get $dst) (i32.const 0))
    (if (i32.and (i32.ge_u (global.get $gl_sw_vertex_stride) (i32.const 112))
        (i32.eqz (global.get $gl_sw_lit))) (then
      (i32.store offset=84 (local.get $dst) (i32.trunc_f32_u (f32.load offset=108 (local.get $src))))
      (i32.store offset=88 (local.get $dst) (call $gl_source_unlimb (i32.add (local.get $src) (i32.const 76))))
      (i32.store offset=92 (local.get $dst) (call $gl_source_unlimb (i32.add (local.get $src) (i32.const 84))))
      (i32.store offset=96 (local.get $dst) (call $gl_source_unlimb (i32.add (local.get $src) (i32.const 92))))
      (i32.store offset=100 (local.get $dst) (call $gl_source_unlimb (i32.add (local.get $src) (i32.const 100))))
    )))
  (global $gl_sw_vertex_stride (mut i32) (i32.const 76))
  ;; =========================================================================
  ;; GL software rasterization -- lower WAT-native GL draws onto the D3DIM
  ;; rasterizer, with no JS anywhere in the path.
  ;;
  ;; WHY THIS EXISTS, AND WHY IT IS NOT THE DSP1 PIPELINE.
  ;; docs/gl-software-path-design.md steps 3-5 route GL through the D3D9
  ;; software backend: assemble a DFX1, cascade it into a DSP1, hand that to
  ;; the shader VM.  Surveyed 2026-09-22 (write-up committed in that doc),
  ;; three of those pieces do not exist in WAT at all.  Nothing in WAT
  ;; consumes a DFX1 or a DLT1 -- $gl_dfx1_transform and $gl_dlt1_lighting are
  ;; test-only exports -- every descriptor the WAT rasterizer has ever seen was
  ;; assembled in JS by lib/d3d9-software-backend.js, and DSP1 wants raw BGRA
  ;; and f32 depth pointers that GL has no render target to supply.
  ;;
  ;; D3DIM already has all of that, driven straight from WAT with zero JS
  ;; crossings: $rasterize_triangle_textured samples a DxObject texture,
  ;; interpolates colour, Z and perspective-correct UVs, and does blending,
  ;; alpha test and depth test into a DxObject target; $d3d9_create_surface
  ;; hands those surfaces out.  A DxObject target is also what makes --png,
  ;; --dx-surfaces, --dx-slot and the browser present path see the frame, so
  ;; the "GL render target" the survey said did not exist is the surface
  ;; record D3DIM and D3D9 already share.  GL textures become ARGB8888
  ;; DxObject surfaces for the same reason.
  ;;
  ;; STATE.  The JS frontend keeps its own copy of GL state to answer the
  ;; guest's queries; this file keeps the part that decides pixels, fed by
  ;; $gl_sw_observe from the same encoder call site as the matrix mirror, so
  ;; the two cannot see different call streams.  glPushAttrib/glPopAttrib are
  ;; honoured per group for the fields kept here.
  ;;
  ;; CULLING FOLLOWS GL, NOT D3D.  GL_CULL_FACE is off by default; D3D's
  ;; default is D3DCULL_CCW, which 8b227b5c made this emulator honour.  So
  ;; this must NOT route through $d3dim_draw_tl_triangle_textured, whose
  ;; state comes from a D3D device's render-state block -- there is no D3D
  ;; device here.  It calls the rasterizer directly with GL's state.
  ;;
  ;; Primitives are clipped against the near and far planes; one wholly
  ;; outside either (or that a non-frustum projection leaves at w <= 0) is
  ;; dropped and counted in gl_sw_clipped. The side planes need no clip: the
  ;; rasterizer clips spans to the target and coordinates are saturated.
  ;;
  ;; Points and lines go through the same state, sampler, depth test and fog
  ;; as triangles, as spans handed straight to the D3DIM span writer: a point
  ;; is a glPointSize square, a line is walked along its major axis with its
  ;; last pixel left off and widened to glLineWidth across the minor one.
  ;; Antialiased (smooth) points and lines draw aliased.
  ;;
  ;; Texgen is GL_SPHERE_MAP on S and T together, the one mode the WebGL
  ;; backend draws; any other mode leaves the vertex's coordinates, as it
  ;; does there.
  ;;
  ;; NOT DONE YET, each one visible rather than silent: the second texture
  ;; unit, and texture formats other than 8-bit RGBA/RGB/BGRA/
  ;; LUMINANCE/ALPHA/LUMINANCE_ALPHA (counted in gl_sw_tex_unsupported; such
  ;; a texture samples as white).
  ;; =========================================================================

  (global $GL_SW_SCRATCH i32 (region.addr $GL_SW_SCRATCH 0))
  ;; Where this instance's scratch and state block live. The region is the
  ;; guest instance's; a D3D render Worker drawing queued GL records points
  ;; both at private memory of its own, because the region is shared memory
  ;; and the guest keeps using it while the Worker rasterizes.
  (global $gl_sw_scratch (mut i32) (region.addr $GL_SW_SCRATCH 0))
  (global $gl_sw_st (mut i32) (region.addr $GL_SW_STATE 0))
  (global $GL_SW_SCRATCH_SIZE i32 (region.size $GL_SW_SCRATCH))
  (global $GL_SW_STATE i32 (region.addr $GL_SW_STATE 0))
  (global $GL_SW_STATE_SIZE i32 (region.size $GL_SW_STATE))
  (global $GL_SW_TEXTURES i32 (region.addr $GL_SW_TEXTURES 0))
  (global $GL_SW_TEXTURES_SIZE i32 (region.size $GL_SW_TEXTURES))
  (global $GL_SW_MIPS i32 (region.addr $GL_SW_MIPS 0))
  (global $GL_SW_MIPS_SIZE i32 (region.size $GL_SW_MIPS))

  ;; Guest producers also have independent current state over shared memory.
  ;; The fixed regions are initial templates, not a process-wide current
  ;; context. Render workers already install their own snapshot storage.
  (func $gl_sw_private_state
    (local $state i32) (local $scratch i32)
    (if (i32.ne (global.get $gl_sw_st) (global.get $GL_SW_STATE)) (then (return)))
    (local.set $state (call $gl_list_alloc (global.get $GL_SW_STATE_SIZE)))
    (local.set $scratch (call $gl_list_alloc (global.get $GL_SW_SCRATCH_SIZE)))
    (if (i32.or (i32.eqz (local.get $state)) (i32.eqz (local.get $scratch))) (then (unreachable)))
    (memory.copy (local.get $state) (global.get $gl_sw_st) (global.get $GL_SW_STATE_SIZE))
    (global.set $gl_sw_st (local.get $state))
    (global.set $gl_sw_scratch (local.get $scratch)))

  ;; Off unless a host asks for it: with a JS GL backend present, both paths
  ;; drawing at once is two pictures, not one.
  (global $gl_sw_enabled (mut i32) (i32.const 0))
  ;; DxObject entry addresses of the colour target and its 16bpp depth
  ;; surface, 0 until first use. Draws land in $gl_sw_rt, the back buffer;
  ;; SwapBuffers copies it to $gl_sw_front, the primary everything else
  ;; displays. Drawing into the displayed surface directly would let a capture
  ;; or a browser repaint show a frame half drawn -- Quake II's menu came out
  ;; with its plaque and two of five items missing exactly that way.
  (global $gl_sw_rt (mut i32) (i32.const 0))
  (global $gl_sw_front (mut i32) (i32.const 0))
  ;; 1 when the target's row 0 is the TOP scanline (every surface we allocate,
  ;; and a top-down DIB), 0 for a bottom-up DIB, whose row 0 is GL's bottom.
  (global $gl_sw_flip_y (mut i32) (i32.const 1))
  (global $gl_sw_bitmap (mut i32) (i32.const 0))
  (global $gl_sw_presents (mut i32) (i32.const 0))
  (global $gl_sw_zbuf (mut i32) (i32.const 0))
  ;; The COM objects (guest `this`) behind the surfaces this file allocated,
  ;; kept so a target outgrown by a later glViewport, or a depth buffer
  ;; replaced by a rebind, is released rather than leaked. 0 for a surface
  ;; this file did not allocate (a bound DIB describes the guest's own bits).
  (global $gl_sw_front_obj (mut i32) (i32.const 0))
  ;; The drawable's size, which GL makes the viewport when a context is first
  ;; made current. An app may rely on that and never call glViewport -- ptct
  ;; does -- so a draw with no viewport set maps through this instead of the
  ;; mirror's all-zero one, which collapses every triangle to nothing. The
  ;; host sets it from the window's client area; a bound DIB sets its own.
  (global $gl_sw_default_w (mut i32) (i32.const 640))
  (global $gl_sw_default_h (mut i32) (i32.const 480))
  ;; Set once the host has reported the window's client size: from then on
  ;; our own target is exactly that size, and follows it when the window
  ;; resizes (the host reports again after every present).
  (global $gl_sw_drawable_known (mut i32) (i32.const 0))
  ;; glActiveTextureARB's unit, and the name bound on the units above 0. Only
  ;; unit 0 is rasterized, so while another unit is active its TEXTURE_2D
  ;; enable, its env mode and its binding must not land in unit 0's state --
  ;; Warcraft III selects unit 1 and disables texturing there around nearly
  ;; every draw, which read as "texturing off" and drew its whole menu white.
  ;; Uploads still go to the texture that unit has bound: names are shared.
  (global $gl_sw_active_unit (mut i32) (i32.const 0))
  ;; GL fog (glFog*, GL_FOG = cap bit 64), GL's own defaults: EXP, density 1,
  ;; linear range [0,1], colour (0,0,0,0).
  (global $gl_sw_fog_mode (mut i32) (i32.const 0x0800))
  (global $gl_sw_fog_density (mut f32) (f32.const 1))
  (global $gl_sw_fog_start (mut f32) (f32.const 0))
  (global $gl_sw_fog_end (mut f32) (f32.const 1))
  (global $gl_sw_fog_color (mut i32) (i32.const 0))
  ;; Fog as the span rasterizer sees it: on/off, the colour, and the fog
  ;; factor as a screen-space plane f = a*x + b*y + c for the triangle being
  ;; drawn. GL allows the per-vertex factor to be interpolated without
  ;; perspective correction, so a plane is exact to what it asks for. Only
  ;; GL sets it, and only for the one rasterize call it makes; the D3D path
  ;; never turns it on.
  (global $rast_fog_on (mut i32) (i32.const 0))
  (global $rast_fog_color (mut i32) (i32.const 0))
  (global $rast_fog_a (mut f32) (f32.const 0))
  (global $rast_fog_b (mut f32) (f32.const 0))
  (global $rast_fog_c (mut f32) (f32.const 1))
  (global $gl_sw_other_bound (mut i32) (i32.const 0))
  ;; Texture unit 1 as the span rasterizer sees it, set by $gl_sw_t1_setup
  ;; for the one triangle it draws: the texture, D3DTOP (4 MODULATE, 2 the
  ;; texture), sampler, and u*q, v*q and q as screen-space planes so the span
  ;; divides back per pixel. Unit 1 is combined after unit 0 and before fog,
  ;; which is the order the WebGL frontend's fragment shader has.
  ;; Unit0 triangle texture Q/w, separate from position 1/w. Enabled only
  ;; around a GL triangle draw; D3D spans retain their supplied denominator.
  (global $rast_t0_q_on (mut i32) (i32.const 0))
  (global $rast_t0_qa (mut f32) (f32.const 0))
  (global $rast_t0_qb (mut f32) (f32.const 0))
  (global $rast_t0_qc (mut f32) (f32.const 1))
  (global $rast_t1_on (mut i32) (i32.const 0))
  (global $rast_t1_entry (mut i32) (i32.const 0))
  (global $rast_t1_op (mut i32) (i32.const 4))
  (global $rast_t1_addr_u (mut i32) (i32.const 1))
  (global $rast_t1_addr_v (mut i32) (i32.const 1))
  (global $rast_t1_linear (mut i32) (i32.const 0))
  (global $rast_t1_border (mut i32) (i32.const 0))
  (global $rast_t1_ua (mut f32) (f32.const 0))
  (global $rast_t1_ub (mut f32) (f32.const 0))
  (global $rast_t1_uc (mut f32) (f32.const 0))
  (global $rast_t1_va (mut f32) (f32.const 0))
  (global $rast_t1_vb (mut f32) (f32.const 0))
  (global $rast_t1_vc (mut f32) (f32.const 0))
  (global $rast_t1_qa (mut f32) (f32.const 0))
  (global $rast_t1_qb (mut f32) (f32.const 0))
  (global $rast_t1_qc (mut f32) (f32.const 1))
  ;; $rast_plane's result: f(x, y) = a*x + b*y + c.
  (global $rast_pa (mut f32) (f32.const 0))
  (global $rast_pb (mut f32) (f32.const 0))
  (global $rast_pc (mut f32) (f32.const 0))
  ;; Unit 1's texture matrix (stack 3) for this draw, 0 when identity.
  (global $gl_sw_texmtx1 (mut i32) (i32.const 0))
  (global $gl_sw_rt_obj (mut i32) (i32.const 0))
  (global $gl_sw_zbuf_obj (mut i32) (i32.const 0))
  ;; A 1x1 opaque white texture: an untextured triangle is drawn as this
  ;; texture MODULATEd by its vertex colours, which is exactly Gouraud colour
  ;; through the same depth, blend and alpha-test path as a textured one.
  (global $gl_sw_white (mut i32) (i32.const 0))
  ;; Census, so a test and --gl-census can tell "we drew nothing" from "we
  ;; were never asked to draw" from "we dropped it".
  (global $gl_sw_triangles (mut i32) (i32.const 0))
  (global $gl_sw_lines (mut i32) (i32.const 0))
  (global $gl_sw_points (mut i32) (i32.const 0))
  ;; glPointSize / glLineWidth, in pixels as GL passed them.
  (global $gl_sw_point_size (mut f32) (f32.const 1))
  (global $gl_sw_line_width (mut f32) (f32.const 1))
  ;; glTexGen modes for unit 0: S in the low half, T in the high half.
  ;; GL's default for both is EYE_LINEAR (0x2400).
  (global $gl_sw_texgen_modes (mut i32) (i32.const 0x24002400))
  ;; Set per draw: either unit needs SPHERE_MAP normal setup.
  (global $gl_sw_sphere (mut i32) (i32.const 0))
  (global $gl_sw_clipped (mut i32) (i32.const 0))
  (global $gl_sw_culled (mut i32) (i32.const 0))
  (global $gl_sw_tex_uploads (mut i32) (i32.const 0))
  (global $gl_sw_tex_unsupported (mut i32) (i32.const 0))
  ;; GL's default clear colour is (0,0,0,0).
  (global $gl_sw_clear_color (mut i32) (i32.const 0))
  ;; glClearDepth's value as a 16-bit depth: GL's default 1.0 is 0xFFFF.
  (global $gl_sw_clear_depth_value (mut i32) (i32.const 0xFFFF))
  ;; glPushAttrib depth, 0..16. GL requires at least 16.
  (global $gl_sw_attrib_depth (mut i32) (i32.const 0))

  ;; Draw-scoped state in the shared span writer. Zero keeps D3D, clears and
  ;; accumulation RETURN outside GL logical fragment processing.
  (global $rast_gl_logic (mut i32) (i32.const 0))
  (global $rast_gl_dither (mut i32) (i32.const 0))

  (func $gl_logic_begin
    (global.set $rast_gl_logic (select
      (i32.load offset=4104 (global.get $gl_sw_st)) (i32.const 0)
      (i32.and (i32.load (global.get $gl_sw_st)) (i32.const 0x2000000))))
    (global.set $rast_gl_dither
      (i32.and (i32.load (global.get $gl_sw_st)) (i32.shl (i32.const 1) (i32.const 27)))))

  ;; Packed channel bits are disjoint, so these word truth functions also
  ;; apply independently to 5/6/8-bit components. The caller merges masks and
  ;; unused padding only after this operation.
  (func $gl_logic_word (param $s i32) (param $d i32) (result i32)
    (local $op i32)
    (local.set $op (global.get $rast_gl_logic))
    (if (i32.eqz (local.get $op)) (then (return (local.get $s))))
    (if (i32.eq (local.get $op) (i32.const 0x1500)) (then (return (i32.const 0))))
    (if (i32.eq (local.get $op) (i32.const 0x1501)) (then (return (i32.and (local.get $s) (local.get $d)))))
    (if (i32.eq (local.get $op) (i32.const 0x1502)) (then (return (i32.and (local.get $s) (i32.xor (local.get $d) (i32.const -1))))))
    (if (i32.eq (local.get $op) (i32.const 0x1503)) (then (return (local.get $s))))
    (if (i32.eq (local.get $op) (i32.const 0x1504)) (then (return (i32.and (i32.xor (local.get $s) (i32.const -1)) (local.get $d)))))
    (if (i32.eq (local.get $op) (i32.const 0x1505)) (then (return (local.get $d))))
    (if (i32.eq (local.get $op) (i32.const 0x1506)) (then (return (i32.xor (local.get $s) (local.get $d)))))
    (if (i32.eq (local.get $op) (i32.const 0x1507)) (then (return (i32.or (local.get $s) (local.get $d)))))
    (if (i32.eq (local.get $op) (i32.const 0x1508)) (then (return (i32.xor (i32.or (local.get $s) (local.get $d)) (i32.const -1)))))
    (if (i32.eq (local.get $op) (i32.const 0x1509)) (then (return (i32.xor (i32.xor (local.get $s) (local.get $d)) (i32.const -1)))))
    (if (i32.eq (local.get $op) (i32.const 0x150a)) (then (return (i32.xor (local.get $d) (i32.const -1)))))
    (if (i32.eq (local.get $op) (i32.const 0x150b)) (then (return (i32.or (local.get $s) (i32.xor (local.get $d) (i32.const -1))))))
    (if (i32.eq (local.get $op) (i32.const 0x150c)) (then (return (i32.xor (local.get $s) (i32.const -1)))))
    (if (i32.eq (local.get $op) (i32.const 0x150d)) (then (return (i32.or (i32.xor (local.get $s) (i32.const -1)) (local.get $d)))))
    (if (i32.eq (local.get $op) (i32.const 0x150e)) (then (return (i32.xor (i32.and (local.get $s) (local.get $d)) (i32.const -1)))))
    (i32.const -1))

  ;; Ordered source dithering before stored-width truncation. RGB565's green
  ;; step is four byte levels; all five-bit steps are eight. Exactly black
  ;; and white remain endpoints. The logical result is never dithered.
  (func $gl_logic_dither_source (param $color i32) (param $x i32) (param $y i32)
      (param $rgb555 i32) (result i32)
    (local $t i32) (local $r i32) (local $g i32) (local $b i32)
    (if (i32.eqz (global.get $rast_gl_dither)) (then (return (local.get $color))))
    (local.set $x (i32.add (local.get $x) (global.get $gl_sw_r_dx)))
    (local.set $y (i32.add (local.get $y) (global.get $gl_sw_r_dy)))
    (if (global.get $gl_sw_flip_y) (then
      (local.set $y (i32.sub (i32.sub (global.get $gl_sw_default_h) (i32.const 1)) (local.get $y)))))
    ;; 2x2 Bayer rows: 0,2 / 3,1.
    (local.set $t (select
      (select (i32.const 3) (i32.const 1) (i32.eqz (i32.and (local.get $x) (i32.const 1))))
      (select (i32.const 0) (i32.const 2) (i32.eqz (i32.and (local.get $x) (i32.const 1))))
      (i32.and (local.get $y) (i32.const 1))))
    (local.set $r (i32.add (i32.and (i32.shr_u (local.get $color) (i32.const 16)) (i32.const 255))
      (i32.shl (local.get $t) (i32.const 1))))
    (local.set $g (i32.add (i32.and (i32.shr_u (local.get $color) (i32.const 8)) (i32.const 255))
      (i32.shl (local.get $t) (i32.ne (local.get $rgb555) (i32.const 0)))))
    (local.set $b (i32.add (i32.and (local.get $color) (i32.const 255))
      (i32.shl (local.get $t) (i32.const 1))))
    (i32.or (i32.and (local.get $color) (i32.const 0xff000000))
      (i32.or (i32.shl (select (local.get $r) (i32.const 255) (i32.lt_u (local.get $r) (i32.const 256))) (i32.const 16))
        (i32.or (i32.shl (select (local.get $g) (i32.const 255) (i32.lt_u (local.get $g) (i32.const 256))) (i32.const 8))
          (select (local.get $b) (i32.const 255) (i32.lt_u (local.get $b) (i32.const 256)))))))

  ;; $GL_SW_STATE: the current state block (+0..+63), then the attrib stack
  ;; at +64, sixteen 96-byte frames of { mask, copy of the block }.
  ;;   +0  caps: 1 TEXTURE_2D, 2 BLEND, 4 ALPHA_TEST, 8 DEPTH_TEST, 16 CULL_FACE,
  ;;       32 SCISSOR_TEST, 64 FOG, 128 LIGHTING, 0xFF00 LIGHT0..7,
  ;;       0x10000 COLOR_MATERIAL, 0x20000/0x40000 TEXTURE_GEN_S/_T,
  ;;       0x80000 TEXTURE_2D on unit 1, 0x100000 unit 1's env is REPLACE
  ;;       0x200000 LIGHT_MODEL_TWO_SIDE, 0x400000 NORMALIZE
  ;;       (kept here so glPushAttrib saves them with the rest)
  ;;   +4  source blend (D3DBLEND)        +8  destination blend (D3DBLEND)
  ;;   +12 alpha func (D3DCMP)            +16 alpha reference, 0..255
  ;;   +20 depth func (D3DCMP)            +24 depth mask, 0/1
  ;;   +28 cull face (GL enum)            +32 front face is CCW, 0/1
  ;;   +36 texture env (D3DTOP: 4 MODULATE, 2 SELECTARG1 = texture)
  ;;   +40 bound TEXTURE_2D name          +44 unpack alignment
  ;;   +48 scissor box x, +52 y (GL, bottom-up), +56 w, +60 h; w < 0 means
  ;;       never set, which GL defines as the whole drawable
  (global $gl_copy_polygon_offset_active (mut i32) (i32.const 0))
  (global $gl_copy_polygon_bias (mut f32) (f32.const 0))
  (func $gl_sw_state_defaults
    (local $s i32)
    (local.set $s (global.get $gl_sw_st))
    (i32.store offset=0 (local.get $s) (i32.shl (i32.const 1) (i32.const 27))) ;; DITHER initially enabled
    (i32.store offset=4104 (local.get $s) (i32.const 0x1503)) ;; COPY
    (i32.store offset=4 (local.get $s) (i32.const 2))       ;; GL_ONE
    (i32.store offset=8 (local.get $s) (i32.const 1))       ;; GL_ZERO
    (i32.store offset=12 (local.get $s) (i32.const 8))      ;; GL_ALWAYS
    (i32.store offset=16 (local.get $s) (i32.const 0))
    (i32.store offset=20 (local.get $s) (i32.const 2))      ;; GL_LESS
    (i32.store offset=24 (local.get $s) (i32.const 1))
    (i32.store offset=28 (local.get $s) (i32.const 0x405))  ;; GL_BACK
    (i32.store offset=32 (local.get $s) (i32.const 1))      ;; GL_CCW
    (i32.store offset=36 (local.get $s) (i32.const 4))      ;; GL_MODULATE
    (i32.store offset=40 (local.get $s) (i32.const 0))
    (i32.store offset=44 (local.get $s) (i32.const 4))
    (i32.store offset=48 (local.get $s) (i32.const 0))
    (i32.store offset=52 (local.get $s) (i32.const 0))
    (i32.store offset=56 (local.get $s) (i32.const -1))
    (i32.store offset=60 (local.get $s) (i32.const -1))
    (call $gl_stipple_defaults)
    (call $gl_period_defaults)
    (memory.fill (i32.add (global.get $gl_sw_st) (i32.const 4124)) (i32.const 0) (i32.const 12))
    (global.set $gl_sw_point_size (f32.const 1))
    (global.set $gl_sw_line_width (f32.const 1))
    (global.set $gl_sw_texgen_modes (i32.const 0x24002400))
    (global.set $gl_sw_attrib_depth (i32.const 0)))

  (func $gl_sw_cap_bit (param $cap i32) (result i32)
    (if (i32.eq (local.get $cap) (i32.const 0xbf2)) (then (return (i32.const 0x2000000))))
    (if (i32.eq (local.get $cap) (i32.const 0xbf1)) (then (return (i32.const 0x4000000))))
    (if (i32.eq (local.get $cap) (i32.const 0xbd0)) (then (return (i32.shl (i32.const 1) (i32.const 27)))))
    (if (i32.eq (local.get $cap) (i32.const 0xb24)) (then (return (i32.const 0x800000))))
    (if (i32.eq (local.get $cap) (i32.const 0xb42)) (then (return (i32.const 0x1000000))))
    (if (i32.eq (local.get $cap) (i32.const 0x0DE1)) (then (return (i32.const 1))))
    (if (i32.eq (local.get $cap) (i32.const 0x0BE2)) (then (return (i32.const 2))))
    (if (i32.eq (local.get $cap) (i32.const 0x0BC0)) (then (return (i32.const 4))))
    (if (i32.eq (local.get $cap) (i32.const 0x0B71)) (then (return (i32.const 8))))
    (if (i32.eq (local.get $cap) (i32.const 0x0B44)) (then (return (i32.const 16))))
    (if (i32.eq (local.get $cap) (i32.const 0x0C11)) (then (return (i32.const 32))))
    (if (i32.eq (local.get $cap) (i32.const 0x0B60)) (then (return (i32.const 64))))
    (if (i32.eq (local.get $cap) (i32.const 0x0B50)) (then (return (i32.const 128))))
    ;; GL_LIGHT0..7 are bits 8..15, GL_COLOR_MATERIAL bit 16.
    (if (i32.lt_u (i32.sub (local.get $cap) (i32.const 0x4000)) (i32.const 8))
      (then (return (i32.shl (i32.const 256) (i32.sub (local.get $cap) (i32.const 0x4000))))))
    (if (i32.eq (local.get $cap) (i32.const 0x0B57)) (then (return (i32.const 0x10000))))
    (if (i32.eq (local.get $cap) (i32.const 0x0BA1)) (then (return (i32.const 0x400000))))
    ;; GL_TEXTURE_GEN_S / _T, bits 17 and 18.
    (if (i32.eq (local.get $cap) (i32.const 0x0C60)) (then (return (i32.const 0x20000))))
    (if (i32.eq (local.get $cap) (i32.const 0x0C61)) (then (return (i32.const 0x40000))))
    (i32.const 0))

  ;; GL comparison (0x200 NEVER .. 0x207 ALWAYS) to D3DCMP (1 .. 8).
  (func $gl_sw_cmp (param $gl i32) (result i32)
    (if (i32.gt_u (i32.sub (local.get $gl) (i32.const 0x200)) (i32.const 7))
      (then (return (i32.const 8))))
    (i32.sub (local.get $gl) (i32.const 0x1FF)))

  ;; GL blend factor to D3DBLEND: ZERO 1, ONE 2, then SRC_COLOR (0x300) ..
  ;; SRC_ALPHA_SATURATE (0x308) are 3 .. 11 in the same order.
  (func $gl_sw_blend (param $gl i32) (param $fallback i32) (result i32)
    (if (i32.eqz (local.get $gl)) (then (return (i32.const 1))))
    (if (i32.eq (local.get $gl) (i32.const 1)) (then (return (i32.const 2))))
    (if (i32.le_u (i32.sub (local.get $gl) (i32.const 0x300)) (i32.const 8))
      (then (return (i32.add (i32.sub (local.get $gl) (i32.const 0x300)) (i32.const 3)))))
    (local.get $fallback))

  ;; glPushAttrib/glPopAttrib for the fields kept here, per attribute group.
  (func $gl_sw_push_attrib (param $mask i32)
    (local $frame i32)
    ;; Public validation rejects overflow before any observer runs. A failed
    ;; push adds no frame; the next accepted pop restores the existing top.
    (if (i32.ge_u (global.get $gl_sw_attrib_depth) (i32.const 16)) (then (return)))
    (local.set $frame (i32.add (global.get $gl_sw_st)
      (i32.add (i32.const 64) (i32.mul (global.get $gl_sw_attrib_depth) (i32.const 96)))))
    (i32.store (local.get $frame) (local.get $mask))
    (call $memcpy (i32.add (local.get $frame) (i32.const 4)) (global.get $gl_sw_st) (i32.const 64))
    (i32.store offset=68 (local.get $frame) (i32.load offset=4104 (global.get $gl_sw_st)))
    (call $gl_period_push (local.get $frame))
    (i32.store offset=92 (local.get $frame) (i32.const 0))
    (if (i32.and (local.get $mask) (i32.const 0x2008)) (then
      (i32.store offset=92 (local.get $frame) (call $gl_list_alloc (i32.const 12)))
      (if (i32.eqz (i32.load offset=92 (local.get $frame))) (then (unreachable)))
      (memory.copy (i32.load offset=92 (local.get $frame))
        (i32.add (global.get $gl_sw_st) (i32.const 4124)) (i32.const 12))))

    ;; Point size and line width sit outside the 64-byte block, at +1600.
    (local.set $frame (call $gl_sw_attrib_sizes (global.get $gl_sw_attrib_depth)))
    (f32.store (local.get $frame) (global.get $gl_sw_point_size))
    (f32.store offset=4 (local.get $frame) (global.get $gl_sw_line_width))
    ;; Texgen modes, one word per level after the sizes (+1728).
    (i32.store (call $gl_sw_attrib_texgen (global.get $gl_sw_attrib_depth))
      (global.get $gl_sw_texgen_modes))
    (memory.copy (call $gl_stipple_frame (global.get $gl_sw_attrib_depth))
      (i32.add (global.get $gl_sw_st) (i32.const 1792)) (i32.const 136))
    (global.set $gl_sw_attrib_depth (i32.add (global.get $gl_sw_attrib_depth) (i32.const 1))))

  ;; Level $depth's saved point size (+0) and line width (+4).
  (func $gl_sw_attrib_sizes (param $depth i32) (result i32)
    (i32.add (global.get $gl_sw_st)
      (i32.add (i32.const 1600) (i32.shl (local.get $depth) (i32.const 3)))))

  ;; Level $depth's saved texgen modes, after the sizes: +1728 + 4 * depth,
  ;; which ends exactly at the region's 0x700.
  (func $gl_sw_attrib_texgen (param $depth i32) (result i32)
    (i32.add (global.get $gl_sw_st)
      (i32.add (i32.const 1728) (i32.shl (local.get $depth) (i32.const 2)))))

  ;; Restore one caps bit from a saved frame.
  (func $gl_sw_restore_caps (param $saved i32) (param $bits i32)
    (local $s i32)
    (local.set $s (global.get $gl_sw_st))
    (i32.store (local.get $s) (i32.or
      (i32.and (i32.load (local.get $s)) (i32.xor (local.get $bits) (i32.const -1)))
      (i32.and (i32.load (local.get $saved)) (local.get $bits)))))

  (func $gl_sw_pop_attrib
    (local $frame i32) (local $mask i32) (local $saved i32) (local $s i32)
    (if (i32.eqz (global.get $gl_sw_attrib_depth)) (then (return)))
    (global.set $gl_sw_attrib_depth (i32.sub (global.get $gl_sw_attrib_depth) (i32.const 1)))
    (local.set $frame (i32.add (global.get $gl_sw_st)
      (i32.add (i32.const 64) (i32.mul (global.get $gl_sw_attrib_depth) (i32.const 96)))))
    (local.set $mask (i32.load (local.get $frame)))
    (local.set $saved (i32.add (local.get $frame) (i32.const 4)))
    (local.set $s (global.get $gl_sw_st))
    (call $gl_stipple_pop (local.get $mask) (local.get $saved))
    (call $gl_period_pop (local.get $frame) (local.get $mask))
    (if (i32.load offset=92 (local.get $frame)) (then
      (if (i32.and (local.get $mask) (i32.const 8)) (then
        (memory.copy (i32.add (global.get $gl_sw_st) (i32.const 4124))
          (i32.load offset=92 (local.get $frame)) (i32.const 8))))
      (if (i32.and (local.get $mask) (i32.const 0x2008)) (then
        (i32.store offset=4132 (global.get $gl_sw_st) (i32.load offset=8 (i32.load offset=92 (local.get $frame))))))
      (call $heap_free (call $w2g (i32.load offset=92 (local.get $frame))))
      (i32.store offset=92 (local.get $frame) (i32.const 0))))

    ;; GL_POINT_BIT, GL_LINE_BIT.
    (if (i32.and (local.get $mask) (i32.const 0x2))
      (then (global.set $gl_sw_point_size (f32.load
        (call $gl_sw_attrib_sizes (global.get $gl_sw_attrib_depth))))))
    (if (i32.and (local.get $mask) (i32.const 0x4))
      (then (global.set $gl_sw_line_width (f32.load offset=4
        (call $gl_sw_attrib_sizes (global.get $gl_sw_attrib_depth))))))
    ;; GL_ENABLE_BIT: every enable this file tracks.
    (if (i32.and (local.get $mask) (i32.const 0x2000))
      (then (call $gl_sw_restore_caps (local.get $saved) (i32.const 0xFCFFFFF))))
    ;; GL_FOG_BIT owns fog enable as well as the period sidecar parameters.
    (if (i32.and (local.get $mask) (i32.const 0x80))
      (then (call $gl_sw_restore_caps (local.get $saved) (i32.const 64))))
    ;; GL_TRANSFORM_BIT owns GL_NORMALIZE; it is also an enable.
    (if (i32.and (local.get $mask) (i32.const 0x1000))
      (then (call $gl_sw_restore_caps (local.get $saved) (i32.const 0x400000))))
    ;; GL_LIGHTING_BIT: the lighting, light and colour-material enables. The
    ;; light parameters themselves are the matrix mirror's (09a8f).
    (if (i32.and (local.get $mask) (i32.const 0x40))
      (then (call $gl_sw_restore_caps (local.get $saved) (i32.const 0x21FF80))))
    ;; GL_SCISSOR_BIT: the scissor enable and box.
    (if (i32.and (local.get $mask) (i32.const 0x80000))
      (then
        (call $gl_sw_restore_caps (local.get $saved) (i32.const 32))
        (call $memcpy (i32.add (local.get $s) (i32.const 48))
          (i32.add (local.get $saved) (i32.const 48)) (i32.const 16))))
    ;; GL_COLOR_BUFFER_BIT: blend and alpha-test enables, functions, reference.
    (if (i32.and (local.get $mask) (i32.const 0x4000))
      (then
        (call $gl_sw_restore_caps (local.get $saved) (i32.const 0xE000006))
        (i32.store offset=4104 (local.get $s) (i32.load offset=68 (local.get $frame)))
        (call $memcpy (i32.add (local.get $s) (i32.const 4))
          (i32.add (local.get $saved) (i32.const 4)) (i32.const 16))))
    ;; GL_DEPTH_BUFFER_BIT: depth test enable, function and mask.
    (if (i32.and (local.get $mask) (i32.const 0x100))
      (then
        (call $gl_sw_restore_caps (local.get $saved) (i32.const 8))
        (call $memcpy (i32.add (local.get $s) (i32.const 20))
          (i32.add (local.get $saved) (i32.const 20)) (i32.const 8))))
    ;; GL_POLYGON_BIT: cull enable, cull face, front face.
    (if (i32.and (local.get $mask) (i32.const 0x8))
      (then
        (call $gl_sw_restore_caps (local.get $saved) (i32.const 16))
        (call $memcpy (i32.add (local.get $s) (i32.const 28))
          (i32.add (local.get $saved) (i32.const 28)) (i32.const 8))))
    ;; GL_TEXTURE_BIT: TEXTURE_2D enable, texture env, binding.
    (if (i32.and (local.get $mask) (i32.const 0x40000))
      (then
        (call $gl_sw_restore_caps (local.get $saved) (i32.const 0x1E0001))
        (global.set $gl_sw_texgen_modes (i32.load
          (call $gl_sw_attrib_texgen (global.get $gl_sw_attrib_depth))))
        (call $memcpy (i32.add (local.get $s) (i32.const 36))
          (i32.add (local.get $saved) (i32.const 36)) (i32.const 8)))))

  ;; ---- textures ---------------------------------------------------------
  ;; $GL_SW_TEXTURES: one 8-byte slot per texture name below 4096,
  ;;   +0 the surface's COM object (guest pointer), 0 = no image yet
  ;;   +4 flags: 1 linear (MAG_FILTER), 2 clamp S, 4 clamp T, 8 flags
  ;;      initialised, 16 opaque, 32 MIN_FILTER uses mipmaps, 64 MIN_FILTER
  ;;      samples linearly within a level, 128 GL_CLAMP S, 256 GL_CLAMP T,
  ;;      512 MIN_FILTER blends two levels (*_MIPMAP_LINEAR)
  ;; A name at or above 4096 has no slot and samples as white. Levels 1..12
  ;; live in $GL_SW_MIPS, 48 bytes per name.
  (func $gl_sw_tex_slot (param $name i32) (result i32)
    (local $object i32) (local $b i32)
    (if (i32.and (global.get $gl_sw_in_worker) (i32.ne (global.get $gl_2d_draw_slots) (i32.const 0))) (then
      (return (i32.add (global.get $gl_2d_draw_slots) (select (i32.const 360) (i32.const 0)
        (i32.ne (local.get $name) (i32.load offset=40 (global.get $gl_sw_st))))))))
    (if (global.get $gl_current_context) (then
      (local.set $b (call $gl_texture_block))
      (local.set $object (if (result i32) (local.get $name)
        (then (call $gl_texture_find (local.get $b) (local.get $name)))
        (else (i32.add (local.get $b) (i32.const 136)))))
      (if (i32.eqz (local.get $object)) (then (return (i32.const 0))))
      (if (i32.ne (i32.load offset=8 (local.get $object)) (i32.const 0xde1)) (then (return (i32.const 0))))
      (return (call $gl_texture_slot2d (local.get $object) (i32.const 1)))))
    (if (i32.ge_u (local.get $name) (i32.const 4096)) (then (return (i32.const 0))))
    (i32.add (global.get $GL_SW_TEXTURES) (i32.mul (local.get $name) (i32.const 8))))

  ;; Object identity, not the reusable integer name, selects each binding.
  (func $gl_sw_bound_slot (param $unit i32) (result i32)
    (local $object i32)
    (if (i32.and (global.get $gl_sw_in_worker) (global.get $gl_2d_draw_slots)) (then
      (return (i32.add (global.get $gl_2d_draw_slots) (i32.mul (local.get $unit) (i32.const 360))))))
    (if (global.get $gl_current_context) (then
      (local.set $object (i32.load (i32.add (call $gl_texture_block)
        (i32.add (i32.const 20) (i32.shl (local.get $unit) (i32.const 3))))))
      (return (call $gl_texture_slot2d (local.get $object) (i32.const 1)))))
    (call $gl_sw_tex_slot (select (global.get $gl_sw_other_bound)
      (i32.load offset=40 (global.get $gl_sw_st)) (local.get $unit))))

  ;; Keep the queried floating-point color, not its raster quantization.
  ;; Allocate only when an application sets a border. Defaults need no heap.
  (global $gl_sw_border_colors (mut i32) (i32.const 0))
  (global $gl_sw_border_set_failed (mut i32) (i32.const 0))
  (func $gl_sw_border_ptr (param $slot i32) (result i32)
    (if (i32.and (i32.ne (local.get $slot) (i32.const 0))
        (i32.ge_u (i32.sub (local.get $slot) (global.get $GL_SW_TEXTURES)) (i32.const 32768)))
      (then (return (i32.add (local.get $slot) (i32.const 344)))))
    (if (i32.or (i32.eqz (local.get $slot)) (i32.eqz (global.get $gl_sw_border_colors)))
      (then (return (i32.const 0))))
    (i32.add (global.get $gl_sw_border_colors)
      (i32.shl (i32.sub (local.get $slot) (global.get $GL_SW_TEXTURES)) (i32.const 1))))

  ;; Returns failure to the caller on allocation failure; never pretend the
  ;; requested color was installed. $values is a validated Wasm RGBA pointer.
  (func $gl_sw_border_set (param $slot i32) (param $values i32) (result i32)
    (local $p i32) (local $g i32) (local $i i32) (local $v f32)
    (if (i32.eqz (local.get $slot)) (then (return (i32.const 0))))
    (if (i32.eqz (global.get $gl_sw_border_colors)) (then
      (local.set $g (call $gl_alloc_affine (i32.const 65536)))
      (if (i32.eqz (local.get $g)) (then (return (i32.const 0))))
      (global.set $gl_sw_border_colors (call $g2w (local.get $g)))
      (memory.fill (global.get $gl_sw_border_colors) (i32.const 0) (i32.const 65536))))
    (local.set $p (call $gl_sw_border_ptr (local.get $slot)))
    (loop $components
      (local.set $v (f32.load (i32.add (local.get $values) (local.get $i))))
      (if (f32.ne (local.get $v) (local.get $v)) (then (local.set $v (f32.const 0))))
      (f32.store (i32.add (local.get $p) (local.get $i))
        (f32.max (f32.const 0) (f32.min (f32.const 1) (local.get $v))))
      (local.set $i (i32.add (local.get $i) (i32.const 4)))
      (br_if $components (i32.lt_u (local.get $i) (i32.const 16))))
    (i32.const 1))

  (func $gl_sw_border_color (param $slot i32) (param $flags i32) (result i32)
    (local $p i32) (local $color i32)
    (local.set $p (call $gl_sw_border_ptr (local.get $slot)))
    (if (local.get $p) (then
      (local.set $color (call $gl_sw_color (i32.sub (local.get $p) (i32.const 12))))))
    (if (i32.and (i32.ne (local.get $slot) (i32.const 0))
        (i32.ge_u (i32.sub (local.get $slot) (global.get $GL_SW_TEXTURES)) (i32.const 32768))) (then
      (return (call $gl_1d_select (local.get $color) (i32.load offset=68 (local.get $slot))))))
    (if (i32.ne (i32.and (local.get $flags) (i32.const 16)) (i32.const 0))
      (then (local.set $color (i32.or (local.get $color) (i32.const 0xFF000000)))))
    (local.get $color))

  (func $gl_sw_draw_border (param $slot i32) (param $unit i32) (param $flags i32) (result i32)
    (if (global.get $gl_sw_in_worker)
      (then (return (select (global.get $gl_sw_wk_border1) (global.get $gl_sw_wk_border0)
        (local.get $unit)))))
    (call $gl_sw_border_color (local.get $slot) (local.get $flags)))

  ;; Resolve one filter tap without ever forming an out-of-image address.
  ;; Wrap enums are GL enums, not D3D address modes. The caller supplies the
  ;; texture's format-adjusted border color as immutable draw state.
  (func $gl_sw_border_tap
    (param $tw i32) (param $th i32) (param $bpp i32) (param $pitch i32)
    (param $dib i32) (param $fmt i32) (param $pal i32) (param $pal_alpha i32)
    (param $x i32) (param $y i32) (param $ws i32) (param $wt i32)
    (param $border i32) (result i32)
    (if (i32.or
      (i32.and (i32.or (i32.eq (local.get $ws) (i32.const 0x2900))
                       (i32.eq (local.get $ws) (i32.const 0x812D)))
               (i32.ge_u (local.get $x) (local.get $tw)))
      (i32.and (i32.or (i32.eq (local.get $wt) (i32.const 0x2900))
                       (i32.eq (local.get $wt) (i32.const 0x812D)))
               (i32.ge_u (local.get $y) (local.get $th))))
      (then (return (local.get $border))))
    (call $d3dim_texture_fetch_prepared
      (local.get $bpp) (local.get $pitch) (local.get $dib) (local.get $fmt) (local.get $pal) (local.get $pal_alpha)
      (call $d3dim_address_texel (local.get $x) (local.get $tw)
        (select (i32.const 3) (select (i32.const 2) (i32.const 1)
          (i32.eq (local.get $ws) (i32.const 0x8370)))
          (i32.eq (local.get $ws) (i32.const 0x812F))))
      (call $d3dim_address_texel (local.get $y) (local.get $th)
        (select (i32.const 3) (select (i32.const 2) (i32.const 1)
          (i32.eq (local.get $wt) (i32.const 0x8370)))
          (i32.eq (local.get $wt) (i32.const 0x812F))))))

  ;; GL_CLAMP clamps the coordinate before filtering, while CLAMP_TO_BORDER
  ;; allows a footprint wholly outside the image. EDGE clamps each tap.
  ;; No mutable sampler globals: queued draws must pass their captured color.
  (func $gl_sw_border_sample
    (param $tw i32) (param $th i32) (param $bpp i32) (param $pitch i32)
    (param $dib i32) (param $fmt i32) (param $pal i32) (param $pal_alpha i32)
    (param $u f32) (param $v f32) (param $ws i32) (param $wt i32)
    (param $linear i32) (param $border i32) (result i32)
    (local $sx f32) (local $sy f32) (local $fx f32) (local $fy f32)
    (local $x i32) (local $y i32)
    (if (i32.or (i32.eqz (local.get $tw)) (i32.eqz (local.get $th)))
      (then (return (local.get $border))))
    (if (f32.ne (f32.mul (local.get $u) (f32.const 0)) (f32.const 0))
      (then (local.set $u (f32.const 0))))
    (if (f32.ne (f32.mul (local.get $v) (f32.const 0)) (f32.const 0))
      (then (local.set $v (f32.const 0))))
    (if (i32.eq (local.get $ws) (i32.const 0x2900))
      (then (local.set $u (f32.min (f32.const 1) (f32.max (f32.const 0) (local.get $u))))))
    (if (i32.eq (local.get $wt) (i32.const 0x2900))
      (then (local.set $v (f32.min (f32.const 1) (f32.max (f32.const 0) (local.get $v))))))
    ;; A full border footprint has the same color however far out it lies;
    ;; bounding it avoids saturated integer indices wrapping on the +1 tap.
    (if (i32.eq (local.get $ws) (i32.const 0x812D))
      (then (local.set $u (f32.min (f32.const 2) (f32.max (f32.const -1) (local.get $u))))))
    (if (i32.eq (local.get $wt) (i32.const 0x812D))
      (then (local.set $v (f32.min (f32.const 2) (f32.max (f32.const -1) (local.get $v))))))
    (if (i32.eqz (local.get $linear))
      (then
        ;; NEAREST GL_CLAMP selects the nearest edge texel, including u=1.
        (if (i32.eq (local.get $ws) (i32.const 0x2900))
          (then (local.set $ws (i32.const 0x812F))))
        (if (i32.eq (local.get $wt) (i32.const 0x2900))
          (then (local.set $wt (i32.const 0x812F))))
        (return (call $gl_sw_border_tap
          (local.get $tw) (local.get $th) (local.get $bpp) (local.get $pitch)
          (local.get $dib) (local.get $fmt) (local.get $pal) (local.get $pal_alpha)
          (i32.trunc_sat_f32_s (f32.floor (f32.mul (local.get $u) (f32.convert_i32_u (local.get $tw)))))
          (i32.trunc_sat_f32_s (f32.floor (f32.mul (local.get $v) (f32.convert_i32_u (local.get $th)))))
          (local.get $ws) (local.get $wt) (local.get $border)))))
    (local.set $sx (f32.sub (f32.mul (local.get $u) (f32.convert_i32_u (local.get $tw))) (f32.const 0.5)))
    (local.set $sy (f32.sub (f32.mul (local.get $v) (f32.convert_i32_u (local.get $th))) (f32.const 0.5)))
    (local.set $x (i32.trunc_sat_f32_s (f32.floor (local.get $sx))))
    (local.set $y (i32.trunc_sat_f32_s (f32.floor (local.get $sy))))
    (local.set $fx (f32.sub (local.get $sx) (f32.floor (local.get $sx))))
    (local.set $fy (f32.sub (local.get $sy) (f32.floor (local.get $sy))))
    (call $d3dim_bilerp
      (call $gl_sw_border_tap (local.get $tw) (local.get $th) (local.get $bpp) (local.get $pitch)
        (local.get $dib) (local.get $fmt) (local.get $pal) (local.get $pal_alpha) (local.get $x) (local.get $y)
        (local.get $ws) (local.get $wt) (local.get $border))
      (call $gl_sw_border_tap (local.get $tw) (local.get $th) (local.get $bpp) (local.get $pitch)
        (local.get $dib) (local.get $fmt) (local.get $pal) (local.get $pal_alpha) (i32.add (local.get $x) (i32.const 1)) (local.get $y)
        (local.get $ws) (local.get $wt) (local.get $border))
      (call $gl_sw_border_tap (local.get $tw) (local.get $th) (local.get $bpp) (local.get $pitch)
        (local.get $dib) (local.get $fmt) (local.get $pal) (local.get $pal_alpha) (local.get $x) (i32.add (local.get $y) (i32.const 1))
        (local.get $ws) (local.get $wt) (local.get $border))
      (call $gl_sw_border_tap (local.get $tw) (local.get $th) (local.get $bpp) (local.get $pitch)
        (local.get $dib) (local.get $fmt) (local.get $pal) (local.get $pal_alpha) (i32.add (local.get $x) (i32.const 1)) (i32.add (local.get $y) (i32.const 1))
        (local.get $ws) (local.get $wt) (local.get $border))
      (local.get $fx) (local.get $fy)))

  ;; The shared raster interface uses D3D address values except for the
  ;; explicit GL_CLAMP tag. Existing D3D modes retain their original sampler.
  (func $gl_sw_address_enum (param $mode i32) (result i32)
    (if (i32.eq (local.get $mode) (i32.const 0x2900)) (then (return (local.get $mode))))
    (if (i32.eq (local.get $mode) (i32.const 3)) (then (return (i32.const 0x812F))))
    (if (i32.eq (local.get $mode) (i32.const 2)) (then (return (i32.const 0x8370))))
    (i32.const 0x2901))

  (func $gl_sw_sample_prepared
    (param $tw i32) (param $th i32) (param $bpp i32) (param $pitch i32)
    (param $dib i32) (param $fmt i32) (param $pal i32) (param $pal_alpha i32)
    (param $u f32) (param $v f32) (param $au i32) (param $av i32)
    (param $linear i32) (param $border i32) (param $x i32) (param $y i32) (result i32)
    (local $record i32)
    (if (i32.le_u (i32.sub (local.get $au) (i32.const 0x2d00)) (i32.const 1)) (then
      (return (call $gl_sw_lod_sample (i32.and (local.get $au) (i32.const 1)) (local.get $x) (local.get $y) (local.get $u) (local.get $v)))))
    (local.set $record (call $gl_2d_border_record (local.get $dib)))
    (if (local.get $record) (then (return (call $gl_2d_border_sample (local.get $record) (local.get $u) (local.get $v)
      (local.get $au) (local.get $av) (local.get $linear) (local.get $border)))))
    (if (i32.le_u (i32.sub (local.get $au) (i32.const 0x1d00)) (i32.const 1)) (then
      (return (call $gl_1d_sample (i32.and (local.get $au) (i32.const 1)) (local.get $x) (local.get $y) (local.get $u)))))
    (if (i32.or (i32.eq (local.get $au) (i32.const 0x2900))
                 (i32.eq (local.get $av) (i32.const 0x2900)))
      (then (return (call $gl_sw_border_sample
        (local.get $tw) (local.get $th) (local.get $bpp) (local.get $pitch)
        (local.get $dib) (local.get $fmt) (local.get $pal) (local.get $pal_alpha) (local.get $u) (local.get $v)
        (call $gl_sw_address_enum (local.get $au)) (call $gl_sw_address_enum (local.get $av))
        (local.get $linear) (local.get $border)))))
    (call $d3dim_texture_sample_prepared
      (local.get $tw) (local.get $th) (local.get $bpp) (local.get $pitch)
      (local.get $dib) (local.get $fmt) (local.get $pal) (local.get $pal_alpha) (local.get $u) (local.get $v)
      (local.get $au) (local.get $av) (local.get $linear)))

  ;; GL's defaults are MAG_FILTER LINEAR, MIN_FILTER NEAREST_MIPMAP_LINEAR
  ;; and REPEAT in both directions.
  (func $gl_sw_tex_flags (param $slot i32) (result i32)
    (if (i32.eqz (i32.and (i32.load offset=4 (local.get $slot)) (i32.const 8)))
      (then (i32.store offset=4 (local.get $slot) (i32.const 553))))
    (i32.load offset=4 (local.get $slot)))

  ;; Address of level $level's object (1..12) for texture slot $slot.
  (func $gl_sw_mip_at (param $slot i32) (param $level i32) (result i32)
    (if (i32.ge_u (i32.sub (local.get $slot) (global.get $GL_SW_TEXTURES)) (i32.const 32768))
      (then (return (i32.add (local.get $slot) (i32.add (i32.const 8) (i32.shl (i32.sub (local.get $level) (i32.const 1)) (i32.const 2)))))))
    (i32.add (global.get $GL_SW_MIPS)
      (i32.add
        (i32.mul (i32.shr_u (i32.sub (local.get $slot) (global.get $GL_SW_TEXTURES)) (i32.const 3))
                 (i32.const 48))
        (i32.shl (i32.sub (local.get $level) (i32.const 1)) (i32.const 2)))))

  ;; Every level above 0 of $slot, released.
  (func $gl_sw_mips_release (param $slot i32)
    (local $level i32) (local $p i32)
    (local.set $level (i32.const 1))
    (loop $lp
      (local.set $p (call $gl_sw_mip_at (local.get $slot) (local.get $level)))
      (if (i32.load (local.get $p))
        (then
          (drop (call $dx_surface_release (i32.load (local.get $p))))
          (i32.store (local.get $p) (i32.const 0))))
      (local.set $level (i32.add (local.get $level) (i32.const 1)))
      (br_if $lp (i32.le_u (local.get $level) (i32.const 12)))))

  ;; glTexParameter for TEXTURE_2D: MAG_FILTER picks linear sampling for a
  ;; magnified face, MIN_FILTER whether a minified one steps down the mip
  ;; chain and how it samples there. WRAP_S/WRAP_T preserve GL_CLAMP's border
  ;; taps separately from CLAMP_TO_EDGE.
  (func $gl_sw_tex_param (param $pname i32) (param $value i32)
    (local $slot i32) (local $flags i32) (local $bit i32) (local $border_bit i32)
    ;; The host reports INVALID_ENUM. The software mirror must leave the old
    ;; state unchanged on the same invalid calls instead of selecting NEAREST.
    (if (i32.eq (local.get $pname) (i32.const 0x2800)) (then
      (if (i32.and (i32.ne (local.get $value) (i32.const 0x2600))
                   (i32.ne (local.get $value) (i32.const 0x2601))) (then (return)))))
    (if (i32.eq (local.get $pname) (i32.const 0x2801)) (then
      (if (i32.and
        (i32.and (i32.ne (local.get $value) (i32.const 0x2600))
                 (i32.ne (local.get $value) (i32.const 0x2601)))
        (i32.or (i32.lt_u (local.get $value) (i32.const 0x2700))
                (i32.gt_u (local.get $value) (i32.const 0x2703)))) (then (return)))))
    (if (i32.or (i32.eq (local.get $pname) (i32.const 0x2802))
               (i32.eq (local.get $pname) (i32.const 0x2803))) (then
      (if (i32.and
        (i32.and (i32.ne (local.get $value) (i32.const 0x2900))
                 (i32.ne (local.get $value) (i32.const 0x2901)))
        (i32.and (i32.ne (local.get $value) (i32.const 0x812F))
                 (i32.ne (local.get $value) (i32.const 0x8370)))) (then (return)))))
    (local.set $slot (call $gl_sw_bound_slot (i32.load offset=4 (call $gl_mtx_block))))
    (if (i32.eqz (local.get $slot)) (then (return)))
    (local.set $flags (call $gl_sw_tex_flags (local.get $slot)))
    (if (i32.eq (local.get $pname) (i32.const 0x2800))
      (then
        (local.set $flags (i32.and (local.get $flags) (i32.const -2)))
        (if (i32.eq (local.get $value) (i32.const 0x2601))
          (then (local.set $flags (i32.or (local.get $flags) (i32.const 1)))))))
    ;; NEAREST 0x2600, LINEAR 0x2601, then the four *_MIPMAP_* at 0x2700..3:
    ;; bit 0 of the low byte is the within-level filter.
    (if (i32.eq (local.get $pname) (i32.const 0x2801))
      (then
        (local.set $flags (i32.and (local.get $flags) (i32.const -609)))
        (if (i32.le_u (i32.sub (local.get $value) (i32.const 0x2700)) (i32.const 3))
          (then (local.set $flags (i32.or (local.get $flags) (i32.const 32)))))
        ;; *_MIPMAP_LINEAR: blend two levels (the GPU stream's sampler mip 2).
        (if (i32.le_u (i32.sub (local.get $value) (i32.const 0x2702)) (i32.const 1))
          (then (local.set $flags (i32.or (local.get $flags) (i32.const 512)))))
        (if (i32.and (i32.or
                       (i32.le_u (i32.sub (local.get $value) (i32.const 0x2700)) (i32.const 3))
                       (i32.le_u (i32.sub (local.get $value) (i32.const 0x2600)) (i32.const 1)))
                     (i32.and (local.get $value) (i32.const 1)))
          (then (local.set $flags (i32.or (local.get $flags) (i32.const 64)))))))
    (if (i32.or (i32.eq (local.get $pname) (i32.const 0x2802))
                (i32.eq (local.get $pname) (i32.const 0x2803)))
      (then
        (local.set $bit (select (i32.const 2) (i32.const 4)
          (i32.eq (local.get $pname) (i32.const 0x2802))))
        (local.set $border_bit (i32.shl (local.get $bit) (i32.const 6)))
        (local.set $flags (i32.and (local.get $flags)
          (i32.xor (i32.or (local.get $bit) (local.get $border_bit)) (i32.const -1))))
        (if (i32.eq (local.get $value) (i32.const 0x2900))
          (then (local.set $flags (i32.or (local.get $flags) (local.get $border_bit)))))
        (if (i32.or (i32.eq (local.get $value) (i32.const 0x2900))
                    (i32.eq (local.get $value) (i32.const 0x812F)))
          (then (local.set $flags (i32.or (local.get $flags) (local.get $bit)))))))
    (i32.store offset=4 (local.get $slot) (local.get $flags)))

  ;; Bytes per pixel of an 8-bit client format, 0 for one not converted.
  (func $gl_sw_format_bytes (param $format i32) (result i32)
    (if (i32.or (i32.eq (local.get $format) (i32.const 0x1908))       ;; RGBA
                (i32.eq (local.get $format) (i32.const 0x80E1)))      ;; BGRA_EXT
      (then (return (i32.const 4))))
    (if (i32.or (i32.eq (local.get $format) (i32.const 0x1907))       ;; RGB
                (i32.eq (local.get $format) (i32.const 0x80E0)))      ;; BGR_EXT
      (then (return (i32.const 3))))
    (if (i32.eq (local.get $format) (i32.const 0x190A)) (then (return (i32.const 2))))
    (if (i32.or (i32.eq (local.get $format) (i32.const 0x1909))       ;; LUMINANCE
                (i32.eq (local.get $format) (i32.const 0x1906)))      ;; ALPHA
      (then (return (i32.const 1))))
    (i32.const 0))

  ;; One client pixel as 0xAARRGGBB.
  (func $gl_sw_texel (param $p i32) (param $format i32) (result i32)
    (local $a i32) (local $r i32) (local $g i32) (local $b i32)
    (local.set $a (i32.const 255))
    (if (i32.or (i32.eq (local.get $format) (i32.const 0x1908))
                (i32.eq (local.get $format) (i32.const 0x1907)))
      (then
        (local.set $r (i32.load8_u (local.get $p)))
        (local.set $g (i32.load8_u offset=1 (local.get $p)))
        (local.set $b (i32.load8_u offset=2 (local.get $p)))
        (if (i32.eq (local.get $format) (i32.const 0x1908))
          (then (local.set $a (i32.load8_u offset=3 (local.get $p)))))))
    (if (i32.or (i32.eq (local.get $format) (i32.const 0x80E1))
                (i32.eq (local.get $format) (i32.const 0x80E0)))
      (then
        (local.set $b (i32.load8_u (local.get $p)))
        (local.set $g (i32.load8_u offset=1 (local.get $p)))
        (local.set $r (i32.load8_u offset=2 (local.get $p)))
        (if (i32.eq (local.get $format) (i32.const 0x80E1))
          (then (local.set $a (i32.load8_u offset=3 (local.get $p)))))))
    (if (i32.eq (local.get $format) (i32.const 0x1909))
      (then
        (local.set $r (i32.load8_u (local.get $p)))
        (local.set $g (local.get $r)) (local.set $b (local.get $r))))
    (if (i32.eq (local.get $format) (i32.const 0x190A))
      (then
        (local.set $r (i32.load8_u (local.get $p)))
        (local.set $g (local.get $r)) (local.set $b (local.get $r))
        (local.set $a (i32.load8_u offset=1 (local.get $p)))))
    ;; GL_ALPHA reads as (0,0,0,A) in GL 1.x's texture environment table.
    (if (i32.eq (local.get $format) (i32.const 0x1906))
      (then (local.set $a (i32.load8_u (local.get $p)))))
    (i32.or (i32.or (i32.shl (local.get $a) (i32.const 24)) (i32.shl (local.get $r) (i32.const 16)))
            (i32.or (i32.shl (local.get $g) (i32.const 8)) (local.get $b))))

  ;; An internal format with no alpha channel keeps whatever alpha the client
  ;; data carried out of the result: 3, GL_RGB and the sized RGB4..RGB16.
  (func $gl_sw_internal_opaque (param $internal i32) (result i32)
    (i32.or
      (i32.or (i32.eq (local.get $internal) (i32.const 3))
              (i32.eq (local.get $internal) (i32.const 0x1907)))
      (i32.le_u (i32.sub (local.get $internal) (i32.const 0x804F)) (i32.const 5))))

  ;; Convert a w x h rectangle of client pixels at guest $pixels into the
  ;; texture surface $entry at (x, y). Rows are $gl_sw unpack-aligned. Each
  ;; row is gathered through $guest_span_in because a texture is routinely
  ;; larger than one guest page and adjacent sparse pages need not be
  ;; adjacent in WASM memory.
  (func $gl_sw_tex_store (param $entry i32) (param $x i32) (param $y i32)
      (param $w i32) (param $h i32) (param $format i32) (param $pixels i32)
      (param $opaque i32)
    (call $gl_sw_tex_store_to (load.field DxObject misc1 (local.get $entry))
      (load.field DxObject pitch (local.get $entry))
      (load.field DxObject width (local.get $entry))
      (load.field DxObject height (local.get $entry))
      (local.get $x) (local.get $y) (local.get $w) (local.get $h)
      (local.get $format) (local.get $pixels) (local.get $opaque)))

  ;; The conversion itself, into any ARGB block: texel (x+col, y+row) lands
  ;; at $dib + (y+row)*$pitch + (x+col)*4 when it is inside $tw x $th.
  (func $gl_sw_tex_store_to (param $dib i32) (param $pitch i32) (param $tw i32) (param $th i32)
      (param $x i32) (param $y i32)
      (param $w i32) (param $h i32) (param $format i32) (param $pixels i32)
      (param $opaque i32)
    (local $bpp i32) (local $align i32) (local $stride i32) (local $len i32)
    (local $src i32) (local $row i32) (local $col i32)
    (local $dst i32) (local $px i32)
    (call $glg_tex_dirty (local.get $dib))
    (local.set $bpp (call $gl_sw_format_bytes (local.get $format)))
    (local.set $align (i32.load offset=44 (global.get $gl_sw_st)))
    (if (i32.eqz (local.get $align)) (then (local.set $align (i32.const 4))))
    (local.set $stride (i32.and
      (i32.add (i32.mul (local.get $w) (local.get $bpp)) (i32.sub (local.get $align) (i32.const 1)))
      (i32.sub (i32.const 0) (local.get $align))))
    (local.set $len (i32.mul (local.get $stride) (local.get $h)))
    (if (i32.or (i32.eqz (local.get $len)) (i32.eqz (local.get $pixels))) (then (return)))
    ;; One row at a time: a whole level need not be linear in wasm memory,
    ;; and at 32KB+ it does not fit the span scratch that would gather it
    ;; (Warcraft III's first 128x64 RGBA upload trapped there). A row of the
    ;; largest texture we accept is at most 4096 texels.
    (local.set $row (i32.const 0))
    (block $rows_done (loop $rows
      (br_if $rows_done (i32.ge_s (local.get $row) (local.get $h)))
      (local.set $src (call $guest_span_in
        (i32.add (local.get $pixels) (i32.mul (local.get $row) (local.get $stride)))
        (local.get $stride)))
      (local.set $col (i32.const 0))
      (block $cols_done (loop $cols
        (br_if $cols_done (i32.ge_s (local.get $col) (local.get $w)))
        (if (i32.and
              (i32.lt_u (i32.add (local.get $x) (local.get $col)) (local.get $tw))
              (i32.lt_u (i32.add (local.get $y) (local.get $row)) (local.get $th)))
          (then
            (local.set $px (call $gl_sw_texel
              (i32.add (local.get $src) (i32.mul (local.get $col) (local.get $bpp)))
              (local.get $format)))
            (if (local.get $opaque)
              (then (local.set $px (i32.or (local.get $px) (i32.const 0xFF000000)))))
            (local.set $dst (i32.add (local.get $dib)
              (i32.add (i32.mul (i32.add (local.get $y) (local.get $row)) (local.get $pitch))
                       (i32.shl (i32.add (local.get $x) (local.get $col)) (i32.const 2)))))
            (i32.store (local.get $dst) (local.get $px))))
        (local.set $col (i32.add (local.get $col) (i32.const 1)))
        (br $cols)))
      (call $guest_span_release (local.get $src) (local.get $stride))
      (local.set $row (i32.add (local.get $row) (i32.const 1)))
      (br $rows))))

  (func $gl_sw_tex_release (param $slot i32)
    (local $obj i32)
    (local.set $obj (i32.load (local.get $slot)))
    (if (i32.eqz (local.get $obj)) (then (return)))
    (i32.store (local.get $slot) (i32.const 0))
    (drop (call $dx_surface_release (local.get $obj))))

  ;; glTexImage2D / gluBuild2DMipmaps into the bound name. Level 0 lives in
  ;; the slot, levels 1..12 in $GL_SW_MIPS; each is its own ARGB surface.
  (func $gl_sw_tex_image (param $level i32) (param $internal i32)
      (param $w i32) (param $h i32) (param $format i32) (param $type i32)
      (param $pixels i32)
    (local $slot i32) (local $obj i32) (local $entry i32) (local $opaque i32)
    (local $at i32) (local $record i32)
    (if (i32.gt_u (local.get $level) (i32.const 12)) (then (return)))
    (local.set $slot (call $gl_sw_bound_slot (i32.load offset=4 (call $gl_mtx_block))))
    (if (i32.eqz (local.get $slot)) (then (return)))
    (drop (call $gl_sw_tex_flags (local.get $slot)))
    (local.set $at (local.get $slot))
    (if (local.get $level)
      (then (local.set $at (call $gl_sw_mip_at (local.get $slot) (local.get $level)))))
    (call $gl_sw_tex_release (local.get $at))
    (if (global.get $gl_current_context) (then
      (local.set $record (call $gl_texture_image_level (i32.const 0xde1) (local.get $level) (i32.const 1)))
      (memory.fill (local.get $record) (i32.const 0) (i32.const 24))))
    (if (i32.or (i32.ne (local.get $type) (i32.const 0x1401))           ;; UNSIGNED_BYTE
                (i32.eqz (call $gl_sw_format_bytes (local.get $format))))
      (then
        (global.set $gl_sw_tex_unsupported
          (i32.add (global.get $gl_sw_tex_unsupported) (i32.const 1)))
        (return)))
    (if (i32.or (i32.lt_s (local.get $w) (i32.const 1)) (i32.lt_s (local.get $h) (i32.const 1)))
      (then (return)))
    (if (i32.or (i32.gt_s (local.get $w) (i32.const 4096)) (i32.gt_s (local.get $h) (i32.const 4096)))
      (then (return)))
    (local.set $obj (call $d3d9_create_surface (local.get $w) (local.get $h)
      (i32.const 32) (i32.const 0x404)))
    (if (i32.eqz (local.get $obj)) (then (return)))
    (local.set $entry (call $dx_from_this (local.get $obj)))
    (call $dx_surf_fmt_set (local.get $entry) (i32.const 5))       ;; ARGB8888
    (i32.store (local.get $at) (local.get $obj))
    (local.set $opaque (call $gl_sw_internal_opaque (local.get $internal)))
    ;; The opaque decision is re-derived at sub-image time from this bit;
    ;; level 0's internal format is the texture's.
    (if (i32.eqz (local.get $level))
      (then (i32.store offset=4 (local.get $slot) (i32.or
        (i32.and (i32.load offset=4 (local.get $slot)) (i32.const -17))
        (i32.shl (local.get $opaque) (i32.const 4))))))
    (call $gl_sw_tex_store (local.get $entry) (i32.const 0) (i32.const 0)
      (local.get $w) (local.get $h) (local.get $format) (local.get $pixels)
      (local.get $opaque))
    (if (local.get $record) (then
      (i32.store (local.get $record) (local.get $obj))
      (i32.store offset=4 (local.get $record) (local.get $w))
      (i32.store offset=12 (local.get $record) (local.get $internal))
      (i32.store offset=16 (local.get $record) (i32.const 1))
      (i32.store offset=20 (local.get $record) (local.get $h))
      (if (i32.eqz (local.get $level)) (then
        (i32.store offset=48 (i32.load (call $gl_texture_binding (call $gl_texture_block) (i32.const 0xde1))) (local.get $internal))))))
    (global.set $gl_sw_tex_uploads (i32.add (global.get $gl_sw_tex_uploads) (i32.const 1))))

  (func $gl_sw_tex_sub_image (param $level i32) (param $x i32) (param $y i32)
      (param $w i32) (param $h i32) (param $format i32) (param $type i32)
      (param $pixels i32)
    (local $slot i32) (local $obj i32)
    (if (i32.gt_u (local.get $level) (i32.const 12)) (then (return)))
    (local.set $slot (call $gl_sw_bound_slot (i32.load offset=4 (call $gl_mtx_block))))
    (if (i32.eqz (local.get $slot)) (then (return)))
    (local.set $obj (i32.load (select (call $gl_sw_mip_at (local.get $slot) (local.get $level))
      (local.get $slot) (local.get $level))))
    (if (i32.eqz (local.get $obj)) (then (return)))
    (if (i32.or (i32.ne (local.get $type) (i32.const 0x1401))
                (i32.eqz (call $gl_sw_format_bytes (local.get $format))))
      (then
        (global.set $gl_sw_tex_unsupported
          (i32.add (global.get $gl_sw_tex_unsupported) (i32.const 1)))
        (return)))
    (if (i32.or (i32.lt_s (local.get $x) (i32.const 0)) (i32.lt_s (local.get $y) (i32.const 0)))
      (then (return)))
    (if (call $gl_sw_worker_tex (call $dx_from_this (local.get $obj))
          (local.get $x) (local.get $y) (local.get $w) (local.get $h)
          (local.get $format) (local.get $pixels)
          (i32.ne (i32.and (i32.load offset=4 (local.get $slot)) (i32.const 16)) (i32.const 0)))
      (then (return)))
    (call $d3dim_worker_fence)
    (call $gl_sw_tex_store (call $dx_from_this (local.get $obj))
      (local.get $x) (local.get $y) (local.get $w) (local.get $h)
      (local.get $format) (local.get $pixels)
      (i32.ne (i32.and (i32.load offset=4 (local.get $slot)) (i32.const 16)) (i32.const 0))))

  (func $gl_sw_delete_textures (param $n i32) (param $names i32)
    (local $i i32) (local $slot i32)
    (if (global.get $gl_current_context) (then (return)))
    (if (i32.or (i32.le_s (local.get $n) (i32.const 0)) (i32.eqz (local.get $names)))
      (then (return)))
    (block $done (loop $lp
      (br_if $done (i32.ge_s (local.get $i) (local.get $n)))
      (local.set $slot (call $gl_sw_tex_slot
        (call $gl32 (i32.add (local.get $names) (i32.shl (local.get $i) (i32.const 2))))))
      (if (local.get $slot)
        (then
          (call $gl_sw_tex_release (local.get $slot))
          (call $gl_sw_mips_release (local.get $slot))
          (if (call $gl_sw_border_ptr (local.get $slot))
            (then (memory.fill (call $gl_sw_border_ptr (local.get $slot)) (i32.const 0) (i32.const 16))))
          (i32.store offset=4 (local.get $slot) (i32.const 0))))
      (local.set $i (i32.add (local.get $i) (i32.const 1)))
      (br $lp))))

  ;; ---- small helpers ------------------------------------------------------
  ;; Scratch: +0 MVP, +64 object vec4, +96 eye vec4, +128 screen records,
  ;; +256 three clip records, +0x400 persistent normal matrix, +0x7C0
  ;; default viewport, +0x800/+0x1000 polygon buffers. All fit in 0x1800.
  ;; Clip record: +0 x, +4 y, +8 z, +12 w, +16 u, +20 v, then
  ;; r, g, b, a at +24..+36, unit 1's u, v at +40, +44, q0/q1 at +48/+52
  ;; and the eye-space fog distance at +56 -- all f32, so clipping lerps
  ;; the original fifteen floats and six user distances alike.
  ;; Clip records are 108 bytes: 84 interpolated bytes followed by the raw
  ;; source tag and four integer words, then line-edge/point-vertex bits. Lerp retires the tag instead of
  ;; interpolating provenance.
  ;; Polygon buffers at +0x800/+0x1000 hold fifteen records each, disjoint
  ;; from the normal matrix (+0x400) throughout a multi-primitive draw.
  (global $gl_sw_user_mask (mut i32) (i32.const 0))
  (func $gl_sw_user_distances (param $clip i32) (param $object i32)
    (local $i i32) (local $eye i32)
    (local.set $eye (i32.add (global.get $gl_sw_scratch) (i32.const 96)))
    (if (global.get $gl_sw_user_mask) (then
      (call $gl_mtx_transform4 (local.get $eye) (global.get $gl_sw_mv) (local.get $object))))
    (loop $distances
      (f32.store (i32.add (local.get $clip) (i32.add (i32.const 60) (i32.shl (local.get $i) (i32.const 2))))
        (if (result f32) (i32.and (global.get $gl_sw_user_mask) (i32.shl (i32.const 1) (local.get $i)))
          (then (f32.demote_f64 (call $gl_clip_distance (local.get $i) (local.get $eye))))
          (else (f32.const 1))))
      (local.set $i (i32.add (local.get $i) (i32.const 1)))
      (br_if $distances (i32.lt_u (local.get $i) (i32.const 6)))))
  (func $gl_sw_clip_at (param $k i32) (result i32)
    (i32.add (global.get $gl_sw_scratch)
      (i32.add (i32.const 256) (i32.mul (local.get $k) (i32.const 108)))))
  (func $gl_sw_poly_at (param $k i32) (result i32)
    (i32.add (global.get $gl_sw_scratch)
      (i32.add (i32.const 0x800) (i32.mul (local.get $k) (i32.const 108)))))
  ;; Signed distance to GL's near clip plane, z >= -w.
  (func $gl_sw_near_d (param $c i32) (result f32)
    (f32.add (f32.load offset=8 (local.get $c)) (f32.load offset=12 (local.get $c))))
  ;; Homogeneous clip distances: near, far, left, right, bottom, top.
  ;; Side clipping must precede the bounded screen-coordinate conversion:
  ;; saturating a far-offscreen vertex moves its geometry without moving UVs.
  (func $gl_sw_plane_d (param $c i32) (param $plane i32) (result f32)
    (if (i32.ge_u (local.get $plane) (i32.const 6)) (then
      (return (f32.load (i32.add (local.get $c)
        (i32.add (i32.const 60) (i32.shl (i32.sub (local.get $plane) (i32.const 6)) (i32.const 2))))))))
    (if (i32.eqz (local.get $plane)) (then (return (call $gl_sw_near_d (local.get $c)))))
    (if (i32.eq (local.get $plane) (i32.const 1)) (then (return
      (f32.sub (f32.load offset=12 (local.get $c)) (f32.load offset=8 (local.get $c))))))
    (if (i32.eq (local.get $plane) (i32.const 2)) (then (return
      (f32.add (f32.load offset=12 (local.get $c)) (f32.load (local.get $c))))))
    (if (i32.eq (local.get $plane) (i32.const 3)) (then (return
      (f32.sub (f32.load offset=12 (local.get $c)) (f32.load (local.get $c))))))
    (if (i32.eq (local.get $plane) (i32.const 4)) (then (return
      (f32.add (f32.load offset=12 (local.get $c)) (f32.load offset=4 (local.get $c))))))
    (f32.sub (f32.load offset=12 (local.get $c)) (f32.load offset=4 (local.get $c))))
  ;; Intersect an edge with a clip plane using the signed distances at its
  ;; endpoints. Compute both weights independently: subtracting t from one
  ;; loses the contribution of a distant endpoint when t rounds to one.
  ;; Legacy's sky walls extend far beyond the viewport and expose that loss
  ;; as depth-only triangles extending into otherwise visible walls.
  (func $gl_sw_clip_intersection (param $dst i32) (param $a i32) (param $b i32)
      (param $da f32) (param $db f32)
    (local $i i32) (local $den f64) (local $wa f64) (local $wb f64)
    (local.set $den (f64.sub (f64.promote_f32 (local.get $da)) (f64.promote_f32 (local.get $db))))
    (local.set $wa (f64.div (f64.neg (f64.promote_f32 (local.get $db))) (local.get $den)))
    (local.set $wb (f64.div (f64.promote_f32 (local.get $da)) (local.get $den)))
    (loop $lp
      (f32.store (i32.add (local.get $dst) (local.get $i))
        (f32.demote_f64 (f64.add
          (f64.mul (local.get $wa) (f64.promote_f32 (f32.load (i32.add (local.get $a) (local.get $i)))))
          (f64.mul (local.get $wb) (f64.promote_f32 (f32.load (i32.add (local.get $b) (local.get $i))))))))
      (local.set $i (i32.add (local.get $i) (i32.const 4)))
      (br_if $lp (i32.lt_u (local.get $i) (i32.const 84))))
    (i32.store offset=84 (local.get $dst) (i32.const 0)))
  ;; Per-vertex screen record, 32 bytes: +0 x, +4 y (i32), +8 z, +12 rhw,
  ;; +16 u, +20 v (f32), +24 colour (0xAARRGGBB).
  (func $gl_sw_screen_at (param $k i32) (result i32)
    (i32.add (global.get $gl_sw_scratch)
      (i32.add (i32.const 128) (i32.mul (local.get $k) (i32.const 32)))))

  ;; A GL colour component (f32, nominally 0..1) as a byte.
  (func $gl_sw_u8 (param $f f32) (result i32)
    (if (f32.ne (local.get $f) (local.get $f)) (then (return (i32.const 0))))
    (if (f32.le (local.get $f) (f32.const 0)) (then (return (i32.const 0))))
    (if (f32.ge (local.get $f) (f32.const 1)) (then (return (i32.const 255))))
    ;; trunc_sat and not trunc: a guest float reaches this, and a plain
    ;; i32.trunc_f32_s traps the whole module on a value the guards above
    ;; have not already excluded.
    (i32.trunc_sat_f32_s (f32.add (f32.mul (local.get $f) (f32.const 255)) (f32.const 0.5))))

  ;; The 60-byte GL vertex at $v carries r,g,b,a as f32 at +12..+24. The
  ;; rasterizer wants one D3DCOLOR.
  (func $gl_sw_color (param $v i32) (result i32)
    (i32.or
      (i32.or
        (i32.shl (call $gl_sw_u8 (f32.load offset=24 (local.get $v))) (i32.const 24))
        (i32.shl (call $gl_sw_u8 (f32.load offset=12 (local.get $v))) (i32.const 16)))
      (i32.or
        (i32.shl (call $gl_sw_u8 (f32.load offset=16 (local.get $v))) (i32.const 8))
        (call $gl_sw_u8 (f32.load offset=20 (local.get $v))))))

  ;; A screen coordinate, saturated into a range the span walker can loop
  ;; over. The rasterizer clips each span, but it still iterates y from the
  ;; top vertex to the bottom one, so an unbounded coordinate is a hang
  ;; rather than a wrong pixel.
  (func $gl_sw_coord (param $f f32) (result i32)
    (if (f32.ne (local.get $f) (local.get $f)) (then (return (i32.const 0))))
    (if (f32.le (local.get $f) (f32.const -16384)) (then (return (i32.const -16384))))
    (if (f32.ge (local.get $f) (f32.const 16384)) (then (return (i32.const 16384))))
    (i32.trunc_sat_f32_s (f32.floor (f32.add (local.get $f) (f32.const 0.5)))))

  ;; Perspective divide, viewport map and depth-range map for one clip-space
  ;; vertex, written into its screen record.
  (func $gl_sw_project (param $clip i32) (param $vp i32) (param $out i32)
    (local $w f32) (local $rhw f32) (local $n f32) (local $f f32) (local $b i32) (local $row i32)
    (local.set $w (f32.load offset=12 (local.get $clip)))
    (local.set $rhw (f32.div (f32.const 1) (local.get $w)))
    (i32.store (local.get $out) (i32.add (i32.load (local.get $vp))
      (call $gl_sw_coord (f32.mul
        (f32.mul (f32.add (f32.mul (f32.load (local.get $clip)) (local.get $rhw))
                          (f32.const 1))
                 (f32.const 0.5))
        (f32.convert_i32_s (i32.load offset=8 (local.get $vp)))))))
    ;; GL's window origin is bottom-left and a surface's row 0 is its top, so
    ;; y is flipped here and nowhere else -- except into a bottom-up DIB,
    ;; whose row 0 already is GL's bottom. glViewport's y is bottom-up too.
    (local.set $row (i32.add (i32.load offset=4 (local.get $vp))
      (call $gl_sw_coord (f32.mul
        (f32.mul (f32.add (f32.mul (f32.load offset=4 (local.get $clip)) (local.get $rhw))
                          (f32.const 1))
                 (f32.const 0.5))
        (f32.convert_i32_s (i32.load offset=12 (local.get $vp)))))))
    (i32.store offset=4 (local.get $out)
      (select
        (i32.sub (load.field DxObject height (global.get $gl_sw_rt)) (local.get $row))
        (local.get $row)
        (global.get $gl_sw_flip_y)))
    ;; glDepthRange, which the mirror keeps beside the viewport. A block never
    ;; given one reads (0,0); that is legal GL but also exactly what "never
    ;; set" looks like, and far more often the latter, so it reads as (0,1).
    (local.set $b (call $gl_mtx_block))
    (local.set $n (f32.load offset=9024 (local.get $b)))
    (local.set $f (f32.load offset=9028 (local.get $b)))
    (if (i32.and (f32.eq (local.get $n) (f32.const 0)) (f32.eq (local.get $f) (f32.const 0)))
      (then (local.set $f (f32.const 1))))
    (f32.store offset=8 (local.get $out)
      (f32.add (local.get $n) (f32.mul (f32.sub (local.get $f) (local.get $n))
        (f32.mul (f32.add (f32.mul (f32.load offset=8 (local.get $clip)) (local.get $rhw))
                          (f32.const 1))
                 (f32.const 0.5)))))
    (f32.store offset=12 (local.get $out) (local.get $rhw)))

  ;; A drawable owns its attachments. Contexts retain only state, so one
  ;; context may return to an earlier window without replacing its pixels.
  ;; Nodes: key,next, eleven attachment/binding words. DIB bits are borrowed.
  (global $gl_sw_drawables (mut i32) (i32.const 0))
  (global $gl_sw_drawable_node (mut i32) (i32.const 0))
  (global $gl_sw_color_off (mut i32) (i32.const 0))
  (global $gl_sw_second (mut i32) (i32.const 0))

  (func $gl_sw_drawable_save
    (local $p i32)
    (local.set $p (global.get $gl_sw_drawable_node))
    (if (i32.eqz (local.get $p)) (then (return)))
    (i32.store offset=8 (local.get $p) (global.get $gl_sw_rt))
    (i32.store offset=12 (local.get $p) (global.get $gl_sw_front))
    (i32.store offset=16 (local.get $p) (global.get $gl_sw_zbuf))
    (i32.store offset=20 (local.get $p) (global.get $gl_sw_rt_obj))
    (i32.store offset=24 (local.get $p) (global.get $gl_sw_front_obj))
    (i32.store offset=28 (local.get $p) (global.get $gl_sw_zbuf_obj))
    (i32.store offset=32 (local.get $p) (global.get $gl_sw_bitmap))
    (i32.store offset=36 (local.get $p) (global.get $gl_sw_flip_y))
    (i32.store offset=40 (local.get $p) (global.get $gl_stencil_pixels))
    (i32.store offset=44 (local.get $p) (global.get $gl_stencil_pitch))
    (i32.store offset=48 (local.get $p) (global.get $gl_stencil_height))
    (i32.store offset=52 (local.get $p) (global.get $gl_accum_pixels)))

  (func $gl_sw_drawable_zero
    (global.set $gl_sw_rt (i32.const 0))
    (global.set $gl_sw_front (i32.const 0))
    (global.set $gl_sw_zbuf (i32.const 0))
    (global.set $gl_sw_rt_obj (i32.const 0))
    (global.set $gl_sw_front_obj (i32.const 0))
    (global.set $gl_sw_zbuf_obj (i32.const 0))
    (global.set $gl_sw_bitmap (i32.const 0))
    (global.set $gl_sw_flip_y (i32.const 1))
    (global.set $gl_stencil_pixels (i32.const 0))
    (global.set $gl_stencil_pitch (i32.const 0))
    (global.set $gl_stencil_height (i32.const 0))
    (global.set $gl_accum_pixels (i32.const 0)))

  (func $gl_sw_bind_drawable (export "gl_sw_bind_drawable") (param $key i32)
    (local $p i32)
    (if (i32.eqz (global.get $gl_sw_enabled)) (then (return)))
    (call $d3dim_worker_fence)
    (call $glg_hook_detach)
    (call $gl_sw_drawable_save)
    (global.set $gl_sw_drawable_node (i32.const 0))
    (call $gl_sw_drawable_zero)
    (if (i32.eqz (local.get $key)) (then (return)))
    (local.set $p (global.get $gl_sw_drawables))
    (block $found (loop $scan
      (br_if $found (i32.eqz (local.get $p)))
      (br_if $found (i32.eq (i32.load (local.get $p)) (local.get $key)))
      (local.set $p (i32.load offset=4 (local.get $p))) (br $scan)))
    (if (i32.eqz (local.get $p)) (then
      (local.set $p (call $gl_list_alloc (i32.const 56)))
      (if (i32.eqz (local.get $p)) (then (unreachable)))
      (i32.store (local.get $p) (local.get $key))
      (i32.store offset=4 (local.get $p) (global.get $gl_sw_drawables))
      (i32.store offset=36 (local.get $p) (i32.const 1))
      (global.set $gl_sw_drawables (local.get $p))))
    (global.set $gl_sw_drawable_node (local.get $p))
    (global.set $gl_sw_rt (i32.load offset=8 (local.get $p)))
    (global.set $gl_sw_front (i32.load offset=12 (local.get $p)))
    (global.set $gl_sw_zbuf (i32.load offset=16 (local.get $p)))
    (global.set $gl_sw_rt_obj (i32.load offset=20 (local.get $p)))
    (global.set $gl_sw_front_obj (i32.load offset=24 (local.get $p)))
    (global.set $gl_sw_zbuf_obj (i32.load offset=28 (local.get $p)))
    (global.set $gl_sw_bitmap (i32.load offset=32 (local.get $p)))
    (global.set $gl_sw_flip_y (i32.load offset=36 (local.get $p)))
    (global.set $gl_stencil_pixels (i32.load offset=40 (local.get $p)))
    (global.set $gl_stencil_pitch (i32.load offset=44 (local.get $p)))
    (global.set $gl_stencil_height (i32.load offset=48 (local.get $p)))
    (global.set $gl_accum_pixels (i32.load offset=52 (local.get $p)))
    (if (i32.lt_s (local.get $key) (i32.const 0)) (then
      (if (i32.eqz (global.get $gl_sw_rt)) (then
        (drop (call $gl_sw_export_bind_bitmap (i32.and (local.get $key) (i32.const 0x7fffffff)) (i32.const 0))))))))

  (func $gl_sw_delete_drawable (param $key i32)
    (local $p i32) (local $prev i32)
    (call $d3dim_worker_fence)
    (call $glg_hook_detach)
    (call $gl_sw_drawable_save)
    (local.set $p (global.get $gl_sw_drawables))
    (block $done (loop $scan
      (br_if $done (i32.eqz (local.get $p)))
      (if (i32.eq (i32.load (local.get $p)) (local.get $key)) (then
        (if (i32.load offset=32 (local.get $p)) (then
          (if (i32.load offset=8 (local.get $p)) (then (call $dx_free (i32.load offset=8 (local.get $p)))))))
        (call $gl_sw_drop_surface (i32.load offset=20 (local.get $p)))
        (call $gl_sw_drop_surface (i32.load offset=24 (local.get $p)))
        (call $gl_sw_drop_surface (i32.load offset=28 (local.get $p)))
        (if (i32.load offset=40 (local.get $p)) (then
          (call $heap_free (call $w2g (i32.load offset=40 (local.get $p))))))
        (if (i32.load offset=52 (local.get $p)) (then
          (call $heap_free (call $w2g (i32.load offset=52 (local.get $p))))))
        (if (local.get $prev)
          (then (i32.store offset=4 (local.get $prev) (i32.load offset=4 (local.get $p))))
          (else (global.set $gl_sw_drawables (i32.load offset=4 (local.get $p)))))
        (if (i32.eq (local.get $p) (global.get $gl_sw_drawable_node)) (then
          (global.set $gl_sw_drawable_node (i32.const 0))
          (call $gl_sw_drawable_zero)))
        (call $heap_free (call $w2g (local.get $p))) (return)))
      (local.set $prev (local.get $p))
      (local.set $p (i32.load offset=4 (local.get $p))) (br $scan))))

  ;; Draw/read selection is context state; aliases resolve only at use time.
  (func $gl_color_selection (param $read i32) (result i32)
    (local $ctx i32)
    (local.set $ctx (call $gl_list_context))
    (if (i32.eqz (local.get $ctx)) (then (return (i32.const 0x405))))
    (i32.load (i32.add (local.get $ctx) (i32.add (i32.const 232) (i32.shl (local.get $read) (i32.const 2))))))

  (func $gl_color_front (param $mode i32) (result i32)
    (i32.or (i32.eq (local.get $mode) (i32.const 0x400))
      (i32.eq (local.get $mode) (i32.const 0x404))))

  (func $gl_color_both (param $mode i32) (result i32)
    (i32.or (i32.eq (local.get $mode) (i32.const 0x406))
      (i32.eq (local.get $mode) (i32.const 0x408))))

  ;; Readback carries a leased native surface descriptor to the consumer;
  ;; the consumer instance's mutable globals never identify producer pixels.
  (func $gl_sw_read_surface (result i32)
    (local $mode i32) (local $rt i32)
    (call $d3dim_worker_fence)
    (drop (call $gl_sw_target))
    (local.set $mode (call $gl_color_selection (i32.const 1)))
    (local.set $rt (select (global.get $gl_sw_front) (global.get $gl_sw_rt)
      (i32.or (call $gl_color_front (local.get $mode)) (i32.eq (local.get $mode) (i32.const 0x406)))))
    (if (global.get $gl_sw_bitmap) (then (local.set $rt (global.get $gl_sw_rt))))
    (call $glg_cpu_read (local.get $rt))
    (i32.or (local.get $rt) (i32.or (i32.const 0x80000000)
      (select (i32.const 0x40000000) (i32.const 0) (global.get $gl_sw_flip_y)))))

  ;; Context state is independent from drawable storage, including clear and
  ;; scissor state and the native attribute stack.
  ;; Current raster values only, never client UNPACK or attribute stack frames.
  ;; +4156 belongs to the consumer phase. Saved logic op has its own +4160 word.
  (func $gl_sw_context_publish
    (local $ctx i32) (local $p i32)
    (if (i32.eqz (global.get $gl_current_context)) (then (return)))
    (local.set $ctx (call $gl_list_context))
    (if (i32.eqz (local.get $ctx)) (then (return)))
    (local.set $p (i32.load offset=240 (local.get $ctx)))
    (if (i32.eqz (local.get $p)) (then
      (local.set $p (call $gl_list_alloc (i32.const 4192)))
      (if (i32.eqz (local.get $p)) (then (unreachable)))
      (i32.store offset=240 (local.get $ctx) (local.get $p))))
    (i32.store offset=0 (local.get $p) (i32.load offset=0 (global.get $gl_sw_st)))
    (i32.store offset=4 (local.get $p) (i32.load offset=4 (global.get $gl_sw_st)))
    (i32.store offset=8 (local.get $p) (i32.load offset=8 (global.get $gl_sw_st)))
    (i32.store offset=12 (local.get $p) (i32.load offset=12 (global.get $gl_sw_st)))
    (i32.store offset=16 (local.get $p) (i32.load offset=16 (global.get $gl_sw_st)))
    (i32.store offset=20 (local.get $p) (i32.load offset=20 (global.get $gl_sw_st)))
    (i32.store offset=24 (local.get $p) (i32.load offset=24 (global.get $gl_sw_st)))
    (i32.store offset=28 (local.get $p) (i32.load offset=28 (global.get $gl_sw_st)))
    (i32.store offset=32 (local.get $p) (i32.load offset=32 (global.get $gl_sw_st)))
    (i32.store offset=36 (local.get $p) (i32.load offset=36 (global.get $gl_sw_st)))
    (i32.store offset=40 (local.get $p) (i32.load offset=40 (global.get $gl_sw_st)))
    (i32.store offset=48 (local.get $p) (i32.load offset=48 (global.get $gl_sw_st)))
    (i32.store offset=52 (local.get $p) (i32.load offset=52 (global.get $gl_sw_st)))
    (i32.store offset=56 (local.get $p) (i32.load offset=56 (global.get $gl_sw_st)))
    (i32.store offset=60 (local.get $p) (i32.load offset=60 (global.get $gl_sw_st)))
    (memory.copy (i32.add (local.get $p) (i32.const 1844))
      (i32.add (global.get $gl_sw_st) (i32.const 1792)) (i32.const 136))
    (i32.store offset=4160 (local.get $p) (i32.load offset=4104 (global.get $gl_sw_st)))
    (memory.copy (i32.add (local.get $p) (i32.const 4164))
      (i32.add (global.get $gl_sw_st) (i32.const 4108)) (i32.const 16))
    (memory.copy (i32.add (local.get $p) (i32.const 4180))
      (i32.add (global.get $gl_sw_st) (i32.const 4124)) (i32.const 12))
    (i32.store offset=1792 (local.get $p) (global.get $gl_sw_clear_color))
    (i32.store offset=1796 (local.get $p) (global.get $gl_sw_clear_depth_value))
    (i32.store offset=1800 (local.get $p) (global.get $gl_sw_active_unit))
    (i32.store offset=1804 (local.get $p) (global.get $gl_sw_other_bound))
    (f32.store offset=1808 (local.get $p) (global.get $gl_sw_point_size))
    (f32.store offset=1812 (local.get $p) (global.get $gl_sw_line_width))
    (i32.store offset=1816 (local.get $p) (global.get $gl_sw_texgen_modes))
    (i32.store offset=1824 (local.get $p) (global.get $gl_sw_fog_mode))
    (f32.store offset=1828 (local.get $p) (global.get $gl_sw_fog_density))
    (f32.store offset=1832 (local.get $p) (global.get $gl_sw_fog_start))
    (f32.store offset=1836 (local.get $p) (global.get $gl_sw_fog_end))
    (i32.store offset=1840 (local.get $p) (global.get $gl_sw_fog_color)))

  (func $gl_sw_context_save
    (local $ctx i32) (local $p i32)
    (if (i32.eqz (global.get $gl_current_context)) (then (return)))
    (call $gl_sw_context_publish)
    (local.set $ctx (call $gl_list_context))
    (if (i32.eqz (local.get $ctx)) (then (return)))
    (local.set $p (i32.load offset=240 (local.get $ctx)))
    (memory.copy (local.get $p) (global.get $gl_sw_st) (i32.const 1792))
    (memory.copy (i32.add (local.get $p) (i32.const 1844))
      (i32.add (global.get $gl_sw_st) (i32.const 1792)) (i32.const 2312))
    (i32.store offset=1820 (local.get $p) (global.get $gl_sw_attrib_depth)))

  (func $gl_sw_context_load
    (local $ctx i32) (local $p i32)
    (call $gl_sw_state_defaults)
    (global.set $gl_sw_clear_color (i32.const 0))
    (global.set $gl_sw_clear_depth_value (i32.const 65535))
    (global.set $gl_sw_active_unit (i32.const 0))
    (global.set $gl_sw_other_bound (i32.const 0))
    (global.set $gl_sw_point_size (f32.const 1))
    (global.set $gl_sw_line_width (f32.const 1))
    (global.set $gl_sw_texgen_modes (i32.const 603988992))
    (global.set $gl_sw_attrib_depth (i32.const 0))
    (global.set $gl_sw_fog_mode (i32.const 2048))
    (global.set $gl_sw_fog_density (f32.const 1))
    (global.set $gl_sw_fog_start (f32.const 0))
    (global.set $gl_sw_fog_end (f32.const 1))
    (global.set $gl_sw_fog_color (i32.const 0))
    (if (i32.eqz (global.get $gl_current_context)) (then (return)))
    (local.set $ctx (call $gl_list_context))
    (if (i32.eqz (local.get $ctx)) (then (return)))
    (local.set $p (i32.load offset=240 (local.get $ctx)))
    (if (i32.eqz (local.get $p)) (then (return)))
    (memory.copy (global.get $gl_sw_st) (local.get $p) (i32.const 1792))
    (memory.copy (i32.add (global.get $gl_sw_st) (i32.const 1792))
      (i32.add (local.get $p) (i32.const 1844)) (i32.const 2312))
    (i32.store offset=4104 (global.get $gl_sw_st) (i32.load offset=4160 (local.get $p)))
    (memory.copy (i32.add (global.get $gl_sw_st) (i32.const 4108))
      (i32.add (local.get $p) (i32.const 4164)) (i32.const 16))
    (memory.copy (i32.add (global.get $gl_sw_st) (i32.const 4124))
      (i32.add (local.get $p) (i32.const 4180)) (i32.const 12))
    (global.set $gl_sw_clear_color (i32.load offset=1792 (local.get $p)))
    (global.set $gl_sw_clear_depth_value (i32.load offset=1796 (local.get $p)))
    (global.set $gl_sw_active_unit (i32.load offset=1800 (local.get $p)))
    (global.set $gl_sw_other_bound (i32.load offset=1804 (local.get $p)))
    (global.set $gl_sw_point_size (f32.load offset=1808 (local.get $p)))
    (global.set $gl_sw_line_width (f32.load offset=1812 (local.get $p)))
    (global.set $gl_sw_texgen_modes (i32.load offset=1816 (local.get $p)))
    (global.set $gl_sw_attrib_depth (i32.load offset=1820 (local.get $p)))
    (global.set $gl_sw_fog_mode (i32.load offset=1824 (local.get $p)))
    (global.set $gl_sw_fog_density (f32.load offset=1828 (local.get $p)))
    (global.set $gl_sw_fog_start (f32.load offset=1832 (local.get $p)))
    (global.set $gl_sw_fog_end (f32.load offset=1836 (local.get $p)))
    (global.set $gl_sw_fog_color (i32.load offset=1840 (local.get $p))))

  ;; Both buffers blend against their own destination, after a single
  ;; stencil/depth decision in the shared span.
  (func $gl_sw_second_pixel (param $x i32) (param $y i32) (param $color i32)
      (param $blend i32) (param $src i32) (param $dst i32)
    (local $p i32) (local $old i32)
    (if (i32.eqz (global.get $gl_sw_second)) (then (return)))
    (local.set $p (i32.add (load.field DxObject misc1 (global.get $gl_sw_second))
      (i32.add (i32.mul (i32.add (local.get $y) (global.get $gl_sw_r_dy))
        (load.field DxObject pitch (global.get $gl_sw_second)))
        (i32.shl (i32.add (local.get $x) (global.get $gl_sw_r_dx)) (i32.const 2)))))
    (local.set $old (i32.load (local.get $p)))
    (local.set $color (call $gl_logic_word (local.get $color) (local.get $old)))
    (if (local.get $blend) (then (local.set $color (call $gl_sw_blend_rgba
      (local.get $color) (local.get $old) (local.get $src) (local.get $dst)))))
    (i32.store (local.get $p) (call $gl_color_merge (local.get $old) (local.get $color) (global.get $rast_color_mask))))

  ;; ---- surfaces -----------------------------------------------------------
  ;; The surface GL software draws land on, created on first use at the
  ;; viewport's size, with its depth surface. Flags 1 marks it primary
  ;; because a GL app has no other primary -- that is what makes a --png
  ;; capture and the browser present path find it without being told a slot.
  (func $gl_sw_target (result i32)
    (local $vp i32) (local $w i32) (local $h i32) (local $obj i32) (local $px i32)
    (local $cw i32) (local $ch i32) (local $newfront i32)
    (local.set $vp (call $gl_mtx_export_viewport_ptr))
    (if (global.get $gl_sw_drawable_node) (then
      (local.set $cw (i32.load (global.get $gl_sw_drawable_node)))
      (if (i32.and (i32.gt_s (local.get $cw) (i32.const 0))
          (i32.ne (call $wnd_table_find (local.get $cw)) (i32.const -1))) (then
        (local.set $w (i32.sub (call $client_rect_get_r (local.get $cw)) (call $client_rect_get_l (local.get $cw))))
        (local.set $h (i32.sub (call $client_rect_get_b (local.get $cw)) (call $client_rect_get_t (local.get $cw))))
        (call $gl_sw_export_set_default_size (local.get $w) (local.get $h))))))
    (local.set $w (i32.add (i32.load (local.get $vp)) (i32.load offset=8 (local.get $vp))))
    (local.set $h (i32.add (i32.load offset=4 (local.get $vp)) (i32.load offset=12 (local.get $vp))))
    (if (global.get $gl_sw_rt)
      (then
        ;; A bound DIB is the size it is; only our own target can grow.
        (if (i32.eqz (global.get $gl_sw_rt_obj)) (then (return (global.get $gl_sw_rt))))
        (local.set $cw (load.field DxObject width (global.get $gl_sw_rt)))
        (local.set $ch (load.field DxObject height (global.get $gl_sw_rt)))
        (if (global.get $gl_sw_drawable_known)
          (then
            ;; The host told us the drawable: the target IS it, exactly as a
            ;; WebGL canvas is the window's client area. A viewport bigger
            ;; than it is clipped, not honoured -- Warcraft III sets 800x600
            ;; once on a 640x480 client before settling on 640x480, and
            ;; growing for it left the menu in one corner of a black frame.
            (if (i32.and (i32.eq (global.get $gl_sw_default_w) (local.get $cw))
                         (i32.eq (global.get $gl_sw_default_h) (local.get $ch)))
              (then (return (global.get $gl_sw_rt))))
            (local.set $w (global.get $gl_sw_default_w))
            (local.set $h (global.get $gl_sw_default_h)))
          (else
            ;; No host (a unit test driving the exports): the target is sized
            ;; from the viewport, and that need not be the final one --
            ;; Half-Life draws its loading plaque under a 320x240 viewport
            ;; before the 640x480 one it plays in. Grow, never shrink (a small
            ;; viewport is as often a sub-view as a mode), start clean.
            (if (i32.or (i32.or (i32.lt_s (local.get $w) (i32.const 1))
                                (i32.gt_s (local.get $w) (i32.const 4096)))
                        (i32.or (i32.lt_s (local.get $h) (i32.const 1))
                                (i32.gt_s (local.get $h) (i32.const 4096))))
              (then (return (global.get $gl_sw_rt))))
            (if (i32.and (i32.le_s (local.get $w) (local.get $cw))
                         (i32.le_s (local.get $h) (local.get $ch)))
              (then (return (global.get $gl_sw_rt))))
            (if (i32.lt_s (local.get $w) (local.get $cw)) (then (local.set $w (local.get $cw))))
            (if (i32.lt_s (local.get $h) (local.get $ch)) (then (local.set $h (local.get $ch))))))
        (call $d3dim_worker_fence)))
    (if (global.get $gl_sw_drawable_known)
      (then
        (local.set $w (global.get $gl_sw_default_w))
        (local.set $h (global.get $gl_sw_default_h))))
    ;; A context given no glViewport yet reports all zeroes; fall back to the
    ;; drawable's size, which is GL's own default viewport, and refuse the
    ;; absurd rather than allocate it.
    (if (i32.or (i32.lt_s (local.get $w) (i32.const 1))
                (i32.gt_s (local.get $w) (i32.const 4096)))
      (then (local.set $w (global.get $gl_sw_default_w))))
    (if (i32.or (i32.lt_s (local.get $h) (i32.const 1))
                (i32.gt_s (local.get $h) (i32.const 4096)))
      (then (local.set $h (global.get $gl_sw_default_h))))
    ;; Front first: it is the primary a capture or the browser shows, and a
    ;; front without a back is still a picture, where the reverse is not.
    (local.set $obj (call $d3d9_create_surface
      (local.get $w) (local.get $h) (i32.const 32) (i32.const 1)))
    (if (i32.eqz (local.get $obj)) (then (return (i32.const 0))))
    (local.set $newfront (local.get $obj))
    (local.set $obj (call $d3d9_create_surface
      (local.get $w) (local.get $h) (i32.const 32) (i32.const 4)))
    (if (i32.eqz (local.get $obj)) (then
      (call $gl_sw_drop_surface (local.get $newfront)) (return (i32.const 0))))
    (call $glg_hook_unbind)
    (call $gl_sw_drop_surface (global.get $gl_sw_front_obj))
    (call $gl_sw_drop_surface (global.get $gl_sw_rt_obj))
    (global.set $gl_sw_front_obj (local.get $newfront))
    (global.set $gl_sw_front (call $dx_from_this (local.get $newfront)))
    (global.set $gl_sw_rt_obj (local.get $obj))
    (global.set $gl_sw_rt (call $dx_from_this (local.get $obj)))
    (call $gl_sw_aux_surfaces (local.get $w) (local.get $h))
    (global.get $gl_sw_rt))

  ;; Final release of a surface this file allocated; 0 is no surface.
  (func $gl_sw_drop_surface (param $obj i32)
    (if (local.get $obj)
      (then (drop (call $dx_surface_release (local.get $obj))))))

  ;; The depth surface for a w x h target, and the shared white texel.
  (func $gl_sw_aux_surfaces (param $w i32) (param $h i32)
    (local $obj i32)
    (call $gl_stencil_release)
    (call $gl_accum_release)
    (call $gl_sw_drop_surface (global.get $gl_sw_zbuf_obj))
    (global.set $gl_sw_zbuf_obj (i32.const 0))
    (global.set $gl_sw_zbuf (i32.const 0))
    ;; 16bpp depth: the rasterizer stores z * 65535, so a clear to all-ones
    ;; bytes is exactly GL's default clear depth of 1.0.
    ;; Depth storage must not enter the DirectDraw display fallback either.
    (local.set $obj (call $d3d9_create_surface
      (local.get $w) (local.get $h) (i32.const 16) (i32.const 0)))
    (if (local.get $obj)
      (then
        (global.set $gl_sw_zbuf_obj (local.get $obj))
        (global.set $gl_sw_zbuf (call $dx_from_this (local.get $obj)))
        (call $gl_sw_clear_depth)
        (call $glg_hook_zfresh)))
    (drop (call $rast_white_texel)))

  ;; The shared 1x1 opaque white texture, made on first use. GL draws an
  ;; untextured triangle as it; D3DIM does too when a vertex-fogged
  ;; untextured triangle needs the interpolating span. 0 if it cannot be made.
  (func $rast_white_texel (result i32)
    (local $obj i32)
    (if (i32.eqz (global.get $gl_sw_white))
      (then
        (local.set $obj (call $d3d9_create_surface (i32.const 1) (i32.const 1)
          (i32.const 32) (i32.const 4)))
        (if (local.get $obj)
          (then
            (global.set $gl_sw_white (call $dx_from_this (local.get $obj)))
            (call $dx_surf_fmt_set (global.get $gl_sw_white) (i32.const 5))
            (i32.store (load.field DxObject misc1 (global.get $gl_sw_white))
              (i32.const 0xFFFFFFFF))))))
    (global.get $gl_sw_white))

  ;; PFD_DRAW_TO_BITMAP: draw straight into the DIB selected into the memory
  ;; DC the context was created on. The DIB *is* the colour buffer there --
  ;; the app composes GDI into the same bits between frames and blits them
  ;; around itself (SimGolf, docs/re-notes/simgolf-demo.md) -- so rasterizing
  ;; in place is both the cheapest and the only correct option: a copy from a
  ;; private target would overwrite the guest's own GDI with our background.
  ;; The DxObject made here only DESCRIBES the bitmap's bits; it owns none of
  ;; them and bills no video memory. Drawable teardown frees the descriptor.
  ;; A bottom-up DIB stores GL's bottom row first, so it needs no y flip.
  (func (export "gl_sw_bitmap_valid") (param $hbmp i32) (result i32)
    (call $gl_sw_export_bind_bitmap (local.get $hbmp) (i32.const 1)))

  (func (export "gl_sw_bind_bitmap") (param $hbmp i32) (result i32)
    (call $gl_sw_export_bind_bitmap (local.get $hbmp) (i32.const 0)))

  ;; Returns 1 when bound, 0 for a bitmap the rasterizer cannot target.
  (func $gl_sw_export_bind_bitmap (param $hbmp i32) (param $validate_only i32) (result i32)
    (local $rec i32) (local $bpp i32) (local $obj i32) (local $entry i32)
    (local $w i32) (local $h i32) (local $stride i32) (local $masks i32)
    (call $d3dim_worker_fence)
    (local.set $rec (call $gdi_object_record (local.get $hbmp)))
    (if (i32.eqz (local.get $rec)) (then (return (i32.const 0))))
    (if (i32.eqz (call $gdi_bitmap_record_valid (local.get $rec))) (then (return (i32.const 0))))
    (local.set $bpp (load.field.memarg GdiBitmap bpp (local.get $rec)))
    (local.set $w (load.field.memarg GdiBitmap width (local.get $rec)))
    (local.set $h (load.field.memarg GdiBitmap height (local.get $rec)))
    (local.set $stride (load.field.memarg GdiBitmap stride (local.get $rec)))
    ;; The rasterizer writes 16- and 32-bit targets only.
    (if (i32.and (i32.ne (local.get $bpp) (i32.const 16)) (i32.ne (local.get $bpp) (i32.const 32)))
      (then (return (i32.const 0))))
    (if (i32.gt_u (local.get $stride) (i32.const 0xFFFF))
      (then (return (i32.const 0))))
    (if (local.get $validate_only) (then (return (i32.const 1))))
    (local.set $obj (call $dx_create_com_obj (i32.const 2) (global.get $DX_VTBL_DDSURF2)))
    (if (i32.eqz (local.get $obj)) (then (return (i32.const 0))))
    (local.set $entry (call $dx_from_this (local.get $obj)))
    (store.field DxObject width (local.get $entry) (local.get $w))
    (store.field DxObject height (local.get $entry) (local.get $h))
    (store.field DxObject bpp (local.get $entry) (local.get $bpp))
    (store.field DxObject pitch (local.get $entry) (local.get $stride))
    (store.field DxObject misc1 (local.get $entry) (load.field.memarg GdiBitmap bits (local.get $rec)))
    (store.field DxObject misc2 (local.get $entry) (i32.const 0))
    ;; Borrowed bitmap storage is a raster target, not a displayable
    ;; DirectDraw offscreen. The fallback presenter must leave publication
    ;; to the application's later GDI composition of this DIB.
    (store.field DxObject flags (local.get $entry) (i32.const 0))
    ;; A BI_RGB 16bpp DIB is X1R5G5B5.
    (if (i32.eq (local.get $bpp) (i32.const 16))
      (then
        (call $dx_surf_fmt_set (local.get $entry) (i32.const 2))
        (if (i32.eq (load.field.memarg GdiBitmap palette_count (local.get $rec)) (i32.const 3)) (then
          (local.set $masks (load.field.memarg GdiBitmap palette (local.get $rec)))
          (if (call $gdi_color_masks_valid (local.get $masks)) (then
            (if (i32.and (i32.eq (i32.load (local.get $masks)) (i32.const 0xf800))
                (i32.and (i32.eq (i32.load offset=4 (local.get $masks)) (i32.const 0x7e0))
                  (i32.eq (i32.load offset=8 (local.get $masks)) (i32.const 31)))) (then
              (call $dx_surf_fmt_set (local.get $entry) (i32.const 1))))))))))
    (call $glg_hook_detach)
    (call $gl_sw_drop_surface (global.get $gl_sw_front_obj))
    (call $gl_sw_drop_surface (global.get $gl_sw_rt_obj))
    (global.set $gl_sw_front_obj (i32.const 0))
    (global.set $gl_sw_rt_obj (i32.const 0))
    (global.set $gl_sw_rt (local.get $entry))
    (global.set $gl_sw_default_w (local.get $w))
    (global.set $gl_sw_default_h (local.get $h))
    (global.set $gl_sw_bitmap (local.get $hbmp))
    (global.set $gl_sw_front (i32.const 0))
    (global.set $gl_sw_flip_y (i32.ne
      (i32.and (load.field.memarg GdiBitmap flags (local.get $rec)) (i32.const 2)) (i32.const 0)))
    (call $gl_sw_aux_surfaces (local.get $w) (local.get $h))
    (i32.const 1))

  ;; Stop targeting borrowed bitmap bits without resetting GL state. The
  ;; next window draw allocates its ordinary drawable and depth surfaces.
  (func (export "gl_sw_unbind_bitmap")
    (if (i32.eqz (global.get $gl_sw_bitmap)) (then (return)))
    (call $d3dim_worker_fence)
    (global.set $gl_sw_bitmap (i32.const 0))
    (global.set $gl_sw_rt (i32.const 0))
    (global.set $gl_sw_front (i32.const 0))
    (global.set $gl_sw_flip_y (i32.const 1)))

  (func $gl_sw_clear_depth
    (call $gl_sw_fill_depth (global.get $gl_sw_zbuf)))

  ;; glClearDepth's value (1.0 unless set) over a 16bpp depth surface or a
  ;; view into one, row by row so a scissor view leaves the rest of each row
  ;; alone. Both bytes alike (1.0 is 0xFFFF) is one fill per row.
  (func $gl_sw_fill_depth (param $z i32)
    (local $y i32) (local $h i32) (local $row i32) (local $pitch i32) (local $bytes i32)
    (local $v i32) (local $x i32)
    (if (i32.eqz (local.get $z)) (then (return)))
    (local.set $v (global.get $gl_sw_clear_depth_value))
    (local.set $h (load.field DxObject height (local.get $z)))
    (local.set $pitch (load.field DxObject pitch (local.get $z)))
    (local.set $bytes (i32.shl (load.field DxObject width (local.get $z)) (i32.const 1)))
    (local.set $row (load.field DxObject misc1 (local.get $z)))
    (block $done (loop $lp
      (br_if $done (i32.ge_s (local.get $y) (local.get $h)))
      (if (i32.eq (i32.and (local.get $v) (i32.const 0xFF)) (i32.shr_u (local.get $v) (i32.const 8)))
        (then (memory.fill (local.get $row) (i32.and (local.get $v) (i32.const 0xFF)) (local.get $bytes)))
        (else
          (local.set $x (i32.const 0))
          (block $row_done (loop $px
            (br_if $row_done (i32.ge_u (local.get $x) (local.get $bytes)))
            (i32.store16 (i32.add (local.get $row) (local.get $x)) (local.get $v))
            (local.set $x (i32.add (local.get $x) (i32.const 2)))
            (br $px)))))
      (local.set $row (i32.add (local.get $row) (local.get $pitch)))
      (local.set $y (i32.add (local.get $y) (i32.const 1)))
      (br $lp))))

  ;; ---- scissor ------------------------------------------------------------
  ;; GL_SCISSOR_TEST is honoured by drawing through a VIEW: a descriptor-only
  ;; DxObject whose bits start at the box's top-left pixel, sized to the box,
  ;; with the parent's pitch. The span walker already clips every span to its
  ;; target's width and height, so a view scissors triangles and clears alike
  ;; with no per-pixel test. The two views (colour, depth) own no memory, are
  ;; never released, and are refilled on every use.
  (global $gl_sw_sc_view (mut i32) (i32.const 0))
  (global $gl_sw_sc_zview (mut i32) (i32.const 0))
  ;; The box's origin in surface pixels, row 0 = the surface's first row.
  (global $gl_sw_sc_x (mut i32) (i32.const 0))
  (global $gl_sw_sc_y (mut i32) (i32.const 0))

  (func $gl_sw_view_entry (result i32)
    (local $obj i32)
    (local.set $obj (call $dx_create_com_obj (i32.const 2) (global.get $DX_VTBL_DDSURF2)))
    (if (i32.eqz (local.get $obj)) (then (return (i32.const 0))))
    (call $dx_from_this (local.get $obj)))

  ;; Point $view at the $x,$y,$w,$h rectangle of surface $parent.
  (func $gl_sw_view_fill (param $view i32) (param $parent i32)
    (param $x i32) (param $y i32) (param $w i32) (param $h i32)
    (store.field DxObject width (local.get $view) (local.get $w))
    (store.field DxObject height (local.get $view) (local.get $h))
    (store.field DxObject bpp (local.get $view) (load.field DxObject bpp (local.get $parent)))
    (store.field DxObject pitch (local.get $view) (load.field DxObject pitch (local.get $parent)))
    (store.field DxObject misc1 (local.get $view)
      (i32.add (load.field DxObject misc1 (local.get $parent))
        (i32.add (i32.mul (local.get $y) (load.field DxObject pitch (local.get $parent)))
          (i32.mul (local.get $x)
            (i32.shr_u (load.field DxObject bpp (local.get $parent)) (i32.const 3))))))
    (store.field DxObject misc2 (local.get $view) (i32.const 0))
    ;; Not offscreen, not primary: nothing that walks the DX table for a
    ;; picture should ever mistake a view for one.
    (store.field DxObject flags (local.get $view) (i32.const 0))
    (call $dx_surf_fmt_set (local.get $view) (call $dx_surf_fmt_get (local.get $parent))))

  ;; The colour view for the current scissor box, clamped to the target, with
  ;; the depth view beside it when there is a depth surface; 0 when the box is
  ;; empty, which draws nothing, exactly as GL does.
  (func $gl_sw_scissor_view (result i32)
    (local $s i32) (local $rt i32) (local $tw i32) (local $th i32)
    (local $x i32) (local $y i32) (local $w i32) (local $h i32) (local $x1 i32) (local $y1 i32)
    (local.set $s (global.get $gl_sw_st))
    (local.set $rt (global.get $gl_sw_rt))
    (if (i32.eqz (local.get $rt)) (then (return (i32.const 0))))
    (local.set $tw (load.field DxObject width (local.get $rt)))
    (local.set $th (load.field DxObject height (local.get $rt)))
    (local.set $w (i32.load offset=56 (local.get $s)))
    (local.set $h (i32.load offset=60 (local.get $s)))
    (if (i32.lt_s (local.get $w) (i32.const 0)) (then (return (local.get $rt))))
    (local.set $x (i32.load offset=48 (local.get $s)))
    ;; GL's box is bottom-up; a flipped target's row 0 is the top.
    (local.set $y (select
      (i32.sub (local.get $th) (i32.add (i32.load offset=52 (local.get $s)) (local.get $h)))
      (i32.load offset=52 (local.get $s))
      (global.get $gl_sw_flip_y)))
    (local.set $x1 (i32.add (local.get $x) (local.get $w)))
    (local.set $y1 (i32.add (local.get $y) (local.get $h)))
    (if (i32.lt_s (local.get $x) (i32.const 0)) (then (local.set $x (i32.const 0))))
    (if (i32.lt_s (local.get $y) (i32.const 0)) (then (local.set $y (i32.const 0))))
    (if (i32.gt_s (local.get $x1) (local.get $tw)) (then (local.set $x1 (local.get $tw))))
    (if (i32.gt_s (local.get $y1) (local.get $th)) (then (local.set $y1 (local.get $th))))
    (if (i32.or (i32.le_s (local.get $x1) (local.get $x)) (i32.le_s (local.get $y1) (local.get $y)))
      (then (return (i32.const 0))))
    (if (i32.eqz (global.get $gl_sw_sc_view))
      (then (global.set $gl_sw_sc_view (call $gl_sw_view_entry))))
    (if (i32.eqz (global.get $gl_sw_sc_view)) (then (return (local.get $rt))))
    (call $gl_sw_view_fill (global.get $gl_sw_sc_view) (local.get $rt) (local.get $x) (local.get $y)
      (i32.sub (local.get $x1) (local.get $x)) (i32.sub (local.get $y1) (local.get $y)))
    (if (global.get $gl_sw_zbuf)
      (then
        (if (i32.eqz (global.get $gl_sw_sc_zview))
          (then (global.set $gl_sw_sc_zview (call $gl_sw_view_entry))))
        (if (global.get $gl_sw_sc_zview)
          (then (call $gl_sw_view_fill (global.get $gl_sw_sc_zview) (global.get $gl_sw_zbuf)
            (local.get $x) (local.get $y)
            (i32.sub (local.get $x1) (local.get $x)) (i32.sub (local.get $y1) (local.get $y)))))))
    (global.set $gl_sw_sc_x (local.get $x))
    (global.set $gl_sw_sc_y (local.get $y))
    (global.get $gl_sw_sc_view))

  ;; ---- the call stream ------------------------------------------------------
  (func $gl_sw_clear_selected
    (local $back i32) (local $mode i32) (local $rt i32)
    (local.set $back (global.get $gl_sw_rt))
    (local.set $mode (call $gl_color_selection (i32.const 0)))
    (if (i32.eqz (local.get $mode)) (then (return)))
    (if (call $gl_color_front (local.get $mode)) (then
      (if (global.get $gl_sw_front) (then (global.set $gl_sw_rt (global.get $gl_sw_front))))))
    (local.set $rt (global.get $gl_sw_rt))
    (if (i32.and (i32.load (global.get $gl_sw_st)) (i32.const 32))
      (then (local.set $rt (call $gl_sw_scissor_view))))
    (if (local.get $rt) (then (call $gl_color_clear (local.get $rt))))
    (if (i32.and (call $gl_color_both (local.get $mode)) (i32.ne (global.get $gl_sw_front) (i32.const 0))) (then
      (global.set $gl_sw_rt (global.get $gl_sw_front))
      (local.set $rt (global.get $gl_sw_rt))
      (if (i32.and (i32.load (global.get $gl_sw_st)) (i32.const 32))
        (then (local.set $rt (call $gl_sw_scissor_view))))
      (if (local.get $rt) (then (call $gl_color_clear (local.get $rt))))))
    (global.set $gl_sw_rt (local.get $back)))

  ;; Every GL call on its way into the stream, seen beside $gl_mtx_observe.
  ;; Only calls that change what the software target holds are read. Argument
  ;; i of a call lives at $stack + 4 + 4*i; GLfloat arguments are f32 there.
  (func $gl_sw_observe (param $op i32) (param $stack i32)
    (local $s i32) (local $rt i32) (local $bit i32) (local $mask i32) (local $zv i32)
    (global.set $gl_sw_border_set_failed (i32.const 0))
    (if (i32.eq (local.get $op) (i32.const 180)) (then
      (i32.store offset=4104 (global.get $gl_sw_st) (i32.load offset=4 (local.get $stack))) (return)))
    ;; Attribute frames exist on both routes and are observed exactly once.
    ;; Fog enable also feeds native getters when the drawable uses WebGL.
    (if (i32.eq (local.get $op) (i32.const 76))
      (then (call $gl_sw_push_attrib (i32.load offset=4 (local.get $stack))) (return)))
    (if (i32.eq (local.get $op) (i32.const 77))
      (then (call $gl_sw_pop_attrib) (return)))
    (if (i32.or (i32.eq (local.get $op) (i32.const 8)) (i32.eq (local.get $op) (i32.const 10))) (then
      (local.set $bit (i32.and (call $gl_sw_cap_bit (i32.load offset=4 (local.get $stack))) (i32.const 0xF800040)))
      (if (local.get $bit) (then
        (i32.store (global.get $gl_sw_st) (if (result i32) (i32.eq (local.get $op) (i32.const 10))
          (then (i32.or (i32.load (global.get $gl_sw_st)) (local.get $bit)))
          (else (i32.and (i32.load (global.get $gl_sw_st)) (i32.xor (local.get $bit) (i32.const -1))))))))))
    (local.set $s (global.get $gl_sw_st))
    ;; Pixel-deciding server state is observed on every route: WAT answers
    ;; the glGet*/glIsEnabled queries from it (09a8e) whichever executor
    ;; draws. Only surface and texture-slot work needs the software target.
    (if (i32.eqz (global.get $gl_sw_enabled)) (then
      (if (i32.or (i32.or (i32.or (i32.eq (local.get $op) (i32.const 2)) (i32.eq (local.get $op) (i32.const 55)))
                          (i32.or (i32.eq (local.get $op) (i32.const 43)) (i32.eq (local.get $op) (i32.const 61))))
            (i32.or (i32.or (i32.eq (local.get $op) (i32.const 45)) (i32.eq (local.get $op) (i32.const 47)))
                    (i32.or (i32.eq (local.get $op) (i32.const 46))
                      (i32.or (i32.eq (local.get $op) (i32.const 96)) (i32.eq (local.get $op) (i32.const 112))))))
        (then (return)))))
    ;; A render Worker may still be drawing from the surfaces and texture
    ;; slots these change: 2 glClear, 43 glDeleteTextures, 45 glTexImage2D,
    ;; 55 SwapBuffers, 61 gluBuild2DMipmaps. glTexSubImage2D queues its texels
    ;; behind the draws instead (below). Everything else, glTexParameter
    ;; included, only changes state a queued draw carries its own copy of.
    (if (global.get $gl_sw_host_pending)
      (then (if (i32.or (i32.or (i32.eq (local.get $op) (i32.const 2))
                                (i32.eq (local.get $op) (i32.const 55)))
                  (i32.or (i32.or (i32.eq (local.get $op) (i32.const 43))
                                  (i32.eq (local.get $op) (i32.const 45)))
                          (i32.eq (local.get $op) (i32.const 61))))
        (then (call $d3dim_worker_fence)))))
    ;; A frame that found no Worker tries again on the next one.
    (if (i32.eq (local.get $op) (i32.const 55))
      (then (if (i32.eq (global.get $gl_sw_worker_ok) (i32.const 2))
        (then (global.set $gl_sw_worker_ok (i32.const 0))))))
    ;; GL_LIGHT_MODEL_TWO_SIDE is a lighting parameter, not an enable cap.
    (if (i32.or (i32.eq (local.get $op) (i32.const 70)) (i32.eq (local.get $op) (i32.const 69))) (then
      (if (i32.eq (i32.load offset=4 (local.get $stack)) (i32.const 0x0B52)) (then
        (i32.store (local.get $s) (select
          (i32.or (i32.load (local.get $s)) (i32.const 0x200000))
          (i32.and (i32.load (local.get $s)) (i32.const 0xFFDFFFFF))
          (if (result i32) (i32.eq (local.get $op) (i32.const 70))
            (then (i32.ne (i32.load offset=8 (local.get $stack)) (i32.const 0)))
            (else (f32.ne (f32.reinterpret_i32 (call $gl32 (i32.load offset=8 (local.get $stack)))) (f32.const 0))))))))
      (return)))
    ;; 105 glActiveTextureARB(GL_TEXTURE0_ARB + unit)
    (if (i32.eq (local.get $op) (i32.const 105))
      (then (global.set $gl_sw_active_unit
          (i32.sub (i32.load offset=4 (local.get $stack)) (i32.const 0x84C0)))
        (return)))
    (if (global.get $gl_sw_active_unit)
      (then
        ;; Another unit is active: its texture state is not unit 0's. Unit
        ;; 1's TEXTURE_2D enable and env mode are its own cap bits; units
        ;; above 1 are not rasterized at all.
        (if (i32.and (i32.eq (global.get $gl_sw_active_unit) (i32.const 1))
                     (i32.or (i32.eq (local.get $op) (i32.const 10)) (i32.eq (local.get $op) (i32.const 8))))
          (then (if (i32.eq (i32.load offset=4 (local.get $stack)) (i32.const 0x0DE1))
            (then
              (i32.store (local.get $s) (select
                (i32.or (i32.load (local.get $s)) (i32.const 0x80000))
                (i32.and (i32.load (local.get $s)) (i32.const 0xFFF7FFFF))
                (i32.eq (local.get $op) (i32.const 10))))
              (return)))))
        (if (i32.and (i32.eq (global.get $gl_sw_active_unit) (i32.const 1))
                     (i32.or (i32.eq (local.get $op) (i32.const 44)) (i32.eq (local.get $op) (i32.const 82))))
          (then
            (if (i32.and (i32.eq (i32.load offset=4 (local.get $stack)) (i32.const 0x2300))
                         (i32.eq (i32.load offset=8 (local.get $stack)) (i32.const 0x2200)))
              (then
                (local.set $mask (select
                  (i32.trunc_sat_f32_s (f32.load offset=12 (local.get $stack)))
                  (i32.load offset=12 (local.get $stack))
                  (i32.eq (local.get $op) (i32.const 44))))
                (i32.store (local.get $s) (select
                  (i32.or (i32.load (local.get $s)) (i32.const 0x100000))
                  (i32.and (i32.load (local.get $s)) (i32.const 0xFFEFFFFF))
                  (i32.or (i32.eq (local.get $mask) (i32.const 0x1E01))
                          (i32.eq (local.get $mask) (i32.const 0x2101)))))))
            (return)))
        (if (i32.or (i32.eq (local.get $op) (i32.const 10)) (i32.eq (local.get $op) (i32.const 8)))
          (then (if (i32.or (i32.eq (i32.load offset=4 (local.get $stack)) (i32.const 0x0DE1))
                            (i32.lt_u (i32.sub (i32.load offset=4 (local.get $stack)) (i32.const 0x0C60))
                                      (i32.const 4)))
              (then (return)))))
        (if (i32.lt_u (i32.sub (local.get $op) (i32.const 83)) (i32.const 3))
          (then (return)))
        (if (i32.or (i32.eq (local.get $op) (i32.const 44)) (i32.eq (local.get $op) (i32.const 82)))
          (then (return)))
        (if (i32.eq (local.get $op) (i32.const 42))
          (then
            (if (i32.eq (i32.load offset=4 (local.get $stack)) (i32.const 0x0DE1))
              (then (global.set $gl_sw_other_bound (i32.load offset=8 (local.get $stack)))))
            (return)))
        ;; Texture uploads and parameters go to the name this unit has bound.
        (if (i32.or (i32.or (i32.eq (local.get $op) (i32.const 45)) (i32.eq (local.get $op) (i32.const 47)))
                    (i32.or (i32.or (i32.eq (local.get $op) (i32.const 46)) (i32.or (i32.eq (local.get $op) (i32.const 96)) (i32.eq (local.get $op) (i32.const 112))))
                            (i32.eq (local.get $op) (i32.const 61))))
          (then
            (local.set $bit (i32.load offset=40 (local.get $s)))
            (i32.store offset=40 (local.get $s) (global.get $gl_sw_other_bound))
            (global.set $gl_sw_active_unit (i32.const 0))
            (call $gl_sw_observe (local.get $op) (local.get $stack))
            (global.set $gl_sw_active_unit (i32.const 1))
            (i32.store offset=40 (local.get $s) (local.get $bit))
            (return)))))
    ;; 79 glFogf / 80 glFogi (pname, value) / 78 glFogfv (pname, params)
    (if (i32.eq (local.get $op) (i32.const 79))
      (then (call $gl_sw_fog_param (i32.load offset=4 (local.get $stack))
          (f32.load offset=8 (local.get $stack)) (i32.const 0))
        (return)))
    (if (i32.eq (local.get $op) (i32.const 80))
      (then (call $gl_sw_fog_param (i32.load offset=4 (local.get $stack))
          (f32.convert_i32_s (i32.load offset=8 (local.get $stack))) (i32.const 0))
        (return)))
    (if (i32.eq (local.get $op) (i32.const 78))
      (then
        (if (i32.load offset=8 (local.get $stack))
          (then (call $gl_sw_fog_param (i32.load offset=4 (local.get $stack))
            (f32.reinterpret_i32 (call $gl32 (i32.load offset=8 (local.get $stack))))
            (i32.load offset=8 (local.get $stack)))))
        (return)))
    ;; 83 glTexGeni / 84 glTexGenf / 85 glTexGenfv (coord, GL_TEXTURE_GEN_MODE,
    ;; mode). Only S and T are kept; R and Q have no effect on a 2D lookup.
    (if (i32.lt_u (i32.sub (local.get $op) (i32.const 83)) (i32.const 3))
      (then
        (if (i32.eq (i32.load offset=8 (local.get $stack)) (i32.const 0x2500))
          (then
            (local.set $mask (if (result i32) (i32.eq (local.get $op) (i32.const 83))
              (then (i32.load offset=12 (local.get $stack)))
              (else (if (result i32) (i32.eq (local.get $op) (i32.const 84))
                (then (i32.trunc_sat_f32_s (f32.load offset=12 (local.get $stack))))
                (else (if (result i32) (i32.load offset=12 (local.get $stack))
                  (then (i32.trunc_sat_f32_s (f32.reinterpret_i32
                    (call $gl32 (i32.load offset=12 (local.get $stack))))))
                  (else (i32.const 0))))))))
            (local.set $mask (i32.and (local.get $mask) (i32.const 0xFFFF)))
            (if (i32.eq (i32.load offset=4 (local.get $stack)) (i32.const 0x2000))   ;; GL_S
              (then (global.set $gl_sw_texgen_modes (i32.or
                (i32.and (global.get $gl_sw_texgen_modes) (i32.const 0xFFFF0000))
                (local.get $mask)))))
            (if (i32.eq (i32.load offset=4 (local.get $stack)) (i32.const 0x2001))   ;; GL_T
              (then (global.set $gl_sw_texgen_modes (i32.or
                (i32.and (global.get $gl_sw_texgen_modes) (i32.const 0xFFFF))
                (i32.shl (local.get $mask) (i32.const 16))))))))
        (return)))
    ;; 15 glPointSize(size) / 94 glLineWidth(width). GL ignores a size
    ;; that is not positive (GL_INVALID_VALUE).
    (if (i32.or (i32.eq (local.get $op) (i32.const 15)) (i32.eq (local.get $op) (i32.const 94)))
      (then
        (if (f32.gt (f32.load offset=4 (local.get $stack)) (f32.const 0))
          (then (if (i32.eq (local.get $op) (i32.const 15))
            (then (global.set $gl_sw_point_size (f32.load offset=4 (local.get $stack))))
            (else (global.set $gl_sw_line_width (f32.load offset=4 (local.get $stack)))))))
        (return)))
    ;; 10 glEnable / 8 glDisable
    (if (i32.or (i32.eq (local.get $op) (i32.const 10)) (i32.eq (local.get $op) (i32.const 8)))
      (then
        (local.set $bit (call $gl_sw_cap_bit (i32.load offset=4 (local.get $stack))))
        (i32.store (local.get $s) (select
          (i32.or (i32.load (local.get $s)) (local.get $bit))
          (i32.and (i32.load (local.get $s)) (i32.xor (local.get $bit) (i32.const -1)))
          (i32.eq (local.get $op) (i32.const 10))))
        (return)))
    ;; 1 glBlendFunc(src, dst)
    (if (i32.eq (local.get $op) (i32.const 1))
      (then
        (i32.store offset=4 (local.get $s)
          (call $gl_sw_blend (i32.load offset=4 (local.get $stack)) (i32.const 2)))
        (i32.store offset=8 (local.get $s)
          (call $gl_sw_blend (i32.load offset=8 (local.get $stack)) (i32.const 1)))
        (return)))
    ;; 0 glAlphaFunc(func, GLclampf ref)
    (if (i32.eqz (local.get $op))
      (then
        (i32.store offset=12 (local.get $s) (call $gl_sw_cmp (i32.load offset=4 (local.get $stack))))
        (i32.store offset=16 (local.get $s) (call $gl_sw_u8 (f32.load offset=8 (local.get $stack))))
        (return)))
    ;; 5 glDepthFunc, 6 glDepthMask, 4 glCullFace, 81 glFrontFace
    (if (i32.eq (local.get $op) (i32.const 5))
      (then (i32.store offset=20 (local.get $s) (call $gl_sw_cmp (i32.load offset=4 (local.get $stack))))
        (return)))
    (if (i32.eq (local.get $op) (i32.const 6))
      (then (i32.store offset=24 (local.get $s)
          (i32.ne (i32.and (i32.load offset=4 (local.get $stack)) (i32.const 0xFF)) (i32.const 0)))
        (return)))
    (if (i32.eq (local.get $op) (i32.const 4))
      (then (i32.store offset=28 (local.get $s) (i32.load offset=4 (local.get $stack))) (return)))
    (if (i32.eq (local.get $op) (i32.const 81))
      (then (i32.store offset=32 (local.get $s)
          (i32.eq (i32.load offset=4 (local.get $stack)) (i32.const 0x901)))
        (return)))
    ;; 44 glTexEnvf / 82 glTexEnvi (GL_TEXTURE_ENV, GL_TEXTURE_ENV_MODE, mode).
    ;; DECAL blends texture RGB by texture alpha, retaining primary alpha.
    ;; Any other target is GL_INVALID_ENUM and
    ;; changes nothing: SimGolf passes GL_TEXTURE_2D 474 times asking for
    ;; REPLACE, and real GL keeps MODULATE, so its terrain stays lit.
    (if (i32.or (i32.eq (local.get $op) (i32.const 44)) (i32.eq (local.get $op) (i32.const 82)))
      (then
        (if (i32.and (i32.eq (i32.load offset=4 (local.get $stack)) (i32.const 0x2300))
                     (i32.eq (i32.load offset=8 (local.get $stack)) (i32.const 0x2200)))
          (then
            (local.set $mask (select
              (i32.trunc_sat_f32_s (f32.load offset=12 (local.get $stack)))
              (i32.load offset=12 (local.get $stack))
              (i32.eq (local.get $op) (i32.const 44))))
            (i32.store offset=36 (local.get $s)
              (if (result i32) (i32.eq (local.get $mask) (i32.const 0x2101))
                (then (i32.const 13))
                (else (select (i32.const 2) (i32.const 4)
                  (i32.eq (local.get $mask) (i32.const 0x1E01))))))))
        (return)))
    ;; 42 glBindTexture(target, name), TEXTURE_2D only.
    (if (i32.eq (local.get $op) (i32.const 42))
      (then
        (if (i32.eq (i32.load offset=4 (local.get $stack)) (i32.const 0x0DE1))
          (then (i32.store offset=40 (local.get $s) (i32.load offset=8 (local.get $stack)))))
        (return)))
    ;; 112 glTexParameterfv: read the guest span bytewise so a vector crossing
    ;; sparse pages is not mistaken for one contiguous Wasm allocation.
    (if (i32.eq (local.get $op) (i32.const 112)) (then
      (if (i32.ne (i32.load offset=4 (local.get $stack)) (i32.const 0xde1)) (then (return)))
      (local.set $bit (call $gl_tex_parameter_bytes (local.get $stack)))
      (if (i32.eqz (local.get $bit)) (then (return)))
      (call $gl_copy_from_guest (global.get $gl_sw_scratch)
        (i32.load offset=12 (local.get $stack)) (local.get $bit))
      (if (i32.eq (local.get $bit) (i32.const 16))
        (then (global.set $gl_sw_border_set_failed (i32.eqz
          (call $gl_sw_border_set
            (call $gl_sw_bound_slot (i32.load offset=4 (call $gl_mtx_block)))
            (global.get $gl_sw_scratch)))))
        (else (call $gl_sw_tex_param (i32.load offset=8 (local.get $stack))
          (i32.trunc_sat_f32_s (f32.floor (f32.add
            (f32.load (global.get $gl_sw_scratch)) (f32.const 0.5)))))))
      (return)))
    ;; 46 glTexParameterf / 96 glTexParameteri
    (if (i32.or (i32.eq (local.get $op) (i32.const 46)) (i32.eq (local.get $op) (i32.const 96)))
      (then
        (if (i32.eq (i32.load offset=4 (local.get $stack)) (i32.const 0x0DE1))
          (then (call $gl_sw_tex_param (i32.load offset=8 (local.get $stack))
            (select
              (i32.trunc_sat_f32_s (f32.floor (f32.add
                (f32.load offset=12 (local.get $stack)) (f32.const 0.5))))
              (i32.load offset=12 (local.get $stack))
              (i32.eq (local.get $op) (i32.const 46))))))
        (return)))
    ;; 45 glTexImage2D(target, level, internal, w, h, border, format, type, pixels)
    (if (i32.eq (local.get $op) (i32.const 45))
      (then
        (if (i32.eq (i32.load offset=4 (local.get $stack)) (i32.const 0x0DE1))
          (then (call $gl_sw_tex_image
            (i32.load offset=8 (local.get $stack)) (i32.load offset=12 (local.get $stack))
            (i32.load offset=16 (local.get $stack)) (i32.load offset=20 (local.get $stack))
            (i32.load offset=28 (local.get $stack)) (i32.load offset=32 (local.get $stack))
            (i32.load offset=36 (local.get $stack)))))
        (return)))
    ;; 61 gluBuild2DMipmaps(target, components, w, h, format, type, data)
    (if (i32.eq (local.get $op) (i32.const 61))
      (then
        (if (i32.eq (i32.load offset=4 (local.get $stack)) (i32.const 0x0DE1))
          (then (call $gl_sw_tex_image (i32.const 0)
            (i32.load offset=8 (local.get $stack))
            (i32.load offset=12 (local.get $stack)) (i32.load offset=16 (local.get $stack))
            (i32.load offset=20 (local.get $stack)) (i32.load offset=24 (local.get $stack))
            (i32.load offset=28 (local.get $stack)))))
        (return)))
    ;; 47 glTexSubImage2D(target, level, x, y, w, h, format, type, pixels)
    (if (i32.eq (local.get $op) (i32.const 47))
      (then
        (if (i32.eq (i32.load offset=4 (local.get $stack)) (i32.const 0x0DE1))
          (then (call $gl_sw_tex_sub_image
            (i32.load offset=8 (local.get $stack))
            (i32.load offset=12 (local.get $stack)) (i32.load offset=16 (local.get $stack))
            (i32.load offset=20 (local.get $stack)) (i32.load offset=24 (local.get $stack))
            (i32.load offset=28 (local.get $stack)) (i32.load offset=32 (local.get $stack))
            (i32.load offset=36 (local.get $stack)))))
        (return)))
    ;; 43 glDeleteTextures(n, names)
    (if (i32.eq (local.get $op) (i32.const 43))
      (then (call $gl_sw_delete_textures (i32.load offset=4 (local.get $stack))
          (i32.load offset=8 (local.get $stack)))
        (return)))
    ;; 73 glPixelStorei(GL_UNPACK_ALIGNMENT, n)
    (if (i32.eq (local.get $op) (i32.const 73))
      (then
        (if (i32.eq (i32.load offset=4 (local.get $stack)) (i32.const 0x0CF5))
          (then
            (local.set $mask (i32.load offset=8 (local.get $stack)))
            (if (i32.or (i32.or (i32.eq (local.get $mask) (i32.const 1)) (i32.eq (local.get $mask) (i32.const 2)))
                        (i32.or (i32.eq (local.get $mask) (i32.const 4)) (i32.eq (local.get $mask) (i32.const 8))))
              (then (i32.store offset=44 (local.get $s) (local.get $mask))))))
        (return)))
    ;; 76 glPushAttrib(mask) / 77 glPopAttrib
    ;; 110 glClearDepth(GLclampd): clamped to [0,1], kept as 16-bit depth.
    (if (i32.eq (local.get $op) (i32.const 110))
      (then
        (global.set $gl_sw_clear_depth_value (i32.trunc_sat_f64_u (f64.add
          (f64.mul (f64.min (f64.max (f64.load offset=4 (local.get $stack)) (f64.const 0)) (f64.const 1))
                   (f64.const 65535))
          (f64.const 0.5))))
        (return)))
    ;; 3 glClearColor(four GLclampf)
    (if (i32.eq (local.get $op) (i32.const 3))
      (then
        (global.set $gl_sw_clear_color (i32.or
          (i32.or
            (i32.shl (call $gl_sw_u8 (f32.load offset=16 (local.get $stack))) (i32.const 24))
            (i32.shl (call $gl_sw_u8 (f32.load offset=4 (local.get $stack))) (i32.const 16)))
          (i32.or
            (i32.shl (call $gl_sw_u8 (f32.load offset=8 (local.get $stack))) (i32.const 8))
            (call $gl_sw_u8 (f32.load offset=12 (local.get $stack))))))
        (return)))
    ;; 55 SwapBuffers / wglSwapLayerBuffers: the back buffer becomes the
    ;; picture.
    (if (i32.eq (local.get $op) (i32.const 55))
      (then
        (if (call $glg_swap) (then (return)))
        (if (i32.and (i32.ne (global.get $gl_sw_rt) (i32.const 0))
                     (i32.ne (global.get $gl_sw_front) (i32.const 0)))
          (then
            (call $memcpy (load.field DxObject misc1 (global.get $gl_sw_front))
              (load.field DxObject misc1 (global.get $gl_sw_rt))
              (i32.mul (load.field DxObject pitch (global.get $gl_sw_rt))
                       (load.field DxObject height (global.get $gl_sw_rt))))
            ;; Then clear the back's colour to (0,0,0,0), which is what the
            ;; WebGL backend's drawing buffer does after every composite
            ;; (preserveDrawingBuffer is off). GoldSrc never calls glClear --
            ;; its world covers the screen -- so during Half-Life's black
            ;; intro fade a kept back showed the loading plaque's leftovers
            ;; as a strip down the right edge that the WebGL picture lacks.
            ;; Depth is deliberately kept: the z-trick alternates halves of
            ;; the depth range precisely so it never has to clear it.
            (memory.fill (load.field DxObject misc1 (global.get $gl_sw_rt)) (i32.const 0)
              (i32.mul (load.field DxObject pitch (global.get $gl_sw_rt))
                       (load.field DxObject height (global.get $gl_sw_rt))))
            (global.set $gl_sw_presents (i32.add (global.get $gl_sw_presents) (i32.const 1)))
            (call $glg_after_sw_swap)))
        (return)))
    ;; 18 glScissor(x, y, w, h)
    (if (i32.eq (local.get $op) (i32.const 18))
      (then
        (call $memcpy (i32.add (local.get $s) (i32.const 48))
          (i32.add (local.get $stack) (i32.const 4)) (i32.const 16))
        (return)))
    ;; 2 glClear(mask): COLOR_BUFFER_BIT 0x4000, DEPTH_BUFFER_BIT 0x100.
    (if (i32.eq (local.get $op) (i32.const 2))
      (then
        (local.set $mask (i32.load offset=4 (local.get $stack)))
        (local.set $rt (call $gl_sw_target))
        (if (i32.eqz (local.get $rt)) (then (return)))
        ;; GPU stream (09a8gt) mirrors the clear; 1 = it did the colour part.
        (if (i32.eqz (call $glg_clear (local.get $mask)))
          (then (if (i32.and (local.get $mask) (i32.const 0x4000))
            (then (call $gl_sw_clear_selected)))))
        ;; glClear is scissored too.
        (local.set $zv (global.get $gl_sw_zbuf))
        (if (i32.and (i32.load (local.get $s)) (i32.const 32))
          (then
            (local.set $rt (call $gl_sw_scissor_view))
            (if (i32.eqz (local.get $rt)) (then (return)))
            (if (i32.ne (local.get $rt) (global.get $gl_sw_rt))
              (then (local.set $zv (global.get $gl_sw_sc_zview))))))
        ;; Buffer write masks apply to clears as well as fragment writes.
        (if (i32.and
          (i32.ne (i32.and (local.get $mask) (i32.const 0x100)) (i32.const 0))
          (i32.ne (i32.load offset=24 (local.get $s)) (i32.const 0)))
          (then (call $gl_sw_fill_depth (local.get $zv))))
        (if (i32.and (local.get $mask) (i32.const 0x400))
          (then (call $gl_stencil_clear (local.get $rt)))))))

  ;; ---- lighting -------------------------------------------------------------
  ;; GL 1.x fixed-function lighting per vertex, from the matrix mirror's lights
  ;; (already in eye space: glLightfv transformed them), material and light
  ;; model ambient. Warcraft III lights its terrain and sky with emission and
  ;; ambient; without this every lit surface came out glColor white.
  ;;
  ;; COLOR_MATERIAL currently tracks AMBIENT_AND_DIFFUSE,
  ;; GL's default. GL_NORMALIZE controls post-transform normalization.
  (global $gl_sw_lit (mut i32) (i32.const 0))
  (global $gl_sw_light_block (mut i32) (i32.const 0))
  (global $gl_sw_reverse_normal (mut i32) (i32.const 0))

  (func $gl_sw_m3 (param $m i32) (param $r i32) (param $c i32) (result f32)
    (f32.load (i32.add (local.get $m)
      (i32.shl (i32.add (i32.shl (local.get $c) (i32.const 2)) (local.get $r)) (i32.const 2)))))

  ;; The normal matrix is the inverse-transpose of the modelview's upper
  ;; 3x3. Keep the reciprocal determinant: without GL_NORMALIZE the transformed
  ;; length contributes to diffuse lighting. Singular transforms use 1 here;
  ;; GL leaves the normal transformation undefined for those matrices.
  (func $gl_sw_light_setup (param $b i32)
    (local $m i32) (local $n i32) (local $det f32)
    (global.set $gl_sw_light_block (local.get $b))
    (local.set $m (call $gl_mtx_stack_top (local.get $b) (i32.const 0)))
    (local.set $n (i32.add (global.get $gl_sw_scratch) (i32.const 0x400)))
    (f32.store offset=0 (local.get $n) (f32.sub
      (f32.mul (call $gl_sw_m3 (local.get $m) (i32.const 1) (i32.const 1)) (call $gl_sw_m3 (local.get $m) (i32.const 2) (i32.const 2)))
      (f32.mul (call $gl_sw_m3 (local.get $m) (i32.const 1) (i32.const 2)) (call $gl_sw_m3 (local.get $m) (i32.const 2) (i32.const 1)))))
    (f32.store offset=4 (local.get $n) (f32.sub
      (f32.mul (call $gl_sw_m3 (local.get $m) (i32.const 1) (i32.const 2)) (call $gl_sw_m3 (local.get $m) (i32.const 2) (i32.const 0)))
      (f32.mul (call $gl_sw_m3 (local.get $m) (i32.const 1) (i32.const 0)) (call $gl_sw_m3 (local.get $m) (i32.const 2) (i32.const 2)))))
    (f32.store offset=8 (local.get $n) (f32.sub
      (f32.mul (call $gl_sw_m3 (local.get $m) (i32.const 1) (i32.const 0)) (call $gl_sw_m3 (local.get $m) (i32.const 2) (i32.const 1)))
      (f32.mul (call $gl_sw_m3 (local.get $m) (i32.const 1) (i32.const 1)) (call $gl_sw_m3 (local.get $m) (i32.const 2) (i32.const 0)))))
    (f32.store offset=12 (local.get $n) (f32.sub
      (f32.mul (call $gl_sw_m3 (local.get $m) (i32.const 0) (i32.const 2)) (call $gl_sw_m3 (local.get $m) (i32.const 2) (i32.const 1)))
      (f32.mul (call $gl_sw_m3 (local.get $m) (i32.const 0) (i32.const 1)) (call $gl_sw_m3 (local.get $m) (i32.const 2) (i32.const 2)))))
    (f32.store offset=16 (local.get $n) (f32.sub
      (f32.mul (call $gl_sw_m3 (local.get $m) (i32.const 0) (i32.const 0)) (call $gl_sw_m3 (local.get $m) (i32.const 2) (i32.const 2)))
      (f32.mul (call $gl_sw_m3 (local.get $m) (i32.const 0) (i32.const 2)) (call $gl_sw_m3 (local.get $m) (i32.const 2) (i32.const 0)))))
    (f32.store offset=20 (local.get $n) (f32.sub
      (f32.mul (call $gl_sw_m3 (local.get $m) (i32.const 0) (i32.const 1)) (call $gl_sw_m3 (local.get $m) (i32.const 2) (i32.const 0)))
      (f32.mul (call $gl_sw_m3 (local.get $m) (i32.const 0) (i32.const 0)) (call $gl_sw_m3 (local.get $m) (i32.const 2) (i32.const 1)))))
    (f32.store offset=24 (local.get $n) (f32.sub
      (f32.mul (call $gl_sw_m3 (local.get $m) (i32.const 0) (i32.const 1)) (call $gl_sw_m3 (local.get $m) (i32.const 1) (i32.const 2)))
      (f32.mul (call $gl_sw_m3 (local.get $m) (i32.const 0) (i32.const 2)) (call $gl_sw_m3 (local.get $m) (i32.const 1) (i32.const 1)))))
    (f32.store offset=28 (local.get $n) (f32.sub
      (f32.mul (call $gl_sw_m3 (local.get $m) (i32.const 0) (i32.const 2)) (call $gl_sw_m3 (local.get $m) (i32.const 1) (i32.const 0)))
      (f32.mul (call $gl_sw_m3 (local.get $m) (i32.const 0) (i32.const 0)) (call $gl_sw_m3 (local.get $m) (i32.const 1) (i32.const 2)))))
    (f32.store offset=32 (local.get $n) (f32.sub
      (f32.mul (call $gl_sw_m3 (local.get $m) (i32.const 0) (i32.const 0)) (call $gl_sw_m3 (local.get $m) (i32.const 1) (i32.const 1)))
      (f32.mul (call $gl_sw_m3 (local.get $m) (i32.const 0) (i32.const 1)) (call $gl_sw_m3 (local.get $m) (i32.const 1) (i32.const 0)))))
    ;; det = row 0 of the matrix dotted with row 0 of its cofactors.
    (local.set $det (f32.add (f32.add
      (f32.mul (call $gl_sw_m3 (local.get $m) (i32.const 0) (i32.const 0)) (f32.load offset=0 (local.get $n)))
      (f32.mul (call $gl_sw_m3 (local.get $m) (i32.const 0) (i32.const 1)) (f32.load offset=4 (local.get $n))))
      (f32.mul (call $gl_sw_m3 (local.get $m) (i32.const 0) (i32.const 2)) (f32.load offset=8 (local.get $n)))))
    (f32.store offset=36 (local.get $n)
      (if (result f32) (f32.ne (local.get $det) (f32.const 0))
        (then (f32.div (f32.const 1) (local.get $det))) (else (f32.const 1)))))

  ;; Normalize the three f32 at $v in place; a zero vector is left alone.
  (func $gl_sw_normalize3 (param $v i32)
    (local $len f32)
    (local.set $len (f32.sqrt (f32.add (f32.add
      (f32.mul (f32.load (local.get $v)) (f32.load (local.get $v)))
      (f32.mul (f32.load offset=4 (local.get $v)) (f32.load offset=4 (local.get $v))))
      (f32.mul (f32.load offset=8 (local.get $v)) (f32.load offset=8 (local.get $v))))))
    (if (f32.gt (local.get $len) (f32.const 0))
      (then
        (f32.store (local.get $v) (f32.div (f32.load (local.get $v)) (local.get $len)))
        (f32.store offset=4 (local.get $v) (f32.div (f32.load offset=4 (local.get $v)) (local.get $len)))
        (f32.store offset=8 (local.get $v) (f32.div (f32.load offset=8 (local.get $v)) (local.get $len))))))

  (func $gl_sw_dot3 (param $a i32) (param $b i32) (result f32)
    (f32.add (f32.add
      (f32.mul (f32.load (local.get $a)) (f32.load (local.get $b)))
      (f32.mul (f32.load offset=4 (local.get $a)) (f32.load offset=4 (local.get $b))))
      (f32.mul (f32.load offset=8 (local.get $a)) (f32.load offset=8 (local.get $b)))))

  ;; The lit colour of the 60-byte GL vertex $v (position +0, colour +12,
  ;; normal +36) as four f32 at $dst. Scratch at +0x430: eye normal, eye
  ;; position, light vector, half vector, 16 bytes each.
  (func $gl_sw_light_vertex (param $v i32) (param $dst i32)
    (call $gl_sw_light_evaluate (local.get $v) (local.get $dst) (i32.const 0)))

  (func $gl_sw_light_evaluate (param $v i32) (param $dst i32) (param $normal_ready i32)
    (local $b i32) (local $nm i32) (local $t i32) (local $mask i32) (local $i i32)
    (local $light i32) (local $amb i32) (local $dif i32) (local $spec i32) (local $c i32)
    (local $ndl f32) (local $ndh f32) (local $sp f32) (local $w f32) (local $k i32)
    (local $has_spec i32) (local $mat i32) (local $factor f32)
    (local $emission i32) (local $cm i32) (local $face i32)
    (local.set $b (global.get $gl_sw_light_block))
    (local.set $nm (i32.add (global.get $gl_sw_scratch) (i32.const 0x400)))
    (local.set $t (i32.add (global.get $gl_sw_scratch) (i32.const 0x430)))
    ;; Eye normal.
    (local.set $k (i32.const 0))
    (if (local.get $normal_ready)
      (then (memory.copy (local.get $t) (i32.add (local.get $v) (i32.const 36)) (i32.const 12)))
      (else
    (loop $rows
      (f32.store (i32.add (local.get $t) (i32.shl (local.get $k) (i32.const 2)))
        (f32.mul (f32.load offset=36 (local.get $nm))
          (f32.add (f32.add
            (f32.mul (f32.load (i32.add (local.get $nm) (i32.mul (local.get $k) (i32.const 12))))
                     (f32.load offset=36 (local.get $v)))
            (f32.mul (f32.load offset=4 (i32.add (local.get $nm) (i32.mul (local.get $k) (i32.const 12))))
                     (f32.load offset=40 (local.get $v))))
            (f32.mul (f32.load offset=8 (i32.add (local.get $nm) (i32.mul (local.get $k) (i32.const 12))))
                     (f32.load offset=44 (local.get $v))))))
      (local.set $k (i32.add (local.get $k) (i32.const 1)))
      (br_if $rows (i32.lt_u (local.get $k) (i32.const 3))))))

    (if (i32.and (i32.load (global.get $gl_sw_st)) (i32.const 0x400000))
      (then (call $gl_sw_normalize3 (local.get $t))))
    (if (global.get $gl_sw_reverse_normal) (then
      (f32.store (local.get $t) (f32.neg (f32.load (local.get $t))))
      (f32.store offset=4 (local.get $t) (f32.neg (f32.load offset=4 (local.get $t))))
      (f32.store offset=8 (local.get $t) (f32.neg (f32.load offset=8 (local.get $t))))))
    (local.set $mat (i32.add (local.get $b) (select (i32.const 11088) (i32.const 8880) (global.get $gl_sw_reverse_normal))))
    (local.set $amb (local.get $mat))
    (local.set $dif (i32.add (local.get $mat) (i32.const 16)))
    (local.set $spec (i32.add (local.get $mat) (i32.const 32)))
    (local.set $emission (i32.add (local.get $mat) (i32.const 48)))
    (local.set $face (i32.load offset=4116 (global.get $gl_sw_st)))
    (if (i32.and (i32.ne (i32.and (i32.load (global.get $gl_sw_st)) (i32.const 0x10000)) (i32.const 0))
        (i32.or (i32.eq (local.get $face) (i32.const 0x408))
          (i32.eq (local.get $face) (select (i32.const 0x405) (i32.const 0x404) (global.get $gl_sw_reverse_normal))))) (then
      (local.set $cm (i32.load offset=4120 (global.get $gl_sw_st)))
      (if (i32.or (i32.eq (local.get $cm) (i32.const 0x1200)) (i32.eq (local.get $cm) (i32.const 0x1602)))
        (then (local.set $amb (i32.add (local.get $v) (i32.const 12)))))
      (if (i32.or (i32.eq (local.get $cm) (i32.const 0x1201)) (i32.eq (local.get $cm) (i32.const 0x1602)))
        (then (local.set $dif (i32.add (local.get $v) (i32.const 12)))))
      (if (i32.eq (local.get $cm) (i32.const 0x1202))
        (then (local.set $spec (i32.add (local.get $v) (i32.const 12)))))
      (if (i32.eq (local.get $cm) (i32.const 0x1600))
        (then (local.set $emission (i32.add (local.get $v) (i32.const 12)))))))
    (local.set $has_spec (i32.or (i32.or
      (f32.ne (f32.load (local.get $spec)) (f32.const 0))
      (f32.ne (f32.load offset=4 (local.get $spec)) (f32.const 0)))
      (f32.ne (f32.load offset=8 (local.get $spec)) (f32.const 0))))
    ;; Eye position, only for positional lights.
    (call $gl_mtx_set4 (i32.add (local.get $t) (i32.const 64))
      (f32.load (local.get $v)) (f32.load offset=4 (local.get $v))
      (f32.load offset=8 (local.get $v)) (f32.load offset=56 (local.get $v)))
    (call $gl_mtx_transform4 (i32.add (local.get $t) (i32.const 16))
      (call $gl_mtx_stack_top (local.get $b) (i32.const 0))
      (i32.add (local.get $t) (i32.const 64)))
    ;; A projective vertex's eye point is xyz / w (w = 0 stays a direction).
    (call $gl_sw_dehomogenize (i32.add (local.get $t) (i32.const 16)))
    ;; emission + material ambient * light model ambient
    (local.set $k (i32.const 0))
    (loop $init
      (local.set $c (i32.shl (local.get $k) (i32.const 2)))
      (f32.store (i32.add (local.get $dst) (local.get $c))
        (f32.add (f32.load (i32.add (local.get $emission) (local.get $c)))
          (f32.mul (f32.load (i32.add (local.get $amb) (local.get $c)))
                   (f32.load offset=8352 (i32.add (local.get $b) (local.get $c))))))
      (local.set $k (i32.add (local.get $k) (i32.const 1)))
      (br_if $init (i32.lt_u (local.get $k) (i32.const 3))))
    (local.set $mask (i32.and (i32.shr_u (i32.load (global.get $gl_sw_st)) (i32.const 8))
      (i32.const 255)))
    (local.set $i (i32.const 0))
    (block $lights_done (loop $lights
      (br_if $lights_done (i32.eqz (local.get $mask)))
      (if (i32.and (local.get $mask) (i32.const 1))
        (then
          (local.set $light (call $gl_mtx_light_slot (local.get $b) (local.get $i)))
          ;; Light vector: the direction for w == 0, else toward the position.
          (local.set $w (f32.load offset=12 (local.get $light)))
          (if (f32.eq (local.get $w) (f32.const 0))
            (then (call $gl_mtx_set4 (i32.add (local.get $t) (i32.const 32))
              (f32.load (local.get $light)) (f32.load offset=4 (local.get $light))
              (f32.load offset=8 (local.get $light)) (f32.const 0)))
            (else (call $gl_mtx_set4 (i32.add (local.get $t) (i32.const 32))
              (f32.sub (f32.div (f32.load (local.get $light)) (local.get $w))
                       (f32.load offset=16 (local.get $t)))
              (f32.sub (f32.div (f32.load offset=4 (local.get $light)) (local.get $w))
                       (f32.load offset=20 (local.get $t)))
              (f32.sub (f32.div (f32.load offset=8 (local.get $light)) (local.get $w))
                       (f32.load offset=24 (local.get $t)))
              (f32.const 0))))
          (local.set $factor (call $gl_lmf_light_factor (local.get $b) (local.get $i) (i32.add (local.get $t) (i32.const 32)) (local.get $w)))
          (call $gl_sw_normalize3 (i32.add (local.get $t) (i32.const 32)))
          (local.set $ndl (f32.max (f32.const 0)
            (call $gl_sw_dot3 (local.get $t) (i32.add (local.get $t) (i32.const 32)))))
          (local.set $sp (f32.const 0))
          (if (i32.and (local.get $has_spec) (f32.gt (local.get $ndl) (f32.const 0)))
            (then
              ;; Blinn half vector with GL's default infinite viewer (0,0,1).
              (call $gl_mtx_set4 (i32.add (local.get $t) (i32.const 48))
                (f32.load offset=32 (local.get $t)) (f32.load offset=36 (local.get $t))
                (f32.add (f32.load offset=40 (local.get $t)) (f32.const 1)) (f32.const 0))
              (if (i32.load offset=11192 (local.get $b)) (then
                (call $gl_mtx_set4 (i32.add (local.get $t) (i32.const 80))
                  (f32.neg (f32.load offset=16 (local.get $t))) (f32.neg (f32.load offset=20 (local.get $t)))
                  (f32.neg (f32.load offset=24 (local.get $t))) (f32.const 0))
                (call $gl_sw_normalize3 (i32.add (local.get $t) (i32.const 80)))
                (call $gl_mtx_set4 (i32.add (local.get $t) (i32.const 48))
                  (f32.add (f32.load offset=32 (local.get $t)) (f32.load offset=80 (local.get $t)))
                  (f32.add (f32.load offset=36 (local.get $t)) (f32.load offset=84 (local.get $t)))
                  (f32.add (f32.load offset=40 (local.get $t)) (f32.load offset=88 (local.get $t))) (f32.const 0))))
              (call $gl_sw_normalize3 (i32.add (local.get $t) (i32.const 48)))
              (local.set $ndh (f32.max (f32.const 0)
                (call $gl_sw_dot3 (local.get $t) (i32.add (local.get $t) (i32.const 48)))))
              (local.set $sp (f32.demote_f64 (call $host_math_pow
                (f64.promote_f32 (local.get $ndh))
                (f64.promote_f32 (f32.load offset=64 (local.get $mat))))))))
          (local.set $k (i32.const 0))
          (loop $ch
            (local.set $c (i32.shl (local.get $k) (i32.const 2)))
            (f32.store (i32.add (local.get $dst) (local.get $c))
              (f32.add (f32.load (i32.add (local.get $dst) (local.get $c)))
                (f32.mul (local.get $factor) (f32.add (f32.add
                  (f32.mul (f32.load (i32.add (local.get $amb) (local.get $c)))
                           (f32.load offset=16 (i32.add (local.get $light) (local.get $c))))
                  (f32.mul (local.get $ndl)
                    (f32.mul (f32.load (i32.add (local.get $dif) (local.get $c)))
                             (f32.load offset=32 (i32.add (local.get $light) (local.get $c))))))
                  (f32.mul (local.get $sp)
                    (f32.mul (f32.load (i32.add (local.get $spec) (local.get $c)))
                             (f32.load offset=48 (i32.add (local.get $light) (local.get $c)))))))))
            (local.set $k (i32.add (local.get $k) (i32.const 1)))
            (br_if $ch (i32.lt_u (local.get $k) (i32.const 3))))))
      (local.set $mask (i32.shr_u (local.get $mask) (i32.const 1)))
      (local.set $i (i32.add (local.get $i) (i32.const 1)))
      (br $lights)))
    ;; Alpha is the material diffuse's.
    (f32.store offset=12 (local.get $dst) (f32.load offset=12 (local.get $dif))))

  ;; ---- texgen ---------------------------------------------------------------
  ;; Draw-owned core OBJECT_LINEAR state: the public context's two 148-byte
  ;; texgen records, or the queued packet's copy. Linear modes share this state.
  (global $gl_sw_object_draw (mut i32) (i32.const 0))

  ;; Generate only enabled OBJECT_LINEAR components. The object vertex is
  ;; homogeneous (w at +56), never modelview transformed or dehomogenized.
  ;; Disabled and other-mode components retain their explicit/sphere values.
  (func $gl_sw_object_linear (param $src i32) (param $tex i32) (param $unit i32)
    (local $p i32) (local $plane i32) (local $i i32)
    (if (i32.eqz (global.get $gl_sw_object_draw)) (then (return)))
    (local.set $p (i32.add (global.get $gl_sw_object_draw) (i32.mul (local.get $unit) (i32.const 148))))
    (loop $coords
      (if (i32.and
          (i32.ne (i32.and (i32.load (local.get $p)) (i32.shl (i32.const 1) (local.get $i))) (i32.const 0))
          (i32.eq (i32.load (i32.add (local.get $p) (i32.add (i32.const 4) (i32.shl (local.get $i) (i32.const 2))))) (i32.const 0x2401)))
        (then
          (local.set $plane (i32.add (local.get $p) (i32.add (i32.const 20) (i32.shl (local.get $i) (i32.const 4)))))
          (f32.store (i32.add (local.get $tex) (i32.shl (local.get $i) (i32.const 2)))
            (f32.add (f32.add
              (f32.mul (f32.load (local.get $plane)) (f32.load (local.get $src)))
              (f32.mul (f32.load offset=4 (local.get $plane)) (f32.load offset=4 (local.get $src))))
              (f32.add
                (f32.mul (f32.load offset=8 (local.get $plane)) (f32.load offset=8 (local.get $src)))
                (f32.mul (f32.load offset=12 (local.get $plane)) (f32.load offset=56 (local.get $src))))))))
      (local.set $i (i32.add (local.get $i) (i32.const 1)))
      (br_if $coords (i32.lt_u (local.get $i) (i32.const 4)))))

  ;; EYE_PLANE is already captured as M_set^-T * plane by the public setter.
  ;; Evaluate against M_draw * object, without dehomogenizing either operand.
  ;; Generation precedes the texture matrix; disabled/other-mode axes survive.
  (func $gl_sw_eye_linear (param $src i32) (param $tex i32) (param $unit i32)
    (local $p i32) (local $plane i32) (local $i i32)
    (local $x f32) (local $y f32) (local $z f32) (local $w f32)
    (local $ex f32) (local $ey f32) (local $ez f32) (local $ew f32)
    (if (i32.eqz (global.get $gl_sw_object_draw)) (then (return)))
    (local.set $p (i32.add (global.get $gl_sw_object_draw) (i32.mul (local.get $unit) (i32.const 148))))
    (local.set $x (f32.load (local.get $src)))
    (local.set $y (f32.load offset=4 (local.get $src)))
    (local.set $z (f32.load offset=8 (local.get $src)))
    (local.set $w (f32.load offset=56 (local.get $src)))
    (local.set $ex (call $gl_sw_mtx_row (global.get $gl_sw_mv) (i32.const 0) (local.get $x) (local.get $y) (local.get $z) (local.get $w)))
    (local.set $ey (call $gl_sw_mtx_row (global.get $gl_sw_mv) (i32.const 4) (local.get $x) (local.get $y) (local.get $z) (local.get $w)))
    (local.set $ez (call $gl_sw_mtx_row (global.get $gl_sw_mv) (i32.const 8) (local.get $x) (local.get $y) (local.get $z) (local.get $w)))
    (local.set $ew (call $gl_sw_mtx_row (global.get $gl_sw_mv) (i32.const 12) (local.get $x) (local.get $y) (local.get $z) (local.get $w)))
    (loop $coords
      (if (i32.and
          (i32.ne (i32.and (i32.load (local.get $p)) (i32.shl (i32.const 1) (local.get $i))) (i32.const 0))
          (i32.eq (i32.load (i32.add (local.get $p) (i32.add (i32.const 4) (i32.shl (local.get $i) (i32.const 2))))) (i32.const 0x2400)))
        (then
          (local.set $plane (i32.add (local.get $p) (i32.add (i32.const 84) (i32.shl (local.get $i) (i32.const 4)))))
          (f32.store (i32.add (local.get $tex) (i32.shl (local.get $i) (i32.const 2)))
            (f32.add (f32.add
              (f32.mul (f32.load (local.get $plane)) (local.get $ex))
              (f32.mul (f32.load offset=4 (local.get $plane)) (local.get $ey)))
              (f32.add
                (f32.mul (f32.load offset=8 (local.get $plane)) (local.get $ez))
                (f32.mul (f32.load offset=12 (local.get $plane)) (local.get $ew)))))))
      (local.set $i (i32.add (local.get $i) (i32.const 1)))
      (br_if $coords (i32.lt_u (local.get $i) (i32.const 4)))))

  ;; GL_SPHERE_MAP on S and T, the one texgen mode the WebGL backend draws, by
  ;; the same formula: reflect the eye vector about the eye normal, then
  ;; s,t = r.xy / (2 sqrt(rx^2 + ry^2 + (rz+1)^2)) + 0.5. The texture matrix
  ;; still applies after. Scratch +0x600: eye normal, eye position, a vec4.
  ;; Each unit owns independent S/T modes and enables in the draw snapshot.
  (func $gl_sw_sphere_components (param $unit i32) (result i32)
    (local $p i32) (local $enabled i32)
    (if (i32.eqz (global.get $gl_sw_object_draw)) (then
      ;; The context-free software observer retains its original unit-0
      ;; enable/mode words. Public draws always use the owned records below.
      (if (local.get $unit) (then (return (i32.const 0))))
      (local.set $enabled (i32.shr_u (i32.load (global.get $gl_sw_st)) (i32.const 17)))
      (return (i32.or
        (i32.and (local.get $enabled) (i32.eq
          (i32.and (global.get $gl_sw_texgen_modes) (i32.const 0xFFFF)) (i32.const 0x2402)))
        (i32.and (local.get $enabled) (i32.shl (i32.eq
          (i32.shr_u (global.get $gl_sw_texgen_modes) (i32.const 16)) (i32.const 0x2402)) (i32.const 1)))))))
    (local.set $p (i32.add (global.get $gl_sw_object_draw) (i32.mul (local.get $unit) (i32.const 148))))
    (local.set $enabled (i32.load (local.get $p)))
    (i32.or
      (i32.and (local.get $enabled)
        (i32.eq (i32.load offset=4 (local.get $p)) (i32.const 0x2402)))
      (i32.and (local.get $enabled) (i32.shl
        (i32.eq (i32.load offset=8 (local.get $p)) (i32.const 0x2402)) (i32.const 1)))))

  (func $gl_sw_sphere_map (param $v i32) (param $tex i32) (param $unit i32)
    (local $mask i32) (local $result i32)
    (local.set $mask (call $gl_sw_sphere_components (local.get $unit)))
    (if (i32.eqz (local.get $mask)) (then (return)))
    ;; Preserve the existing evaluator's arithmetic, including paired output.
    ;; Its private result at +0x650 does not alias its +0x600..+0x62F work.
    (local.set $result (i32.add (global.get $gl_sw_scratch) (i32.const 0x650)))
    (memory.copy (i32.add (local.get $result) (i32.const 16)) (local.get $tex) (i32.const 8))
    (call $gl_sw_sphere_evaluate (local.get $v) (local.get $result) (i32.const 0))
    (if (i32.and (local.get $mask) (i32.const 1))
      (then (f32.store (local.get $tex) (f32.load offset=16 (local.get $result)))))
    (if (i32.and (local.get $mask) (i32.const 2))
      (then (f32.store offset=4 (local.get $tex) (f32.load offset=20 (local.get $result))))))

  (func $gl_sw_sphere_evaluate (param $v i32) (param $clip i32) (param $normal_ready i32)
    (local $nm i32) (local $t i32) (local $k i32) (local $d f32)
    (local $rx f32) (local $ry f32) (local $rz f32) (local $m f32)
    (local.set $nm (i32.add (global.get $gl_sw_scratch) (i32.const 0x400)))
    (local.set $t (i32.add (global.get $gl_sw_scratch) (i32.const 0x600)))
    (if (local.get $normal_ready)
      (then (memory.copy (local.get $t) (i32.add (local.get $v) (i32.const 36)) (i32.const 12)))
      (else
    (loop $rows
      (f32.store (i32.add (local.get $t) (i32.shl (local.get $k) (i32.const 2)))
        (f32.mul (f32.load offset=36 (local.get $nm))
          (f32.add (f32.add
            (f32.mul (f32.load (i32.add (local.get $nm) (i32.mul (local.get $k) (i32.const 12))))
                     (f32.load offset=36 (local.get $v)))
            (f32.mul (f32.load offset=4 (i32.add (local.get $nm) (i32.mul (local.get $k) (i32.const 12))))
                     (f32.load offset=40 (local.get $v))))
            (f32.mul (f32.load offset=8 (i32.add (local.get $nm) (i32.mul (local.get $k) (i32.const 12))))
                     (f32.load offset=44 (local.get $v))))))
      (local.set $k (i32.add (local.get $k) (i32.const 1)))
      (br_if $rows (i32.lt_u (local.get $k) (i32.const 3))))))

    (call $gl_sw_normalize3 (local.get $t))
    (call $gl_mtx_set4 (i32.add (local.get $t) (i32.const 32))
      (f32.load (local.get $v)) (f32.load offset=4 (local.get $v))
      (f32.load offset=8 (local.get $v)) (f32.load offset=56 (local.get $v)))
    (call $gl_mtx_transform4 (i32.add (local.get $t) (i32.const 16))
      (call $gl_mtx_stack_top (global.get $gl_sw_light_block) (i32.const 0))
      (i32.add (local.get $t) (i32.const 32)))
    (call $gl_sw_normalize3 (i32.add (local.get $t) (i32.const 16)))
    ;; r = e - 2 (n . e) n
    (local.set $d (f32.mul (f32.const 2)
      (call $gl_sw_dot3 (local.get $t) (i32.add (local.get $t) (i32.const 16)))))
    (local.set $rx (f32.sub (f32.load offset=16 (local.get $t)) (f32.mul (local.get $d) (f32.load (local.get $t)))))
    (local.set $ry (f32.sub (f32.load offset=20 (local.get $t)) (f32.mul (local.get $d) (f32.load offset=4 (local.get $t)))))
    (local.set $rz (f32.add (f32.sub (f32.load offset=24 (local.get $t))
      (f32.mul (local.get $d) (f32.load offset=8 (local.get $t)))) (f32.const 1)))
    (local.set $m (f32.mul (f32.const 2) (f32.sqrt (f32.add
      (f32.add (f32.mul (local.get $rx) (local.get $rx)) (f32.mul (local.get $ry) (local.get $ry)))
      (f32.mul (local.get $rz) (local.get $rz))))))
    (if (f32.gt (local.get $m) (f32.const 0.000001))
      (then
        (f32.store offset=16 (local.get $clip) (f32.add (f32.div (local.get $rx) (local.get $m)) (f32.const 0.5)))
        (f32.store offset=20 (local.get $clip) (f32.add (f32.div (local.get $ry) (local.get $m)) (f32.const 0.5))))))

  ;; xyz /= w in place for a homogeneous eye point; w = 1 and w = 0 are kept.
  (func $gl_sw_dehomogenize (param $p i32)
    (local $w f32)
    (local.set $w (f32.load offset=12 (local.get $p)))
    (if (i32.or (f32.eq (local.get $w) (f32.const 1)) (f32.eq (local.get $w) (f32.const 0))) (then (return)))
    (f32.store (local.get $p) (f32.div (f32.load (local.get $p)) (local.get $w)))
    (f32.store offset=4 (local.get $p) (f32.div (f32.load offset=4 (local.get $p)) (local.get $w)))
    (f32.store offset=8 (local.get $p) (f32.div (f32.load offset=8 (local.get $p)) (local.get $w)))
    (f32.store offset=12 (local.get $p) (f32.const 1)))

  ;; ---- texture matrix -------------------------------------------------------
  ;; Top of texture unit 0's stack while a draw is consumed, or 0 for identity.
  (global $gl_sw_texmtx (mut i32) (i32.const 0))

  (func $gl_sw_mtx_is_identity (param $m i32) (result i32)
    (local $i i32) (local $want f32)
    (loop $lp
      (local.set $want (select (f32.const 1) (f32.const 0)
        (i32.eqz (i32.rem_u (local.get $i) (i32.const 5)))))
      (if (f32.ne (f32.load (i32.add (local.get $m) (i32.shl (local.get $i) (i32.const 2))))
                  (local.get $want))
        (then (return (i32.const 0))))
      (local.set $i (i32.add (local.get $i) (i32.const 1)))
      (br_if $lp (i32.lt_u (local.get $i) (i32.const 16))))
    (i32.const 1))

  ;; The full (s, t, r, q) -- s, t at $p, r and q given -- through the
  ;; column-major texture matrix $m, kept homogeneous: S and T replace s and t
  ;; at $p and Q goes to $qp. Every primitive divides per fragment (triangles
  ;; and lines interpolate S/w, T/w and Q/w; a point's one sample divides
  ;; once), so neither a projective matrix nor glTexCoord4f's q is reduced to
  ;; an affine approximation by dividing at the vertices.
  (func $gl_sw_tex_transform_homogeneous (param $m i32) (param $p i32) (param $qp i32)
      (param $r f32) (param $q f32)
    (local $s f32) (local $t f32)
    (local.set $s (f32.load (local.get $p)))
    (local.set $t (f32.load offset=4 (local.get $p)))
    (f32.store (local.get $qp) (call $gl_sw_mtx_row (local.get $m) (i32.const 12)
      (local.get $s) (local.get $t) (local.get $r) (local.get $q)))
    (f32.store (local.get $p) (call $gl_sw_mtx_row (local.get $m) (i32.const 0)
      (local.get $s) (local.get $t) (local.get $r) (local.get $q)))
    (f32.store offset=4 (local.get $p) (call $gl_sw_mtx_row (local.get $m) (i32.const 4)
      (local.get $s) (local.get $t) (local.get $r) (local.get $q))))

  ;; One row of column-major $m (row byte offset $row: 0, 4, 8, 12) times
  ;; (s, t, r, q).
  (func $gl_sw_mtx_row (param $m i32) (param $row i32)
      (param $s f32) (param $t f32) (param $r f32) (param $q f32) (result f32)
    (local.set $m (i32.add (local.get $m) (local.get $row)))
    (f32.add
      (f32.add (f32.mul (f32.load (local.get $m)) (local.get $s))
               (f32.mul (f32.load offset=16 (local.get $m)) (local.get $t)))
      (f32.add (f32.mul (f32.load offset=32 (local.get $m)) (local.get $r))
               (f32.mul (f32.load offset=48 (local.get $m)) (local.get $q)))))

  ;; GL's fog coordinate: the eye-space distance |z_e / w_e| of the object
  ;; point at $p, through the modelview matrix $gl_sw_mv. Clip w equals it
  ;; only under a perspective projection; an orthographic one gives w = 1
  ;; for every vertex, and Oni's menu (glOrtho, linear fog 0.975..1) came
  ;; out entirely fog-coloured gray while WebGL drew it clear.
  (global $gl_sw_mv (mut i32) (i32.const 0))
  (func $gl_sw_eye_distance (param $p i32) (result f32)
    (local $ze f32) (local $we f32) (local $x f32) (local $y f32) (local $z f32) (local $w f32)
    (local.set $x (f32.load (local.get $p)))
    (local.set $y (f32.load offset=4 (local.get $p)))
    (local.set $z (f32.load offset=8 (local.get $p)))
    (local.set $w (f32.load offset=12 (local.get $p)))
    (local.set $ze (call $gl_sw_mtx_row (global.get $gl_sw_mv) (i32.const 8)
      (local.get $x) (local.get $y) (local.get $z) (local.get $w)))
    (local.set $we (call $gl_sw_mtx_row (global.get $gl_sw_mv) (i32.const 12)
      (local.get $x) (local.get $y) (local.get $z) (local.get $w)))
    (if (f32.ne (local.get $we) (f32.const 0))
      (then (local.set $ze (f32.div (local.get $ze) (local.get $we)))))
    (f32.abs (local.get $ze)))

  ;; One 76-byte GL vertex at $src into clip record $k: transformed, texture
  ;; matrix applied, lit or its colour copied. Returns 1 when it is on the
  ;; inside of the near plane, | 2 when on the inside of the far one.
  (func $gl_sw_xform_vertex (param $mvp i32) (param $src i32) (param $k i32) (result i32)
    (local $clip i32) (local $tmp i32) (local $bits i32)
    (local.set $tmp (i32.add (global.get $gl_sw_scratch) (i32.const 64)))
    ;; (x, y, z, w): w is 1 except for projective vertices (glVertex4f/4fv),
    ;; and the clip and divide below are already homogeneous.
    (call $gl_mtx_set4 (local.get $tmp)
      (f32.load (local.get $src))
      (f32.load offset=4 (local.get $src))
      (f32.load offset=8 (local.get $src))
      (f32.load offset=56 (local.get $src)))
    (local.set $clip (call $gl_sw_clip_at (local.get $k)))
    (call $gl_mtx_transform4 (local.get $clip) (local.get $mvp) (local.get $tmp))
    (call $gl_sw_user_distances (local.get $clip) (local.get $tmp))
    (f32.store offset=56 (local.get $clip) (call $gl_sw_eye_distance (local.get $tmp)))
    (f32.store offset=16 (local.get $clip) (f32.load offset=28 (local.get $src)))
    (f32.store offset=20 (local.get $clip) (f32.load offset=32 (local.get $src)))
    ;; Generation precedes the texture matrix and per-fragment Q division.
    ;; Reuse the now-dead object-position temporary for contiguous (s,t,r,q).
    (call $gl_mtx_set4 (local.get $tmp)
      (f32.load offset=16 (local.get $clip)) (f32.load offset=20 (local.get $clip))
      (f32.load offset=60 (local.get $src)) (f32.load offset=64 (local.get $src)))
    (call $gl_sw_object_linear (local.get $src) (local.get $tmp) (i32.const 0))
    (call $gl_sw_eye_linear (local.get $src) (local.get $tmp) (i32.const 0))
    (call $gl_sw_sphere_map (local.get $src) (local.get $tmp) (i32.const 0))
    (memory.copy (i32.add (local.get $clip) (i32.const 16)) (local.get $tmp) (i32.const 8))
    (f32.store offset=48 (local.get $clip) (f32.load offset=12 (local.get $tmp)))
    (if (global.get $gl_sw_texmtx)
      (then (call $gl_sw_tex_transform_homogeneous (global.get $gl_sw_texmtx)
        (i32.add (local.get $clip) (i32.const 16))
        (i32.add (local.get $clip) (i32.const 48))
        (f32.load offset=8 (local.get $tmp)) (f32.load offset=12 (local.get $tmp)))))
    (call $gl_mtx_set4 (local.get $tmp)
      (f32.load offset=48 (local.get $src)) (f32.load offset=52 (local.get $src))
      (f32.load offset=68 (local.get $src)) (f32.load offset=72 (local.get $src)))
    (call $gl_sw_object_linear (local.get $src) (local.get $tmp) (i32.const 1))
    (call $gl_sw_eye_linear (local.get $src) (local.get $tmp) (i32.const 1))
    (call $gl_sw_sphere_map (local.get $src) (local.get $tmp) (i32.const 1))
    (memory.copy (i32.add (local.get $clip) (i32.const 40)) (local.get $tmp) (i32.const 8))
    (f32.store offset=52 (local.get $clip) (f32.load offset=12 (local.get $tmp)))
    (if (global.get $gl_sw_texmtx1)
      (then (call $gl_sw_tex_transform_homogeneous (global.get $gl_sw_texmtx1)
        (i32.add (local.get $clip) (i32.const 40))
        (i32.add (local.get $clip) (i32.const 52))
        (f32.load offset=8 (local.get $tmp)) (f32.load offset=12 (local.get $tmp)))))
    (if (global.get $gl_sw_lit)
      (then (call $gl_sw_light_vertex (local.get $src) (i32.add (local.get $clip) (i32.const 24))))
      (else (call $memcpy (i32.add (local.get $clip) (i32.const 24))
        (i32.add (local.get $src) (i32.const 12)) (i32.const 16))))
    (call $gl_source_clip (local.get $clip) (local.get $src))
    (if (global.get $gl_sf_active) (then (call $gl_sf_attributes (local.get $src) (local.get $clip))))
    (if (f32.ge (call $gl_sw_near_d (local.get $clip)) (f32.const 0))
      (then (local.set $bits (i32.const 1))))
    (if (f32.ge (call $gl_sw_plane_d (local.get $clip) (i32.const 1)) (f32.const 0))
      (then (local.set $bits (i32.or (local.get $bits) (i32.const 2)))))
    (local.get $bits))

  ;; ---- vertex transform cache ------------------------------------------------
  ;; Within one $gl_sw_draw every input of $gl_sw_xform_vertex other than the
  ;; source vertex is fixed (matrices, lighting, texgen, user planes), and a
  ;; triangle list repeats its vertices: DrawElements copies one per index, a
  ;; fan or polygon lowered to triangles repeats the hub and every rim vertex.
  ;; So a source vertex bitwise equal to one already transformed in this draw
  ;; gets that clip record back. Bitwise, so NaN payloads and signed zeros
  ;; key exactly what they would compute. Clip bytes 88..100 are written only
  ;; when +84 (the exact-colour tag) is, and read only then; +104 is the
  ;; caller's. Off in a render Worker (no GL lock there) and under
  ;; selection/feedback ($gl_sf_attributes writes more than the clip record).
  (global $gl_sw_xc_epoch (mut i32) (i32.const 0))
  (global $GL_SW_XCACHE i32 (region.addr $GL_SW_XCACHE 0))
  (global $GL_SW_XCACHE_SIZE i32 (region.size $GL_SW_XCACHE))

  (func $gl_sw_xc_begin
    (local $e i32)
    (if (i32.or (i32.ne (global.get $gl_sw_in_worker) (i32.const 0))
          (i32.eqz (global.get $gl_object_lock_depth)))
      (then (global.set $gl_sw_xc_epoch (i32.const 0)) (return)))
    (local.set $e (i32.add (i32.atomic.rmw.add (global.get $GL_SW_XCACHE) (i32.const 1)) (i32.const 1)))
    ;; 0 means "no entry"; skip it when the counter wraps.
    (if (i32.eqz (local.get $e))
      (then (local.set $e (i32.add (i32.atomic.rmw.add (global.get $GL_SW_XCACHE) (i32.const 1)) (i32.const 1)))))
    (global.set $gl_sw_xc_epoch (local.get $e)))

  ;; The modelview-projection product of a draw, reused while both matrices
  ;; are bitwise the ones last multiplied: Quake II's glBegin/glEnd draws
  ;; (one $gl_sw_draw each, ~450 a frame) mostly share one modelview.
  (func $gl_sw_mvp (param $dst i32) (param $proj i32) (param $mv i32)
    (local $i i32)
    (if (i32.or (i32.ne (global.get $gl_sw_in_worker) (i32.const 0))
          (i32.eqz (global.get $gl_object_lock_depth)))
      (then (call $gl_mtx_mul_into (local.get $dst) (local.get $proj) (local.get $mv)) (return)))
    (block $miss
      (br_if $miss (i32.eqz (i32.load (region.addr $GL_SW_XCACHE 4))))
      (loop $cmp
        (br_if $miss (i64.ne (i64.load (i32.add (local.get $proj) (local.get $i)))
          (i64.load (i32.add (region.addr $GL_SW_XCACHE 0x4040) (local.get $i)))))
        (br_if $miss (i64.ne (i64.load (i32.add (local.get $mv) (local.get $i)))
          (i64.load (i32.add (region.addr $GL_SW_XCACHE 0x4080) (local.get $i)))))
        (local.set $i (i32.add (local.get $i) (i32.const 8)))
        (br_if $cmp (i32.lt_u (local.get $i) (i32.const 64))))
      (memory.copy (local.get $dst) (region.addr $GL_SW_XCACHE 0x40C0) (i32.const 64))
      (return))
    (call $gl_mtx_mul_into (local.get $dst) (local.get $proj) (local.get $mv))
    (memory.copy (region.addr $GL_SW_XCACHE 0x4040) (local.get $proj) (i32.const 64))
    (memory.copy (region.addr $GL_SW_XCACHE 0x4080) (local.get $mv) (i32.const 64))
    (memory.copy (region.addr $GL_SW_XCACHE 0x40C0) (local.get $dst) (i32.const 64))
    (i32.store (region.addr $GL_SW_XCACHE 4) (i32.const 1)))

  (func $gl_sw_xform_cached (param $mvp i32) (param $src i32) (param $k i32) (result i32)
    (local $e i32) (local $stride i32) (local $i i32) (local $n i32) (local $bits i32)
    (local.set $stride (global.get $gl_sw_vertex_stride))
    (if (i32.or (i32.or (i32.eqz (global.get $gl_sw_xc_epoch)) (global.get $gl_sf_active))
          (i32.gt_u (local.get $stride) (i32.const 112)))
      (then (return (call $gl_sw_xform_vertex (local.get $mvp) (local.get $src) (local.get $k)))))
    (local.set $e (i32.add (region.addr $GL_SW_XCACHE 64)
      (i32.shl (i32.shr_u (i32.mul
        (i32.xor (i32.load (local.get $src))
          (i32.xor (i32.mul (i32.load offset=4 (local.get $src)) (i32.const 0x85EBCA77))
                   (i32.mul (i32.load offset=8 (local.get $src)) (i32.const 0xC2B2AE3D))))
        (i32.const 0x9E3779B1)) (i32.const 26)) (i32.const 8))))
    (block $miss
      (br_if $miss (i32.ne (i32.load (local.get $e)) (global.get $gl_sw_xc_epoch)))
      (local.set $n (i32.and (local.get $stride) (i32.const -8)))
      (block $done (loop $words
        (br_if $done (i32.ge_u (local.get $i) (local.get $n)))
        (br_if $miss (i64.ne (i64.load (i32.add (local.get $src) (local.get $i)))
          (i64.load offset=16 (i32.add (local.get $e) (local.get $i)))))
        (local.set $i (i32.add (local.get $i) (i32.const 8)))
        (br $words)))
      (if (i32.and (local.get $stride) (i32.const 4)) (then
        (br_if $miss (i32.ne (i32.load (i32.add (local.get $src) (local.get $n)))
          (i32.load offset=16 (i32.add (local.get $e) (local.get $n)))))))
      (memory.copy (call $gl_sw_clip_at (local.get $k)) (i32.add (local.get $e) (i32.const 128)) (i32.const 108))
      (return (i32.load offset=4 (local.get $e))))
    (local.set $bits (call $gl_sw_xform_vertex (local.get $mvp) (local.get $src) (local.get $k)))
    (i32.store (local.get $e) (global.get $gl_sw_xc_epoch))
    (i32.store offset=4 (local.get $e) (local.get $bits))
    (memory.copy (i32.add (local.get $e) (i32.const 16)) (local.get $src) (local.get $stride))
    (memory.copy (i32.add (local.get $e) (i32.const 128)) (call $gl_sw_clip_at (local.get $k)) (i32.const 108))
    (local.get $bits))

  ;; One-shot finite public GL boundary metadata. No guest payload, pointer
  ;; export, allocation, clock or extra host call while disabled. Existing
  ;; log_i32 trace plumbing signals a coherent synchronous scalar bank.
  (global $gl_submission_armed (mut i32) (i32.const 0))
  (global $gl_submission_limit (mut i32) (i32.const 0))
  (global $gl_submission_records (mut i32) (i32.const 0))
  (global $gl_submission_suppressed (mut i32) (i32.const 0))
  (global $gl_submission_site (mut i32) (i32.const 0))
  (global $gl_submission_detail (mut i32) (i32.const 0))
  (global $gl_submission_context (mut i32) (i32.const 0))
  (global $gl_submission_dc (mut i32) (i32.const 0))
  (global $gl_submission_bitmap (mut i32) (i32.const 0))
  (global $gl_submission_list (mut i32) (i32.const 0))
  (global $gl_submission_depth (mut i32) (i32.const 0))
  (global $gl_submission_compile (mut i32) (i32.const 0))
  (global $gl_submission_compileMode (mut i32) (i32.const 0))
  (global $gl_submission_viewportKnown (mut i32) (i32.const 0))
  (global $gl_submission_vx (mut i32) (i32.const 0))
  (global $gl_submission_vy (mut i32) (i32.const 0))
  (global $gl_submission_vw (mut i32) (i32.const 0))
  (global $gl_submission_vh (mut i32) (i32.const 0))
  (global $gl_submission_caps (mut i32) (i32.const 0))
  (global $gl_submission_sx (mut i32) (i32.const 0))
  (global $gl_submission_sy (mut i32) (i32.const 0))
  (global $gl_submission_sw (mut i32) (i32.const 0))
  (global $gl_submission_sh (mut i32) (i32.const 0))
  (global $gl_submission_colorMask (mut i32) (i32.const 0))
  (global $gl_submission_drawBuffer (mut i32) (i32.const 0))
  (global $gl_submission_colorOff (mut i32) (i32.const 0))
  (global $gl_submission_width (mut i32) (i32.const 0))
  (global $gl_submission_height (mut i32) (i32.const 0))
  (global $gl_submission_tid (mut i32) (i32.const 0))
  (global $gl_submission_playing (mut i32) (i32.const 0))
  (func (export "gl_submission_configure") (param $limit i32)
    ;; A spent instance cannot rearm. Zero disables permanently after arming.
    (if (global.get $gl_submission_armed) (then
      (if (i32.eqz (local.get $limit)) (then (global.set $gl_submission_limit (i32.const 0))))
      (return)))
    (if (i32.and (i32.gt_s (local.get $limit) (i32.const 0))
        (i32.le_u (local.get $limit) (i32.const 65536))) (then
      (global.set $gl_submission_armed (i32.const 1))
      (global.set $gl_submission_limit (local.get $limit)))))
  (func (export "gl_submission_field") (param $index i32) (result i32)
    (if (i32.eq (local.get $index) (i32.const 0)) (then (return (global.get $gl_submission_armed))))
    (if (i32.eq (local.get $index) (i32.const 1)) (then (return (global.get $gl_submission_limit))))
    (if (i32.eq (local.get $index) (i32.const 2)) (then (return (global.get $gl_submission_records))))
    (if (i32.eq (local.get $index) (i32.const 3)) (then (return (global.get $gl_submission_suppressed))))
    (if (i32.eq (local.get $index) (i32.const 4)) (then (return (global.get $gl_submission_site))))
    (if (i32.eq (local.get $index) (i32.const 5)) (then (return (global.get $gl_submission_detail))))
    (if (i32.eq (local.get $index) (i32.const 6)) (then (return (global.get $gl_submission_context))))
    (if (i32.eq (local.get $index) (i32.const 7)) (then (return (global.get $gl_submission_dc))))
    (if (i32.eq (local.get $index) (i32.const 8)) (then (return (global.get $gl_submission_bitmap))))
    (if (i32.eq (local.get $index) (i32.const 9)) (then (return (global.get $gl_submission_list))))
    (if (i32.eq (local.get $index) (i32.const 10)) (then (return (global.get $gl_submission_depth))))
    (if (i32.eq (local.get $index) (i32.const 11)) (then (return (global.get $gl_submission_compile))))
    (if (i32.eq (local.get $index) (i32.const 12)) (then (return (global.get $gl_submission_compileMode))))
    (if (i32.eq (local.get $index) (i32.const 13)) (then (return (global.get $gl_submission_viewportKnown))))
    (if (i32.eq (local.get $index) (i32.const 14)) (then (return (global.get $gl_submission_vx))))
    (if (i32.eq (local.get $index) (i32.const 15)) (then (return (global.get $gl_submission_vy))))
    (if (i32.eq (local.get $index) (i32.const 16)) (then (return (global.get $gl_submission_vw))))
    (if (i32.eq (local.get $index) (i32.const 17)) (then (return (global.get $gl_submission_vh))))
    (if (i32.eq (local.get $index) (i32.const 18)) (then (return (global.get $gl_submission_caps))))
    (if (i32.eq (local.get $index) (i32.const 19)) (then (return (global.get $gl_submission_sx))))
    (if (i32.eq (local.get $index) (i32.const 20)) (then (return (global.get $gl_submission_sy))))
    (if (i32.eq (local.get $index) (i32.const 21)) (then (return (global.get $gl_submission_sw))))
    (if (i32.eq (local.get $index) (i32.const 22)) (then (return (global.get $gl_submission_sh))))
    (if (i32.eq (local.get $index) (i32.const 23)) (then (return (global.get $gl_submission_colorMask))))
    (if (i32.eq (local.get $index) (i32.const 24)) (then (return (global.get $gl_submission_drawBuffer))))
    (if (i32.eq (local.get $index) (i32.const 25)) (then (return (global.get $gl_submission_colorOff))))
    (if (i32.eq (local.get $index) (i32.const 26)) (then (return (global.get $gl_submission_width))))
    (if (i32.eq (local.get $index) (i32.const 27)) (then (return (global.get $gl_submission_height))))
    (if (i32.eq (local.get $index) (i32.const 28)) (then (return (global.get $gl_submission_tid))))
    (i32.const 0))
  (func $gl_submission_note (param $site i32) (param $detail i32)
    (local $ctx i32) (local $b i32) (local $st i32) (local $rt i32)
    (if (i32.eqz (global.get $gl_submission_limit)) (then (return)))
    (if (i32.ge_u (global.get $gl_submission_records) (global.get $gl_submission_limit)) (then
      (if (i32.lt_u (global.get $gl_submission_suppressed) (i32.const 2147483647)) (then
        (global.set $gl_submission_suppressed (i32.add (global.get $gl_submission_suppressed) (i32.const 1)))))
      (return)))
    (global.set $gl_submission_records (i32.add (global.get $gl_submission_records) (i32.const 1)))
    (global.set $gl_submission_site (local.get $site))
    (global.set $gl_submission_detail (local.get $detail))
    (global.set $gl_submission_context (global.get $gl_current_context))
    (global.set $gl_submission_dc (global.get $gl_current_dc))
    (global.set $gl_submission_bitmap (global.get $gl_sw_bitmap))
    (global.set $gl_submission_list (global.get $gl_submission_playing))
    (global.set $gl_submission_tid (global.get $current_thread_id))
    (global.set $gl_submission_depth (i32.const 0))
    (global.set $gl_submission_compile (i32.const 0))
    (global.set $gl_submission_compileMode (i32.const 0))
    (global.set $gl_submission_colorMask (i32.const 0))
    (global.set $gl_submission_drawBuffer (i32.const 0))
    ;; Registry lookups are emulator-owned and noncreating.
    (local.set $ctx (call $gl_share_context_find (global.get $gl_current_context)))
    (if (local.get $ctx) (then
      (global.set $gl_submission_depth (i32.load offset=28 (local.get $ctx)))
      (global.set $gl_submission_compile (i32.load offset=12 (local.get $ctx)))
      (global.set $gl_submission_compileMode (i32.load offset=24 (local.get $ctx)))
      (global.set $gl_submission_colorMask (i32.load offset=228 (local.get $ctx)))
      (global.set $gl_submission_drawBuffer (i32.load offset=232 (local.get $ctx)))))
    (local.set $b (call $gl_mtx_slot (global.get $gl_current_context) (i32.const 0)))
    (global.set $gl_submission_viewportKnown (i32.ne (local.get $b) (i32.const 0)))
    (global.set $gl_submission_vx (if (result i32) (local.get $b) (then (i32.load offset=9008 (local.get $b))) (else (i32.const 0))))
    (global.set $gl_submission_vy (if (result i32) (local.get $b) (then (i32.load offset=9012 (local.get $b))) (else (i32.const 0))))
    (global.set $gl_submission_vw (if (result i32) (local.get $b) (then (i32.load offset=9016 (local.get $b))) (else (i32.const 0))))
    (global.set $gl_submission_vh (if (result i32) (local.get $b) (then (i32.load offset=9020 (local.get $b))) (else (i32.const 0))))
    (local.set $st (global.get $gl_sw_st))
    (global.set $gl_submission_caps (i32.load (local.get $st)))
    (global.set $gl_submission_sx (i32.load offset=48 (local.get $st)))
    (global.set $gl_submission_sy (i32.load offset=52 (local.get $st)))
    (global.set $gl_submission_sw (i32.load offset=56 (local.get $st)))
    (global.set $gl_submission_sh (i32.load offset=60 (local.get $st)))
    (global.set $gl_submission_colorOff (global.get $gl_sw_color_off))
    (local.set $rt (global.get $gl_sw_rt))
    (global.set $gl_submission_width (if (result i32) (local.get $rt) (then (load.field DxObject width (local.get $rt))) (else (i32.const 0))))
    (global.set $gl_submission_height (if (result i32) (local.get $rt) (then (load.field DxObject height (local.get $rt))) (else (i32.const 0))))
    (call $host_log_i32 (i32.const 0x47534c53)))

  ;; ---- triangles ----------------------------------------------------------
  ;; Signed projected area without dividing by W. Clipping to positive W
  ;; preserves this orientation even when an original vertex is behind eye.
  (func $gl_sw_face_area (param $a i32) (param $b i32) (param $c i32) (result f32)
    (f32.add (f32.sub
      (f32.mul (f32.load (local.get $a)) (f32.sub
        (f32.mul (f32.load offset=4 (local.get $b)) (f32.load offset=12 (local.get $c)))
        (f32.mul (f32.load offset=12 (local.get $b)) (f32.load offset=4 (local.get $c)))))
      (f32.mul (f32.load offset=4 (local.get $a)) (f32.sub
        (f32.mul (f32.load (local.get $b)) (f32.load offset=12 (local.get $c)))
        (f32.mul (f32.load offset=12 (local.get $b)) (f32.load (local.get $c))))))
      (f32.mul (f32.load offset=12 (local.get $a)) (f32.sub
        (f32.mul (f32.load (local.get $b)) (f32.load offset=4 (local.get $c)))
        (f32.mul (f32.load offset=4 (local.get $b)) (f32.load (local.get $c)))))))
  ;; One triangle: three packed GL vertices at the draw's selected stride. Transformed to
  ;; clip space, clipped against all six planes, and fanned out to $gl_sw_emit.
  ;; Without the clip, a triangle with a vertex behind the eye had to be
  ;; dropped whole (dividing by a negative w mirrors it about the origin), and
  ;; Half-Life's corridor lost a wedge of floor at every step.
  (func $gl_sw_triangle (param $mvp i32) (param $vp i32) (param $v0 i32)
    (local $k i32) (local $bits i32)
    (local $inside i32) (local $n i32)
    (local $far_in i32) (local $poly i32) (local $side_out i32)
    (local $plane i32) (local $dst i32) (local $clip i32)
    (if (global.get $gl_submission_limit) (then (call $gl_submission_note (i32.const 5) (i32.const 4))))
    (local.set $k (i32.const 0))
    (loop $lp
      (local.set $bits (call $gl_sw_xform_cached (local.get $mvp)
        (i32.add (local.get $v0) (i32.mul (local.get $k) (global.get $gl_sw_vertex_stride))) (local.get $k)))
      (if (i32.and (local.get $bits) (i32.const 1))
        (then (local.set $inside (i32.or (local.get $inside)
          (i32.shl (i32.const 1) (local.get $k))))))
      (if (i32.and (local.get $bits) (i32.const 2))
        (then (local.set $far_in (i32.or (local.get $far_in)
          (i32.shl (i32.const 1) (local.get $k))))))
      (local.set $clip (call $gl_sw_clip_at (local.get $k)))
      (i32.store offset=104 (local.get $clip) (i32.mul (i32.const 3) (i32.and
        (i32.shr_u (global.get $gl_period_edges) (local.get $k)) (i32.const 1))))
      (if (i32.or
          (f32.gt (f32.abs (f32.load (local.get $clip))) (f32.load offset=12 (local.get $clip)))
          (f32.gt (f32.abs (f32.load offset=4 (local.get $clip))) (f32.load offset=12 (local.get $clip))))
        (then (local.set $side_out (i32.const 1))))
      (local.set $k (i32.add (local.get $k) (i32.const 1)))
      (br_if $lp (i32.lt_u (local.get $k) (i32.const 3))))
    ;; Two-sided lighting reverses normals on back-facing polygons. Decide
    ;; before clipping and flat shading so invented vertices interpolate the
    ;; correct lit colours and the provoking vertex still owns GL_FLAT.
    (if (i32.and (global.get $gl_sw_lit)
        (i32.ne (i32.and (i32.load (global.get $gl_sw_st)) (i32.const 0x200000)) (i32.const 0))) (then
      (if (i32.ne (f32.gt (call $gl_sw_face_area
            (call $gl_sw_clip_at (i32.const 0)) (call $gl_sw_clip_at (i32.const 1))
            (call $gl_sw_clip_at (i32.const 2))) (f32.const 0))
          (i32.load offset=32 (global.get $gl_sw_st))) (then
        (global.set $gl_sw_reverse_normal (i32.const 1))
        (local.set $k (i32.const 0))
        (loop $back_lighting
          (call $gl_sw_light_vertex
            (i32.add (local.get $v0) (i32.mul (local.get $k) (global.get $gl_sw_vertex_stride)))
            (i32.add (call $gl_sw_clip_at (local.get $k)) (i32.const 24)))
          (local.set $k (i32.add (local.get $k) (i32.const 1)))
          (br_if $back_lighting (i32.lt_u (local.get $k) (i32.const 3))))
        (global.set $gl_sw_reverse_normal (i32.const 0))))))
    ;; GL_FLAT takes every colour from the provoking vertex, which for a GL
    ;; triangle is the LAST one -- decided before clipping invents vertices.
    (if (i32.eq (global.get $gl_shade_model) (i32.const 0x1D00))
      (then
        (call $memcpy (i32.add (call $gl_sw_clip_at (i32.const 0)) (i32.const 84))
          (i32.add (call $gl_sw_clip_at (i32.const 2)) (i32.const 84)) (i32.const 20))
        (call $memcpy (i32.add (call $gl_sw_clip_at (i32.const 0)) (i32.const 24))
          (i32.add (call $gl_sw_clip_at (i32.const 2)) (i32.const 24)) (i32.const 16))
        (call $memcpy (i32.add (call $gl_sw_clip_at (i32.const 1)) (i32.const 84))
          (i32.add (call $gl_sw_clip_at (i32.const 2)) (i32.const 84)) (i32.const 20))
        (call $memcpy (i32.add (call $gl_sw_clip_at (i32.const 1)) (i32.const 24))
          (i32.add (call $gl_sw_clip_at (i32.const 2)) (i32.const 24)) (i32.const 16))))
    (if (i32.and (i32.eqz (i32.or (local.get $side_out) (global.get $gl_sw_user_mask)))
          (i32.and (i32.eq (local.get $inside) (i32.const 7))
                   (i32.eq (local.get $far_in) (i32.const 7))))
      (then
        (call $gl_period_polygon (local.get $vp) (call $gl_sw_clip_at (i32.const 0)) (i32.const 3))
        (return)))
    (if (i32.or (i32.eqz (local.get $inside)) (i32.eqz (local.get $far_in)))
      (then
        (if (global.get $gl_submission_limit) (then
          (call $gl_submission_note (i32.const 6)
            (select (i32.const 0) (i32.const 1) (i32.eqz (local.get $inside))))))
        (global.set $gl_sw_clipped (i32.add (global.get $gl_sw_clipped) (i32.const 1)))
        (return)))
    ;; Up to twelve Sutherland-Hodgman passes preserve winding and attributes.
    ;; A triangle clipped by twelve planes has at most fifteen vertices.
    (local.set $poly (call $gl_sw_clip_at (i32.const 0)))
    (local.set $n (i32.const 3))
    (local.set $plane (i32.const 0))
    (loop $planes
      (local.set $dst (i32.add (global.get $gl_sw_scratch)
        (select (i32.const 0x1000) (i32.const 0x800) (i32.and (local.get $plane) (i32.const 1)))))
      (local.set $n (call $gl_sw_clip_pass (local.get $poly) (local.get $n)
        (local.get $dst) (local.get $plane)))
      (if (i32.lt_u (local.get $n) (i32.const 3)) (then
        (if (global.get $gl_submission_limit) (then (call $gl_submission_note (i32.const 7) (local.get $plane))))
        (global.set $gl_sw_clipped (i32.add (global.get $gl_sw_clipped) (i32.const 1)))
        (return)))
      (local.set $poly (local.get $dst))
      (local.set $plane (i32.add (local.get $plane) (i32.const 1)))
      (br_if $planes (i32.lt_u (local.get $plane)
        (select (i32.const 12) (i32.const 6) (global.get $gl_sw_user_mask)))))
    (call $gl_period_polygon (local.get $vp) (local.get $poly) (local.get $n)))

  ;; One Sutherland-Hodgman pass of the $n-gon at $src into $dst against the
  ;; selected homogeneous plane. Returns the
  ;; output count, at most $n + 1.
  (func $gl_sw_clip_pass (param $src i32) (param $n i32) (param $dst i32) (param $far i32)
      (result i32)
    (local $k i32) (local $m i32) (local $a i32) (local $b i32)
    (local $da f32) (local $db f32)
    (loop $edge
      (local.set $a (i32.add (local.get $src) (i32.mul (local.get $k) (i32.const 108))))
      (local.set $b (i32.add (local.get $src) (i32.mul
        (select (i32.const 0) (i32.add (local.get $k) (i32.const 1))
          (i32.eq (i32.add (local.get $k) (i32.const 1)) (local.get $n)))
        (i32.const 108))))
      (local.set $da (call $gl_sw_plane_d (local.get $a) (local.get $far)))
      (local.set $db (call $gl_sw_plane_d (local.get $b) (local.get $far)))
      (if (f32.ge (local.get $da) (f32.const 0))
        (then
          (call $memcpy (i32.add (local.get $dst) (i32.mul (local.get $m) (i32.const 108)))
            (local.get $a) (i32.const 108))
          (local.set $m (i32.add (local.get $m) (i32.const 1)))))
      (if (i32.ne (f32.ge (local.get $da) (f32.const 0)) (f32.ge (local.get $db) (f32.const 0)))
        (then
          (call $gl_sw_clip_intersection (i32.add (local.get $dst) (i32.mul (local.get $m) (i32.const 108)))
            (local.get $a) (local.get $b)
            (local.get $da) (local.get $db))
          (i32.store offset=104 (i32.add (local.get $dst) (i32.mul (local.get $m) (i32.const 108)))
            (i32.or (select (i32.const 1) (i32.and (i32.load offset=104 (local.get $a)) (i32.const 1))
              (f32.ge (local.get $da) (f32.const 0)))
              (i32.shl (select (i32.const 1) (i32.and (i32.load offset=104 (local.get $a)) (i32.const 1))
                (f32.ge (local.get $da) (f32.const 0))) (i32.const 1))))
          (local.set $m (i32.add (local.get $m) (i32.const 1)))))
      (local.set $k (i32.add (local.get $k) (i32.const 1)))
      (br_if $edge (i32.lt_u (local.get $k) (local.get $n))))
    (local.get $m))

  ;; One glFog parameter. $v is the (first) value; $params is the guest
  ;; array glFogfv passed, needed for GL_FOG_COLOR's four floats, else 0.
  (func $gl_sw_fog_param (param $pname i32) (param $v f32) (param $params i32)
    (if (i32.eq (local.get $pname) (i32.const 0x0B65))          ;; GL_FOG_MODE
      (then (global.set $gl_sw_fog_mode (i32.trunc_sat_f32_s (local.get $v))) (return)))
    (if (i32.eq (local.get $pname) (i32.const 0x0B62))          ;; GL_FOG_DENSITY
      (then (global.set $gl_sw_fog_density (local.get $v)) (return)))
    (if (i32.eq (local.get $pname) (i32.const 0x0B63))          ;; GL_FOG_START
      (then (global.set $gl_sw_fog_start (local.get $v)) (return)))
    (if (i32.eq (local.get $pname) (i32.const 0x0B64))          ;; GL_FOG_END
      (then (global.set $gl_sw_fog_end (local.get $v)) (return)))
    (if (i32.and (i32.eq (local.get $pname) (i32.const 0x0B66)) ;; GL_FOG_COLOR
                 (i32.ne (local.get $params) (i32.const 0)))
      (then (global.set $gl_sw_fog_color (i32.or
        (i32.or
          (i32.shl (call $gl_sw_u8 (f32.reinterpret_i32
            (call $gl32 (i32.add (local.get $params) (i32.const 12))))) (i32.const 24))
          (i32.shl (call $gl_sw_u8 (local.get $v)) (i32.const 16)))
        (i32.or
          (i32.shl (call $gl_sw_u8 (f32.reinterpret_i32
            (call $gl32 (i32.add (local.get $params) (i32.const 4))))) (i32.const 8))
          (call $gl_sw_u8 (f32.reinterpret_i32
            (call $gl32 (i32.add (local.get $params) (i32.const 8)))))))))))

  ;; GL's fog factor for eye distance $d, clamped to [0,1]: 1 is no fog.
  (func $gl_sw_fog_factor (param $d f32) (result f32)
    (local $f f32) (local $range f32)
    (if (i32.eq (global.get $gl_sw_fog_mode) (i32.const 0x2601))  ;; GL_LINEAR
      (then
        (local.set $range (f32.sub (global.get $gl_sw_fog_end) (global.get $gl_sw_fog_start)))
        (local.set $f (if (result f32) (f32.eq (local.get $range) (f32.const 0))
          (then (f32.const 1))
          (else (f32.div (f32.sub (global.get $gl_sw_fog_end) (local.get $d)) (local.get $range))))))
      (else
        (local.set $f (f32.mul (global.get $gl_sw_fog_density) (local.get $d)))
        (if (i32.eq (global.get $gl_sw_fog_mode) (i32.const 0x0801)) ;; GL_EXP2
          (then (local.set $f (f32.mul (local.get $f) (local.get $f)))))
        (local.set $f (f32.demote_f64 (call $host_math_pow (f64.const 2.718281828459045)
          (f64.promote_f32 (f32.neg (local.get $f))))))))
    (f32.min (f32.const 1) (f32.max (f32.const 0) (local.get $f))))

  ;; The span rasterizer's fog step: blend a combined fragment toward the fog
  ;; colour by the triangle's plane at (x, y). Alpha is the fragment's own.
  (func $rast_apply_fog (param $color i32) (param $x i32) (param $y i32) (result i32)
    (local $f f32)
    (local.set $f (f32.min (f32.const 1) (f32.max (f32.const 0)
      (f32.add (global.get $rast_fog_c)
        (f32.add (f32.mul (global.get $rast_fog_a) (f32.convert_i32_s (local.get $x)))
                 (f32.mul (global.get $rast_fog_b) (f32.convert_i32_s (local.get $y))))))))
    (call $d3dim_color_lerp
      (i32.or (i32.and (global.get $rast_fog_color) (i32.const 0x00FFFFFF))
              (i32.and (local.get $color) (i32.const 0xFF000000)))
      (local.get $color) (local.get $f)))

  ;; The plane f(x, y) = a*x + b*y + c through three screen points, into
  ;; $rast_pa/$rast_pb/$rast_pc. A degenerate triangle gets f0 everywhere.
  (func $rast_plane
    (param $x0 i32) (param $y0 i32) (param $f0 f32)
    (param $x1 i32) (param $y1 i32) (param $f1 f32)
    (param $x2 i32) (param $y2 i32) (param $f2 f32)
    (local $dx1 f32) (local $dy1 f32) (local $dx2 f32) (local $dy2 f32)
    (local $df1 f32) (local $df2 f32) (local $det f32)
    (local.set $dx1 (f32.convert_i32_s (i32.sub (local.get $x1) (local.get $x0))))
    (local.set $dy1 (f32.convert_i32_s (i32.sub (local.get $y1) (local.get $y0))))
    (local.set $dx2 (f32.convert_i32_s (i32.sub (local.get $x2) (local.get $x0))))
    (local.set $dy2 (f32.convert_i32_s (i32.sub (local.get $y2) (local.get $y0))))
    (local.set $df1 (f32.sub (local.get $f1) (local.get $f0)))
    (local.set $df2 (f32.sub (local.get $f2) (local.get $f0)))
    (local.set $det (f32.sub (f32.mul (local.get $dx1) (local.get $dy2))
                             (f32.mul (local.get $dx2) (local.get $dy1))))
    (if (f32.eq (local.get $det) (f32.const 0))
      (then
        (global.set $rast_pa (f32.const 0))
        (global.set $rast_pb (f32.const 0)))
      (else
        (global.set $rast_pa (f32.div
          (f32.sub (f32.mul (local.get $df1) (local.get $dy2)) (f32.mul (local.get $df2) (local.get $dy1)))
          (local.get $det)))
        (global.set $rast_pb (f32.div
          (f32.sub (f32.mul (local.get $dx1) (local.get $df2)) (f32.mul (local.get $dx2) (local.get $df1)))
          (local.get $det)))))
    (global.set $rast_pc (f32.sub (local.get $f0)
      (f32.add (f32.mul (global.get $rast_pa) (f32.convert_i32_s (local.get $x0)))
               (f32.mul (global.get $rast_pb) (f32.convert_i32_s (local.get $y0)))))))

  ;; The span rasterizer's texture unit 1 step at (x, y): sample unit 1 at
  ;; its perspective-divided coordinates and combine with the fragment.
  (func $rast_apply_t1 (param $color i32) (param $x i32) (param $y i32) (result i32)
    (local $fx f32) (local $fy f32) (local $q f32) (local $e i32) (local $bpp i32)
    (local.set $fx (f32.convert_i32_s (local.get $x)))
    (local.set $fy (f32.convert_i32_s (local.get $y)))
    (local.set $q (f32.add (global.get $rast_t1_qc)
      (f32.add (f32.mul (global.get $rast_t1_qa) (local.get $fx))
               (f32.mul (global.get $rast_t1_qb) (local.get $fy)))))
    (if (f32.eq (local.get $q) (f32.const 0)) (then (return (local.get $color))))
    (local.set $e (global.get $rast_t1_entry))
    (local.set $bpp (i32.load16_u offset=16 (local.get $e)))
    (call $d3dim_texture_stage_combine
      (call $gl_sw_sample_prepared
        (i32.load16_u offset=12 (local.get $e)) (i32.load16_u offset=14 (local.get $e))
        (local.get $bpp) (i32.load16_u offset=18 (local.get $e))
        (i32.load offset=20 (local.get $e)) (call $dx_surf_fmt_get (local.get $e))
        (if (result i32) (i32.eq (local.get $bpp) (i32.const 8))
          (then (call $dx_surf_pal_get (local.get $e))) (else (i32.const 0)))
        (call $dx_surf_pal_alpha (local.get $e))
        (f32.div (f32.add (global.get $rast_t1_uc)
          (f32.add (f32.mul (global.get $rast_t1_ua) (local.get $fx))
                   (f32.mul (global.get $rast_t1_ub) (local.get $fy)))) (local.get $q))
        (f32.div (f32.add (global.get $rast_t1_vc)
          (f32.add (f32.mul (global.get $rast_t1_va) (local.get $fx))
                   (f32.mul (global.get $rast_t1_vb) (local.get $fy)))) (local.get $q))
        (select (i32.const 0x2d01) (global.get $rast_t1_addr_u) (i32.ne (i32.and (global.get $gl_sw_lod_on) (i32.const 2)) (i32.const 0))) (global.get $rast_t1_addr_v) (global.get $rast_t1_linear) (global.get $rast_t1_border) (local.get $x) (local.get $y))
      (local.get $color) (global.get $rast_t1_op) (global.get $rast_t1_op)))

  ;; The fog plane through the three screen records' (x, y, factor at +28).
  (func $gl_sw_fog_plane (param $s0 i32) (param $s1 i32) (param $s2 i32)
    (call $gl_sw_center_plane
      (f32.load offset=28 (local.get $s0)) (f32.load offset=28 (local.get $s1)) (f32.load offset=28 (local.get $s2)))
    (global.set $rast_fog_a (global.get $rast_pa)) (global.set $rast_fog_b (global.get $rast_pb))
    (global.set $rast_fog_c (global.get $rast_pc)) (global.set $rast_fog_color (global.get $gl_sw_fog_color))
    (global.set $rast_fog_on (i32.const 1)))

  ;; One clip record's screen record, slot $k. 0 when it has no screen
  ;; position: after the near clip w is at least the near distance for any
  ;; frustum, so this is left only for projections whose near plane is not in
  ;; front of the eye, where a divide would still mirror the geometry.
  (func $gl_sw_emit_vertex (param $c i32) (param $vp i32) (param $k i32) (result i32)
    (local $out i32)
    (if (f32.le (f32.load offset=12 (local.get $c)) (f32.const 0))
      (then (return (i32.const 0))))
    (local.set $out (call $gl_sw_screen_at (local.get $k)))
    (call $gl_sw_project (local.get $c) (local.get $vp) (local.get $out))
    (f32.store offset=16 (local.get $out) (f32.load offset=16 (local.get $c)))
    (f32.store offset=20 (local.get $out) (f32.load offset=20 (local.get $c)))
    ;; $gl_sw_color reads r,g,b,a at +12..+24 of a GL vertex; the clip
    ;; record keeps them twelve bytes further on.
    (i32.store offset=24 (local.get $out)
      (if (result i32) (i32.load offset=84 (local.get $c))
        (then (call $gl_source_pack (i32.add (local.get $c) (i32.const 84))))
        (else (call $gl_sw_color (i32.add (local.get $c) (i32.const 12))))))
    ;; Fog distance: the eye-space |z| the clip record carries (+56). Clip w
    ;; is the same number only under a perspective projection.
    (if (i32.and (i32.load (global.get $gl_sw_st)) (i32.const 64))
      (then (f32.store offset=28 (local.get $out)
        (call $gl_sw_fog_factor (f32.load offset=56 (local.get $c))))))
    (if (global.get $gl_copy_polygon_offset_active) (then
      (f32.store offset=8 (local.get $out) (f32.min (f32.const 1) (f32.max (f32.const 0)
        (f32.add (f32.load offset=8 (local.get $out)) (global.get $gl_copy_polygon_bias)))))))
    (i32.const 1))

  ;; ---- the raster state every primitive shares ---------------------------
  ;; Resolved once per primitive by $gl_sw_raster_state: target (the scissor
  ;; box's view when GL_SCISSOR_TEST is on), texture and its sampler flags,
  ;; packed alpha test, depth surface, and the offset screen records must be
  ;; shifted by to land in the view's own coordinates.
  (global $gl_sw_r_rt (mut i32) (i32.const 0))
  (global $gl_sw_r_tex (mut i32) (i32.const 0))
  (global $gl_sw_r_flags (mut i32) (i32.const 0))
  (global $gl_sw_r_border (mut i32) (i32.const 0))
  (global $gl_sw_r_alpha (mut i32) (i32.const 0))
  (global $gl_sw_r_zbuf (mut i32) (i32.const 0))
  (global $gl_sw_r_dx (mut i32) (i32.const 0))
  (global $gl_sw_r_dy (mut i32) (i32.const 0))
  ;; Unit 0's bound 2D slot and its sampling flags as resolved, before
  ;; per-fragment filter selection: the GPU stream (09a8gt
  ;; $glg_t0_chain) draws the whole chain. Slot 0 for white or a 1D texture.
  (global $gl_sw_r_slot0 (mut i32) (i32.const 0))
  (global $gl_sw_r_flags0 (mut i32) (i32.const 0))

  ;; GL1.1 3.8 (null base), 3.8.1 (mipmap completeness). Public slots and
  ;; queued copies retain the exact image metadata, including border and
  ;; internal-format CONSTANT, not just its base-format class. Contextless
  ;; legacy observer slots retain only surface dimensions (no image records).
  ;; Read only the executing draw's slot; never consult a future binding.
  (func $gl_sw_2d_complete (param $slot i32) (param $unit i32) (result i32)
    (local $records i32) (local $p i32) (local $e i32) (local $level i32)
    (local $w i32) (local $h i32) (local $border i32) (local $internal i32)
    (if (i32.eqz (local.get $slot)) (then (return (i32.const 0))))
    (if (i32.eqz (i32.load (local.get $slot))) (then (return (i32.const 0))))
    (local.set $records (i32.ge_u (i32.sub (local.get $slot) (global.get $GL_SW_TEXTURES)) (i32.const 32768)))
    (if (local.get $records) (then
      (local.set $p (i32.add (local.get $slot) (i32.const 56)))
      (local.set $border (i32.load offset=8 (local.get $p)))
      (local.set $internal (i32.load offset=12 (local.get $p)))
      (local.set $w (i32.sub (i32.load offset=4 (local.get $p)) (i32.shl (local.get $border) (i32.const 1))))
      (local.set $h (i32.sub (i32.load offset=20 (local.get $p)) (i32.shl (local.get $border) (i32.const 1)))))
    (else
      (local.set $e (call $dx_from_this (i32.load (local.get $slot))))
      (local.set $w (load.field DxObject width (local.get $e)))
      (local.set $h (load.field DxObject height (local.get $e)))))
    (if (i32.or (i32.le_s (local.get $w) (i32.const 0)) (i32.le_s (local.get $h) (i32.const 0)))
      (then (return (i32.const 0))))
    ;; Ordinary NEAREST/LINEAR need only level zero. MAG does not relax a
    ;; mip MIN requirement, even when every fragment would magnify.
    (if (i32.eqz (i32.and (call $gl_sw_draw_flags (local.get $slot) (local.get $unit)) (i32.const 32)))
      (then (return (i32.const 1))))
    (block $done (loop $chain
      (br_if $done (i32.and (i32.eq (local.get $w) (i32.const 1)) (i32.eq (local.get $h) (i32.const 1))))
      (local.set $w (select (i32.shr_u (local.get $w) (i32.const 1)) (i32.const 1) (i32.gt_u (local.get $w) (i32.const 1))))
      (local.set $h (select (i32.shr_u (local.get $h) (i32.const 1)) (i32.const 1) (i32.gt_u (local.get $h) (i32.const 1))))
      (local.set $level (i32.add (local.get $level) (i32.const 1)))
      (if (i32.eqz (i32.load (call $gl_sw_mip_at (local.get $slot) (local.get $level))))
        (then (return (i32.const 0))))
      (if (local.get $records) (then
        (local.set $p (i32.add (local.get $p) (i32.const 24)))
        (if (i32.or
            (i32.or (i32.ne (i32.load offset=4 (local.get $p)) (i32.add (local.get $w) (i32.shl (local.get $border) (i32.const 1))))
              (i32.ne (i32.load offset=20 (local.get $p)) (i32.add (local.get $h) (i32.shl (local.get $border) (i32.const 1)))))
            (i32.or (i32.ne (i32.load offset=8 (local.get $p)) (local.get $border))
              (i32.ne (i32.load offset=12 (local.get $p)) (local.get $internal))))
          (then (return (i32.const 0)))))
      (else
        (local.set $e (call $dx_from_this (i32.load (call $gl_sw_mip_at (local.get $slot) (local.get $level)))))
        (if (i32.or (i32.ne (load.field DxObject width (local.get $e)) (local.get $w))
            (i32.ne (load.field DxObject height (local.get $e)) (local.get $h)))
          (then (return (i32.const 0))))))
      (br $chain)))
    (i32.const 1))

  ;; 0 when the primitive has nowhere to go: no texture surface, or a
  ;; scissor box with no area.
  (func $gl_sw_raster_state (result i32)
    (local $s i32) (local $caps i32) (local $slot i32) (local $tex i32) (local $flags i32)
    (local $zbuf i32) (local $rt i32)
    (local.set $s (global.get $gl_sw_st))
    (local.set $caps (i32.load (local.get $s)))
    ;; Texture: the bound name's surface when TEXTURE_2D is on and it has an
    ;; image, otherwise the white texel, which MODULATE reduces to the
    ;; vertex colour.
    (local.set $tex (global.get $gl_sw_white))
    (local.set $flags (i32.const 9))
    (if (i32.and (local.get $caps) (i32.const 1))
      (then
        (local.set $slot (call $gl_sw_bound_slot (i32.const 0)))
        (if (local.get $slot)
          (then (if (call $gl_sw_2d_complete (local.get $slot) (i32.const 0))
            (then
              (local.set $tex (call $dx_from_this (i32.load (local.get $slot))))
              (local.set $flags (call $gl_sw_draw_flags (local.get $slot) (i32.const 0)))))))))
    (if (call $gl_1d_selected (i32.const 0)) (then
      (local.set $tex (call $dx_from_this (i32.load (i32.load (global.get $gl_1d_draw)))))
      (local.set $flags (i32.const 9))))
    (if (i32.eqz (local.get $tex)) (then
      (if (global.get $gl_submission_limit) (then (call $gl_submission_note (i32.const 10) (i32.const 0))))
      (return (i32.const 0))))
    (global.set $gl_sw_r_alpha (i32.const 0))
    (if (i32.and (i32.ne (i32.and (local.get $caps) (i32.const 4)) (i32.const 0))
                 (i32.ne (i32.load offset=12 (local.get $s)) (i32.const 8)))
      (then (global.set $gl_sw_r_alpha (i32.or (i32.load offset=12 (local.get $s))
        (i32.shl (i32.load offset=16 (local.get $s)) (i32.const 8))))))
    (if (i32.and (local.get $caps) (i32.const 8))
      (then (local.set $zbuf (global.get $gl_sw_zbuf))))
    (local.set $rt (global.get $gl_sw_rt))
    (global.set $gl_sw_r_dx (i32.const 0))
    (global.set $gl_sw_r_dy (i32.const 0))
    ;; GL_SCISSOR_TEST: draw through the box's view, in the view's own
    ;; coordinates.
    (if (i32.and (local.get $caps) (i32.const 32))
      (then
        (local.set $rt (call $gl_sw_scissor_view))
        (if (i32.eqz (local.get $rt)) (then
          (if (global.get $gl_submission_limit) (then (call $gl_submission_note (i32.const 11) (i32.const 0))))
          (return (i32.const 0))))
        (if (i32.ne (local.get $rt) (global.get $gl_sw_rt))
          (then
            (if (local.get $zbuf) (then (local.set $zbuf (global.get $gl_sw_sc_zview))))
            (global.set $gl_sw_r_dx (global.get $gl_sw_sc_x))
            (global.set $gl_sw_r_dy (global.get $gl_sw_sc_y))))))
    (global.set $gl_sw_r_rt (local.get $rt))
    (global.set $gl_sw_r_tex (local.get $tex))
    (global.set $gl_sw_r_flags (local.get $flags))
    (global.set $gl_sw_r_flags0 (local.get $flags))
    (global.set $gl_sw_r_slot0 (select (i32.const 0) (local.get $slot)
      (i32.or (i32.eq (local.get $tex) (global.get $gl_sw_white)) (call $gl_1d_selected (i32.const 0)))))
    (global.set $gl_sw_r_border (call $gl_sw_draw_border (local.get $slot) (i32.const 0) (local.get $flags)))
    (global.set $gl_sw_r_zbuf (local.get $zbuf))
    (i32.const 1))

  ;; Screen records 0..$n-1 moved into the scissor view's coordinates.
  (func $gl_sw_shift_screen (param $n i32)
    (local $k i32) (local $r i32)
    (loop $shift
      (local.set $r (call $gl_sw_screen_at (local.get $k)))
      (i32.store (local.get $r) (i32.sub (i32.load (local.get $r)) (global.get $gl_sw_r_dx)))
      (i32.store offset=4 (local.get $r) (i32.sub (i32.load offset=4 (local.get $r)) (global.get $gl_sw_r_dy)))
      (local.set $k (i32.add (local.get $k) (i32.const 1)))
      (br_if $shift (i32.lt_u (local.get $k) (local.get $n)))))

  ;; Preserve GL_CLAMP as a tagged GL enum through the shared span interface;
  ;; D3D's CLAMP means GL_CLAMP_TO_EDGE and cannot represent border taps.
  (func $gl_sw_flags_address (param $flags i32) (param $bit i32) (result i32)
    (if (i32.ne (i32.and (local.get $flags) (i32.shl (local.get $bit) (i32.const 6))) (i32.const 0))
      (then (return (i32.const 0x2900))))
    (select (i32.const 3) (i32.const 1)
      (i32.ne (i32.and (local.get $flags) (local.get $bit)) (i32.const 0))))

  (func $gl_sw_r_address (param $bit i32) (result i32)
    (if (call $gl_1d_selected (i32.const 0)) (then (return (i32.const 0x1d00))))
    (if (i32.and (global.get $gl_sw_lod_on) (i32.const 1)) (then (return (i32.const 0x2d00))))
    (call $gl_sw_flags_address (global.get $gl_sw_r_flags) (local.get $bit)))

  ;; The texture env as D3DTOP. An untextured draw modulates white by the
  ;; vertex colour whatever the env says; REPLACE on white would erase it.
  (func $gl_sw_r_env (result i32)
    (if (i32.and (i32.ne (global.get $gl_texture_draw) (i32.const 0))
        (i32.ne (global.get $gl_sw_r_tex) (global.get $gl_sw_white)))
      (then (return (i32.const 0x10000))))
    (select (i32.const 4) (i32.load offset=36 (global.get $gl_sw_st))
      (i32.eq (global.get $gl_sw_r_tex) (global.get $gl_sw_white))))

  (func $gl_sw_r_alpha_env (result i32)
    (local $env i32)
    (local.set $env (call $gl_sw_r_env))
    (select (i32.const 3) (local.get $env) (i32.eq (local.get $env) (i32.const 13))))

  ;; One span of a line or point on row $y: columns $xa up to but not
  ;; including $xb, attributes from screen records $pa and $pb at those two
  ;; ends. Same state, same sampler, same depth and fog as a triangle's span.
  (func $gl_sw_span (param $y i32) (param $xa i32) (param $pa i32) (param $xb i32) (param $pb i32)
    (local $s i32) (local $caps i32) (local $qa f32) (local $qb f32)
    (local.set $s (global.get $gl_sw_st))
    (local.set $caps (i32.load (local.get $s)))
    (local.set $qa (f32.load offset=12 (local.get $pa)))
    (local.set $qb (f32.load offset=12 (local.get $pb)))
    (if (call $glg_span (local.get $y) (local.get $xa) (local.get $pa) (local.get $xb) (local.get $pb))
      (then (return)))
    (global.set $gl_sw_rgba_span (i32.const 1))
    (call $viewport_draw_textured_span
      (global.get $gl_sw_r_rt) (global.get $gl_sw_r_tex)
      (i32.and (i32.ne (i32.and (local.get $caps) (i32.const 2)) (i32.const 0))
        (i32.eqz (global.get $rast_gl_logic)))
      (i32.load offset=4 (local.get $s)) (i32.load offset=8 (local.get $s))
      (call $gl_sw_r_address (i32.const 2)) (call $gl_sw_r_address (i32.const 4))
      (i32.and (global.get $gl_sw_r_flags) (i32.const 1))
      (call $gl_sw_r_env) (call $gl_sw_r_alpha_env)
      (i32.const 0) (global.get $gl_sw_r_alpha) (i32.const 0) (i32.const 0)
      (local.get $y)
      ;; The span interpolates u*rhw, v*rhw and rhw, and divides back.
      (local.get $xa)
      (f32.mul (f32.load offset=16 (local.get $pa)) (local.get $qa))
      (f32.mul (f32.load offset=20 (local.get $pa)) (local.get $qa))
      (local.get $qa) (i32.load offset=24 (local.get $pa)) (f32.load offset=8 (local.get $pa))
      (local.get $xb)
      (f32.mul (f32.load offset=16 (local.get $pb)) (local.get $qb))
      (f32.mul (f32.load offset=20 (local.get $pb)) (local.get $qb))
      (local.get $qb) (i32.load offset=24 (local.get $pb)) (f32.load offset=8 (local.get $pb))
      (global.get $gl_sw_r_zbuf)
      (i32.load offset=20 (local.get $s))
      (i32.load offset=24 (local.get $s)))
    (global.set $gl_sw_rgba_span (i32.const 0)))

  ;; One clip-space triangle, already in front of the near plane: project,
  ;; cull, pick the texture and rasterize with GL's state.
  ;; Texture unit 1 for the triangle whose clip records are $c0..$c2 and
  ;; whose screen records are 0..2, when TEXTURE_2D is on there and its
  ;; binding has an image. Unit 1 with no image is skipped, as GL does.
  ;; Unit 1's texture and sampler for the primitive about to be drawn; 0 when
  ;; unit 1 is off or its binding has no image, and it is then skipped.
  (func $gl_sw_t1_bind (result i32)
    (local $caps i32) (local $slot i32) (local $flags i32)
    (local.set $caps (i32.load (global.get $gl_sw_st)))
    (if (call $gl_1d_selected (i32.const 1)) (then
      (global.set $rast_t1_entry (call $dx_from_this (i32.load (i32.load offset=56 (global.get $gl_1d_draw)))))
      (global.set $rast_t1_addr_u (i32.const 0x1d01)) (global.set $rast_t1_addr_v (i32.const 3))
      (global.set $rast_t1_linear (i32.const 0)) (global.set $rast_t1_border (i32.const 0))
      (global.set $rast_t1_op (i32.const 0x10001)) (return (i32.const 1))))
    (if (i32.eqz (i32.and (local.get $caps) (i32.const 0x80000))) (then (return (i32.const 0))))
    (local.set $slot (call $gl_sw_bound_slot (i32.const 1)))
    (if (i32.eqz (local.get $slot)) (then (return (i32.const 0))))
    (if (i32.eqz (i32.load (local.get $slot))) (then (return (i32.const 0))))
    (if (i32.eqz (call $gl_sw_2d_complete (local.get $slot) (i32.const 1))) (then (return (i32.const 0))))
    (global.set $rast_t1_entry (call $dx_from_this (i32.load (local.get $slot))))
    (if (i32.eqz (global.get $rast_t1_entry)) (then (return (i32.const 0))))
    (local.set $flags (call $gl_sw_draw_flags (local.get $slot) (i32.const 1)))
    (global.set $rast_t1_addr_u (call $gl_sw_flags_address (local.get $flags) (i32.const 2)))
    (global.set $rast_t1_addr_v (call $gl_sw_flags_address (local.get $flags) (i32.const 4)))
    (global.set $rast_t1_border (call $gl_sw_draw_border (local.get $slot) (i32.const 1) (local.get $flags)))
    (global.set $rast_t1_linear (i32.and (local.get $flags) (i32.const 1)))
    (global.set $rast_t1_op (if (result i32) (global.get $gl_texture_draw)
      (then (i32.const 0x10001))
      (else (select (i32.const 2) (i32.const 4)
        (i32.ne (i32.and (local.get $caps) (i32.const 0x100000)) (i32.const 0))))))
    (i32.const 1))

  ;; Unit 1 along the line from screen record 0 to 1 (clip records $a, $b),
  ;; or at the single point in screen record 0 when $b is 0. Each plane is
  ;; constant across the line and runs along it -- the plane $gl_sw_fog_line
  ;; builds -- over S*rhw, T*rhw and Q*rhw, so the span's per-pixel
  ;; S/Q, T/Q is perspective-correct and projective along the line.
  (func $gl_sw_t1_line_setup (param $a i32) (param $b i32)
    (local $s0 i32) (local $s1 i32) (local $qa f32) (local $qb f32)
    (if (i32.eqz (call $gl_sw_t1_bind)) (then (return)))
    (local.set $s0 (call $gl_sw_screen_at (i32.const 0)))
    (local.set $qa (f32.load offset=12 (local.get $s0)))
    (if (local.get $b)
      (then
        (local.set $s1 (call $gl_sw_screen_at (i32.const 1)))
        (local.set $qb (f32.load offset=12 (local.get $s1))))
      (else (local.set $b (local.get $a)) (local.set $s1 (local.get $s0)) (local.set $qb (local.get $qa))))
    (call $gl_sw_line_plane (local.get $s0) (local.get $s1)
      (f32.mul (f32.load offset=52 (local.get $a)) (local.get $qa))
      (f32.mul (f32.load offset=52 (local.get $b)) (local.get $qb)))
    (global.set $rast_t1_qa (global.get $rast_pa))
    (global.set $rast_t1_qb (global.get $rast_pb))
    (global.set $rast_t1_qc (global.get $rast_pc))
    (call $gl_sw_line_plane (local.get $s0) (local.get $s1)
      (f32.mul (f32.load offset=40 (local.get $a)) (local.get $qa))
      (f32.mul (f32.load offset=40 (local.get $b)) (local.get $qb)))
    (global.set $rast_t1_ua (global.get $rast_pa))
    (global.set $rast_t1_ub (global.get $rast_pb))
    (global.set $rast_t1_uc (global.get $rast_pc))
    (call $gl_sw_line_plane (local.get $s0) (local.get $s1)
      (f32.mul (f32.load offset=44 (local.get $a)) (local.get $qa))
      (f32.mul (f32.load offset=44 (local.get $b)) (local.get $qb)))
    (global.set $rast_t1_va (global.get $rast_pa))
    (global.set $rast_t1_vb (global.get $rast_pb))
    (global.set $rast_t1_vc (global.get $rast_pc))
    (global.set $rast_t1_on (i32.const 1)))

  ;; The plane through screen records $sa and $sb with values $va, $vb there:
  ;; its gradient runs along the segment and it is flat across it. One
  ;; record, or two at the same pixel, give the constant $va.
  (func $gl_sw_line_plane (param $sa i32) (param $sb i32) (param $va f32) (param $vb f32)
    (local $dx f32) (local $dy f32) (local $l2 f32) (local $dv f32)
    (local.set $dx (f32.convert_i32_s (i32.sub (i32.load (local.get $sb)) (i32.load (local.get $sa)))))
    (local.set $dy (f32.convert_i32_s (i32.sub (i32.load offset=4 (local.get $sb)) (i32.load offset=4 (local.get $sa)))))
    (local.set $l2 (f32.add (f32.mul (local.get $dx) (local.get $dx)) (f32.mul (local.get $dy) (local.get $dy))))
    (local.set $dv (f32.sub (local.get $vb) (local.get $va)))
    (if (f32.eq (local.get $l2) (f32.const 0))
      (then
        (global.set $rast_pa (f32.const 0))
        (global.set $rast_pb (f32.const 0)))
      (else
        (global.set $rast_pa (f32.div (f32.mul (local.get $dv) (local.get $dx)) (local.get $l2)))
        (global.set $rast_pb (f32.div (f32.mul (local.get $dv) (local.get $dy)) (local.get $l2)))))
    ;; Round the translated intercept once. Rounding each product before
    ;; subtracting moves Q/W across exact texel boundaries under scissor
    ;; translation (for example 1 + 5/12 becomes the upper f32 neighbour).
    (global.set $rast_pc (f32.demote_f64 (f64.sub (f64.promote_f32 (local.get $va))
      (f64.add (f64.mul (f64.promote_f32 (global.get $rast_pa)) (f64.convert_i32_s (i32.load (local.get $sa))))
               (f64.mul (f64.promote_f32 (global.get $rast_pb)) (f64.convert_i32_s (i32.load offset=4 (local.get $sa)))))))))

  (func $gl_sw_t1_setup (param $c0 i32) (param $c1 i32) (param $c2 i32)
    (local $s0 i32) (local $s1 i32) (local $s2 i32)
    (local $q0 f32) (local $q1 f32) (local $q2 f32)
    (if (i32.eqz (call $gl_sw_t1_bind)) (then (return)))
    (local.set $s0 (call $gl_sw_screen_at (i32.const 0)))
    (local.set $s1 (call $gl_sw_screen_at (i32.const 1)))
    (local.set $s2 (call $gl_sw_screen_at (i32.const 2)))
    (local.set $q0 (f32.load offset=12 (local.get $s0)))
    (local.set $q1 (f32.load offset=12 (local.get $s1)))
    (local.set $q2 (f32.load offset=12 (local.get $s2)))
    (call $gl_sw_center_plane
      (f32.mul (f32.load offset=52 (local.get $c0)) (local.get $q0))
      (f32.mul (f32.load offset=52 (local.get $c1)) (local.get $q1))
      (f32.mul (f32.load offset=52 (local.get $c2)) (local.get $q2)))
    (global.set $rast_t1_qa (global.get $rast_pa))
    (global.set $rast_t1_qb (global.get $rast_pb))
    (global.set $rast_t1_qc (global.get $rast_pc))
    (call $gl_sw_center_plane
      (f32.mul (f32.load offset=40 (local.get $c0)) (local.get $q0))
      (f32.mul (f32.load offset=40 (local.get $c1)) (local.get $q1))
      (f32.mul (f32.load offset=40 (local.get $c2)) (local.get $q2)))
    (global.set $rast_t1_ua (global.get $rast_pa))
    (global.set $rast_t1_ub (global.get $rast_pb))
    (global.set $rast_t1_uc (global.get $rast_pc))
    (call $gl_sw_center_plane
      (f32.mul (f32.load offset=44 (local.get $c0)) (local.get $q0))
      (f32.mul (f32.load offset=44 (local.get $c1)) (local.get $q1))
      (f32.mul (f32.load offset=44 (local.get $c2)) (local.get $q2)))
    (global.set $rast_t1_va (global.get $rast_pa))
    (global.set $rast_t1_vb (global.get $rast_pb))
    (global.set $rast_t1_vc (global.get $rast_pc))
    (global.set $rast_t1_on (i32.const 1)))

  ;; GL1.1 3.8.1 equation 3.11: texel-space column lengths, never area.
  ;; Transient triangle planes are rebuilt in the executing renderer, scoped
  ;; around software spans, and never enter a queued packet or context state.
  (global $gl_sw_lod_on (mut i32) (i32.const 0))
  (global $gl_sw_lod_u0a (mut f32) (f32.const 0))
  (global $gl_sw_lod_u0b (mut f32) (f32.const 0))
  (global $gl_sw_lod_u0c (mut f32) (f32.const 0))
  (global $gl_sw_lod_v0a (mut f32) (f32.const 0))
  (global $gl_sw_lod_v0b (mut f32) (f32.const 0))
  (global $gl_sw_lod_v0c (mut f32) (f32.const 0))
  (global $gl_sw_lod_q0a (mut f32) (f32.const 0))
  (global $gl_sw_lod_q0b (mut f32) (f32.const 0))
  (global $gl_sw_lod_q0c (mut f32) (f32.const 0))
  (global $gl_sw_lod_u1a (mut f32) (f32.const 0))
  (global $gl_sw_lod_u1b (mut f32) (f32.const 0))
  (global $gl_sw_lod_u1c (mut f32) (f32.const 0))
  (global $gl_sw_lod_v1a (mut f32) (f32.const 0))
  (global $gl_sw_lod_v1b (mut f32) (f32.const 0))
  (global $gl_sw_lod_v1c (mut f32) (f32.const 0))
  (global $gl_sw_lod_q1a (mut f32) (f32.const 0))
  (global $gl_sw_lod_q1b (mut f32) (f32.const 0))
  (global $gl_sw_lod_q1c (mut f32) (f32.const 0))

  (func $gl_sw_lod_needed (param $unit i32) (result i32)
    (local $flags i32)
    (local.set $flags (call $gl_sw_draw_flags (call $gl_sw_bound_slot (local.get $unit)) (local.get $unit)))
    ;; Mip filters need level selection. Ordinary NEAREST/LINEAR need the
    ;; SAME GL1.1 footprint only when MIN and MAG differ (3.8.2: c=0).
    ;; Keep equal ordinary filters on their existing sampling path.
    (i32.or (i32.ne (i32.and (local.get $flags) (i32.const 32)) (i32.const 0))
      (i32.ne (i32.and (local.get $flags) (i32.const 1))
        (i32.ne (i32.and (local.get $flags) (i32.const 64)) (i32.const 0)))))

  (func $gl_sw_lod_plane (param $a i32) (param $b i32) (param $c i32) (param $offset i32) (result v128)
    (call $gl_sw_center_plane
      (f32.mul (f32.load (i32.add (local.get $a) (local.get $offset))) (f32.load offset=12 (call $gl_sw_screen_at (i32.const 0))))
      (f32.mul (f32.load (i32.add (local.get $b) (local.get $offset))) (f32.load offset=12 (call $gl_sw_screen_at (i32.const 1))))
      (f32.mul (f32.load (i32.add (local.get $c) (local.get $offset))) (f32.load offset=12 (call $gl_sw_screen_at (i32.const 2)))))
    (f32x4.replace_lane 2 (f32x4.replace_lane 1 (f32x4.splat (global.get $rast_pa))
      (global.get $rast_pb)) (global.get $rast_pc)))

  (func $gl_sw_mip_select (param $a i32) (param $b i32) (param $c i32)
    (local $plane v128)
    (local.set $plane (call $gl_sw_lod_plane (local.get $a) (local.get $b) (local.get $c) (i32.const 16)))
    (global.set $gl_sw_lod_u0a (f32x4.extract_lane 0 (local.get $plane)))
    (global.set $gl_sw_lod_u0b (f32x4.extract_lane 1 (local.get $plane)))
    (global.set $gl_sw_lod_u0c (f32x4.extract_lane 2 (local.get $plane)))
    (local.set $plane (call $gl_sw_lod_plane (local.get $a) (local.get $b) (local.get $c) (i32.const 20)))
    (global.set $gl_sw_lod_v0a (f32x4.extract_lane 0 (local.get $plane)))
    (global.set $gl_sw_lod_v0b (f32x4.extract_lane 1 (local.get $plane)))
    (global.set $gl_sw_lod_v0c (f32x4.extract_lane 2 (local.get $plane)))
    (local.set $plane (call $gl_sw_lod_plane (local.get $a) (local.get $b) (local.get $c) (i32.const 48)))
    (global.set $gl_sw_lod_q0a (f32x4.extract_lane 0 (local.get $plane)))
    (global.set $gl_sw_lod_q0b (f32x4.extract_lane 1 (local.get $plane)))
    (global.set $gl_sw_lod_q0c (f32x4.extract_lane 2 (local.get $plane)))
    (local.set $plane (call $gl_sw_lod_plane (local.get $a) (local.get $b) (local.get $c) (i32.const 40)))
    (global.set $gl_sw_lod_u1a (f32x4.extract_lane 0 (local.get $plane)))
    (global.set $gl_sw_lod_u1b (f32x4.extract_lane 1 (local.get $plane)))
    (global.set $gl_sw_lod_u1c (f32x4.extract_lane 2 (local.get $plane)))
    (local.set $plane (call $gl_sw_lod_plane (local.get $a) (local.get $b) (local.get $c) (i32.const 44)))
    (global.set $gl_sw_lod_v1a (f32x4.extract_lane 0 (local.get $plane)))
    (global.set $gl_sw_lod_v1b (f32x4.extract_lane 1 (local.get $plane)))
    (global.set $gl_sw_lod_v1c (f32x4.extract_lane 2 (local.get $plane)))
    (local.set $plane (call $gl_sw_lod_plane (local.get $a) (local.get $b) (local.get $c) (i32.const 52)))
    (global.set $gl_sw_lod_q1a (f32x4.extract_lane 0 (local.get $plane)))
    (global.set $gl_sw_lod_q1b (f32x4.extract_lane 1 (local.get $plane)))
    (global.set $gl_sw_lod_q1c (f32x4.extract_lane 2 (local.get $plane))))

  ;; GL1.1 3.8.1 equation 3.12: the footprint along the window segment.
  ;; This transient scope shares the level/filter sampler, never triangle
  ;; derivatives or queued/captured state. Points keep their existing path.
  (global $gl_sw_lod_line_on (mut i32) (i32.const 0))
  (global $gl_sw_lod_line_x (mut f32) (f32.const 0))
  (global $gl_sw_lod_line_y (mut f32) (f32.const 0))

  (func $gl_sw_line_lod_plane (param $a i32) (param $b i32) (param $vp i32) (param $offset i32) (result v128)
    (local $x f32) (local $y f32) (local $dx f32) (local $dy f32) (local $l2 f32)
    (local $va f32) (local $dv f32) (local $pa f32) (local $pb f32)
    ;; Continuous window endpoints, after clipping and viewport/scissor shift.
    (local.set $x (f32.sub (call $gl_sw_window (local.get $a) (local.get $vp) (i32.const 0))
      (f32.convert_i32_s (global.get $gl_sw_r_dx))))
    (local.set $y (f32.sub (call $gl_sw_window (local.get $a) (local.get $vp) (i32.const 1))
      (f32.convert_i32_s (global.get $gl_sw_r_dy))))
    (local.set $dx (f32.sub (call $gl_sw_window (local.get $b) (local.get $vp) (i32.const 0))
      (call $gl_sw_window (local.get $a) (local.get $vp) (i32.const 0))))
    (local.set $dy (f32.sub (call $gl_sw_window (local.get $b) (local.get $vp) (i32.const 1))
      (call $gl_sw_window (local.get $a) (local.get $vp) (i32.const 1))))
    (local.set $l2 (f32.add (f32.mul (local.get $dx) (local.get $dx)) (f32.mul (local.get $dy) (local.get $dy))))
    (local.set $va (f32.mul (f32.load (i32.add (local.get $a) (local.get $offset)))
      (f32.load offset=12 (call $gl_sw_screen_at (i32.const 0)))))
    (local.set $dv (f32.sub (f32.mul (f32.load (i32.add (local.get $b) (local.get $offset)))
      (f32.load offset=12 (call $gl_sw_screen_at (i32.const 1)))) (local.get $va)))
    (if (f32.gt (local.get $l2) (f32.const 0)) (then
      (local.set $pa (f32.div (f32.mul (local.get $dv) (local.get $dx)) (local.get $l2)))
      (local.set $pb (f32.div (f32.mul (local.get $dv) (local.get $dy)) (local.get $l2)))
      (global.set $gl_sw_lod_line_x (f32.div (local.get $dx) (f32.sqrt (local.get $l2))))
      (global.set $gl_sw_lod_line_y (f32.div (local.get $dy) (f32.sqrt (local.get $l2))))))
    ;; Integer raster coordinates name fragment centers, as for triangles.
    (f32x4.replace_lane 2 (f32x4.replace_lane 1 (f32x4.splat (local.get $pa)) (local.get $pb))
      (f32.sub (local.get $va) (f32.add (f32.mul (local.get $pa) (f32.sub (local.get $x) (f32.const 0.5)))
        (f32.mul (local.get $pb) (f32.sub (local.get $y) (f32.const 0.5)))))))

  (func $gl_sw_line_lod_setup (param $a i32) (param $b i32) (param $vp i32)
    (local $plane v128)
    (global.set $gl_sw_lod_on (i32.const 0))
    (if (i32.and (i32.ne (global.get $gl_sw_r_tex) (global.get $gl_sw_white))
        (i32.eqz (call $gl_1d_selected (i32.const 0)))) (then
      (global.set $gl_sw_lod_on (call $gl_sw_lod_needed (i32.const 0)))))
    (if (i32.and (global.get $rast_t1_on) (i32.eqz (call $gl_1d_selected (i32.const 1)))) (then
      (if (call $gl_sw_lod_needed (i32.const 1)) (then
        (global.set $gl_sw_lod_on (i32.or (global.get $gl_sw_lod_on) (i32.const 2)))))))
    (if (i32.eqz (global.get $gl_sw_lod_on)) (then (return)))
    (global.set $gl_sw_lod_line_on (i32.const 1))
    (local.set $plane (call $gl_sw_line_lod_plane (local.get $a) (local.get $b) (local.get $vp) (i32.const 16)))
    (global.set $gl_sw_lod_u0a (f32x4.extract_lane 0 (local.get $plane)))
    (global.set $gl_sw_lod_u0b (f32x4.extract_lane 1 (local.get $plane)))
    (global.set $gl_sw_lod_u0c (f32x4.extract_lane 2 (local.get $plane)))
    (local.set $plane (call $gl_sw_line_lod_plane (local.get $a) (local.get $b) (local.get $vp) (i32.const 20)))
    (global.set $gl_sw_lod_v0a (f32x4.extract_lane 0 (local.get $plane)))
    (global.set $gl_sw_lod_v0b (f32x4.extract_lane 1 (local.get $plane)))
    (global.set $gl_sw_lod_v0c (f32x4.extract_lane 2 (local.get $plane)))
    (local.set $plane (call $gl_sw_line_lod_plane (local.get $a) (local.get $b) (local.get $vp) (i32.const 48)))
    (global.set $gl_sw_lod_q0a (f32x4.extract_lane 0 (local.get $plane)))
    (global.set $gl_sw_lod_q0b (f32x4.extract_lane 1 (local.get $plane)))
    (global.set $gl_sw_lod_q0c (f32x4.extract_lane 2 (local.get $plane)))
    (local.set $plane (call $gl_sw_line_lod_plane (local.get $a) (local.get $b) (local.get $vp) (i32.const 40)))
    (global.set $gl_sw_lod_u1a (f32x4.extract_lane 0 (local.get $plane)))
    (global.set $gl_sw_lod_u1b (f32x4.extract_lane 1 (local.get $plane)))
    (global.set $gl_sw_lod_u1c (f32x4.extract_lane 2 (local.get $plane)))
    (local.set $plane (call $gl_sw_line_lod_plane (local.get $a) (local.get $b) (local.get $vp) (i32.const 44)))
    (global.set $gl_sw_lod_v1a (f32x4.extract_lane 0 (local.get $plane)))
    (global.set $gl_sw_lod_v1b (f32x4.extract_lane 1 (local.get $plane)))
    (global.set $gl_sw_lod_v1c (f32x4.extract_lane 2 (local.get $plane)))
    (local.set $plane (call $gl_sw_line_lod_plane (local.get $a) (local.get $b) (local.get $vp) (i32.const 52)))
    (global.set $gl_sw_lod_q1a (f32x4.extract_lane 0 (local.get $plane)))
    (global.set $gl_sw_lod_q1b (f32x4.extract_lane 1 (local.get $plane)))
    (global.set $gl_sw_lod_q1c (f32x4.extract_lane 2 (local.get $plane))))

  (func $gl_sw_lod_eval (param $p v128) (param $x f32) (param $y f32) (result f32)
    (f32.add (f32x4.extract_lane 2 (local.get $p))
      (f32.add (f32.mul (f32x4.extract_lane 0 (local.get $p)) (local.get $x))
        (f32.mul (f32x4.extract_lane 1 (local.get $p)) (local.get $y)))))

  ;; Quotient rule applied to S/w,T/w,Q/w at the SAME fragment center.
  ;; W cancels in S/Q and T/Q; differentiating already-divided vertices
  ;; would instead introduce an affine approximation under perspective.
  (func $gl_sw_lod_rho (param $u v128) (param $v v128) (param $q v128)
    (param $w f32) (param $h f32) (param $x f32) (param $y f32) (result f32)
    (local $den f32) (local $s f32) (local $t f32) (local $dx f32) (local $dy f32)
    (local $vx f32) (local $vy f32)
    (local.set $den (call $gl_sw_lod_eval (local.get $q) (local.get $x) (local.get $y)))
    ;; Q<=0 and singular quotients have no literal conformance oracle here.
    (if (f32.le (local.get $den) (f32.const 0)) (then (return (f32.const 0))))
    (local.set $s (f32.div (call $gl_sw_lod_eval (local.get $u) (local.get $x) (local.get $y)) (local.get $den)))
    (local.set $t (f32.div (call $gl_sw_lod_eval (local.get $v) (local.get $x) (local.get $y)) (local.get $den)))
    (local.set $dx (f32.mul (local.get $w) (f32.div (f32.sub (f32x4.extract_lane 0 (local.get $u))
      (f32.mul (local.get $s) (f32x4.extract_lane 0 (local.get $q)))) (local.get $den))))
    (local.set $dy (f32.mul (local.get $w) (f32.div (f32.sub (f32x4.extract_lane 1 (local.get $u))
      (f32.mul (local.get $s) (f32x4.extract_lane 1 (local.get $q)))) (local.get $den))))
    (local.set $vx (f32.mul (local.get $h) (f32.div (f32.sub (f32x4.extract_lane 0 (local.get $v))
      (f32.mul (local.get $t) (f32x4.extract_lane 0 (local.get $q)))) (local.get $den))))
    (local.set $vy (f32.mul (local.get $h) (f32.div (f32.sub (f32x4.extract_lane 1 (local.get $v))
      (f32.mul (local.get $t) (f32x4.extract_lane 1 (local.get $q)))) (local.get $den))))
    (if (global.get $gl_sw_lod_line_on) (then
      ;; Directional derivative dot (deltaX,deltaY)/length, not max columns.
      (local.set $dx (f32.add (f32.mul (local.get $dx) (global.get $gl_sw_lod_line_x))
        (f32.mul (local.get $dy) (global.get $gl_sw_lod_line_y))))
      (local.set $vx (f32.add (f32.mul (local.get $vx) (global.get $gl_sw_lod_line_x))
        (f32.mul (local.get $vy) (global.get $gl_sw_lod_line_y))))
      (return (f32.sqrt (f32.add (f32.mul (local.get $dx) (local.get $dx)) (f32.mul (local.get $vx) (local.get $vx)))))))
    (f32.sqrt (f32.max
      (f32.add (f32.mul (local.get $dx) (local.get $dx)) (f32.mul (local.get $vx) (local.get $vx)))
      (f32.add (f32.mul (local.get $dy) (local.get $dy)) (f32.mul (local.get $vy) (local.get $vy))))))

  (func $gl_sw_lod_entry (param $slot i32) (param $level i32) (result i32)
    ;; Primitive setup admitted the entire required chain before any sampling.
    (call $dx_from_this (i32.load (select (call $gl_sw_mip_at (local.get $slot) (local.get $level))
      (local.get $slot) (i32.ne (local.get $level) (i32.const 0))))))

  (func $gl_sw_lod_texel (param $slot i32) (param $level i32) (param $u f32) (param $v f32)
    (param $au i32) (param $av i32) (param $linear i32) (param $border i32) (result i32)
    (local $e i32) (local $p i32) (local $bpp i32)
    (local.set $e (call $gl_sw_lod_entry (local.get $slot) (local.get $level)))
    (local.set $p (call $gl_2d_border_record (load.field DxObject misc1 (local.get $e))))
    (if (local.get $p) (then (return (call $gl_2d_border_sample (local.get $p) (local.get $u) (local.get $v)
      (local.get $au) (local.get $av) (local.get $linear) (local.get $border)))))
    (local.set $bpp (load.field DxObject bpp (local.get $e)))
    ;; The ordered search above has already missed. LOD resolves address
    ;; modes before calling us: no 0x2d00/0x1d00 dispatcher tags reach here.
    ;; Select the existing prepared sampler directly, retaining metadata and
    ;; palette read order. No persistent lookup cache or extra guest store.
    ;; Live surface/palette wrappers remain mapped during this synchronous
    ;; draw; these getters neither yield nor invoke guest texture mutations.
    (if (result i32) (i32.or (i32.eq (local.get $au) (i32.const 0x2900))
                            (i32.eq (local.get $av) (i32.const 0x2900)))
      (then (call $gl_sw_border_sample
        (load.field DxObject width (local.get $e)) (load.field DxObject height (local.get $e))
        (local.get $bpp) (load.field DxObject pitch (local.get $e)) (load.field DxObject misc1 (local.get $e))
        (call $dx_surf_fmt_get (local.get $e))
        (if (result i32) (i32.eq (local.get $bpp) (i32.const 8)) (then (call $dx_surf_pal_get (local.get $e))) (else (i32.const 0)))
        (call $dx_surf_pal_alpha (local.get $e)) (local.get $u) (local.get $v)
        (call $gl_sw_address_enum (local.get $au)) (call $gl_sw_address_enum (local.get $av))
        (local.get $linear) (local.get $border)))
      (else (call $d3dim_texture_sample_prepared
        (load.field DxObject width (local.get $e)) (load.field DxObject height (local.get $e))
        (local.get $bpp) (load.field DxObject pitch (local.get $e)) (load.field DxObject misc1 (local.get $e))
        (call $dx_surf_fmt_get (local.get $e))
        (if (result i32) (i32.eq (local.get $bpp) (i32.const 8)) (then (call $dx_surf_pal_get (local.get $e))) (else (i32.const 0)))
        (call $dx_surf_pal_alpha (local.get $e)) (local.get $u) (local.get $v)
        (local.get $au) (local.get $av) (local.get $linear)))))

  (func $gl_sw_lod_sample (param $unit i32) (param $x i32) (param $y i32) (param $u f32) (param $v f32) (result i32)
    (local $slot i32) (local $flags i32) (local $e i32) (local $w i32) (local $h i32)
    (local $last i32) (local $level i32) (local $linear i32) (local $color i32) (local $au i32) (local $av i32)
    (local $rho f32) (local $lod f32) (local $threshold f32) (local $frac f32) (local $border i32)
    (local.set $slot (call $gl_sw_bound_slot (local.get $unit)))
    (local.set $flags (call $gl_sw_draw_flags (local.get $slot) (local.get $unit)))
    (local.set $e (call $dx_from_this (i32.load (local.get $slot))))
    (local.set $w (load.field DxObject width (local.get $e))) (local.set $h (load.field DxObject height (local.get $e)))
    ;; Texture dimensions count interior texels, not explicit border texels.
    (if (global.get $gl_2d_draw_slots) (then
      (local.set $e (i32.add (global.get $gl_2d_draw_slots) (i32.add (i32.mul (local.get $unit) (i32.const 360)) (i32.const 56))))
      (local.set $w (i32.sub (local.get $w) (i32.shl (i32.load offset=8 (local.get $e)) (i32.const 1))))
      (local.set $h (i32.sub (local.get $h) (i32.shl (i32.load offset=8 (local.get $e)) (i32.const 1))))))
    ;; Scalar raw-bit transport in dead locals; original U/V/Q reads and f32 order.
    (if
      (local.get $unit)
      (then
        (local.set $e (i32.reinterpret_f32 (global.get $gl_sw_lod_u1a)))
        (local.set $last (i32.reinterpret_f32 (global.get $gl_sw_lod_u1b)))
        (local.set $level (i32.reinterpret_f32 (global.get $gl_sw_lod_u1c))))
      (else
        (local.set $e (i32.reinterpret_f32 (global.get $gl_sw_lod_u0a)))
        (local.set $last (i32.reinterpret_f32 (global.get $gl_sw_lod_u0b)))
        (local.set $level (i32.reinterpret_f32 (global.get $gl_sw_lod_u0c)))))
    (if
      (local.get $unit)
      (then
        (local.set $linear (i32.reinterpret_f32 (global.get $gl_sw_lod_v1a)))
        (local.set $color (i32.reinterpret_f32 (global.get $gl_sw_lod_v1b)))
        (local.set $au (i32.reinterpret_f32 (global.get $gl_sw_lod_v1c))))
      (else
        (local.set $linear (i32.reinterpret_f32 (global.get $gl_sw_lod_v0a)))
        (local.set $color (i32.reinterpret_f32 (global.get $gl_sw_lod_v0b)))
        (local.set $au (i32.reinterpret_f32 (global.get $gl_sw_lod_v0c)))))
    (if
      (local.get $unit)
      (then
        (local.set $av (i32.reinterpret_f32 (global.get $gl_sw_lod_q1a)))
        (local.set $border (i32.reinterpret_f32 (global.get $gl_sw_lod_q1b)))
        (local.set $rho (global.get $gl_sw_lod_q1c)))
      (else
        (local.set $av (i32.reinterpret_f32 (global.get $gl_sw_lod_q0a)))
        (local.set $border (i32.reinterpret_f32 (global.get $gl_sw_lod_q0b)))
        (local.set $rho (global.get $gl_sw_lod_q0c))))
    (local.set $lod (f32.convert_i32_u (local.get $w)))
    (local.set $threshold (f32.convert_i32_u (local.get $h)))
    (local.set $frac (f32.convert_i32_s (local.get $x)))
    (local.set $x (i32.reinterpret_f32 (local.get $rho)))
    (local.set $rho (f32.convert_i32_s (local.get $y)))
    (local.set $rho
      (block $lr_done
        (result f32)
        (local.set $y
          (i32.reinterpret_f32
            (f32.add
              (f32.reinterpret_i32 (local.get $x))
              (f32.add
                (f32.mul (f32.reinterpret_i32 (local.get $av)) (local.get $frac))
                (f32.mul (f32.reinterpret_i32 (local.get $border)) (local.get $rho))))))
        (if (f32.le (f32.reinterpret_i32 (local.get $y)) (f32.const 0)) (then (br $lr_done (f32.const 0))))
        (local.set $level
          (i32.reinterpret_f32
            (f32.div
              (f32.add
                (f32.reinterpret_i32 (local.get $level))
                (f32.add
                  (f32.mul (f32.reinterpret_i32 (local.get $e)) (local.get $frac))
                  (f32.mul (f32.reinterpret_i32 (local.get $last)) (local.get $rho))))
              (f32.reinterpret_i32 (local.get $y)))))
        (local.set $au
          (i32.reinterpret_f32
            (f32.div
              (f32.add
                (f32.reinterpret_i32 (local.get $au))
                (f32.add
                  (f32.mul (f32.reinterpret_i32 (local.get $linear)) (local.get $frac))
                  (f32.mul (f32.reinterpret_i32 (local.get $color)) (local.get $rho))))
              (f32.reinterpret_i32 (local.get $y)))))
        (local.set $e
          (i32.reinterpret_f32
            (f32.mul
              (local.get $lod)
              (f32.div
                (f32.sub
                  (f32.reinterpret_i32 (local.get $e))
                  (f32.mul (f32.reinterpret_i32 (local.get $level)) (f32.reinterpret_i32 (local.get $av))))
                (f32.reinterpret_i32 (local.get $y))))))
        (local.set $last
          (i32.reinterpret_f32
            (f32.mul
              (local.get $lod)
              (f32.div
                (f32.sub
                  (f32.reinterpret_i32 (local.get $last))
                  (f32.mul
                    (f32.reinterpret_i32 (local.get $level))
                    (f32.reinterpret_i32 (local.get $border))))
                (f32.reinterpret_i32 (local.get $y))))))
        (local.set $linear
          (i32.reinterpret_f32
            (f32.mul
              (local.get $threshold)
              (f32.div
                (f32.sub
                  (f32.reinterpret_i32 (local.get $linear))
                  (f32.mul (f32.reinterpret_i32 (local.get $au)) (f32.reinterpret_i32 (local.get $av))))
                (f32.reinterpret_i32 (local.get $y))))))
        (local.set $color
          (i32.reinterpret_f32
            (f32.mul
              (local.get $threshold)
              (f32.div
                (f32.sub
                  (f32.reinterpret_i32 (local.get $color))
                  (f32.mul (f32.reinterpret_i32 (local.get $au)) (f32.reinterpret_i32 (local.get $border))))
                (f32.reinterpret_i32 (local.get $y))))))
        (if
          (global.get $gl_sw_lod_line_on)
          (then
            (local.set $e
              (i32.reinterpret_f32
                (f32.add
                  (f32.mul (f32.reinterpret_i32 (local.get $e)) (global.get $gl_sw_lod_line_x))
                  (f32.mul (f32.reinterpret_i32 (local.get $last)) (global.get $gl_sw_lod_line_y)))))
            (local.set $linear
              (i32.reinterpret_f32
                (f32.add
                  (f32.mul (f32.reinterpret_i32 (local.get $linear)) (global.get $gl_sw_lod_line_x))
                  (f32.mul (f32.reinterpret_i32 (local.get $color)) (global.get $gl_sw_lod_line_y)))))
            (br $lr_done
              (f32.sqrt
                (f32.add
                  (f32.mul (f32.reinterpret_i32 (local.get $e)) (f32.reinterpret_i32 (local.get $e)))
                  (f32.mul
                    (f32.reinterpret_i32 (local.get $linear))
                    (f32.reinterpret_i32 (local.get $linear))))))))
        (f32.sqrt
          (f32.max
            (f32.add
              (f32.mul (f32.reinterpret_i32 (local.get $e)) (f32.reinterpret_i32 (local.get $e)))
              (f32.mul (f32.reinterpret_i32 (local.get $linear)) (f32.reinterpret_i32 (local.get $linear))))
            (f32.add
              (f32.mul (f32.reinterpret_i32 (local.get $last)) (f32.reinterpret_i32 (local.get $last)))
              (f32.mul (f32.reinterpret_i32 (local.get $color)) (f32.reinterpret_i32 (local.get $color))))))))
    (local.set $last (i32.const 0))
    (local.set $level (i32.const 0))
    (local.set $lod (f32.const 0))
    (local.set $threshold (f32.const 0))
    (local.set $frac (f32.const 0))
    ;; The existing pure log2 cannot exceed either MAG threshold for
    ;; finite rho in [0, 0.5]. For 0<rho<0.5 its exponent is <=-2;
    ;; bounding all positive Horner coefficients by 1, with each f32 round,
    ;; bounds the fractional term below 1.924. At 0.5 log2 is -1;
    ;; either signed zero yields -inf. The following strict comparison is
    ;; therefore false. Keep every original load and quotient operation;
    ;; negative, NaN and infinite rho still take the original IEEE path.
    (local.set $lod (if (result f32)
      (i32.and (f32.ge (local.get $rho) (f32.const 0))
               (f32.le (local.get $rho) (f32.const 0.5)))
      (then (f32.const 0))
      (else
        ;; Lane zero of the pure SIMD log2, with the same f32 operation order.
        ;; e/au/av are dead until replaced below; frac/threshold are restored
        ;; to their entry zero after this expression. No shared state is cached.
        (local.set $av (i32.reinterpret_f32 (f32.abs (local.get $rho))))
        (local.set $rho (f32.reinterpret_i32 (local.get $av)))
        (local.set $au (f32.lt (local.get $rho) (f32.const 1.1754943508222875e-38)))
        (local.set $rho (select (f32.mul (local.get $rho) (f32.const 8388608)) (local.get $rho) (local.get $au)))
        (local.set $e (i32.sub (i32.sub (i32.shr_u (i32.reinterpret_f32 (local.get $rho)) (i32.const 23)) (i32.const 127)) (i32.mul (local.get $au) (i32.const 23))))
        (local.set $rho (f32.reinterpret_i32 (i32.or (i32.and (i32.reinterpret_f32 (local.get $rho)) (i32.const 0x007fffff)) (i32.const 0x3f800000))))
        (local.set $lod (f32.div (f32.sub (local.get $rho) (f32.const 1)) (f32.add (local.get $rho) (f32.const 1))))
        (local.set $frac (f32.mul (local.get $lod) (local.get $lod)))
        (local.set $threshold (f32.const 0.058823529411764705))
        (local.set $threshold (f32.add (f32.mul (local.get $threshold) (local.get $frac)) (f32.const 0.06666666666666667)))
        (local.set $threshold (f32.add (f32.mul (local.get $threshold) (local.get $frac)) (f32.const 0.07692307692307693)))
        (local.set $threshold (f32.add (f32.mul (local.get $threshold) (local.get $frac)) (f32.const 0.09090909090909091)))
        (local.set $threshold (f32.add (f32.mul (local.get $threshold) (local.get $frac)) (f32.const 0.1111111111111111)))
        (local.set $threshold (f32.add (f32.mul (local.get $threshold) (local.get $frac)) (f32.const 0.14285714285714285)))
        (local.set $threshold (f32.add (f32.mul (local.get $threshold) (local.get $frac)) (f32.const 0.2)))
        (local.set $threshold (f32.add (f32.mul (local.get $threshold) (local.get $frac)) (f32.const 0.3333333333333333)))
        (local.set $threshold (f32.add (f32.mul (local.get $threshold) (local.get $frac)) (f32.const 1)))
        (local.set $lod (f32.add (f32.convert_i32_s (local.get $e)) (f32.mul (f32.mul (local.get $lod) (local.get $threshold)) (f32.const 2.8853900817779268))))
        (local.set $rho (f32.reinterpret_i32 (local.get $av)))
        (local.set $lod (select (f32.const -inf) (local.get $lod) (f32.eq (local.get $rho) (f32.const 0))))
        (local.set $lod (select (local.get $rho) (local.get $lod) (f32.eq (local.get $rho) (f32.const inf))))
        (select (local.get $rho) (local.get $lod) (f32.ne (local.get $rho) (local.get $rho))))))
    (local.set $frac (f32.const 0))
    (local.set $threshold (f32.const 0))
    (local.set $linear (i32.and (local.get $flags) (i32.const 1)))
    ;; GL1.1 3.8.2 c=1/2 for linear MAG and nearest-in-level mip MIN.
    (if (i32.eq (i32.and (local.get $flags) (i32.const 97)) (i32.const 33)) (then (local.set $threshold (f32.const 0.5))))
    (if (f32.gt (local.get $lod) (local.get $threshold)) (then
      (local.set $linear (i32.ne (i32.and (local.get $flags) (i32.const 64)) (i32.const 0)))
      (if (i32.and (local.get $flags) (i32.const 32)) (then
        (local.set $w (i32.or (local.get $w) (local.get $h)))
        (block $sized (loop $size
          (br_if $sized (i32.le_u (local.get $w) (i32.const 1)))
          (local.set $w (i32.shr_u (local.get $w) (i32.const 1)))
          (local.set $last (i32.add (local.get $last) (i32.const 1))) (br $size)))
        (local.set $lod (f32.max (f32.const 0) (f32.min (f32.convert_i32_u (local.get $last)) (local.get $lod))))
        (if (i32.and (local.get $flags) (i32.const 512))
          (then (local.set $level (i32.trunc_sat_f32_u (local.get $lod)))
            (local.set $frac (f32.sub (local.get $lod) (f32.floor (local.get $lod)))))
          (else (local.set $level (i32.trunc_sat_f32_u
            (f32.sub (f32.ceil (f32.add (local.get $lod) (f32.const 0.5))) (f32.const 1))))))))))
    (local.set $au (call $gl_sw_flags_address (local.get $flags) (i32.const 2)))
    (local.set $av (call $gl_sw_flags_address (local.get $flags) (i32.const 4)))
    (local.set $border (call $gl_sw_draw_border (local.get $slot) (local.get $unit) (local.get $flags)))
    (local.set $color (call $gl_sw_lod_texel (local.get $slot) (local.get $level) (local.get $u) (local.get $v)
      (local.get $au) (local.get $av) (local.get $linear) (local.get $border)))
    (if (f32.gt (local.get $frac) (f32.const 0)) (then
      (local.set $color (call $d3dim_color_lerp (local.get $color)
        (call $gl_sw_lod_texel (local.get $slot) (i32.add (local.get $level) (i32.const 1)) (local.get $u) (local.get $v)
          (local.get $au) (local.get $av) (local.get $linear) (local.get $border)) (local.get $frac)))))
    (local.get $color))

  ;; GL window coordinates stay continuous until fragment coverage is chosen.
  ;; The point path has its own independently qualified size/snap rules.
  (func $gl_sw_window (param $clip i32) (param $vp i32) (param $axis i32) (result f32)
    (local $f f32) (local $offset i32)
    (local.set $offset (i32.shl (local.get $axis) (i32.const 2)))
    (local.set $f (f32.add
      (f32.convert_i32_s (i32.load (i32.add (local.get $vp) (local.get $offset))))
      (f32.mul (f32.mul (f32.add (f32.div
        (f32.load (i32.add (local.get $clip) (local.get $offset)))
        (f32.load offset=12 (local.get $clip))) (f32.const 1)) (f32.const 0.5))
        (f32.convert_i32_s (i32.load (i32.add (local.get $vp) (i32.add (i32.const 8) (local.get $offset))))))))
    (if (i32.and (i32.ne (local.get $axis) (i32.const 0)) (global.get $gl_sw_flip_y)) (then
      (local.set $f (f32.sub (f32.convert_i32_u (load.field DxObject height (global.get $gl_sw_rt))) (local.get $f)))))
    (if (f32.ne (local.get $f) (local.get $f)) (then (return (f32.const 0))))
    (f32.max (f32.const -16384) (f32.min (f32.const 16384) (local.get $f))))

  ;; Six continuous triangle coordinates in the gap before the viewport at
  ;; scratch+0x7c0; span endpoints at 0x740/0x760 do not alias clip records.
  (func $gl_sw_center_setup (param $vp i32) (param $c0 i32) (param $c1 i32) (param $c2 i32)
    (local $g i32)
    (local.set $g (i32.add (global.get $gl_sw_scratch) (i32.const 0x780)))
    (f32.store offset=0 (local.get $g) (f32.sub (call $gl_sw_window (local.get $c0) (local.get $vp) (i32.const 0)) (f32.convert_i32_s (global.get $gl_sw_r_dx))))
    (f32.store offset=4 (local.get $g) (f32.sub (call $gl_sw_window (local.get $c0) (local.get $vp) (i32.const 1)) (f32.convert_i32_s (global.get $gl_sw_r_dy))))
    (f32.store offset=8 (local.get $g) (f32.sub (call $gl_sw_window (local.get $c1) (local.get $vp) (i32.const 0)) (f32.convert_i32_s (global.get $gl_sw_r_dx))))
    (f32.store offset=12 (local.get $g) (f32.sub (call $gl_sw_window (local.get $c1) (local.get $vp) (i32.const 1)) (f32.convert_i32_s (global.get $gl_sw_r_dy))))
    (f32.store offset=16 (local.get $g) (f32.sub (call $gl_sw_window (local.get $c2) (local.get $vp) (i32.const 0)) (f32.convert_i32_s (global.get $gl_sw_r_dx))))
    (f32.store offset=20 (local.get $g) (f32.sub (call $gl_sw_window (local.get $c2) (local.get $vp) (i32.const 1)) (f32.convert_i32_s (global.get $gl_sw_r_dy))))
  )

  ;; Planes evaluated by the existing sampler at integer (x,y) represent
  ;; GL fragment centers (x+0.5,y+0.5). D3D's shared plane helper is untouched.
  (func $gl_sw_center_plane (param $f0 f32) (param $f1 f32) (param $f2 f32)
    (local $g i32) (local $x0 f32) (local $y0 f32) (local $x1 f32) (local $y1 f32) (local $x2 f32) (local $y2 f32)
    (local $dx1 f32) (local $dy1 f32) (local $dx2 f32) (local $dy2 f32)
    (local $df1 f32) (local $df2 f32) (local $det f32)
    (local.set $g (i32.add (global.get $gl_sw_scratch) (i32.const 0x780)))
    (local.set $x0 (f32.load offset=0 (local.get $g)))
    (local.set $y0 (f32.load offset=4 (local.get $g)))
    (local.set $x1 (f32.load offset=8 (local.get $g)))
    (local.set $y1 (f32.load offset=12 (local.get $g)))
    (local.set $x2 (f32.load offset=16 (local.get $g)))
    (local.set $y2 (f32.load offset=20 (local.get $g)))
    (local.set $dx1 (f32.sub (local.get $x1) (local.get $x0)))
    (local.set $dy1 (f32.sub (local.get $y1) (local.get $y0)))
    (local.set $dx2 (f32.sub (local.get $x2) (local.get $x0)))
    (local.set $dy2 (f32.sub (local.get $y2) (local.get $y0)))
    (local.set $df1 (f32.sub (local.get $f1) (local.get $f0)))
    (local.set $df2 (f32.sub (local.get $f2) (local.get $f0)))
    (local.set $det (f32.sub (f32.mul (local.get $dx1) (local.get $dy2)) (f32.mul (local.get $dx2) (local.get $dy1))))
    (global.set $rast_pa (f32.const 0)) (global.set $rast_pb (f32.const 0))
    (if (f32.ne (local.get $det) (f32.const 0)) (then
      (global.set $rast_pa (f32.div (f32.sub (f32.mul (local.get $df1) (local.get $dy2)) (f32.mul (local.get $df2) (local.get $dy1))) (local.get $det)))
      (global.set $rast_pb (f32.div (f32.sub (f32.mul (local.get $dx1) (local.get $df2)) (f32.mul (local.get $dx2) (local.get $df1))) (local.get $det)))))
    (global.set $rast_pc (f32.sub (local.get $f0) (f32.add (f32.mul (global.get $rast_pa) (f32.sub (local.get $x0) (f32.const 0.5))) (f32.mul (global.get $rast_pb) (f32.sub (local.get $y0) (f32.const 0.5)))))))

  ;; Interpolate the same existing span attributes at a fragment center.
  ;; Colors/depth are affine; texture S,T and reciprocal W are perspective
  ;; correct. Only temporary endpoint records are written.
  (func $gl_sw_center_sample (param $out i32) (param $x f32) (param $y f32)
    (local $g i32) (local $x0 f32) (local $y0 f32) (local $x1 f32) (local $y1 f32) (local $x2 f32) (local $y2 f32)
    (local $s0 i32) (local $s1 i32) (local $s2 i32)
    (local $det f32) (local $l0 f32) (local $l1 f32) (local $l2 f32) (local $q f32)
    (local $k i32) (local $shift i32) (local $color i32) (local $v f32)
    (local.set $g (i32.add (global.get $gl_sw_scratch) (i32.const 0x780)))
    (local.set $x0 (f32.load offset=0 (local.get $g)))
    (local.set $y0 (f32.load offset=4 (local.get $g)))
    (local.set $x1 (f32.load offset=8 (local.get $g)))
    (local.set $y1 (f32.load offset=12 (local.get $g)))
    (local.set $x2 (f32.load offset=16 (local.get $g)))
    (local.set $y2 (f32.load offset=20 (local.get $g)))
    (local.set $s0 (call $gl_sw_screen_at (i32.const 0)))
    (local.set $s1 (call $gl_sw_screen_at (i32.const 1)))
    (local.set $s2 (call $gl_sw_screen_at (i32.const 2)))
    (local.set $det (f32.sub (f32.mul (f32.sub (local.get $y1) (local.get $y2)) (f32.sub (local.get $x0) (local.get $x2))) (f32.mul (f32.sub (local.get $x1) (local.get $x2)) (f32.sub (local.get $y0) (local.get $y2)))))
    (local.set $l0 (f32.div (f32.add (f32.mul (f32.sub (local.get $y1) (local.get $y2)) (f32.sub (local.get $x) (local.get $x2))) (f32.mul (f32.sub (local.get $x2) (local.get $x1)) (f32.sub (local.get $y) (local.get $y2)))) (local.get $det)))
    (local.set $l1 (f32.div (f32.add (f32.mul (f32.sub (local.get $y2) (local.get $y0)) (f32.sub (local.get $x) (local.get $x2))) (f32.mul (f32.sub (local.get $x0) (local.get $x2)) (f32.sub (local.get $y) (local.get $y2)))) (local.get $det)))
    (local.set $l2 (f32.sub (f32.sub (f32.const 1) (local.get $l0)) (local.get $l1)))
    (local.set $q (f32.add (f32.add (f32.mul (local.get $l0) (f32.load offset=12 (local.get $s0))) (f32.mul (local.get $l1) (f32.load offset=12 (local.get $s1)))) (f32.mul (local.get $l2) (f32.load offset=12 (local.get $s2)))))
    (f32.store offset=12 (local.get $out) (local.get $q))
    (f32.store offset=8 (local.get $out) (f32.add (f32.add (f32.mul (local.get $l0) (f32.load offset=8 (local.get $s0))) (f32.mul (local.get $l1) (f32.load offset=8 (local.get $s1)))) (f32.mul (local.get $l2) (f32.load offset=8 (local.get $s2)))))
    (f32.store offset=16 (local.get $out) (f32.div (f32.add (f32.add (f32.mul (local.get $l0) (f32.mul (f32.load offset=16 (local.get $s0)) (f32.load offset=12 (local.get $s0)))) (f32.mul (local.get $l1) (f32.mul (f32.load offset=16 (local.get $s1)) (f32.load offset=12 (local.get $s1))))) (f32.mul (local.get $l2) (f32.mul (f32.load offset=16 (local.get $s2)) (f32.load offset=12 (local.get $s2))))) (local.get $q)))
    (f32.store offset=20 (local.get $out) (f32.div (f32.add (f32.add (f32.mul (local.get $l0) (f32.mul (f32.load offset=20 (local.get $s0)) (f32.load offset=12 (local.get $s0)))) (f32.mul (local.get $l1) (f32.mul (f32.load offset=20 (local.get $s1)) (f32.load offset=12 (local.get $s1))))) (f32.mul (local.get $l2) (f32.mul (f32.load offset=20 (local.get $s2)) (f32.load offset=12 (local.get $s2))))) (local.get $q)))
    (loop $channels
      (local.set $shift (i32.shl (local.get $k) (i32.const 3)))
      (local.set $v (f32.add (f32.add (f32.mul (local.get $l0) (f32.convert_i32_u (i32.and (i32.shr_u (i32.load offset=24 (local.get $s0)) (local.get $shift)) (i32.const 255)))) (f32.mul (local.get $l1) (f32.convert_i32_u (i32.and (i32.shr_u (i32.load offset=24 (local.get $s1)) (local.get $shift)) (i32.const 255))))) (f32.mul (local.get $l2) (f32.convert_i32_u (i32.and (i32.shr_u (i32.load offset=24 (local.get $s2)) (local.get $shift)) (i32.const 255))))))
      (local.set $color (i32.or (local.get $color) (i32.shl
        (call $gl_sw_u8 (f32.div (local.get $v) (f32.const 255))) (local.get $shift))))
      (local.set $k (i32.add (local.get $k) (i32.const 1)))
      (br_if $channels (i32.lt_u (local.get $k) (i32.const 4))))
    (i32.store offset=24 (local.get $out) (local.get $color)))

  ;; Half-open scanline intersections at the actual fragment-center Y.
  ;; Left-inclusive/right-exclusive center coverage assigns a shared edge to
  ;; exactly one triangle, independent of fan/strip/polygon lowering.
  (func $gl_sw_center_triangle
    (local $g i32) (local $x0 f32) (local $y0 f32) (local $x1 f32) (local $y1 f32) (local $x2 f32) (local $y2 f32)
    (local $det f32) (local $yc f32) (local $left f32) (local $right f32) (local $ix f32)
    (local $ax f32) (local $ay f32) (local $bx f32) (local $by f32)
    (local $row i32) (local $end i32) (local $xa i32) (local $xb i32)
    (local $k i32) (local $a i32) (local $b i32) (local $pa i32) (local $pb i32)
    (local $color_vary i32) (local $col i32)
    (local $submission_rows i32) (local $submission_spans i32)
    (local.set $g (i32.add (global.get $gl_sw_scratch) (i32.const 0x780)))
    (local.set $x0 (f32.load offset=0 (local.get $g)))
    (local.set $y0 (f32.load offset=4 (local.get $g)))
    (local.set $x1 (f32.load offset=8 (local.get $g)))
    (local.set $y1 (f32.load offset=12 (local.get $g)))
    (local.set $x2 (f32.load offset=16 (local.get $g)))
    (local.set $y2 (f32.load offset=20 (local.get $g)))
    (local.set $det (f32.sub (f32.mul (f32.sub (local.get $y1) (local.get $y2)) (f32.sub (local.get $x0) (local.get $x2))) (f32.mul (f32.sub (local.get $x1) (local.get $x2)) (f32.sub (local.get $y0) (local.get $y2)))))
    (if (f32.eq (local.get $det) (f32.const 0)) (then
      (if (global.get $gl_submission_limit) (then (call $gl_submission_note (i32.const 12) (i32.const 0))))
      (return)))
    (local.set $pa (i32.add (global.get $gl_sw_scratch) (i32.const 0x740)))
    (local.set $pb (i32.add (global.get $gl_sw_scratch) (i32.const 0x760)))
    (local.set $color_vary (i32.or
      (i32.ne (i32.load offset=24 (call $gl_sw_screen_at (i32.const 0))) (i32.load offset=24 (call $gl_sw_screen_at (i32.const 1))))
      (i32.ne (i32.load offset=24 (call $gl_sw_screen_at (i32.const 0))) (i32.load offset=24 (call $gl_sw_screen_at (i32.const 2))))))
    (local.set $row (i32.trunc_sat_f32_s (f32.ceil (f32.sub
      (f32.min (local.get $y0) (f32.min (local.get $y1) (local.get $y2))) (f32.const 0.5)))))
    (local.set $end (i32.trunc_sat_f32_s (f32.ceil (f32.sub
      (f32.max (local.get $y0) (f32.max (local.get $y1) (local.get $y2))) (f32.const 0.5)))))
    (if (i32.lt_s (local.get $row) (i32.const 0)) (then (local.set $row (i32.const 0))))
    (if (i32.gt_s (local.get $end) (load.field DxObject height (global.get $gl_sw_r_rt)))
      (then (local.set $end (load.field DxObject height (global.get $gl_sw_r_rt)))))
    (block $done (loop $rows
      (br_if $done (i32.ge_s (local.get $row) (local.get $end)))
      (if (global.get $gl_submission_limit) (then
        (local.set $submission_rows (i32.add (local.get $submission_rows) (i32.const 1)))))
      (local.set $yc (f32.add (f32.convert_i32_s (local.get $row)) (f32.const 0.5)))
      (local.set $left (f32.const 16385)) (local.set $right (f32.const -16385))
      (local.set $k (i32.const 0))
      (loop $edges
        (local.set $a (i32.add (local.get $g) (i32.shl (local.get $k) (i32.const 3))))
        (local.set $b (i32.add (local.get $g) (i32.shl
          (i32.rem_u (i32.add (local.get $k) (i32.const 1)) (i32.const 3)) (i32.const 3))))
        (local.set $ax (f32.load (local.get $a))) (local.set $ay (f32.load offset=4 (local.get $a)))
        (local.set $bx (f32.load (local.get $b))) (local.set $by (f32.load offset=4 (local.get $b)))
        (if (i32.and (f32.ge (local.get $yc) (f32.min (local.get $ay) (local.get $by)))
                     (f32.lt (local.get $yc) (f32.max (local.get $ay) (local.get $by)))) (then
          (local.set $ix (f32.add (local.get $ax) (f32.mul (f32.sub (local.get $bx) (local.get $ax))
            (f32.div (f32.sub (local.get $yc) (local.get $ay)) (f32.sub (local.get $by) (local.get $ay))))))
          (local.set $left (f32.min (local.get $left) (local.get $ix)))
          (local.set $right (f32.max (local.get $right) (local.get $ix)))))
        (local.set $k (i32.add (local.get $k) (i32.const 1)))
        (br_if $edges (i32.lt_u (local.get $k) (i32.const 3))))
      (local.set $xa (i32.trunc_sat_f32_s (f32.ceil (f32.sub (local.get $left) (f32.const 0.5)))))
      (local.set $xb (i32.trunc_sat_f32_s (f32.ceil (f32.sub (local.get $right) (f32.const 0.5)))))
      (if (i32.lt_s (local.get $xa) (i32.const 0)) (then (local.set $xa (i32.const 0))))
      (if (i32.gt_s (local.get $xb) (load.field DxObject width (global.get $gl_sw_r_rt)))
        (then (local.set $xb (load.field DxObject width (global.get $gl_sw_r_rt)))))
      (if (i32.lt_s (local.get $xa) (local.get $xb)) (then
        (if (global.get $gl_submission_limit) (then
          (local.set $submission_spans (i32.add (local.get $submission_spans) (i32.const 1)))))
        (call $gl_sw_center_sample (local.get $pa) (f32.add (f32.convert_i32_s (local.get $xa)) (f32.const 0.5)) (local.get $yc))
        (call $gl_sw_center_sample (local.get $pb) (f32.add (f32.convert_i32_s (local.get $xb)) (f32.const 0.5)) (local.get $yc))
        ;; A right-exclusive endpoint can be outside the triangle. Packed
        ;; color clamping there would distort a gradient, and extrapolated
        ;; reciprocal W can cross zero. Sample only covered centers for
        ;; those spans; constant-color spans with positive endpoints keep
        ;; the existing perspective-correct scanline sampler.
        (if (i32.or (local.get $color_vary) (i32.or
              (i32.eqz (f32.gt (f32.load offset=12 (local.get $pa)) (f32.const 0)))
              (i32.eqz (f32.gt (f32.load offset=12 (local.get $pb)) (f32.const 0)))))
          (then
            (local.set $col (local.get $xa))
            (loop $pixels
              (call $gl_sw_center_sample (local.get $pa) (f32.add (f32.convert_i32_s (local.get $col)) (f32.const 0.5)) (local.get $yc))
              (call $gl_sw_span (local.get $row) (local.get $col) (local.get $pa) (i32.add (local.get $col) (i32.const 1)) (local.get $pa))
              (local.set $col (i32.add (local.get $col) (i32.const 1)))
              (br_if $pixels (i32.lt_s (local.get $col) (local.get $xb)))))
          (else
            (call $gl_sw_span (local.get $row) (local.get $xa) (local.get $pa) (local.get $xb) (local.get $pb))))))
      (local.set $row (i32.add (local.get $row) (i32.const 1)))
      (br $rows)))
    (if (global.get $gl_submission_limit) (then
      (call $gl_submission_note
        (select (i32.const 13) (select (i32.const 14) (i32.const 15)
          (i32.eqz (local.get $submission_spans))) (i32.eqz (local.get $submission_rows)))
        (local.get $submission_spans)))))

  (func $gl_sw_emit (param $vp i32) (param $c0 i32) (param $c1 i32) (param $c2 i32)
    (local $s i32) (local $caps i32) (local $front i32) (local $cull i32)
    (local $s0 i32) (local $s1 i32) (local $s2 i32)
    (if (i32.eqz (i32.and
          (i32.and (call $gl_sw_emit_vertex (local.get $c0) (local.get $vp) (i32.const 0))
                   (call $gl_sw_emit_vertex (local.get $c1) (local.get $vp) (i32.const 1)))
          (call $gl_sw_emit_vertex (local.get $c2) (local.get $vp) (i32.const 2))))
      (then
        (if (global.get $gl_submission_limit) (then (call $gl_submission_note (i32.const 8) (i32.const 0))))
        (global.set $gl_sw_clipped (i32.add (global.get $gl_sw_clipped) (i32.const 1)))
        (return)))
    (local.set $s (global.get $gl_sw_st))
    (local.set $caps (i32.load (local.get $s)))
    (local.set $s0 (call $gl_sw_screen_at (i32.const 0)))
    (local.set $s1 (call $gl_sw_screen_at (i32.const 1)))
    (local.set $s2 (call $gl_sw_screen_at (i32.const 2)))
    ;; Classify continuous homogeneous clip coordinates before the viewport's
    ;; pixel rounding. Positive W after clipping preserves their winding.
    (if (i32.and (local.get $caps) (i32.const 16))
      (then
        (local.set $front (i32.eq
          (f32.gt (call $gl_sw_face_area (local.get $c0) (local.get $c1) (local.get $c2)) (f32.const 0))
          (i32.load offset=32 (local.get $s))))
        (local.set $cull (i32.load offset=28 (local.get $s)))
        (if (i32.or
              (i32.eq (local.get $cull) (i32.const 0x408))
              (i32.or
                (i32.and (i32.eq (local.get $cull) (i32.const 0x405)) (i32.eqz (local.get $front)))
                (i32.and (i32.eq (local.get $cull) (i32.const 0x404)) (local.get $front))))
          (then
            (if (global.get $gl_submission_limit) (then (call $gl_submission_note (i32.const 9) (local.get $cull))))
            (global.set $gl_sw_culled (i32.add (global.get $gl_sw_culled) (i32.const 1)))
            (return)))))
    (if (i32.eqz (call $gl_sw_raster_state)) (then (return)))
    (if (i32.or (global.get $gl_sw_r_dx) (global.get $gl_sw_r_dy))
      (then (call $gl_sw_shift_screen (i32.const 3))))
    (local.set $s0 (call $gl_sw_screen_at (i32.const 0)))
    (global.set $gl_sw_triangles (i32.add (global.get $gl_sw_triangles) (i32.const 1)))
    (call $gl_sw_center_setup (local.get $vp) (local.get $c0) (local.get $c1) (local.get $c2))
    ;; After the scissor shift, so the plane is in the coordinates the span
    ;; rasterizer will hand back.
    (if (i32.and (local.get $caps) (i32.const 64))
      (then (call $gl_sw_fog_plane (local.get $s0)
        (call $gl_sw_screen_at (i32.const 1)) (call $gl_sw_screen_at (i32.const 2)))))
    (call $gl_1d_planes (i32.const 3) (local.get $c0) (local.get $c1) (local.get $c2))
    (call $gl_sw_t1_setup (local.get $c0) (local.get $c1) (local.get $c2))
    ;; Unit0's numerator remains S/w,T/w in the shared rasterizer. Its
    ;; denominator is the independent texture Q/w plane, never vertex w.
    (if (i32.or (i32.ne (global.get $gl_sw_texmtx) (i32.const 0))
          (i32.or (f32.ne (f32.load offset=48 (local.get $c0)) (f32.const 1))
            (i32.or (f32.ne (f32.load offset=48 (local.get $c1)) (f32.const 1))
              (f32.ne (f32.load offset=48 (local.get $c2)) (f32.const 1))))) (then
      (call $gl_sw_center_plane
        (f32.mul (f32.load offset=48 (local.get $c0)) (f32.load offset=12 (local.get $s0)))
        (f32.mul (f32.load offset=48 (local.get $c1)) (f32.load offset=12 (local.get $s1)))
        (f32.mul (f32.load offset=48 (local.get $c2)) (f32.load offset=12 (local.get $s2))))
      (global.set $rast_t0_qa (global.get $rast_pa))
      (global.set $rast_t0_qb (global.get $rast_pb))
      (global.set $rast_t0_qc (global.get $rast_pc))
      (global.set $rast_t0_q_on (i32.const 1))))
    ;; GPU stream (09a8gt): the executor draws it instead.
    (if (call $glg_tri (local.get $c0) (local.get $c1) (local.get $c2)) (then
      (global.set $rast_t0_q_on (i32.const 0))
      (global.set $rast_t1_on (i32.const 0))
      (global.set $rast_fog_on (i32.const 0))
      (return)))
    (global.set $rast_gl_stipple (select (i32.const 1) (i32.const 0)
      (i32.ne (i32.and (local.get $caps) (i32.const 0x1000000)) (i32.const 0))))
    ;; Triangles need GL's alpha blend equation just as point/line spans do.
    ;; Scope this to the GL call so shared D3D draws retain their RGB path.
    (global.set $gl_sw_rgba_span (i32.const 1))
    (global.set $gl_sw_lod_on (i32.const 0))
    (if (global.get $gl_sw_r_slot0) (then
      (global.set $gl_sw_lod_on (call $gl_sw_lod_needed (i32.const 0)))))
    (if (i32.and (global.get $rast_t1_on) (i32.eqz (call $gl_1d_selected (i32.const 1)))) (then
      (if (call $gl_sw_lod_needed (i32.const 1)) (then
        (global.set $gl_sw_lod_on (i32.or (global.get $gl_sw_lod_on) (i32.const 2)))))))
    (if (global.get $gl_sw_lod_on) (then
      (call $gl_sw_mip_select (local.get $c0) (local.get $c1) (local.get $c2))))
    (call $gl_sw_center_triangle)
    (global.set $gl_sw_lod_on (i32.const 0))
    (global.set $gl_sw_rgba_span (i32.const 0))
    (global.set $rast_gl_stipple (i32.const 0))
    (global.set $rast_t0_q_on (i32.const 0))
    (global.set $rast_t1_on (i32.const 0))
    (global.set $rast_fog_on (i32.const 0)))

  ;; ---- lines and points ---------------------------------------------------
  ;; A GL width or size as whole pixels, 1..64. GL rounds a non-antialiased
  ;; width to the nearest integer and never goes below one pixel.
  (func $gl_sw_pixels (param $f f32) (result i32)
    (local $n i32)
    (local.set $n (i32.trunc_sat_f32_s (f32.add (local.get $f) (f32.const 0.5))))
    (if (i32.lt_s (local.get $n) (i32.const 1)) (then (return (i32.const 1))))
    (if (i32.gt_s (local.get $n) (i32.const 64)) (then (return (i32.const 64))))
    (local.get $n))

  ;; Screen record $dst at fraction $t of the way from screen record 0 to 1.
  ;; rhw, u*rhw and v*rhw are linear in screen space, so u and v come out
  ;; perspective-correct; depth, colour and fog are lerped as the triangle
  ;; walker lerps them.
  ;; With a projective texture Q the screen records carry homogeneous S and T
  ;; (divided by nothing), and $gl_sw_line sets unit 0's Q plane along the
  ;; line, so the span divides S*rhw by Q*rhw at every pixel.
  (func $gl_sw_line_at (param $dst i32) (param $t f32)
    (local $a i32) (local $b i32) (local $qa f32) (local $qb f32) (local $q f32)
    (local.set $a (call $gl_sw_screen_at (i32.const 0)))
    (local.set $b (call $gl_sw_screen_at (i32.const 1)))
    (local.set $qa (f32.load offset=12 (local.get $a)))
    (local.set $qb (f32.load offset=12 (local.get $b)))
    (local.set $q (f32.add (local.get $qa) (f32.mul (f32.sub (local.get $qb) (local.get $qa)) (local.get $t))))
    (f32.store offset=8 (local.get $dst) (f32.add (f32.load offset=8 (local.get $a))
      (f32.mul (f32.sub (f32.load offset=8 (local.get $b)) (f32.load offset=8 (local.get $a))) (local.get $t))))
    (f32.store offset=12 (local.get $dst) (local.get $q))
    (f32.store offset=16 (local.get $dst) (f32.div
      (f32.add (f32.mul (f32.load offset=16 (local.get $a)) (local.get $qa))
        (f32.mul (f32.sub (f32.mul (f32.load offset=16 (local.get $b)) (local.get $qb))
                          (f32.mul (f32.load offset=16 (local.get $a)) (local.get $qa))) (local.get $t)))
      (local.get $q)))
    (f32.store offset=20 (local.get $dst) (f32.div
      (f32.add (f32.mul (f32.load offset=20 (local.get $a)) (local.get $qa))
        (f32.mul (f32.sub (f32.mul (f32.load offset=20 (local.get $b)) (local.get $qb))
                          (f32.mul (f32.load offset=20 (local.get $a)) (local.get $qa))) (local.get $t)))
      (local.get $q)))
    (i32.store offset=24 (local.get $dst) (call $d3dim_color_lerp
      (i32.load offset=24 (local.get $a)) (i32.load offset=24 (local.get $b)) (local.get $t))))

  ;; Fog along a line: the plane through both ends whose gradient runs along
  ;; the line and is flat across it, so a wide line is fogged by how far
  ;; along it a pixel is.
  (func $gl_sw_fog_line
    (local $a i32) (local $b i32) (local $dx f32) (local $dy f32) (local $l2 f32) (local $df f32)
    (local.set $a (call $gl_sw_screen_at (i32.const 0)))
    (local.set $b (call $gl_sw_screen_at (i32.const 1)))
    (local.set $dx (f32.convert_i32_s (i32.sub (i32.load (local.get $b)) (i32.load (local.get $a)))))
    (local.set $dy (f32.convert_i32_s (i32.sub (i32.load offset=4 (local.get $b)) (i32.load offset=4 (local.get $a)))))
    (local.set $l2 (f32.add (f32.mul (local.get $dx) (local.get $dx)) (f32.mul (local.get $dy) (local.get $dy))))
    (local.set $df (f32.sub (f32.load offset=28 (local.get $b)) (f32.load offset=28 (local.get $a))))
    (if (f32.eq (local.get $l2) (f32.const 0))
      (then
        (global.set $rast_fog_a (f32.const 0))
        (global.set $rast_fog_b (f32.const 0)))
      (else
        (global.set $rast_fog_a (f32.div (f32.mul (local.get $df) (local.get $dx)) (local.get $l2)))
        (global.set $rast_fog_b (f32.div (f32.mul (local.get $df) (local.get $dy)) (local.get $l2)))))
    (global.set $rast_fog_c (f32.sub (f32.load offset=28 (local.get $a))
      (f32.add (f32.mul (global.get $rast_fog_a) (f32.convert_i32_s (i32.load (local.get $a))))
               (f32.mul (global.get $rast_fog_b) (f32.convert_i32_s (i32.load offset=4 (local.get $a)))))))
    (global.set $rast_fog_color (global.get $gl_sw_fog_color))
    (global.set $rast_fog_on (i32.const 1)))

  ;; The steps [$lo, $hi] of a line's major axis that can touch a target
  ;; $limit pixels long, given a start of $m0, direction $dir (+1/-1), $n
  ;; steps in all and a $pad of line width. Packed $lo | $hi << 16; a line
  ;; that never reaches the target comes back with $lo > $hi.
  (func $gl_sw_step_range (param $m0 i32) (param $dir i32) (param $n i32) (param $limit i32)
      (param $pad i32) (result i32)
    (local $lo i32) (local $hi i32)
    (if (i32.gt_s (local.get $dir) (i32.const 0))
      (then
        (local.set $lo (i32.sub (i32.sub (i32.const 0) (local.get $pad)) (local.get $m0)))
        (local.set $hi (i32.sub (i32.add (local.get $limit) (local.get $pad)) (local.get $m0))))
      (else
        (local.set $lo (i32.sub (i32.sub (local.get $m0) (local.get $limit)) (local.get $pad)))
        (local.set $hi (i32.add (local.get $m0) (local.get $pad)))))
    (if (i32.lt_s (local.get $lo) (i32.const 0)) (then (local.set $lo (i32.const 0))))
    (if (i32.gt_s (local.get $hi) (i32.sub (local.get $n) (i32.const 1)))
      (then (local.set $hi (i32.sub (local.get $n) (i32.const 1)))))
    (if (i32.gt_s (local.get $lo) (local.get $hi)) (then (return (i32.const 1))))
    (i32.or (local.get $lo) (i32.shl (local.get $hi) (i32.const 16))))

  ;; One line: two 60-byte GL vertices at $v0. Clipped against the near and
  ;; far planes parametrically, projected, and walked along its major axis
  ;; with the last pixel left off -- GL's diamond-exit rule in the form that
  ;; matters, so a strip the encoder expanded into pairs does not draw each
  ;; shared vertex twice (which a blended strip would show). An x-major line
  ;; goes out as one span per run of pixels on a row, widened by repeating
  ;; the run on neighbouring rows; a y-major one as one span per row,
  ;; widened sideways.
  ;; After a line or point: no fog plane, no unit 0 Q plane, no unit 1 planes.
  (func $gl_sw_prim_done
    (global.set $gl_sw_lod_on (i32.const 0))
    (global.set $gl_sw_lod_line_on (i32.const 0))
    (global.set $rast_gl_stipple (i32.const 0))
    (global.set $rast_fog_on (i32.const 0))
    (global.set $rast_t0_q_on (i32.const 0))
    (global.set $rast_t1_on (i32.const 0)))

  (func $gl_sw_line (param $mvp i32) (param $vp i32) (param $v0 i32)
    (local $a i32) (local $b i32) (local $far i32) (local $da f32) (local $db f32)
    (local $xa i32) (local $ya i32) (local $dx i32) (local $dy i32) (local $n i32)
    (local $sx i32) (local $sy i32) (local $w i32) (local $off i32) (local $range i32)
    (local $i i32) (local $hi i32) (local $minor i32) (local $row i32) (local $run i32)
    (local $j i32) (local $c0 i32) (local $c1 i32) (local $p i32) (local $q i32)
    (local $xmajor i32) (local $col i32)
    (drop (call $gl_sw_xform_vertex (local.get $mvp) (local.get $v0) (i32.const 0)))
    (drop (call $gl_sw_xform_vertex (local.get $mvp)
      (i32.add (local.get $v0) (global.get $gl_sw_vertex_stride)) (i32.const 1)))
    ;; GL_FLAT: a line's provoking vertex is its second.
    (if (i32.eq (global.get $gl_shade_model) (i32.const 0x1D00))
      (then (call $memcpy (i32.add (call $gl_sw_clip_at (i32.const 0)) (i32.const 84))
        (i32.add (call $gl_sw_clip_at (i32.const 1)) (i32.const 84)) (i32.const 20))
        (call $memcpy (i32.add (call $gl_sw_clip_at (i32.const 0)) (i32.const 24))
        (i32.add (call $gl_sw_clip_at (i32.const 1)) (i32.const 24)) (i32.const 16))))
    (local.set $a (call $gl_sw_clip_at (i32.const 0)))
    (local.set $b (call $gl_sw_clip_at (i32.const 1)))
    (loop $plane
      (local.set $da (call $gl_sw_plane_d (local.get $a) (local.get $far)))
      (local.set $db (call $gl_sw_plane_d (local.get $b) (local.get $far)))
      (if (i32.and (f32.lt (local.get $da) (f32.const 0)) (f32.lt (local.get $db) (f32.const 0)))
        (then
          (global.set $gl_sw_clipped (i32.add (global.get $gl_sw_clipped) (i32.const 1)))
          (return)))
      (if (f32.lt (local.get $da) (f32.const 0))
        (then
          (call $gl_sw_clip_intersection (call $gl_sw_poly_at (i32.const 0)) (local.get $a) (local.get $b)
            (local.get $da) (local.get $db))
          (local.set $a (call $gl_sw_poly_at (i32.const 0)))))
      (if (f32.lt (local.get $db) (f32.const 0))
        (then
          (call $gl_sw_clip_intersection (call $gl_sw_poly_at (i32.const 1)) (local.get $b) (local.get $a)
            (local.get $db) (local.get $da))
          (local.set $b (call $gl_sw_poly_at (i32.const 1)))))
      (local.set $far (i32.add (local.get $far) (i32.const 1)))
      ;; Retain historical near/far clipping; then visit six user planes.
      (if (i32.and (i32.eq (local.get $far) (i32.const 2)) (i32.eqz (global.get $gl_sf_active)))
        (then (local.set $far (i32.const 6))))
      (br_if $plane (i32.lt_u (local.get $far) (i32.const 12))))
    (call $gl_period_line_clipped (local.get $vp) (local.get $a) (local.get $b)))
  (func $gl_period_line_clipped (param $vp i32) (param $a i32) (param $b i32)
    (local $far i32) (local $da f32) (local $db f32)
    (local $xa i32) (local $ya i32) (local $dx i32) (local $dy i32) (local $n i32)
    (local $sx i32) (local $sy i32) (local $w i32) (local $off i32) (local $range i32)
    (local $i i32) (local $hi i32) (local $minor i32) (local $row i32) (local $run i32)
    (local $j i32) (local $c0 i32) (local $c1 i32) (local $p i32) (local $q i32)
    (local $xmajor i32) (local $col i32)
    (if (global.get $gl_sf_active) (then
      (call $gl_sf_line (local.get $vp) (local.get $a) (local.get $b)) (return)))
    (if (i32.eqz (i32.and
          (call $gl_sw_emit_vertex (local.get $a) (local.get $vp) (i32.const 0))
          (call $gl_sw_emit_vertex (local.get $b) (local.get $vp) (i32.const 1))))
      (then
        (global.set $gl_sw_clipped (i32.add (global.get $gl_sw_clipped) (i32.const 1)))
        (return)))
    ;; Horizontal diamond column: x=0.5 belongs to column 0, not 1.
    ;; Integer endpoints retain the existing independently frozen line frames.
    (i32.store (call $gl_sw_screen_at (i32.const 0))
      (i32.trunc_sat_f32_s (f32.floor (call $gl_sw_window (local.get $a) (local.get $vp) (i32.const 0)))))
    (i32.store (call $gl_sw_screen_at (i32.const 1))
      (i32.trunc_sat_f32_s (f32.floor (call $gl_sw_window (local.get $b) (local.get $vp) (i32.const 0)))))
    (call $gl_stipple_line_setup)
    (if (i32.eqz (call $gl_sw_raster_state)) (then (return)))
    (if (i32.or (global.get $gl_sw_r_dx) (global.get $gl_sw_r_dy))
      (then (call $gl_sw_shift_screen (i32.const 2))))
    (global.set $gl_sw_lines (i32.add (global.get $gl_sw_lines) (i32.const 1)))
    (if (i32.and (i32.load (global.get $gl_sw_st)) (i32.const 64))
      (then (call $gl_sw_fog_line)))
    ;; Unit 0's texture Q (clip +48, after clipping) as a plane along the
    ;; line over Q*rhw: the span's per-pixel denominator. Q = 1 at both ends
    ;; is the plain perspective divide, and needs no plane.
    (if (i32.or (f32.ne (f32.load offset=48 (local.get $a)) (f32.const 1))
                (f32.ne (f32.load offset=48 (local.get $b)) (f32.const 1)))
      (then
        (call $gl_sw_line_plane (call $gl_sw_screen_at (i32.const 0)) (call $gl_sw_screen_at (i32.const 1))
          (f32.mul (f32.load offset=48 (local.get $a)) (f32.load offset=12 (call $gl_sw_screen_at (i32.const 0))))
          (f32.mul (f32.load offset=48 (local.get $b)) (f32.load offset=12 (call $gl_sw_screen_at (i32.const 1)))))
        (global.set $rast_t0_qa (global.get $rast_pa))
        (global.set $rast_t0_qb (global.get $rast_pb))
        (global.set $rast_t0_qc (global.get $rast_pc))
        (global.set $rast_t0_q_on (i32.const 1))))
    (call $gl_1d_planes (i32.const 2) (local.get $a) (local.get $b) (i32.const 0))
    (call $gl_sw_t1_line_setup (local.get $a) (local.get $b))
    (call $gl_sw_line_lod_setup (local.get $a) (local.get $b) (local.get $vp))
    (local.set $xa (i32.load (call $gl_sw_screen_at (i32.const 0))))
    (local.set $ya (i32.load offset=4 (call $gl_sw_screen_at (i32.const 0))))
    (local.set $dx (i32.sub (i32.load (call $gl_sw_screen_at (i32.const 1))) (local.get $xa)))
    (local.set $dy (i32.sub (i32.load offset=4 (call $gl_sw_screen_at (i32.const 1))) (local.get $ya)))
    (local.set $sx (select (i32.const -1) (i32.const 1) (i32.lt_s (local.get $dx) (i32.const 0))))
    (local.set $sy (select (i32.const -1) (i32.const 1) (i32.lt_s (local.get $dy) (i32.const 0))))
    (local.set $xmajor (i32.ge_s (i32.mul (local.get $dx) (local.get $sx))
                                 (i32.mul (local.get $dy) (local.get $sy))))
    (local.set $n (select (i32.mul (local.get $dx) (local.get $sx))
                          (i32.mul (local.get $dy) (local.get $sy)) (local.get $xmajor)))
    ;; Zero length: the diamond-exit rule leaves it with no pixels at all.
    (if (i32.eqz (local.get $n)) (then (call $gl_sw_prim_done) (return)))
    (global.set $rast_gl_stipple (select (i32.const 2) (i32.const 0)
      (i32.ne (i32.and (i32.load (global.get $gl_sw_st)) (i32.const 0x800000)) (i32.const 0))))
    (local.set $w (call $gl_sw_pixels (global.get $gl_sw_line_width)))
    (local.set $off (i32.shr_s (i32.sub (local.get $w) (i32.const 1)) (i32.const 1)))
    (local.set $p (call $gl_sw_screen_at (i32.const 2)))
    (local.set $q (call $gl_sw_screen_at (i32.const 3)))
    (local.set $range (if (result i32) (local.get $xmajor)
      (then (call $gl_sw_step_range (local.get $xa) (local.get $sx) (local.get $n)
        (load.field DxObject width (global.get $gl_sw_r_rt)) (local.get $w)))
      (else (call $gl_sw_step_range (local.get $ya) (local.get $sy) (local.get $n)
        (load.field DxObject height (global.get $gl_sw_r_rt)) (local.get $w)))))
    (local.set $i (i32.and (local.get $range) (i32.const 0xFFFF)))
    (local.set $hi (i32.shr_u (local.get $range) (i32.const 16)))
    (if (i32.gt_s (local.get $i) (local.get $hi))
      (then (call $gl_sw_prim_done) (return)))
    (if (local.get $xmajor)
      (then
        ;; Runs: step $run is where the current row's run started.
        (local.set $run (local.get $i))
        (local.set $row (i32.add (local.get $ya) (call $gl_sw_coord (f32.div
          (f32.convert_i32_s (i32.mul (local.get $i) (local.get $dy)))
          (f32.convert_i32_s (local.get $n))))))
        (loop $step
          (local.set $i (i32.add (local.get $i) (i32.const 1)))
          (if (i32.le_s (local.get $i) (local.get $hi))
            (then (local.set $minor (i32.add (local.get $ya) (call $gl_sw_coord (f32.div
              (f32.convert_i32_s (i32.mul (local.get $i) (local.get $dy)))
              (f32.convert_i32_s (local.get $n))))))))
          (if (i32.or (i32.gt_s (local.get $i) (local.get $hi))
                      (i32.ne (local.get $minor) (local.get $row)))
            (then
              ;; Steps $run .. $i-1 are on $row: columns from the lower of
              ;; the two ends to one past the higher.
              (local.set $c0 (i32.add (local.get $xa) (i32.mul (local.get $run) (local.get $sx))))
              (local.set $c1 (i32.add (local.get $xa)
                (i32.mul (i32.sub (local.get $i) (i32.const 1)) (local.get $sx))))
              (if (i32.gt_s (local.get $c0) (local.get $c1))
                (then (local.set $j (local.get $c0)) (local.set $c0 (local.get $c1)) (local.set $c1 (local.get $j))))
              (local.set $c1 (i32.add (local.get $c1) (i32.const 1)))
              (call $gl_sw_line_at (local.get $p) (f32.div
                (f32.convert_i32_s (i32.sub (local.get $c0) (local.get $xa))) (f32.convert_i32_s (local.get $dx))))
              (call $gl_sw_line_at (local.get $q) (f32.div
                (f32.convert_i32_s (i32.sub (local.get $c1) (local.get $xa))) (f32.convert_i32_s (local.get $dx))))
              (local.set $j (i32.const 0))
              (loop $thick
                (call $gl_sw_span (i32.add (i32.sub (local.get $row) (local.get $off)) (local.get $j))
                  (local.get $c0) (local.get $p) (local.get $c1) (local.get $q))
                (local.set $j (i32.add (local.get $j) (i32.const 1)))
                (br_if $thick (i32.lt_s (local.get $j) (local.get $w))))
              (local.set $run (local.get $i))
              (local.set $row (local.get $minor))))
          (br_if $step (i32.le_s (local.get $i) (local.get $hi)))))
      (else
        (loop $step
          (local.set $row (i32.add (local.get $ya) (i32.mul (local.get $i) (local.get $sy))))
          (local.set $col (i32.add (local.get $xa) (call $gl_sw_coord (f32.div
            (f32.convert_i32_s (i32.mul (local.get $i) (local.get $dx)))
            (f32.convert_i32_s (local.get $n))))))
          (call $gl_sw_line_at (local.get $p) (f32.div
            (f32.convert_i32_s (local.get $i)) (f32.convert_i32_s (local.get $n))))
          (call $gl_sw_span (local.get $row)
            (i32.sub (local.get $col) (local.get $off)) (local.get $p)
            (i32.add (i32.sub (local.get $col) (local.get $off)) (local.get $w)) (local.get $p))
          (local.set $i (i32.add (local.get $i) (i32.const 1)))
          (br_if $step (i32.le_s (local.get $i) (local.get $hi))))))
    (call $gl_sw_prim_done))

  ;; One point: a square of glPointSize pixels centred on the vertex, every
  ;; pixel taking the vertex's colour, depth and texture coordinate.
  (func $gl_sw_point (param $mvp i32) (param $vp i32) (param $v0 i32)
    (local $r i32) (local $x i32) (local $y i32) (local $size i32) (local $off i32) (local $j i32) (local $plane i32)
    (if (i32.ne (call $gl_sw_xform_vertex (local.get $mvp) (local.get $v0) (i32.const 0)) (i32.const 3))
      (then
        (global.set $gl_sw_clipped (i32.add (global.get $gl_sw_clipped) (i32.const 1)))
        (return)))
    ;; Points are clipped by their center, before expanding the raster square
    ;; (GL 2.1 section 2.12). Near/far were checked by xform_vertex above.
    (local.set $plane (i32.const 2))
    (loop $planes
      (if (f32.lt (call $gl_sw_plane_d (call $gl_sw_clip_at (i32.const 0))
          (local.get $plane)) (f32.const 0)) (then
        (global.set $gl_sw_clipped (i32.add (global.get $gl_sw_clipped) (i32.const 1))) (return)))
      (local.set $plane (i32.add (local.get $plane) (i32.const 1)))
      (br_if $planes (i32.lt_u (local.get $plane) (i32.const 12))))
    (call $gl_period_point_clipped (local.get $vp) (call $gl_sw_clip_at (i32.const 0))))
  (func $gl_period_point_clipped (param $vp i32) (param $a i32)
    (local $r i32) (local $x i32) (local $y i32) (local $size i32) (local $off i32) (local $j i32) (local $plane i32) (local $bias f32) (local $rhw f32)
    (if (global.get $gl_sf_active) (then (call $gl_sf_point (local.get $vp) (local.get $a)) (return)))
    (if (i32.eqz (call $gl_sw_emit_vertex (local.get $a) (local.get $vp) (i32.const 0)))
      (then
        (global.set $gl_sw_clipped (i32.add (global.get $gl_sw_clipped) (i32.const 1)))
        (return)))
    (if (i32.eqz (call $gl_sw_raster_state)) (then (return)))
    (if (i32.or (global.get $gl_sw_r_dx) (global.get $gl_sw_r_dy))
      (then (call $gl_sw_shift_screen (i32.const 1))))
    (global.set $gl_sw_points (i32.add (global.get $gl_sw_points) (i32.const 1)))
    (local.set $r (call $gl_sw_screen_at (i32.const 0)))
    ;; A point has one texture sample: unit 0's S/Q, T/Q exactly, and unit
    ;; 1's from constant planes.
    (if (f32.ne (f32.load offset=48 (local.get $a)) (f32.const 0))
      (then
        (f32.store offset=16 (local.get $r) (f32.div (f32.load offset=16 (local.get $r))
          (f32.load offset=48 (local.get $a))))
        (f32.store offset=20 (local.get $r) (f32.div (f32.load offset=20 (local.get $r))
          (f32.load offset=48 (local.get $a))))))
    (call $gl_1d_planes (i32.const 1) (local.get $a) (i32.const 0) (i32.const 0))
    (call $gl_sw_t1_line_setup (local.get $a) (i32.const 0))
    (if (i32.and (i32.load (global.get $gl_sw_st)) (i32.const 64))
      (then
        (global.set $rast_fog_a (f32.const 0))
        (global.set $rast_fog_b (f32.const 0))
        (global.set $rast_fog_c (f32.load offset=28 (local.get $r)))
        (global.set $rast_fog_color (global.get $gl_sw_fog_color))
        (global.set $rast_fog_on (i32.const 1))))
    (local.set $size (call $gl_sw_pixels (global.get $gl_sw_point_size)))
    ;; Aliased point coverage uses its unrounded window position, not the
    ;; line/polygon screen record. Odd widths center at floor(window)+1/2;
    ;; even widths center at floor(window+1/2) (GL 2.1 section 3.3.1).
    (local.set $bias (select (f32.const 0) (f32.const 0.5)
      (i32.and (local.get $size) (i32.const 1))))
    (local.set $off (i32.shr_u (local.get $size) (i32.const 1)))
    (local.set $rhw (f32.div (f32.const 1) (f32.load offset=12 (local.get $a))))
    (local.set $x (i32.sub (i32.trunc_sat_f32_s (f32.floor (f32.add
      (f32.add (f32.convert_i32_s (i32.load (local.get $vp)))
        (f32.mul (f32.mul (f32.add (f32.mul (f32.load (local.get $a)) (local.get $rhw))
          (f32.const 1)) (f32.const 0.5))
          (f32.convert_i32_s (i32.load offset=8 (local.get $vp)))))
      (local.get $bias)))) (local.get $off)))
    (local.set $y (i32.sub (i32.trunc_sat_f32_s (f32.floor (f32.add
      (f32.add (f32.convert_i32_s (i32.load offset=4 (local.get $vp)))
        (f32.mul (f32.mul (f32.add (f32.mul (f32.load offset=4 (local.get $a)) (local.get $rhw))
          (f32.const 1)) (f32.const 0.5))
          (f32.convert_i32_s (i32.load offset=12 (local.get $vp)))))
      (local.get $bias)))) (local.get $off)))
    ;; Convert the complete bottom-up square before applying the scissor view.
    (if (global.get $gl_sw_flip_y) (then
      (local.set $y (i32.sub (load.field DxObject height (global.get $gl_sw_rt))
        (i32.add (local.get $y) (local.get $size))))))
    (local.set $x (i32.sub (local.get $x) (global.get $gl_sw_r_dx)))
    (local.set $y (i32.sub (local.get $y) (global.get $gl_sw_r_dy)))
    (loop $rows
      (call $gl_sw_span (i32.add (local.get $y) (local.get $j))
        (local.get $x) (local.get $r) (i32.add (local.get $x) (local.get $size)) (local.get $r))
      (local.set $j (i32.add (local.get $j) (i32.const 1)))
      (br_if $rows (i32.lt_s (local.get $j) (local.get $size))))
    (call $gl_sw_prim_done))

  ;; Called from $gl_packed_finish once a packed draw record is complete.
  ;; That is the one funnel every immediate-mode and vertex-array path goes
  ;; through, and by the time it runs the topology has already been expanded
  ;; down to points, lines and triangles.
  (func $gl_sw_consume (param $start i32) (param $vertices i32)
    (local $back i32) (local $mode i32)
    (if (i32.eqz (global.get $gl_sw_enabled)) (then
      (if (global.get $gl_submission_limit) (then (call $gl_submission_note (i32.const 17) (i32.const 0))))
      (return)))
    (if (i32.eqz (call $gl_sw_target)) (then
      (if (global.get $gl_submission_limit) (then (call $gl_submission_note (i32.const 18) (i32.const 0))))
      (return)))
    (local.set $back (global.get $gl_sw_rt))
    (global.set $glg_sw_back (local.get $back))
    (local.set $mode (call $gl_color_selection (i32.const 0)))
    (global.set $gl_sw_color_off (i32.eqz (local.get $mode)))
    (global.set $gl_sw_second (select (global.get $gl_sw_front) (i32.const 0)
      (call $gl_color_both (local.get $mode))))
    (if (i32.and (call $gl_color_front (local.get $mode)) (i32.ne (global.get $gl_sw_front) (i32.const 0)))
      (then (global.set $gl_sw_rt (global.get $gl_sw_front))))
    (call $gl_sw_consume_selected (local.get $start) (local.get $vertices))
    (call $glg_draw_end)
    (global.set $gl_sw_rt (local.get $back))
    (global.set $gl_sw_second (i32.const 0))
    (global.set $gl_sw_color_off (i32.const 0)))

  (func $gl_sw_consume_selected (param $start i32) (param $vertices i32)
    (local $mode i32) (local $step i32)
    (if (global.get $gl_submission_limit) (then
      (call $gl_submission_note (i32.const 16) (local.get $vertices))))
    (if (i32.eqz (global.get $gl_sw_enabled)) (then (return)))
    (if (i32.eq (i32.and (i32.load offset=8 (local.get $start)) (i32.const 0x84FDFFFF)) (i32.const 0x50000)) (then
      (if (i32.eqz (call $gl_stencil_ensure)) (then (return)))
      (if (call $gl_sw_worker_try (local.get $start) (local.get $vertices)) (then (return)))
      (call $glg_cpu_write (i32.const 14))
      (call $gl_pixels_stencil_draw (local.get $start) (local.get $vertices)) (return)))
    (call $gl_1d_capture)
    (call $gl_2d_capture)
    (call $gl_texture_capture)
    (global.set $gl_sw_object_draw (if (result i32) (call $gl_list_context)
      (then (i32.add (call $gl_list_context) (i32.const 384))) (else (i32.const 0))))
    ;; The encoder has already expanded strips, loops and fans: mode 0 is
    ;; single points, 1 separate lines, 4 separate triangles.
    (local.set $mode (i32.and (i32.load offset=8 (local.get $start)) (i32.const 0x84FDFFFF)))
    (if (i32.eq (local.get $mode) (i32.const 0x10000)) (then
      ;; Bitmap records already contain captured raster attributes. Queue the
      ;; record with draw-time fragment state, without primitive transformation.
      (if (i32.eqz (call $gl_stencil_prepare)) (then (return)))
      (if (call $gl_sw_worker_try (local.get $start) (local.get $vertices)) (then (return)))
      (call $glg_cpu_write (i32.const 13))
      (call $gl_bitmap_sw_draw (local.get $start) (local.get $vertices)) (return)))
    (local.set $step (if (result i32) (i32.eqz (local.get $mode))
      (then (i32.const 1))
      (else (if (result i32) (i32.eq (local.get $mode) (i32.const 1))
        (then (i32.const 2))
        (else (if (result i32) (i32.eq (local.get $mode) (i32.const 4))
          (then (i32.const 3))
          (else (i32.const 0))))))))
    (if (i32.eq (local.get $mode) (i32.const 9)) (then (local.set $step (local.get $vertices))))
    (if (i32.eqz (local.get $step)) (then (return)))
    (if (i32.lt_u (local.get $vertices) (local.get $step)) (then (return)))
    ;; State we know we failed to track produces a confident wrong picture;
    ;; refusing is the same contract $gl_dfx1_transform holds to.
    (if (call $gl_mtx_export_untrusted) (then
      (if (global.get $gl_submission_limit) (then (call $gl_submission_note (i32.const 19) (i32.const 0))))
      (return)))
    (if (i32.eqz (call $gl_sw_target)) (then
      (if (global.get $gl_submission_limit) (then (call $gl_submission_note (i32.const 20) (i32.const 0))))
      (return)))
    (if (i32.eqz (call $gl_stencil_prepare)) (then
      (if (global.get $gl_submission_limit) (then (call $gl_submission_note (i32.const 21) (i32.const 0))))
      (return)))
    ;; With a render Worker attached the draw is queued there; otherwise
    ;; anything already queued must land first, since this draws in place.
    (if (call $gl_sw_worker_try (local.get $start) (local.get $vertices))
      (then
        (if (global.get $gl_submission_limit) (then (call $gl_submission_note (i32.const 22) (i32.const 0))))
        (return)))
    (call $d3dim_worker_fence)
    (call $gl_sw_draw (local.get $start) (local.get $vertices) (local.get $step)))

  ;; The draw itself, from a complete packed record. Everything it reads is
  ;; either shared and fenced before the guest changes it (surfaces, texture
  ;; slots, mips) or reached through $gl_sw_st, $gl_sw_scratch and
  ;; $gl_mtx_block, which a render Worker points at its own copy.
  (func $gl_sw_draw (param $start i32) (param $vertices i32) (param $step i32)
    (local $b i32) (local $mvp i32) (local $vp i32) (local $i i32) (local $base i32)
    (local $v i32) (local $phase_cell i32)
    (call $gl_logic_begin)
    (global.set $rast_stencil_state (call $gl_stencil_state))
    (global.set $rast_color_mask (call $gl_color_mask_bits (global.get $gl_sw_rt)))
    (if (global.get $rast_stencil_state) (then
      (if (i32.eqz (i32.load (global.get $rast_stencil_state)))
        (then (global.set $rast_stencil_state (i32.const 0))))))
    (call $glg_draw_begin)
    (local.set $b (call $gl_mtx_block))
    (local.set $mvp (global.get $gl_sw_scratch))
    ;; Stacks BY NAME -- 0 modelview, 1 projection -- and not "the current
    ;; matrix", which is correct only for as long as an app happens to leave
    ;; GL_MODELVIEW selected.
    (call $gl_sw_mvp (local.get $mvp)
      (call $gl_mtx_stack_top (local.get $b) (i32.const 1))
      (call $gl_mtx_stack_top (local.get $b) (i32.const 0)))
    (global.set $gl_sw_mv (call $gl_mtx_stack_top (local.get $b) (i32.const 0)))
    (global.set $gl_sw_user_mask (if (result i32) (call $gl_clip_state)
      (then (i32.load offset=192 (call $gl_clip_state))) (else (i32.const 0))))
    (global.set $gl_sw_lit (i32.and
      (i32.eqz (i32.and (i32.load offset=8 (local.get $start)) (i32.const 0x20000)))
      (i32.ne (i32.and (i32.load (global.get $gl_sw_st)) (i32.const 128)) (i32.const 0))))
    (global.set $gl_sw_sphere (i32.ne (i32.or
      (call $gl_sw_sphere_components (i32.const 0))
      (call $gl_sw_sphere_components (i32.const 1))) (i32.const 0)))
    ;; The normal matrix serves lighting and the sphere map alike.
    (if (i32.or (global.get $gl_sw_lit) (global.get $gl_sw_sphere))
      (then (call $gl_sw_light_setup (local.get $b))))
    ;; Texture unit 0's matrix (stack 2). WC3 loads one every frame to
    ;; scroll and scale its sky; identity is the common case and costs nothing.
    (global.set $gl_sw_texmtx (call $gl_mtx_stack_top (local.get $b) (i32.const 2)))
    (if (call $gl_sw_mtx_is_identity (global.get $gl_sw_texmtx))
      (then (global.set $gl_sw_texmtx (i32.const 0))))
    (global.set $gl_sw_texmtx1 (call $gl_mtx_stack_top (local.get $b) (i32.const 3)))
    (if (call $gl_sw_mtx_is_identity (global.get $gl_sw_texmtx1))
      (then (global.set $gl_sw_texmtx1 (i32.const 0))))
    (local.set $vp (call $gl_mtx_export_viewport_ptr))
    ;; No glViewport yet: GL's default is the whole drawable.
    (if (i32.and
          (i32.or (i32.le_s (i32.load offset=8 (local.get $vp)) (i32.const 0))
                  (i32.le_s (i32.load offset=12 (local.get $vp)) (i32.const 0)))
          (i32.eqz (i32.load offset=168 (call $gl_list_context))))
      (then
        (local.set $vp (i32.add (global.get $gl_sw_scratch) (i32.const 0x7C0)))
        (i32.store (local.get $vp) (i32.const 0))
        (i32.store offset=4 (local.get $vp) (i32.const 0))
        (i32.store offset=8 (local.get $vp) (global.get $gl_sw_default_w))
        (i32.store offset=12 (local.get $vp) (global.get $gl_sw_default_h))))
    (local.set $phase_cell (call $gl_stipple_phase_cell))
    (if (i32.eqz (i32.and (i32.load offset=8 (local.get $start)) (i32.const 0x2000000)))
      (then (global.set $gl_line_phase (i32.const 0)))
      (else (if (local.get $phase_cell)
        (then (global.set $gl_line_phase (i32.load (local.get $phase_cell)))))))
    (global.set $gl_period_edges (select
      (i32.and (i32.shr_u (i32.load offset=8 (local.get $start)) (i32.const 28)) (i32.const 7))
      (i32.const 7) (i32.ne (i32.and (i32.load offset=8 (local.get $start)) (i32.shl (i32.const 1) (i32.const 27))) (i32.const 0))))
    (global.set $gl_sw_vertex_stride (call $gl_source_packed_stride (local.get $start)))
    (call $gl_sw_xc_begin)
    (local.set $base (i32.add (local.get $start) (i32.const 32)))
    (local.set $i (i32.const 0))
    (block $done (loop $lp
      (br_if $done (i32.gt_u (i32.add (local.get $i) (local.get $step)) (local.get $vertices)))
      (local.set $v (i32.add (local.get $base) (i32.mul (local.get $i) (global.get $gl_sw_vertex_stride))))
      (if (i32.eq (i32.load offset=4 (local.get $start)) (i32.const 0x10009))
        (then (call $gl_edge_polygon (local.get $mvp) (local.get $vp) (local.get $v) (local.get $vertices)))
        (else (if (i32.eq (local.get $step) (i32.const 3))
        (then (call $gl_sw_triangle (local.get $mvp) (local.get $vp) (local.get $v)))
        (else (if (i32.eq (local.get $step) (i32.const 2))
          (then
            (if (i32.eqz (i32.and (i32.load offset=8 (local.get $start)) (i32.const 0x1000000)))
              (then (global.set $gl_line_phase (i32.const 0))))
            (call $gl_sw_line (local.get $mvp) (local.get $vp) (local.get $v)))
          (else (call $gl_sw_point (local.get $mvp) (local.get $vp) (local.get $v))))))))
      (local.set $i (i32.add (local.get $i) (local.get $step)))
      (br $lp)))
    (if (local.get $phase_cell)
      (then (i32.store (local.get $phase_cell) (global.get $gl_line_phase))))
    (global.set $rast_stencil_state (i32.const 0))
    (global.set $rast_color_mask (i32.const -1))
    (global.set $rast_gl_logic (i32.const 0))
    (global.set $rast_gl_dither (i32.const 0)))

  ;; ---- render Worker -------------------------------------------------------
  ;; With a D3D render Worker attached (--d3d-worker, and Threads mode in the
  ;; browser) a draw is queued there instead of rasterized here, exactly as
  ;; D3DIM's are: the guest runs on while the Worker draws. The record is a
  ;; 3028-byte snapshot of everything $gl_sw_draw reads that the guest may
  ;; change before the Worker gets to it, then the packed draw record itself:
  ;;   +0    state block (+0..+63 of $gl_sw_st)
  ;;   +64   top of each matrix stack, 0..3, 64 bytes each
  ;;   +320  lights and material, block +8352..+8960
  ;;   +928  viewport and depth range, block +9008..+9032
  ;;   +952  rt, zbuf, flip_y, white, fog mode, density, start, end, colour,
  ;;         point size, line width, texgen modes, shade model, default w, h,
  ;;         scissor view, depth view, unit 1's bound name
  ;;   +1024 the sampling flags of unit 0's and unit 1's bound textures, so
  ;;         glTexParameter between draws needs no fence
  ;;   +1032 resolved border colors for both units, independent of later setters
  ;; What it does not copy is shared and fenced before the guest changes it:
  ;; surfaces (clear, swap, resize), texture slots and mips (every upload,
  ;; parameter and delete). A DIB target is never queued: GDI reads those bits
  ;; whenever it likes, with no fence to stop it.
  (global $gl_sw_in_worker (mut i32) (i32.const 0))
  ;; 0 not yet known, 1 a Worker took the last draw, 2 none took one this
  ;; frame -- don't build another snapshot until the next SwapBuffers.
  (global $gl_sw_worker_ok (mut i32) (i32.const 0))
  (global $gl_sw_snap (mut i32) (i32.const 0))
  ;; The Worker's own scissor views: it refills a view per draw, and must not
  ;; refill the one a guest-side glClear is using.
  (global $gl_sw_wk_view (mut i32) (i32.const 0))
  (global $gl_sw_wk_zview (mut i32) (i32.const 0))
  (global $gl_sw_wk_block (mut i32) (i32.const 0))
  (global $gl_sw_wk_flags0 (mut i32) (i32.const 0))
  (global $gl_sw_wk_flags1 (mut i32) (i32.const 0))
  (global $gl_sw_wk_border0 (mut i32) (i32.const 0))
  (global $gl_sw_wk_border1 (mut i32) (i32.const 0))

  ;; The sampling flags a draw uses for texture unit $unit's slot: the live
  ;; slot's on the guest thread, the queued draw's own copy in the Worker.
  (func $gl_sw_draw_flags (param $slot i32) (param $unit i32) (result i32)
    (if (global.get $gl_sw_in_worker)
      (then (return (select (global.get $gl_sw_wk_flags1) (global.get $gl_sw_wk_flags0)
        (local.get $unit)))))
    (call $gl_sw_tex_flags (local.get $slot)))

  ;; glTexSubImage2D while draws are in flight: those draws must still sample
  ;; the old texels, so rather than wait for them, convert the rectangle here
  ;; into a staging block and queue the copy into $entry behind them (0x20006,
  ;; a descriptor of staging, bytes, entry, x, y, w, h). Result 1 when queued;
  ;; 0 leaves the caller to fence and store synchronously.
  (global $gl_sw_tex_stage (mut i32) (i32.const 0))
  (func $gl_sw_worker_tex (param $entry i32) (param $x i32) (param $y i32)
      (param $w i32) (param $h i32) (param $format i32) (param $pixels i32)
      (param $opaque i32) (result i32)
    (local $bytes i32) (local $d i32) (local $g i32)
    (if (i32.eqz (global.get $gl_sw_host_pending)) (then (return (i32.const 0))))
    (if (i32.ne (global.get $gl_sw_worker_ok) (i32.const 1)) (then (return (i32.const 0))))
    (if (i32.or (i32.le_s (local.get $w) (i32.const 0)) (i32.le_s (local.get $h) (i32.const 0)))
      (then (return (i32.const 0))))
    (if (i32.gt_u (local.get $w) (i32.const 1024)) (then (return (i32.const 0))))
    (if (i32.gt_u (local.get $h) (i32.const 1024)) (then (return (i32.const 0))))
    (local.set $bytes (i32.shl (i32.mul (local.get $w) (local.get $h)) (i32.const 2)))
    ;; 1MB of texels: a 512x512 rectangle, far above any per-frame upload.
    (if (i32.gt_u (local.get $bytes) (i32.const 0x100000)) (then (return (i32.const 0))))
    (if (i32.eqz (global.get $gl_sw_tex_stage)) (then
      (local.set $g (call $gl_alloc_affine (i32.const 0x100020)))
      (if (i32.eqz (local.get $g)) (then (return (i32.const 0))))
      (global.set $gl_sw_tex_stage (call $g2w (local.get $g)))))
    ;; Staging is the rectangle alone, pitch w*4, clipped as the texture is.
    (call $gl_sw_tex_store_to
      (i32.sub (global.get $gl_sw_tex_stage)
        (i32.add (i32.mul (local.get $y) (i32.shl (local.get $w) (i32.const 2)))
                 (i32.shl (local.get $x) (i32.const 2))))
      (i32.shl (local.get $w) (i32.const 2))
      (load.field DxObject width (local.get $entry))
      (load.field DxObject height (local.get $entry))
      (local.get $x) (local.get $y) (local.get $w) (local.get $h)
      (local.get $format) (local.get $pixels) (local.get $opaque))
    (local.set $d (i32.add (global.get $gl_sw_tex_stage) (i32.const 0x100000)))
    (i32.store offset=0 (local.get $d) (global.get $gl_sw_tex_stage))
    (i32.store offset=4 (local.get $d) (local.get $bytes))
    (i32.store offset=8 (local.get $d) (local.get $entry))
    (i32.store offset=12 (local.get $d) (local.get $x))
    (i32.store offset=16 (local.get $d) (local.get $y))
    (i32.store offset=20 (local.get $d) (local.get $w))
    (i32.store offset=24 (local.get $d) (local.get $h))
    (i32.ne (call $host_gpu_gl_call (i32.const 0x20006) (local.get $d) (i32.const 0))
      (i32.const 0)))

  ;; The render Worker's half of $gl_sw_worker_tex: copy the staged rectangle
  ;; into the surface entry, clipped exactly as the conversion was.
  (func (export "gl_sw_worker_tex_copy") (param $stage i32) (param $entry i32)
      (param $x i32) (param $y i32) (param $w i32) (param $h i32)
    (local $tw i32) (local $th i32) (local $cw i32) (local $row i32) (local $pitch i32)
    (local.set $tw (load.field DxObject width (local.get $entry)))
    (local.set $th (load.field DxObject height (local.get $entry)))
    (local.set $pitch (load.field DxObject pitch (local.get $entry)))
    (if (i32.ge_u (local.get $x) (local.get $tw)) (then (return)))
    (local.set $cw (i32.sub (local.get $tw) (local.get $x)))
    (if (i32.gt_u (local.get $cw) (local.get $w)) (then (local.set $cw (local.get $w))))
    (block $done (loop $rows
      (br_if $done (i32.ge_u (local.get $row) (local.get $h)))
      (br_if $done (i32.ge_u (i32.add (local.get $y) (local.get $row)) (local.get $th)))
      (memory.copy
        (i32.add (load.field DxObject misc1 (local.get $entry))
          (i32.add (i32.mul (i32.add (local.get $y) (local.get $row)) (local.get $pitch))
                   (i32.shl (local.get $x) (i32.const 2))))
        (i32.add (local.get $stage)
          (i32.mul (local.get $row) (i32.shl (local.get $w) (i32.const 2))))
        (i32.shl (local.get $cw) (i32.const 2)))
      (local.set $row (i32.add (local.get $row) (i32.const 1)))
      (br $rows))))

  ;; Result 1 when the render Worker took the draw.
  (func $gl_sw_worker_try (param $start i32) (param $vertices i32) (result i32)
    (local $snap i32) (local $b i32) (local $d i32) (local $g i32)
    (if (global.get $gl_sw_in_worker) (then (return (i32.const 0))))
    (if (i32.eq (global.get $gl_sw_worker_ok) (i32.const 2)) (then (return (i32.const 0))))
    ;; GPU stream (09a8gt) draws in place, in order with its ring.
    (if (global.get $glg_on) (then (return (i32.const 0))))
    (if (i32.eqz (global.get $gl_sw_snap)) (then
      (local.set $g (call $gl_alloc_affine (i32.const 3044)))
      (if (i32.eqz (local.get $g)) (then
        (global.set $gl_sw_worker_ok (i32.const 2))
        (return (i32.const 0))))
      (global.set $gl_sw_snap (call $g2w (local.get $g)))))
    (if (i32.eqz (global.get $gl_sw_wk_view)) (then
      (global.set $gl_sw_wk_view (call $gl_sw_view_entry))
      (global.set $gl_sw_wk_zview (call $gl_sw_view_entry))))
    (local.set $snap (global.get $gl_sw_snap))
    (local.set $b (call $gl_mtx_block))
    (memory.copy (local.get $snap) (global.get $gl_sw_st) (i32.const 64))
    (memory.copy (i32.add (local.get $snap) (i32.const 64))
      (call $gl_mtx_stack_top (local.get $b) (i32.const 0)) (i32.const 64))
    (memory.copy (i32.add (local.get $snap) (i32.const 128))
      (call $gl_mtx_stack_top (local.get $b) (i32.const 1)) (i32.const 64))
    (memory.copy (i32.add (local.get $snap) (i32.const 192))
      (call $gl_mtx_stack_top (local.get $b) (i32.const 2)) (i32.const 64))
    (memory.copy (i32.add (local.get $snap) (i32.const 256))
      (call $gl_mtx_stack_top (local.get $b) (i32.const 3)) (i32.const 64))
    (memory.copy (i32.add (local.get $snap) (i32.const 320))
      (i32.add (local.get $b) (i32.const 8352)) (i32.const 608))
    (memory.copy (i32.add (local.get $snap) (i32.const 928))
      (i32.add (local.get $b) (i32.const 9008)) (i32.const 24))
    (i32.store offset=952 (local.get $snap) (global.get $gl_sw_rt))
    (i32.store offset=956 (local.get $snap) (global.get $gl_sw_zbuf))
    (i32.store offset=960 (local.get $snap) (global.get $gl_sw_flip_y))
    (i32.store offset=964 (local.get $snap) (global.get $gl_sw_white))
    (i32.store offset=968 (local.get $snap) (global.get $gl_sw_fog_mode))
    (f32.store offset=972 (local.get $snap) (global.get $gl_sw_fog_density))
    (f32.store offset=976 (local.get $snap) (global.get $gl_sw_fog_start))
    (f32.store offset=980 (local.get $snap) (global.get $gl_sw_fog_end))
    (i32.store offset=984 (local.get $snap) (global.get $gl_sw_fog_color))
    (f32.store offset=988 (local.get $snap) (global.get $gl_sw_point_size))
    (f32.store offset=992 (local.get $snap) (global.get $gl_sw_line_width))
    (i32.store offset=996 (local.get $snap) (global.get $gl_sw_texgen_modes))
    (i32.store offset=1000 (local.get $snap) (global.get $gl_shade_model))
    (i32.store offset=1004 (local.get $snap) (global.get $gl_sw_default_w))
    (i32.store offset=1008 (local.get $snap) (global.get $gl_sw_default_h))
    (i32.store offset=1012 (local.get $snap) (global.get $gl_sw_wk_view))
    (i32.store offset=1016 (local.get $snap) (global.get $gl_sw_wk_zview))
    (i32.store offset=1020 (local.get $snap) (global.get $gl_sw_other_bound))
    (local.set $g (call $gl_sw_bound_slot (i32.const 0)))
    (i32.store offset=1024 (local.get $snap)
      (if (result i32) (local.get $g) (then (call $gl_sw_tex_flags (local.get $g))) (else (i32.const 0))))
    (i32.store offset=1032 (local.get $snap)
      (call $gl_sw_border_color (local.get $g) (i32.load offset=1024 (local.get $snap))))
    (local.set $g (call $gl_sw_bound_slot (i32.const 1)))
    (i32.store offset=1028 (local.get $snap)
      (if (result i32) (local.get $g) (then (call $gl_sw_tex_flags (local.get $g))) (else (i32.const 0))))
    (i32.store offset=1036 (local.get $snap)
      (call $gl_sw_border_color (local.get $g) (i32.load offset=1028 (local.get $snap))))
    ;; +1040 stencil state, then drawable attachment pointer and dimensions.
    (local.set $g (call $gl_stencil_state))
    (memory.fill (i32.add (local.get $snap) (i32.const 1040)) (i32.const 0) (i32.const 36))
    (if (local.get $g) (then
      (memory.copy (i32.add (local.get $snap) (i32.const 1040)) (local.get $g) (i32.const 36))))
    (i32.store offset=1076 (local.get $snap) (global.get $gl_stencil_pixels))
    (i32.store offset=1080 (local.get $snap) (global.get $gl_stencil_pitch))
    (i32.store offset=1084 (local.get $snap) (global.get $gl_stencil_height))
    (i32.store offset=1088 (local.get $snap) (select (i32.const 0) (call $gl_color_mask) (global.get $gl_sw_color_off)))
    (i32.store offset=1092 (local.get $snap) (global.get $gl_sw_second))
    (memory.copy (i32.add (local.get $snap) (i32.const 1096))
      (i32.add (local.get $b) (i32.const 10832)) (i32.const 384))
    (if (global.get $gl_texture_draw)
      (then (memory.copy (i32.add (local.get $snap) (i32.const 1480)) (global.get $gl_texture_draw) (i32.const 48)))
      (else (memory.fill (i32.add (local.get $snap) (i32.const 1480)) (i32.const 0) (i32.const 48))))
    (memory.fill (i32.add (local.get $snap) (i32.const 1528)) (i32.const 0) (i32.const 200))
    (if (call $gl_clip_state) (then
      (memory.copy (i32.add (local.get $snap) (i32.const 1528)) (call $gl_clip_state) (i32.const 200))))
    ;; 0x20005's descriptor: snapshot, its length, packed record, its length.
    (memory.fill (i32.add (local.get $snap) (i32.const 1728)) (i32.const 0) (i32.const 112))
    (if (global.get $gl_1d_draw) (then
      (memory.copy (i32.add (local.get $snap) (i32.const 1728)) (global.get $gl_1d_draw) (i32.const 112))))
    (memory.fill (i32.add (local.get $snap) (i32.const 1840)) (i32.const 0) (i32.const 720))
    (if (global.get $gl_2d_draw_slots) (then
      (memory.copy (i32.add (local.get $snap) (i32.const 1840)) (global.get $gl_2d_draw_slots) (i32.const 720))))
    (memory.copy (i32.add (local.get $snap) (i32.const 2560))
      (i32.add (global.get $gl_sw_st) (i32.const 1792)) (i32.const 136))
    (i32.store offset=2696 (local.get $snap) (call $gl_stipple_phase_cell))
    (i32.store offset=2700 (local.get $snap) (i32.load offset=4104 (global.get $gl_sw_st)))
    (memory.copy (i32.add (local.get $snap) (i32.const 2704))
      (i32.add (global.get $gl_sw_st) (i32.const 4108)) (i32.const 16))
    (memory.copy (i32.add (local.get $snap) (i32.const 2720))
      (i32.add (global.get $gl_sw_st) (i32.const 4124)) (i32.const 12))
    ;; Both public unit records are draw-owned, including object planes/modes.
    (memory.fill (i32.add (local.get $snap) (i32.const 2732)) (i32.const 0) (i32.const 296))
    (if (global.get $gl_sw_object_draw) (then
      (memory.copy (i32.add (local.get $snap) (i32.const 2732))
        (global.get $gl_sw_object_draw) (i32.const 296))))
    (local.set $d (i32.add (local.get $snap) (i32.const 3028)))
    (i32.store offset=0 (local.get $d) (local.get $snap))
    (i32.store offset=4 (local.get $d) (i32.const 3028))
    (i32.store offset=8 (local.get $d) (local.get $start))
    (i32.store offset=12 (local.get $d)
      (i32.add (i32.mul (local.get $vertices) (call $gl_source_packed_stride (local.get $start))) (i32.const 32)))
    (if (i32.eqz (call $host_gpu_gl_call (i32.const 0x20005) (local.get $d) (i32.const 0)))
      (then
        (global.set $gl_sw_worker_ok (i32.const 2))
        (return (i32.const 0))))
    (global.set $gl_sw_worker_ok (i32.const 1))
    (global.set $gl_sw_host_pending (i32.const 1))
    ;; A DIB is directly visible to guest memory and GDI immediately after
    ;; this draw returns. Keep its historical synchronous visibility while
    ;; moving the raster loop onto the common renderer owner.
    (if (global.get $gl_sw_bitmap) (then (call $d3dim_worker_fence)))
    (i32.const 1))

  ;; The render Worker's half: install a snapshot $gl_sw_worker_try took and
  ;; draw the packed record at $rec. Both are wasm addresses in memory this
  ;; instance owns. The first call gives the instance private scratch, state
  ;; and matrix block; the regions those normally live in are the guest's.
  ;; Result 0 only if that private memory could not be had.
  (func (export "gl_sw_worker_draw") (param $snap i32) (param $rec i32) (result i32)
    (local $blk i32) (local $g i32) (local $mode i32) (local $step i32) (local $n i32)
    (if (i32.eqz (global.get $gl_sw_wk_block)) (then
      (local.set $g (call $gl_alloc_affine (i32.const 0x1800)))
      (if (i32.eqz (local.get $g)) (then (return (i32.const 0))))
      (global.set $gl_sw_scratch (call $g2w (local.get $g)))
      (local.set $g (call $gl_alloc_affine (i32.const 0x1100)))
      (if (i32.eqz (local.get $g)) (then (return (i32.const 0))))
      (global.set $gl_sw_st (call $g2w (local.get $g)))
      (local.set $g (call $gl_alloc_affine (i32.const 11216)))
      (if (i32.eqz (local.get $g)) (then (return (i32.const 0))))
      (local.set $blk (call $g2w (local.get $g)))
      ;; Every stack is one deep, so each top is its stack's first entry.
      (memory.fill (local.get $blk) (i32.const 0) (i32.const 11216))
      (global.set $gl_sw_wk_block (local.get $blk))
      (global.set $gl_mtx_block_override (local.get $blk))
      (global.set $gl_sw_in_worker (i32.const 1))
      (global.set $gl_sw_enabled (i32.const 1))))
    (local.set $blk (global.get $gl_sw_wk_block))
    (global.set $gl_sw_object_draw (i32.add (local.get $snap) (i32.const 2732)))
    (global.set $gl_1d_draw (i32.add (local.get $snap) (i32.const 1728)))
    (global.set $gl_2d_draw_slots (select (i32.add (local.get $snap) (i32.const 1840)) (i32.const 0)
      (i32.ne (i32.load offset=1480 (local.get $snap)) (i32.const 0))))
    (global.set $gl_clip_override (i32.add (local.get $snap) (i32.const 1528)))
    (memory.copy (global.get $gl_sw_st) (local.get $snap) (i32.const 64))
    (memory.copy (i32.add (global.get $gl_sw_st) (i32.const 1792))
      (i32.add (local.get $snap) (i32.const 2560)) (i32.const 136))
    (memory.copy (i32.add (global.get $gl_sw_st) (i32.const 4124))
      (i32.add (local.get $snap) (i32.const 2720)) (i32.const 12))
    (global.set $gl_line_phase_target (i32.load offset=2696 (local.get $snap)))
    (i32.store offset=4104 (global.get $gl_sw_st) (i32.load offset=2700 (local.get $snap)))
    (memory.copy (i32.add (global.get $gl_sw_st) (i32.const 4108))
      (i32.add (local.get $snap) (i32.const 2704)) (i32.const 16))
    (memory.copy (call $gl_mtx_base (local.get $blk) (i32.const 0))
      (i32.add (local.get $snap) (i32.const 64)) (i32.const 64))
    (memory.copy (call $gl_mtx_base (local.get $blk) (i32.const 1))
      (i32.add (local.get $snap) (i32.const 128)) (i32.const 64))
    (memory.copy (call $gl_mtx_base (local.get $blk) (i32.const 2))
      (i32.add (local.get $snap) (i32.const 192)) (i32.const 64))
    (memory.copy (call $gl_mtx_base (local.get $blk) (i32.const 3))
      (i32.add (local.get $snap) (i32.const 256)) (i32.const 64))
    (memory.copy (i32.add (local.get $blk) (i32.const 8352))
      (i32.add (local.get $snap) (i32.const 320)) (i32.const 608))
    (memory.copy (i32.add (local.get $blk) (i32.const 9008))
      (i32.add (local.get $snap) (i32.const 928)) (i32.const 24))
    (global.set $gl_sw_rt (i32.load offset=952 (local.get $snap)))
    (global.set $gl_sw_zbuf (i32.load offset=956 (local.get $snap)))
    (global.set $gl_sw_flip_y (i32.load offset=960 (local.get $snap)))
    (global.set $gl_sw_white (i32.load offset=964 (local.get $snap)))
    (global.set $gl_sw_fog_mode (i32.load offset=968 (local.get $snap)))
    (global.set $gl_sw_fog_density (f32.load offset=972 (local.get $snap)))
    (global.set $gl_sw_fog_start (f32.load offset=976 (local.get $snap)))
    (global.set $gl_sw_fog_end (f32.load offset=980 (local.get $snap)))
    (global.set $gl_sw_fog_color (i32.load offset=984 (local.get $snap)))
    (global.set $gl_sw_point_size (f32.load offset=988 (local.get $snap)))
    (global.set $gl_sw_line_width (f32.load offset=992 (local.get $snap)))
    (global.set $gl_sw_texgen_modes (i32.load offset=996 (local.get $snap)))
    (global.set $gl_shade_model (i32.load offset=1000 (local.get $snap)))
    (global.set $gl_sw_default_w (i32.load offset=1004 (local.get $snap)))
    (global.set $gl_sw_default_h (i32.load offset=1008 (local.get $snap)))
    (global.set $gl_sw_sc_view (i32.load offset=1012 (local.get $snap)))
    (global.set $gl_sw_sc_zview (i32.load offset=1016 (local.get $snap)))
    (global.set $gl_sw_other_bound (i32.load offset=1020 (local.get $snap)))
    (global.set $gl_sw_wk_flags0 (i32.load offset=1024 (local.get $snap)))
    (global.set $gl_sw_wk_flags1 (i32.load offset=1028 (local.get $snap)))
    (global.set $gl_sw_wk_border0 (i32.load offset=1032 (local.get $snap)))
    (global.set $gl_sw_wk_border1 (i32.load offset=1036 (local.get $snap)))
    (local.set $mode (i32.and (i32.load offset=8 (local.get $rec)) (i32.const 0x84FDFFFF)))
    (local.set $step (select (i32.const 1)
      (select (i32.const 2) (i32.const 3) (i32.eq (local.get $mode) (i32.const 1)))
      (i32.eqz (local.get $mode))))
    (local.set $n (i32.div_u (i32.load offset=20 (local.get $rec)) (call $gl_source_packed_stride (local.get $rec))))
    (if (i32.eq (local.get $mode) (i32.const 9)) (then (local.set $step (local.get $n))))
    (global.set $gl_stencil_worker_state (i32.add (local.get $snap) (i32.const 1040)))
    (global.set $gl_stencil_pixels (i32.load offset=1076 (local.get $snap)))
    (global.set $gl_stencil_pitch (i32.load offset=1080 (local.get $snap)))
    (global.set $gl_stencil_height (i32.load offset=1084 (local.get $snap)))
    (global.set $gl_color_mask_worker (i32.load offset=1088 (local.get $snap)))
    (global.set $gl_sw_second (i32.load offset=1092 (local.get $snap)))
    (global.set $gl_texture_draw (select (i32.add (local.get $snap) (i32.const 1480)) (i32.const 0)
      (i32.ne (i32.load offset=1480 (local.get $snap)) (i32.const 0))))
    (memory.copy (i32.add (local.get $blk) (i32.const 10832))
      (i32.add (local.get $snap) (i32.const 1096)) (i32.const 384))
    (if (i32.eq (local.get $mode) (i32.const 0x10000))
      (then (call $gl_bitmap_sw_draw (local.get $rec) (local.get $n)))
      (else (if (i32.eq (local.get $mode) (i32.const 0x50000))
        (then (call $gl_pixels_stencil_draw (local.get $rec) (local.get $n)))
        (else (call $gl_sw_draw (local.get $rec) (local.get $n) (local.get $step))))))
    (global.set $gl_sw_second (i32.const 0))
    (i32.const 1))

  ;; ---- exports --------------------------------------------------------------
  (func $gl_sw_export_set_enabled (export "gl_sw_set_enabled") (param $on i32)
    (call $d3dim_worker_fence)
    (if (i32.and (i32.ne (local.get $on) (i32.const 0)) (i32.eqz (global.get $gl_sw_enabled)))
      (then (call $gl_sw_state_defaults)))
    (global.set $gl_sw_enabled (i32.ne (local.get $on) (i32.const 0))))
  (func $gl_sw_export_enabled (export "gl_sw_enabled") (result i32)
    (global.get $gl_sw_enabled))
  (func $gl_sw_export_triangles (export "gl_sw_triangles") (result i32)
    (global.get $gl_sw_triangles))
  (func $gl_sw_export_lines (export "gl_sw_lines") (result i32)
    (global.get $gl_sw_lines))
  (func $gl_sw_export_points (export "gl_sw_points") (result i32)
    (global.get $gl_sw_points))
  (func $gl_sw_export_clipped (export "gl_sw_clipped") (result i32)
    (global.get $gl_sw_clipped))
  (func $gl_sw_export_culled (export "gl_sw_culled") (result i32)
    (global.get $gl_sw_culled))
  (func $gl_sw_export_tex_uploads (export "gl_sw_tex_uploads") (result i32)
    (global.get $gl_sw_tex_uploads))
  (func $gl_sw_export_tex_unsupported (export "gl_sw_tex_unsupported") (result i32)
    (global.get $gl_sw_tex_unsupported))
  ;; The DX slot of the presented (front) surface, or -1 before the first
  ;; draw, so a test or a capture can name it without guessing.
  ;; With a bitmap target there is no front, and this names the descriptor
  ;; over the DIB instead, so --dx-slot can still capture what GL drew.
  (func $gl_sw_export_slot (export "gl_sw_slot") (result i32)
    (local $e i32)
    (local.set $e (select (global.get $gl_sw_front) (global.get $gl_sw_rt)
      (i32.ne (global.get $gl_sw_front) (i32.const 0))))
    (if (i32.eqz (local.get $e)) (then (return (i32.const -1))))
    (i32.div_u (i32.sub (local.get $e) (global.get $DX_OBJECTS))
               (i32.const 32)))
  ;; The HBITMAP a PFD_DRAW_TO_BITMAP context is drawing into, 0 otherwise.
  (func $gl_sw_export_bitmap (export "gl_sw_bitmap") (result i32)
    (global.get $gl_sw_bitmap))
  ;; The back buffer's DxObject entry -- where draws land -- or 0 before the
  ;; first draw. The record is the one $d3d9_create_surface documents at
  ;; 09ad-handlers-d3d9: +12 w, +14 h, +16 bpp, +18 pitch, +20 DIB (WASM
  ;; address), +28 flags.
  (func $gl_sw_export_entry (export "gl_sw_entry") (result i32)
    (global.get $gl_sw_rt))
  (func $gl_sw_export_front (export "gl_sw_front") (result i32)
    (global.get $gl_sw_front))
  (func $gl_sw_export_presents (export "gl_sw_presents") (result i32)
    (global.get $gl_sw_presents))

  ;; Put the presented frame on screen: blit the front surface into $hwnd's
  ;; client area, as a GDI BitBlt of the frame would. SwapBuffers only swaps
  ;; surfaces, and nothing composites a GL window from a DirectDraw surface
  ;; -- the CLI's --png finds the surface by slot, which is why the frames
  ;; were right there and a browser window stayed black. The frame is
  ;; client-sized with (0,0) at the client origin, so a client DC is exact.
  ;; Result 1 when a frame was blitted.
  (func $gl_sw_export_present_window (export "gl_sw_present_window") (param $hwnd i32) (result i32)
    (if (i32.or (i32.eqz (global.get $gl_sw_front)) (i32.eqz (local.get $hwnd)))
      (then (return (i32.const 0))))
    ;; GPU stream (09a8gt): the executor's PRESENT is the picture.
    (if (global.get $glg_presented) (then (return (i32.const 1))))
    (call $dx_blit_entry_to_hdc (global.get $gl_sw_front)
      (i32.or (local.get $hwnd) (i32.const 0x40000)))
    (i32.const 1))
  ;; The drawable size the host last reported, (w << 16) | h, or 0 when none
  ;; has been: the target then sizes itself from the viewport instead.
  (func $gl_sw_export_drawable (export "gl_sw_drawable") (result i32)
    (if (result i32) (global.get $gl_sw_drawable_known)
      (then (i32.or (i32.shl (global.get $gl_sw_default_w) (i32.const 16))
                    (global.get $gl_sw_default_h)))
      (else (i32.const 0))))

  ;; Push $vertices 60-byte GL vertices through the REAL packed-draw funnel.
  ;; A test that called $gl_sw_consume directly would exercise a private copy
  ;; of the lowering and prove nothing about the hook; this goes through
  ;; $gl_packed_begin/$gl_packed_finish, which is where production draws
  ;; arrive.
  ;; These two take the original 15-float (60-byte) vertex and widen it with
  ;; r = 0, q = 1 for both units, the values every two-component call gives.
  (func $gl_sw_export_emit_triangles (export "gl_sw_emit_triangles")
      (param $src i32) (param $vertices i32)
    (call $gl_sw_export_emit_packed (local.get $src) (local.get $vertices) (i32.const 4)))
  ;; The same for any packed mode: 0 points, 1 lines, 4 triangles.
  (func $gl_sw_export_emit_packed (export "gl_sw_emit_packed")
      (param $src i32) (param $vertices i32) (param $mode i32)
    (local $start i32) (local $i i32) (local $d i32)
    (if (i32.eqz (local.get $vertices)) (then (return)))
    (local.set $start (call $gl_packed_begin (local.get $mode)))
    (block $done (loop $each
      (br_if $done (i32.ge_u (local.get $i) (local.get $vertices)))
      (local.set $d (i32.add (local.get $start)
        (i32.add (i32.const 32) (i32.mul (local.get $i) (i32.const 76)))))
      (call $memcpy (local.get $d)
        (i32.add (local.get $src) (i32.mul (local.get $i) (i32.const 60))) (i32.const 60))
      (f32.store offset=60 (local.get $d) (f32.const 0))
      (f32.store offset=64 (local.get $d) (f32.const 1))
      (f32.store offset=68 (local.get $d) (f32.const 0))
      (f32.store offset=72 (local.get $d) (f32.const 1))
      (local.set $i (i32.add (local.get $i) (i32.const 1)))
      (br $each)))
    (call $gl_packed_finish (local.get $start) (local.get $vertices)))
  ;; Full 19-float (76-byte) vertices, r and q included.
  (func $gl_sw_export_emit_packed19 (export "gl_sw_emit_packed19")
      (param $src i32) (param $vertices i32) (param $mode i32)
    (local $start i32)
    (if (i32.eqz (local.get $vertices)) (then (return)))
    (local.set $start (call $gl_packed_begin (local.get $mode)))
    (call $memcpy (i32.add (local.get $start) (i32.const 32))
      (local.get $src) (i32.mul (local.get $vertices) (i32.const 76)))
    (call $gl_packed_finish (local.get $start) (local.get $vertices)))

  ;; Feed one GL call to the state observer, exactly as the encoder does, so a
  ;; test can set state (glEnable, glTexImage2D...) through the real decoder.
  (func $gl_sw_export_observe (export "gl_sw_observe") (param $op i32) (param $stack i32)
    (call $gl_sw_observe (local.get $op) (local.get $stack)))

  ;; The host's word on the window a context draws into: its client size.
  (func $gl_sw_export_set_default_size (export "gl_sw_set_default_size")
    (param $w i32) (param $h i32)
    (if (i32.and (i32.and (i32.gt_s (local.get $w) (i32.const 0)) (i32.le_s (local.get $w) (i32.const 4096)))
                 (i32.and (i32.gt_s (local.get $h) (i32.const 0)) (i32.le_s (local.get $h) (i32.const 4096))))
      (then
        (global.set $gl_sw_drawable_known (i32.const 1))
        (global.set $gl_sw_default_w (local.get $w))
        (global.set $gl_sw_default_h (local.get $h)))))

  (func $gl_sw_export_reset (export "gl_sw_reset")
    (call $d3dim_worker_fence)
    (call $glg_hook_unbind)
    (global.set $glg_presented (i32.const 0))
    (block $done (loop $drawables
      (br_if $done (i32.eqz (global.get $gl_sw_drawables)))
      (call $gl_sw_delete_drawable (i32.load (global.get $gl_sw_drawables)))
      (br $drawables)))
    (call $gl_sw_drop_surface (global.get $gl_sw_front_obj))
    (call $gl_sw_drop_surface (global.get $gl_sw_rt_obj))
    (call $gl_sw_drop_surface (global.get $gl_sw_zbuf_obj))
    (call $gl_stencil_release)
    (call $gl_accum_release)
    (global.set $gl_sw_worker_ok (i32.const 0))
    (global.set $gl_sw_drawable_known (i32.const 0))
    (global.set $gl_sw_active_unit (i32.const 0))
    (global.set $gl_sw_other_bound (i32.const 0))
    (global.set $gl_sw_rt (i32.const 0))
    (global.set $gl_sw_front (i32.const 0))
    (global.set $gl_sw_flip_y (i32.const 1))
    (global.set $gl_sw_bitmap (i32.const 0))
    (global.set $gl_sw_presents (i32.const 0))
    (global.set $gl_sw_zbuf (i32.const 0))
    (global.set $gl_sw_front_obj (i32.const 0))
    (global.set $gl_sw_rt_obj (i32.const 0))
    (global.set $gl_sw_zbuf_obj (i32.const 0))
    (global.set $gl_sw_triangles (i32.const 0))
    (global.set $gl_sw_clipped (i32.const 0))
    (global.set $gl_sw_culled (i32.const 0))
    (global.set $gl_sw_clear_color (i32.const 0))
    (global.set $gl_sw_clear_depth_value (i32.const 0xFFFF))
    (call $gl_sw_state_defaults))

;; Signed per-drawable accumulation; only RETURN clamps to color range.
(global $gl_accum_pixels (mut i32) (i32.const 0))
(func $gl_accum_release
  (call $d3dim_worker_fence)
  (if (global.get $gl_accum_pixels) (then
    (call $heap_free (call $w2g (global.get $gl_accum_pixels)))))
  (global.set $gl_accum_pixels (i32.const 0)))

;; Layout is shift | (width << 8). Missing alpha reads 1 and ignores writes.
(func $gl_accum_channel (param $rt i32) (param $c i32) (result i32)
  (local $fmt i32)
  (if (i32.eq (load.field DxObject bpp (local.get $rt)) (i32.const 32)) (then
    (return (i32.or (i32.const 2048)
      (select (i32.const 24) (i32.shl (i32.sub (i32.const 2) (local.get $c)) (i32.const 3))
        (i32.eq (local.get $c) (i32.const 3)))))))
  (local.set $fmt (call $dx_surf_fmt_get (local.get $rt)))
  (if (i32.eq (local.get $fmt) (i32.const 4)) (then
    (return (i32.or (i32.const 1024)
      (select (i32.const 12) (i32.shl (i32.sub (i32.const 2) (local.get $c)) (i32.const 2))
        (i32.eq (local.get $c) (i32.const 3)))))))
  (if (i32.eq (local.get $c) (i32.const 3)) (then
    (return (select (i32.const 271) (i32.const 0) (i32.eq (local.get $fmt) (i32.const 3))))))
  (if (i32.or (i32.eq (local.get $fmt) (i32.const 2)) (i32.eq (local.get $fmt) (i32.const 3)))
    (then (return (i32.or (i32.const 1280) (i32.mul (i32.sub (i32.const 2) (local.get $c)) (i32.const 5))))))
  (if (i32.eqz (local.get $c)) (then (return (i32.const 1291))))
  (if (i32.eq (local.get $c) (i32.const 1)) (then (return (i32.const 1541))))
  (i32.const 1280))

(func $gl_accum_address (param $rt i32) (param $x i32) (param $y i32) (result i32)
  (i32.add (load.field DxObject misc1 (local.get $rt))
    (i32.add (i32.mul (local.get $y) (load.field DxObject pitch (local.get $rt)))
      (i32.mul (local.get $x) (i32.shr_u (load.field DxObject bpp (local.get $rt)) (i32.const 3))))))
(func $gl_accum_raw (param $rt i32) (param $p i32) (result i32)
  (if (result i32) (i32.eq (load.field DxObject bpp (local.get $rt)) (i32.const 32))
    (then (i32.load (local.get $p))) (else (i32.load16_u (local.get $p)))))
(func $gl_accum_read (param $rt i32) (param $raw i32) (param $c i32) (result f64)
  (local $layout i32) (local $mask i32)
  (local.set $layout (call $gl_accum_channel (local.get $rt) (local.get $c)))
  (if (i32.eqz (local.get $layout)) (then (return (f64.const 1))))
  (local.set $mask (i32.sub (i32.shl (i32.const 1) (i32.shr_u (local.get $layout) (i32.const 8))) (i32.const 1)))
  (f64.div (f64.convert_i32_u (i32.and (i32.shr_u (local.get $raw) (i32.and (local.get $layout) (i32.const 255))) (local.get $mask)))
    (f64.convert_i32_u (local.get $mask))))
(func $gl_accum_write (param $rt i32) (param $x i32) (param $y i32) (param $cell i32) (param $scale f32)
  (local $c i32) (local $mask i32) (local $layout i32) (local $bits i32)
  (local $p i32) (local $raw i32) (local $n i32) (local $value f64)
  (if (i32.eqz (local.get $rt)) (then (return)))
  (local.set $mask (call $gl_color_mask))
  (local.set $p (call $gl_accum_address (local.get $rt) (local.get $x) (local.get $y)))
  (local.set $raw (call $gl_accum_raw (local.get $rt) (local.get $p)))
  (loop $channels
    (local.set $layout (call $gl_accum_channel (local.get $rt) (local.get $c)))
    (if (i32.and (i32.ne (local.get $layout) (i32.const 0))
        (i32.ne (i32.and (local.get $mask) (i32.shl (i32.const 1) (local.get $c))) (i32.const 0))) (then
      (local.set $bits (i32.sub (i32.shl (i32.const 1) (i32.shr_u (local.get $layout) (i32.const 8))) (i32.const 1)))
      (local.set $value (f64.max (f64.const 0) (f64.min (f64.const 1)
        (f64.mul (f64.promote_f32 (f32.load (i32.add (local.get $cell) (i32.shl (local.get $c) (i32.const 2)))))
          (f64.promote_f32 (local.get $scale))))))
      (local.set $n (i32.trunc_sat_f64_u (f64.add (f64.const 0.5) (f64.mul (local.get $value) (f64.convert_i32_u (local.get $bits))))))
      (local.set $layout (i32.and (local.get $layout) (i32.const 255)))
      (local.set $raw (i32.or (i32.and (local.get $raw) (i32.xor (i32.shl (local.get $bits) (local.get $layout)) (i32.const -1)))
        (i32.shl (local.get $n) (local.get $layout))))))
    (local.set $c (i32.add (local.get $c) (i32.const 1)))
    (br_if $channels (i32.lt_u (local.get $c) (i32.const 4))))
  (if (i32.eq (load.field DxObject bpp (local.get $rt)) (i32.const 32))
    (then (i32.store (local.get $p) (local.get $raw)))
    (else (i32.store16 (local.get $p) (local.get $raw)))))

(func $gl_accum_sw (param $operation i32) (param $scale f32) (param $ctx i32) (result i32)
  (local $rt i32) (local $src i32) (local $view i32) (local $mode i32)
  (local $w i32) (local $h i32) (local $dx i32) (local $dy i32)
  (local $x i32) (local $y i32) (local $right i32) (local $top i32)
  (local $cell i32) (local $c i32) (local $raw i32) (local $p i32) (local $value f64)
  (call $d3dim_worker_fence)
  (local.set $rt (call $gl_sw_target))
  (if (i32.eqz (local.get $rt)) (then
    (call $gl_list_error (local.get $ctx) (i32.const 0x505)) (return (i32.const 0))))
  (local.set $w (load.field DxObject width (local.get $rt)))
  (local.set $h (load.field DxObject height (local.get $rt)))
  ;; Reject overflow and unbounded bitmap-sized attachments before allocation.
  (if (i64.gt_u (i64.mul (i64.extend_i32_u (local.get $w)) (i64.extend_i32_u (local.get $h))) (i64.const 16777216)) (then
    (call $gl_list_error (local.get $ctx) (i32.const 0x505)) (return (i32.const 0))))
  (if (i32.eqz (global.get $gl_accum_pixels)) (then
    (local.set $p (call $gl_list_alloc (i32.shl (i32.mul (local.get $w) (local.get $h)) (i32.const 4))))
    (if (i32.eqz (local.get $p)) (then
      (call $gl_list_error (local.get $ctx) (i32.const 0x505)) (return (i32.const 0))))
    (global.set $gl_accum_pixels (local.get $p))))
  (local.set $view (local.get $rt))
  (if (i32.and (i32.load (global.get $gl_sw_st)) (i32.const 32)) (then
    (local.set $view (call $gl_sw_scissor_view))
    (if (i32.eqz (local.get $view)) (then (return (i32.const 1))))
    (if (i32.ne (local.get $view) (local.get $rt)) (then
      (local.set $dx (global.get $gl_sw_sc_x)) (local.set $dy (global.get $gl_sw_sc_y))))))
  (local.set $right (i32.add (local.get $dx) (load.field DxObject width (local.get $view))))
  (local.set $top (i32.add (local.get $dy) (load.field DxObject height (local.get $view))))
  (local.set $mode (call $gl_color_selection (i32.const 0)))
  (if (i32.and (i32.eq (local.get $operation) (i32.const 0x102)) (i32.eqz (local.get $mode))) (then (return (i32.const 1))))
  ;; GPU stream (09a8gt): glAccum(RETURN) writes the colour buffer here.
  (if (i32.eq (local.get $operation) (i32.const 0x102)) (then
    (call $glg_cpu_write (i32.const 15))
    (call $glg_front_sync (i32.const 5))))
  (if (i32.le_u (i32.sub (local.get $operation) (i32.const 0x100)) (i32.const 1)) (then
    (local.set $src (i32.and (call $gl_sw_read_surface) (i32.const 0x3fffffff)))))
  (local.set $y (local.get $dy))
  (block $done (loop $rows
    (br_if $done (i32.ge_u (local.get $y) (local.get $top)))
    (local.set $x (local.get $dx))
    (block $rowdone (loop $pixels
      (br_if $rowdone (i32.ge_u (local.get $x) (local.get $right)))
      (local.set $cell (i32.add (global.get $gl_accum_pixels)
        (i32.shl (i32.add (i32.mul (local.get $y) (local.get $w)) (local.get $x)) (i32.const 4))))
      (if (i32.eq (local.get $operation) (i32.const 0x102))
        (then
          (if (i32.or (call $gl_color_front (local.get $mode)) (call $gl_color_both (local.get $mode))) (then
            (call $gl_accum_write (select (global.get $gl_sw_front) (local.get $rt) (i32.ne (global.get $gl_sw_front) (i32.const 0)))
              (local.get $x) (local.get $y) (local.get $cell) (local.get $scale))))
          (if (i32.or (i32.eqz (call $gl_color_front (local.get $mode))) (call $gl_color_both (local.get $mode))) (then
            (call $gl_accum_write (local.get $rt) (local.get $x) (local.get $y) (local.get $cell) (local.get $scale)))))
        (else
          (if (local.get $src) (then
            (local.set $raw (call $gl_accum_raw (local.get $src)
              (call $gl_accum_address (local.get $src) (local.get $x) (local.get $y))))))
          (local.set $c (i32.const 0))
          (loop $channels
            (local.set $p (i32.add (local.get $cell) (i32.shl (local.get $c) (i32.const 2))))
            (local.set $value (f64.promote_f32 (f32.load (local.get $p))))
            (if (local.get $src) (then
              (local.set $value (f64.add
                (select (local.get $value) (f64.const 0) (i32.eq (local.get $operation) (i32.const 0x100)))
                (f64.mul (call $gl_accum_read (local.get $src) (local.get $raw) (local.get $c))
                  (f64.promote_f32 (local.get $scale)))))))
            (if (i32.eq (local.get $operation) (i32.const 0x103)) (then
              (local.set $value (f64.mul (local.get $value) (f64.promote_f32 (local.get $scale))))))
            (if (i32.eq (local.get $operation) (i32.const 0x104)) (then
              (local.set $value (f64.add (local.get $value) (f64.promote_f32 (local.get $scale))))))
            (if (i32.eq (local.get $operation) (i32.const -1)) (then
              (local.set $value (f64.promote_f32 (f32.load
                (i32.add (local.get $ctx) (i32.add (i32.const 248) (i32.shl (local.get $c) (i32.const 2)))))))))
            (f32.store (local.get $p) (f32.demote_f64 (local.get $value)))
            (local.set $c (i32.add (local.get $c) (i32.const 1)))
            (br_if $channels (i32.lt_u (local.get $c) (i32.const 4))))))
      (local.set $x (i32.add (local.get $x) (i32.const 1))) (br $pixels)))
    (local.set $y (i32.add (local.get $y) (i32.const 1))) (br $rows)))
  (i32.const 1))

;; Scalar capture precedes this observer; errors therefore occur on list replay.
(func $gl_accum_intercept (param $op i32) (param $stack i32) (result i32)
  (local $ctx i32) (local $operation i32) (local $pname i32)
  (local $i i32) (local $n i32) (local $p i32) (local $bits i32) (local $v f32)
  (local.set $ctx (call $gl_list_context))
  (if (i32.eqz (local.get $ctx)) (then (return (i32.const 0))))
  (if (i32.eq (local.get $op) (i32.const 2)) (then
    (if (i32.and (i32.ne (i32.and (i32.load offset=4 (local.get $stack)) (i32.const 0x200)) (i32.const 0))
        (global.get $gl_sw_enabled)) (then
      (drop (call $gl_accum_sw (i32.const -1) (f32.const 0) (local.get $ctx)))))
    (return (i32.const 0))))
  (if (i32.or (i32.eq (local.get $op) (i32.const 143)) (i32.eq (local.get $op) (i32.const 144))) (then
    (if (i32.ge_s (global.get $gl_immediate_mode) (i32.const 0)) (then
      (call $gl_list_error (local.get $ctx) (i32.const 0x502)) (return (i32.const 1))))
    (if (i32.eq (local.get $op) (i32.const 144)) (then
      (loop $set
        (f32.store (i32.add (local.get $ctx) (i32.add (i32.const 248) (i32.shl (local.get $i) (i32.const 2))))
          (f32.max (f32.const -1) (f32.min (f32.const 1)
            (f32.load (i32.add (local.get $stack) (i32.add (i32.const 4) (i32.shl (local.get $i) (i32.const 2))))))))
        (local.set $i (i32.add (local.get $i) (i32.const 1)))
        (br_if $set (i32.lt_u (local.get $i) (i32.const 4))))
      (return (i32.const 0))))
    (local.set $operation (i32.load offset=4 (local.get $stack)))
    (if (i32.gt_u (i32.sub (local.get $operation) (i32.const 0x100)) (i32.const 4)) (then
      (call $gl_list_error (local.get $ctx) (i32.const 0x500)) (return (i32.const 1))))
    (if (global.get $gl_sw_enabled) (then
      (if (i32.eqz (call $gl_accum_sw (local.get $operation) (f32.load offset=8 (local.get $stack)) (local.get $ctx)))
        (then (return (i32.const 1))))))
    (return (i32.const 0))))
  (if (i32.eqz (i32.or (i32.eq (local.get $op) (i32.const 13)) (i32.eq (local.get $op) (i32.const 103))))
    (then (return (i32.const 0))))
  (local.set $pname (i32.load offset=4 (local.get $stack)))
  (if (i32.eqz (i32.or (i32.eq (local.get $pname) (i32.const 0xb80))
      (i32.le_u (i32.sub (local.get $pname) (i32.const 0xd58)) (i32.const 3))))
    (then (return (i32.const 0))))
  (if (i32.ge_s (global.get $gl_immediate_mode) (i32.const 0)) (then
    (call $gl_list_error (local.get $ctx) (i32.const 0x502)) (return (i32.const 1))))
  (local.set $p (i32.load offset=8 (local.get $stack)))
  (local.set $n (select (i32.const 4) (i32.const 1) (i32.eq (local.get $pname) (i32.const 0xb80))))
  (loop $query
    (local.set $v (f32.const 32))
    (if (i32.eq (local.get $n) (i32.const 4)) (then
      (local.set $v (f32.load (i32.add (local.get $ctx) (i32.add (i32.const 248) (i32.shl (local.get $i) (i32.const 2))))))))
    (local.set $bits (i32.reinterpret_f32 (local.get $v)))
    (if (i32.eq (local.get $op) (i32.const 103)) (then
      (local.set $bits (i32.const 32))
      (if (i32.eq (local.get $n) (i32.const 4)) (then
        (local.set $bits (i32.trunc_sat_f64_s (f64.nearest (f64.mul (f64.const 0.5)
          (f64.sub (f64.mul (f64.promote_f32 (local.get $v)) (f64.const 4294967295)) (f64.const 1))))))))))
    (call $gs32 (i32.add (local.get $p) (i32.shl (local.get $i) (i32.const 2))) (local.get $bits))
    (local.set $i (i32.add (local.get $i) (i32.const 1)))
    (br_if $query (i32.lt_u (local.get $i) (local.get $n))))
  (i32.const 1))

  ;; GL1.1 attenuation and spotlight factor. $direction still contains the
  ;; unnormalized eye-space vector toward the light, so its length is distance.
  (func $gl_lmf_light_factor (param $b i32) (param $index i32) (param $direction i32) (param $w f32) (result f32)
    (local $p i32) (local $distance f32) (local $len f32) (local $dot f32) (local $factor f32)
    (local.set $p (call $gl_lmf_extra (local.get $b) (local.get $index)))
    (local.set $distance (f32.sqrt (call $gl_sw_dot3 (local.get $direction) (local.get $direction))))
    (local.set $factor (f32.const 1))
    (if (f32.ne (local.get $w) (f32.const 0)) (then
      (local.set $factor (f32.div (f32.const 1) (f32.add (f32.load offset=20 (local.get $p))
        (f32.add (f32.mul (f32.load offset=24 (local.get $p)) (local.get $distance))
          (f32.mul (f32.load offset=28 (local.get $p)) (f32.mul (local.get $distance) (local.get $distance)))))))))
    (if (f32.ne (f32.load offset=16 (local.get $p)) (f32.const 180)) (then
      (local.set $len (f32.mul (local.get $distance) (f32.sqrt (call $gl_sw_dot3 (local.get $p) (local.get $p)))))
      (local.set $dot (if (result f32) (f32.gt (local.get $len) (f32.const 0))
        (then (f32.div (f32.neg (call $gl_sw_dot3 (local.get $p) (local.get $direction))) (local.get $len))) (else (f32.const 0))))
      (if (f32.lt (local.get $dot) (if (result f32) (f32.eq (f32.load offset=16 (local.get $p)) (f32.const 90))
          (then (f32.const 0)) (else (f32.demote_f64 (call $host_math_cos
            (f64.mul (f64.promote_f32 (f32.load offset=16 (local.get $p))) (f64.const 0.017453292519943295)))))))
        (then (return (f32.const 0))))
      (local.set $factor (f32.mul (local.get $factor) (f32.demote_f64 (call $host_math_pow
        (f64.promote_f32 (f32.max (f32.const 0) (local.get $dot)))
        (f64.promote_f32 (f32.load offset=12 (local.get $p)))))))))
    (local.get $factor))

  (global $gl_2d_draw_slots (mut i32) (i32.const 0))
  (global $gl_2d_draw_storage (mut i32) (i32.const 0))
  (func $gl_2d_capture
    (local $b i32) (local $slot i32) (local $unit i32) (local $object i32)
    (global.set $gl_2d_draw_slots (i32.const 0))
    (if (i32.eqz (global.get $gl_current_context)) (then (return)))
    (if (i32.eqz (global.get $gl_2d_draw_storage)) (then
      (global.set $gl_2d_draw_storage (call $gl_list_alloc (i32.const 720)))))
    (if (i32.eqz (global.get $gl_2d_draw_storage)) (then (unreachable)))
    (global.set $gl_2d_draw_slots (global.get $gl_2d_draw_storage))
    (local.set $b (call $gl_texture_block))
    (loop $units
      (local.set $object (i32.load (i32.add (local.get $b) (i32.add (i32.const 20) (i32.shl (local.get $unit) (i32.const 3))))))
      (local.set $slot (call $gl_texture_slot2d (local.get $object) (i32.const 1)))
      (memory.copy (i32.add (global.get $gl_2d_draw_slots) (i32.mul (local.get $unit) (i32.const 360))) (local.get $slot) (i32.const 360))
      (local.set $unit (i32.add (local.get $unit) (i32.const 1)))
      (br_if $units (i32.lt_u (local.get $unit) (i32.const 2)))))
  (func $gl_2d_border_record (param $dib i32) (result i32)
    (local $i i32) (local $p i32) (local $entry i32)
    (if (i32.eqz (global.get $gl_2d_draw_slots)) (then (return (i32.const 0))))
    (loop $records
      ;; i is in 0..23: each unit has twelve 24-byte records, with
      ;; 72 bytes between those record spans. Preserve the ordered loads,
      ;; including re-reading the per-instance draw base on every iteration.
      (local.set $p (i32.add (global.get $gl_2d_draw_slots)
        (i32.add (i32.add (i32.const 56) (i32.mul (local.get $i) (i32.const 24)))
          (select (i32.const 72) (i32.const 0) (i32.ge_u (local.get $i) (i32.const 12))))))
      (if (i32.and (i32.ne (i32.load (local.get $p)) (i32.const 0)) (i32.eq (i32.load offset=8 (local.get $p)) (i32.const 1))) (then
        (local.set $entry (call $dx_from_this (i32.load (local.get $p))))
        (if (i32.eq (load.field DxObject misc1 (local.get $entry)) (local.get $dib)) (then (return (local.get $p))))))
      (local.set $i (i32.add (local.get $i) (i32.const 1)))
      (br_if $records (i32.lt_u (local.get $i) (i32.const 24))))
    (i32.const 0))
  (func $gl_2d_border_tap (param $p i32) (param $x i32) (param $y i32) (param $au i32) (param $av i32) (param $color i32) (result i32)
    (local $w i32) (local $h i32) (local $entry i32)
    (local.set $w (i32.sub (i32.load offset=4 (local.get $p)) (i32.const 2)))
    (local.set $h (i32.sub (i32.load offset=20 (local.get $p)) (i32.const 2)))
    (local.set $x (call $gl_sw_border_address (local.get $x) (local.get $w) (call $gl_sw_address_enum (local.get $au))))
    (local.set $y (call $gl_sw_border_address (local.get $y) (local.get $h) (call $gl_sw_address_enum (local.get $av))))
    (if (i32.or (i32.or (i32.lt_s (local.get $x) (i32.const -1)) (i32.gt_s (local.get $x) (local.get $w)))
        (i32.or (i32.lt_s (local.get $y) (i32.const -1)) (i32.gt_s (local.get $y) (local.get $h)))) (then (return (local.get $color))))
    (local.set $entry (call $dx_from_this (i32.load (local.get $p))))
    (i32.load (i32.add (load.field DxObject misc1 (local.get $entry)) (i32.add
      (i32.mul (i32.add (local.get $y) (i32.const 1)) (load.field DxObject pitch (local.get $entry)))
      (i32.shl (i32.add (local.get $x) (i32.const 1)) (i32.const 2))))))
  (func $gl_2d_border_sample (param $p i32) (param $u f32) (param $v f32) (param $au i32) (param $av i32) (param $linear i32) (param $color i32) (result i32)
    (local $x i32) (local $y i32) (local $fx f32) (local $fy f32)
    (if (i32.eq (local.get $au) (i32.const 0x2900)) (then (local.set $u (f32.max (f32.const 0) (f32.min (f32.const 1) (local.get $u))))))
    (if (i32.eq (local.get $av) (i32.const 0x2900)) (then (local.set $v (f32.max (f32.const 0) (f32.min (f32.const 1) (local.get $v))))))
    (local.set $fx (f32.mul (local.get $u) (f32.convert_i32_u (i32.sub (i32.load offset=4 (local.get $p)) (i32.const 2)))))
    (local.set $fy (f32.mul (local.get $v) (f32.convert_i32_u (i32.sub (i32.load offset=20 (local.get $p)) (i32.const 2)))))
    (if (i32.eqz (local.get $linear)) (then
      (local.set $x (i32.trunc_sat_f32_s (f32.floor (local.get $fx))))
      (local.set $y (i32.trunc_sat_f32_s (f32.floor (local.get $fy))))
      (if (i32.eq (local.get $au) (i32.const 0x2900)) (then
        (local.set $x (select (i32.sub (i32.load offset=4 (local.get $p)) (i32.const 3)) (local.get $x) (i32.eq (local.get $x) (i32.sub (i32.load offset=4 (local.get $p)) (i32.const 2)))))))
      (if (i32.eq (local.get $av) (i32.const 0x2900)) (then
        (local.set $y (select (i32.sub (i32.load offset=20 (local.get $p)) (i32.const 3)) (local.get $y) (i32.eq (local.get $y) (i32.sub (i32.load offset=20 (local.get $p)) (i32.const 2)))))))
      (return (call $gl_2d_border_tap (local.get $p) (local.get $x) (local.get $y) (local.get $au) (local.get $av) (local.get $color)))))
    (local.set $fx (f32.sub (local.get $fx) (f32.const 0.5)))
    (local.set $fy (f32.sub (local.get $fy) (f32.const 0.5)))
    (local.set $x (i32.trunc_sat_f32_s (f32.floor (local.get $fx))))
    (local.set $y (i32.trunc_sat_f32_s (f32.floor (local.get $fy))))
    (call $d3dim_bilerp
      (call $gl_2d_border_tap (local.get $p) (local.get $x) (local.get $y) (local.get $au) (local.get $av) (local.get $color))
      (call $gl_2d_border_tap (local.get $p) (i32.add (local.get $x) (i32.const 1)) (local.get $y) (local.get $au) (local.get $av) (local.get $color))
      (call $gl_2d_border_tap (local.get $p) (local.get $x) (i32.add (local.get $y) (i32.const 1)) (local.get $au) (local.get $av) (local.get $color))
      (call $gl_2d_border_tap (local.get $p) (i32.add (local.get $x) (i32.const 1)) (i32.add (local.get $y) (i32.const 1)) (local.get $au) (local.get $av) (local.get $color))
      (f32.sub (local.get $fx) (f32.floor (local.get $fx))) (f32.sub (local.get $fy) (f32.floor (local.get $fy)))))

  (func $gl_sw_border_address (param $x i32) (param $n i32) (param $mode i32) (result i32)
    (if (i32.or (i32.eq (local.get $mode) (i32.const 0x2900)) (i32.eq (local.get $mode) (i32.const 0x812d))) (then (return (local.get $x))))
    (call $d3dim_address_texel (local.get $x) (local.get $n)
      (select (i32.const 3) (select (i32.const 2) (i32.const 1) (i32.eq (local.get $mode) (i32.const 0x8370))) (i32.eq (local.get $mode) (i32.const 0x812f)))))

;; GL framebuffer blending includes alpha. Keep the legacy D3D RGB helper
;; unchanged, including its use by texture-environment combination.
(global $gl_sw_rgba_span (mut i32) (i32.const 0))
(func $gl_sw_blend_factor (param $factor i32) (param $sc i32) (param $dc i32)
 (param $sa i32) (param $da i32) (param $alpha i32) (result i32)
 (if (i32.eq (local.get $factor) (i32.const 1)) (then (return (i32.const 0))))
 (if (i32.eq (local.get $factor) (i32.const 3)) (then (return (local.get $sc))))
 (if (i32.eq (local.get $factor) (i32.const 4)) (then (return (i32.sub (i32.const 255) (local.get $sc)))))
 (if (i32.eq (local.get $factor) (i32.const 5)) (then (return (local.get $sa))))
 (if (i32.eq (local.get $factor) (i32.const 6)) (then (return (i32.sub (i32.const 255) (local.get $sa)))))
 (if (i32.eq (local.get $factor) (i32.const 7)) (then (return (local.get $da))))
 (if (i32.eq (local.get $factor) (i32.const 8)) (then (return (i32.sub (i32.const 255) (local.get $da)))))
 (if (i32.eq (local.get $factor) (i32.const 9)) (then (return (local.get $dc))))
 (if (i32.eq (local.get $factor) (i32.const 10)) (then (return (i32.sub (i32.const 255) (local.get $dc)))))
 (if (i32.eq (local.get $factor) (i32.const 11)) (then
   (return (if (result i32) (local.get $alpha) (then (i32.const 255))
     (else (select (local.get $sa) (i32.sub (i32.const 255) (local.get $da))
       (i32.lt_u (local.get $sa) (i32.sub (i32.const 255) (local.get $da)))))))))
 (i32.const 255))
(func $gl_sw_blend_rgba (param $src i32) (param $dst i32) (param $sf i32) (param $df i32) (result i32)
 (local $i i32) (local $sc i32) (local $dc i32) (local $sa i32) (local $da i32) (local $n i32) (local $out i32)
 (local.set $sa (i32.shr_u (local.get $src) (i32.const 24)))
 (local.set $da (i32.shr_u (local.get $dst) (i32.const 24)))
 ;; Complementary alpha weights keep each packed u16 lane <= 65025.
 ;; With rounding, n <= 65152 and n+1+(n>>8) <= 65407: no lane carry.
 ;; The shift/add identity divides each lane by 255 exactly, including alpha.
 (if (i32.and (i32.eq (local.get $sf) (i32.const 5))
              (i32.eq (local.get $df) (i32.const 6))) (then
  (local.set $da (i32.sub (i32.const 255) (local.get $sa)))
  (local.set $sc (i32.and (local.get $src) (i32.const 0x00ff00ff)))
  (local.set $dc (i32.and (local.get $dst) (i32.const 0x00ff00ff)))
  (local.set $n (i32.add (i32.const 0x007f007f) (i32.add
   (i32.mul (local.get $sc) (local.get $sa))
   (i32.mul (local.get $dc) (local.get $da)))))
  (local.set $out (i32.and (i32.shr_u
   (i32.add (i32.add (local.get $n) (i32.const 0x00010001))
    (i32.and (i32.shr_u (local.get $n) (i32.const 8)) (i32.const 0x00ff00ff)))
   (i32.const 8)) (i32.const 0x00ff00ff)))
  (local.set $sc (i32.and (i32.shr_u (local.get $src) (i32.const 8)) (i32.const 0x00ff00ff)))
  (local.set $dc (i32.and (i32.shr_u (local.get $dst) (i32.const 8)) (i32.const 0x00ff00ff)))
  (local.set $n (i32.add (i32.const 0x007f007f) (i32.add
   (i32.mul (local.get $sc) (local.get $sa))
   (i32.mul (local.get $dc) (local.get $da)))))
  (return (i32.or (local.get $out) (i32.shl
   (i32.and (i32.shr_u
    (i32.add (i32.add (local.get $n) (i32.const 0x00010001))
     (i32.and (i32.shr_u (local.get $n) (i32.const 8)) (i32.const 0x00ff00ff)))
    (i32.const 8)) (i32.const 0x00ff00ff)) (i32.const 8))))))
 (loop $channels
  (local.set $sc (i32.and (i32.shr_u (local.get $src) (local.get $i)) (i32.const 255)))
  (local.set $dc (i32.and (i32.shr_u (local.get $dst) (local.get $i)) (i32.const 255)))
  (local.set $n (i32.div_u (i32.add (i32.const 127) (i32.add
   (i32.mul (local.get $sc) (call $gl_sw_blend_factor (local.get $sf) (local.get $sc) (local.get $dc) (local.get $sa) (local.get $da) (i32.eq (local.get $i) (i32.const 24))))
   (i32.mul (local.get $dc) (call $gl_sw_blend_factor (local.get $df) (local.get $sc) (local.get $dc) (local.get $sa) (local.get $da) (i32.eq (local.get $i) (i32.const 24)))))) (i32.const 255)))
  (local.set $out (i32.or (local.get $out) (i32.shl (select (i32.const 255) (local.get $n) (i32.gt_u (local.get $n) (i32.const 255))) (local.get $i))))
  (local.set $i (i32.add (local.get $i) (i32.const 8))) (br_if $channels (i32.lt_u (local.get $i) (i32.const 32))))
 (local.get $out))

  ;; Boundary records retain one complete polygon. Scratch grows with the
  ;; polygon rather than imposing the old triangle clip buffer's 15 vertices.
  ;; Each convex clipping plane introduces at most one additional vertex.
  (func $gl_edge_polygon (param $mvp i32) (param $vp i32) (param $v i32) (param $n i32)
    (local $guest i32) (local $a i32) (local $b i32) (local $poly i32)
    (local $k i32) (local $plane i32) (local $bytes i32) (local $src i32) (local $dst i32)
    (local $face_area f32)
    (if (i32.lt_u (local.get $n) (i32.const 3)) (then (return)))
    (local.set $bytes (i32.mul (i32.add (local.get $n) (i32.const 12)) (i32.const 108)))
    (local.set $guest (call $gl_alloc_affine (i32.mul (local.get $bytes) (i32.const 2))))
    (if (i32.eqz (local.get $guest)) (then (unreachable)))
    (local.set $a (call $g2w (local.get $guest)))
    (local.set $b (i32.add (local.get $a) (local.get $bytes)))
    (loop $transform
      (local.set $src (i32.add (local.get $v) (i32.mul (local.get $k) (i32.const 116))))
      (drop (call $gl_sw_xform_vertex (local.get $mvp) (local.get $src) (i32.const 0)))
      (local.set $dst (i32.add (local.get $a) (i32.mul (local.get $k) (i32.const 108))))
      (memory.copy (local.get $dst) (call $gl_sw_clip_at (i32.const 0)) (i32.const 108))
      (i32.store offset=104 (local.get $dst) (i32.mul (i32.const 3) (i32.trunc_f32_u (f32.load offset=112 (local.get $src)))))
      (local.set $k (i32.add (local.get $k) (i32.const 1)))
      (br_if $transform (i32.lt_u (local.get $k) (local.get $n))))
    (if (i32.and (global.get $gl_sw_lit)
        (i32.ne (i32.and (i32.load (global.get $gl_sw_st)) (i32.const 0x200000)) (i32.const 0))) (then
      ;; Convex polygons may start with collinear vertices. Use the same
      ;; nondegenerate fan orientation as culling; homogeneous area also
      ;; preserves the visible orientation across the eye plane.
      (local.set $face_area (call $gl_edge_face_area (local.get $a) (local.get $n)))
      ;; Zero area selects the back material under both winding conventions.
      (if (select (f32.le (local.get $face_area) (f32.const 0))
          (f32.ge (local.get $face_area) (f32.const 0))
          (i32.load offset=32 (global.get $gl_sw_st))) (then
        (global.set $gl_sw_reverse_normal (i32.const 1)) (local.set $k (i32.const 0))
        (loop $back
          (call $gl_sw_light_vertex (i32.add (local.get $v) (i32.mul (local.get $k) (i32.const 116)))
            (i32.add (local.get $a) (i32.add (i32.mul (local.get $k) (i32.const 108)) (i32.const 24))))
          (local.set $k (i32.add (local.get $k) (i32.const 1)))
          (br_if $back (i32.lt_u (local.get $k) (local.get $n))))
        (global.set $gl_sw_reverse_normal (i32.const 0))))))
    (local.set $poly (local.get $a))
    (block $done (loop $planes
      (local.set $dst (select (local.get $a) (local.get $b) (i32.and (local.get $plane) (i32.const 1))))
      (local.set $n (call $gl_sw_clip_pass (local.get $poly) (local.get $n) (local.get $dst) (local.get $plane)))
      (br_if $done (i32.lt_u (local.get $n) (i32.const 3)))
      (local.set $poly (local.get $dst))
      (local.set $plane (i32.add (local.get $plane) (i32.const 1)))
      (br_if $planes (i32.lt_u (local.get $plane) (select (i32.const 12) (i32.const 6) (global.get $gl_sw_user_mask)))))
      (call $gl_period_polygon (local.get $vp) (local.get $poly) (local.get $n)))
    (call $heap_free (local.get $guest)))

  ;; Lowered triangles carry three boundary bits in their value record. They
  ;; suppress triangulation diagonals without consulting mutable producer state.
  (global $gl_period_edges (mut i32) (i32.const 7))
  (func $gl_edge_face_area (param $poly i32) (param $n i32) (result f32)
    (local $k i32) (local $area f32)
    (local.set $k (i32.const 1))
    (block $done (loop $fan
      (br_if $done (i32.ge_u (i32.add (local.get $k) (i32.const 1)) (local.get $n)))
      (local.set $area (call $gl_sw_face_area (local.get $poly)
        (i32.add (local.get $poly) (i32.mul (local.get $k) (i32.const 108)))
        (i32.add (local.get $poly) (i32.mul (i32.add (local.get $k) (i32.const 1)) (i32.const 108)))))
      (if (f32.ne (local.get $area) (f32.const 0)) (then (return (local.get $area))))
      (local.set $k (i32.add (local.get $k) (i32.const 1))) (br $fan)))
    (f32.const 0))

  (func $gl_period_polygon (param $vp i32) (param $poly i32) (param $n i32)
    (local $front i32) (local $mode i32) (local $caps i32) (local $cull i32)
    (local $k i32) (local $a i32) (local $b i32)
    (local $face_area f32)
    (local.set $face_area (call $gl_edge_face_area (local.get $poly) (local.get $n)))
    ;; GL 2.1 3.5.1: only strictly positive convention-adjusted area is
    ;; front-facing. Zero remains back-facing under either convention.
    (local.set $front (select (f32.gt (local.get $face_area) (f32.const 0))
      (f32.lt (local.get $face_area) (f32.const 0))
      (i32.load offset=32 (global.get $gl_sw_st))))
    (local.set $caps (i32.load (global.get $gl_sw_st)))
    (local.set $cull (i32.load offset=28 (global.get $gl_sw_st)))
    (if (i32.and (i32.ne (i32.and (local.get $caps) (i32.const 16)) (i32.const 0))
        (i32.or (i32.eq (local.get $cull) (i32.const 0x408))
          (i32.eq (local.get $cull) (select (i32.const 0x404) (i32.const 0x405) (local.get $front))))) (then
      (global.set $gl_sw_culled (i32.add (global.get $gl_sw_culled) (i32.const 1))) (return)))
    (local.set $mode (i32.load (i32.add (global.get $gl_sw_st)
      (select (i32.const 4108) (i32.const 4112) (local.get $front)))))
    (if (global.get $gl_sf_active) (then
      (call $gl_sf_polygon (local.get $vp) (local.get $poly) (local.get $n) (local.get $mode)) (return)))
    (global.set $gl_copy_polygon_offset_active (i32.const 0))
    (if (i32.and (i32.load offset=4132 (global.get $gl_sw_st))
        (select (i32.const 1) (select (i32.const 2) (i32.const 4)
          (i32.eq (local.get $mode) (i32.const 0x1b01))) (i32.eq (local.get $mode) (i32.const 0x1b02)))) (then
      (drop (call $gl_sw_emit_vertex (local.get $poly) (local.get $vp) (i32.const 0)))
      (drop (call $gl_sw_emit_vertex (i32.add (local.get $poly) (i32.const 108)) (local.get $vp) (i32.const 1)))
      (drop (call $gl_sw_emit_vertex (i32.add (local.get $poly) (i32.const 216)) (local.get $vp) (i32.const 2)))
      (call $gl_copy_offset_plane)
      (global.set $gl_copy_polygon_offset_active (i32.const 1))))
    (if (i32.ne (local.get $mode) (i32.const 0x1b02)) (then
      ;; gl_sw_draw resets or resumes the context-owned counter per record.
      (loop $boundary
        (local.set $a (i32.add (local.get $poly) (i32.mul (local.get $k) (i32.const 108))))
        (local.set $b (i32.add (local.get $poly) (i32.mul
          (i32.rem_u (i32.add (local.get $k) (i32.const 1)) (local.get $n)) (i32.const 108))))
        (if (i32.and (i32.load offset=104 (local.get $a))
            (select (i32.const 2) (i32.const 1) (i32.eq (local.get $mode) (i32.const 0x1b00)))) (then
          (if (i32.eq (local.get $mode) (i32.const 0x1b00))
            (then (call $gl_period_point_clipped (local.get $vp) (local.get $a)))
            (else (call $gl_period_line_clipped (local.get $vp) (local.get $a) (local.get $b))))))
        (local.set $k (i32.add (local.get $k) (i32.const 1)))
        (br_if $boundary (i32.lt_u (local.get $k) (local.get $n))))
      (global.set $gl_copy_polygon_offset_active (i32.const 0))
      (return)))
    (local.set $k (i32.const 1))
    (block $done (loop $fan
      (br_if $done (i32.ge_u (i32.add (local.get $k) (i32.const 1)) (local.get $n)))
      (call $gl_sw_emit (local.get $vp) (local.get $poly)
        (i32.add (local.get $poly) (i32.mul (local.get $k) (i32.const 108)))
        (i32.add (local.get $poly) (i32.mul (i32.add (local.get $k) (i32.const 1)) (i32.const 108))))
      (local.set $k (i32.add (local.get $k) (i32.const 1))) (br $fan)))
    (global.set $gl_copy_polygon_offset_active (i32.const 0)))

  ;; Period GL state extension in the spare tail of GL_SW_STATE. Attribute
  ;; frames use their previously unused +72..+87. No client or phase pointers.
  ;; +4108 front polygon mode, +4112 back mode, +4116 material face,+4120 selector.
  (func $gl_period_defaults
    (i32.store offset=4108 (global.get $gl_sw_st) (i32.const 0x1b02))
    (i32.store offset=4112 (global.get $gl_sw_st) (i32.const 0x1b02))
    (i32.store offset=4116 (global.get $gl_sw_st) (i32.const 0x408))
    (i32.store offset=4120 (global.get $gl_sw_st) (i32.const 0x1602)))

  (func $gl_period_validate (param $ctx i32) (param $op i32) (param $stack i32) (result i32)
    (local $face i32) (local $value i32)
    ;; Facing setters must be rejected before capture and state observers.
    ;; An invalid enum cannot silently replace a valid culling convention.
    (if (i32.or (i32.eq (local.get $op) (i32.const 4))
        (i32.eq (local.get $op) (i32.const 81))) (then
      (if (i32.or (i32.ge_s (global.get $gl_immediate_mode) (i32.const 0))
          (i32.load offset=36 (local.get $ctx))) (then
        (call $gl_list_error (local.get $ctx) (i32.const 0x502)) (return (i32.const 1))))
      (local.set $face (i32.load offset=4 (local.get $stack)))
      (if (if (result i32) (i32.eq (local.get $op) (i32.const 81))
          (then (i32.gt_u (i32.sub (local.get $face) (i32.const 0x900)) (i32.const 1)))
          (else (i32.eqz (i32.or (i32.eq (local.get $face) (i32.const 0x404))
            (i32.or (i32.eq (local.get $face) (i32.const 0x405))
              (i32.eq (local.get $face) (i32.const 0x408))))))) (then
        (call $gl_list_error (local.get $ctx) (i32.const 0x500)) (return (i32.const 1))))
      (return (i32.const 0))))
    (if (i32.and (i32.eq (local.get $op) (i32.const 65))
        (i32.eq (i32.load offset=4 (local.get $stack)) (i32.const 0xb57))) (then
      (if (i32.ge_s (global.get $gl_immediate_mode) (i32.const 0))
        (then (call $gl_list_error (local.get $ctx) (i32.const 0x502)))
        (else (global.set $gl_list_result (i32.ne (i32.and
          (i32.load (global.get $gl_sw_st)) (i32.const 0x10000)) (i32.const 0)))))
      (return (i32.const 1))))
    (if (i32.eqz (i32.or (i32.eq (local.get $op) (i32.const 16))
        (i32.or (i32.eq (local.get $op) (i32.const 66))
          (i32.and (i32.or (i32.eq (local.get $op) (i32.const 8)) (i32.eq (local.get $op) (i32.const 10)))
            (i32.eq (i32.load offset=4 (local.get $stack)) (i32.const 0xb57))))))
      (then (return (i32.const 0))))
    (if (i32.or (i32.ge_s (global.get $gl_immediate_mode) (i32.const 0))
        (i32.load offset=36 (local.get $ctx))) (then
      (call $gl_list_error (local.get $ctx) (i32.const 0x502)) (return (i32.const 1))))
    (if (i32.or (i32.eq (local.get $op) (i32.const 8)) (i32.eq (local.get $op) (i32.const 10)))
      (then (return (i32.const 0))))
    (local.set $face (i32.load offset=4 (local.get $stack)))
    (local.set $value (i32.load offset=8 (local.get $stack)))
    (if (i32.eqz (i32.or (i32.eq (local.get $face) (i32.const 0x404))
        (i32.or (i32.eq (local.get $face) (i32.const 0x405)) (i32.eq (local.get $face) (i32.const 0x408))))) (then
      (call $gl_list_error (local.get $ctx) (i32.const 0x500)) (return (i32.const 1))))
    (if (if (result i32) (i32.eq (local.get $op) (i32.const 16))
        (then (i32.gt_u (i32.sub (local.get $value) (i32.const 0x1b00)) (i32.const 2)))
        (else (i32.eqz (i32.or (i32.le_u (i32.sub (local.get $value) (i32.const 0x1200)) (i32.const 2))
          (i32.or (i32.eq (local.get $value) (i32.const 0x1600)) (i32.eq (local.get $value) (i32.const 0x1602))))))) (then
      (call $gl_list_error (local.get $ctx) (i32.const 0x500)) (return (i32.const 1))))
    (i32.const 0))

  ;; A tracked material takes the current color even without a draw. Keep its
  ;; last value after disable; per-vertex lighting substitutes that vertex's
  ;; color for the tracked field rather than the final current color.
  (func $gl_period_track
    (local $b i32) (local $face i32) (local $name i32) (local $v i32)
    (if (i32.eqz (i32.and (i32.load (global.get $gl_sw_st)) (i32.const 0x10000))) (then (return)))
    (local.set $b (call $gl_mtx_block))
    (local.set $face (i32.load offset=4116 (global.get $gl_sw_st)))
    (local.set $name (i32.load offset=4120 (global.get $gl_sw_st)))
    (local.set $v (i32.add (global.get $gl_sw_scratch) (i32.const 0x700)))
    (call $gl_mtx_set4 (local.get $v)
      (global.get $gl_color_r) (global.get $gl_color_g) (global.get $gl_color_b) (global.get $gl_color_a))
    (call $gl_lmf_set_material (local.get $face) (local.get $name) (local.get $v)))

  ;; A private value record gives replay consumers the color changes native
  ;; packing otherwise absorbs. It carries no guest pointer or live state.
  (func $gl_period_color
    (local $p i32)
    (if (i32.eqz (i32.and (i32.load (global.get $gl_sw_st)) (i32.const 0x10000))) (then (return)))
    (call $gl_period_track)
    (local.set $p (i32.add (global.get $gl_sw_scratch) (i32.const 0x700)))
    (i32.store (local.get $p) (i32.const 0))
    (call $gl_mtx_set4 (i32.add (local.get $p) (i32.const 4))
      (global.get $gl_color_r) (global.get $gl_color_g) (global.get $gl_color_b) (global.get $gl_color_a))
    (if (i32.eqz (call $gl_wat_init)) (then (unreachable)))
    (drop (call $gl_emit_record (i32.const 0x10004) (local.get $p)
      (i32.const 0) (i32.const 0) (i32.const 0) (i32.const 0))))

  (func $gl_period_observe (param $op i32) (param $stack i32)
    (local $face i32) (local $value i32)
    (if (i32.or (i32.eq (local.get $op) (i32.const 68))
        (i32.or (i32.eq (local.get $op) (i32.const 71)) (i32.eq (local.get $op) (i32.const 92))))
      (then (call $gl_period_track)))
    (local.set $face (i32.load offset=4 (local.get $stack)))
    (local.set $value (i32.load offset=8 (local.get $stack)))
    (if (i32.eq (local.get $op) (i32.const 57)) (then
      (memory.copy (i32.add (global.get $gl_sw_st) (i32.const 4124))
        (i32.add (local.get $stack) (i32.const 4)) (i32.const 8))))
    (if (i32.and (i32.or (i32.eq (local.get $op) (i32.const 8)) (i32.eq (local.get $op) (i32.const 10)))
        (i32.or (i32.eq (local.get $face) (i32.const 0x8037))
          (i32.or (i32.eq (local.get $face) (i32.const 0x2a01)) (i32.eq (local.get $face) (i32.const 0x2a02))))) (then
      (local.set $value (select (i32.const 1) (select (i32.const 2) (i32.const 4)
        (i32.eq (local.get $face) (i32.const 0x2a02))) (i32.eq (local.get $face) (i32.const 0x8037))))
      (i32.store offset=4132 (global.get $gl_sw_st) (select
        (i32.or (i32.load offset=4132 (global.get $gl_sw_st)) (local.get $value))
        (i32.and (i32.load offset=4132 (global.get $gl_sw_st)) (i32.xor (local.get $value) (i32.const -1)))
        (i32.eq (local.get $op) (i32.const 10))))))
    (if (i32.and (i32.or (i32.eq (local.get $op) (i32.const 8)) (i32.eq (local.get $op) (i32.const 10)))
        (i32.eq (local.get $face) (i32.const 0xb57))) (then
      (i32.store (global.get $gl_sw_st) (i32.or
        (i32.and (i32.load (global.get $gl_sw_st)) (i32.const -65537))
        (select (i32.const 0x10000) (i32.const 0) (i32.eq (local.get $op) (i32.const 10)))))))
    (if (i32.eq (local.get $op) (i32.const 16)) (then
      (if (i32.ne (local.get $face) (i32.const 0x405))
        (then (i32.store offset=4108 (global.get $gl_sw_st) (local.get $value))))
      (if (i32.ne (local.get $face) (i32.const 0x404))
        (then (i32.store offset=4112 (global.get $gl_sw_st) (local.get $value))))))
    (if (i32.eq (local.get $op) (i32.const 66)) (then
      (i32.store offset=4116 (global.get $gl_sw_st) (local.get $face))
      (i32.store offset=4120 (global.get $gl_sw_st) (local.get $value))
      (call $gl_period_color)))
    (if (i32.and (i32.eq (local.get $op) (i32.const 10))
        (i32.eq (local.get $face) (i32.const 0xb57))) (then (call $gl_period_color))))

  (func $gl_period_push (param $frame i32)
    (local $p i32) (local $b i32) (local $mask i32) (local $fog i32)
    (memory.copy (i32.add (local.get $frame) (i32.const 72))
      (i32.add (global.get $gl_sw_st) (i32.const 4108)) (i32.const 16))
    (i32.store offset=88 (local.get $frame) (i32.const 0))
    (local.set $mask (i32.load (local.get $frame)))
    (if (i32.and (local.get $mask) (i32.const 0xc0)) (then
      ;; Preserve the complete existing lighting image; fog appends its own
      ;; 32-byte matrix state, index word and 20-byte raster state.
      (local.set $fog (select (i32.const 976) (i32.const 0) (i32.and (local.get $mask) (i32.const 64))))
      (local.set $p (call $gl_list_alloc (i32.add (local.get $fog)
        (select (i32.const 56) (i32.const 0) (i32.and (local.get $mask) (i32.const 128))))))
      (if (i32.eqz (local.get $p)) (then (unreachable)))
      (local.set $b (call $gl_mtx_block))
      (if (i32.and (local.get $mask) (i32.const 64)) (then
        (memory.copy (local.get $p) (i32.add (local.get $b) (i32.const 8352)) (i32.const 608))
        (memory.copy (i32.add (local.get $p) (i32.const 608))
          (i32.add (local.get $b) (i32.const 10832)) (i32.const 368))))
      (if (i32.and (local.get $mask) (i32.const 128)) (then
        (local.set $fog (i32.add (local.get $p) (local.get $fog)))
        (memory.copy (local.get $fog) (i32.add (local.get $b) (i32.const 8960)) (i32.const 32))
        (i32.store offset=32 (local.get $fog) (i32.load offset=11200 (local.get $b)))
        (i32.store offset=36 (local.get $fog) (global.get $gl_sw_fog_mode))
        (f32.store offset=40 (local.get $fog) (global.get $gl_sw_fog_density))
        (f32.store offset=44 (local.get $fog) (global.get $gl_sw_fog_start))
        (f32.store offset=48 (local.get $fog) (global.get $gl_sw_fog_end))
        (i32.store offset=52 (local.get $fog) (global.get $gl_sw_fog_color))))
      (i32.store offset=88 (local.get $frame) (local.get $p)))))
  (func $gl_period_pop (param $frame i32) (param $mask i32)
    (local $p i32) (local $b i32) (local $fog i32)
    (if (i32.and (local.get $mask) (i32.const 8)) (then
      (memory.copy (i32.add (global.get $gl_sw_st) (i32.const 4108))
        (i32.add (local.get $frame) (i32.const 72)) (i32.const 8))))
    (if (i32.and (local.get $mask) (i32.const 64)) (then
      (memory.copy (i32.add (global.get $gl_sw_st) (i32.const 4116))
        (i32.add (local.get $frame) (i32.const 80)) (i32.const 8))))
    (local.set $p (i32.load offset=88 (local.get $frame)))
    (if (local.get $p) (then
      (local.set $b (call $gl_mtx_block))
      (if (i32.and (local.get $mask) (i32.const 64)) (then
        (memory.copy (i32.add (local.get $b) (i32.const 8352)) (local.get $p) (i32.const 608))
        (memory.copy (i32.add (local.get $b) (i32.const 10832))
          (i32.add (local.get $p) (i32.const 608)) (i32.const 368))))
      (if (i32.and (local.get $mask) (i32.const 128)) (then
        (local.set $fog (i32.add (local.get $p)
          (select (i32.const 976) (i32.const 0) (i32.and (local.get $mask) (i32.const 64)))))
        (memory.copy (i32.add (local.get $b) (i32.const 8960)) (local.get $fog) (i32.const 32))
        (i32.store offset=11200 (local.get $b) (i32.load offset=32 (local.get $fog)))
        (global.set $gl_sw_fog_mode (i32.load offset=36 (local.get $fog)))
        (global.set $gl_sw_fog_density (f32.load offset=40 (local.get $fog)))
        (global.set $gl_sw_fog_start (f32.load offset=44 (local.get $fog)))
        (global.set $gl_sw_fog_end (f32.load offset=48 (local.get $fog)))
        (global.set $gl_sw_fog_color (i32.load offset=52 (local.get $fog)))))
      (call $heap_free (call $w2g (local.get $p)))
      (i32.store offset=88 (local.get $frame) (i32.const 0)))))

  ;; Saved context frames own their lighting/fog snapshots even when the context
  ;; is deleted with a nonempty server attribute stack.
  (func $gl_period_free_context (param $saved i32)
    (local $i i32) (local $frame i32) (local $p i32)
    (block $done (loop $frames
      (br_if $done (i32.ge_u (local.get $i) (i32.load offset=1820 (local.get $saved))))
      (local.set $frame (i32.add (local.get $saved)
        (i32.add (i32.const 64) (i32.mul (local.get $i) (i32.const 96)))))
      (local.set $p (i32.load offset=88 (local.get $frame)))
      (if (local.get $p) (then (call $heap_free (call $w2g (local.get $p)))))
      (local.set $p (i32.load offset=92 (local.get $frame)))
      (if (local.get $p) (then (call $heap_free (call $w2g (local.get $p)))))
      (local.set $i (i32.add (local.get $i) (i32.const 1))) (br $frames))))

  (func $gl_copy_offset_plane
    (local $a i32) (local $b i32) (local $c i32)
    (local.set $a (call $gl_sw_screen_at (i32.const 0)))
    (local.set $b (call $gl_sw_screen_at (i32.const 1)))
    (local.set $c (call $gl_sw_screen_at (i32.const 2)))
    (call $rast_plane (i32.load (local.get $a)) (i32.load offset=4 (local.get $a)) (f32.load offset=8 (local.get $a))
      (i32.load (local.get $b)) (i32.load offset=4 (local.get $b)) (f32.load offset=8 (local.get $b))
      (i32.load (local.get $c)) (i32.load offset=4 (local.get $c)) (f32.load offset=8 (local.get $c)))
    (global.set $gl_copy_polygon_bias (f32.add
      (f32.mul (f32.load offset=4124 (global.get $gl_sw_st))
        (f32.max (f32.abs (global.get $rast_pa)) (f32.abs (global.get $rast_pb))))
      (f32.div (f32.load offset=4128 (global.get $gl_sw_st)) (f32.const 65535)))))
