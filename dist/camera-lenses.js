// Only advertise camera inputs and zoom ranges actually exposed by the browser.
export function cameraKind(label='') {
  if (/front|facetime|vorne|vorder|전면|앞면/i.test(label)) return 'front';
  if (/triple|dual|dreifach|트리플|듀얼/i.test(label)) return 'rear';
  if (/ultra[ -]?wide|ultraweit|초광각/i.test(label)) return 'ultra';
  if (/telephoto|teleobjektiv|telekamera|망원/i.test(label)) return 'tele';
  if (/wide[ -]?angle|weitwinkel|광각/i.test(label)) return 'wide';
  if (/back|rear|rück|후면/i.test(label)) return 'rear';
  return 'unknown';
}
export const cameraNames={front:'Front',rear:'Rear',ultra:'Ultra wide',tele:'Telephoto',wide:'Wide',unknown:'Camera'};

export async function availableCameras(mediaDevices,track) {
  const active=track?.getSettings?.()??{}, seen=new Set(), cameras=[];
  let devices=[];
  try { devices=await mediaDevices.enumerateDevices(); } catch { /* Keep current camera available. */ }
  for (const device of devices) {
    if(device.kind!=='videoinput'||!device.deviceId||seen.has(device.deviceId))continue;
    seen.add(device.deviceId);
    const kind=cameraKind(device.label);
    let facing=kind==='front'?'user':kind!=='unknown'?'environment':null;
    try { facing=device.getCapabilities?.().facingMode?.[0]??facing; } catch {}
    if(device.deviceId===active.deviceId)facing=active.facingMode??facing;
    cameras.push({id:device.deviceId,kind,facing,label:device.label||'',active:device.deviceId===active.deviceId});
  }
  if(active.deviceId&&!seen.has(active.deviceId))cameras.unshift({id:active.deviceId,kind:cameraKind(track.label),facing:active.facingMode,label:track.label||'',active:true});
  return cameras;
}

export function zoomRange(track) {
  let range;try {range=track?.getCapabilities?.().zoom;}catch {return null;}
  if(!track?.applyConstraints||!range||!Number.isFinite(range.min)||!Number.isFinite(range.max)||range.min<=0||range.max<=range.min)return null;
  const current=track.getSettings?.().zoom;
  // Without readback, a successful constraint call could still be silently ignored.
  if(!Number.isFinite(current)||current<range.min||current>range.max)return null;
  return {min:range.min,max:range.max,step:Number.isFinite(range.step)&&range.step>0?range.step:.01,current};
}
export function zoomSteps(range) {
  if(!range)return [];
  return [...new Set([range.min,1,2,3,5,range.current].filter(v=>v>=range.min&&v<=range.max).map(v=>Number((range.min+Math.round((v-range.min)/range.step)*range.step).toFixed(4))).filter(v=>v<=range.max))].sort((a,b)=>a-b);
}
export function supportsZoomValue(range,value) {
  if(!range||!Number.isFinite(value)||value<range.min||value>range.max)return false;
  const snapped=range.min+Math.round((value-range.min)/range.step)*range.step;
  return Math.abs(snapped-value)<.0001;
}
export async function applyCameraZoom(track,value) {
  const range=zoomRange(track);
  if(!range||!Number.isFinite(value)||value<range.min||value>range.max)throw new Error('Unsupported zoom');
  const target=Number((range.min+Math.round((value-range.min)/range.step)*range.step).toFixed(4));
  await track.applyConstraints({advanced:[{zoom:target}]});
  const actual=track.getSettings().zoom;
  if(!Number.isFinite(actual)||Math.abs(actual-target)>Math.max(.001,range.step/2))throw new Error('Zoom was not applied');
  return actual;
}
