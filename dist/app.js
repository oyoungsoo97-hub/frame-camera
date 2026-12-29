import {liveCue,settleLight,paintSight} from './guide-lock.js?v=34';
import {composition} from './composition.js?v=34';
import {pixelsInBox,halfSample,features} from './scene-plan.js?v=34';
import {compositionQuality} from './arrangement.js?v=34';
import {attachReview,edgeWarning} from './frame-review.js?v=34';
import {planRetake} from './view-plan.js?v=34';
import {liftShadows,retryInShadow,hasPoseDetail} from './pose-runner.js?v=34';
import {framingWindow,faceOnly} from './framing.js?v=34';
import {darkroom,develop} from './darkroom.js?v=34';
import {filmById} from './film-engine.js?v=34';
import {encodePNG,decodePhoto,cropPhoto} from './film-process.js?v=34';
import {photoFile,archive} from './prints.js?v=34';
import {shootModes} from './shoot.js?v=34';
import {advanceHold,captureFrames} from './capture-session.js?v=34';
import {makeStill,takeStill} from './still.js?v=34';
import {markBurstPick,catalogEntry,readPhoto,readPreview,cachePreview,removePhoto,loadPhotoDatabase,writePhoto} from './gallery-storage.js?v=34';
import {initLocalization,translateText,getLocale,getLanguage} from './i18n.js?v=34';
import {isNative,shareNativePhotos,bindNativeLifecycle} from './native-bridge.js?v=34';
import {styles,poses,cropRect,projectLandmarks,analyzePose,smoothLandmarks,clamp,posePacks} from './coach.js?v=34';
import {availableCameras,cameraNames,zoomRange,zoomSteps,applyCameraZoom,supportsZoomValue} from './camera-lenses.js?v=34';
import {withDeadline} from './camera-session.js?v=34';
import {smoothMetric,createCalibration,sameCamera,estimateMetricGuide,metricPresentation,formatDistance,formatDepth} from './metric-guide.js?v=34';
import {EyeCheck} from './eye-check.js?v=34';
import {frameSize} from './pose-runner.js?v=34';
import {compareBurst,pickNote,burstPicks} from './shot-choice.js?v=34';
import {reviewAdvice} from './shot-help.js?v=34';
import {qualityStats,canAutoShoot,analyzeScene} from './photo-analysis.js?v=34';
import {automaticPose,visiblePoseCue,planFrame,closePortrait,guideCue,sight,portraitSight,shadedFace,shadedPortrait,bodyResponse} from './auto-guide.js?v=34';
import {recommendPose,settlePose,jointCue,sceneryCue,personVisible} from './live-coach.js?v=34';
import {createPresentationWriter,settleCue,cueIntent} from './quality-engine.js?v=34';
import {SessionDiagnostics} from './diagnostics.js?v=34';
import {beginCamera} from './startup.js?v=34';
const writer=createPresentationWriter(),diagnostics=new URLSearchParams(location.search).get('diagnostics')==='1'?new SessionDiagnostics():null;
if(diagnostics)window.__frameDiagnostics={snapshot:()=>diagnostics.snapshot()};
const $=s=>document.querySelector(s), $$=s=>[...document.querySelectorAll(s)];
const state={view:'studio',mode:'idle',style:'travel',pose:'relax',mirror:false,facing:'environment',grid:false,guide:true,voice:false,auto:false,holdTime:2000,timer:0,ratio:.75,raw:null,result:null,stream:null,model:null,modelPromise:null,modelMode:'IMAGE',lastVideoTime:-1,lastInference:0,lastSpoken:'',lastSpeechAt:0,readySince:0,autoLatched:false,busy:false,epoch:0,photo:null,photos:[],db:null,objectUrls:[],imageUrl:null,previewUrl:null,loop:0,missingSince:0,cameraStarting:false,cameraAbort:null};
state.calibration=null;state.metricSamples=null;state.metricLostAt=0;
Object.assign(state,{autoCoach:true,bodyTracking:true,poseCoaching:true,poseGuide:false,poseSource:'auto',mood:'natural',posePlan:null,cueMemory:null,lastAnnouncementAt:0,softwareZoom:1,cameraBaseZoom:1,requestedDeviceId:null,cameras:[],lensBusy:false,lensIntent:0,composition:null,runner:null,tracking:false,inferenceInterval:100,previewAt:0,lastPoseSeen:0});
Object.assign(state,{pack:'travel',targetX:null,scene:null,focus:false,bestShot:true,faceModel:null,faceStatus:'idle',quality:null,lastQuality:0,lastScene:0,burstPreviewUrls:[]});
const sample=$('#sampleImage'), video=$('#video'), finder=$('#viewfinder');
const icons={find:'◎',distance:'↔',position:'↔',vertical:'↕',pose:'✧',ready:'✓',error:'!'};
const paths={
  relax:'M50 28v38m-16-34-6 23 4 15m34-38 6 23-4 15M34 32l16-5 16 5M50 66l-11 30m11-30 11 30',
  hip:'M50 28v38m-16-34-6 23 4 15m34-38 15 19-27 10M34 32l16-5 16 5M50 66l-11 30m11-30 11 30',
  step:'M50 28v38m-16-34-10 22 5 15m37-37 10 16-7 15M34 32l16-5 16 5M50 66l-8 16-16 14m24-30 12 16 8 14',
  hands:'M50 28v38m-16-34-5 18 21 11m16-29 5 18-21 11M34 32l16-5 16 5M50 66l-11 30m11-30 11 30',
  sit:'M50 28v35m-16-31-5 22 28 10m9-32 5 23-13 9M34 32l16-5 16 5M50 63l24 5-3 28M50 63l-20 8 3 25',
  chin:'M50 28v35m-16-31-5 22 28 10m9-32 10 15-24-22M34 32l16-5 16 5M50 63l24 5-3 28M50 63l-20 8 3 25',
  wave:'M50 28v38m-16-34-6 23 4 15m34-38 12 12 5-23M34 32l16-5 16 5M50 66l-11 30m11-30 11 30'
};
function poseSvg(id){return `<svg viewBox="0 0 100 108" aria-hidden="true"><circle cx="50" cy="15" r="8"/><path d="${paths[id]}"/></svg>`;}
function renderPoses(){
  const pack=posePacks.find(p=>p.id===state.pack);const visible=pack?poses.filter(p=>pack.poses.includes(p.id)):poses;
  const tabs=posePacks.map(p=>`<button data-pack="${p.id}" class="${state.pack===p.id?'active':''}" aria-pressed="${state.pack===p.id}">${p.name}</button>`).join('')+`<button data-pack="all" class="${state.pack==='all'?'active':''}" aria-pressed="${state.pack==='all'}">All</button>`;$('#packTabs').innerHTML=tabs;$('#libraryPacks').innerHTML=tabs;
  $('#poseCards').innerHTML=visible.map(p=>`<button class="pose-card ${state.pose===p.id?'active':''}" data-pose="${p.id}" aria-label="${p.name} Pose" aria-pressed="${state.pose===p.id}">${poseSvg(p.id)}<span>${p.name}</span></button>`).join('');
  $('#poseLibrary').innerHTML=visible.map((p,i)=>`<button class="library-pose" data-select-pose="${p.id}"><div class="library-pose-visual"><span class="library-pose-num">POSE / 0${i+1}</span>${poseSvg(p.id)}</div><div class="library-pose-text"><h3>${p.name}</h3><p>${p.tip}</p><p class="gaze-note">${p.gaze??'Keep your gaze relaxed, toward the camera.'}</p><span>Use this pose <b>↗</b></span></div></button>`).join('');
  const chosen=poses.find(p=>p.id===state.pose);$('#poseCaption').textContent=chosen.sub+' '+(chosen.gaze??'Keep your gaze relaxed, toward the camera.');
}
function selectPack(id){
  state.pack=id;const pack=posePacks.find(p=>p.id===id);
  if(pack){selectStyle(pack.style);selectPose(pack.poses[0]);}else renderPoses();savePrefs();
}
function selectPose(id,automatic=false){
  state.cueMemory=null;
  if(!automatic){shoot.end();state.poseSource='manual';state.poseCoaching=true;writer.text($('#poseReason'),'Manual pose selected.');syncCoachSettings();}
  const pose=poses.find(p=>p.id===id);if(!pose)return;
  if(!!poses.find(p=>p.id===state.pose)?.seated!==!!pose.seated)clearCalibration('Posture changed. Calibrate again for standing poses.');
  state.pose=id;if(pose.seated&&state.style!=='seated')selectStyle('seated');else if(!pose.seated&&state.style==='seated')selectStyle('portrait');else if(id==='step'&&state.style==='portrait')selectStyle('full');
  state.readySince=0;state.autoLatched=false;renderPoses();updateAnalysis();savePrefs();
}
function activeStyle(){return {...styles[state.style],x:state.targetX??styles[state.style].x};}
function selectStyle(id,automatic=false,fromPlanner=false){
  if(!automatic){shoot.end();setAutoCoach(false);}
  state.style=id;state.targetX=null;state.readySince=0;state.autoLatched=false;
  $$('[data-style]').forEach(b=>{b.classList.toggle('active',b.dataset.style===id);b.setAttribute('aria-pressed',String(b.dataset.style===id));});
  $('#styleDescription').textContent=styles[id].description;$('#photoType').textContent={travel:'TRAVEL PORTRAIT',full:'FULL BODY',portrait:'PORTRAIT',seated:'SEATED PORTRAIT'}[id];
  if(id==='seated'&&!poses.find(p=>p.id===state.pose)?.seated){state.pose='sit';clearCalibration();renderPoses();}
  if(id!=='seated'&&poses.find(p=>p.id===state.pose)?.seated){state.pose='relax';renderPoses();}
  if(id==='portrait'&&state.pose==='step'){state.pose='relax';renderPoses();}
  if(!fromPlanner){updateAnalysis();savePrefs();}
}
function savePrefs(){if(shoot.active())return;try{localStorage.setItem('frame-settings',JSON.stringify({cameraFirstVersion:3,style:state.style,pose:state.pose,pack:state.pack,grid:state.grid,bodyTracking:state.bodyTracking,poseCoaching:state.poseCoaching,poseGuide:state.poseGuide,mood:state.mood}));}catch{}}
function showView(name){if(name!=='studio'){scenery.reset({keepZoom:state.guidedZoom});setFocus(false);}state.view=name;document.body.dataset.view=name;room.refresh();['studio','poses','gallery'].forEach(v=>$('#'+v+'View').hidden=v!==name);$$('[data-view]').forEach(b=>b.classList.toggle('active',b.dataset.view===name));$('#pageLabel').textContent={studio:'Studio',poses:'Pose library',gallery:'Gallery'}[name];if(state.stream)state.stream.getVideoTracks().forEach(t=>t.enabled=name==='studio');state.readySince=0;if(name==='gallery'){galleryPage=0;renderGallery();}else{renderToken++;selection++;}window.scrollTo({top:0,behavior:'instant'});if(name==='studio'){setFocus(true);requestAnimationFrame(()=>{if(state.mode==='upload')refreshScene();updateAnalysis();});}}
function toast(message){$('#toast').textContent=message;$('#toast').hidden=false;clearTimeout(state.toastTimeout);state.toastTimeout=setTimeout(()=>$('#toast').hidden=true,3800);}
function setStatus(message){$('#statusMessage').textContent=message;}
function cameraNotice(message,error=false){$('#cameraStatus').textContent=message;$('#cameraStatus').classList.toggle('error',error);if(state.mode==='idle'){$('#gateStart').textContent=state.cameraStarting?'Cancel':'Enable camera';$('#gateDetail').textContent=message||'Allow camera access to see your live guide.';$('#gateTitle').textContent=error?'Your camera is waiting.':state.cameraStarting?'Opening your camera…':'Your camera is paused.';}}
function cameraButton(label,busy=false){$('#cameraBtn span').textContent=label;$('#cameraBtn').disabled=false;$('#cameraBtn').setAttribute('aria-busy',String(busy));}
function setEngine(text,error=false){$('#engineLabel').textContent=text;$('#engineLabel').classList.toggle('engine-error',error);}
function calibrationContext(){
  const live=state.mode==='camera',settings=state.stream?.getVideoTracks()[0]?.getSettings()??{};
  return {mode:state.mode,epoch:state.epoch,width:live?video.videoWidth:sample.naturalWidth,height:live?video.videoHeight:sample.naturalHeight,facing:live?state.facing:'photo',deviceId:live?settings.deviceId:null,softwareZoom:state.softwareZoom,zoom:Number.isFinite(settings.zoom)?settings.zoom:1};
}
function syncCalibrationUi(){
  $('#metricSetupBtn').textContent=state.calibration?'Recalibrate':'Set cm / m';
  $('#metricState').textContent=state.calibration?(state.mode==='demo'?'Demo · cm / m estimates':'cm / m estimates'):'cm / m · needs setup';
  $('#clearScaleBtn').hidden=!state.calibration;
  $('#liveScaleBtn').textContent=state.calibration?(state.calibration.distanceMeters===null?'≈ cm · height reference':'≈ cm / m · calibrated'):'Add height for cm';
  $('#focusScaleBtn').textContent=state.calibration?'≈ cm':'Set up';
}
function clearCalibration(message=''){
  const wasSet=!!state.calibration;state.calibration=null;state.metricSamples=null;state.metricLostAt=0;
syncCalibrationUi();
  if(message&&wasSet)toast(message);
}
function openCalibration(event){
  if(state.style==='seated'){toast('Seated poses use visual guidance. Metric calibration needs an upright standing person.');return;}
  if($('#controlsDialog').open)$('#controlsDialog').close();
  $('#scaleError').textContent='';$('#heightCm').removeAttribute('aria-invalid');$('#distanceM').removeAttribute('aria-invalid');
  $('#scaleContext').textContent=state.mode==='demo'?'Demo photo: use hypothetical values to preview the guide. These are not measurements of the person in this image.':state.mode==='upload'?'Photo preview: enter the person’s height and the camera distance when this photo was taken.':'Show your head and both feet. Enter your height for sideways estimates. Add the current camera distance only if you know it.';
  openDialog($('#scaleDialog'),event?.currentTarget);
}
function calibrate(event){
  event.preventDefault();$('#heightCm').removeAttribute('aria-invalid');$('#distanceM').removeAttribute('aria-invalid');
  try{
    if(!state.raw)throw Error('Start the camera or tap Try demo first, then wait for a person to be detected.');
    const context=calibrationContext();
    const visible=projectLandmarks(state.raw,context.width,context.height,finder.clientWidth,finder.clientHeight,state.mode==='camera'&&state.mirror,state.softwareZoom);
    state.calibration=createCalibration({heightCm:$('#heightCm').value,distanceM:$('#distanceM').value,raw:state.raw,visible,context,allowHeightOnly:true});
    state.guideRole=null;state.cueMemory=null;state.metricLostAt=0;state.readySince=0;syncCalibrationUi();$('#scaleDialog').close();updateAnalysis();
    toast(state.mode==='demo'?'Demo scale set. All distances are hypothetical estimates.':state.calibration.distanceMeters===null?'Height set. Sideways estimates use cm. Add distance for forward/backward estimates.':'Scale set. Movement estimates now use cm and m.');
  }catch(error){$('#scaleError').textContent=error.message;const field=/height/.test(error.message)?$('#heightCm'):/distance/.test(error.message)?$('#distanceM'):null;if(field){field.setAttribute('aria-invalid','true');field.focus();}}
}
function setSource(mode){
  clearTimeout(state.toastTimeout);$('#toast').hidden=true;
  scenery.reset({newSource:true});state.projected=null;
  delete finder.dataset.portraitTip;delete finder.dataset.phase;
  if(mode!==state.mode&&shoot.active())shoot.end();
  if(mode!==state.mode)state.composition=null;
  if(mode!=='upload')state.importedFile=null;
  if(mode==='demo'){sample.src='assets/demo-portrait.jpg';sample.alt='Example portrait of a person standing on a seaside promenade';}
  if(mode==='idle'){
    for(const id of ['passDialog','storyDialog'])if($('#'+id).open)$('#'+id).close();
    if($('#filmDialog').open&&!$('#photoDialog').open)$('#filmDialog').close();
  }
  room.refresh();
  $('#cueScaleBtn').hidden=true;state.cueMemory=null;state.mode=mode;const live=mode==='camera';$('#previewMode').hidden=mode!=='demo'&&mode!=='upload';$('#previewMode').textContent=mode==='demo'?'Demo photo':'Photo preview';const active=live||mode==='demo'||mode==='upload';$('#cameraGate').hidden=active;sample.hidden=mode!=='demo'&&mode!=='upload';$('#finderTip').hidden=!active;$('#guideSvg').hidden=!active;$('#liveScaleBtn').hidden=!active;$('#grid').hidden=!active||!state.grid;$('#shutter').disabled=state.busy||!active;document.body.dataset.cameraMode=mode;$('#sourceLabel').textContent=live?'LIVE':mode==='upload'?'Gallery':mode==='demo'?'Demo photo':'FRAME';$('#sourceTag').textContent=live?'On device':mode==='upload'?'Photo mode':mode==='demo'?'Demo mode':'Camera';$('#sourceDot').classList.toggle('live',live);$('#analysisLabel').textContent=live?'LIVE GUIDANCE':mode==='upload'?'Photo guidance':'Demo guidance';$('#coachSubtitle').textContent=live?'Guidance that moves with you':'See exactly where to move.';$('#cameraBtn span').textContent=live?'Stop camera':'Start camera';$('#cameraBtn').classList.toggle('active',live);$('#demoBtn').hidden=mode==='demo';$('#sampleAnalyzeBtn').hidden=live;$('#shutter').setAttribute('aria-label',live?'Take photo':mode==='upload'?'Save this framing':'Capture demo photo');renderQuality();renderScene();renderLensControls();}
