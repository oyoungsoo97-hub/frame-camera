// Score actual on-screen samples. Unavailable measurements stay null.
import {readFile,writeFile,readdir} from 'node:fs/promises';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';
const distance=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
const mean=a=>a.reduce((s,n)=>s+n,0)/a.length;
const visibleMarks=r=>!!(r.dot&&r.ring);
export const drawn=r=>r.shown&&!!r.text&&(r.phase==='portrait'?
  r.detected&&['pan','vertical','distance','position','portrait','pose','framed','ready','steady'].includes(r.kind)
    &&(!['pan','vertical'].includes(r.kind)||visibleMarks(r)):
  r.phase==='aim'?visibleMarks(r):['zoom','finish','level'].includes(r.phase)&&r.marks);
// Approximate visual zones in the unshifted 3:4 crop, not semantic labels from the app.
// Sunrise/ridge, lake edge, reflected lights, lit facade, wheel, antenna, city, two towers.
const zones={25:[.15,.85,.25,.7],26:[.12,.88,.25,.74],28:[.33,.68,.26,.75],29:[.21,.82,.39,.69],
  30:[.28,.72,.24,.68],31:[.58,.85,.22,.85],32:[.12,.88,.34,.82],33:[.69,.87,.02,.56],34:[.27,.46,.02,.64]};
function matches(d,r){
  if(!drawn(r))return false;
  const [dx,dy]=r.off;
  if(d.type==='landscape'){
    if(r.phase==='portrait'||['Distant person','Group'].includes(r.subject))return false;
    if(!r.focus)return r.subject==='horizon'&&r.phase==='level';
    const [l,h,t,b]=zones[d.id],x=r.focus[0]+dx,y=r.focus[1]+dy;
    return x>=l&&x<=h&&y>=t&&y<=b;
  }
  if(!r.focus)return false;
  const m=d.motion,b=d.box,x=(b.x*m.w-m.left)/m.fw-dx,y=(b.y*m.h-m.top)/m.fh-dy;
  if(d.type==='distant'&&r.subject==='Distant person')return distance([x,y],r.focus)<.10;
  // Labels are near the eyes in the original, landmark 0 is the nose.
  return r.phase==='portrait'&&distance([x,y],r.focus)<(d.type==='face'?.22:.13);
}
export function score(d){
  assert.equal(d.taps,0);assert.equal(d.calls,1);
  const a=d.readings,good=a.map(r=>matches(d,r));
  const ok=a.filter((_,i)=>good[i]),shown=a.filter(drawn);
  const row={id:d.id,name:d.name,type:d.type,n:a.length,observed:a.at(-1).t,
    valid:ok.length,visible:shown.length,coverage:ok.length/a.length,
    first:ok[0]?.t??null,dots:ok.filter(visibleMarks).length,changes:0,reversals:0,
    lost:0,gaps:0,wrong:shown.length-ok.length,compared:0,validPairs:0,jump5:0,jump10:0,valid5:0,valid10:0,
    reacquire5:0,max:null};
  let last;
  for(let i=0;i<a.length;i++){
    const r=a[i],p=a[i-1];
    if(!p){if(visibleMarks(r))last=r;continue;}
    if(p.text!==r.text)row.changes++;
    if(good[i-1]&&!good[i])row.lost++;
    if(r.t-p.t>200)row.gaps++;
    if(drawn(p)&&drawn(r)&&['←→','→←','↑↓','↓↑'].includes(p.arrow+r.arrow))row.reversals++;
    if(!visibleMarks(r))continue;
    if(last){
      const step=Math.max(distance(r.dot,last.dot),distance(r.ring,last.ring));
      if(p!==last){if(step>.05)row.reacquire5++;}
      else{
        row.compared++;row.max=Math.max(row.max??0,step);
        if(step>.05)row.jump5++;if(step>.10)row.jump10++;
        if(good[i-1]&&good[i]){
          row.validPairs++;if(step>.05)row.valid5++;if(step>.10)row.valid10++;
        }
      }
    }
    last=r;
  }
  // Estimate subject displacement from the stable intervals surrounding the pan.
  const before=ok.filter(r=>r.focus&&r.t>=1800&&r.t<=2950);
  const after=ok.filter(r=>r.focus&&r.t>=4650&&r.t<=5450);
  row.response=null;
  if(before.length>=3&&after.length>=3){
    const response=(a,b,key)=>{
      const shift=f=>mean(b.map(f))-mean(a.map(f));
      const actual=shift(r=>r[key][0]),expected=-shift(r=>r.off[0]);
      return {actual,expected,matched:actual*expected>0&&Math.abs(actual-expected)<Math.min(.035,.65*Math.abs(expected))};
    };
    row.response=response(before,after,'focus');
    const left=before.filter(visibleMarks),right=after.filter(visibleMarks);
    if(left.length>=3&&right.length>=3)row.display=response(left,right,'dot');
  }
  return row;
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  for(const path of process.argv.slice(2)){
    const list=[];
    for(const f of (await readdir(path)).filter(f=>/^\d+\.json$/.test(f))){
      const d=JSON.parse(await readFile(resolve(path,f),'utf8'));list.push(score(d));
    }
    list.sort((a,b)=>a.id-b.id);
    await writeFile(resolve(path,'score.json'),JSON.stringify(list,null,2));
    const sum=k=>list.reduce((s,r)=>s+r[k],0);
    console.log(path,JSON.stringify({cases:list.length,acquired:list.filter(r=>r.valid>0).length,
      cover80:list.filter(r=>r.coverage>=.8).length,pan:list.filter(r=>r.response?.matched).length,
      measured:list.filter(r=>r.response).length,dotCases:list.filter(r=>r.validPairs>0).length,
      dotFollow:list.filter(r=>r.display?.matched).length,dotMeasured:list.filter(r=>r.display).length,
      ...Object.fromEntries(['n','valid','dots','visible','wrong','lost','changes','compared','jump5','jump10','validPairs','valid5','valid10','reacquire5','reversals','gaps'].map(k=>[k,sum(k)]))}));
    if(process.env.FRAME_LIVE_ASSERT==='1'){
      assert.equal(list.length,35);assert.equal(new Set(list.map(r=>r.id)).size,35);
      for(const row of list){
        assert.ok(row.n>=42&&row.coverage>=.75&&row.first<=1400&&row.response?.matched,JSON.stringify(row));
        assert.equal(row.jump10,0,JSON.stringify(row));
      }
      assert.ok(list.filter(r=>r.validPairs>=10).length>=27);
    }
  }
}
