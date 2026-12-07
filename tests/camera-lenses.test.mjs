import test from 'node:test';
import assert from 'node:assert/strict';
import {cameraKind,availableCameras,zoomRange,zoomSteps,applyCameraZoom,supportsZoomValue} from '../dist/camera-lenses.js';
import {sameCamera} from '../dist/metric-guide.js';
test('lens labels are classified conservatively in three languages, not by device order',()=>{
 for(const label of ['Back Ultra Wide Camera','Rückseitige Ultraweitwinkelkamera','후면 초광각 카메라'])assert.equal(cameraKind(label),'ultra');
 for(const label of ['Back Telephoto Camera','Teleobjektiv','후면 망원 카메라'])assert.equal(cameraKind(label),'tele');
 assert.equal(cameraKind('Triple Camera'),'rear');assert.equal(cameraKind('Back Camera'),'rear');assert.equal(cameraKind('Camera 2'),'unknown');assert.equal(cameraKind('Front Camera'),'front');
});
test('enumeration deduplicates video inputs and excludes microphones and anonymous device IDs',async()=>{
 const cameras=await availableCameras({enumerateDevices:async()=>[{kind:'audioinput',deviceId:'mic'},{kind:'videoinput',deviceId:''},{kind:'videoinput',deviceId:'a',label:'Rear Camera'},{kind:'videoinput',deviceId:'a',label:'Duplicate'},{kind:'videoinput',deviceId:'b',label:''}]},{getSettings:()=>({deviceId:'a',facingMode:'environment'})});
 assert.equal(cameras.length,2);assert.equal(cameras[0].active,true);assert.equal(cameras[1].kind,'unknown');
});
test('enumeration failure keeps the known active camera, without inventing lenses',async()=>{
 const cameras=await availableCameras({enumerateDevices:async()=>{throw Error();}},{label:'Back Camera',getSettings:()=>({deviceId:'a'})});assert.equal(cameras.length,1);assert.equal(cameras[0].id,'a');
});
const track=(mode='apply')=>{let current=1;return {getCapabilities:()=>({zoom:{min:1,max:4,step:.5}}),getSettings:()=>({zoom:current}),applyConstraints:async c=>{if(mode==='reject')throw Error('Rejected');if(mode==='apply')current=c.advanced[0].zoom;}};};
test('zoom presets stay inside the exposed range, and never invent telephoto',()=>{assert.deepEqual(zoomSteps(zoomRange(track())),[1,2,3]);assert.equal(zoomRange({}),null);assert.equal(zoomRange({...track(),getSettings:()=>({})}),null);});
test('applying zoom requires readback and respects step size',async()=>{const t=track();assert.equal(await applyCameraZoom(t,2.1),2);assert.equal(zoomRange(t).current,2);await assert.rejects(applyCameraZoom(t,5));});
test('rejected or silently ignored zoom is not reported as success',async()=>{await assert.rejects(applyCameraZoom(track('reject'),2));await assert.rejects(applyCameraZoom(track('ignore'),2));});
test('switching camera ID invalidates metric calibration even at the same dimensions',()=>{const context={mode:'camera',deviceId:'wide',zoom:1};assert.equal(sameCamera({context},{...context}),true);assert.equal(sameCamera({context},{...context,deviceId:'tele'}),false);});
test('software zoom also invalidates a prior metric calibration',()=>{const context={mode:'camera',deviceId:'wide',zoom:1,softwareZoom:1};assert.equal(sameCamera({context},{...context,softwareZoom:2}),false);});

test('direct zoom presets never round to a different unsupported camera step',()=>{
 const coarse={min:.5,max:4.5,step:1};assert.equal(supportsZoomValue(coarse,.5),true);assert.equal(supportsZoomValue(coarse,1),false);assert.equal(supportsZoomValue(coarse,4),false);
 assert.equal(supportsZoomValue({min:1,max:4,step:.1},2),true);assert.equal(supportsZoomValue(null,.5),false);
});