async function ensureModel(mode='IMAGE'){
  if(!state.modelPromise){
    setEngine('Loading pose coach…');
    state.modelPromise=(async()=>{
      const {FilesetResolver,PoseLandmarker}=await import('./vendor/vision_bundle.mjs');
      const vision=await FilesetResolver.forVisionTasks(new URL('./vendor/wasm',location.href).href);
      const base={modelAssetPath:new URL('./vendor/pose_landmarker_lite.task',location.href).href};
      const opts={baseOptions:{...base,delegate:'CPU'},runningMode:mode,numPoses:1,minPoseDetectionConfidence:.5,minPosePresenceConfidence:.5,minTrackingConfidence:.5,outputSegmentationMasks:false};
      return PoseLandmarker.createFromOptions(vision,opts);
    })().then(m=>{state.model=m;state.modelMode=mode;return m;}).catch(e=>{state.modelPromise=null;state.model=null;throw e;});
  }
  const model=await state.modelPromise;
  primeVision();
  if(state.modelMode!==mode){await model.setOptions({runningMode:mode});state.modelMode=mode;state.lastVideoTime=-1;}
  return model;
}
function modelError(error){
  console.error('Pose model unavailable:',error);state.raw=null;state.result=null;setEngine('Manual guide',true);
  setStatus('Pose tracking is unavailable. You can still take photos and follow the outline.');
  const retry=document.createElement('button');retry.textContent='Retry tracking';retry.className='text-button';retry.style.marginTop='7px';retry.onclick=async()=>{setStatus('');if(state.mode==='camera'){try{await ensureModel('VIDEO');state.tracking=true;setEngine('Live pose tracking');startLoop();}catch(e){modelError(e);}}else analyzeImage();};$('#statusMessage').append(retry);
  renderResult({detected:false,ready:false,score:null,kind:'error',instruction:'Follow the outline.',detail:'Use the outline to frame your photo while automatic tracking is unavailable.',metrics:[]});
}
async function analyzeImage(){
  if(state.mode==='idle'){sample.hidden=false;setSource('demo');}
  const epoch=state.epoch;
  try{
    await sample.decode();if(state.mode==='camera'||epoch!==state.epoch)return;
    if(state.mode==='upload'){refreshScene();updateAnalysis();}
    const model=await ensureModel('IMAGE');if(state.mode==='camera'||epoch!==state.epoch)return;
    const result=model.detect(sample);state.raw=result.landmarks[0]??null;setEngine(state.mode==='upload'?'Photo pose tracking':'Demo pose tracking');updateAnalysis();refreshScene();if(!state.result?.detected)updateAnalysis();
  }catch(e){if(epoch===state.epoch&&state.mode!=='camera')modelError(e);}
}
function drawGuide(){
  if(!state.poseCoaching||!state.poseGuide||state.result?.portraitOnly||state.mode==='idle'||(state.mode==='camera'&&!state.result?.detected)){$('#targetGuide').innerHTML='';$('#targetLabel').hidden=true;return;}
  const s=activeStyle(),cx=s.x*300;
  const top=s.top*400,bottom=(s.top+s.height)*400;
  const height=bottom-top;
  const scale=height/(state.style==='seated'?65:s.full?90:60),scaleX=scale*.75/(finder.clientWidth/finder.clientHeight);
  const color=state.result?.ready?'#7c9aff':'#ffffff';
  $('#targetGuide').innerHTML=state.guide?`<g transform="translate(${cx-50*scaleX} ${top-6*scale}) scale(${scaleX} ${scale})" stroke="${color}" stroke-opacity=".70" stroke-width=".85" fill="none" stroke-dasharray="3 2"><circle cx="50" cy="15" r="9"/><path d="${paths[state.pose]}"/><path d="M35 31 39 66h22l4-35" stroke-opacity=".3"/></g><path d="M${cx-32} ${bottom+5}h64" stroke="${color}" stroke-width="1" stroke-dasharray="3 3"/>`:'';
  $('#targetLabel').hidden=!state.guide||state.result?.detected;$('#targetLabel').firstChild.textContent='Stand here ';
}
function updateAnalysis(){
  if(!finder.clientWidth||state.mode==='idle')return;
  let projected=null;
  if(state.raw){const sw=state.mode==='camera'?video.videoWidth:sample.naturalWidth,sh=state.mode==='camera'?video.videoHeight:sample.naturalHeight;if(sw&&sh)projected=projectLandmarks(state.raw,sw,sh,finder.clientWidth,finder.clientHeight,state.mode==='camera'&&state.mirror,state.softwareZoom);}
  if(scenery.sceneOnly(projected))projected=null;
  state.projected=projected;
  const guided=state.autoCoach&&!shoot.active()&&['camera','demo'].includes(state.mode);
  const automatic=guided&&state.poseSource==='auto'&&!state.calibration;
  if(automatic){
    const previous=state.composition;
    // Mask the detected person before choosing a third for this shot.
    if(!previous&&(personVisible(projected)||faceOnly(projected))){
      try{state.scene=sampleScene();}catch{} // pose guidance can operate without a frame readback
    }
    const side=scenery.personSide(projected);
    const plan=state.composition=planFrame(previous,projected,side?{...state.scene,meaningful:true,targetX:side}:state.scene,performance.now());
    if(plan&&(!previous||plan.targetX!==previous.targetX||plan.crop!==previous.crop||plan.style!==state.style)){
      selectStyle(plan.style,true,true);state.targetX=plan.targetX;
      state.cueMemory=null;state.posePlan=null;
      if(state.poseCoaching){
        state.pose=automaticPose(projected,state.style,{mood:state.mood,aspect:finder.clientWidth/finder.clientHeight,lightIssue:state.scene?.lightIssue}).id;
        renderPoses();
      }
    }
  }
  const aspect=finder.clientWidth/finder.clientHeight;
  const measuredFace=automatic&&useShadowGuide()&&shadedPortrait(state.shadeFace,performance.now(),state.scene.lighting);
  const close=measuredFace||automatic&&closePortrait(projected,aspect);
  const framing=automatic&&!close&&!state.poseGuide?framingWindow(projected,state.composition,aspect):null;
  const base=analyzePose(projected,state.style,state.pose,state.targetX,{poseCoaching:state.poseCoaching,frameAspect:aspect,framing,natural:automatic&&state.mood==='natural'}),context=calibrationContext();
  // Keep a measured framing vector through a light warning, including
  // when the shoulders and hips come into view. Distance, pose and shutter
  // eligibility still go through the light gate below.
  state.portraitAim=state.mode==='camera'&&automatic&&state.guideRole!=='person'&&!scenery.background&&
    !state.poseGuide&&(framing||close)?
    portraitSight(close||base,state.portraitAim):null;
  if(state.calibration&&!sameCamera(state.calibration,context))clearCalibration('Camera or zoom changed. Set cm / m again.');
  if(state.calibration&&!base.detected){if(!state.metricLostAt)state.metricLostAt=performance.now();else if(performance.now()-state.metricLostAt>1000)clearCalibration('Tracking lost. Set cm / m again for this person.');}else state.metricLostAt=0;
  const measurement=estimateMetricGuide(base,state.raw,state.calibration,context,state.style,finder.clientWidth/finder.clientHeight);
  state.metricSamples=smoothMetric(state.metricSamples,measurement,base,state.calibration,
    [state.style,state.pose,state.targetX,finder.clientWidth,finder.clientHeight].join('/'),performance.now());
  const metric=state.metricSamples?.value??null;
  state.result=metricPresentation(base,metric,!!state.calibration);
  if(state.mode!=='camera'&&!base.detected&&state.scene)state.result=sceneryCue(state.scene);
  if(state.mode==='camera'&&!base.detected){state.result=personVisible(projected)?{...base,actor:'MOVE THE CAMERA',arrow:'−',instruction:'Step back to include your face and hips.',detail:'A person is visible. Show more of the body for position and pose guidance.'}:sceneryCue(state.scene);state.lastPoseSeen=0;}
  if(base.kind==='pose'){const joint=jointCue(projected,state.pose,metric,finder.clientWidth/finder.clientHeight);if(joint)state.result={...state.result,joint,instruction:joint.instruction,detail:joint.detail};}
  if(measuredFace)state.result=measuredFace;
  else if((base.detected||close)&&state.scene?.lightIssue){
    // A real face can still be framed in shade. Keep the warning, never
    // infer a distance in the dark or allow a successful/automatic shot.
    const face=automatic&&close&&faceOnly(projected)&&['position','vertical'].includes(close.kind);
    state.result=face?{...close,shaded:true,detail:state.scene.lighting,ready:false}:
      {...(close||state.result),kind:'light',ready:false,metric:null,adjustments:null,guideOffset:null,
        actor:'CHECK THE LIGHT',arrow:'☀',instruction:state.scene.lighting,detail:'Adjust the light, then check the composition.'};
  }
  if(close&&!state.scene?.lightIssue)state.result=close;
  if(!measuredFace&&automatic&&state.mood==='natural'&&(state.poseCoaching||framing?.protectedPose))
    state.result=visiblePoseCue(state.result,projected,state.pose,framing?.protectedPose);
  if(guided){
    const person=scenery.background||state.guideRole==='person'||(!state.guideRole&&!!state.calibration);
    if(!person&&state.result.kind==='position')state.result.metric=null;
    state.result=guideCue(state.result,{mirror:state.mode==='camera'&&state.mirror,movePerson:person,auto:state.mode==='camera'&&state.auto,
      bestShot:state.bestShot,quality:state.quality,now:performance.now()});
  }
  state.result=shoot.guide(scenery.cue(state.result));
  if(state.auto&&state.mode==='camera'&&state.result.ready)state.result={...state.result,detail:holdText(state.bestShot?'Hold still with eyes open for 2 seconds.':'Hold your position for 2 seconds.')};
  renderLiveContext();if(state.style==='seated'&&!metric&&(base.kind==='distance'||base.kind==='position'))state.result.detail='Use the arrow and outline. Standing-height calibration does not apply to seated poses.';drawGuide();drawSkeleton(measuredFace?null:projected);renderResult(state.result);
}
function drawMovement(r){
  const layer=$('#movementGuide'),hud=$('#movementHud');
  const live=state.mode==='camera'&&state.guide&&state.autoCoach;
  const rawAim=sight(r,live);
  const sceneAim=live&&r?.stage==='aim'&&scenery.aim;
  if(!live)state.liveAim=null;
  // Keep the visual origin through a held portrait occlusion as well as a
  // level line or check. Do not retain coordinates for framing or shooting.
  else if(state.liveAim&&(sceneAim||['level','zoom','finish'].includes(r?.stage)||r?.detected||r?.kind==='settling'))
    state.liveAim.activeAt=performance.now();
  const aim=sceneAim?null:live&&state.portraitAim&&state.result?.detected&&!r.joint?
    state.portraitAim:rawAim;
  if((!state.guide||(!aim&&!r?.adjustments))&&layer.childElementCount)layer.replaceChildren();
  hud.hidden=!state.guide||!r?.adjustments;
  if(aim&&state.guide){
    // Use real CSS pixels in this layer. A circle stays round in every crop.
    hud.hidden=true;
    const w=finder.clientWidth,h=finder.clientHeight;
    if(!w||!h)return;
    const x=aim.x*w,y=aim.y*h,tx=aim.tx*w,ty=aim.ty*h;
    const radius=11;
    layer.innerHTML=`<g transform="scale(${300/w} ${400/h})" class="aimMarks" fill="none">
      <path d="M${x} ${y} L${tx} ${ty}" stroke="white" stroke-width="2" stroke-dasharray="2 5" stroke-linecap="round"/>
      <circle cx="${tx}" cy="${ty}" r="${radius}" stroke="#fff" stroke-width="3" fill="#06091636"/>
      <circle cx="${x}" cy="${y}" r="6" stroke="#fff" stroke-width="2" fill="#3157ed"/>
    </g>`;
    if(live){
      const [ring,dot]=layer.querySelectorAll('circle');
      paintSight(state,aim,dot,ring,w,h,layer.querySelector('path'));
    }
    return;
  }
  if(!state.guide||!r?.adjustments)return;
  const {lateral:l,depth:d,vertical:v}=r.adjustments,s=activeStyle();
  const m=r.metric;
  const entries=[['PERSON',l.aligned?'✓ Aligned':`${l.direction==='right'?'→':'←'} ${m?formatDistance(m.lateral):'Set scale'}`,l.aligned],['CAMERA',d.aligned?'✓ Distance':d.change===null?'Check frame':Number.isFinite(m?.depth)?`${d.direction==='back'?'Back':'Closer'} ${formatDepth(m.depth)}`:d.direction==='back'?'Back':'Closer',d.aligned],['TILT',!v.available?'—':v.aligned?'✓ Height':`${v.direction==='up'?'↑ Up':'↓ Down'}`,v.aligned&&v.available]];
  writer.html(hud,entries.map(([label,value,good])=>`<div class="movement-cell ${good?'aligned':''}"><small>${label}</small><strong>${value}</strong></div>`).join(''));
  const x=clamp(r.center,.06,.94)*300,tx=clamp(r.center+l.delta,.04,.96)*300,y=clamp(r.bodyCenter,.32,.60)*400;
  const arrows=[];
  if(r.joint){const {from:a,to:b}=r.joint;arrows.push(`<circle cx="${a.x*300}" cy="${a.y*400}" r="6" fill="#3157ed"/><path d="M${a.x*300} ${a.y*400}L${b.x*300} ${b.y*400}"/><circle cx="${b.x*300}" cy="${b.y*400}" r="8" stroke-dasharray="2 3"/>`);}
  if(!l.aligned&&r.kind==='position'){
    const sign=l.delta>0?1:-1;
    arrows.push(`<circle cx="${x}" cy="${y}" r="4" fill="#fff"/><path d="M${x} ${y}H${tx}"/><path d="M${tx-sign*7} ${y-6}L${tx} ${y}l${-sign*7} 6"/><path d="M${tx} ${y-19}v38" stroke-dasharray="3 3" stroke-width="1.2"/>`);
  }
  if(r.kind==='vertical'){
    const vy=clamp(r.bodyCenter,.2,.7)*400,ty=clamp(r.bodyCenter+v.delta,.2,.7)*400,sign=v.delta>0?1:-1;
    arrows.push(`<circle cx="${x}" cy="${vy}" r="4" fill="#fff"/><path d="M${x} ${vy}V${ty}"/><path d="M${x-6} ${ty-sign*7}L${x} ${ty}l6 ${-sign*7}"/>`);
  }
  // Side rails compare measured and target body size. No physical distance is implied.
  const top=clamp(r.head,.14,.96)*400,bottom=clamp(r.extent,.14,.96)*400;
  const targetTop=s.top*400,targetBottom=(s.top+s.height)*400;
  const rails=!state.poseCoaching||!state.poseGuide||d.percent===null?'':`<path d="M18 ${top}h6v${bottom-top}h-6" stroke="#fff" stroke-width="1.5" opacity=".8"/><path d="M12 ${targetTop}H6v${targetBottom-targetTop}h6" stroke="#7c9aff" stroke-width="2" stroke-dasharray="3 3"/>`;
  layer.innerHTML=rails+`<g fill="none" stroke="#3157ed" stroke-width="4" stroke-linecap="round" stroke-linejoin="round" style="filter:drop-shadow(0 1px 2px #fff)">${arrows.join('')}</g>`;
}
function drawSkeleton(p){
  if(!state.bodyTracking||!p){$('#skeleton').innerHTML='';return;}
  const visible=i=>p[i]&&(p[i].visibility??1)>.6&&p[i].x>0&&p[i].x<1&&p[i].y>0&&p[i].y<1;
  const lines=[[11,12],[11,13],[13,15],[12,14],[14,16],[11,23],[12,24],[23,24],[23,25],[25,27],[24,26],[26,28]];
  $('#skeleton').innerHTML=lines.filter(([a,b])=>visible(a)&&visible(b)).map(([a,b])=>`<line x1="${p[a].x*300}" y1="${p[a].y*400}" x2="${p[b].x*300}" y2="${p[b].y*400}" stroke="#90aaff" stroke-opacity=".8" stroke-width="1"/>`).join('')+[11,12,13,14,15,16,23,24,25,26,27,28].filter(visible).map(i=>`<circle cx="${p[i].x*300}" cy="${p[i].y*400}" r="1.7" fill="#d5e0ff" stroke="#fff" stroke-width=".4"/>`).join('');
}
function renderResult(raw){
  const live=state.mode==='camera'&&state.autoCoach&&!shoot.active();
  const personHeld=live&&state.poseSource==='auto'&&!state.calibration&&!!state.composition;
  state.cueMemory=live?liveCue(state.cueMemory,raw,performance.now(),personHeld):
    settleCue(state.mode==='camera'?state.cueMemory:null,raw,performance.now());
  const r=state.cueMemory.current,instruction=r.shaded?
    (r.guideOffset?'Low light. Move the dot into the ring.':r.detail):r.instruction;
  const actor=r.kind==='settling'?'Auto guide':r.kind==='framed'?'Ready to shoot':r.kind==='pan'?'Move the camera':r.kind==='steady'?'Auto capture':r.kind==='portrait'?'Portrait':r.kind==='position'&&state.pose==='wave'&&state.poseCoaching&&state.poseGuide?'Move the person · Hand by your ear':r.kind==='ready'&&state.auto&&state.mode==='camera'?holdText('Auto capture · Hold for 2 seconds'):{match:'Match the background',stand:'Move the person',position:'Move the person',distance:'Move the camera',vertical:'Tilt the camera',pose:'Adjust the pose',ready:'Ready to shoot',scene:'Frame the scenery',light:'Check the light'}[r.kind]??'Your next move';
  writer.text($('#instruction'),instruction);writer.text($('#instructionDetail'),r.detail);writer.text($('#tipTitle'),instruction);writer.text($('#tipIcon'),r.arrow??icons[r.kind]??'◇');writer.text($('#instructionIcon'),r.arrow??icons[r.kind]??'◇');writer.text($('#tipWho'),actor);
  writer.text($('#tipDetail'),r.metric&&(r.kind==='position'||(r.kind==='distance'&&Number.isFinite(r.metric.depth)))?(state.mode==='demo'?'Demo estimate · hypothetical height & distance':'Estimate · keep zoom and posture unchanged'):r.detail);
  const announcement=actor+'. '+instruction,now=performance.now();
  if(now-state.lastAnnouncementAt>2000&&state.lastAnnouncement!==announcement){writer.text($('#guidanceAnnouncement'),announcement);state.lastAnnouncement=announcement;state.lastAnnouncementAt=now;}
  syncCueAction();
  drawMovement(r);
  const aligned=!!(r.ready||r.kind==='portrait'||r.kind==='framed'||r.stage==='finish');
  if(finder.dataset.guideStep!==r.kind)finder.dataset.guideStep=r.kind;
  const phase=live?(r.stage||(!r.detected&&!personHeld?'scenery':'portrait')):'';
  if(finder.dataset.phase!==phase)finder.dataset.phase=phase;
  const tip=$('#finderTip');
  const directional=live&&r.stage==='aim'&&['←','→','↑','↓'].includes(r.arrow);
  if(tip.classList.contains('directional')!==directional)tip.classList.toggle('directional',directional);
  tip.classList.toggle('matched',aligned||r.stage==='zoom');
  // One stable location per subject; avoid bouncing when feet cross a threshold.
  if(!live||phase!=='portrait')delete finder.dataset.portraitTip;
  else if(!finder.dataset.portraitTip&&r.detected)
    finder.dataset.portraitTip=r.foot>.78&&r.head*finder.clientHeight>82?'top':'bottom';
  tip.classList.toggle('inSky',finder.dataset.portraitTip==='top'&&!scenery.background);
  writer.html($('#metrics'),(r.metrics.length?r.metrics:[{label:'Position',value:null},{label:'Framing',value:null},{label:'Pose',value:null}]).map(m=>`<div class="metric"><div class="metric-label"><span>${m.label}</span><b>${m.value===null?'—':m.value+'%'}</b></div><div class="metric-bar"><span style="width:${m.value??0}%"></span></div></div>`).join(''));
  finder.classList.toggle('ready',aligned);$('#shutter').classList.toggle('ready',aligned);
  if(state.mode==='camera'&&state.view==='studio'&&!state.lensBusy&&!document.querySelector('dialog[open]')){
    const now=performance.now();
    if(state.voice&&!state.cueMemory.missingAt&&r.kind!=='settling'&&instruction!==state.lastSpoken&&now-state.lastSpeechAt>6000){speak(instruction+'. '+r.detail);state.lastSpoken=instruction;state.lastSpeechAt=now;}
    const valid=r.ready&&raw.ready&&now-state.lastDetectionAt<=500&&(!state.bestShot||canAutoShoot(true,state.quality,now));
    const hold=advanceHold(state.readySince?{since:state.readySince,at:state.lastReadyCheck}:null,now,
      valid&&state.auto&&!state.busy&&!state.autoLatched&&!document.hidden,state.holdTime);
    state.readySince=hold.since??0;
    state.lastReadyCheck=now;
    if(hold.fire){state.autoLatched=true;capture(false);}
    if(!raw.ready&&raw.kind!=='steady'){if(!state.missingSince)state.missingSince=now;if(now-state.missingSince>1000)state.autoLatched=false;}
    if(raw.ready||raw.kind==='steady')state.missingSince=0;
  } else state.readySince=0;
  renderHold();
}
function renderHold(){
  const elapsed=state.auto&&state.readySince&&!state.busy&&!state.autoLatched?performance.now()-state.readySince:0;
  $('#shutter').classList.toggle('holding',elapsed>0);
  $('#shutter').style.setProperty('--held',Math.min(100,elapsed*100/state.holdTime)+'%');
}
function speak(text){if(!('speechSynthesis'in window))return;try{speechSynthesis.cancel();const u=new SpeechSynthesisUtterance(translateText(text));u.lang=getLocale();u.rate=.98;const v=speechSynthesis.getVoices().find(x=>x.lang.toLowerCase().startsWith(getLanguage()));if(v)u.voice=v;speechSynthesis.speak(u);}catch{}}
async function startCamera(initial=null){
  setFocus(true);
  if(state.cameraStarting){stopCamera();cameraNotice('Camera setup cancelled. You can start again whenever you are ready.');return;}
  if(state.busy){cameraNotice('Finish taking this photo before switching cameras.');return;}
  if(!isNative&&!window.isSecureContext){cameraNotice('Open the HTTPS link to enable your camera.',true);return;}
  if(!navigator.mediaDevices?.getUserMedia){cameraNotice('Camera access is unavailable here. Open this link directly in Safari on your iPhone.',true);return;}
  const epoch=++state.epoch,session=initial??beginCamera(state.facing,state.requestedDeviceId);
  diagnostics?.reset(session.timing.requested);
  state.cameraAbort=session.controller;state.runner=session.runner;state.cameraStarting=true;
  state.pendingZoom=1;renderLensControls();
  // The system owns permission UI. Keep the finder clear on a normal launch,
  // but offer cancel, demo and retry if a prompt is left unanswered.
  if(state.mode==='idle')$('#cameraGate').hidden=true;
  const prompt=setTimeout(()=>{
    if(epoch!==state.epoch||state.mode!=='idle')return;
    cameraNotice(state.stream?'Connecting your camera preview…':'Choose Allow in the camera permission prompt. Tap the button again to cancel.');
    $('#cameraGate').hidden=false;
  },450);
  cameraButton('Allow camera · Cancel',true);setStatus('');
  let stream;
  try{
    stream=await session.take();diagnostics?.permissionGranted(session.timing.granted);
    if(epoch!==state.epoch){stream.getTracks().forEach(t=>t.stop());return;}
    state.stream=stream;sample.hidden=true;cameraButton('Connecting · Cancel',true);cameraNotice('Connecting your camera preview…');
    try{await session.play(video,stream);}catch(error){if(error.name==='NotAllowedError')throw new DOMException('Video playback needs another tap','CameraPlaybackBlocked');throw error;}
    if(epoch!==state.epoch){stream.getTracks().forEach(t=>t.stop());return;}
    const track=stream.getVideoTracks()[0],actualFacing=track?.getSettings().facingMode;
    if(state.requestedDeviceId&&track?.getSettings().deviceId&&track.getSettings().deviceId!==state.requestedDeviceId)throw new DOMException('Selected camera unavailable','OverconstrainedError');
    if(actualFacing==='user'||actualFacing==='environment')state.facing=actualFacing;
    state.mirror=actualFacing==='user'||(!actualFacing&&state.facing==='user');video.classList.toggle('mirror',state.mirror);state.cameraBaseZoom=Number.isFinite(track.getSettings().zoom)?track.getSettings().zoom:1;state.softwareZoom=1;syncPreviewZoom();
    // The stream is playing. Make controls and the first scene observation
    // available together, even if the pose worker is still downloading.
    state.cameraStarting=false;state.inferenceInterval=100;
    state.raw=null;state.readySince=0;state.autoLatched=false;setSource('camera');setFocus(true);state.quality=null;state.lastQuality=0;state.lastScene=0;cameraButton('Stop camera');cameraNotice('');setEngine('Loading pose coach…');state.previewAt=performance.now();diagnostics?.previewReady();state.lastPoseSeen=0;finder.dataset.trackingFrame='0';delete finder.dataset.firstPoseMs;delete finder.dataset.trackingMode;state.composition=null;
    // Let the first pose and scene observation race without flashing a
    // landmark over a face. Neither preview nor shutter waits for a model.
    state.liveAim=null;state.lastScene=state.previewAt;refreshScene();updateAnalysis();
    track?.addEventListener('ended',()=>{if(state.stream===stream){stopCamera();cameraNotice('The camera disconnected. Tap Start camera to reconnect.',true);}});
    // Light, composition and shutter work even if pose assets are offline.
    startLoop();
    startLiveTracking(epoch,session);
    refreshCameras(epoch);return true;
  }catch(error){
    session.cancel();
    if(stream)stream.getTracks().forEach(track=>track.stop());
    if(epoch!==state.epoch)return;
    state.runner=null;state.cameraStarting=false;state.stream=null;video.pause();video.srcObject=null;video.hidden=true;sample.hidden=true;setSource('idle');
    if(error.name==='NotFoundError'||error.name==='OverconstrainedError')state.requestedDeviceId=null;
    const messages={NotAllowedError:isNative?'Camera access is blocked. Allow FRAME to use the camera in your device settings, then try again.':'Camera access is blocked. In Safari, open the page menu, then Website Settings, and allow Camera access. Then try again.',NotFoundError:'No camera was found. Import a photo to try the guide.',NotReadableError:'Close other apps using the camera, then try again.',CameraPermissionTimeout:'The permission request timed out. Check camera access in Safari, then try again.',CameraPlaybackTimeout:'Camera access was granted, but the preview took too long to start. Try again.',CameraPlaybackBlocked:'Video playback was blocked. Tap Start camera again.',AbortError:'Camera setup cancelled. You can start again whenever you are ready.'};
    cameraNotice(messages[error.name]||'Could not start the camera. Please try again. ('+error.name+')',true);
  }finally{
    clearTimeout(prompt);
    if(epoch===state.epoch){
      state.cameraStarting=false;state.cameraAbort=null;cameraButton(state.mode==='camera'?'Stop camera':'Start camera');renderLensControls();
      if(state.mode==='camera'&&state.pendingZoom>1)setCaptureZoom(state.pendingZoom);
      state.pendingZoom=1;
    }
  }
}
function stopCamera(returnToDemo=true,preserveLensTransition=false){
  scenery.reset();
  state.guidedZoom=false;state.softwareZoom=1;state.cameraBaseZoom=1;syncPreviewZoom();
  if(!preserveLensTransition){state.lensIntent++;state.lensBusy=false;}state.cameras=[];
  state.cueMemory=null;state.posePlan=null;state.runner?.close();state.runner=null;state.tracking=false;state.poseInput=null;setFocus(true);state.quality=null;state.scene=null;state.targetX=null;stopEyeCheck();renderQuality();
  clearCalibration();
  state.epoch++;state.cameraAbort?.abort();state.cameraAbort=null;state.cameraStarting=false;
  if(state.stream){const stream=state.stream;state.stream=null;stream.getTracks().forEach(t=>t.stop());}
  video.pause();video.srcObject=null;video.hidden=true;sample.hidden=false;cancelAnimationFrame(state.loop);state.raw=null;state.readySince=0;state.autoLatched=false;state.lastVideoTime=-1;renderHold();cameraButton('Start camera');cameraNotice('');
  if(returnToDemo){sample.removeAttribute('src');if(state.imageUrl){URL.revokeObjectURL(state.imageUrl);state.imageUrl=null;}setSource('idle');setEngine('Ready when you are');$('#movementHud').hidden=true;cameraNotice('Your camera is paused. Tap Enable camera to resume.');}
  renderLensControls();
}
async function startLiveTracking(epoch,session){
  const prepared=await session.ready;
  if(epoch!==state.epoch||state.mode!=='camera'||!state.stream)return;
  if(!prepared){
    state.runner=null;
    try{await ensureModel('VIDEO');}catch(e){if(epoch===state.epoch)modelError(e);return;}
  }
  if(epoch!==state.epoch||state.mode!=='camera')return;
  primeVision(session.runner.simd);
  state.tracking=true;finder.dataset.trackingMode=state.runner?'worker':'main';setEngine('Live pose tracking');
}
// Capture and preview always use the untouched video. Only the analysis path
// uses this scratch canvas, including on browsers without a pose worker.
function poseInput(shadows=false){
  const k=shadows?Math.min(1,512/Math.max(video.videoWidth,video.videoHeight)):1;
  const {resizeWidth:w,resizeHeight:h}=frameSize(video.videoWidth*k,video.videoHeight*k);
  const c=state.poseInput??=document.createElement('canvas');
  if(c.width!==w||c.height!==h){c.width=w;c.height=h;}
  const ctx=c.getContext('2d',{willReadFrequently:true});
  ctx.drawImage(video,0,0,w,h);
  // A fresh snapshot keeps WebKit's main-thread fallback from reusing a
  // previous canvas texture. Only the small tracking input is read back.
  const pixels=ctx.getImageData(0,0,w,h);
  if(!state.runner&&!hasPoseDetail(pixels))return null;
  if(shadows)liftShadows(pixels.data);
  if(!state.runner)return pixels;
  ctx.putImageData(pixels,0,0);
  return c;
}
function startLoop(){
  cancelAnimationFrame(state.loop);state.lastVideoTime=-1;state.lastInference=0;
  const epoch=state.epoch;
  let misses=0,boosted=false,missHistory=0;
  const tick=async now=>{
    if(epoch!==state.epoch||state.mode!=='camera'||!state.stream)return;
    const live=!state.lensBusy&&!document.hidden&&state.view==='studio'&&video.readyState>=2;
    if(live&&!state.busy){
      // Sample an active background correction before the user pans past it.
      // Object/pose workers keep their own rates and single-flight guards.
      const slow=state.inferenceInterval>230;
      const sceneInterval=scenery.followingScene?(slow?205:125):(slow?500:300);
      if(now-state.lastScene>sceneInterval){
        state.lastScene=now;refreshScene();
        if(!state.tracking||!state.projected)updateAnalysis();
      }
      const shade=useShadowGuide()&&state.faceStatus==='ready'&&state.faceModel?.runner;
      if(now-state.lastQuality>(shade?185:800)&&!document.querySelector('dialog[open]')){state.lastQuality=now;refreshQuality();}
    }
    if(live&&!state.busy&&state.tracking&&video.currentTime!==state.lastVideoTime&&(!state.lastInference||now-state.lastInference>state.inferenceInterval)){
      state.lastVideoTime=video.currentTime;state.lastInference=now;
      try{
        const started=performance.now();
        boosted=retryInShadow(state.scene?.brightness,misses,boosted,missHistory);
        const input=boosted?poseInput(true):state.runner?video:poseInput();
        const result=state.runner?await state.runner.detect(input,now):input?state.model.detectForVideo(input,now):{landmarks:[]};
        if(epoch!==state.epoch)return;
        if(state.lensBusy){state.loop=requestAnimationFrame(tick);return;}
        const points=state.runner?result.landmarks:result.landmarks[0]??null;
        misses=points?0:misses+1;
        missHistory=((missHistory<<1)|Number(!points))&7;
        const inferenceMs=performance.now()-started;
        const follow=state.autoCoach&&!state.calibration&&!state.poseGuide&&!shoot.active()&&state.poseSource==='auto';
        state.raw=smoothLandmarks(state.raw,points,follow?bodyResponse(state.raw,points):.45);
        state.inferenceInterval=Math.max(100,Math.min(350,inferenceMs*1.5));
        finder.dataset.inferenceMs=String(Math.round(performance.now()-started));finder.dataset.trackingFrame=String(Number(finder.dataset.trackingFrame||0)+1);
        if(state.raw&&!state.lastPoseSeen){state.lastPoseSeen=now;finder.dataset.firstPoseMs=String(Math.round(now-state.previewAt));}
        if(!state.raw&&finder.dataset.trackingFrame==='2')refreshScene();
        const renderStart=performance.now();state.lastDetectionAt=started;updateAnalysis();diagnostics?.record({inferenceMs,renderMs:performance.now()-renderStart,detected:!!state.result?.detected,cue:cueIntent(state.cueMemory?.current??state.result??{})});
        if(state.raw&&state.bestShot&&state.faceStatus==='idle')ensureFaceModel();
        if(!state.raw&&state.quality){state.quality.eyes='unknown';state.quality.eyeAt=0;state.eyeSample=null;}
      }catch(e){
        if(diagnostics)diagnostics.errors++;
        if(epoch!==state.epoch)return;
        if(state.runner){state.runner.close();state.runner=null;finder.dataset.trackingMode='main';try{await ensureModel('VIDEO');}catch(error){if(epoch!==state.epoch)return;state.tracking=false;modelError(error);}}
        else{state.tracking=false;modelError(e);}
      }
    }
    if(epoch===state.epoch)state.loop=requestAnimationFrame(tick);
  };state.loop=requestAnimationFrame(tick);
}
async function importPhoto(file){
  if(!file)return;if(!file.type.startsWith('image/')){toast('Please choose an image file.');return;}if(file.size>30*1024*1024){toast('Choose a photo smaller than 30 MB.');return;}
  stopCamera(false);state.epoch++;if(state.imageUrl)URL.revokeObjectURL(state.imageUrl);state.importedFile=file;state.imageUrl=URL.createObjectURL(file);sample.src=state.imageUrl;sample.alt='Imported photo';setSource('upload');setStatus('');setEngine('Analyzing photo…');
  const selected=state.epoch;
  try{await sample.decode();if(selected===state.epoch)await analyzeImage();}catch{if(selected!==state.epoch)return;setStatus('This image could not be opened. Try a JPG or PNG file.');stopCamera();}
}
function frameCanvas(maxEdge=Infinity,box=null,zoom=state.softwareZoom){
  const source=state.mode==='camera'?video:sample,sw=state.mode==='camera'?video.videoWidth:sample.naturalWidth,sh=state.mode==='camera'?video.videoHeight:sample.naturalHeight;
  if(!sw||!sh||!finder.clientWidth)throw Error('The image is not ready yet.');
  const c=document.createElement('canvas'),baseRect=cropRect(sw,sh,finder.clientWidth,finder.clientHeight,zoom),r=box?pixelsInBox(baseRect,box):baseRect,factor=Math.min(1,maxEdge/Math.max(r.width,r.height));
  c.width=Math.round(r.width*factor);c.height=Math.round(r.height*factor);const ctx=c.getContext('2d');
  if(state.mode==='camera'&&state.mirror){ctx.translate(c.width,0);ctx.scale(-1,1);}ctx.drawImage(source,r.x,r.y,r.width,r.height,0,0,c.width,c.height);return c;
}
async function capture(useTimer=true,proposal=null){
  if(proposal&&state.mode!=='upload')return;
  if(document.querySelector('dialog[open]'))return;
  const look=room.look(),meta=shoot.metadata();
  let filmFailed=false;
  if(state.lensBusy||state.cameraStarting)return;
  if(state.busy||state.view!=='studio'||state.mode==='idle'||state.cameraStarting)return;state.busy=true;renderHold();const epoch=state.epoch;$('#shutter').disabled=true;
  try{
    // Freeze the first frame in the tap task, even during IndexedDB recovery.
    if(epoch!==state.epoch||document.hidden)return;
    if(useTimer&&state.timer){for(let i=state.timer;i>0;i--){if(epoch!==state.epoch||document.hidden)return;$('#countdown').hidden=false;$('#countdown').textContent=i;await new Promise(r=>setTimeout(r,1000));}}$('#countdown').hidden=true;
    const live=state.mode==='camera',count=live&&state.bestShot?3:1;
    const burstId=count>1?(crypto.randomUUID?.()??Date.now().toString()):null;
    const active=()=>epoch===state.epoch&&!document.hidden&&state.view==='studio';
    const eyeChecks=[],reference=live&&count>1?scenery.reference:null;
    let previous=null,still=null,geometry;
    const {frames,error,interrupted}=await captureFrames({
      count,active,checkpoint:storeFrame,pause:()=>new Promise(r=>setTimeout(r,300)),
      freeze:async i=>{
        $('#burstStatus').hidden=count===1;$('#burstStatus').textContent=`Best of 3 · ${i+1} / ${count}`;
        // Both views are derived from exactly the same video frame.
        const wide=live&&state.guidedZoom&&state.softwareZoom>1.001?frameCanvas(Infinity,null,1):null;
        const wideCrop=wide?cropRect(wide.width,wide.height,finder.clientWidth,finder.clientHeight,state.softwareZoom):null;
        const c=wide?cropPhoto(wide,wideCrop):frameCanvas(Infinity,proposal?.box);
        if(live&&count===1&&useTimer&&state.highRes){
          geometry={sw:video.videoWidth,sh:video.videoHeight,w:finder.clientWidth,h:finder.clientHeight,
            zoom:state.softwareZoom,mirror:state.mirror};
          still=takeStill(state.stream?.getVideoTracks()[0]);
        }
        try{
          const {gray,...quality}=inspectQuality(c,previous,count>1);previous=gray;
          if(reference){
            // Never delay the first exposure for another detection. Score the
            // actual frozen frame; losing the review must never lose a shot.
            try{
              const sample=document.createElement('canvas');
              sample.width=reference.frame.w;sample.height=reference.frame.h;
              const ctx=sample.getContext('2d',{willReadFrequently:true});
              ctx.drawImage(c,0,0,sample.width,sample.height);
              const image=ctx.getImageData(0,0,sample.width,sample.height);
              const framing=compositionQuality(reference,features(image,null));
              if(framing)quality.framing=framing;
            }catch{/* Sharpness scoring still applies. */}
          }
          if(count>1&&state.faceStatus==='ready'){
            // Never delay the tap, PNG or first durable write for inference.
            const check=state.faceModel.check(c,state.projected,false,true).catch(()=>null);
            eyeChecks[i]=withDeadline(check,{timeoutMs:220}).catch(()=>null);
          }
          if(!i){$('#flash').classList.remove('fire');void $('#flash').offsetWidth;$('#flash').classList.add('fire');}
          const source=state.mode==='upload'&&state.importedFile?{
            originalBlob:state.importedFile,originalWidth:sample.naturalWidth,originalHeight:sample.naturalHeight,
            crop:cropRect(sample.naturalWidth,sample.naturalHeight,finder.clientWidth,finder.clientHeight,state.softwareZoom)
          }:{};
          if(proposal&&source.crop)source.crop=pixelsInBox(source.crop,proposal.box);
          const rounded=x=>Number.isFinite(x)?Math.round(clamp(x)*50)/50:undefined;
          const photo={id:crypto.randomUUID?.()??Date.now().toString()+'-'+i,created:Date.now(),mode:state.mode,
            width:c.width,height:c.height,sourceKind:live?'stream':'image',digital:!!proposal||state.softwareZoom>1.001,
            marginWarning:state.result?.detected?edgeWarning(state.projected):null,
            retake:live&&state.autoCoach&&state.poseSource==='auto'&&!state.calibration&&state.result?.detected?
              planRetake(state.projected,state.composition?.crop):null,
            style:state.style,pose:state.pose,burstId,burstIndex:i,quality,...source,...meta,
            center:rounded(state.result?.center),faceY:meta.storyId?rounded(state.projected?.[0]?.y):undefined,
            hasPerson:!!state.result?.detected,ratioKey:$$('[data-ratio]').find(b=>b.getAttribute('aria-pressed')==='true')?.dataset.ratio??'portrait'};
          photo.blob=await encodePNG(c);
          photo.thumb=makePreview(c);
          if(wide){
            try{
              const originalBlob=await encodePNG(wide);
              Object.assign(photo,{originalBlob,originalWidth:wide.width,originalHeight:wide.height,crop:wideCrop});
            }catch{toast('Only the cropped photo could be kept.');}
          }
          return photo;
        }finally{c.width=1;if(wide)wide.width=1;}
      }
    });
    if(!frames.length){if(error)throw error;return;}
    // A busy detector or timeout is not evidence that a person disappeared.
    // Compare expression only on a complete set. Never persist per-face data.
    const checks=active()&&eyeChecks.length?await Promise.all(eyeChecks):[];
    const complete=frames.every((_,i)=>checks[i]);
    const measured=complete?frames.map((f,i)=>({...f,quality:{...f.quality,...checks[i]}})):frames;
    const {winner,reason}=compareBurst(measured);
    for(const [i,frame] of frames.entries())if(checks[i])frame.quality.eyes=checks[i].eyes;
    let partial=interrupted||!!error;
    // Changes replace the same key. If development or the second write fails,
    // a committed checkpoint remains readable even with a full storage quota.
    for(let i=0;i<frames.length&&active();i++){
      const saved=frames[i];
      let next=saved.quality.eyes!=='unknown'?{...saved}:saved;
      if(complete&&saved.quality.eyes==='closed'&&measured.length>1){
        const replacement=reviewAdvice(measured[i],measured)?.alternative;
        if(replacement)next.openAlternativeId=replacement.id;
      }
      if(still){
        try{
          const stillBlob=await still;
          if(active())next=await makeStill(saved,stillBlob,geometry)??saved;
        }catch{/* use the committed viewfinder frame */}
      }
      if(!active())break;
      if(frames.length===count&&count>1&&i===winner)next={...next,bestPick:true,pickReason:reason,
        comparedFraming:frames.every(f=>Number.isFinite(f.quality.framing?.score))};
      if(look.id!=='original'){
        $('#burstStatus').hidden=false;
        try{
          next=await develop(next,look,x=>$('#burstStatus').textContent=Math.round(100*(i+x)/frames.length)+'%');
        }catch{filmFailed=true;}
      }
      if(next===saved)continue;
      if(next.blob!==saved.blob)next.thumb=await previewBlob(next.blob);
      next.persisted=await persistPhoto(next);
      if(!next.persisted&&saved.persisted){partial=true;continue;}
      Object.assign(saved,next);
    }
    updateCount();
    if(state.view==='gallery')renderGallery();
    const unsaved=frames.find(photo=>photo.persisted===false);
    if(unsaved||partial||!active()||filmFailed){
      shoot.end();state.auto=false;$('#autoBtn').setAttribute('aria-checked','false');
      if(!active()){
        if(unsaved)state.rescue=unsaved;
        else state.recovered=true;
        return;
      }
      openPhoto(unsaved??frames[winner],$('#shutter'),false);
      const warning=$('#photoStorageWarning');warning.hidden=false;
      warning.textContent=unsaved?'This photo is only saved for this session. Export it now to keep it.':
        filmFailed?'Film failed. Your unfiltered photo was saved.':'Capture interrupted. Check the saved frames in Gallery.';
      return;
    }
    if(shoot.after(frames[winner]))return;
    toast(count>1?'Three frames saved. Best pick selected.':state.mode==='demo'?'Demo photo added to your gallery.':'Captured. Open your gallery to save or share it.');
    if(!state.auto)openPhoto(frames[winner]);
  }catch(e){console.error('Capture failed',e);toast('Could not capture the photo. Please try again.');}finally{state.busy=false;state.readySince=0;renderHold();$('#shutter').disabled=state.mode==='idle';$('#countdown').hidden=true;$('#burstStatus').hidden=true;state.readySince=0;showRecovery();}
}
function showRecovery(){
  if(document.hidden||state.busy)return;
  if(state.rescue){openPhoto(state.rescue);state.rescue=null;}
  else if(state.recovered)toast('Capture interrupted. Check the saved frames in Gallery.');
  state.recovered=false;
}
window.addEventListener('pageshow',showRecovery);
document.addEventListener('visibilitychange',showRecovery);
async function openDatabase(){
  try{const loaded=await loadPhotoDatabase(globalThis.indexedDB);state.db=loaded.db;state.photos=loaded.photos;}
  catch{state.db=null;setStatus('This browser cannot keep your photos between visits. Download them after shooting.');}
  updateCount();if(state.view==='gallery')renderGallery();
}
function persistPhoto(photo){return writePhoto(state.db,{...photo,persisted:true}).catch(()=>false);}
async function storeFrame(photo){
  await storageReady;
  if(!photo.thumb&&photo.print)photo.thumb=await previewBlob(photo.blob);
  photo.persisted=await persistPhoto(photo);
  state.photos.unshift(photo);trimPhotos(new Set());updateCount();
}
async function saveEdit(photo){
  const pos=state.photos.findIndex(p=>p.id===photo.id);
  if(pos<0)throw Error('Missing photo');
  photo.thumb=await previewBlob(photo.blob);
  photo.persisted=await persistPhoto(photo);
  if(!photo.persisted&&state.photos[pos].persisted!==false)throw Error('Could not write changes');
  state.photos[pos]=photo;updateCount();
  if(state.view==='gallery')renderGallery();
  openPhoto(photo);
}
async function savePrint(photo){
  await storeFrame(photo);
  if(state.view==='gallery')renderGallery();
  openPhoto(photo);
}
const pageSize=24;
let galleryPage=0,galleryFilter='all',viewOriginal=false,renderToken=0,coverToken=0,selection=0;
function makePreview(source){
  try{
    const c=document.createElement('canvas'),w=source.naturalWidth||source.width,h=source.naturalHeight||source.height;
    const scale=Math.min(1,192/Math.max(w,h));
    c.width=Math.max(1,Math.round(w*scale));c.height=Math.max(1,Math.round(h*scale));
    c.getContext('2d').drawImage(source,0,0,c.width,c.height);
    return c.toDataURL('image/jpeg',.84);
  }catch{return undefined;}
}
async function previewBlob(blob){
  try{return makePreview(await decodePhoto(blob));}catch{return undefined;}
}
const getFullPhoto=item=>item.blob?Promise.resolve(item):readPhoto(state.db,item.id);
async function previewOf(item){
  if(item.thumb)return item.thumb;
  try{
    const cached=item.persisted!==false&&await readPreview(state.db,item.id);
    if(cached)return cached;
    const src=await previewBlob((await getFullPhoto(item)).blob);
    if(src&&item.persisted!==false)cachePreview(state.db,item.id,src);
    return src;
  }catch{return undefined;}
}
function trimPhotos(keep){
  // Never drop a session-only export, an active burst or the latest shots.
  for(let i=6;i<state.photos.length;i++){
    const p=state.photos[i];
    if(p.blob&&p.persisted===true&&!keep.has(p.id))state.photos[i]=catalogEntry(p);
  }
}
async function openSavedPhoto(photo,trigger){
  if(state.busy)return;
  const token=++selection;
  try{
    const group=photo.burstId?state.photos.filter(p=>p.burstId===photo.burstId):[photo];
    const items=await Promise.all(group.map(getFullPhoto));
    if(token!==selection||state.view!=='gallery'||!trigger.isConnected)return;
    const keep=new Set(items.map(p=>p.id));
    trimPhotos(keep);
    for(const item of items){
      const index=state.photos.findIndex(p=>p.id===item.id);
      if(index<0)return;
      state.photos[index]=item;
    }
    openPhoto(items.find(p=>p.id===photo.id),trigger);
  }catch{toast('Could not open this photo.');}
}
async function updateCount(){
  const token=++coverToken;
  $('#galleryCount').textContent=state.photos.length;
  $('#frameNumber').textContent='FRAME '+String(state.photos.length+1).padStart(3,'0');
  const recent=state.photos[0];
  const featured=recent?.burstId?burstPicks(state.photos).get(recent.burstId)??recent:recent;
  const src=featured&&await previewOf(featured);
  if(token!==coverToken)return;
  $('#exitFocusBtn').style.backgroundImage=src?'url("'+src+'")':'';
  $('#exitFocusBtn svg').style.opacity=src?'0':'1';
}
function renderGallery(){
  const token=++renderToken;
  const grid=$('#galleryGrid');
  $('#emptyGallery').hidden=state.photos.length>0;
  $('#galleryFilter').hidden=!state.photos.length;
  grid.replaceChildren();
  const picks=burstPicks(state.photos),isPick=p=>picks.get(p.burstId)===p;
  const results=state.photos.filter(p=>galleryFilter==='stories'?p.storyId||p.print:galleryFilter==='picks'?isPick(p)||p.favorite:true);
  $('#noResults').hidden=!state.photos.length||!!results.length;
  galleryPage=Math.max(0,Math.min(galleryPage,Math.ceil(results.length/pageSize)-1));
  const start=galleryPage*pageSize,queue=[];
  $('#galleryPages').hidden=results.length<=pageSize;
  $('#galleryPrevious').disabled=!start;
  $('#galleryNext').disabled=start+pageSize>=results.length;
  $('#galleryPage').textContent=(galleryPage+1)+' / '+Math.ceil(results.length/pageSize);
  for(const [i,photo] of results.slice(start,start+pageSize).entries()){
    const button=document.createElement('button');button.className='gallery-item';
    button.innerHTML='<img loading="lazy"><div class="gallery-item-info"><strong></strong><span></span></div>';
    button.firstChild.alt=translateText(photo.mode==='demo'?'Demo photo':'Captured photo')+' '+(start+i+1);
    const label=photo.print?'Story print':photo.filmId&&photo.filmId!=='original'?filmById(photo.filmId).name:styles[photo.style]?.name??'Gallery';
    button.querySelector('strong').textContent=(photo.favorite?'♥ · ':isPick(photo)?'★ · ':photo.mode==='demo'?'Demo · ':'')+label;
    button.querySelector('span').textContent=new Date(photo.created).toLocaleDateString(getLocale(),{month:'2-digit',day:'2-digit'});
    button.onclick=()=>openSavedPhoto(photo,button);grid.append(button);
    queue.push({photo,img:button.firstChild});
  }
  async function fill(){
    while(queue.length&&token===renderToken&&state.view==='gallery'){
      const {photo,img}=queue.shift(),src=await previewOf(photo);
      if(token===renderToken&&src)img.src=src;
    }
  }
  // Limit legacy full-resolution decodes during first visit.
  fill();fill();
}
function turnPage(delta){
  galleryPage+=delta;renderGallery();$('#galleryGrid button')?.focus();window.scrollTo(0,0);
}
$('#galleryPrevious').onclick=()=>turnPage(-1);
$('#galleryNext').onclick=()=>turnPage(1);
for(const button of $$('[data-show]'))button.onclick=()=>{
  galleryPage=0;galleryFilter=button.dataset.show;
  for(const b of $$('[data-show]'))b.setAttribute('aria-pressed',String(b===button));
  renderGallery();
};
function showVersion(original){
  const photo=state.photo;
  viewOriginal=!!original&&!!photo.originalBlob;
  const output=$('#photoOutput');
  const w=viewOriginal?photo.originalWidth??photo.width:photo.width,h=viewOriginal?photo.originalHeight??photo.height:photo.height;
  output.hidden=!w;
  if(w){
    output.replaceChildren();
    for(const text of [w+' × '+h,photo.sourceKind==='stream'?'Video frame':photo.sourceKind==='still'?'High-resolution still':'',photo.digital&&!(viewOriginal&&photo.crop)?'Digital zoom':''].filter(Boolean)){
      if(output.childNodes.length)output.append(' · ');
      const part=document.createElement('span');part.textContent=text;output.append(part);
    }
  }
  $('#sourceNotice').hidden=!((photo.mode==='upload'||photo.sourceKind==='still')&&photo.originalBlob);
  $('#sourceNotice').textContent=photo.sourceKind==='still'?'The original may contain camera metadata.':'Imported originals can contain location data.';
  $('#photoVersions').hidden=$('#pairBtn').hidden=!photo.originalBlob;
  $('#rawBtn').setAttribute('aria-pressed',String(viewOriginal));
  $('#gradedBtn').setAttribute('aria-pressed',String(!viewOriginal));
  $('#gradedBtn').textContent=photo.filmId&&photo.filmId!=='original'?filmById(photo.filmId).name+' · '+Math.round(photo.filmStrength*100)+'%':'Framed';
  if(state.previewUrl)URL.revokeObjectURL(state.previewUrl);
  state.previewUrl=URL.createObjectURL(viewOriginal?photo.originalBlob:photo.blob);
  review.clear();$('#capturedPreview').src=state.previewUrl;
}
$('#rawBtn').onclick=()=>showVersion(true);
$('#gradedBtn').onclick=()=>showVersion(false);
$('#favoriteBtn').onclick=async()=>{
  const btn=$('#favoriteBtn');btn.disabled=true;$('#pickFrame').disabled=true;
  const item=state.photo,copy={...item,favorite:!item.favorite};
  try{
    copy.persisted=await persistPhoto(copy);
    if(!copy.persisted&&item.persisted!==false){toast('Could not save your pick.');return;}
    Object.assign(item,copy);btn.setAttribute('aria-pressed',String(item.favorite));btn.textContent=item.favorite?'♥':'♡';
    if(state.view==='gallery')renderGallery();
  }finally{btn.disabled=false;$('#pickFrame').disabled=false;}
};
$('#copyFilmBtn').onclick=()=>{
  shoot.end();room.choose(state.photo.filmId,state.photo.filmStrength);
  $('#photoDialog').close();showView('studio');
};
function renderBurst(photo){
  state.burstPreviewUrls.forEach(URL.revokeObjectURL);state.burstPreviewUrls=[];
  const strip=$('#burstFrames'),choose=$('#pickFrame');
  strip.replaceChildren();
  const group=photo.burstId?state.photos.filter(p=>p.burstId===photo.burstId&&p.blob).sort((a,b)=>a.burstIndex-b.burstIndex):[];
  choose.hidden=group.length<2;
  if(choose.hidden)return;
  const pick=burstPicks(group).get(photo.burstId),mine=pick?.pickedAt?pick.id:null;
  choose.setAttribute('aria-pressed',String(mine===photo.id));
  choose.textContent=mine===photo.id?'Undo my pick':'Choose this shot';
  for(const item of group){
    const url=URL.createObjectURL(item.blob);state.burstPreviewUrls.push(url);
    const button=document.createElement('button'),img=document.createElement('img'),label=document.createElement('span');
    button.className=item===photo?'active':'';
    button.setAttribute('aria-pressed',String(item===photo));
    const name='Frame '+(item.burstIndex+1);
    label.textContent=mine===item.id?'Your pick':item.bestPick?'★ Best':name;
    img.src=url;img.alt=label.textContent===name?'':name;
    button.append(img,label);
    button.onclick=()=>{
      openPhoto(item);
      strip.querySelector('.active')?.focus({preventScroll:true});
    };
    strip.append(button);
  }
}
$('#pickFrame').onclick=async()=>{
  const btn=$('#pickFrame'),item=state.photo;
  if(!item?.burstId||btn.disabled)return;
  btn.disabled=true;$('#favoriteBtn').disabled=true;
  const prior=state.photos.filter(p=>p.burstId===item.burstId&&p.pickedAt);
  const pickedAt=btn.getAttribute('aria-pressed')==='true'?null:Date.now();
  try{
    if(item.persisted===false||!await markBurstPick(state.db,item.id,item.burstId,pickedAt,prior.map(p=>p.id))){
      toast('Could not save your pick.');return;
    }
    const saved=state.photos.find(p=>p.id===item.id);
    if(!saved)return;
    for(const previous of prior)delete previous.pickedAt;
    if(pickedAt)saved.pickedAt=item.pickedAt=pickedAt;
    if(state.photo?.burstId===item.burstId&&$('#photoDialog').open)renderBurst(state.photo);
    updateCount();
    if(state.view==='gallery')renderGallery();
  }catch{toast('Could not save your pick.');}
  finally{btn.disabled=false;$('#favoriteBtn').disabled=false;}
};
function openPhoto(photo,trigger=$('#shutter'),allowReview=true){
  state.photo=photo;$('#photoStorageWarning').hidden=photo.persisted!==false;state.readySince=0;
  showVersion(false);
  $('#favoriteBtn').setAttribute('aria-pressed',String(!!photo.favorite));$('#favoriteBtn').textContent=photo.favorite?'♥':'♡';
  $('#editFilmBtn').hidden=!!photo.print;
  $('#repeatBtn').hidden=!!photo.print||state.mode==='idle';
  $('#copyFilmBtn').hidden=!photo.filmId||photo.filmId==='original';
  $('#makeStoryBtn').hidden=!shoot.hasStory(photo);
  $('#photoDialogTitle').textContent=photo.print?'Story print':photo.bestPick?'BEST PICK · 3-FRAME BURST':photo.mode==='demo'?'DEMO FRAME':'YOUR FRAME';
  $('#photoStorageWarning').textContent='This photo is only saved for this session. Export it now to keep it.';
  $('#photoQuality').textContent=photo.quality?`${photo.quality.eyes==='open'?'Eyes appear open':photo.quality.eyes==='closed'?'Blink detected':'Eye check unavailable'} · Sharpness estimate ${Math.round(photo.quality.sharpness)}${photo.bestPick?' · Best of this burst':''}`:'';
  if(photo.hasPerson===false&&photo.quality)$('#photoQuality').textContent='Sharpness estimate '+Math.round(photo.quality.sharpness)+(photo.bestPick?' · Best of this burst':'');
  if(photo.bestPick&&photo.comparedFraming)$('#photoQuality').textContent+=' · Framing compared';
  if(photo.burstId){
    const note=photo.quality?.eyes==='closed'?'Possible blink. Try another frame.':
      photo.retake||photo.marginWarning||photo.quality?.framing?.warning||
      (photo.quality?.eyes==='open'?'Eyes appear open':'Compare the details before you choose.');
    $('#photoQuality').textContent=pickNote(photo.pickReason)||note;
  }
  const action=$('#reviewAction');
  action.hidden=true;action.onclick=null;
  const advice=reviewAdvice(photo,photo.burstId?state.photos.filter(item=>item.burstId===photo.burstId):[]);
  if(advice){
    $('#photoQuality').textContent=advice.note;
    const other=advice.alternative;
    const retry=photo.mode==='camera'&&state.mode==='camera'&&state.view==='studio'&&
      photo.persisted===true&&!state.auto&&!state.rescue;
    if(allowReview&&photo.persisted===true&&(other?.persisted===true||(!other&&retry))){
      action.hidden=false;
      action.textContent=other?'See a shot with eyes open':'Keep this photo and retake';
      action.onclick=()=>{
        if(state.busy||state.photo!==photo||!$('#photoDialog').open||!state.photos.some(item=>item.id===photo.id))return;
        if(other){
          if(!state.photos.some(item=>item.id===other.id&&item.burstId===photo.burstId))return;
          openPhoto(other);
          $('#burstFrames .active')?.focus({preventScroll:true});
        }else if(state.mode==='camera'&&state.view==='studio'&&!state.auto){
          $('#photoDialog').close();
          state.readySince=0;state.cueMemory=null;
          $('#shutter').focus({preventScroll:true});
          updateAnalysis();
        }
      };
    }
  }
  renderBurst(photo);
  if(!$('#photoDialog').open)openDialog($('#photoDialog'),trigger);
}
function browserDownload(file){
  const a=document.createElement('a'),url=URL.createObjectURL(file);
  a.href=url;a.download=file.name;a.click();setTimeout(()=>URL.revokeObjectURL(url),30000);
}
async function exportPhoto(share=false,both=false){
  if(!state.photo)return;
  const p=state.photo,files=both?[photoFile(p),photoFile(p,true)]:[photoFile(p,viewOriginal)];
  try{
    if(isNative){await shareNativePhotos(files);return;}
    if(share&&navigator.canShare?.({files})){await navigator.share({files,title:'FRAME'});return;}
    browserDownload(both?await archive(files):files[0]);
  }catch(e){
    if(e.name==='AbortError'||/cancel/i.test(e.message??''))return;
    if(!isNative&&share)return exportPhoto(false,both);
    toast('Native sharing is unavailable. Please try again.');
  }
}
const downloadPhoto=()=>exportPhoto(),sharePhoto=()=>exportPhoto(true);
$('#pairBtn').onclick=()=>exportPhoto(true,true);
async function deletePhoto(){if(!state.photo)return;if(state.photo.originalBlob&&!confirm(translateText('Delete this photo and its original?')))return;const id=state.photo.id;try{if(state.db)await removePhoto(state.db,id);state.photos=state.photos.filter(p=>p.id!==id);state.photo=null;$('#photoDialog').close();updateCount();renderGallery();toast('Photo deleted.');}catch{toast('Could not delete the photo. Please try again.');}}

