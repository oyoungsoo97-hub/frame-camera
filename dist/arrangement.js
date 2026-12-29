// Coordinates are fractions of the actual finder. Track props locally between
// detector results, never assume a physical distance, gaze or phone attitude.
import {objectsInFrame,trackPoint} from './scene-plan.js?v=33';
import {clamp} from './coach.js?v=33';
import {chooseSubject,foodEvidence,setEvidence} from './shot-goal.js?v=33';
import {faceOnly} from './framing.js?v=33';
import {distinctRegions,trackShape,uncovered,separateDetail} from './subject-regions.js?v=33';
const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
const props=new Set(['book','clock','potted plant','vase','backpack','teddy bear','sports ball','suitcase']);
const food=o=>o.type==='Food & drink';
const tabletop=o=>food(o)||o.type==='Table item'||props.has(o.label);
const size=o=>o.w*o.h;
const overlap=(a,b)=>Math.max(0,Math.min(a.w,b.w,(a.w+b.w)/2-Math.abs(a.x-b.x)))*
  Math.max(0,Math.min(a.h,b.h,(a.h+b.h)/2-Math.abs(a.y-b.y)))/Math.min(size(a),size(b));
const same=(a,b)=>distance(a,b)<.085||overlap(a,b)>.62;
// A forearm reaching in from the edge is often classified as "person".
// Require the putative face to be in the upper, interior part of the box.
// In particular, a cup under a hand is not evidence of a head.
export function tablePortrait(detections,p,items){
  if(!p?.[0])return false;
  const {x,y}=p[0];
  const onProp=items.some(o=>!o.lost&&Math.abs(o.x-x)<o.w*.42&&Math.abs(o.y-y)<o.h*.45);
  return detections.some(({categories,boundingBox:b,sw,sh})=>{
    const c=categories?.[0];
    if(!b||c?.categoryName!=='person'||c.score<.48||!b.width||!b.height)return false;
    const u=(x*sw-b.originX)/b.width,v=(y*sh-b.originY)/b.height;
    if(u<.09||u>.91||v<0||v>.48)return false;
    if(items.length&&c.score<.62&&
       (y>.55||b.originY<sh*.02||b.originY+b.height>sh*.975))return false;
    // A box covering the entire tabletop provides no localization of a
    // head, even at high confidence. Require a coherent close-up face.
    const full=b.width/sw>.9&&b.height/sh>.87;
    const lower=b.originY>sh*.32&&b.width>sw*.55&&b.originY+b.height>sh*.94;
    if((full||lower)&&items.length){
      return faceOnly(p)&&[9,10].every(i=>(p[i]?.visibility??0)>.75&&p[i].y>y)&&
        Math.abs(p[9].x-p[10].x)>.03&&Math.abs((p[9].x+p[10].x)/2-x)<.09;
    }
    if(c.score>=.74)return true;
    return !onProp&&u>.17&&u<.83&&v<.39&&b.originY/sh<.46;
  });
}
export function tableContext(table,now){
  return !!table&&(now-Math.max(table.propAt,table.surfaceAt)<1350||deskContext(table.deskAt,now));
}
const deskContext=(at,now)=>now-at<2150;
export function preferTable(table,detections,now){
  if(!table?.target||!tableContext(table,now))return false;
  return !detections.some(d=>d.categories?.[0]?.categoryName==='person'&&d.categories[0].score>=.66);
}
export function bounds(items){
  const l=Math.min(...items.map(o=>o.x-o.w/2)),r=Math.max(...items.map(o=>o.x+o.w/2));
  const t=Math.min(...items.map(o=>o.y-o.h/2)),b=Math.max(...items.map(o=>o.y+o.h/2));
  return {x:(l+r)/2,y:(t+b)/2,w:r-l,h:b-t,margin:Math.min(l,t,1-r,1-b)};
}
export function collect(detections,previous=[],now=0){
  const found=[];
  for(const item of objectsInFrame(detections,.30)){
    // A broad low-confidence utensil box can cover both a reaching arm
    // and a dish. Reject it before overlap suppression removes the dish.
    if(['fork','knife','spoon'].includes(item.label)&&item.score<.48&&
       size(item)>.35&&Math.min(item.w,item.h)>.42)continue;
    if(!tabletop(item)||size(item)<.003||size(item)>.86||found.some(o=>same(o,item)))continue;
    const former=previous.find(o=>distance(item,o)<.105&&now-o.seen<1550);
    const hits=(former?.hits??0)+1;
    // Keep weak proposals for corroboration only. Don't turn a low-scoring
    // fork or notebook into a crop recommendation on its own.
    found.push({...item,hits,seen:now,source:'model'});
    if(found.length===6)break;
  }
  return found;
}

