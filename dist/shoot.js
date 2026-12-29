import {sequences,matchBackground,handoffCue,fingerprint} from './director.js?v=34';
import {photoBase,cropPhoto} from './film-process.js?v=34';
import {cropRect,styles,poses} from './coach.js?v=34';
import {filmById,applyFilmPixels} from './film-engine.js?v=34';
import {printStory} from './prints.js?v=34';
import {passProgress} from './shot-help.js?v=34';

const $=q=>document.querySelector(q);
const all=q=>[...document.querySelectorAll(q)];
const uid=()=>crypto.randomUUID?.()??Date.now().toString(36);

export function shootModes({state,room,openQuickGuide,showView,selectRatio,openDialog,frameCanvas,updateAnalysis,renderPoses,selectStyle,
  setAutoCoach,syncCoachSettings,savePrefs,toast,savePrint,getFullPhoto}){
  let pass=null,story=null,previous=null,side=.5,reference,proof=null,proofUrl,renderId=0;
  const status=$('#shootStatus'),ghost=$('#ghost'),anchor=$('#anchor'),preview=$('#passImage');
  const passSheet=$('#passDialog'),storySheet=$('#storyDialog'),printSheet=$('#printDialog');
  const mode=()=>pass?'pass':story?'story':'photo';
  function phase(number){
    if(status.dataset.step===String(number))return;
    status.dataset.step=String(number);
    status.children[0].textContent=number+' / 3';
    status.children[1].textContent=['Match the background','Place the person','Take the photo'][number-1];
  }
  function paint(){
    const m=mode();
    for(const key of ['pass','photo','story'])$('#'+key+'Mode').setAttribute('aria-pressed',String(m===key));
    document.body.dataset.shoot=m;
    status.hidden=!pass&&!story;ghost.hidden=anchor.hidden=!pass;
    if(pass){
      phase(1);
      anchor.style.left=pass.side*100+'%';ghost.style.opacity=String(pass.alpha/100);
    }else delete status.dataset.step;
    if(story){
      status.children[0].textContent=(story.index+1)+' / 3';
      status.children[1].textContent=story.plan.shots[story.index][3];
    }
    state.readySince=0;state.cueMemory=null;state.autoLatched=false;updateAnalysis();
  }
  function remember(){
    if(!previous)previous={style:state.style,pose:state.pose,poseSource:state.poseSource,
      targetX:state.targetX,autoCoach:state.autoCoach,film:room.look(),auto:state.auto};
    state.auto=false;$('#autoBtn').setAttribute('aria-checked','false');
    setAutoCoach(false);state.poseSource='manual';
  }
  function end(){
    if(!previous)return;
    const saved=previous;
    previous=pass=story=null;ghost.width=1;preview.width=1;reference=null;
    selectStyle(saved.style,true);
    state.pose=saved.pose;state.targetX=saved.targetX;state.poseSource=saved.poseSource;
    state.auto=saved.auto;$('#autoBtn').setAttribute('aria-checked',String(state.auto));
    room.choose(saved.film.id,saved.film.strength);setAutoCoach(saved.autoCoach);
    renderPoses();syncCoachSettings();savePrefs();paint();
  }
  function available(){
    if(state.busy||state.lensBusy||state.cameraStarting)return false;
    if(state.mode==='idle'){toast('Start the camera or try the demo.');return false;}
    return true;
  }
  function chooseSide(x){
    side=x;$('#passMarker').style.left=x*100+'%';
    for(const b of all('[data-side]'))b.setAttribute('aria-pressed',String(Number(b.dataset.side)===x));
  }
  for(const b of all('[data-side]'))b.onclick=()=>chooseSide(Number(b.dataset.side));
  $('#ghostAlpha').oninput=e=>e.target.nextElementSibling.textContent=e.target.value+'%';
  const drag=e=>{
    const rect=preview.getBoundingClientRect();
    chooseSide(Math.max(.25,Math.min(.75,Math.round((e.clientX-rect.left)*100/rect.width)/100)));
  };
  preview.onpointerdown=e=>{preview.setPointerCapture(e.pointerId);drag(e);};
  preview.onpointermove=e=>{if(preview.hasPointerCapture(e.pointerId))drag(e);};
  let reuse=null,adjusting=false;
  function setupPass(){
    if(!available())return;
    // Reopening Adjust must not silently replace the photographer's intent
    // with the current, potentially misaligned, preview.
    adjusting=!!pass;
    try{reuse=null;reference=adjusting?ghost:frameCanvas(800);}catch{toast('The image is not ready yet.');return;}
    if(pass){
      $('#ghostAlpha').value=pass.alpha;
      $('#ghostAlpha').nextElementSibling.textContent=pass.alpha+'%';
    }
    displayReference(pass?.side??.5);
  }
  $('#quickPass').onclick=()=>{
    if(!available())return;
    $('#quickGuideDialog').close();
    setupPass();
  };
  $('#refreshPass').onclick=()=>{
    if(!pass||!available())return;
    try{reference=frameCanvas(800);}catch{toast('The image is not ready yet.');return;}
    adjusting=false;
    displayReference(side);
  };
  function displayReference(x){
    preview.width=reference.width;preview.height=reference.height;
    preview.getContext('2d').drawImage(reference,0,0);
    $('#passFrame').style.aspectRatio=reference.width+'/'+reference.height;
    $('#passFrame').style.width='min(100%,'+(reference.width/reference.height*32)+'dvh)';
    $('#endPass').hidden=!pass;
    $('#refreshPass').hidden=!adjusting;
    $('#lockShot').textContent=adjusting?'Save position':'Lock this frame';
    $('#passHint').textContent=adjusting?'Move the marker. Your original view stays in place.':
      'Choose where you’ll stand. Your friend will see the view to match.';
    chooseSide(x);
    if(!passSheet.open)openDialog(passSheet,$('#passMode'));
  }
  $('#repeatBtn').onclick=async()=>{
    if(!available())return;
    const photo=state.photo,epoch=state.epoch;
    try{
      const image=await photoBase(photo,960);
      if(state.photo!==photo||!$('#photoDialog').open||state.epoch!==epoch)return;
      end();$('#photoDialog').close();showView('studio');
      if(['portrait','wide','square','full'].includes(photo.ratioKey))selectRatio(photo.ratioKey);
      await new Promise(requestAnimationFrame);
      const f=$('#viewfinder');
      const crop=cropRect(image.width,image.height,f.clientWidth,f.clientHeight);
      reference=cropPhoto(image,crop,800);
      reuse=photo;adjusting=false;
      const x=Number.isFinite(photo.center)?(photo.center*image.width-crop.x)/crop.width:.5;
      displayReference(Math.max(.25,Math.min(.75,Math.round(x*100)/100)));
    }catch{toast('Could not open this photo.');}
  };
  $('#lockShot').onclick=()=>{
    if(!reference||!available())return;
    if(adjusting){
      if(!pass||reference!==ghost)return;
      Object.assign(pass,{side,alpha:Number($('#ghostAlpha').value),last:-Infinity,match:null,progress:null});
      state.targetX=side;
      passSheet.close();paint();return;
    }
    const snapshot=reference;
    end();remember();
    pass={side,alpha:Number($('#ghostAlpha').value),luma:fingerprint(snapshot),match:null,
      ratio:snapshot.width/snapshot.height,last:-Infinity,epoch:state.epoch};
    ghost.width=snapshot.width;ghost.height=snapshot.height;
    ghost.getContext('2d').drawImage(snapshot,0,0);
    selectStyle(reuse&&Object.prototype.hasOwnProperty.call(styles,reuse.style)?reuse.style:'travel',true);
    state.targetX=side;state.pose=poses.some(p=>p.id===reuse?.pose)?reuse.pose:'relax';
    if(reuse)room.choose(reuse.filmId,reuse.filmStrength);
    renderPoses();
    reference=null;passSheet.close();paint();
  };
  $('#endPass').onclick=()=>{end();passSheet.close();};
  passSheet.onclose=()=>{preview.width=1;reference=reuse=null;adjusting=false;};
  function guide(cue){
    if(!pass)return cue;
    const now=performance.now();
    if(now-pass.last>220){
      pass.last=now;
      try{
        const frame=frameCanvas(192);
        if(pass.epoch!==state.epoch||Math.abs(frame.width/frame.height-pass.ratio)>.013){
          end();toast('Frame changed. Lock a new background.');return cue;
        }
        pass.match=matchBackground(pass.luma,fingerprint(frame),pass.side);
        pass.progress=passProgress(pass.progress,pass.match,now);
      }catch{pass.match=pass.progress=null;}
    }
    if(!pass)return cue;
    const waiting=state.mode==='camera'&&pass.progress?.phase==='settling';
    const ok=!waiting&&!!pass.match?.aligned;
    ghost.style.opacity=String(pass.alpha/(ok?350:100));
    anchor.classList.toggle('aligned',ok);
    anchor.hidden=ok&&cue.detected;
    const guidance=waiting?{kind:'match',arrow:'◎',ready:false,detected:false,metrics:[],adjustments:null,
      instruction:'Keep the phone still.',detail:'Checking the background against the locked view.'}:
      ok&&cue.kind==='light'?cue:handoffCue(pass.match,state.mode==='camera'&&state.mirror,cue);
    phase(!ok?1:guidance.ready&&guidance.detected?3:2);
    return guidance;
  }
  function step(){
    const [style,pose,x]=story.plan.shots[story.index];
    selectStyle(style,true);state.pose=pose;state.targetX=x;state.poseSource='manual';renderPoses();paint();
  }
  function setupStory(){
    if(!available())return;
    let image;
    try{image=frameCanvas(360);}catch{toast('The image is not ready yet.');return;}
    for(const plan of sequences){
      const canvas=$('[data-plan="'+plan.id+'"] canvas'),ctx=canvas.getContext('2d',{willReadFrequently:true});
      const zoom=plan.id==='profile'?1.85:plan.id==='street'?1.25:1;
      const rect=cropRect(image.width,image.height,canvas.width,canvas.height,zoom);
      if(zoom>1){
        rect.x=Math.max(0,Math.min(image.width-rect.width,(state.result?.center??.5)*image.width-rect.width*.5));
        rect.y=Math.max(0,Math.min(image.height-rect.height,(state.projected?.[0]?.y??.35)*image.height-rect.height*.33));
      }
      ctx.drawImage(image,rect.x,rect.y,rect.width,rect.height,0,0,canvas.width,canvas.height);
      const pixels=ctx.getImageData(0,0,canvas.width,canvas.height);
      applyFilmPixels(pixels.data,plan.film);ctx.putImageData(pixels,0,0);
    }
    $('#endStory').hidden=!story;openDialog(storySheet,$('#storyMode'));
  }
  for(const plan of sequences){
    const button=document.createElement('button');button.dataset.plan=plan.id;
    button.innerHTML='<canvas width="140" height="174" class="sequenceIcon" aria-hidden="true"></canvas><span><strong></strong><small></small><em></em></span><span aria-hidden="true">›</span>';
    button.querySelector('strong').textContent=plan.title;
    button.querySelector('small').textContent=plan.description;
    button.querySelector('em').textContent=filmById(plan.film).name;
    button.onclick=()=>{
      if(!available())return;
      end();remember();
      story={id:uid(),plan,index:0,items:[]};
      if($('#storyColor').checked)room.choose(plan.film,1);
      storySheet.close();step();
    };
    $('#sequences').append(button);
  }
  $('#endStory').onclick=()=>{end();storySheet.close();};
  $('#photoMode').onclick=()=>{if(!state.busy){if(previous)end();else openQuickGuide();}};
  $('#passMode').onclick=setupPass;$('#storyMode').onclick=setupStory;
  status.onclick=()=>pass?setupPass():setupStory();
  function groupOf(photo){
    if(!photo?.storyId)return [];
    const group=state.photos.filter(p=>p.storyId===photo.storyId);
    return [0,1,2].map(n=>group.find(p=>p.storyIndex===n&&p.id===photo.id)||
      group.find(p=>p.storyIndex===n&&p.pickedAt)||group.find(p=>p.storyIndex===n&&p.bestPick)||group.find(p=>p.storyIndex===n)).filter(Boolean);
  }
  function compose(items){
    if(items.length!==3)return;
    openDialog(printSheet);$('#proof').hidden=true;
    async function layout(key){
      const run=++renderId;
      for(const b of all('[data-layout]'))b.setAttribute('aria-pressed',String(b.dataset.layout===key));
      $('#savePrint').disabled=true;$('#printMessage').textContent='Developing…';
      try{
        const blob=await printStory(await Promise.all(items.map(getFullPhoto)),key);
        if(run!==renderId||!printSheet.open)return;
        if(proofUrl)URL.revokeObjectURL(proofUrl);
        proof=blob;$('#proof').src=proofUrl=URL.createObjectURL(blob);$('#proof').hidden=false;
        $('#savePrint').disabled=false;$('#printMessage').textContent='9:16 · 1080 × 1920';
      }catch{if(run===renderId)$('#printMessage').textContent='Could not make a print. Your photos are safe.';}
    }
    for(const b of all('[data-layout]'))b.onclick=()=>layout(b.dataset.layout);
    layout('paper');
  }
  printSheet.onclose=()=>{renderId++;if(proofUrl)URL.revokeObjectURL(proofUrl);proofUrl=proof=null;};
  $('#savePrint').onclick=async()=>{
    if(!proof)return;
    $('#savePrint').disabled=true;
    const item={id:uid(),created:Date.now(),mode:'print',print:true,blob:proof};
    printSheet.close();await savePrint(item);
  };
  $('#makeStoryBtn').onclick=()=>compose(groupOf(state.photo));
  return {
    end,mode,guide,active:()=>!!previous,
    hasStory:photo=>groupOf(photo).length===3,
    metadata:()=>story?{storyId:story.id,storyIndex:story.index,storyPlan:story.plan.id}:pass?{pass:true}:{},
    after(photo){
      if(!story||photo.storyId!==story.id)return false;
      story.items.push(photo);
      if(++story.index<3){step();return true;}
      const items=story.items;end();compose(items);return true;
    }
  };
}