const coachPanel=$('.coach-panel'),coachAnchor=document.createComment('coach-home');coachPanel.before(coachAnchor);
function setFocus(on){
  state.focus=on;document.body.classList.toggle('shooting',on);if(on)requestAnimationFrame(fitPreview);$('#focusBtn').setAttribute('aria-pressed',String(on));
  if(!on&&$('#controlsDialog').open)$('#controlsDialog').close();
}
function openControls(event){if(state.busy)return; $('#controlsContent').append(coachPanel);openDialog($('#controlsDialog'),event?.currentTarget);$('#controlsDialog').scrollTop=0; }
$('#controlsDialog').addEventListener('close',()=>coachAnchor.after(coachPanel));
function stopEyeCheck(){
  state.faceModel?.close();state.faceModel=null;state.faceStatus='idle';
  state.shadeFace=null;state.shadeRequest=null;
  state.quality=null;state.eyeSample=null;state.lastQuality=0;
  delete finder.dataset.eyeMode;
}
async function ensureFaceModel(){
  if(state.faceModel||!state.bestShot||state.mode!=='camera')return;
  const detector=state.faceModel=new EyeCheck();
  state.faceStatus='loading';renderQuality();
  try{
    await detector.init();
    if(state.faceModel!==detector)return;
    state.faceStatus='ready';state.lastQuality=-Infinity;
    finder.dataset.eyeMode=detector.runner?'worker':'cpu';
  }catch{
    if(state.faceModel!==detector)return;
    detector.close();state.faceStatus='error';
  }
  renderQuality();
}
function inspectQuality(canvas,previous,burst=false){
  const small=document.createElement('canvas');small.width=96;small.height=Math.max(32,Math.round(canvas.height/canvas.width*96));
  const ctx=small.getContext('2d',{willReadFrequently:true});ctx.drawImage(canvas,0,0,small.width,small.height);
  return {...qualityStats(ctx.getImageData(0,0,small.width,small.height),previous,burst),eyes:'unknown',at:performance.now(),eyeAt:0};
}
function useShadowGuide(){
  return state.mode==='camera'&&state.autoCoach&&state.guide&&state.bestShot&&
    state.poseSource==='auto'&&!state.poseGuide&&!state.calibration&&!state.lensBusy&&
    !scenery.background&&!shoot.active()&&state.guideRole!=='person'&&
    state.scene?.lightIssue&&state.scene.brightness>=8&&state.scene.brightness<50&&state.inferenceInterval<=230;
}
function refreshQuality(){
  const detector=state.faceModel;
  const shade=useShadowGuide()&&detector?.runner&&state.faceStatus==='ready';
  if(!shade){state.shadeFace=null;state.shadeRequest=null;}
  if(shade&&detector.pending)return;
  const check=state.bestShot&&state.raw&&state.faceStatus==='ready'&&!detector.pending;
  try{
    const c=frameCanvas(shade?384:check?960:192);
    const previous=state.quality;
    const q=state.eyeSample=inspectQuality(c,previous?.gray);
    // Keep the previous measured status while the next sample is in flight.
    // canAutoShoot still checks its original timestamp, never a refreshed one.
    if(!check||!previous||q.at-previous.at>=1000)state.quality=q;
    if(shade){
      // Reuse the already warm face worker. A stale response, a new lens
      // or a normal quality sample invalidates this screen-space reading.
      state.shadeRequest=q;
      state.quality=q;
      const aspect=c.width/c.height;
      detector.check(c,null,true).then(points=>{
        if(state.shadeRequest!==q||state.faceModel!==detector||!useShadowGuide()||performance.now()-q.at>=370)return;
        state.shadeFace=shadedFace(points,q.at,aspect);
      }).catch(()=>{if(state.shadeRequest===q)state.shadeFace=null;});
    }else if(check){
      detector.check(c,state.projected).then(result=>{
        // An older frame, switched camera or elapsed analysis cannot enable auto capture.
        if(!result||state.eyeSample!==q||state.faceModel!==detector||!state.raw||state.lensBusy||!state.quality||performance.now()-q.at>=1000)return;
        state.quality=Object.assign(q,result,{eyeAt:q.at});renderQuality();
      }).catch(()=>{
        if(state.faceModel!==detector)return;
        detector.close();state.faceStatus='error';state.quality=null;renderQuality();
      });
    }
    c.width=1;
  }catch{state.quality=null;}
  renderQuality();
}
function renderQuality(){
  if(state.faceModel?.model&&finder.dataset.eyeMode!=='cpu')finder.dataset.eyeMode='cpu';
  const q=state.quality;
  $('#qualityBadge').textContent=state.mode!=='camera'?(state.mode==='demo'?'Demo preview':'Photo preview'):!state.bestShot?'Single shot':state.faceStatus==='loading'?'Loading eye check…':q?.eyes==='closed'?'Blink · wait':q?.eyes==='open'?q.motion!==null&&q.motion<7?'Eyes open · steady':'Eyes open · hold steady':state.faceStatus==='error'?'Eye check unavailable':'Keep the face visible';
  $('#autoQualityHint').textContent=!state.bestShot?'Auto capture waits for an aligned pose.':state.faceStatus==='error'?'Eye checks unavailable. Use the shutter, or disable Best of 3 for pose-only auto capture.':'Auto waits for alignment, open eyes and a steady frame. If the face is too small, use the shutter.';
}
function sampleScene(feed=false){
  const detailed=feed&&state.autoCoach&&!shoot.active()&&
    (state.mode==='upload'||state.mode==='camera'&&!personVisible(state.projected));
  const c=frameCanvas(detailed?360:180),ctx=c.getContext('2d',{willReadFrequently:true});
  const data=ctx.getImageData(0,0,c.width,c.height);
  const frame=detailed?halfSample(data):data,measured=analyzeScene(frame,state.projected,detailed&&state.mode==='camera');
  const scene=state.autoCoach&&state.mode==='camera'?settleLight(state.scene,measured,performance.now()):measured;
  if(feed){state.scene=scene;scenery.observe(frame);}
  return scene;
}
function refreshScene(){
  try{state.scene=sampleScene(true);autoCompose();renderScene();renderLiveContext();}catch{state.scene=null;scenery.reset();renderScene();}
}
function renderScene(){
  const r=state.scene;$('#sceneSummary').textContent=r?.summary??'Start the camera or try the demo.';$('#sceneReason').textContent=r?.reason??'Find a quieter background and a balanced frame.';
  $('#sceneLight').textContent=r?.lighting??'Light check is waiting for an image.';$('#sceneLevel').textContent=r?.level??'Horizon check is waiting for an image.';$('#applySceneBtn').disabled=!r;
  $('#sceneMini').textContent=r?.summary??'Analyze the background';
}
function openScene(event){refreshScene();openDialog($('#sceneDialog'),event?.currentTarget);}
function applyScene(){
  const r=state.scene;if(!r)return;const seated=state.style==='seated';selectStyle(seated?'seated':r.style);state.targetX=r.targetX;state.readySince=0;updateAnalysis();$('#sceneDialog').close();toast('Suggested framing applied. Follow the updated outline.');
}
function setAutoCoach(on){
  if(!on)scenery.reset();
  state.autoCoach=on;state.composition=null;state.cueMemory=null;
  $('#autoCoachBtn').setAttribute('aria-pressed',String(on));
  $('#photoMode').textContent=on?'Auto guide':'Photo';
}
function autoCompose(){
  if(shoot.active())return;
  if(state.mode!=='camera'||!state.scene)return;
  if(state.poseCoaching&&state.poseSource==='auto'&&state.result?.detected){const candidate=(state.autoCoach?automaticPose:recommendPose)(state.projected,state.style,{mood:state.mood,aspect:finder.clientWidth/finder.clientHeight,lightIssue:state.scene.lightIssue});state.posePlan=settlePose(state.posePlan,candidate,performance.now());if(state.posePlan.id&&state.posePlan.id!==state.pose)selectPose(state.posePlan.id,true);if(state.posePlan.reason)writer.text($('#poseReason'),state.posePlan.reason);}

}
function renderLiveContext(){
  const scene=state.scene;
  const inView=personVisible(state.projected)||faceOnly(state.projected)||
    (state.autoCoach&&state.poseSource==='auto'&&!state.calibration&&!!state.composition);
  $('#liveSceneLabel').textContent=state.mode==='camera'?(inView?'Person + background':'Scenery + light'):state.mode==='idle'?'Automatic scene guidance':state.mode==='demo'?'Demo preview':'Photo preview';
  $('#livePoseBtn').textContent=state.result?.detected?poses.find(p=>p.id===state.pose).name+' ↗':'Pose options ↗';
  const horizon=scenery.horizon??scene?.horizon;
  const show=state.guide&&state.mode==='camera'&&!inView&&horizon&&
    (scenery.stage==='level'||!scenery.stage&&!scene.lightIssue);
  let line='';
  if(show){
    const y=horizon.y*400,dy=Math.tan(horizon.angle*Math.PI/180)*400*finder.clientWidth/Math.max(1,finder.clientHeight)*.4;
    line=`<path d="M30 ${y}H270" stroke="#fff" stroke-width="1.5" stroke-dasharray="4 5"/>
      <path d="M30 ${y-dy}L270 ${y+dy}" stroke="#6389ff" stroke-width="2"/>
      <circle cx="150" cy="${y}" r="3" fill="#fff"/>`;
  }
  writer.html($('#sceneGuide'),line);
}

