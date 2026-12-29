// Use the finder the simulated photographer actually saw. A plan or an
// internal "aligned" flag alone does not count as a visible result.
import {readFile,writeFile,readdir} from 'node:fs/promises';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';
import {transitions} from './score-video.mjs';

const pair=r=>!!(r.dot&&r.ring);
const offset=p=>Math.hypot(p[0]-.5,p[1]-.5);
// Measure small movements as well as large jumps. A missing marker breaks
// the series. Never bridge a check, a camera interruption or a hidden cue.
export function dotMotion(rows,width=393,height=524){
  const pixels=(a,b)=>Math.hypot((a[0]-b[0])*width,(a[1]-b[1])*height);
  let pairs=0,steps=0,exits=0,pathPx=0,durationMs=0,last=null;
  for(const row of rows){
    if(!row.shown||!pair(row)){last=null;continue;}
    pairs++;
    const dt=last&&row.t-last.t;
    if(dt>0&&dt<=200){
      steps++;durationMs+=dt;pathPx+=pixels(row.dot,last.dot);
      if(pixels(last.dot,last.ring)<=11&&pixels(row.dot,row.ring)>11)exits++;
    }
    last=row;
  }
  return {pairs,steps,exits,pathPx,durationMs};
}
export function scoreFollow(d){
  const rows=d.readings;
  assert.ok(d.follow&&d.calls===1&&d.taps===0&&rows.length>=35,d.id+' input');
  assert.ok(new Set(rows.map(r=>r.signature)).size>=rows.length*.65,d.id+' frozen');
  const people=d.type==='person'||d.type==='crowd';
  let run=0,best=0,ready=0,readyBest=0,first=null,moved=false,reach=false;
  let previous=null,off=0,wrong=0,valid=0,center=0,limit=0;
  let start=null,steadyMs=0,checkStart=null,checkMs=0,paired=0,insideCount=0;
  let approach=null,steered=false,afterStart=null,afterMs=0,insideMs=0,insideStart=null;
  for(const r of rows){
    const human=r.phase==='portrait'||['Group','Distant person'].includes(r.subject);
    const visible=r.shown&&!!r.text&&(pair(r)||r.check||r.ready);
    const usable=visible&&people===human;
    if(visible&&!usable)wrong++;
    if(usable)valid++;
    if(Math.max(...r.pan.map(Math.abs))>=.21999)limit++;
    if(pair(r)){
      center=Math.max(center,offset(r.ring));
      off=Math.max(off,Math.hypot(r.dot[0]-r.ring[0],r.dot[1]-r.ring[1]));
    }
    if(Math.hypot(...r.pan)>.01)moved=true;
    const inside=pair(r)&&Math.hypot((r.dot[0]-r.ring[0])*393,(r.dot[1]-r.ring[1])*524)<=11;
    const check=!!(r.check&&['finish','zoom'].includes(r.phase)||
      r.phase==='portrait'&&r.ready&&r.detected);
    if(previous&&r.t-previous.t>200){
      run=ready=0;
      start=checkStart=afterStart=insideStart=null;
    }
    // Separate a centred start from an actual approach. Require the
    // camera to advance along a visible off-centre instruction first.
    if(usable&&pair(r)){
      paired++;
      if(inside)insideCount++;
      else if(!approach&&r.t>=700){
        const [x,y]=r.dot.map((v,i)=>v-r.ring[i]);
        const d=Math.hypot(x,y);
        approach={at:r.t,pan:r.pan,dir:[x/d,y/d]};
      }
    }
    if(approach&&!steered){
      if(r.t-approach.at>700)approach=null;
      else if(r.pan.reduce((s,n,i)=>s+(n-approach.pan[i])*approach.dir[i],0)>.01)steered=true;
    }
    const matched=usable&&(inside||check);
    run=matched?run+1:0;
    ready=usable&&check?ready+1:0;
    start=matched?start??r.t:null;
    checkStart=ready?checkStart??r.t:null;
    afterStart=matched&&steered?afterStart??r.t:null;
    insideStart=usable&&inside?insideStart??r.t:null;
    if(start!=null)steadyMs=Math.max(steadyMs,r.t-start);
    if(checkStart!=null)checkMs=Math.max(checkMs,r.t-checkStart);
    if(afterStart!=null)afterMs=Math.max(afterMs,r.t-afterStart);
    if(insideStart!=null)insideMs=Math.max(insideMs,r.t-insideStart);
    if(steadyMs>=1000){
      first??=r.t;
      if(afterMs>=1000)reach=true;
    }
    best=Math.max(best,run);readyBest=Math.max(readyBest,ready);previous=r;
  }
  const fast=transitions(d.detail),normal=transitions(rows);
  return {id:d.id,name:d.name,n:rows.length,valid,wrong,limit,moved,best,readyBest,reach,first,motion:dotMotion(rows),
    paired,insideCount,insideMs,steadyMs,checkMs,steered,afterMs,
    normalJumps:normal.jumps,normalReturns:normal.relocations,
    maxOffset:off,ringDrift:Math.max(center,...d.detail.filter(pair).map(r=>offset(r.ring))),
    jumps:fast.jumps,returns:fast.relocations};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  for(const path of process.argv.slice(2)){
    const list=[];
    for(const file of (await readdir(path)).filter(f=>f.endsWith('.json')&&f!=='score-follow.json').sort()){
      const score=scoreFollow(JSON.parse(await readFile(resolve(path,file))));
      list.push(score);
      const {id,best,readyBest,moved,ringDrift,jumps,returns,wrong,limit}=score;
      console.log(id,best,readyBest,moved?'pan':'still',ringDrift.toFixed(3),jumps,returns,wrong,limit);
    }
    assert.ok(list.length);
    console.log(path,list.filter(r=>r.steadyMs>=1000).length,'of',list.length,'including',list.filter(r=>r.reach).length,'after motion');
    await writeFile(resolve(path,'score-follow.json'),JSON.stringify(list,null,2));
  }
}
