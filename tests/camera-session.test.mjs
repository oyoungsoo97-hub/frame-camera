import test from 'node:test';
import assert from 'node:assert/strict';
import {requestCamera,playCamera} from '../dist/camera-session.js';

function deferred(){let resolve,reject;const promise=new Promise((a,b)=>{resolve=a;reject=b;});return {promise,resolve,reject};}
test('camera permission is requested immediately without waiting for AI or another promise',async()=>{
  let requested=false;const stream={getTracks:()=>[]};
  const result=requestCamera({getUserMedia:options=>{requested=true;assert.equal(options.audio,false);assert.equal(options.video.facingMode.ideal,'environment');return Promise.resolve(stream);}},'environment');
  assert.equal(requested,true);assert.equal(await result,stream);
});
test('unanswered permission is bounded instead of leaving the start button locked',async()=>{
  await assert.rejects(requestCamera({getUserMedia:()=>new Promise(()=>{})},'environment',{timeoutMs:15}),{name:'CameraPermissionTimeout'});
});
test('a stream arriving after timeout is stopped',async()=>{
  const pending=deferred();let stops=0;
  await assert.rejects(requestCamera({getUserMedia:()=>pending.promise},'environment',{timeoutMs:15}),{name:'CameraPermissionTimeout'});
  pending.resolve({getTracks:()=>[{stop:()=>stops++}]});await Promise.resolve();await Promise.resolve();assert.equal(stops,1);
});
test('cancelled permission request stops any late camera access',async()=>{
  const pending=deferred(),controller=new AbortController();let stops=0;
  const result=requestCamera({getUserMedia:()=>pending.promise},'user',{signal:controller.signal});controller.abort();
  await assert.rejects(result,{name:'AbortError'});pending.resolve({getTracks:()=>[{stop:()=>stops++}]});await Promise.resolve();await Promise.resolve();assert.equal(stops,1);
});
test('video is visible, muted and inline before play is called',async()=>{
  const stream={};const attrs={};const video={hidden:true,muted:false,setAttribute:(k,v)=>attrs[k]=v,play(){assert.equal(this.hidden,false);assert.equal(this.muted,true);assert.equal(this.playsInline,true);assert.equal(this.srcObject,stream);assert.ok('webkit-playsinline'in attrs);return Promise.resolve();}};
  await playCamera(video,stream);
});
test('video startup timeout does not hang indefinitely',async()=>{
  const video={setAttribute(){},play:()=>new Promise(()=>{})};await assert.rejects(playCamera(video,{},{timeoutMs:15}),{name:'CameraPlaybackTimeout'});
});
test('permission denial remains distinguishable from a video playback failure',async()=>{
  await assert.rejects(requestCamera({getUserMedia:()=>Promise.reject(new DOMException('Denied','NotAllowedError'))},'environment'),{name:'NotAllowedError'});
});
test('specific lens requests use an exact device ID instead of ambiguous facing preference',async()=>{
 let requested;const stream={getTracks:()=>[]};await requestCamera({getUserMedia:o=>{requested=o;return Promise.resolve(stream);}},'environment',{deviceId:'tele'});assert.deepEqual(requested,{audio:false,video:{deviceId:{exact:'tele'}}});
});
test('live high resolution remains a soft 4:3 preference with audio disabled',async()=>{
 let options;
 await requestCamera({getUserMedia:o=>{options=o;return Promise.resolve({});}},'environment',{highResolution:true});
 const {width,height}=options.video;
 assert.ok([1920,2560].includes(width.ideal));assert.equal(width.ideal/height.ideal,4/3);
 assert.deepEqual(Object.keys(width),['ideal']);assert.equal(options.audio,false);
});
test('a visible playable frame unlocks the shutter even if play() stays pending',async()=>{
  const stream={},video=new EventTarget();
  let callback,cancelled;
  Object.assign(video,{setAttribute(){},paused:false,videoWidth:0,videoHeight:0,readyState:1,
    play(){return new Promise(()=>{});},
    requestVideoFrameCallback(fn){callback=fn;return 7;},
    cancelVideoFrameCallback(id){cancelled=id;}});
  let ready=false;
  const start=playCamera(video,stream,{timeoutMs:250}).then(()=>ready=true);
  video.dispatchEvent(new Event('playing'));
  await new Promise(r=>setTimeout(r,0));
  assert.equal(ready,false);
  Object.assign(video,{videoWidth:640,videoHeight:480,readyState:2});
  callback();await start;
  assert.equal(ready,true);assert.equal(cancelled,7);
});
test('late video events from another stream cannot complete a cancelled launch',async()=>{
  const video=new EventTarget(),ctrl=new AbortController();
  Object.assign(video,{setAttribute(){},paused:false,videoWidth:640,videoHeight:480,readyState:3,play(){return new Promise(()=>{});}});
  const playback=playCamera(video,{},{signal:ctrl.signal});
  video.srcObject={};video.dispatchEvent(new Event('playing'));ctrl.abort();
  await assert.rejects(playback,{name:'AbortError'});
});

