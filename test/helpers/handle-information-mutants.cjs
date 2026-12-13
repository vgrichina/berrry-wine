'use strict';
// Fresh test scopes only. Public guest assertions must reject these regressions.
module.exports=(source,variant)=>{
 const one=(a,b)=>{if(source.split(a).length!==2)throw Error('mutant anchor '+variant);source=source.replace(a,b);};
 if(variant==='duplicate-protection'){
  const a='this.handleInformation(21, result, 12 | +!!inherit)';if(source.split(a).length!==3)throw Error('duplicate anchors');
  source=source.replaceAll(a,'this.handleInformation(21, result, 12 | +!!inherit | (this.handleInformation(20, handle, 0) & 2))');
 }else if(variant==='object-flags'){
  const start=source.indexOf('  handleInformation('),end=source.indexOf('  duplicateKernelReference(',start);let method=source.slice(start,end);
  const a='      map.set(handle, flags);';if(method.split(a).length!==2)throw Error('flag alias anchor');
  method=method.replace(a,a+'\n      const idx = this._getSyncIdx(handle);\n      for (const [alias, other] of this._syncHandleToIdx) if (idx >= 0 && (idx === other || (this._syncNames[idx] && this._syncNames[idx] === this._syncNames[other]))) map.set(alias, flags);');
  source=source.slice(0,start)+method+source.slice(end);
 }else if(variant==='skip-retirement')one('  closeSyncHandle(handle) {\n    handle = handle >>> 0;','  closeSyncHandle(handle) {\n    handle = handle >>> 0;\n    if (this._getSyncIdx(handle) >= 0) return true;');
 else throw Error('unknown handle flags mutant '+variant);
 return source;
};