// Normalized contrast by patch. Detect lost detail, not the cause of the
// lighting. Do not equate any single light pixel with a reflection.
export function inspectSurface(frame,items){
  if(!frame||!items.length)return null;
  const {w,h,tone}=frame;
  let lit=0,shade=0,n=0,clutter=0,edges=0,total=0;
  for(let y=1;y<h-1;y+=2)for(let x=1;x<w-1;x+=2){
    const i=y*w+x,v=tone[i],u=x/w,t=y/h;
    if(items.some(o=>Math.abs(u-o.x)<o.w/2&&Math.abs(t-o.y)<o.h/2)){
      n++;total+=v;if(v>=249)lit++;if(v<=17)shade++;
    }else if(Math.min(u,1-u,t,1-t)<.1){
      edges++;if(Math.abs(tone[i+1]-tone[i-1])+Math.abs(tone[i+w]-tone[i-w])>65)clutter++;
    }
  }
  if(n<36)return null;
  const glare=lit/n,shadow=shade/n,busy=clutter/(edges||1);
  const warning=glare>.12&&total/n<222?'Change the angle to reduce glare.':
    shadow>.32&&total/n<86?'Move the subject toward softer light.':
    busy>.26?'Clear distractions near the edges.':null;
  return {warning,loss:Math.min(1,glare*3+shadow+Math.max(0,busy-.15))};
}

// The enclosing rectangle protects both ends of a diagonal. A distributed
// table already filling the view needs room, not magnification toward a rim.
export function arrangement(members,table=false){
  if(members.length<2)return null;
  const box=bounds(members),meal=members.some(food);
  const clipped=box.margin<.016||Math.max(box.w,box.h)>.89;
  const crowded=members.some((o,i)=>members.slice(i+1).some(b=>overlap(o,b)>.25));
  const uncertain=members.some(o=>o.label==='region'||o.score<.48||o.lost);
  const wide=table&&(clipped||members.length>=3)||uncertain;
  const x=wide?.5+(box.x-.5)*.4:box.x,y=wide?.5+(box.y-.5)*.4:box.y;
  return {...box,x,y,w:box.w+2*Math.abs(x-box.x),h:box.h+2*Math.abs(y-box.y),
    type:meal?'Table setting':'Objects together',members,meal,clipped,crowded,
    noZoom:uncertain||wide||clipped,region:true,arranged:true,uncertain};
}

function changed(a,b){
  if(!a||!b||a.w!==b.w||a.h!==b.h)return true;
  let diff=0,n=0;
  for(let i=0;i<a.tone.length;i+=23){diff+=Math.abs(a.tone[i]-b.tone[i]);n++;}
  return diff/n>54;
}
export function followProps(items,before,frame,now){
  if(!items.length||changed(before,frame))return [];
  const out=[];
  for(const o of items){
    if(now-o.seen>1600)continue;
    const p=trackShape(before,frame,o)??trackPoint(before,frame,o);
    if(p&&distance(p,o)<.13){
      out.push({...o,x:p.x,y:p.y,source:'track',lost:false});
    }else if(now-o.seen<690)out.push({...o,source:'track',lost:true});
  }
  return out;
}

