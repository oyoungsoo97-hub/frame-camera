// Only consume observations after playback. Never inject boxes or points.
import {readFile,writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';
import {drawn} from './score-live.mjs';
import {transitions} from './score-video.mjs';

export const members=r=>drawn(r)&&r.phase!=='portrait'?
  (r.subjects??[]).filter(([label,x,y,w,h,source,lost])=>!lost&&w>0&&h>0&&x>0&&x<1&&y>0&&y<1):[];
export function checkPair(r,pair){
  const found=members(r);
  const hits=(o,[l,t,b,d])=>o[1]>=l&&o[2]>=t&&o[1]<=b&&o[2]<=d;
  return found.some(a=>hits(a,pair[0])&&found.some(b=>a!==b&&hits(b,pair[1])));
}
export function scoreObjects(data,c){
  const a=data.readings,correct=r=>drawn(r)&&r.phase!=='portrait'&&!['Distant person','Group'].includes(r.subject);
  const distances=transitions(a),fine=transitions(data.detail);
  const multiple=a.filter(r=>correct(r)&&members(r).length>=2);
  const model=multiple.filter(r=>members(r).filter(o=>o[0]!=='region').length>=2);
  const primary=multiple.filter(r=>members(r).filter(o=>o[0]!=='region').length>=1);
  const positions=a.filter(r=>correct(r)&&r.dot&&r.ring);
  const travel=positions.reduce((max,r)=>Math.max(max,Math.hypot(...r.dot.map((v,i)=>v-positions[0].dot[i]))),0);
  let switches=0,gap=0,streak=0,backs=0,lastText,prevText,at,reverse=0;
  a.forEach((v,i)=>{
    const text=correct(v)?v.text:'';
    if(text&&lastText&&text!==lastText){
      switches++;
      if(text===prevText&&v.t-at<900)backs++;
      prevText=lastText;at=v.t;
    }
    if(text)lastText=text;
    streak=text?0:streak+1;gap=Math.max(streak,gap);
    if(i<2||!v.dot||!a[i-1].dot||!a[i-2].dot)return;
    const diff=(p,q)=>p.dot.map((x,j)=>x-q.dot[j]);
    const d=diff(v,a[i-1]),e=diff(a[i-1],a[i-2]);
    if(Math.min(Math.hypot(...d),Math.hypot(...e))>.01&&d[0]*e[0]+d[1]*e[1]<0)reverse++;
  });
  const snapshots=c.pairs?.map((pair,i)=>{
    const t=c.duration*1000*[.2,.5,.8][i];
    const sample=a.reduce((p,r)=>Math.abs(r.t-t)<Math.abs(p.t-t)?r:p);
    return {t:sample.t,match:checkPair(sample,pair),sample:members(sample).map(([label,x,y])=>[label,x,y])};
  });
  return {id:c.id,name:c.name,expected:!!c.pairs,n:a.length,shown:a.filter(correct).length,
    first:a.find(correct)?.t??null,points:positions.length,travel,
    personMode:a.filter(r=>r.phase==='portrait'||['Distant person','Group'].includes(r.subject)).length,
    multi:multiple.length,model:model.length,assisted:primary.length-model.length,regions:multiple.length-primary.length,
    t0:multiple[0]?.t??null,taps:data.taps,calls:data.calls,changes:switches,backs,reverse,maxMissingSamples:gap,
    portrait:a.filter(r=>r.phase==='portrait').length,signatureCount:new Set(a.map(r=>r.signature)).size,
    slow:a.filter((r,i)=>i&&r.t-a[i-1].t>200).length,
    ...distances,fine,snapshots};
}
export function validate(row){
  assert.ok(row.calls===1&&row.taps===0&&row.signatureCount>.65*row.n,row.id+' camera');
  assert.ok(row.n>=35&&row.shown>=row.n*.70&&row.pairs>=10&&row.fine.pairs>row.pairs,row.id+' guide coverage');
  assert.equal(row.jumps+row.fine.jumps+row.relocations+row.fine.relocations,0,row.id+' visible motion');
  // A locked-off single-subject control can legitimately stay centred.
  if(row.expected)assert.ok(row.travel>.002,row.id+' motion response');
  if(row.expected)assert.ok(row.multi>=row.n*.50&&row.snapshots.some(s=>s.match),row.id+' two targets');
  else assert.equal(row.multi,0,row.id+' negative control');
}
// Additional release checks, on top of the original motion/coverage checks.
export function validateRelease(row){
  validate(row);
  assert.equal(row.personMode,0,row.id+' false portrait');
  assert.equal(row.reverse,0,row.id+' small reversal');
  assert.equal(row.backs,0,row.id+' cue switchback');
  if(row.expected){
    assert.equal(row.snapshots.length,3,row.id+' checkpoints');
    for(const s of row.snapshots)assert.ok(s.match,row.id+' missed pair at '+s.t+' ms');
  }
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  const dir=process.env.FRAME_VIDEO_DIR,clips=JSON.parse(await readFile(resolve(dir,'clips.json')));
  const labels=JSON.parse(await readFile(new URL('./table-scenes.json',import.meta.url)));
  const failures=[];
  for(const path of process.argv.slice(2)){
    const results=[];
    for(const c of clips){
      assert.ok(Object.hasOwn(labels,c.id));
      const data=JSON.parse(await readFile(resolve(path,c.id+'.json')));
      assert.equal(data.id,c.id);assert.ok(data.readings.at(-1).source>=c.duration*c.fps-4);
      const r=scoreObjects(data,{...c,pairs:labels[c.id]});
      console.log(path.split('/').at(-1),r.id,r.shown+'/'+r.n,r.multi,r.model,r.assisted,r.regions,
        r.snapshots?.map(s=>+s.match).join('')??'-','portrait',r.portrait,'jump',r.jumps,r.relocations,r.fine.jumps,r.fine.relocations,'cue',r.changes,r.backs,'reverse',r.reverse);
      results.push(r);
      try{(process.env.FRAME_TABLE_RELEASE==='1'?validateRelease:validate)(r);}catch(e){failures.push(path+' '+e.message.split('\n')[0]);}
    }
    await writeFile(resolve(path,'object-score.json'),JSON.stringify(results,null,2));
  }
  if(failures.length){console.log('Outside targets',failures);if(process.env.FRAME_LIVE_ASSERT==='1'||process.env.FRAME_TABLE_RELEASE==='1')process.exitCode=1;}
}
