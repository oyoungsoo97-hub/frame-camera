import {cropRect,clamp} from './coach.js?v=21';
import {zoomRange} from './camera-lenses.js?v=21';
import {getLanguage,translateText as t} from './i18n.js?v=21';
import {personVisible} from './live-coach.js?v=21';
import {faceOnly} from './framing.js?v=21';
import {sceneConflict,matchingPerson,looks,lookNames,lookReasons,features,planScene,objectsInFrame,landscapeCue,trackPoint,selectedSubject,backgroundSide} from './scene-plan.js?v=21';
const $=s=>document.querySelector(s);
const number=n=>new Intl.NumberFormat(getLanguage(),{maximumFractionDigits:2}).format(n);
const zoomLabel=z=>number(z)+'×';
const nameOf=style=>lookNames[looks.indexOf(style)];
const structure=p=>['Vertical landmark','Wide landmark','Night lights'].includes(p?.type);
const subjectInView=p=>personVisible(p)||faceOnly(p);
const rectOf=p=>({x:p.cx-p.span/2,y:p.cy-p.span/2,width:p.span,height:p.span});

export function composition({state,finder,video,sample,frameCanvas,openDialog,updateAnalysis,refreshScene,setCaptureZoom,capture,shoot,toast}){
  const sheet=$('#compositionDialog'),chip=$('#compositionChip'),marks=$('#compositionMarks');
  const controls=$('#compositionLooks'),preview=$('#compositionPreview'),apply=$('#compositionApply');
  let feature,point=null,objects=[],look='auto',plan=null,serial=0,worker=null,active=false,loading=false;
  let previous,started=0,lastTask=-Infinity,inFlight=false,unavailable=false,timeout;
  let lastFrame=0,heldZoom=false,press=null,baseline=null,missed=0;
  let priorMarkup='',confirmed=[],checked=-Infinity;
  const allowed=()=>state.view==='studio'&&state.autoCoach&&!shoot.active()&&
    ['camera','upload'].includes(state.mode)&&!state.cameraStarting&&!state.lensBusy;
  const portrait=()=>subjectInView(state.projected)||state.mode==='camera'&&state.composition!=null;
  function paint(markup){
    if(markup!==priorMarkup){marks.innerHTML=markup;priorMarkup=markup;}
  }
  function stopWorker(){
    clearTimeout(timeout);worker?.terminate();worker=null;active=loading=inFlight=false;
  }
  function reset({keepZoom=false,newSource=false}={}){
    if(newSource)look='auto';
    ++serial;confirmed=[];checked=-Infinity;feature=previous=point=plan=baseline=null;objects=[];missed=0;
    heldZoom=keepZoom;lastFrame=started=0;lastTask=-Infinity;
    chip.hidden=true;paint('');press=null;
    if(sheet.open)sheet.close();
    if(!keepZoom)stopWorker();
  }
  function personSide(projected){
    if(!allowed()||!point||state.calibration||!point.pinned||missed)return null;
    return backgroundSide(point,projected);
  }
  function modeParams(){
    const live=state.mode==='camera',track=state.stream?.getVideoTracks()[0];
    const sw=live?video.videoWidth:sample.naturalWidth,sh=live?video.videoHeight:sample.naturalHeight;
    const r=cropRect(sw,sh,finder.clientWidth,finder.clientHeight,state.softwareZoom);
    const range=live?zoomRange(track):null,base=state.cameraBaseZoom||1;
    return {current:state.softwareZoom*(range?range.current/base:1),range,base,shortEdge:Math.min(r.width,r.height),still:!live};
  }
  function decide(){
    if(!allowed()||!feature||portrait()||heldZoom||state.calibration)return null;
    return planScene({scene:state.scene,profile:feature.kind,point,look,...modeParams()});
  }
  function showPlan(){
    plan=decide();
    const pin=point?.pinned&&allowed(),person=portrait();
    const w=finder.clientWidth,h=finder.clientHeight;
    const visible=!!(w&&h&&allowed()&&!state.calibration&&((plan&&!person)||pin||heldZoom&&!person));
    chip.hidden=!visible;
    chip.classList.toggle('belowLandmark',point?.type==='Vertical landmark'&&point.x>.49&&point.y<.28);
    if(!visible){paint('');return;}
    const quick=state.mode==='camera'&&plan?.aligned&&plan?.factor>1.01&&Math.abs(state.scene?.horizon?.angle??0)<=1.5;
    const label=quick?t('Apply zoom'):heldZoom?t('Zoom applied')+' · '+zoomLabel(modeParams().current):person?t('Background'):t(nameOf(plan?.style||look));
    const text=label+(plan?.factor>1.01?' · '+zoomLabel(plan.zoom):'')+(quick?'':' ›');
    if(chip.textContent!==text)chip.textContent=text;
    chip.setAttribute('aria-haspopup',quick?'false':'dialog');
    chip.dataset.apply=String(!!quick);
    chip.classList.toggle('action',!!quick);
    let mark='';
    if(!person&&plan){
      const {x,y,width,height}=rectOf(plan);
      const left=x*w,top=y*h,right=(x+width)*w,bottom=(y+height)*h;
      const length=Math.min(19,width*w*.16);
      if(plan.factor>1.01){
        mark+='<path fill="#030820" fill-rule="evenodd" opacity=".22" d="M0 0H'+w+'V'+h+'H0Z M'+left+' '+top+'H'+right+'V'+bottom+'H'+left+'Z"/>';
        for(const [u,v,i,j] of [[left,top,1,1],[right,top,-1,1],[left,bottom,1,-1],[right,bottom,-1,-1]]){
          mark+='<path d="M'+(u+i*length)+' '+v+'H'+u+'v'+j*length+'" fill="none" stroke="#fff" stroke-width="2.6" stroke-linecap="round"/>';
        }
      }
      if(plan.third&&!['minimal','classic'].includes(plan.style)){
        const heightAt=top+height*h*plan.third;
        mark+='<path d="M'+left+' '+heightAt+'H'+right+'" stroke="#bcd1ff" stroke-width="1.3" stroke-dasharray="6 5"/>';
      }
      if(state.mode==='camera'&&!plan.aligned&&Math.abs(state.scene?.horizon?.angle??0)<=1.5){
        const x=plan.cx*w,y=plan.cy*h;
        mark+='<path d="M'+w/2+' '+h/2+'L'+x+' '+y+'" stroke="#fff" stroke-dasharray="3 4" stroke-width="2"/>'+
          '<circle cx="'+w/2+'" cy="'+h/2+'" r="7" stroke="white" stroke-width="2" fill="#315aff"/>'+
          '<circle cx="'+x+'" cy="'+y+'" r="12" stroke="white" stroke-width="2" fill="none"/>';
      }
    }
    if(pin)mark+='<circle cx="'+point.x*w+'" cy="'+point.y*h+'" r="10" stroke="#fff" stroke-width="2" fill="#2d52ef70" stroke-dasharray="9 3"/>';
    paint(mark);
  }
  function cue(base){
    if(!allowed()||state.calibration){chip.hidden=true;paint('');return base;}
    if(heldZoom&&base.kind==='scene'&&!portrait())return {...base,arrow:'✓',instruction:'Zoom applied. Use the shutter when ready.'};
    if(portrait()||base.detected){
      if(plan||(!point?.pinned&&!chip.hidden)){plan=null;chip.hidden=true;paint('');}
      return base;
    }
    if(base.kind==='light'&&plan&&feature?.kind==='Night lights'&&state.mode==='upload')
      return {...base,kind:'scene',instruction:'Keep the lights and their reflection.',detail:state.scene.lighting,arrow:'◇'};
    if(base.kind!=='scene'||!plan||Math.abs(state.scene?.horizon?.angle??0)>1.5)return base;
    if(state.mode==='upload')return plan.factor>1.01?{...base,instruction:'Preview a suggested crop.',detail:lookReasons[plan.style]}:
      {...base,instruction:'Keep the full frame.',detail:lookReasons[plan.style],arrow:'✓'};
    return landscapeCue(plan,base,state.mirror);
  }
  function fail(){unavailable=true;stopWorker();}
  // Run a single low-rate inference after the viewfinder is usable. Never
  // queue multiple bitmaps or run inference on the UI thread.
  async function detect(){
    if(!allowed()||!active||inFlight||portrait()||heldZoom||document.hidden||state.busy||sheet.open)return;
    const now=performance.now();
    if(now-lastTask<(state.inferenceInterval<=120?900:1450))return;
    inFlight=true;lastTask=now;
    const id=serial,owner=worker;
    try{
      const bitmap=await createImageBitmap(frameCanvas(400));
      if(owner!==worker||serial!==id||!allowed()){bitmap.close();if(owner===worker)inFlight=false;return;}
      worker.postMessage({id,bitmap},[bitmap]);timeout=setTimeout(fail,6000);
    }catch{if(owner===worker)fail();}
  }
  function schedule(now){
    if(unavailable||loading||portrait()||heldZoom||sheet.open)return;
    // Geometry works from the very first frame. Allow the pose worker the
    // first sample before spending memory on a second detector. Never wait
    // indefinitely for pose assets on a slow connection.
    if(state.mode==='camera'&&(state.inferenceInterval>230||
       (finder.dataset.trackingFrame==='0'&&now-started<1000)))return;
    if(active){detect();return;}
    if(!window.Worker||!window.OffscreenCanvas||!window.createImageBitmap)return;
    try{
      const owner=worker=new Worker(new URL('./subject-worker.js?v=21',import.meta.url));
      loading=true;timeout=setTimeout(fail,16000);
      worker.onerror=()=>{if(owner===worker)fail();};
      worker.onmessage=({data})=>{
        if(owner!==worker)return;
        clearTimeout(timeout);
        if(data.type==='unavailable'){fail();return;}
        if(data.type==='ready'){loading=false;active=true;detect();return;}
        inFlight=false;
        if(data.id!==serial||!allowed()||document.hidden||portrait()||sheet.open||state.busy||heldZoom||performance.now()-lastTask>1300)return;
        confirmed=data.detections;checked=performance.now();
        objects=objectsInFrame(data.detections);
        if(!point?.pinned){
          const best=structure(feature?.point)?feature.point:objects[0];
          if(best){point=best;previous=feature;missed=0;}
          else if(++missed>=2){point=feature?.point??null;}
          showPlan();updateAnalysis();
        }
      };
      worker.postMessage({type:'start'});
    }catch{fail();}
  }
  function observe(image){
    if(!allowed()){if(feature||worker)reset();return;}
    if(sheet.open||state.busy)return;
    const now=performance.now();
    if(!started)started=now;
    if(portrait()){
      objects=[];
      if(!point?.pinned)point=null;
      if(worker&&now-started>3500)stopWorker();
    }
    feature=features(image,state.scene?.horizon);lastFrame=now;
    if(!point?.pinned&&(structure(point)||structure(feature.point)))point=feature.point;
    if(point&&(point.pinned||point.type!=='Detail'&&!structure(point))&&previous&&state.mode==='camera'){
      const tracked=trackPoint(previous,feature,point);
      if(tracked)point=tracked;
      else if(point.pinned&&++missed<2){plan=null;chip.hidden=true;paint('');return;}
      else{
        if(point.pinned){
          state.composition=null;toast('Lost the selected point. Tap again.');
        }
        point=null;objects=[];
      }
      if(tracked)missed=0;
    }
    previous=feature;
    if(!portrait()&&!heldZoom&&(!point||point.type==='Detail'))point=feature.point;
    showPlan();schedule(now);
  }
  function pin(x,y){
    if(!allowed()||state.busy||sheet.open||state.calibration)return;
    if(!feature)refreshScene();
    if(!feature)return;
    if(portrait()&&state.mode==='upload'){toast('Tap a subject in the live camera.');return;}
    heldZoom=false;point=selectedSubject(objects,{x,y});previous=feature;missed=0;
    state.composition=null;state.cueMemory=null;state.readySince=0;
    showPlan();updateAnalysis();
    if(portrait())toast('Keep the landmark beside the person.');
    else if(!plan)toast('Subject selected.');
  }
  function cycle(step){
    if(!allowed()||portrait()||state.calibration||state.busy||!feature)return;
    look=looks[(looks.indexOf(look)+step+looks.length)%looks.length];
    heldZoom=false;showPlan();updateAnalysis();
    if(!plan)toast('Tap a subject to place it in the frame.');
  }
  finder.addEventListener('pointerdown',e=>{
    if(!e.isPrimary||e.button!==0||e.target.closest('button')||!allowed()){press=null;return;}
    press={x:e.clientX,y:e.clientY,id:e.pointerId};
  });
  finder.addEventListener('pointercancel',()=>press=null);
  finder.addEventListener('pointerup',e=>{
    const start=press;press=null;
    if(!start||start.id!==e.pointerId||e.target.closest('button'))return;
    const dx=e.clientX-start.x,dy=e.clientY-start.y;
    if(Math.abs(dx)>50&&Math.abs(dx)>Math.abs(dy)*1.6){cycle(dx<0?1:-1);return;}
    if(Math.hypot(dx,dy)>9)return;
    const r=finder.getBoundingClientRect();
    pin(clamp((e.clientX-r.left)/r.width),clamp((e.clientY-r.top)/r.height));
  });
  function renderSheet(){
    const person=portrait(),valid=plan&&plan.factor>1.01;
    const {still,current}=modeParams();
    for(const b of controls.children)b.setAttribute('aria-pressed',String(b.dataset.look===look));
    controls.hidden=person;$('#compositionHelp').hidden=person;
    $('#compositionReset').hidden=!point?.pinned&&!heldZoom&&look==='auto';
    $('#compositionSummary').textContent=person?'Person + background':point?.type||feature?.kind||'Scenery';
    $('#compositionReason').textContent=person?'Tap a landmark beside the person. The guide leaves room on that side.':heldZoom?'Zoom applied. Use the shutter when ready.':plan?lookReasons[plan.style]:'Tap a subject to place it in the frame.';
    if(plan&&point?.type==='Night lights')$('#compositionReason').textContent='Keep the lights and their reflection.';
    if(plan&&point?.type==='Wide landmark'&&!valid)$('#compositionReason').textContent='Leave room for both edges of the landmark.';
    if(person&&state.mode==='upload')$('#compositionReason').textContent='Tap a subject in the live camera.';
    if(plan&&point?.type==='Vertical landmark')$('#compositionReason').textContent='Leave space above the skyline.';
    const box=plan?.box;
    const c=baseline,shown=!!c&&!!valid;
    $('#compositionCompare').hidden=!shown;
    if(shown){
      for(const [out,part] of [[$('#compositionBefore'),{x:0,y:0,width:1,height:1}],[preview,box]]){
        out.width=Math.round(c.width*part.width);out.height=Math.round(c.height*part.height);
        out.getContext('2d').drawImage(c,c.width*part.x,c.height*part.y,c.width*part.width,c.height*part.height,0,0,out.width,out.height);
      }
      $('#compositionAfterLabel').textContent=zoomLabel(plan.zoom);
      $('#compositionBeforeLabel').textContent=zoomLabel(current);
    }
    $('#compositionLight').textContent=state.mode==='camera'&&state.scene?.lightIssue?state.scene.lighting:'';
    const note=$('#compositionNote');
    note.textContent=plan?.limited?'Zoom limited to preserve detail.':valid?(still?'The original stays in your gallery.':plan.camera?'Camera zoom may change the field of view.':'Digital crop. The wider frame is kept with the photo.'):'';
    apply.disabled=state.busy||state.lensBusy;
    const aligned=plan?.aligned&&Math.abs(state.scene?.horizon?.angle??0)<=1.5;
    const key=valid?still?'Save crop':aligned?'Apply zoom':'Follow the guide':'Done';
    apply.textContent=t(key)+(valid&&(still||aligned)?' · '+zoomLabel(plan.zoom):'');
  }
  function open(event){
    if(!allowed()||state.busy)return;
    refreshScene();showPlan();
    try{baseline=frameCanvas(800);}catch{baseline=null;}
    state.readySince=0;renderSheet();openDialog(sheet,event.currentTarget);
  }
  async function commit(p){
    if(!allowed()||state.busy||!p||portrait()||p.factor<=1.01)return;
    if(state.mode==='upload'){capture(false,p);return;}
    if(!p.aligned||Math.abs(state.scene?.horizon?.angle??0)>1.5)return;
    if(performance.now()-lastFrame>550){
      refreshScene();
      if(!plan?.aligned||Math.abs(plan.zoom-p.zoom)>.02||Math.abs(state.scene?.horizon?.angle??0)>1.5){updateAnalysis();return;}
    }
    await setCaptureZoom(p.zoom,true);
  }
  for(const [index,id] of looks.entries()){
    const btn=document.createElement('button');btn.type='button';btn.dataset.look=id;btn.textContent=lookNames[index];
    btn.onclick=()=>{look=id;heldZoom=false;showPlan();renderSheet();updateAnalysis();};controls.append(btn);
  }
  chip.onclick=e=>chip.dataset.apply==='true'?commit(plan):open(e);
  $('#compositionReset').onclick=()=>{
    point=feature?.point??null;objects=[];look='auto';heldZoom=false;missed=0;
    state.composition=null;showPlan();renderSheet();updateAnalysis();
  };
  sheet.addEventListener('close',()=>{baseline=null;for(const c of [preview,$('#compositionBefore')])c.width=1;});
  apply.onclick=()=>{const p=plan;sheet.close();commit(p);};
  $('#quickComposition').onclick=e=>{
    $('#quickGuideDialog').close();
    if(!state.autoCoach)$('#quickReset').click();
    open({currentTarget:$('#photoMode')});
  };
  window.addEventListener('frame-languagechange',()=>{if(sheet.open)renderSheet();if(feature)showPlan();});
  return {observe,reset,personSide,cue,
    sceneOnly(p){
      if(!allowed()||state.calibration||state.poseSource!=='auto'||!sceneConflict(feature,p))return false;
      return !(state.mode==='upload'||performance.now()-checked<2000)||!matchingPerson(confirmed,p);
    },
    get background(){return !!point?.pinned&&portrait()&&allowed()&&!state.calibration;}};
}