test('stalled preview reuses the granted stream and ignores the obsolete playback rejection',async()=>{
  const stream={active:true},first=deferred(),v=new EventTarget();
  let attempts=0;
  Object.assign(v,{setAttribute(){},readyState:0,paused:true,pause(){first.reject(new DOMException('reset','AbortError'));},
    play(){
      assert.equal(this.srcObject,stream);
      if(++attempts===1)return first.promise;
      Object.assign(this,{readyState:3,paused:false,videoWidth:540,videoHeight:720});
      return Promise.resolve();
    }});
  await playCamera(v,stream,{retryMs:8,timeoutMs:500});
  assert.equal(attempts,2);assert.equal(v.srcObject,stream);
});
test('stopping a stalled preview prevents a delayed retry or replacement of a different camera',async()=>{
  for(const action of ['cancel','replace','end']){
    const ctrl=new AbortController(),s={active:true},next={};
    let attempts=0;
    const v={setAttribute(){},play(){attempts++;return new Promise(()=>{});}};
    const playback=playCamera(v,s,{signal:ctrl.signal,retryMs:8,timeoutMs:40});
    if(action==='cancel')ctrl.abort();
    if(action==='replace')v.srcObject=next;
    if(action==='end')s.active=false;
    await assert.rejects(playback,{name:action==='cancel'?'AbortError':'CameraPlaybackTimeout'});
    assert.equal(attempts,1);assert.equal(v.srcObject,action==='replace'?next:s);
  }
});
test('WebKit can deliver a current frame even when its playing event is lost',async()=>{
  let calls=0;
  const v={paused:false,videoWidth:720,videoHeight:960,readyState:2,setAttribute(){},play(){calls++;return new Promise(()=>{});}};
  await playCamera(v,{active:true},{retryMs:8,timeoutMs:250});
  assert.equal(calls,1);
});

test('early muted playback rejection waits for a frame, then reuses the same stream once',async()=>{
  const stream={getAudioTracks:()=>[]};
  const v=new EventTarget();
  let plays=0;
  Object.assign(v,{readyState:0,paused:true,setAttribute(){},async play(){
    assert.equal(this.srcObject,stream);
    if(++plays===1)throw new DOMException('Waiting for preview','NotAllowedError');
    this.paused=false;
  }});
  const opening=playCamera(v,stream,{timeoutMs:800});
  await new Promise(r=>setTimeout(r,5));
  assert.equal(plays,1);
  Object.assign(v,{readyState:4,videoWidth:768,videoHeight:1024});
  for(const name of ['loadeddata','canplay','canplay'])v.dispatchEvent(new Event(name));
  await opening;
  assert.equal(plays,2);
});

test('no replay loop, audio retry or delayed playback after a lens change or cancellation',async()=>{
  for(const action of ['audio','already-ready','blocked-again','replaced','cancelled']){
    const stream={getAudioTracks:()=>action==='audio'?[{}]:[]};
    const ctrl=new AbortController(),v=new EventTarget();
    let plays=0;
    Object.assign(v,{readyState:action==='already-ready'?4:0,paused:true,setAttribute(){},async play(){
      plays++;throw new DOMException('Blocked','NotAllowedError');
    }});
    const opening=playCamera(v,stream,{signal:ctrl.signal,timeoutMs:800});
    const rejected=assert.rejects(opening,{name:action==='cancelled'?'AbortError':'NotAllowedError'});
    await new Promise(r=>setTimeout(r,5));
    Object.assign(v,{readyState:4,videoWidth:768,videoHeight:1024});
    v.dispatchEvent(new Event('loadeddata'));
    if(action==='replaced')v.srcObject={};
    if(action==='cancelled')ctrl.abort();
    await rejected;
    assert.equal(plays,action==='blocked-again'?2:1,action);
  }
});
