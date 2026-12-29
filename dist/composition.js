import {lockScene,pendingPortrait,paintSight,visiblePlan} from './guide-lock.js?v=34';
import {incidentalPose,distantSubject,groupSubject,trackScenery,propConflict} from './scene-plan.js?v=34';
import {cropRect,clamp} from './coach.js?v=34';
import {zoomRange} from './camera-lenses.js?v=34';
import {getLanguage,translateText as t} from './i18n.js?v=34';
import {personVisible} from './live-coach.js?v=34';
import {faceOnly,faceAnchor} from './framing.js?v=34';
import {updateTable,tableCue,tablePortrait,tableContext,preferTable} from './arrangement.js?v=34';
import {trackShape} from './subject-regions.js?v=34';
import {mainPoint,guideStep,steadyLabel,settleDot,peripheral} from './shot-goal.js?v=34';
import {aimHelp} from './shot-help.js?v=34';
import {sceneConflict,matchingPerson,looks,lookNames,lookReasons,features,planScene,objectsInFrame,landscapeCue,trackPoint,selectedSubject,backgroundSide} from './scene-plan.js?v=34';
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
  let locked=null,finalThird=null,lostUntil=0,personCandidate=null;
  let step=null,caption=null,rest=null;
  let assistance=null;
  let previous,started=0,lastTask=-Infinity,inFlight=false,unavailable=false,timeout;
  let lastFrame=0,heldZoom=false,press=null,baseline=null,missed=0;
  let priorMarkup='',confirmed=[],checked=-Infinity,distantAt=-Infinity;
  let group=null,groupAt=-Infinity,wideUntil=-Infinity;
  let table=null,advice=null,animalAt=-Infinity,bounceUntil=-Infinity,edgeUntil=-Infinity;
  const allowed=()=>state.view==='studio'&&state.autoCoach&&!shoot.active()&&
    ['camera','upload'].includes(state.mode)&&!state.cameraStarting&&!state.lensBusy;
  const portrait=()=>subjectInView(state.projected)||state.mode==='camera'&&state.composition!=null;
  function paint(markup){
    if(markup===priorMarkup)return;
    marks.innerHTML=markup;priorMarkup=markup;
    if(!markup||state.mode!=='camera')return;
    const dot=marks.querySelector('[data-aim=point]');
    if(!dot)return;
    const w=finder.clientWidth,h=finder.clientHeight;
    const aim={x:Number(dot.getAttribute('cx'))/w,y:Number(dot.getAttribute('cy'))/h,tx:.5,ty:.5,fixed:true,
      scenic:!point?.pinned&&look==='auto',backdrop:plan?.scenic,holding:plan?.holding};
    paintSight(state,aim,dot,marks.querySelector('[data-aim=center]'),w,h);
  }
  function stopWorker(){
    clearTimeout(timeout);worker?.terminate();worker=null;active=loading=inFlight=false;
  }
  function reset({keepZoom=false,newSource=false}={}){
    state.shadeFace=null;state.shadeRequest=null;
    step=caption=rest=null;
    assistance=null;
    bounceUntil=edgeUntil=-Infinity;
    cancelAnimationFrame(state.sightFrame);state.liveAim=null;
    group=null;table=advice=null;groupAt=wideUntil=animalAt=-Infinity;
    if(newSource)look='auto';
    locked=null;lostUntil=0;personCandidate=null;if(!keepZoom)finalThird=null;
    ++serial;confirmed=[];checked=distantAt=-Infinity;feature=previous=point=plan=baseline=null;objects=[];missed=0;
    heldZoom=keepZoom;lastFrame=started=0;lastTask=-Infinity;
    chip.hidden=true;paint('');press=null;
    if(sheet.open)sheet.close();
    if(!keepZoom)stopWorker();
  }
  function personSide(projected){
    if(!allowed()||state.calibration)return null;
    if(!point?.pinned){
      const prop=table?.items.find(o=>o.score>=.56&&o.y>.5&&Math.abs(o.x-.5)>.14);
      return prop&&performance.now()-prop.seen<1500?backgroundSide(prop,projected):null;
    }
    if(missed)return null;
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
    if(!allowed()||!feature||portrait()||heldZoom||state.calibration||lastFrame<lostUntil){locked=null;return null;}
    const auto=!point?.pinned&&!group&&!point?.featured&&look==='auto'&&point?.type!=='Distant person';
    const primary=auto&&state.mode==='camera'&&mainPoint(table?.primary,lastFrame);
    const fallback=auto&&state.mode==='camera'&&peripheral(point)?feature.context??feature.point:point;
    const target=primary||auto&&table?.target||fallback;
    const closeTable=!target?.pinned&&look==='auto'&&lastFrame-table?.propAt<1150;
    const input={scene:closeTable?{...state.scene,horizon:null}:state.scene,profile:feature.kind,point:target,look,...modeParams()};
    if(input.still)return planScene(input);
    const age=performance.now()-state.previewAt;
    if(!point?.pinned&&age<650&&Number(finder.dataset.trackingFrame)<2&&
       (age<290||state.tracking||point?.region))return null;
    if(locked?.frame!==feature||locked.look!==look||(target?.arranged||target?.primary)&&locked.measured!==target||
       !target?.primary&&locked.anchor?.primary)
      locked=lockScene(locked,input,feature,lastFrame);
    if(locked?.plan){
      wideUntil=lastFrame+1500;
      if(locked.plan.point?.arranged&&(table?.warning||locked.plan.point.uncertain))return {...locked.plan,aligned:false};
      const awaitingSubject=!unavailable&&checked===-Infinity&&lastFrame-started<1100;
      return look==='auto'&&!point?.pinned?
        visiblePlan(locked.plan,state.liveAim,finder.clientWidth,finder.clientHeight,
          lastFrame,advice?.at,awaitingSubject):locked.plan;
    }
    if(!feature.context||!locked?.pending&&target)wideUntil=-Infinity;
    // While an object or skyline is being confirmed, guide on the current
    // background when it is independently supported by visible texture.
    // Never let this provisional guide approve alignment, crop or zoom.
    if((lastFrame<wideUntil||closeTable)&&
       (locked?.pending||!target)&&look==='auto'&&!point?.pinned&&feature.context?.type==='Scenery'){
      const wide=planScene({...input,point:feature.context,scene:{...input.scene,horizon:null},look:'classic'});
      if(wide&&wide.factor===1){
        wideUntil=lastFrame+1500;
        return {...wide,aligned:false,dot:{x:wide.cx,y:wide.cy}};
      }
    }
    return null;
  }
  function showPlan(){
    plan=decide();
    rest=state.mode==='camera'&&look==='auto'?settleDot(rest,plan,feature,lastFrame):null;
    if(rest)plan={...plan,dot:rest.aim,changing:!!rest.change};
    if(plan?.point?.primary)advice=null;
    if(plan?.scenic&&locked?.sweep?.mark)bounceUntil=lastFrame+900;
    if(plan?.edge)edgeUntil=lastFrame+850;
    if(!plan?.point?.featured)edgeUntil=-Infinity;
    // Let geometry follow live pixels. Change a table instruction only after
    // repeated evidence, and never hold a success message through a loss.
    const subjectSet=plan?.point?.arranged;
    if(plan?.point?.type==='Animal')animalAt=lastFrame;
    if(subjectSet){
      const item=plan.point,edge=item.members.some(o=>o.label!=='region'&&o.score>=.48&&
        Math.min(o.x-o.w/2,1-o.x-o.w/2,o.y-o.h/2,1-o.y-o.h/2)<.016);
      const basic='Frame the set. Match the dot to the ring.';
      const centred=plan.centered||item.uncertain&&Math.hypot(plan.dx,plan.dy)<.036*plan.span;
      const key=table?.warning||(item.clipped&&(!item.uncertain||edge)?tableCue(item):
        centred?'Keep all the items inside the frame.':basic);
      if(!advice||lastFrame-advice.at>950||advice.meal!==item.meal||
          (advice.key!==key&&advice.key!==basic&&advice.key!=='Keep all the items inside the frame.'))advice={key:basic};
      if(advice.key===key)advice.pending=null;
      else if(advice.pending!==key){advice.pending=key;advice.since=lastFrame;}
      else if(lastFrame-advice.since>=(table?.warning?380:900))advice={key};
      advice.at=lastFrame;advice.meal=item.meal;
    }
    const pin=point?.pinned&&allowed(),person=portrait();
    for(const b of controls.children){
      const on=String(b.dataset.look===look);
      if(b.getAttribute('aria-pressed')!==on)b.setAttribute('aria-pressed',on);
    }
    const w=finder.clientWidth,h=finder.clientHeight;
    const visible=!!(w&&h&&allowed()&&!state.calibration&&((plan&&!person)||pin||heldZoom&&!person));
    chip.hidden=!visible;
    const subject=plan?.point??point;
    chip.classList.toggle('belowLandmark',subject?.type==='Vertical landmark'&&subject.x>.49&&subject.y<.28);
    if(!visible){step=caption=assistance=null;paint('');return;}
    const live=state.mode==='camera'&&!person;
    const automatic=live&&!pin&&look==='auto'&&plan&&!heldZoom;
    step=automatic&&!plan.changing?guideStep(step,plan,state.liveAim,w,h,lastFrame,state.mirror):null;
    const drawn=state.liveAim;
    // While an unconfirmed detection is on hold, the previous target is
    // still visible. Count only its painted position, not the new proposal.
    const measured=automatic&&!plan.leveling&&!plan.aligned&&drawn&&state.guide&&
      lastFrame-(drawn.activeAt??drawn.at)<520&&
      marks.querySelector('[data-aim=point]')&&!document.hidden&&!document.querySelector('dialog[open]');
    assistance=measured?aimHelp(assistance,Math.hypot((drawn.x-drawn.tx)*w,(drawn.y-drawn.ty)*h),lastFrame,rest?.kind):null;
    const title=subject?.primary?'Main subject':subject?.arranged&&!subject.uncertain?subject.type:
      subject?.arranged||automatic&&plan.scenic?'Composition':nameOf(plan?.style||look);
    caption=automatic?steadyLabel(caption??{value:'Composition',at:lastFrame},title,lastFrame):null;
    const quick=live&&plan?.aligned&&plan?.factor>1.01;
    const label=quick?t('Apply zoom'):heldZoom?t('Zoom applied')+' · '+zoomLabel(modeParams().current):person?t('Background'):t(caption?.value??title);
    const text=live&&(look==='auto'||quick)&&plan?.factor>1.01?(quick?t('Apply zoom')+' · ':'')+zoomLabel(plan.zoom)+(quick?'':' ›'):label+(plan?.factor>1.01?' · '+zoomLabel(plan.zoom):'')+(quick?'':' ›');
    if(chip.textContent!==text)chip.textContent=text;
    chip.setAttribute('aria-haspopup',quick?'false':'dialog');
    chip.dataset.apply=String(!!quick);
    chip.classList.toggle('action',!!quick);
    let mark='';
    if(live&&heldZoom&&finalThird){
      const y=finalThird*h;
      mark='<path d="M0 '+y+'H'+w+'" stroke="white" opacity=".8" stroke-dasharray="6 6" stroke-width="1.5"/>';
    }
    if(!person&&plan){
      // The shutter crops around the optical center. Keep the four corners
      // there instead of sliding an entire rectangle with the tracking dot.
      const {x,y,width,height}=live?rectOf({...plan,cx:.5,cy:.5}):rectOf(plan);
      const left=x*w,top=y*h,right=(x+width)*w,bottom=(y+height)*h;
      const length=Math.min(19,width*w*.16);
      if(automatic&&!plan.leveling&&plan.factor<=1.01){
        const o=plan.point;
        const box=o?.arranged&&!o.uncertain?o.members.filter(m=>m.score>=.48&&!m.lost):
          o?.primary||o?.featured||o?.type==='Group'||o?.type==='Distant person'?[o]:[];
        for(const m of box.slice(0,4)){
          const a=Math.max(5,(m.x-m.w/2)*w),b=Math.min(w-5,(m.x+m.w/2)*w);
          const c=Math.max(5,(m.y-m.h/2)*h),d=Math.min(h-5,(m.y+m.h/2)*h);
          const r=Math.min(14,(b-a)/5,(d-c)/5);
          if(!(r>=4))continue;
          mark+='<path data-subject="" fill="none" stroke="white" opacity="'+(o.uncertain?'.47':'.76')+
            '" stroke-width="1.5" stroke-linecap="round" d="M'+(a+r)+' '+c+'H'+a+'v'+r+'M'+(b-r)+' '+c+'H'+b+'v'+r+
            'M'+(a+r)+' '+d+'H'+a+'v-'+r+'M'+(b-r)+' '+d+'H'+b+'v-'+r+'"/>';
        }
      }
      if(plan.factor>1.01&&(!live||!plan.leveling)){
        if(!live||!plan.aligned)mark+='<path data-crop-shade="" fill="#030820" fill-rule="evenodd" opacity="'+(live?'.18':'.22')+'" d="M0 0H'+w+'V'+h+'H0Z M'+left+' '+top+'H'+right+'V'+bottom+'H'+left+'Z"/>';
        for(const [u,v,i,j] of [[left,top,1,1],[right,top,-1,1],[left,bottom,1,-1],[right,bottom,-1,-1]]){
          mark+='<path data-corner="" d="M'+(u+i*length)+' '+v+'H'+u+'v'+j*length+'" fill="none" stroke="#fff" stroke-width="2.6" stroke-linecap="round"/>';
        }
      }
      if(!live&&plan.third&&!['minimal','classic'].includes(plan.style)){
        const heightAt=top+height*h*plan.third;
        mark+='<path d="M'+left+' '+heightAt+'H'+right+'" stroke="#bcd1ff" stroke-width="1.3" stroke-dasharray="6 5"/>';
      }
      if(live&&!plan.leveling){
        const x=clamp(plan.dot.x*w,10,w-10),y=clamp(plan.dot.y*h,10,h-10);
        const mx=w/2,my=h/2;
        if(plan.aligned){
          mark+='<g transform="translate('+mx+' '+my+')" data-aligned="true"><circle r="14" fill="#204ce5" stroke="white" stroke-width="1.5"/><path d="M-6 0l4 4 8-9" fill="none" stroke="white" stroke-width="2.7" stroke-linecap="round" stroke-linejoin="round"/></g>';
        }else{
          if(step?.positioned)mark+='<path data-positioned="" transform="translate('+mx+' '+my+')" d="M-21 0h5M16 0h5M0 -21v5M0 16v5" stroke="white" stroke-width="2.5" stroke-linecap="round"/>';
          mark+='<circle data-aim="center" '+(plan.centered?'data-centered="true" ':'')+'cx="'+mx+'" cy="'+my+'" r="11" fill="#131b302b" stroke="#fff" stroke-width="2.2"/>'+
            '<circle data-aim="point" cx="'+x+'" cy="'+y+'" r="6" fill="#315aff" stroke="#fff" stroke-width="2"/>';
        }
      }
    }
    if(pin&&(!live||!plan?.aligned))mark+='<circle cx="'+point.x*w+'" cy="'+point.y*h+'" r="10" stroke="#fff" stroke-width="2" fill="#2d52ef70" stroke-dasharray="9 3"/>';
    paint(mark);
  }
  function cue(base){
    if(!allowed()||state.calibration){chip.hidden=true;paint('');return base;}
    if(lastFrame<lostUntil&&!portrait())return {...base,stage:'lost',arrow:'◎',instruction:'Lost the selected point. Tap again.'};
    if(heldZoom&&base.kind==='scene'&&!portrait())return {...base,stage:'finish',arrow:'✓',instruction:'Zoom applied. Use the shutter when ready.',
      detail:finalThird?'Keep the horizon along the guide.':'Check the edges before you shoot.'};
    if(portrait()||base.detected){
      if(plan||(!point?.pinned&&!chip.hidden)){plan=null;chip.hidden=true;paint('');}
      return base;
    }
    if(state.mode==='camera'&&base.kind==='scene'&&!plan)
      return {...base,stage:'select',arrow:'◎',instruction:performance.now()-state.previewAt<650&&(!feature||feature.point||state.scene?.horizon)?'Finding a new composition…':'Tap to choose a subject.',detail:'Guidance starts automatically when a subject is clear. You can shoot now.'};
    if(base.kind==='light'&&plan&&feature?.kind==='Night lights'&&state.mode==='upload')
      return {...base,kind:'scene',instruction:'Keep the lights and their reflection.',detail:state.scene.lighting,arrow:'◇'};
    if(state.mode==='camera'&&plan&&(base.kind==='scene'||(base.kind==='light'&&plan.point?.type==='Night lights'))){
      const item=plan.point,arranged=item?.arranged;
      const guide={...base,kind:'scene',ready:false,detail:arranged?tableCue(item,table?.warning):lookReasons[plan.style]};
      if(plan.leveling)return {...guide,stage:'level',arrow:'↻',instruction:'Level the horizon.'};
      if(plan.aligned)return {...guide,stage:plan.factor>1.01?'zoom':'finish',arrow:'✓',
        instruction:plan.factor>1.01?'Aligned. Tap the suggested zoom.':'Framing looks good. Tap the shutter.'};
      if(assistance?.offer&&!step?.positioned&&!plan.changing&&!plan.centered&&!plan.holding&&!plan.edge&&!table?.warning)
        return {...guide,stage:'aim',arrow:'◎',instruction:'Tap your subject to keep tracking it.',
          detail:'Or keep following the dot. You can shoot at any time.'};
      if(step?.instruction)return {...guide,stage:'aim',arrow:step.arrow,instruction:step.instruction,
        detail:step.positioned?'Check the edges before you shoot.':'Bring the blue dot into the ring.'};
      if(plan.changing||item?.primary||step&&(arranged&&item.uncertain||item?.type==='Scenery'&&lastFrame-advice?.at<850))
        return {...guide,stage:'aim',arrow:'◎',instruction:'Bring the blue dot into the ring.',
          detail:'Check the edges before you shoot.'};
      // Bridge a short missed detection with the last general framing cue.
      // Never retain an alignment, zoom, light or distance instruction here.
      if(item?.type==='Scenery'&&!item.pinned&&lastFrame-advice?.at<850&&
        ['Keep all the items inside the frame.','Frame the set. Match the dot to the ring.'].includes(advice.key))
        return {...guide,stage:'aim',arrow:'◎',instruction:advice.key};
      if(plan.edge||item?.featured&&lastFrame<edgeUntil)
        return {...guide,stage:'aim',arrow:'◎',instruction:'Check the edges of this shot.'};
      if(plan.scenic&&lastFrame<bounceUntil)
        return {...guide,stage:'aim',arrow:'◎',instruction:'Steady the phone and match the dot.'};
      // Edge/lighting advice goes through the same persistence filter as
      // every other tabletop message, even when the reticle is centred.
      if(arranged)return {...guide,stage:'aim',arrow:'◎',instruction:advice.key,
        detail:guide.detail===advice.key?'Keep all the items inside the frame.':guide.detail};
      if(item?.type==='Animal'||item?.type==='Scenery'&&!item.pinned&&lastFrame-animalAt<1200&&!table?.target)
        return {...guide,stage:'aim',arrow:'◎',instruction:'Get to eye level. Match the dot.'};
      if(item?.type==='Vehicle')return {...guide,stage:'aim',arrow:'◎',instruction:'Try a lower angle. Match the dot.'};
      if(item?.label==='vase'||item?.label==='potted plant')return {...guide,stage:'aim',arrow:'◎',instruction:'Find a clean background. Match the dot.'};
      if(item?.type==='Scenery'&&!item.pinned&&lastFrame-advice?.at<850){
        const fresh=lastFrame-advice.at<460&&tableContext(table,lastFrame);
        return {...guide,stage:'aim',arrow:'◎',instruction:fresh?advice.key:'Frame the set. Match the dot to the ring.'};
      }
      return {...guide,stage:'aim',arrow:'◎',instruction:plan.point?.type==='Group'?
        'Frame the group. Bring the dot into the ring.':'Bring the blue dot into the ring.'};
    }
    if(base.kind!=='scene'||!plan||Math.abs(state.scene?.horizon?.angle??0)>1.5)return base;
    if(state.mode==='upload')return plan.factor>1.01?{...base,instruction:'Preview a suggested crop.',detail:lookReasons[plan.style]}:
      {...base,instruction:'Keep the full frame.',detail:lookReasons[plan.style],arrow:'✓'};
    return landscapeCue(plan,base,state.mirror);
  }
  function fail(){unavailable=true;stopWorker();}
  // Run a single low-rate inference after the viewfinder is usable. Never
  // queue multiple bitmaps or run inference on the UI thread.
  function needsContext(){
    return state.mode==='camera'&&state.poseSource==='auto'&&!state.calibration&&
      (!state.projected||!faceAnchor(state.projected)||!state.composition||
       state.projected[0].y>.5||performance.now()-started<1800);
  }
  async function detect(){
    if(!allowed()||!active||inFlight||(portrait()&&!needsContext())||heldZoom||document.hidden||state.busy||sheet.open)return;
    const now=performance.now();
    const acquiring=now-started<1600||point?.type==='Distant person'&&now-distantAt>900||!!group||!!table?.items.length||point?.featured;
    if(now-lastTask<(state.inferenceInterval<=120?(acquiring?470:900):1450))return;
    inFlight=true;lastTask=now;
    const id=serial,owner=worker;
    try{
      const bitmap=await createImageBitmap(frameCanvas(400));
      if(owner!==worker||serial!==id||!allowed()){bitmap.close();if(owner===worker)inFlight=false;return;}
      const checkCenter=state.mode==='camera'&&!point?.pinned&&state.inferenceInterval<=180&&
        state.scene?.brightness>=48&&(acquiring||point?.type==='Distant person');
      worker.postMessage({id,bitmap,checkCenter},[bitmap]);timeout=setTimeout(fail,6000);
    }catch{if(owner===worker)fail();}
  }
  function schedule(now){
    if(unavailable||loading||(portrait()&&!needsContext())||heldZoom||sheet.open)return;
    // Geometry works from the very first frame. Allow the pose worker the
    // first sample before spending memory on a second detector. Never wait
    // indefinitely for pose assets on a slow connection.
    if(state.mode==='camera'&&(state.inferenceInterval>230||
       (finder.dataset.trackingFrame==='0'&&now-started<1000)))return;
    if(active){detect();return;}
    if(!window.Worker||!window.OffscreenCanvas||!window.createImageBitmap)return;
    try{
      const owner=worker=new Worker(new URL('./subject-worker.js?v=34',import.meta.url));
      loading=true;timeout=setTimeout(fail,16000);
      worker.onerror=()=>{if(owner===worker)fail();};
      worker.onmessage=({data})=>{
        if(owner!==worker)return;
        clearTimeout(timeout);
        if(data.type==='unavailable'){fail();return;}
        if(data.type==='ready'){loading=false;active=true;detect();return;}
        inFlight=false;
        if(data.id!==serial||!allowed()||document.hidden||sheet.open||state.busy||heldZoom||performance.now()-lastTask>1300)return;
        confirmed=data.detections;checked=performance.now();
        objects=objectsInFrame(data.detections);
        if(!point?.pinned){
          const animal=objects.some(o=>o.type==='Animal'&&o.score>.52&&o.w*o.h>.055);
          table=animal?null:updateTable(table,feature,checked,data.detections);
          if(portrait()){
            if(tableContext(table,checked))updateAnalysis();
            return;
          }
          const nextGroup=state.mode==='camera'&&!preferTable(table,confirmed,checked)?groupSubject(confirmed):null;
          if(nextGroup){
            group=nextGroup;groupAt=checked;
            point=group;previous=feature;missed=0;return;
          }
          if(group&&checked-groupAt<950)return;
          group=null;
          const distant=state.mode==='camera'?distantSubject(confirmed):null;
          if(distant)distantAt=checked;
          // A single missed person box must not select the background
          // instead. The live patch still has to match on every frame.
          if(!distant&&point?.type==='Distant person'&&checked-distantAt<1900)return;
          const named=state.mode==='camera'&&look==='auto'?objects.find(o=>!peripheral(o)):objects[0];
          const featured=named&&named.score>=.54&&named.w*named.h>.035&&
            (['Animal','Vehicle'].includes(named.type)||['vase','potted plant'].includes(named.label));
          if(!distant&&!featured&&point?.featured&&!table?.target&&checked-point.lastSeen<1120)return;
          const best=distant??(featured?{...named,featured:true,lastSeen:checked}:structure(feature?.point)?feature.point:named);
          if(best){point=best;previous=feature;missed=0;}
          else if(++missed>=2){point=feature?.point??null;}
          if(state.mode==='camera'&&table?.target&&performance.now()-lastTask<400){
            showPlan();updateAnalysis();
          }
          if(state.mode!=='camera'){showPlan();updateAnalysis();}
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
      if(!point?.pinned)point=null;locked=null;
      if(worker&&now-started>3500&&!needsContext())stopWorker();
    }
    feature=features(image,state.scene?.horizon,state.mode==='camera');lastFrame=now;
    if(table)table=updateTable(table,feature,now);
    if(look==='auto'&&locked?.anchor?.type==='Scenery'&&feature.context?.type==='Scenery'&&
       (!feature.point||feature.point.type==='Detail'))feature.point=feature.context;
    if(point?.type==='Distant person'&&now-distantAt>=1900)point=null;
    if(group&&now-groupAt>1300)group=null;
    const grouped=group&&!point?.pinned&&!portrait()&&(feature.point||feature.context);
    if(grouped){
      // Move the existing group with the scene between detector responses.
      // A new detection replaces this estimate, never count it as a new person.
      if(previous&&group===point&&now-groupAt<700){
        const moved=trackScenery(previous,feature,group);
        if(moved&&Math.hypot(moved.x-group.x,moved.y-group.y)<.085)group=moved;
      }
      point=group;
    }
    if(!grouped&&!point?.pinned&&!point?.featured&&point?.type!=='Distant person'&&(structure(point)||structure(feature.point)))point=feature.point;
    if(point&&!point.region&&(point.pinned||point.type!=='Detail'&&!structure(point))&&previous&&state.mode==='camera'){
      const tracked=point.featured&&now-point.lastSeen>1300?null:
        (point.featured?trackShape(previous,feature,point):null)??trackPoint(previous,feature,point,point.type==='Distant person');
      if(tracked)point=tracked;
      else if(point.pinned&&feature.w===previous.w&&feature.h===previous.h&&
        feature.tone.every((v,i)=>Math.abs(v-previous.tone[i])<5)){missed=0;}
      else if(point.pinned&&++missed<2){plan=null;locked=null;chip.hidden=true;paint('');return;}
      else{
        if(point.pinned){
          state.composition=null;lostUntil=now+900;
        }
        point=null;objects=[];
      }
      if(tracked)missed=0;
    }
    previous=feature;
    if(!grouped&&!portrait()&&!heldZoom&&(!point||point.region||point.type==='Detail'))point=feature.point;
    if(!grouped&&!point?.pinned&&!portrait()&&state.mode==='camera'&&performance.now()-checked<700){
      const distant=distantSubject(confirmed);
      if(distant&&point?.type!=='Distant person')point=distant;
    }
    showPlan();schedule(now);
  }
  function pin(x,y){
    if(!allowed()||state.busy||sheet.open||state.calibration)return;
    if(!feature)refreshScene();
    if(!feature)return;
    if(portrait()&&state.mode==='upload'){toast('Tap a subject in the live camera.');return;}
    locked=null;lostUntil=0;heldZoom=false;point=selectedSubject(objects,{x,y});previous=feature;missed=0;
    assistance=null;
    group=null;table=null;state.liveAim=null;
    state.composition=null;state.cueMemory=null;state.readySince=0;
    showPlan();updateAnalysis();
    if(portrait())toast('Keep the landmark beside the person.');
    else if(!plan)toast('Subject selected.');
  }
  function cycle(step){
    if(!allowed()||portrait()||state.calibration||state.busy||!feature)return;
    look=looks[(looks.indexOf(look)+step+looks.length)%looks.length];
    locked=null;lostUntil=0;heldZoom=false;showPlan();updateAnalysis();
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
    $('#compositionSummary').textContent=person?'Person + background':plan?.point?.type||point?.type||feature?.kind||'Scenery';
    $('#compositionReason').textContent=person?'Tap a landmark beside the person. The guide leaves room on that side.':heldZoom?'Zoom applied. Use the shutter when ready.':plan?lookReasons[plan.style]:'Tap a subject to place it in the frame.';
    if(!person&&plan?.point?.arranged)$('#compositionReason').textContent=tableCue(plan.point,table?.warning);
    if(plan&&point?.type==='Night lights'&&!point.region)$('#compositionReason').textContent='Keep the lights and their reflection.';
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
    const aligned=plan?.aligned&&!plan.leveling;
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
    if(!p.aligned||p.leveling)return;
    // Confirm against the current frame at the tap, including after a dialog.
    refreshScene();updateAnalysis();
    if(!plan?.aligned||plan.leveling||portrait()||Math.abs(plan.zoom-p.zoom)>.02||lastFrame<=0)return;
    const third=plan.third,epoch=state.epoch;
    await setCaptureZoom(plan.zoom,true);
    if(epoch===state.epoch&&heldZoom){finalThird=third;showPlan();updateAnalysis();}
  }
  for(const [index,id] of looks.entries()){
    const btn=document.createElement('button');btn.type='button';btn.dataset.look=id;btn.textContent=lookNames[index];
    btn.onclick=()=>{locked=null;look=id;heldZoom=false;showPlan();renderSheet();updateAnalysis();};controls.append(btn);
  }
  chip.onclick=e=>chip.dataset.apply==='true'?commit(plan):open(e);
  $('#compositionReset').onclick=()=>{
    locked=null;point=feature?.point??null;objects=[];table=null;look='auto';heldZoom=false;missed=0;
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
    get followingScene(){return !!(plan?.scenic||locked?.placement)&&!plan?.leveling&&!portrait()&&allowed();},
    get reference(){
      if(!plan?.point?.arranged||performance.now()-lastFrame>550||portrait()||!table?.target)return null;
      return {frame:feature,members:table.target.members};
    },
    get aim(){return plan&&!plan.aligned&&!plan.leveling?plan.dot:null;},
    get stage(){return plan?.leveling?'level':plan?'aim':heldZoom?'finish':locked?'select':null;},
    get horizon(){return locked?.line;},

    sceneOnly(p){
      if(!allowed()||state.calibration||state.poseSource!=='auto')return false;
      if(state.mode==='camera'&&!point?.pinned&&group&&performance.now()-groupAt<1300)return true;
      if(state.mode==='camera'&&incidentalPose(p))return true;
      if(state.mode==='camera'&&!point?.pinned&&p?.[0]&&
         !(state.quality?.eyeAt&&performance.now()-state.quality.eyeAt<1000&&['open','closed'].includes(state.quality.eyes))){
        // A hand holding a device can produce a full pose with a "head"
        // near the lower edge. Check the independent subject box first.
        const low=p[0].y>.5&&(!faceAnchor(p)||p[0].x<.25||p[0].x>.75);
        const now=performance.now();
        // A hand near the lower edge may fill the detector just as it
        // loses the desk. Keep context through that brief interruption.
        const tableEdge=now-advice?.at<1000&&Math.abs(p[0].x-.5)>.34;
        if(low&&!state.composition&&(now-state.previewAt<1150||tableEdge)&&!matchingPerson(confirmed,p))return true;
        if(now-checked<1200&&propConflict(confirmed,p)){
          if(state.composition){state.composition=null;state.cueMemory=null;}
          return true;
        }
      }
      // Specular highlights near the bottom edge can look like a face
      // below both shoulders. Wait for a person box or an upright pose.
      if(state.mode==='camera'&&!state.composition&&!point?.pinned&&p?.[0]?.y>.72&&
        (p[11]?.y+p[12]?.y)/2-p[0].y<.024&&!matchingPerson(confirmed,p)&&!faceOnly(p))return true;
      if(state.mode==='camera'&&!state.composition&&!point?.pinned&&p?.[0]&&
        performance.now()-state.previewAt<1150&&!matchingPerson(confirmed,p)){
        const head=faceAnchor(p),rise=(p[11]?.y+p[12]?.y)/2-p[0].y;
        const torso=[11,12,23,24].every(i=>(p[i]?.visibility??0)>.74);
        const upright=torso&&rise>.063&&(p[23].y+p[24].y-p[11].y-p[12].y)/2>.09;
        if(!upright&&(!head||!(rise>.04)||(!faceOnly(p)&&(!torso||head.width<.038||rise<Math.abs(p[11].x-p[12].x)*.19))))return true;
      }
      // Hands pouring a drink can produce an isolated pose. Give a clear,
      // upright face or a matching person with a torso immediate priority.
      if(state.mode==='camera'&&!point?.pinned&&tableContext(table,performance.now())){
        if(!p?.[0])return false;
        const face=faceAnchor(p),rise=(p[11]?.y+p[12]?.y)/2-p[0].y;
        const human=tablePortrait(confirmed,p,table.items);
        const body=human&&[11,12,23,24].every(i=>(p[i]?.visibility??0)>.7)&&rise>.035;
        if(!body&&!(face&&rise>.025&&(human||faceOnly(p)&&!table?.target))){
          if(!human&&state.composition&&performance.now()-state.previewAt<2000){
            state.composition=null;state.cueMemory=null;
          }
          return true;
        }
      }
      // Only a weak first detection on an ambiguous scene needs confirmation.
      // Redrawing the UI must not count as another camera observation.
      const uncertain=state.mode==='camera'&&!state.composition&&
        personVisible(p)&&!faceOnly(p);
      personCandidate=uncertain?pendingPortrait(personCandidate,p,state.lastDetectionAt):null;
      if(personCandidate!==null)return true;
      if(!sceneConflict(feature,p))return false;
      return !(state.mode==='upload'||performance.now()-checked<2000)||!matchingPerson(confirmed,p);
    },
    get background(){return !!point?.pinned&&portrait()&&allowed()&&!state.calibration;}};
}