function lensButton(label,selected,action){
 const button=document.createElement('button');button.type='button';button.textContent=label;button.setAttribute('aria-pressed',String(selected));button.disabled=state.lensBusy||state.cameraStarting;button.onclick=action;return button;
}
function renderLensControls(){
 const quick=$('#lensQuick'),list=$('#lensList'),zoom=$('#zoomList');quick.replaceChildren();list.replaceChildren();zoom.replaceChildren();
 const live=state.mode==='camera'&&!!state.stream,track=state.stream?.getVideoTracks()[0],settings=track?.getSettings?.()??{},range=live?zoomRange(track):null;
 const candidates=live?state.cameras:[];
 for(const [index,camera] of candidates.entries()){
  const label=translateText(cameraNames[camera.kind])+(candidates.filter(c=>c.kind===camera.kind).length>1||camera.kind==='unknown'?' '+(index+1):'');
  const selected=camera.id===settings.deviceId;
  const button=lensButton(label,selected,()=>changeCamera(camera.id,camera.facing));button.dataset.cameraId=camera.id;
  if(camera.label){const small=document.createElement('small');small.textContent=camera.label;small.dataset.noTranslate='';button.append(small);}
  list.append(button);
 }
 for(const value of zoomSteps(range)){const button=lensButton(`${Number(value.toFixed(2))}×`,Math.abs(value-range.current)<.001,()=>changeZoom(value));button.dataset.zoom=String(value);button.dataset.noTranslate='';zoom.append(button);}
 const preparing=state.mode==='idle'&&state.cameraStarting&&!state.lensBusy;
 const actualZoom=preparing?state.pendingZoom:(range?range.current/state.cameraBaseZoom:1)*state.softwareZoom;
 const active=state.mode!=='idle';
 for(const value of [.5,1,2,4]){
  const label=(getLanguage()==='de'?String(value).replace('.',','):String(value))+'×';
  const button=lensButton(label,Math.abs(actualZoom-value)<.015,()=>setCaptureZoom(value));button.dataset.captureZoom=String(value);button.dataset.noTranslate='';
  const halfSupported=supportsZoomValue(range,.5*state.cameraBaseZoom);
  button.disabled=preparing?value<1:button.disabled||!active||(value===.5&&!halfSupported);
  button.title=translateText(value===.5&&!halfSupported?'0.5× is not available from this camera in this browser.':'Zoom');
  quick.append(button);
 }
 const method=$('#zoomMethod');method.replaceChildren();
 if(state.guidedZoom&&!preparing){const n=document.createElement('span');n.dataset.noTranslate='';n.textContent=new Intl.NumberFormat(getLanguage(),{maximumFractionDigits:2}).format(actualZoom)+'× ';method.append(n);}
 if(state.softwareZoom>1.001)method.append('Digital zoom');
 finder.dataset.captureZoom=String(Number(actualZoom.toFixed(3)));finder.dataset.softwareZoom=String(state.softwareZoom);
 $('#zoomSection').hidden=!range;
 $('#lensNote').textContent=!live?'Enable your camera to see available lenses.':candidates.length<2?'This browser exposes only the current camera. Other lenses may be unavailable.':'Only cameras exposed by your device and browser are listed.';
 $('#lensBtn').disabled=state.lensBusy||state.cameraStarting;
 $('#flipBtn').disabled=state.lensBusy||state.cameraStarting;
 $('#shutter').disabled=state.busy||state.lensBusy||state.mode==='idle';
}
async function refreshCameras(epoch=state.epoch){
 const track=state.stream?.getVideoTracks()[0];if(!track)return;
 const cameras=await availableCameras(navigator.mediaDevices,track);
 if(epoch!==state.epoch||track!==state.stream?.getVideoTracks()[0])return;
 state.cameras=cameras;renderLensControls();
}
async function changeCamera(deviceId,facing){
 if(state.lensBusy||state.busy||state.cameraStarting||state.mode!=='camera')return;
 const settings=state.stream?.getVideoTracks()[0]?.getSettings()??{};
 if(deviceId&&settings.deviceId===deviceId)return;
 const previous={id:settings.deviceId??state.requestedDeviceId,facing:state.facing},intent=++state.lensIntent;
 state.lensBusy=true;$('#lensDialog').close();stopCamera(false,true);setSource('idle');
 state.requestedDeviceId=deviceId;state.facing=facing??previous.facing;
 const started=await startCamera();
 if(intent!==state.lensIntent)return;
 if(!started&&state.mode==='idle'&&!document.hidden){
  state.requestedDeviceId=previous.id;state.facing=previous.facing;
  await startCamera();
  if(intent!==state.lensIntent)return;
  toast('That camera could not be opened. Returned to the previous camera if available.');
 }
 state.lensBusy=false;renderLensControls();
 if(started)toast('Camera changed. Set cm / m again if needed.');
}
function syncPreviewZoom(){
 room.refresh();
 const z=state.softwareZoom;
 video.style.transform=`scale(${state.mirror?-z:z},${z})`;
 sample.style.transform=`scale(${z})`;
}
async function setCaptureZoom(value,guided=false){
 if(state.mode==='idle'&&state.cameraStarting&&!state.lensBusy&&[1,2,4].includes(value)){
  state.pendingZoom=value;renderLensControls();return;
 }
 if(!(guided?Number.isFinite(value)&&value>=1&&value<=4:[.5,1,2,4].includes(value))||state.lensBusy||state.busy||state.cameraStarting||state.mode==='idle')return;
 const track=state.stream?.getVideoTracks()[0],range=zoomRange(track),epoch=state.epoch;
 const requested=value*state.cameraBaseZoom;
 if(value<1&&!supportsZoomValue(range,requested))return;
 if(shoot.mode()==='pass')shoot.end();
 scenery.reset();state.lensBusy=true;clearCalibration();state.readySince=0;state.autoLatched=false;state.composition=null;renderLensControls();
 try{
  const target=range&&requested>range.max?range.max:requested;
  if(supportsZoomValue(range,target)){
   try{await withDeadline(applyCameraZoom(track,target),{timeoutMs:8000});}
   catch(error){if(error.name==='CameraTimeoutError'){if(epoch===state.epoch){stopCamera();cameraNotice('Zoom timed out. Start the camera again.',true);}return;}}
  }
  if(epoch!==state.epoch)return;
  const actual=track?.getSettings?.().zoom;
  const hardware=Number.isFinite(actual)?actual/state.cameraBaseZoom:1;
  const digital=value/hardware;
  if(guided&&digital>1.015){
    const r=cropRect(video.videoWidth,video.videoHeight,finder.clientWidth,finder.clientHeight,digital);
    if(Math.min(r.width,r.height)<719.5||digital>2.201){
      state.softwareZoom=1;state.guidedZoom=false;syncPreviewZoom();state.raw=null;toast('Zoom limited to preserve detail.');return;
    }
  }
  if(Math.abs(digital-1)<.015)state.softwareZoom=1;
  else if(value>=1&&digital>=1)state.softwareZoom=digital;
  else{toast('This zoom could not be applied. The current camera setting is shown.');return;}
  state.guidedZoom=guided;scenery.reset({keepZoom:guided});
  syncPreviewZoom();state.raw=null;state.quality=null;state.lastQuality=0;
 }finally{
  if(epoch===state.epoch){state.lensBusy=false;renderLensControls();updateAnalysis();refreshScene();if(state.mode==='demo'||state.mode==='upload')analyzeImage();}
 }
}
async function changeZoom(value){
 const track=state.stream?.getVideoTracks()[0];if(!track||state.lensBusy||state.busy||state.cameraStarting)return;
 const epoch=state.epoch;if(shoot.mode()==='pass')shoot.end();
 scenery.reset();state.guidedZoom=false;state.lensBusy=true;state.softwareZoom=1;syncPreviewZoom();clearCalibration();state.readySince=0;state.raw=null;state.composition=null;renderLensControls();updateAnalysis();
 try{await withDeadline(applyCameraZoom(track,value),{timeoutMs:8000,onLateResolve:()=>{if(track===state.stream?.getVideoTracks()[0]){clearCalibration();state.raw=null;state.readySince=0;renderLensControls();}}});if(epoch===state.epoch)toast('Zoom changed. Set cm / m again if needed.');}
 catch{if(epoch===state.epoch)toast('This zoom could not be applied. The current camera setting is shown.');}
 finally{if(epoch===state.epoch){state.raw=null;state.quality=null;state.lastQuality=0;state.lensBusy=false;renderLensControls();}}
}
$('#lensBtn').onclick=()=>{$('#controlsDialog').close();renderLensControls();openDialog($('#lensDialog'));};
navigator.mediaDevices?.addEventListener?.('devicechange',()=>refreshCameras());

