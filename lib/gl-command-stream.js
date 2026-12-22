'use strict';

// Native WAT OpenGL command-stream ABI metadata and host replay.
// The guest encoder writes validated records directly into linear memory.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.GLCommandStream = factory();
})(typeof self !== 'undefined' ? self : globalThis, function () {
  const DEFAULT_BYTES = 2 * 1024 * 1024;
  const HEADER_BYTES = 32;
  const FLAG_POINTER_COPY = 1;
  const FLAG_POINTER_BORROW = 2;
  // Internal command produced by the encoder. It is intentionally outside the
  // guest-visible gl*/wgl* opcode range.
  const PACKED_DRAW_OPCODE = 0x10000;
  const EXACT_DRAW_OPCODE = 0x10002;
  const EXACT_VERTEX_FLOATS = 28;
  // Intact polygon, exact color, then one outgoing edge boolean per vertex.
  const EDGE_DRAW_OPCODE = 0x10009;
  // Internal endpoint used by the WAT encoder. The remaining arguments to
  // gpu_gl_call are a linear-memory byte offset and byte length.
  const WAT_STREAM_FLUSH_OPCODE = 0x10001;
  // position3 + color4 + texcoord2 + normal3 + texcoord2 (ARB unit 1) +
  // position w. Unit 1's pair and w are appended rather than interleaved so
  // every existing attribute keeps the byte offset the frontend already
  // publishes. w is 1 except for glVertex4f/4fv and 4-component position
  // arrays (MDK2 draws with projective vertices). Then r and q of unit 0 and
  // of unit 1 (floats 15..18): 0 and 1 except after glTexCoord4f/4fv,
  // glMultiTexCoord4fARB/4fvARB or a 3/4-component texture-coordinate array
  // (Oni's projective coordinates). Appended for the same reason.
  const VERTEX_FLOATS = 19;

  const ARG_WORDS = [
    2, 2, 1, 4, 1, 1, 1, 4, 1, 1, 1, 0, 0, 2, 1, 1,
    2, 7, 4, 1, 4, 1, 0, 3, 1, 4, 1, 1, 2, 2, 3, 1,
    12, 0, 1, 1, 12, 0, 0, 4, 3, 3, 2, 2, 3, 9, 3, 9,
    1, 1, 1, 2, 2, 4, 3, 1, 4, 2, 1,
    8, 18, 7, 8, 3, 1, 1, 2, 3, 3, 2, 2, 3, 3, 2, 2, 2, 1, 0,
    2, 2, 2,
    1,
    3,
    3, 3, 3,
    1, 1, 4, 3, 8, 1, 3,
    0, 1, 1, 3, 2, 6,
    1,
    // glTexCoordPointer, glColorPointer, glDrawElements, glGetIntegerv, glReadBuffer
    4, 4, 4, 2, 1,
    // ARB_multitexture: glActiveTextureARB, glClientActiveTextureARB,
    // glMultiTexCoord2fARB(target, s, t)
    1, 1, 3,
    // glDrawArrays(mode, first, count) -- the Descent demo's OpenGL renderer
    3,
    // glMultMatrixf(m) -- UE1 OpenGlDrv; m is copied into the stream like
    // glLoadMatrixf's
    1,
    // glClearDepth(GLclampd) -- a double, two words
    2,
    // glColor3ub(r, g, b) -- Anachronox's ref_gl
    3,
    // glTexParameterfv / glGetTexParameterfv
    3, 3,
    // glGetTexLevelParameteriv / glGetTexLevelParameterfv
    4, 4,
    // glIsTexture(name)
    1,
    // glMultiTexCoord2fvARB(target, v)
    2,
    // glVertex4f(x, y, z, w), glVertex4fv(v) -- MDK2's projective vertices
    4, 1,
    // glTexCoord4f(s, t, r, q), glTexCoord4fv(v), glMultiTexCoord4fARB(target,
    // s, t, r, q), glMultiTexCoord4fvARB(target, v) -- Oni's projective
    // texture coordinates; r and q ride in the packed vertex
    4, 1, 5, 2,
    // Native display-list management and scalar command replay.
    1, 2, 0, 1, 2, 1,
    // RasterPos2f, Bitmap, ListBase, CallLists: consumed by native state.
    2, 7, 1, 3,
    // Client attribute stacks: native arrays plus ordered host pixel state.
    1, 0,
    // Stencil write mask, comparison, operations, clear value.
    1, 3, 3, 1,
    // glColorMask(red, green, blue, alpha)
    4,
    // gluScaleImage(format, wi, hi, ti, src, wo, ho, to, dst)
    9,
    // glRectf(x1, y1, x2, y2): native atomic rectangle/list command.
    4,
    2, 4, // glAccum, glClearAccum
    2, // glGetDoublev
    4, // canonical glRasterPos4f (native raster state and list capture)
    3, // glTexEnvfv
    2, // glClipPlane(plane, const GLdouble *equation)
    8, 7, // canonical one-dimensional image/subimage uploads
    7, 8, 6, 8, 5, 2, 2, 9, 9, 5, // copy, get, transfer and private texture transport
    2, 2, // glGetBooleanv, glGetPointerv: immediate guest output
    3, 3, 3, 2, 2, 2, // pixel maps: setters then immediate getters
    5, 5, 2, 0, 6, // canonical pixels, copy, zoom, drawable size, attachment read
    2, 1, 1, // line stipple, canonical polygon mask, immediate mask output
    3, // InterleavedArrays: native client descriptors; no pointer capture
    2, // wglShareLists
    2, // private by-name texture priority (name, float priority)
    1, // glLogicOp; append only
    1, 1, 2, // glEdgeFlag, glEdgeFlagv, glEdgeFlagPointer
    12, // gluProject: three doubles and six pointers
  ];

  const BARRIERS = new Set([
    178, // WGL namespace membership is synchronous
    176, // GetPolygonStipple
    172, 173, // actual drawable size and raw depth/stencil output
    162, // x86 pointer output
    166, 167, 168, // immediate pixel-map output
    155, 160, // immediate texture output and ordered raw framebuffer read
    184, // gluProject writes guest output and returns GLboolean
    141, // gluScaleImage writes guest output and returns a GLU status
    11, // glFinish
    17, // glReadPixels
    48, 49, 50, 51, 52, 53, 54, // WGL lifecycle/pixel-format operations
    55, // gpuPresent / SwapBuffers
    74, // glGenTextures writes guest output names
    93, // glFlush submits prior rendering commands
    124, 129, // Native glGenLists/glIsList return synchronously.
    // GPU stream v2 G1: glGetError (12), glGet{Float,Integer,Double,Boolean}v
    // (13/103/145/161), glIsEnabled (65), glIsTexture (116) and the texture
    // parameter queries (113-115) are answered in WAT before the encoder
    // emits anything, so they are never records and need no barrier. (A
    // batched glGetIntegerv once let Warcraft III read GL_MAX_TEXTURE_UNITS
    // before the answer landed; answering in WAT removes that class.)
  ]);

  // The guest-visible opcode of every GL/WGL/GLU entry point: CALLS[op] is
  // its name, and ARG_WORDS[op] its stack words. Append only -- the opcodes
  // are baked into the generated dispatch (tools/gen_dispatch.js gpuApis, in
  // the same order; tools/check-wat-js-constants.js compares the two names
  // list). Opcode 55 is spelled gpuPresent here and wglSwapBuffers there:
  // the presentation that GDI32!SwapBuffers and wglSwapBuffers both reach.
  const CALLS = Object.freeze([
    'glAlphaFunc', 'glBlendFunc', 'glClear', 'glClearColor', 'glCullFace',
    'glDepthFunc', 'glDepthMask', 'glDepthRange', 'glDisable', 'glDrawBuffer',
    'glEnable', 'glFinish', 'glGetError', 'glGetFloatv', 'glGetString',
    'glPointSize', 'glPolygonMode', 'glReadPixels', 'glScissor',
    'glShadeModel', 'glViewport', 'glBegin', 'glEnd', 'glColor3f',
    'glColor3fv', 'glColor4f', 'glColor4fv', 'glColor4ubv', 'glTexCoord2f',
    'glVertex2f', 'glVertex3f', 'glVertex3fv', 'glFrustum', 'glLoadIdentity',
    'glLoadMatrixf', 'glMatrixMode', 'glOrtho', 'glPopMatrix', 'glPushMatrix',
    'glRotatef', 'glScalef', 'glTranslatef', 'glBindTexture',
    'glDeleteTextures', 'glTexEnvf', 'glTexImage2D', 'glTexParameterf',
    'glTexSubImage2D', 'wglCreateContext', 'wglDeleteContext',
    'wglGetProcAddress', 'wglMakeCurrent', 'wglChoosePixelFormat',
    'wglDescribePixelFormat', 'wglSetPixelFormat', 'gpuPresent', 'glColor4ub',
    'glPolygonOffset', 'glColor3ubv', 'gluPerspective', 'gluLookAt',
    'gluBuild2DMipmaps', 'gluOrtho2D', 'glNormal3f', 'glNormal3fv',
    'glIsEnabled', 'glColorMaterial', 'glLightfv', 'glMaterialfv',
    'glLightModelfv', 'glLightModeli', 'glMaterialf', 'glLightf',
    'glPixelStorei', 'glGenTextures', 'glHint', 'glPushAttrib', 'glPopAttrib',
    'glFogfv', 'glFogf', 'glFogi', 'glFrontFace', 'glTexEnvi', 'glTexGeni',
    'glTexGenf', 'glTexGenfv', 'glEnableClientState', 'glArrayElement',
    'glVertexPointer', 'glNormalPointer', 'glRotated', 'glVertex2fv',
    'glMateriali', 'glFlush', 'glLineWidth', 'glTexCoord2fv',
    'glTexParameteri', 'glVertex2i', 'gluBuild1DMipmaps',
    'glDisableClientState', 'glTexCoordPointer', 'glColorPointer',
    'glDrawElements', 'glGetIntegerv', 'glReadBuffer', 'glActiveTextureARB',
    'glClientActiveTextureARB', 'glMultiTexCoord2fARB', 'glDrawArrays',
    'glMultMatrixf', 'glClearDepth', 'glColor3ub', 'glTexParameterfv',
    'glGetTexParameterfv', 'glGetTexLevelParameteriv',
    'glGetTexLevelParameterfv', 'glIsTexture', 'glMultiTexCoord2fvARB',
    'glVertex4f', 'glVertex4fv', 'glTexCoord4f', 'glTexCoord4fv',
    'glMultiTexCoord4fARB', 'glMultiTexCoord4fvARB', 'glGenLists',
    'glNewList', 'glEndList', 'glCallList', 'glDeleteLists', 'glIsList',
    'glRasterPos2f', 'glBitmap', 'glListBase', 'glCallLists',
    'glPushClientAttrib', 'glPopClientAttrib', 'glStencilMask',
    'glStencilFunc', 'glStencilOp', 'glClearStencil', 'glColorMask',
    'gluScaleImage', 'glRectf', 'glAccum', 'glClearAccum', 'glGetDoublev',
    'glRasterPos4f', 'glTexEnvfv', 'glClipPlane', 'glTexImage1D',
    'glTexSubImage1D', 'glCopyTexImage1D', 'glCopyTexImage2D',
    'glCopyTexSubImage1D', 'glCopyTexSubImage2D', 'glGetTexImage',
    'glPixelTransferf', 'glPixelTransferi', '_glTexImage2D',
    '_glTexSubImage2D', '_glReadTexturePixels', 'glGetBooleanv',
    'glGetPointerv', 'glPixelMapfv', 'glPixelMapuiv', 'glPixelMapusv',
    'glGetPixelMapfv', 'glGetPixelMapuiv', 'glGetPixelMapusv', 'glDrawPixels',
    'glCopyPixels', 'glPixelZoom', '_glRasterSize', '_glReadRasterPixels',
    'glLineStipple', 'glPolygonStipple', 'glGetPolygonStipple',
    'glInterleavedArrays', 'wglShareLists', '_glPrioritizeTexture',
    'glLogicOp', 'glEdgeFlag', 'glEdgeFlagv', 'glEdgeFlagPointer', 'gluProject',
  ]);
  const CALL_INDEX = Object.freeze(Object.fromEntries(CALLS.map((name, op) => [name, op])));

  function memoryBatch(memory, byteOffset, byteLength) {
    const buffer = memory && memory.buffer ? memory.buffer : memory;
    // WebAssembly shared memory remains a valid SharedArrayBuffer even when
    // cross-origin isolation hides the global constructor. Constructor and
    // instanceof checks also reject buffers created in another realm. DataView
    // performs the specification's internal ArrayBuffer/SharedArrayBuffer slot
    // check without either limitation.
    try {
      new DataView(buffer, 0, 0);
    } catch (_) {
      throw new TypeError('GL command memory is not an ArrayBuffer');
    }
    byteOffset = Number(byteOffset >>> 0);
    byteLength = Number(byteLength >>> 0);
    if ((byteOffset & 3) || (byteLength & 3)
        || byteOffset > buffer.byteLength || byteLength > buffer.byteLength - byteOffset) {
      throw new RangeError('invalid GL command memory range');
    }
    return { buffer, byteOffset, bytes: byteLength };
  }

  function replay(batch, execute) {
    if (!batch || !batch.buffer) return 0;
    const base = batch.byteOffset === undefined ? 0 : Number(batch.byteOffset >>> 0);
    const bytes = Number(batch.bytes >>> 0);
    if ((base & 3) || (bytes & 3) || base > batch.buffer.byteLength
        || bytes > batch.buffer.byteLength - base) {
      throw new RangeError('invalid GL command batch range');
    }
    const limit = bytes;
    const view = new DataView(batch.buffer, base, limit);
    let offset = 0, count = 0, result = 0;
    while (offset < limit) {
      if (offset + HEADER_BYTES > limit) throw new RangeError('truncated GL command header');
      const recordBytes = view.getUint32(offset, true);
      if (recordBytes < HEADER_BYTES || (recordBytes & 3)
          || recordBytes > limit - offset) {
        throw new RangeError('invalid GL command length');
      }
      const opcode = view.getUint32(offset + 4, true) | 0;
      const capture = {
        buffer: batch.buffer,
        stackOffset: base + offset + HEADER_BYTES,
        stackBytes: view.getUint32(offset + 12, true),
        pointerGuest: view.getUint32(offset + 16, true) >>> 0,
        pointerLength: view.getUint32(offset + 20, true) >>> 0,
        pointerOffset: view.getUint32(offset + 24, true) >>> 0,
        pointerBorrowed: !!(view.getUint32(offset + 28, true) & FLAG_POINTER_BORROW),
      };
      if ((capture.stackBytes & 3) || capture.stackBytes > recordBytes - HEADER_BYTES
          || (capture.pointerOffset && (capture.pointerOffset < offset + HEADER_BYTES
            || capture.pointerLength > offset + recordBytes - capture.pointerOffset))) {
        throw new RangeError('invalid GL command payload');
      }
      if (capture.pointerOffset) capture.pointerOffset += base;
      result = execute(opcode, view.getUint32(offset + 8, true) >>> 0, capture) | 0;
      offset += recordBytes;
      count++;
    }
    if (offset !== limit || (batch.commands !== undefined && count !== (batch.commands | 0))) {
      throw new RangeError('GL command batch count mismatch');
    }
    return result;
  }

  // Publication may return before replay only for native value-only commands
  // with all inputs captured. Keep the native barrier table authoritative;
  // unknown internal operations and borrowed pointers stay synchronous.
  function publicationSafe(batch) {
    let safe=true;
    replay(batch,(op,aux,capture)=>{
      if(BARRIERS.has(op)||capture.pointerBorrowed||
          !(op>=0&&op<ARG_WORDS.length||[PACKED_DRAW_OPCODE,EXACT_DRAW_OPCODE,EDGE_DRAW_OPCODE].includes(op)))safe=false;
      return 0;
    });
    return safe;
  }
  function joinPublished(packets) {
    const bytes=packets.reduce((n,p)=>n+p.length,0),out=new Uint8Array(bytes),view=new DataView(out.buffer);
    let base=0;
    for(const packet of packets){
      out.set(packet,base);
      for(let at=0;at<packet.length;){
        const n=view.getUint32(base+at,true),pointer=view.getUint32(base+at+24,true);
        if(n<HEADER_BYTES||at+n>packet.length)throw new Error('invalid published GL record');
        if(pointer)view.setUint32(base+at+24,pointer+base,true);
        at+=n;
      }
      base+=packet.length;
    }
    return out;
  }
  return {
    DEFAULT_BYTES, HEADER_BYTES, FLAG_POINTER_COPY, FLAG_POINTER_BORROW,
    PACKED_DRAW_OPCODE, EXACT_DRAW_OPCODE, EDGE_DRAW_OPCODE, EXACT_VERTEX_FLOATS, WAT_STREAM_FLUSH_OPCODE, VERTEX_FLOATS,
    CALLS, CALL_INDEX, ARG_WORDS, BARRIERS, memoryBatch, replay, publicationSafe, joinPublished,
  };
});
