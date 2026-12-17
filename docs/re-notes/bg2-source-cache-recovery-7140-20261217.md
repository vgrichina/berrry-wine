# BG2 source download-cache recovery, 2026-12-17

Two unregistered source-download cache parts can be recovered exactly from the public collection members pinned in `docs/bg2-recovery-20261015.json`. The cache paths are `test/binaries/candidates/.bg2-recovery-8eGUm0/source/bg2demogs.EXE` and `bg2demogs.W02`. Both full member streams match their current local size, SHA-1 and SHA-256, including the sealed pins. These hashes identify the archived bytes; they do not establish publisher authentication. No installer, extraction, license agreement or game was executed.

| Part | Bytes | SHA-256 |
| --- | ---: | --- |
| bg2demogs.EXE | 102400000 | `772c67fd2d73599e60a43c74466df11641a55f68ccce02fb82b38e26e666f689` |
| bg2demogs.W02 | 102400000 | `46feb4a90338fb2ecc641c7eec900c5f8534e0f1d1f8104c9ef146b37199447e` |

The other five split source parts stay local. Future extraction needs all seven source parts together; restore these two before doing it. The registered game uses the installed tree independently. All 645 declared installed files (850,839,386 bytes) and its browser manifest are hashed before retirement and checked again afterward. Current exe/inline references and all 85 available manifests contain neither cache part; 86 unrelated absent manifests are explicitly recorded, not claimed checked. Active/perf and retained recovery/manifest references have no matches. Privileged process/FD checks must be clear immediately before retirement.

From the repository root, save the following helper to a new `.cjs` file and choose a new output directory. Restore each part with `node HELPER.cjs bg2demogs.EXE NEW_DIRECTORY/bg2demogs.EXE` and the corresponding command for `bg2demogs.W02`. The source table is committed in the sealed JSON above. The helper downloads one member, verifies size/SHA-1/SHA-256 and persisted bytes, then publishes the new file without overwriting an existing destination.

```javascript
'use strict';
const fs=require('fs'),p=require('path'),https=require('https'),http=require('http'),c=require('crypto'),a=require('assert/strict'),{Transform}=require('stream'),{pipeline}=require('stream/promises');
async function restore(entry,destination){
  const out=p.resolve(destination);a(!fs.existsSync(out),'new destination required');
  const temporary=out+'.partial-'+c.randomUUID(),abort=new AbortController(),timer=setTimeout(()=>abort.abort(),600000);
  function get(url,depth=0){a(depth<=6,'redirect limit');return new Promise((resolve,reject)=>{const u=new URL(url),transport=u.protocol==='https:'?https:u.protocol==='http:'?http:null;if(!transport)return reject(Error('HTTP(S) source required'));const req=transport.get(u,{signal:abort.signal,headers:{'User-Agent':'wine-assembly-source-recovery/1.0'}},res=>{if([301,302,303,307,308].includes(res.statusCode)){res.resume();try{resolve(get(new URL(res.headers.location,u).href,depth+1))}catch(e){reject(e)}return;}if(res.statusCode!==200){res.resume();reject(Error('HTTP '+res.statusCode));return;}resolve(res);});req.setTimeout(30000,()=>req.destroy(Error('source inactivity timeout')));req.on('error',reject);});}
  try{const response=await get(entry.url);let bytes=0;const h1=c.createHash('sha1'),h2=c.createHash('sha256');await pipeline(response,new Transform({transform(b,e,cb){bytes+=b.length;if(bytes>entry.size)return cb(Error('source length exceeded'));h1.update(b);h2.update(b);cb(null,b);}}),fs.createWriteStream(temporary,{flags:'wx',mode:0o600}));a.equal(bytes,entry.size,'complete source length');a.equal(h1.digest('hex'),entry.sha1,'source SHA1');a.equal(h2.digest('hex'),entry.sha256,'source SHA256');const fd=fs.openSync(temporary,'r');fs.fsyncSync(fd);fs.closeSync(fd);let diskBytes=0;const disk=c.createHash('sha256');for await(const b of fs.createReadStream(temporary)){diskBytes+=b.length;disk.update(b);}a.equal(diskBytes,entry.size);a.equal(disk.digest('hex'),entry.sha256,'persisted SHA256');fs.linkSync(temporary,out);fs.unlinkSync(temporary);const dir=fs.openSync(p.dirname(out),'r');fs.fsyncSync(dir);fs.closeSync(dir);return{path:out,bytes,sha1:entry.sha1,sha256:entry.sha256};}finally{clearTimeout(timer);if(fs.existsSync(temporary))fs.unlinkSync(temporary);}
}
module.exports={restore};
if(require.main===module){const name=process.argv[2],out=process.argv[3],parts=JSON.parse(fs.readFileSync(p.resolve('docs/bg2-recovery-20261015.json'),'utf8')).acquisition.parts,entry=parts.find(x=>x.name===name);if(!entry||!out)throw Error('usage: node recover-source.cjs PART_NAME NEW_DESTINATION');restore(entry,out).then(r=>console.log(JSON.stringify(r)),e=>{console.error(e.message);process.exitCode=1;});}
```

Eight authored HTTP fixture checks pass: exact recovery, existing destination protection, both checksum failures, truncated/excess length, redirect bound and HTTP status failure. The production CLI resolves the sealed table and rejects an existing destination without changing it. The first repeated test receipt encountered EEXIST after its checks; a separately named final receipt preserves the successful rerun and the earlier metadata failure. No real-media recovery copy was made.

Evidence and exact receipts: ignored `scratch/runs/coordinator-bg2-source-cache-20261217T7140/`. Retirement is permitted only after this recipe is published and all fresh guards pass. Its final `result.json` records actual retirement and the post-retirement payload comparison; this note alone is not a retirement or gameplay claim.

Retirement completed on 2026-12-17 at 07:16 UTC, after recipe commit `a2d614fdf` was pushed. Only these two unregistered cache files were removed, freeing 204,808,192 allocated bytes. Full post-retirement hashes match the before inventory for all 645 installed files, their browser manifest and all five retained source parts. The retirement and both postcheck processes exited 0 with both output streams closed. No installer or game was executed. Recovery remains network dependent; the exact public member bytes were streamed and verified before retirement.