$('#gateStart').onclick=()=>state.cameraStarting?stopCamera():startCamera();
$('#gateDemo').onclick=()=>{stopCamera();setSource('demo');cameraNotice('');analyzeImage();};
$('#liveScaleBtn').onclick=openCalibration;$('#livePoseBtn').onclick=openControls;
$('#autoCoachBtn').onclick=()=>{shoot.end();setAutoCoach(!state.autoCoach);refreshScene();updateAnalysis();};
$('#pauseCameraBtn').onclick=()=>{$('#controlsDialog').close();stopCamera();};
$('#cameraHelpBtn').onclick=()=>{$('#controlsDialog').close();openDialog($('#helpDialog'));};
$('#focusBtn').onclick=()=>setFocus(true);$('#exitFocusBtn').onclick=()=>{if(!state.busy)showView('gallery');};$('#optionsBtn').onclick=openControls;$('#focusScaleBtn').onclick=openCalibration;
$('#sceneBtn').onclick=openScene;$('#focusSceneBtn').onclick=()=>{shoot.end();setAutoCoach(true);state.composition=null;refreshScene();toast('Finding a new composition…');};$('#applySceneBtn').onclick=applyScene;
$('#stillBtn').onclick=()=>{
  state.highRes=!state.highRes;
  $('#stillBtn').setAttribute('aria-checked',String(state.highRes));
  if(state.highRes){stopEyeCheck();state.bestShot=false;$('#bestShotBtn').setAttribute('aria-checked','false');}
  state.readySince=0;renderQuality();
};
$('#bestShotBtn').onclick=()=>{state.bestShot=!state.bestShot;if(!state.bestShot)stopEyeCheck();if(state.bestShot){state.highRes=false;$('#stillBtn').setAttribute('aria-checked','false');}$('#bestShotBtn').setAttribute('aria-checked',state.bestShot);state.readySince=0;if(state.bestShot&&state.mode==='camera')ensureFaceModel();renderQuality();};
document.addEventListener('keydown',event=>{if(event.key==='Escape'&&!document.querySelector('dialog[open]')&&state.view!=='studio')showView('studio');});

