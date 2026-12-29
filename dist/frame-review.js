import {analyzeScene} from './photo-analysis.js?v=32';
import {translateText as t} from './i18n.js?v=32';
import {features,halfSample} from './scene-plan.js?v=32';

// Store only a margin warning, never pose landmarks in the review.
export function edgeWarning(points){
  const near=(i,axis)=>{const p=points?.[i];return p&&(p.visibility??1)>.75&&(p[axis]<.035||p[axis]>.965);};
  if([0,2,5].some(i=>near(i,'y')))return 'Check the space above the head.';
  if([15,16,27,28].some(i=>near(i,'x')||near(i,'y')))return 'Check the hands and feet near the edges.';
  return null;
}
export function attachReview(state,original){
  const get=id=>document.getElementById(id);
  const review=get('frameReview'),photo=get('capturedPreview'),out=get('reviewCanvas'),text=get('reviewText');
  const clear=()=>{out.width=out.height=1;out.hidden=true;text.textContent='';};
  function render(){
    clear();
    if(!review.open||!state.photo||photo.src!==state.previewUrl||!photo.complete||!photo.naturalWidth)return;
    const saved=state.photo,framed=!(original()&&saved.crop);
    try{
      const draw=(canvas,edge)=>{
        const scale=Math.min(1,edge/Math.max(photo.naturalWidth,photo.naturalHeight));
        canvas.width=Math.max(1,Math.round(photo.naturalWidth*scale));
        canvas.height=Math.max(1,Math.round(photo.naturalHeight*scale));
        const ctx=canvas.getContext('2d');ctx.drawImage(photo,0,0,canvas.width,canvas.height);return ctx;
      };
      const sample=document.createElement('canvas'),s=draw(sample,360);
      const data=halfSample(s.getImageData(0,0,sample.width,sample.height)),scene=analyzeScene(data);
      const line=scene.horizon,ctx=draw(out,680),w=out.width,h=out.height;
      ctx.shadowColor='#080c22';ctx.shadowBlur=3;
      ctx.lineWidth=1.6;ctx.strokeStyle='#ffffffdb';ctx.setLineDash([6,6]);
      ctx.beginPath();
      for(const d of [1/3,2/3]){ctx.moveTo(w*d,0);ctx.lineTo(w*d,h);ctx.moveTo(0,h*d);ctx.lineTo(w,h*d);}
      ctx.stroke();ctx.setLineDash([]);
      const notes=[];
      if(framed&&saved.hasPerson){
        if(saved.retake||saved.marginWarning)notes.push(saved.retake||saved.marginWarning);
        if(Number.isFinite(saved.center)){
          const x=saved.center;
          if(Math.abs(x-.5)<.055)notes.push('Subject near the center.');
          else if(Math.min(Math.abs(x-1/3),Math.abs(x-2/3))<.055)notes.push('Subject near a third.');
          ctx.beginPath();ctx.moveTo(w*x,h*.92);ctx.lineTo(w*x,h*.98);ctx.lineWidth=5;ctx.strokeStyle='#fff';ctx.stroke();
        }
      }else if(framed&&saved.quality?.framing){
        notes.push(saved.quality.framing.warning||'Check the spacing between items.');
      }else if(!saved.hasPerson){
        const {point,kind}=features(data,line);
        if(point?.type==='Vertical landmark')notes.push('Leave space above the skyline.');
        else if(point?.type==='Wide landmark')notes.push('Leave room for both edges of the landmark.');
        else if(kind==='Night lights')notes.push('Keep the lights and their reflection.');
      }
      if(line&&!(framed&&saved.quality?.framing)){
        const dy=Math.tan(line.angle*Math.PI/180)*w/2;
        ctx.beginPath();ctx.moveTo(0,line.y*h-dy);ctx.lineTo(w,line.y*h+dy);
        ctx.strokeStyle='#8bcaff';ctx.lineWidth=3;ctx.stroke();
        notes.push(Math.abs(line.angle)>1.5?'Check the sloping line.':'A strong horizontal edge looks level.');
        if(Math.min(Math.abs(line.y-1/3),Math.abs(line.y-2/3))<.05)notes.push('Horizontal edge near a third.');
      }
      if(scene.lightIssue)notes.push(scene.lighting);
      if(!notes.length)notes.push('Check the margins against the grid.');
      text.textContent=notes.map(n=>t(n)).join(' ');out.hidden=false;
    }catch{text.textContent=t('Review unavailable.');}
  }
  review.addEventListener('toggle',()=>{
    render();
    if(review.open)review.scrollIntoView({block:'nearest'});
  });
  photo.addEventListener('load',render);
  get('photoDialog').addEventListener('close',()=>{review.open=false;clear();});
  window.addEventListener('frame-languagechange',render);
  return {clear};
}
