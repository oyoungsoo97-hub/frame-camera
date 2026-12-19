import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {eraseFrameData} from '../dist/clear-local.js';
function setup(version=2){
  const cleared=[],removed=[],request={};
  let closed=false;
  const db={version,objectStoreNames:{contains:k=>true},close(){closed=true},
    transaction(names,mode){
      assert.deepEqual(names,['photos','catalog','previews']);
      assert.equal(mode,'readwrite');
      const tx={objectStore:key=>({clear(){cleared.push(key)}})};
      queueMicrotask(()=>tx.oncomplete());
      return tx;
    }};
  const task=eraseFrameData({open(key){assert.equal(key,'frame-camera');return request;}},{removeItem:key=>removed.push(key)});
  return {cleared,removed,task,request,open(){request.result=db;request.onsuccess();},closed(){return closed;}};
}
test('remove only FRAME records and preferences',async()=>{
 const x=setup();x.open();await x.task;
 assert.deepEqual(x.cleared,['photos','catalog','previews']);
 assert.deepEqual(x.removed,['frame-film','frame-settings','frame-language','frame-language-mode']);
 assert.ok(x.closed());
});
test('blocked deletion never runs later',async()=>{
 const x=setup();x.request.onblocked();await assert.rejects(x.task);x.open();
 assert.ok(x.closed());assert.equal(x.cleared.length+x.removed.length,0);
});
test('refuse to change a newer database',async()=>{
 const x=setup(3);x.open();await assert.rejects(x.task);
 assert.equal(x.cleared.length+x.removed.length,0);
});
test('support, usage and data pages include the public contact in all languages',async()=>{
 const config=JSON.parse(await readFile('store/release-config.json','utf8'));
 for(const name of ['privacy','support','terms']){
  const page=await readFile('dist/'+name+'.html','utf8');
  assert.equal(page.split('mailto:'+config.support_email).length,4);
  for(const lang of ['en','de','ko'])assert.ok(page.includes('<article lang="'+lang+'"'));
  if(name==='privacy')assert.equal(page.split('pattern="FRAME"').length,4);
 }
});
