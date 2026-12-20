// Score the rendered UI. A stationary or missing overlay cannot pass.
import {readFile,writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';
import {drawn} from './score-live.mjs';

const visible=r=>!!(r.dot&&r.ring);
const delta=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
export function transitions(samples){
  const pairs={pairs:0,jumps:0,returns:0,relocations:0,max:0,events:[]};
  let prev=-1;
  for(const [i,r] of samples.entries()){
    if(!visible(r))continue;
    if(prev>=0){
      const p=samples[prev],reappeared=prev!==i-1;
      const step=Math.max(delta(p.dot,r.dot),delta(p.ring,r.ring));
      if(reappeared)pairs.returns++;
      else{pairs.pairs++;pairs.max=Math.max(pairs.max,step);}
      if(step>.05){
        if(reappeared)pairs.relocations++;else pairs.jumps++;
        pairs.events.push({from:p.t,to:r.t,step,reappeared});
      }
    }
    prev=i;
  }
  return pairs;
}

export function classification(r,type){
  if(!drawn(r))return 0;
  const people=r.phase==='portrait'||['Distant person','Group'].includes(r.subject);
  return people===(type!=='landscape')?2:1;
}
export function videoScore(d){
  assert.equal(d.calls,1);assert.equal(d.taps,0);
  const a=d.readings,correct=a.filter(r=>classification(r,d.type)===2);
  const validPoints=correct.filter(visible);
  const spread=validPoints.reduce((max,r)=>Math.max(max,delta(r.dot,validPoints[0].dot)),0);
  return {id:d.id,name:d.name,type:d.type,n:a.length,distinct:new Set(a.map(r=>r.signature)).size,
    first:correct[0]?.t??null,shown:a.filter(drawn).length,matched:correct.length,points:a.filter(visible).length,
    matchedPoints:validPoints.length,spread,changes:a.slice(1).filter((r,i)=>r.text!==a[i].text).length,
    longIntervals:a.slice(1).filter((r,i)=>r.t-a[i].t>200).length,...transitions(a),fine:transitions(d.detail)};
}

export function verifyVideo(row){
  const reason=JSON.stringify(row);
  assert.ok(row.distinct>=row.n*.7&&row.n>=35&&row.longIntervals===0,reason);
  assert.ok(row.first!=null&&row.first<=1600&&row.matched>=row.n*.70,reason);
  assert.ok(row.matchedPoints>=15&&row.spread>.015&&row.pairs>=12,reason);
  assert.ok(row.fine.pairs>row.pairs,reason);
  assert.equal(row.jumps+row.relocations+row.fine.jumps+row.fine.relocations,0,reason);
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  const manifest=JSON.parse(await readFile(resolve(process.env.FRAME_VIDEO_DIR,'clips.json')));
  assert.ok(manifest.length&&new Set(manifest.map(c=>c.id)).size===manifest.length);
  for(const folder of process.argv.slice(2)){
    const rows=[];
    for(const c of manifest){
      assert.match(c.id,/^[a-z0-9_-]+$/i);
      const d=JSON.parse(await readFile(resolve(folder,c.id+'.json')));
      assert.equal(c.id,d.id);assert.equal(c.type,d.type);
      assert.ok(d.readings.at(-1).source>=c.duration*(c.fps??16)-4);
      const row=videoScore(d);
      rows.push(row);
      console.log(folder,row.id,row.matched+'/'+row.n,row.first,row.matchedPoints,row.spread.toFixed(3),
        row.jumps+'/'+row.pairs,row.relocations+'/'+row.returns,row.fine.jumps,row.fine.relocations);
    }
    await writeFile(resolve(folder,'score.json'),JSON.stringify(rows,null,2));
    if(process.env.FRAME_LIVE_ASSERT==='1')rows.forEach(verifyVideo);
  }
}
