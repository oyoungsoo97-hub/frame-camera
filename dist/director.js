// Image-plane registration. Only downsampled luma is compared. The reference stays in memory.
import {formatDistance} from './metric-guide.js?v=34';
export const SIDE = 64;
export function fingerprint(source) {
  const c = document.createElement('canvas');
  c.width = c.height = SIDE;
  const ctx = c.getContext('2d', {willReadFrequently:true});
  ctx.drawImage(source,0,0,SIDE,SIDE);
  const rgba = ctx.getImageData(0,0,SIDE,SIDE).data;
  return Float32Array.from({length:SIDE*SIDE}, (_,i) =>
    .213*rgba[4*i]+.715*rgba[4*i+1]+.072*rgba[4*i+2]);
}

export function matchBackground(reference, live, target=.5) {
  if (!reference || !live) return null;
  // Vote across textured patches so that a new person entering the scene is an outlier.
  const votes=[];
  for(let y=10;y<=46;y+=12)for(let x=10;x<=46;x+=12){
    if (Math.abs((x+4)/SIDE-target)<.14 && y>=20) continue;
    let a=0,aa=0;
    for(let i=0;i<64;i++){
      const v=reference[(y+(i>>3))*SIDE+x+(i&7)]; a+=v; aa+=v*v;
    }
    const variance=aa-a*a/64;
    if(variance<64*7*7) continue;
    let best=-1,bx=0,by=0,peaks=[];
    for(let dy=-9;dy<=9;dy++)for(let dx=-9;dx<=9;dx++){
      let b=0,bb=0,ab=0;
      for(let j=0;j<8;j++){
        const start=(y+j)*SIDE+x,offset=dy*SIDE+dx;
        for(let i=start;i<start+8;i++){
          const v=live[i+offset];b+=v;bb+=v*v;ab+=v*reference[i];
        }
      }
      const vb=bb-b*b/64;
      if(vb<64*4*4)continue;
      const score=(ab-a*b/64)/Math.sqrt(variance*vb);
      if(score>.66)peaks.push([score,dx,dy]);
      if(score>best){best=score;bx=dx;by=dy;}
    }
    if(best<.77||peaks.some(([s,u,v])=>s>best-.035&&Math.hypot(u-bx,v-by)>2.1))continue;
    votes.push({x:bx,y:by});
  }
  const cluster=votes.map(p=>votes.filter(q=>Math.hypot(p.x-q.x,p.y-q.y)<=1.5))
    .sort((a,b)=>b.length-a.length)[0];
  if(!cluster||cluster.length<3||cluster.length<votes.length*.6)return null;
  const median=key=>cluster.map(p=>p[key]).sort((a,b)=>a-b)[Math.floor(cluster.length/2)];
  const dx=median('x'),dy=median('y');
  return {dx,dy,aligned:Math.abs(dx)<=1&&Math.abs(dy)<=1,support:cluster.length};
}

export function handoffCue(match,mirror,personCue){
  const cue={kind:'match',detected:false,metrics:[],ready:false,adjustments:null,
    detail:'Line up the background with the faded reference. Keep the same zoom.'};
  if(!match)return {...cue,arrow:'◎',instruction:'Match the faded edges by eye.'};
  if(!match.aligned){
    const x=mirror?-match.dx:match.dx,y=match.dy;
    const [arrow,instruction]=Math.abs(x)>=Math.abs(y)
      ? x>0?['→','Pan right a little.']:['←','Pan left a little.']
      : y>0?['↓','Tilt down a little.']:['↑','Tilt up a little.'];
    return {...cue,arrow,instruction};
  }
  if(!personCue.detected)return {...cue,kind:'stand',arrow:'◎',instruction:'Stand at the marker.',detail:'The background matches. Keep the phone still.'};
  if(personCue.ready)return {...personCue,arrow:'✓',instruction:'Looks good. Tap the shutter.',
    detail:'The background matches. Keep the phone still.'};
  // Do not undo a background match by telling the photographer to walk or tilt.
  const depth=personCue.adjustments?.depth;
  if(personCue.kind==='distance'&&depth){
    if(depth.direction==='unknown')return {...personCue,kind:'stand'};
    const back=depth.direction==='back';
    const meters=personCue.metric?.depth;
    const instruction=Number.isFinite(meters)?(back?'Move away from the phone':'Move toward the phone')+' · '+formatDistance(meters)
      :back?'Take a step away from the phone.':'Take a step toward the phone.';
    return {...personCue,kind:'stand',arrow:back?'−':'+',
      instruction,
      detail:'The background matches. Keep the phone still.'};
  }
  if(personCue.kind==='vertical')return {...personCue,kind:'stand',arrow:'◎',
    instruction:'Check the space above your head.',detail:'The background matches. Adjust the frame if needed.'};
  return personCue;
}

export const sequences=[
 {id:'journey',title:'A day away',description:'Place, movement, expression.',film:'gold200',
  shots:[['travel','relax',.66,'Leave room for the view.'],['full','step',.38,'Take a small step.'],['portrait','hands',.50,'Bring your hands together.']]},
 {id:'profile',title:'Portrait study',description:'Three sides of one person.',film:'portrait400',
  shots:[['full','relax',.50,'Let your arms fall naturally.'],['portrait','hip',.60,'Rest a hand on your hip.'],['portrait','wave',.40,'Wave beside your face.']]},
 {id:'street',title:'City in silver',description:'Strong shapes in black and white.',film:'silverdelta',
  shots:[['travel','hip',.35,'Frame the street beside you.'],['full','step',.5,'Step into the light.'],['portrait','relax',.62,'Relax your shoulders.']]}
];
export function suggestFilm(canvas,person=false){
  const p=canvas.getContext('2d').getImageData(0,0,canvas.width,canvas.height).data;
  let dark=0,bright=0,green=0,warm=0;
  for(let i=0;i<p.length;i+=4){
    const r=p[i],g=p[i+1],b=p[i+2],y=(r*54+g*183+b*19)/256;
    if(y<55)dark++; if(y>215)bright++;
    if(g>r*1.12&&g>b*1.1)green++; if(r>b+35)warm++;
  }
  const n=p.length/4;
  if(dark>n*.54)return ['night800t','Low light'];
  if(bright>n*.23&&dark>n*.18)return ['cinema500t','Strong contrast'];
  if(person)return ['portrait400','Person in frame'];
  if(green>n*.25)return ['natural100f','Green tones'];
  if(warm>n*.32)return ['gold200','Warm tones'];
  return ['chrome100','Daylight color'];
}