$$('[data-view]').forEach(b=>b.onclick=()=>showView(b.dataset.view));$$('.back-studio').forEach(b=>b.onclick=()=>showView('studio'));$('#mobileGallery').onclick=()=>showView('gallery');$('#allPosesBtn').onclick=()=>showView('poses');
document.addEventListener('click',e=>{const pack=e.target.closest('[data-pack]');if(pack)selectPack(pack.dataset.pack);const p=e.target.closest('[data-pose]');if(p)selectPose(p.dataset.pose);const l=e.target.closest('[data-select-pose]');if(l){selectPose(l.dataset.selectPose);showView('studio');toast('Your new pose is ready.');}});
$$('[data-style]').forEach(b=>b.onclick=()=>selectStyle(b.dataset.style));
$('#cameraBtn').onclick=()=>state.mode==='camera'&&!state.cameraStarting?stopCamera():startCamera();
$('#metricSetupBtn').onclick=openCalibration;$('#scaleForm').onsubmit=calibrate;$('#clearScaleBtn').onclick=()=>{clearCalibration();$('#scaleDialog').close();updateAnalysis();};
$('#sampleAnalyzeBtn').onclick=()=>{cameraNotice('Analyzing the demo photo…');analyzeImage().then(()=>{if(state.mode==='demo')cameraNotice('');});};$('#demoBtn').onclick=()=>{stopCamera();setSource('demo');analyzeImage();setStatus('');};
$('#flipBtn').onclick=async()=>{if(state.mode!=='camera'){toast('Start your camera to switch between front and rear.');return;}if(state.busy||state.lensBusy||state.cameraStarting)return;await changeCamera(null,state.facing==='environment'?'user':'environment');};
$('#quickImport').onclick=()=>{if(!state.busy)$('#fileInput').click();};
$('#uploadBtn').onclick=()=>{$('#controlsDialog').close();$('#fileInput').click();};$('#fileInput').onchange=e=>{importPhoto(e.target.files[0]);e.target.value='';};
$('#shutter').onclick=()=>capture();$('#timerBtn').onclick=()=>{state.timer=({0:3,3:5,5:0})[state.timer];$('#timerLabel').textContent=state.timer?state.timer+' s':'Off';$('#timerBtn').classList.toggle('selected',!!state.timer);$('#timerBtn').setAttribute('aria-label','Capture timer: '+state.timer+' seconds');toast(state.timer?state.timer+' seconds until capture.':'Timer off.');};
$('#gridBtn').onclick=()=>{state.grid=!state.grid;$('#grid').hidden=!state.grid;$('#gridBtn').classList.toggle('selected',state.grid);$('#gridBtn').setAttribute('aria-pressed',state.grid);savePrefs();};
function syncCoachSettings(){
 $('#guideBtn').setAttribute('aria-pressed',String(state.bodyTracking));
 $('#poseCoachBtn').setAttribute('aria-pressed',String(state.poseCoaching));
 $('#poseGuideBtn').setAttribute('aria-pressed',String(state.poseGuide));
 $('#poseGuideBtn').disabled=!state.poseCoaching;
}
$('#guideBtn').onclick=()=>{state.bodyTracking=!state.bodyTracking;syncCoachSettings();drawSkeleton(state.projected);savePrefs();};
$('#guidedPortrait').onclick=event=>{
  if(state.busy)return;
  shoot.end();state.pack='all';state.poseGuide=true;
  selectStyle('full');selectPose('wave');syncCoachSettings();
  if(!state.calibration)openCalibration(event);
  else $('#controlsDialog').close();
};
$('#poseCoachBtn').onclick=()=>{state.poseCoaching=!state.poseCoaching;if(state.poseCoaching)state.poseSource='auto';state.readySince=0;syncCoachSettings();autoCompose();updateAnalysis();savePrefs();};
$('#poseGuideBtn').onclick=()=>{state.poseGuide=!state.poseGuide;syncCoachSettings();updateAnalysis();savePrefs();};
const sheetTriggers=new WeakMap();
function openDialog(dialog,trigger=document.activeElement){sheetTriggers.set(dialog,trigger??document.activeElement);dialog.showModal();}
for(const dialog of $$('dialog'))dialog.addEventListener('close',()=>{if(document.querySelector('dialog[open]'))return;const trigger=sheetTriggers.get(dialog);(trigger?.isConnected&&trigger.getClientRects().length?trigger:$('#optionsBtn')).focus({preventScroll:true});});
// Keep keyboard focus inside the sheet, including the browser's last-tab boundary.
for(const dialog of $$('dialog'))dialog.addEventListener('keydown',event=>{
 if(event.key!=='Tab')return;
 const items=[...dialog.querySelectorAll('button,a[href],input,select,textarea,summary,[tabindex]')].filter(el=>!el.disabled&&el.tabIndex>=0&&el.getClientRects().length&&getComputedStyle(el).visibility!=='hidden'&&(!el.closest('details:not([open])')||el.matches('summary')));
 if(!items.length){event.preventDefault();dialog.focus();return;}
 const first=items[0],last=items.at(-1),active=document.activeElement;
 if(event.shiftKey&&(active===first||active===dialog)){event.preventDefault();last.focus();}
 else if(!event.shiftKey&&active===last){event.preventDefault();first.focus();}
});
const frameFormats={portrait:.75,wide:9/16,square:1,full:null};
function selectRatio(key){
  if(state.ratio!==frameFormats[key])scenery.reset({keepZoom:state.guidedZoom});
  state.eyeSample=null;state.quality=null;state.lastQuality=0;
  if(shoot.mode()==='pass'&&state.ratio!==frameFormats[key])shoot.end();
  state.ratio=frameFormats[key];state.composition=null;state.cueMemory=null;
  document.body.dataset.frame=key==='full'?'full':'crop';
  finder.style.setProperty('--frame-ratio',state.ratio??finder.clientWidth/finder.clientHeight);
  $('#ratioBtn').textContent={portrait:'3:4',wide:'9:16',square:'1:1',full:'Full'}[key];
  $$('[data-ratio]').forEach(button=>button.setAttribute('aria-pressed',String(button.dataset.ratio===key)));
  state.readySince=0;fitPreview();requestAnimationFrame(updateAnalysis);
}
$('#ratioBtn').onclick=event=>!state.busy&&openDialog($('#ratioDialog'),event.currentTarget);
$$('[data-ratio]').forEach(button=>button.onclick=()=>{selectRatio(button.dataset.ratio);$('#ratioDialog').close();});
function selectSettingsTab(key){
  $$('[data-settings-tab]').forEach(button=>{const selected=button.dataset.settingsTab===key;button.setAttribute('aria-selected',String(selected));button.tabIndex=selected?0:-1;$('#settings-'+button.dataset.settingsTab).hidden=!selected;});
}
$$('[data-settings-tab]').forEach((button,index,buttons)=>{
  button.onclick=()=>selectSettingsTab(button.dataset.settingsTab);
  button.onkeydown=event=>{const direction={ArrowRight:1,ArrowLeft:-1}[event.key];if(!direction)return;event.preventDefault();const next=buttons[(index+direction+buttons.length)%buttons.length];next.click();next.focus();};
});
function syncCueAction(){const action=$('#cueScaleBtn');action.hidden=$('#finderTip').getAttribute('aria-expanded')!=='true'||!state.result?.detected;if(action.hidden)return;writer.text(action,state.calibration?'Recalibrate':'Set cm / m');const cue=$('#finderTip');cue.style.setProperty('--cue-bottom',getComputedStyle(cue).bottom);action.style.bottom=(parseFloat(getComputedStyle(cue).bottom)+cue.offsetHeight+8)+'px';}
$('#cueScaleBtn').onclick=openCalibration;
function toggleCueDetails(){const expanded=$('#finderTip').getAttribute('aria-expanded')!=='true';$('#finderTip').setAttribute('aria-expanded',String(expanded));syncCueAction();}
$('#finderTip').onclick=toggleCueDetails;

