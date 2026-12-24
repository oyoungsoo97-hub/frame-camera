// Compare the same camera inputs on the same engines. A run can begin
// centred on one build only, so also report a matched movement cohort.
import assert from 'node:assert/strict';
import {readFile,readdir} from 'node:fs/promises';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {scoreFollow} from './score-follow.mjs';

export function compareFollow(before,after){
  assert.ok(before.length>0,'Missing clips');
  const key=r=>JSON.stringify([r.engine,r.id,r.type,r.depth]);
  const index=rows=>{
    const map=new Map(rows.map(r=>[key(r),r]));
    assert.equal(map.size,rows.length,'Duplicate input');
    return map;
  };
  const a=index(before),b=index(after);
  assert.deepEqual(new Set(b.keys()),new Set(a.keys()),'Inputs must match');
  const common=[...a.keys()].filter(k=>a.get(k).steered&&b.get(k).steered);
  const held=r=>r.steadyMs>=1000;
  const stats=(rows,map)=>({
    runs:rows.length,shown:rows.filter(r=>r.paired>0).length,
    drift:rows.filter(r=>r.ringDrift>.001).length,
    entered:rows.filter(r=>r.insideCount>0).length,
    steady:rows.filter(held).length,check:rows.filter(r=>r.checkMs>=1000).length,
    moved:rows.filter(r=>r.steered).length,afterMove:rows.filter(r=>r.reach).length,
    commonMoved:common.length,commonAfter:common.filter(k=>map.get(k).reach).length,
    fastJumps:rows.reduce((n,r)=>n+r.jumps+r.returns,0),
    jumps:rows.reduce((n,r)=>n+r.normalJumps+r.normalReturns,0)
  });
  return {before:stats(before,a),after:stats(after,b),
    gained:[...a.keys()].filter(k=>!held(a.get(k))&&held(b.get(k))).length,
    lost:[...a.keys()].filter(k=>held(a.get(k))&&!held(b.get(k))).length};
}

async function load(root){
  const result=[];
  let first;
  for(const engine of ['chromium','webkit']){
    const dir=resolve(root,engine),ids=new Set();
    for(const file of await readdir(dir)){
      if(!file.endsWith('.json')||file==='score-follow.json')continue;
      const d=JSON.parse(await readFile(resolve(dir,file),'utf8'));
      assert.equal(file,String(d.id)+'.json');
      assert.equal(d.depth,false,'Compare panning separately from simulated zoom');
      ids.add(d.id);
      result.push({...scoreFollow(d),engine,type:d.type,depth:d.depth});
    }
    if(first)assert.deepEqual(ids,first,'Both engines need the same clips');
    first=ids;
  }
  return result;
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  const [before,after]=process.argv.slice(2);
  assert.ok(before&&after&&resolve(before)!==resolve(after),'Provide two different build result folders');
  console.table(compareFollow(await load(before),await load(after)));
}