export function updateTable(last,frame,now,detections){
  const cut=last&&frame!==last.frame&&changed(last.frame,frame);
  if(cut)last=null;
  const old=last?.items??[];
  let items=old,primary=last?.primary,tableAt=last?.tableAt??-Infinity,nearAt=last?.nearAt??-Infinity;
  let surfaceAt=last?.surfaceAt??-Infinity,deskAt=last?.deskAt??-Infinity;
  if(detections){
    const large=detections.some(d=>d.categories?.[0]?.categoryName==='person'&&d.categories[0].score>=.48&&
      d.boundingBox?.height>d.sh*.52&&d.boundingBox.width>d.sw*.38&&d.boundingBox.originY+d.boundingBox.height>d.sh*.94);
    if(large)nearAt=now;
    if(detections.some(d=>d.categories?.[0]?.categoryName==='dining table'&&d.categories[0].score>=.32))surfaceAt=now;
    primary=chooseSubject(primary,objectsInFrame(detections,.30,true),now,now-surfaceAt<1250);
    // A weak box covering almost the whole desk is scene context, not a
    // usable subject centre. Measure separate patches inside the view.
    const flat=o=>o.score<.54&&size(o)>.64&&['book','suitcase','laptop','keyboard','cell phone'].includes(o.label);
    if(objectsInFrame(detections,.25).some(o=>flat(o)||o.label==='scissors'&&size(o)>.018))deskAt=now;
    if(objectsInFrame(detections).some(o=>food(o)&&size(o)>.8))return null;
    if(detections.some(d=>d.categories?.[0]?.categoryName==='dining table'&&d.categories[0].score>=.48))tableAt=now;
    items=collect(detections,old,now).filter(o=>!flat(o));
    // A passing arm or a wide table shot can lower the score of a dish.
    // Keep at most one textured, unnamed proposal with scene evidence.
    const surface=now-surfaceAt<1250;
    if(frame&&(surface&&!items.some(food)||now-nearAt<1100&&items.some(food))&&items.length<5){
      const partial=objectsInFrame(detections,.25).find(o=>food(o)&&o.score<.30&&
        size(o)>.02&&size(o)<.36&&items.every(m=>!same(m,o))&&trackShape(frame,frame,o));
      if(partial)items.push({...partial,label:'region',source:'region',seen:now,hits:0});
    }
    for(const o of old){
      if(o.lost||now-o.seen>1470||items.length>=6||items.some(m=>same(o,m)||distance(o,m)<.11))continue;
      items.push({...o,source:'track'});
    }
  }else if(last&&last.frame!==frame){
    items=followProps(old,last.frame,frame,now);
    if(primary){
      const tracked=items.find(o=>o.label===primary.label&&distance(o,primary)<.13&&o.seen===primary.seen);
      const moved=tracked??followProps([primary],last.frame,frame,now)[0];
      primary=moved?{...primary,x:moved.x,y:moved.y,lost:moved.lost}:null;
    }
    if(!items.length)tableAt=-Infinity;
  }
  const reliable=items.filter(o=>!o.lost&&(o.score>=.48||o.hits>=2&&o.score>=.30));
  // A weak food box can guide the search for contrast only when the
  // detector also sees a tabletop. It is never a confirmed measurement.
  const spread=now-surfaceAt<1250&&items.some(food);
  const supported=spread||items.some(o=>o.score>=.32||o.hits>=2);
  const propAt=supported?now:last?.propAt??-Infinity;
  const cueAt=foodEvidence(items,now-surfaceAt<1250)?now:last?.cueAt??-Infinity;
  // When the label changes (cup/bowl), use the image to protect a second
  // distinct shape. A shape cannot authorize zoom or claim a class name.
  const desk=deskContext(deskAt,now);
  const context=now-propAt<1200||now-nearAt<1100||desk;
  const partial=items.find(o=>o.label==='region'&&!o.lost&&now-o.seen<690);
  if(partial&&(spread||items.some(o=>food(o)&&o.label!=='region'&&!o.lost))&&reliable.length<3)reliable.push(partial);
  if(desk&&frame&&reliable.length<2){
    for(let i=0;i<3;i++){
      const peak=separateDetail(frame,reliable);
      if(!peak||reliable.some(m=>same(peak,m)))break;
      reliable.push(peak);
      if(reliable.length>=2&&reliable.filter(o=>Math.min(o.x,o.y,1-o.x,1-o.y)>.16).length>=2)break;
    }
  }
  // A single weak box is only a possible shape. Require visible texture
  // and a spatially independent neighbour before using it, with no zoom.
  if(context&&frame&&reliable.length<2)for(const item of items){
    if(item.lost||item.score<(spread&&food(item) ? .30 : .32)||size(item)<.026||reliable.includes(item))continue;
    if(!trackShape(frame,frame,item))continue;
    reliable.push({...item,label:'region',source:'region'});
    if(reliable.length===2)break;
  }
  const regions=context&&frame&&reliable.length<2?
    (last?.frame===frame&&last.regions?.length?last.regions:distinctRegions(frame)):[];
  if(regions.length||reliable.length===1&&frame){
    const candidates=regions.filter(o=>o.x>.065&&o.x<.935&&o.y>.095&&o.y<.92);
    candidates.sort((a,b)=>distance(a,{x:.5,y:.5})-distance(b,{x:.5,y:.5}));
    if(!reliable.length&&candidates.length){
      const first=candidates.find(o=>size(o)>.026||last?.regions?.some(m=>distance(o,m)<.105));
      if(first)reliable.push(first);
    }
    if(reliable.length===1){
      const rest=uncovered(frame,reliable);
      if(rest&&!same(rest,reliable[0])&&distance(rest,reliable[0])>.27)candidates.unshift(rest);
      else{
        const detail=separateDetail(frame,reliable);
        if(detail)candidates.unshift(detail);
      }
    }
    for(const o of candidates){
      if(reliable.length>=2)break;
      if(reliable.some(m=>same(o,m)||distance(o,m)<.235))continue;
      const recent=last?.regions?.some(m=>distance(o,m)<.105);
      if(!recent&&size(o)<.032)continue;
      reliable.push(o);
    }
  }
  // When a hand overlaps a prop the strongest detail can be on the hand
  // itself. Retain the distinct rim outside the current centres as well.
  if(now-nearAt<1100&&reliable.length===2&&reliable.every(o=>o.label==='region')){
    const rim=regions.find(o=>size(o)>.012&&Math.min(o.x,o.y,1-o.x,1-o.y)>.12&&
      reliable.every(m=>!same(m,o)&&distance(o,m)>.145)&&
      (reliable.every(m=>m.x>o.x+.10)||reliable.every(m=>m.x<o.x-.10)));
    if(rim)reliable.push(rim);
  }
  const clustered=reliable.length>=2&&['x','y'].some(axis=>
    reliable.every(o=>o[axis]<.42)||reliable.every(o=>o[axis]>.58));
  // Two peaks on one object can leave another item at the periphery
  // unrepresented. Protect a separate contour (including thin stationery)
  // when a large, flat background box was all the model could identify.
  if(desk&&frame&&reliable.length>=2&&reliable.length<4&&reliable.some(o=>o.label==='region')){
    const edge=distinctRegions(frame).find(o=>Math.min(o.x,o.y,1-o.x,1-o.y)>.045&&
      Math.max(o.w,o.h)>.16&&size(o)>.014&&reliable.every(m=>!same(m,o)&&distance(o,m)>.275));
    if(edge)reliable.push(edge);
    // A clip along the rim shouldn't replace the main subject on that
    // side. Look for an independent interior peak opposite the group.
    const inside=reliable.filter(o=>Math.min(o.x,o.y,1-o.x,1-o.y)>.15);
    const axis=inside.length&&['x','y'].find(k=>inside.every(o=>(o[k]-.5)*(inside[0][k]-.5)>0));
    if(reliable.length<4&&axis){
      const detail=separateDetail(frame,reliable,-Math.sign(inside[0][axis]-.5),axis);
      if(detail&&reliable.every(o=>!same(o,detail)))reliable.push(detail);
    }
  }
  // A group concentrated on one side, or two objects on the same axis,
  // may leave a coloured or textured subject outside the recommendation.
  // Search outside the measured boxes. Reject features on the same rim.
  const horizontalSpan=Math.max(...reliable.map(o=>o.x))-Math.min(...reliable.map(o=>o.x));
  if(frame&&reliable.length>=2&&reliable.length<4&&horizontalSpan<.31&&
      (spread||now-nearAt<1300||reliable.some(o=>food(o)&&o.w>.5))){
    // In a vertical stack the strongest detail above it may be a hand
    // or a flower. Prefer an independent, broad contour beside the stack.
    const top=Math.min(...reliable.map(o=>o.y)),bottom=Math.max(...reliable.map(o=>o.y));
    const side=horizontalSpan<.19&&bottom-top>.22&&
      (regions.length?regions:distinctRegions(frame)).find(o=>size(o)>.045&&
        o.y>top-.04&&o.y<bottom+.04&&Math.min(o.x,1-o.x)>.1&&
        reliable.every(m=>!same(m,o)&&Math.abs(o.x-m.x)>.21));
    const other=side||separateDetail(frame,reliable);
    if(other&&reliable.every(m=>!same(m,other)))reliable.push(other);
  }
  if((now-tableAt<1450||reliable.every(food)||clustered)&&reliable.length>=2&&frame){
    let hero=uncovered(frame,reliable);
    // The centroid of a hand and a dish may land in the gap between
    // them. Localize the remaining contrast before expanding the group.
    if(clustered&&now-nearAt<1100&&(!hero||size(hero)>.30)){
      const dish=reliable.find(o=>food(o)&&o.w>.4);
      const side=dish&&Math.abs(dish.x-.5)>.12?-Math.sign(dish.x-.5):0;
      hero=separateDetail(frame,reliable,side)??hero;
    }
    if(!hero&&clustered)hero=separateDetail(frame,reliable);
    if(hero&&reliable.every(o=>!same(o,hero)&&distance(o,hero)>.205))reliable.push(hero);
  }
  const measured=reliable.filter(o=>o.label!=='region'&&!o.lost);
  const confirmed=measured.some(o=>o.score>=.48||o.hits>=2)||measured.length>=2||
    (regions.length||supported||desk)&&context&&reliable.length>=2;
  const target=confirmed?arrangement(reliable,now-tableAt<1450):null;
  const setAt=target&&setEvidence(items,now-surfaceAt<1250)?now:last?.setAt??-Infinity;
  // Re-evaluate the layout as a whole after a cut. Within one shot, losing
  // an item at the edge for a single inference must not pull the aim away.
  const keepSet=target&&(now-setAt<2100||food(primary??{})&&now-cueAt<1200);
  if(keepSet)primary=null;
  if(target){
    target.meal=now-cueAt<1200&&!primary?.confirmed;
    target.type=target.meal?'Table setting':'Objects together';
  }
  const light=target?inspectSurface(frame,reliable)?.warning:null;
  const warningAt=!last||light!==last.light?now:last.warningAt;
  return {items,frame,primary,setAt,tableAt,target,light,warningAt,warning:light&&now-warningAt>=500?light:null,regions,propAt,cueAt,nearAt,surfaceAt,deskAt};
}

