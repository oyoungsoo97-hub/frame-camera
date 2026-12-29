// FRAME compares the photos *inside* a burst. Differences between two
// exposures can be a new expression, a moving subject or a camera pan.
const clamp=n=>Math.max(0,Math.min(1,n));
const finite=Number.isFinite;

// Estimate detail from a single small luminance plane. A useful edge has
// a consistent slope on neighbouring scanlines. Compare its central
// transition with a wider span on both sides. Suppress uncorrelated grain
// using the typical diagonal residual of adjacent 2x2 blocks.
export function detailReading(gray,w,h){
  const hist=new Uint32Array(256);
  let dark=0,bright=0,n=0;
  for(let y=0;y<h-1;y+=2)for(let x=0;x<w-1;x+=2){
    const j=y*w+x;
    const cross=gray[j]+gray[j+w+1]-gray[j+1]-gray[j+w];
    hist[Math.min(255,Math.round(Math.abs(cross)))]++;
    if(gray[j]<5)dark++;
    if(gray[j]>250)bright++;
    n++;
  }
  let floor=0,left=n/2;
  while(floor<255&&(left-=hist[floor])>0)floor++;
  const threshold=Math.max(9,floor*2.35);
  const energy=[0,0],weight=[0,0];
  for(let row=2;row<h-2;row++)for(let col=2;col<w-2;col++){
    const j=row*w+col;
    for(let axis=0;axis<2;axis++){
      const d=axis?w:1,s=axis?1:w;
      const edge=gray[j+d]-gray[j];
      if(Math.abs(edge)<threshold)continue;
      const parallel=(gray[j-s+d]+gray[j+s+d]-gray[j-s]-gray[j+s])/2;
      if(parallel*edge<=0||Math.abs(parallel)<threshold*.65)continue;
      const core=Math.abs(edge+parallel)/2;
      const halo=Math.abs(gray[j]-gray[j-d])+Math.abs(gray[j+2*d]-gray[j+d]);
      if(halo>core*2.8)continue;
      const confidence=Math.min(core,56);
      energy[axis]+=confidence*core/(core+halo);
      weight[axis]+=confidence;
    }
  }
  const axes=weight.map((v,i)=>v>Math.max(135,n*.12)?energy[i]/v:null).filter(finite);
  // Textureless skies and dark walls have no measurable edge.
  const detail=axes.length?Math.round(100*axes.reduce((a,b)=>a+b)/axes.length):null;
  return {detail,clipping:n?Math.round(100*Math.max(dark,bright)/n):0};
}

export function readEyes(result){
  let faces=0,open=0,closed=0,uncertain=0,smiles=0;
  for(const [i,points] of (result?.faceLandmarks??[]).entries()){
    const xs=points.map(p=>p.x),ys=points.map(p=>p.y);
    if(!(Math.max(...xs)-Math.min(...xs)>=.045&&Math.max(...ys)-Math.min(...ys)>=.045))continue;
    faces++;
    const cats=result.faceBlendshapes?.[i]?.categories;
    const get=key=>cats?.find(c=>c.categoryName===key)?.score;
    const l=get('eyeBlinkLeft'),r=get('eyeBlinkRight');
    if(!finite(l)||!finite(r)){uncertain++;continue;}
    const smile=Math.min(get('mouthSmileLeft')??0,get('mouthSmileRight')??0);
    const high=Math.max(l,r);
    if(high<.35)open++;
    else if(smile>.58&&high<.79&&Math.abs(l-r)<.24){smiles++;uncertain++;}
    else if(high>.55)closed++;
    else uncertain++;
  }
  // Smile ambiguity is useful for ranking, never proof of open eyes.
  return {faces,open,closed,uncertain,smiles,eyes:closed?'closed':open&&open===faces?'open':'unknown'};
}

function participant(q){
  if(q.faces>0)return q;
  if(q.eyes==='open'||q.eyes==='closed')return {faces:1,open:+(q.eyes==='open'),closed:+(q.eyes==='closed')};
  return {faces:0,open:0,closed:0};
}

// No pixel buffers or coordinates in the decision returned to storage.
export function compareBurst(frames){
  if(!frames.length)return {winner:-1,reason:null};
  const qualities=frames.map(f=>f.quality??{});
  const people=qualities.map(participant);
  const count=Math.max(...people.map(p=>p.faces));
  const composition=qualities.every(q=>finite(q.framing?.score));
  const faceFocus=qualities.every(q=>finite(q.faceDetail)&&q.faces===count);
  const measured=qualities.some(q=>finite(q.detail));
  const rows=qualities.map((q,i)=>{
    const p=people[i];
    const sharp=clamp(Math.log1p(Math.max(0,q.sharpness||0))/9);
    const detail=faceFocus?q.faceDetail:finite(q.detail)?q.detail:measured?32:null;
    const confidence=detail==null?sharp:.86*detail/100+.14*sharp;
    const expression=count?(p.open+.6*(p.smiles||0)+.25*((p.uncertain||0)-(p.smiles||0))-.75*p.closed)/count:0;
    const missed=count?1-p.faces/count:0;
    const frame=composition?clamp(q.framing.score):0;
    // A small tie-breaker only. The first shot has no previous frame
    // and must not automatically look steadier than the next two.
    const movement=finite(q.motion)?clamp(q.motion/25):.5;
    const clip=clamp(((q.clipping||0)-12)/65);
    const parts={
      expression:48*expression-22*missed,
      focus:54*confidence,
      composition:22*frame-(frames[i].marginWarning?6:0),
      exposure:-12*clip,
      stability:-2.4*movement
    };
    return {i,parts,score:Object.values(parts).reduce((a,b)=>a+b,0)};
  }).sort((a,b)=>b.score-a.score||a.i-b.i);
  const [best,other]=rows;
  if(!other)return {winner:best.i,reason:null};
  const margin=key=>best.parts[key]-other.parts[key];
  const strongest=['expression','focus','composition','exposure'].sort((a,b)=>margin(b)-margin(a))[0];
  const reason=best.score-other.score<1.6||margin(strongest)<1.5?'similar':
    strongest==='expression'?(count>1?'group':'eyes'):strongest==='focus'&&faceFocus?'face':strongest;
  return {winner:best.i,reason};
}

export function pickNote(key){
  return ({
    group:'More of the group appears ready.',
    eyes:'A clearer view of the eyes.',
    face:'Finer detail on the face.',
    focus:'Finer detail in this shot.',
    exposure:'More detail in the lights and shadows.',
    composition:'More room around the subject.',
    similar:'Very similar shots. Pick your favourite.'
  })[key]??'';
}

// A manual choice supersedes the suggestion without modifying the other photos.
// Preserve the suggestion as a fallback after an undo or deletion.
export function burstPicks(photos){
  const picks=new Map();
  for(const photo of photos){
    if(!photo.burstId||(!photo.bestPick&&!photo.pickedAt))continue;
    const prev=picks.get(photo.burstId);
    if(!prev||(prev.pickedAt||0)<(photo.pickedAt||0))picks.set(photo.burstId,photo);
  }
  return picks;
}
