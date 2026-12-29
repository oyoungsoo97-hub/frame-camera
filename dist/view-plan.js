// Evaluate the visible frame, never raw sensor space. Relative depth is
// a bounded sensitivity check, not a focal length or a physical distance.
const visible=p=>Number.isFinite(p?.x)&&Number.isFinite(p.y)&&(p.visibility??1)>.65;
export function poseWithRoom(choice,p,aspect=.75){
  if(!['wave','hip','step'].includes(choice.id)||!(aspect>0)||
     ![0,11,12,23,24].every(i=>visible(p?.[i])))return choice;
  const torso=(p[23].y+p[24].y-p[11].y-p[12].y)/2;
  if(torso<.08)return choice;
  const unit=torso/aspect;
  // Either anatomical side can perform the gesture, also on the front camera.
  const fits=[0,1].some(side=>{
    const shoulder=p[11+side],hip=p[23+side];
    const dir=Math.sign(shoulder.x-p[12-side].x);
    if(choice.id==='wave'){
      const tip=shoulder.x+dir*.19*unit;
      return tip>.055&&tip<.945&&p[0].y-.31*torso>.055;
    }
    if(choice.id==='hip'){
      const elbow=hip.x+dir*.55*unit;
      return elbow>.065&&elbow<.935;
    }
    const foot=p[27+side];
    if(!visible(foot))return false;
    const toe=foot.x+dir*.23*unit;
    return toe>.055&&toe<.945&&foot.y+.13*torso<.95;
  });
  if(fits)return choice;
  return {id:choice.id==='step'?'relax':'hands',reason:'Keep this pose compact so it fits the frame.'};
}

// Check whether translating the subject alone will recover the edges.
// Simulate stepping back only if a pan would cut the opposite edge.
export function planRetake(p,crop){
  if(!['standing','waist'].includes(crop)||![0,11,12,23,24].every(i=>visible(p?.[i])))return null;
  const rise=(p[11].y+p[12].y)/2-p[0].y;
  if(rise<.025||rise>.33)return null;
  const joints=[0,11,12,13,14,15,16,17,18,19,20,23,24];
  if(crop==='standing')joints.push(25,26,27,28,29,30,31,32);
  const outline=joints.map(i=>p[i]).filter(q=>visible(q)&&q.x>-.14&&q.x<1.14&&q.y>-.14&&q.y<1.14);
  outline.push({...p[0],y:p[0].y-.8*rise});
  function bounds(step){
    let l=1,r=0,t=1,b=0;
    for(const q of outline){
      const depth=1+(Number.isFinite(q.z)?Math.max(-.20,Math.min(.20,q.z*.4)):0);
      const k=depth/(depth+step);
      const x=.5+(q.x-.5)*k,y=.5+(q.y-.5)*k;
      l=Math.min(l,x);r=Math.max(r,x);t=Math.min(t,y);b=Math.max(b,y);
    }
    return {l,r,t,b};
  }
  const {l,r,t,b}=bounds(0);
  if(Math.min(l,t,1-r,1-b)>=.04)return null;
  for(const step of [0,.12,.25,.45]){
    const box=bounds(step);
    if(box.r-box.l>.88||box.b-box.t>.88)continue;
    if(step)return 'Step back slightly to keep the whole pose in view.';
    if(t<.04)return 'Tilt the camera up for more headroom.';
    if(b>.96)return 'Tilt the camera down to include the lower edge.';
    return l<.04?'Pan left to include the left edge.':'Pan right to include the right edge.';
  }
  return 'Use a wider view for this pose.';
}
