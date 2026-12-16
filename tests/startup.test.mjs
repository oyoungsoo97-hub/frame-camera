import test from 'node:test';
import assert from 'node:assert/strict';
import {initialLanguage,deviceLanguages} from '../dist/locale.js';
import {SessionDiagnostics} from '../dist/diagnostics.js';
import {PoseRunner} from '../dist/pose-runner.js';
import {readFile} from 'node:fs/promises';

test('native OS choice takes priority over a WebView default and private storage failures',()=>{
 const host={navigator:{languages:['en-US']},frameDeviceLanguages:['fr','ko-KR'],get localStorage(){throw Error('blocked');}};
 assert.deepEqual(initialLanguage(host),{mode:'auto',language:'ko'});
});
test('ordered regional preferences, a single browser language and the English fallback',()=>{
 assert.equal(initialLanguage({navigator:{languages:['zh',' de_CH ','ko-KR']}}).language,'de');
 assert.deepEqual(deviceLanguages({navigator:{language:'ko-KR',languages:[]}}),['ko-KR']);
 assert.equal(initialLanguage({navigator:{languages:['fr','ja']}}).language,'en');
});
test('remember only an explicit supported override over the native default',()=>{
 const host={frameDeviceLanguages:['de'],localStorage:{getItem:k=>k.endsWith('mode')?'manual':'ko'}};
 assert.equal(initialLanguage(host).language,'ko');
 host.localStorage.getItem=k=>k.endsWith('mode')?'manual':'bad';
 assert.equal(initialLanguage(host).language,'de');
});
test('opt-in diagnostics include permission time before UI attachment',()=>{
 const d=new SessionDiagnostics(()=>410);
 d.reset(50);d.permissionGranted(350);d.previewReady();
 assert.equal(d.snapshot().permissionWaitMs,300);
 assert.equal(d.snapshot().permissionToPreviewMs,60);
});
test('closing a warming worker clears the start timeout and terminates it once',()=>{
 const runner=new PoseRunner();let closed=0,stopped=0;
 runner.worker={terminate:()=>stopped++};runner.cancelInit=()=>{runner.cancelInit=null;closed++;};
 runner.close();runner.close();
 assert.equal(stopped,1);assert.equal(closed,1);assert.equal(runner.worker,null);
});
test('one HTML transfer includes launch, local language, styles and controls',async()=>{
 const html=await readFile(new URL('../dist/index.html',import.meta.url),'utf8');
 assert(html.indexOf('getUserMedia')>0&&html.indexOf('getUserMedia')<html.indexOf('<style>'));
 assert.doesNotMatch(html,/<script[^>]+ src=|<link rel="stylesheet"|<img id="sampleImage"[^>]+ src=/);
 assert.match(html,/function updateAnalysis\(\)\{/);
 assert.match(html,/frameDeviceLanguages/);
});
