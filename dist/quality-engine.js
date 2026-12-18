// Keep short-lived detector noise out of the visible instruction. Capture readiness
// still uses the current analysis, never this presentation-only memory.
export function cueIntent(cue){
  return [cue.kind,cue.actor,cue.arrow,(cue.instruction||'').replace(/≈[\d.,]+\s*(cm|m)/g,'{amount}')].join('|');
}
export function settleCue(memory,cue,now){
  const key=cueIntent(cue);
  // Replace a scenery hint on the very first person frame. Only debounce
  // competing instructions while the person remains in view.
  const manualMatch=c=>c.kind==='portrait'||c.kind==='framed';
  if(!memory||manualMatch(memory.current)!==manualMatch(cue)||memory.current.ready!==cue.ready||(memory.current.metric&&memory.current.arrow!==cue.arrow)||!memory.current.detected||!cue.detected||(memory.current.metric&&!cue.metric)||['error','light','find'].includes(cue.kind))return {key,current:cue,shownAt:now,pending:null};
  if(memory.key===key)return {...memory,current:now-memory.shownAt>=250?cue:memory.current,shownAt:now-memory.shownAt>=250?now:memory.shownAt,pending:null};
  if(memory.pending?.key!==key)return {...memory,pending:{key,since:now}};
  if(now-memory.pending.since<350)return memory;
  return {key,current:cue,shownAt:now,pending:null};
}

export function metricConfidence(raw,calibration,style){
  if(!raw||!calibration)return false;
  const joints=[0,11,12,23,24,...(['travel','full'].includes(style)?[27,28]:[])];
  if(!joints.every(i=>raw[i]&&Number.isFinite(raw[i].x)&&Number.isFinite(raw[i].y)&&Number.isFinite(raw[i].visibility)&&raw[i].visibility>=.75))return false;
  const torso=(raw[23].y+raw[24].y-raw[11].y-raw[12].y)/2;
  const width=Math.abs(raw[11].x-raw[12].x);
  if(torso<=.08||width<=.035)return false;
  const ratio=width/torso,reference=calibration.shoulderToTorso;
  // A turn or a changed posture can mimic a distance change in a single camera.
  return !Number.isFinite(reference)||(ratio/reference>=.75&&ratio/reference<=1.25);
}

// Rendering caches retain source strings, so localization does not trigger a write
// of the same English message on every detector frame.
export function createPresentationWriter(){
  const texts=new WeakMap(),markup=new WeakMap();
  return {
    text(node,value){value=String(value??'');if(texts.get(node)===value)return false;node.textContent=value;texts.set(node,value);return true;},
    html(node,value){if(markup.get(node)===value)return false;node.innerHTML=value;markup.set(node,value);return true;}
  };
}
