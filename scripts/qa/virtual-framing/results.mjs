import fs from 'node:fs/promises';
import assert from 'node:assert/strict';
import cases from './cases.mjs';
import {assess} from './measure.mjs';
import {pathToFileURL} from 'node:url';

const work=process.env.FRAME_QA_DIR||'artifacts/v19';
export async function readTrial(baseline,updated){
  const rows=[];
  for(const c of cases){
    const id=String(c.id).padStart(2,'0');
    const [old,now]=await Promise.all([baseline,updated].map(async label=>{
      assert.match(label,/^[a-zA-Z0-9_-]+$/);
      const r=JSON.parse(await fs.readFile(work+'/'+label+'/'+id+'.json'));
      assert.equal(r.id,c.id);assert.deepEqual(r.errors,[]);
      for(const row of r.trace)assert.deepEqual(row.review,assess(c,row.f));
      return r;
    }));
    assert.equal(old.engine,now.engine);
    assert.deepEqual(old.trace[0].f,now.trace[0].f);
    const stages=[old.trace[0],old.trace.at(-1),now.trace.at(-1)].map(t=>t.review);
    rows.push({id,c,stages,old,now});
  }
  return rows;
}
export function summarize(rows){
  const scored=rows.filter(r=>r.stages[0].pass!==null);
  const stages=[0,1,2].map(i=>{
    const reviews=scored.map(r=>r.stages[i]);
    return {pass:reviews.filter(v=>v.pass===4).length,
      checks:[0,1,2,3].map(k=>reviews.filter(v=>v.checks[k]).length),
      clipped:reviews.filter(v=>v.clipped).length,total:reviews.reduce((s,v)=>s+v.pass,0)};
  });
  const compare=(i,j)=>[1,0,-1].map(n=>scored.filter(r=>Math.sign(r.stages[j].pass-r.stages[i].pass)===n).length);
  return {n:scored.length,stages,vsStart:compare(0,2),vsOld:compare(1,2),oldVsStart:compare(0,1),
    stalls:['old','now'].map(key=>scored.filter(r=>['loop','limit'].includes(r[key].reason)).map(r=>r.id)),
    boundary:scored.filter(r=>r.now.reason==='boundary').map(r=>r.id),
    controls:rows.filter(r=>r.stages[0].pass===null).map(r=>r.now.reason)};
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  console.log(JSON.stringify(summarize(await readTrial(...process.argv.slice(2)))));
}