$('#voiceBtn').onclick=()=>{if(!('speechSynthesis'in window)){toast('Voice guidance is not supported in this browser.');return;}state.voice=!state.voice;$('#voiceBtn').setAttribute('aria-pressed',state.voice);$('#voiceBtn').setAttribute('aria-label','Voice guidance '+(state.voice?'off':'on'));if(state.voice){speak('Voice guidance is on. '+(state.result?.instruction??'Start your camera.'));state.lastSpeechAt=performance.now();}else speechSynthesis.cancel();toast(state.voice?'Voice guidance on.':'Voice guidance off.');};
// The central mode is live on launch. Opening the sheet does not enable capture.
function syncQuickGuide(){
  $('#quickPass').hidden=!['camera','demo'].includes(state.mode)||shoot.active();
  $('#quickComposition').hidden=!['camera','upload'].includes(state.mode)||shoot.active()||!!state.calibration;
  const person=scenery.background||state.guideRole==='person'||(!state.guideRole&&!!state.calibration);
  for(const button of $$('[data-guide-role]'))button.setAttribute('aria-pressed',String((button.dataset.guideRole==='person')===person));
  $('#guideRoleHint').textContent=person?'Keep the phone still. Ask the person to follow the screen arrow.':'Keep the person still. Turn the phone until the dot meets the ring.';
  writer.text($('#quickScale span'),state.calibration?'Recalibrate':'Set cm / m');
  $('#quickVoice').setAttribute('aria-checked',String(state.voice));
  $('#quickAuto').setAttribute('aria-checked',String(state.auto));
  $('#quickAutoHint').textContent=holdText('Hold the guide for 2 seconds to capture a photo.');
  $('#quickReset').hidden=state.autoCoach&&state.poseSource==='auto';
}
function openQuickGuide(){
  if(state.busy||state.lensBusy)return;
  state.readySince=0;renderHold();syncQuickGuide();
  openDialog($('#quickGuideDialog'),$('#photoMode'));
}
function resetQuickGuide(){
  setAutoCoach(true);state.poseSource='auto';state.posePlan=null;
  state.readySince=0;state.cueMemory=null;updateAnalysis();syncQuickGuide();
}
for(const button of $$('[data-guide-role]'))button.onclick=()=>{
  if(!state.autoCoach)setAutoCoach(true);
  if(button.dataset.guideRole==='camera'&&scenery.background){
    scenery.reset();state.composition=null;
  }
  state.guideRole=button.dataset.guideRole;
  state.readySince=0;state.cueMemory=null;syncQuickGuide();updateAnalysis();
};
$('#quickReset').onclick=resetQuickGuide;
$('#quickVoice').onclick=()=>{$('#voiceBtn').click();syncQuickGuide();};
$('#quickAuto').onclick=()=>{$('#autoBtn').click();syncQuickGuide();};
$('#quickScale').onclick=()=>{
  $('#quickGuideDialog').close();openCalibration({currentTarget:$('#photoMode')});
};
$('#quickGuideDone').onclick=()=>$('#quickGuideDialog').close();
function holdText(text){return state.holdTime===800?text.replace('2 seconds','0.8 seconds'):text;}
$('#holdTime').onchange=event=>{
  state.holdTime=event.target.value==='800'?800:2000;
  state.readySince=0;renderHold();
  writer.text($('#holdHint'),holdText('Hold your position for 2 seconds.'));
};
$('#autoBtn').onclick=()=>{state.auto=!state.auto;state.readySince=0;renderHold();state.autoLatched=false;$('#autoBtn').setAttribute('aria-checked',state.auto);toast(state.auto?(state.mode==='camera'?holdText('Hold the guide for 2 seconds to capture a photo.'):'Auto capture will start when your camera is on.'):'Auto capture off.');};
$('#helpBtn').onclick=$('#helpNav').onclick=()=>openDialog($('#helpDialog'));$('#privacyBtn').onclick=()=>openDialog($('#privacyDialog'));$$('.close-dialog').forEach(b=>b.onclick=()=>b.closest('dialog').close());$$('dialog').forEach(d=>{d.addEventListener('click',e=>{if(e.target===d&&!room.isSaving()){const r=d.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)d.close();}});});
$('#downloadPhotoBtn').onclick=downloadPhoto;$('#sharePhotoBtn').onclick=sharePhoto;$('#deletePhotoBtn').onclick=deletePhoto;
function suspendCamera(){if(state.mode==='camera'||state.cameraStarting)stopCamera();if('speechSynthesis'in window)speechSynthesis.cancel();}
document.addEventListener('visibilitychange',()=>{if(document.hidden)suspendCamera();});window.addEventListener('pagehide',suspendCamera);
bindNativeLifecycle({onInactive:suspendCamera,onBack:()=>{const dialog=$$('dialog[open]').at(-1);if(dialog){if(!room.isSaving())dialog.close();return true;}if(state.view!=='studio'){showView('studio');return true;}suspendCamera();return false;}}).catch(error=>console.error('Native lifecycle unavailable',error));
let lastFinderSize='';
new ResizeObserver(()=>{
  const key=finder.clientWidth+'x'+finder.clientHeight;
  if(!lastFinderSize){lastFinderSize=key;return;}
  if(lastFinderSize===key)return;
  lastFinderSize=key;
  clearTimeout(state.resizeTimeout);state.resizeTimeout=setTimeout(()=>{
  if(['upload','camera'].includes(state.mode)&&state.view==='studio'){
    scenery.reset({keepZoom:state.guidedZoom});refreshScene();
  }
  updateAnalysis();
},100);}).observe(finder);
const room=darkroom({state,finder,video,sample,frameCanvas,openDialog,saveEdit,toast});
const shoot=shootModes({state,room,openQuickGuide,showView,selectRatio,openDialog,frameCanvas,updateAnalysis,renderPoses,selectStyle,setAutoCoach,syncCoachSettings,savePrefs,toast,savePrint,getFullPhoto});
const scenery=composition({state,finder,video,sample,frameCanvas,openDialog,updateAnalysis,refreshScene,setCaptureZoom,capture,shoot,toast});
const review=attachReview(state,()=>viewOriginal);
try{const prefs=JSON.parse(localStorage.getItem('frame-settings')??'null');if(prefs){if(styles[prefs.style])state.style=prefs.style;if(posePacks.some(p=>p.id===prefs.pack)||prefs.pack==='all')state.pack=prefs.pack;if(poses.some(p=>p.id===prefs.pose))state.pose=prefs.pose;if(prefs.cameraFirstVersion>=2&&typeof prefs.grid==='boolean')state.grid=prefs.grid;if(['natural','calm','confident','playful'].includes(prefs.mood))state.mood=prefs.mood;if(prefs.cameraFirstVersion===3)for(const key of ['bodyTracking','poseCoaching','poseGuide'])if(typeof prefs[key]==='boolean')state[key]=prefs[key];}}catch{}
$('#poseMood').value=state.mood;$('#poseMood').onchange=event=>{state.mood=event.target.value;state.poseSource='auto';state.poseCoaching=true;state.posePlan=null;syncCoachSettings();autoCompose();savePrefs();};
renderPoses();selectStyle(state.style,true);$('#grid').hidden=!state.grid;$('#gridBtn').classList.toggle('selected',state.grid);$('#gridBtn').setAttribute('aria-pressed',state.grid);syncCoachSettings();drawGuide();renderScene();renderQuality();const storageReady=openDatabase();setSource('idle');setEngine('Ready when you are');renderResult({detected:false,ready:false,score:null,kind:'find',instruction:'Start with your camera.',detail:'Start your camera for live guidance, or try the demo to see how it works.',metrics:[]});
for(const slot of $$('[data-setting-slot]'))slot.append($('#'+slot.dataset.settingSlot));
$('#captureSettings').append(...$$('.coach-panel .auto-row'));
for(const id of ['autoCoachBtn','gridBtn','guideBtn','voiceBtn','poseCoachBtn','poseGuideBtn']){
 const button=$('#'+id);button.className='setting-toggle';button.innerHTML='<span></span>';
}
$('#autoCoachBtn').setAttribute('aria-label','Auto framing');
$('#guideBtn').setAttribute('title','Body tracking');$('#guideBtn').setAttribute('aria-label','Body tracking');
$('#focusSceneBtn').setAttribute('title','Refresh composition');
$('#timerBtn').className='setting-value';$('#timerBtn').innerHTML='<span id="timerLabel">Off</span>';
$('#focusScaleBtn').className='setting-value';$('#focusScaleBtn').setAttribute('aria-label','Set cm / m');
$('#focusSceneBtn').className='setting-value';$('#uploadBtn').className='setting-value';$('#uploadBtn').innerHTML='<svg><use href="#i-upload"/></svg>';
$('.focus-toolbar').prepend($('#ratioBtn'));
$('.camera-actions').prepend($('#exitFocusBtn'));
function fitPreview(){
 const panel=$('.camera-panel'),rect=panel.getBoundingClientRect();if(!state.focus||!rect.width)return;
 const style=getComputedStyle(panel),top=parseFloat(style.paddingTop)||0,bottom=parseFloat(style.paddingBottom)||0;
 const landscape=rect.width>rect.height&&rect.height<600;
 const available=Math.max(100,rect.height-top-bottom-(landscape?60:250));
 const ratio=state.ratio??rect.width/rect.height;
 const width=Math.min(rect.width-(landscape?124:0),available*ratio);
 panel.style.setProperty('--preview-width',`${width}px`);panel.style.setProperty('--preview-height',`${width/ratio}px`);
 requestAnimationFrame(updateAnalysis);
}
window.addEventListener('resize',fitPreview);window.visualViewport?.addEventListener('resize',fitPreview);
initLocalization();
syncCalibrationUi();setFocus(true);fitPreview();
document.documentElement.removeAttribute('data-boot');
function firstLaunch(){
  if(document.hidden)return;
  document.removeEventListener('visibilitychange',firstLaunch);
  if(state.epoch||state.mode!=='idle')return;
  startCamera(window.frameTakeLaunch?.());
}
if(document.hidden)document.addEventListener('visibilitychange',firstLaunch);else firstLaunch();
window.addEventListener('frame-languagechange',()=>{renderLensControls();if(state.view==='gallery')renderGallery();state.lastSpoken='';if('speechSynthesis'in window)speechSynthesis.cancel();});
let primed=false;
async function primeVision(simd){
  if(primed||isNative||!navigator.serviceWorker)return;
  primed=true;
  try{
    const registration=await navigator.serviceWorker.ready;
    if(typeof simd!=='boolean'){
      const {FilesetResolver}=await import('./vendor/vision_bundle.mjs');
      simd=await FilesetResolver.isSimdSupported();
    }
    registration.active?.postMessage({type:'prime-vision',simd});
  }catch{primed=false;}
}
if(!isNative&&'serviceWorker'in navigator){
  navigator.serviceWorker.addEventListener('controllerchange',()=>{
    if(primed){primed=false;primeVision();}
  });
  navigator.serviceWorker.register('./sw.js?v=34',{updateViaCache:'none'}).catch(()=>{});
}
