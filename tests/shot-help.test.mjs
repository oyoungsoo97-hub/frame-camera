import test from 'node:test';
import assert from 'node:assert/strict';
import {aimHelp,passProgress,reviewAdvice} from '../dist/shot-help.js';
import {handoffCue} from '../dist/director.js';
import {translateText} from '../dist/i18n.js';

const trace=(samples,ms=100)=>samples.reduce((last,d,i)=>aimHelp(last,d,i*ms),null);
const away=[24,10,9,10,19];
test('one miss, edge chatter and short crossings do not interrupt aiming',()=>{
  assert.equal(trace(away).offer,false);
  assert.equal(trace([10,9,10,12,16,9,10,9,16,12,10,13,16]).offer,false);
  assert.equal(trace([8,27,9,24,7,23,10,25]).offer,false);
  assert.equal(trace([...away,...Array(14).fill(5),25]).offer,false);
});
test('two confirmed exits offer one optional recovery, cleared on approach or interruption',()=>{
  const help=trace([...away,...away]);
  assert.equal(help.offer,true);
  assert.equal(aimHelp(help,8,1000).offer,false);
  assert.equal(aimHelp(help,21,1600).offer,false);
  assert.equal(aimHelp(help,21,1010,'food').offer,false);
  assert.equal(aimHelp(help,NaN,910),null);
  assert.equal(trace([...away,...away,...Array(26).fill(22)]).offer,false);
  assert.equal(trace([...away,...away,...away,...away]).offer,false);
  assert.equal(trace([...away,...Array(66).fill(20),...away]).offer,false);
});
test('handoff waits for confirmation and withdraws success on mismatch or a missing sample',()=>{
  const yes={aligned:true},no={aligned:false,dx:.2,dy:0};
  const first=passProgress(null,yes,100),placed=passProgress(first,yes,350);
  assert.equal(first.phase,'settling');
  assert.equal(passProgress(first,yes,100).phase,'settling');
  assert.equal(placed.phase,'placed');
  assert.equal(passProgress(placed,yes,1500).phase,'settling');
  assert.equal(passProgress(placed,null,600).phase,'unknown');
  const loss=passProgress(placed,no,600);
  assert.equal(loss.phase,'settling');
  assert.equal(passProgress(loss,no,850).phase,'pan');
  const person={ready:true,kind:'ready',detected:true};
  assert.equal(handoffCue(yes,false,person).instruction,'Looks good. Tap the shutter.');
  assert.equal(handoffCue(no,false,person).ready,false);
  assert.equal(handoffCue(yes,false,{detected:false}).ready,false);
});
const frame=(id,closed=0,faces=2)=>({id,burstId:'A',blob:{},quality:{
  eyes:closed?'closed':'open',faces,open:faces-closed,closed,uncertain:0,sharpness:100
}});
test('a possible blink outranks the pick reason and only a clean same-burst alternative qualifies',()=>{
  const pick={...frame(1,1),pickedAt:20,pickReason:'detail'},good=frame(2);
  const invalid=[frame(3,0,1),{...frame(4),burstId:'B'},{...frame(5),blob:null},
    {...frame(6),marginWarning:'edges'}, {...frame(7),retake:'step back'},
    {...frame(8),quality:{...good.quality,uncertain:1}}];
  assert.equal(reviewAdvice(pick,[pick,...invalid]).alternative,null);
  const group=[pick,...invalid,good],before=structuredClone(group);
  assert.equal(reviewAdvice(pick,group).alternative,good);
  assert.equal(reviewAdvice(pick,[good,frame(9,1,3)]).alternative,null);
  assert.deepEqual(group,before);
});
test('saved alternative survives loading by ID, never assumes missing or deleted frames are clear',()=>{
  const saved={...frame(1),quality:{eyes:'closed'},openAlternativeId:2},other=frame(2);
  assert.equal(reviewAdvice(saved,[other]).alternative,other);
  for(const item of [frame(3),{...other,burstId:'B'},{...other,quality:{eyes:'unknown'}},{...other,retake:'move'}])
    assert.equal(reviewAdvice(saved,[item]).alternative,null);
  assert.equal(reviewAdvice({...saved,openAlternativeId:null},[other]).alternative,null);
  assert.equal(reviewAdvice({...saved,storyId:'series'}),null);
  assert.equal(reviewAdvice({...saved,print:true}),null);
  assert.equal(reviewAdvice(other),null);
  assert.equal(reviewAdvice({...other,marginWarning:'edges',retake:'move'}).note,'move');
});
test('all new steps and actions have German and Korean copy',()=>{
  for(const text of ['Match the background','Place the person','Take the photo','Keep the phone still.',
    'Someone may have blinked.','See a shot with eyes open','Keep this photo and retake',
    'Hand the phone to a friend','Tap your subject to keep tracking it.','Use the current view instead',
    'Save position','Choose where you’ll stand. Your friend will see the view to match.',
    'Choose the view. They match it and take the photo.','Move the marker. Your original view stays in place.',
    'Follow the arrow. When the shot looks right, tap the shutter.',
    'Checking the background against the locked view.','Or keep following the dot. You can shoot at any time.']){
    for(const lang of ['ko','de'])assert.notEqual(translateText(text,lang),text,text+' '+lang);
  }
});