export function tableCue(subject,warning){
  if(warning)return warning;
  if(subject.clipped)return subject.meal?'Raise the phone to fit the spread.':'Step back to include the edges.';
  if(subject.crowded)return 'Try a more overhead angle.';
  if(subject.members.length>2)return 'Keep the spacing even from above.';
  const [a,b]=subject.members;
  if(Math.abs(a.y-b.y)<.085&&Math.abs(a.x-b.x)>.23)return 'Try placing one item slightly higher.';
  if(Math.abs(a.x-b.x)<.085&&Math.abs(a.y-b.y)>.23)return 'Offset one item to the side.';
  return 'Keep both items on a diagonal.';
}

// Compare the frozen pixels of each shot against the same pre-burst subject
// templates. Do not persist boxes, pixels, object names or tracking history.
export function compositionQuality(reference,frame){
  if(!reference||!frame||changed(reference.frame,frame))return null;
  const matched=reference.members.map(o=>trackShape(reference.frame,frame,o)??trackPoint(reference.frame,frame,o,true)).filter(Boolean);
  if(!matched.length)return null;
  const box=bounds(matched),surface=inspectSurface(frame,matched);
  const coverage=matched.length/reference.members.length;
  const balance=clamp(1-2*Math.hypot(box.x-.5,box.y-.5));
  const score=clamp(.5*coverage+.18*balance+.20*clamp(box.margin/.07)+.12*(1-(surface?.loss??0)));
  return {score,warning:coverage<1||box.margin<.015?'Check the edges of this shot.':surface?.warning??null};
}
