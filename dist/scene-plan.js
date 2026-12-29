// Display coordinates throughout: already cropped to the finder and mirrored.
// No category, subject position or horizon is treated as a distance measurement.
import {clamp} from './coach.js?v=34';
export const looks=['auto','classic','cinematic','travel','minimal','editorial'];
export const lookNames=['Auto','Classic','Cinematic','Travel','Minimal','Editorial'];
export const lookReasons={
  classic:'Center the subject for a balanced frame.',
  cinematic:'Leave open space on one side and keep the horizon on a third.',
  travel:'Keep more of the surroundings in the shot.',
  minimal:'Crop peripheral detail without cutting into the subject.',
  editorial:'Place the subject off center for an asymmetric frame.'
};
const types={
  'Table item':['cell phone','laptop','keyboard','mouse','remote','scissors','fork','knife','spoon','handbag'],
  'Boat':['boat'], 'Vehicle':['car','bus','train','truck','motorcycle','bicycle','airplane'],
  'Animal':['bird','dog','cat','horse','sheep','cow','elephant','bear','zebra','giraffe'],
  'Food & drink':['cup','bowl','bottle','wine glass','pizza','apple','banana','orange','broccoli','carrot','sandwich','hot dog','donut','cake'],
  'Object':['vase','backpack','bench','potted plant','sports ball','umbrella','suitcase','surfboard','skateboard','clock','book','chair','kite','teddy bear']
};
export function objectsInFrame(detections,minimum=.48,includeScreens=false){
  const found=[];
  for(const d of detections??[]){
    const c=d.categories?.[0],b=d.boundingBox;
    const type=includeScreens&&c?.categoryName==='tv'?'Object':Object.keys(types).find(k=>types[k].includes(c?.categoryName));
    if(!b||!type||!(c.score>=minimum)||!(d.sw>0&&d.sh>0))continue;
    const x=clamp(b.originX/d.sw),y=clamp(b.originY/d.sh);
    const w=clamp((b.originX+b.width)/d.sw)-x,h=clamp((b.originY+b.height)/d.sh)-y;
    if(!(w>.026&&h>.026))continue;
    found.push({type,label:c.categoryName,score:c.score,x:x+w/2,y:y+h/2,w,h,weight:c.score*Math.sqrt(w*h)});
  }
  return found.sort((a,b)=>b.weight-a.weight);
}
// A single small person can be recognizable as a box long before joints
// can be trusted. Offer composition only, never pose, distance or auto shot.
export function distantSubject(detections){
  const people=detections.filter(d=>d.categories?.[0]?.categoryName==='person'&&d.categories[0].score>=.48);
  if(people.length!==1)return null;
  const {boundingBox:b,sw,sh}=people[0];
  if(!b||!(sw>0&&sh>0))return null;
  const w=b.width/sw,h=b.height/sh,x=b.originX/sw+w/2,y=b.originY/sh+h/2;
  if(h<.065||h>.32||w<.017||w>h||x<.14||x>.86||y<.16||y>.81)return null;
  return {x,y,w,h,type:'Distant person'};
}

// Keep a group in one frame. A passerby must not take over just because
// the single-person pose detector returned their shoulders for one frame.
export function groupSubject(detections){
  const boxes=[];
  for(const {categories,boundingBox:b,sw,sh} of detections){
    const c=categories?.[0];
    if(!b||!(sw>0&&sh>0)||c?.categoryName!=='person'||!(c.score>=.48))continue;
    const w=b.width/sw,h=b.height/sh,x=b.originX/sw+w/2,y=b.originY/sh+h/2;
    if(!(w>.016&&h>.065&&w<h&&x>.02&&x<.98&&y>.06&&y<.94))continue;
    if(boxes.some(o=>Math.abs(o.x-x)<.4*Math.min(o.w,w)&&Math.abs(o.y-y)<.3*Math.min(o.h,h)))continue;
    boxes.push({x,y,w,h});
  }
  if(boxes.length<2)return null;
  const heights=boxes.map(b=>b.h).sort((a,b)=>b-a);
  if(heights[0]>.56&&heights[0]>heights[1]*1.8)return null;
  const left=Math.min(...boxes.map(b=>b.x-b.w/2)),right=Math.max(...boxes.map(b=>b.x+b.w/2));
  const top=Math.min(...boxes.map(b=>b.y-b.h/2)),bottom=Math.max(...boxes.map(b=>b.y+b.h/2));
  // Keep the outside walkers in view. A median jumps as people cross or
  // disappear behind one another, even when the group bounds barely move.
  return {x:clamp((left+right)/2,.12,.88),y:(top+bottom)/2,top,bottom,
    w:Math.max(.86,right-left),h:Math.max(.86,heights[0]),type:'Group',region:true};
}

// Look for a single skyline protrusion or widening arch against a simple sky.
// This is geometry, not landmark identification. All dimensions are fractions
// of the preview, and no location, address or EXIF is needed.
function structure(tone,w,h,night){
  if(w<48||h<60)return null;
  if(night){
    // Concentrated highlights in both halves can be a reflection. Preserve
    // both clusters, even if the brightest specular pixels are at an edge.
    const counts=new Uint16Array(w),upper=new Uint16Array(w),lower=new Uint16Array(w);
    for(let i=0;i<tone.length;i++)if(tone[i]>148){
      const x=i%w,y=i/w;counts[x]++;
      if(y<h*.42)upper[x]++;if(y>h*.64)lower[x]++;
    }
    let peak=0,cx=0;
    for(let x=3;x<w-3;x++){
      let total=0,a=0,b=0;
      for(let j=x-3;j<=x+3;j++){total+=counts[j];a+=upper[j];b+=lower[j];}
      if(Math.min(a,b)>h*.18&&total>peak){peak=total;cx=x;}
    }
    if(peak<h*.75)return null;
    let top=h,bottom=0;
    for(let y=0;y<h;y++){
      let n=0;for(let x=cx-3;x<=cx+3;x++)if(tone[y*w+x]>128)n++;
      if(n>=2){top=Math.min(top,y);bottom=y;}
    }
    if(bottom-top<h*.35)return null;
    return {type:'Night lights',x:cx/w,y:(top+bottom)/2/h,w:.32,h:Math.min(1,(bottom-top+2)/h)};
  }
  let best=0,tower=null,first=null,widest=0,axis=0,end=0;
  const cols=new Int16Array(w),start=new Int16Array(w);
  for(let y=0;y<h*.52;y++){
    let left=w,right=0,n=0;
    for(let x=4;x<w-4;x++){
      const i=y*w+x,v=tone[i],a=tone[i-4]-v,b=tone[i+4]-v;
      if(Math.abs(a)>22){n++;left=Math.min(left,x);right=x;}
      if(Math.min(a,b)>8){
        if(!cols[x])start[x]=y;
        cols[x]++;
        if(start[x]<h*.23&&cols[x]>best&&x>w*.08&&x<w*.92){
          best=cols[x];tower={x,top:start[x],base:y};
        }
      }else cols[x]=0;
    }
    if(n>w*.04&&first===null)first={y,width:right-left,x:(right+left)/2};
    if(first&&y-first.y<h*.28&&n>w*.09&&right-left>widest){
      widest=right-left;axis=(right+left)/2;end=y;
    }
  }
  if(best>h*.085){
    const {x,top,base}=tower;
    let bottom=base,gap=0;
    for(let y=base+1;y<h*.94;y++){
      const k=y*w+x;
      const hit=[3,6,9].some(r=>x>r&&x+r<w&&Math.min(tone[k-r],tone[k+r])-tone[k]>12);
      if(hit){bottom=y;gap=0;}else if(++gap>h*.03)break;
    }
    // A tall shaft or spire needs headroom, including a fine antenna.
    const high=Math.max(0,top/h-.045),low=Math.min(1,bottom/h+.045);
    return {type:'Vertical landmark',x:x/w,y:(high+low)/2,w:.14,h:low-high};
  }
  if(first&&first.y>h*.052&&first.y<h*.35&&first.width<w*.42&&widest>w*.62&&
      end-first.y>h*.09&&Math.abs(first.x-axis)<w*.19){
    const height=Math.min(.85,widest/h*1.12);
    return {type:'Wide landmark',x:axis/w,y:Math.min(1-height/2,first.y/h+height/2),
      w:Math.min(1,widest/w*1.13),h:height};
  }
  return null;
}

// The strongest pixel is often a window, letter or specular reflection.
// Integrate colour, brightness and texture over neighbourhoods instead.
// This provides an anchor even without WebGL or a named object, but does
// not assign a physical size, landmark identity or object-specific zoom.
function visualRegion(tone,data,w,h,night){
  if(w<48||h<60)return null;
  const cols=15,rows=20,n=cols*rows;
  const cells=new Float32Array(n*4),samples=new Uint16Array(n);
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
    const i=y*w+x,j=Math.floor(y*rows/h)*cols+Math.floor(x*cols/w);
    samples[j]++;
    cells[4*j]+=tone[i];
    cells[4*j+1]+=data[4*i]-data[4*i+1];
    cells[4*j+2]+=data[4*i+2]-data[4*i+1];
    if(x&&y)cells[4*j+3]+=Math.min(55,Math.abs(tone[i]-tone[i-1])+Math.abs(tone[i]-tone[i-w]));
  }
  for(let i=0;i<cells.length;i++)cells[i]/=samples[i>>2];
  // Dense rows of tiny glyphs can have strong texture but no coherent
  // broad subject. Require contrast between whole cells too.
  let low=255,high=0,colour=0;
  for(let i=0;i<cells.length;i+=4){
    low=Math.min(low,cells[i]);high=Math.max(high,cells[i]);
    colour=Math.max(colour,Math.abs(cells[i+1]-cells[1])+Math.abs(cells[i+2]-cells[2]));
  }
  if(high-low<32&&colour<34)return null;
  const weights=new Float32Array(n);
  let peak=0,active=0,lit=0;
  for(let y=1;y<rows-1;y++)for(let x=1;x<cols-1;x++){
    const i=y*cols+x;
    let score=0;
    for(let k=0;k<4;k++){
      const j=4*i+k;
      const surround=(cells[j-4]+cells[j+4]+cells[j-cols*4]+cells[j+cols*4])/4;
      score+=Math.abs(cells[j]-surround)*[1,.52,.52,1.3][k];
    }
    if(cells[i*4]>52)lit++;
    // Give broad, well-supported features priority over points near an edge.
    const value=Math.min(75,score)*(1-.7*Math.hypot((x+.5)/cols-.5,(y+.5)/rows-.5));
    weights[i]=value;peak=Math.max(peak,value);
    if(value>7)active++;
  }
  // Dark rooms often have a well-defined doorway or cabinet without any
  // bright specular points. Require distributed contrast and lit cells.
  const dimEdges=night&&high-low>=48&&lit>=12;
  if(peak<(dimEdges?12:17)||active<10||night&&lit<4)return null;
  let mass=0,mx=0,my=0;
  for(let i=0;i<n;i++){
    const a=Math.max(0,weights[i]-.16*peak)**2;
    mx+=a*(i%cols+.5);my+=a*(Math.floor(i/cols)+.5);mass+=a;
  }
  return {type:night?'Night lights':'Scenery',x:mx/mass/cols,y:my/mass/rows,w:.86,h:.86,region:true};
}

// Contrast of a small region against its surround, with a penalty for a long
// uninterrupted edge. This fallback does not claim to recognize a landmark.
export function features(image,horizon,live=false){
  const {data,width:w,height:h}=image;
  const tone=new Uint8Array(w*h);
  let vertical=0,horizontal=0,sky=0,warm=0,dark=0,upperEdges=0;
  let best=0,point=null;
  for(let i=0;i<tone.length;i++){
    const r=data[4*i],g=data[4*i+1],b=data[4*i+2];
    const l=tone[i]=(r*2+g*5+b)>>3;
    if(l<62)dark++;
    if(i<tone.length*.45){
      if(b-r>18&&b>115)sky++;
      if(r-b>47&&r>160)warm++;
    }
    if(i<tone.length*.16&&i%w&&Math.abs(l-tone[i-1])>15)upperEdges++;
    if(i>w && i%w){
      if(Math.abs(l-tone[i-1])>32)vertical++;
      if(Math.abs(l-tone[i-w])>32)horizontal++;
    }
  }
  // Multiple patch sizes keep both a small boat and a larger building
  // detectable. Require opposing boundaries on both axes to reject long lines.
  for(const scale of [.06,.105,.15]){
    const r=Math.max(3,Math.round(Math.min(w,h)*scale)),step=Math.max(2,Math.floor(r/4));
    for(let y=r;y<h-r;y+=step)for(let x=r;x<w-r;x+=step){
      const i=y*w+x;
      const diff=j=>Math.abs(tone[i]-tone[i+j])+.23*Math.abs(data[i*4]-data[(i+j)*4])+.23*Math.abs(data[i*4+2]-data[(i+j)*4+2]);
      const a=Math.min(diff(-r),diff(r)),b=Math.min(diff(-w*r),diff(w*r));
      const score=(Math.min(a,b)+Math.min(90,Math.max(a,b))*.18)*(1-.36*Math.hypot(x/w-.5,y/h-.5));
      if(score>best){best=score;point={x:x/w,y:y/h,w:2*r/w,h:2*r/h,type:'Detail'};}
    }
  }
  // The maximum contrast can occur just inside the leading edge. Refine
  // around the connected row/column so a broad silhouette has a stable center.
  if(best>69&&point){
    const x=Math.round(point.x*w),y=Math.round(point.y*h),v=tone[y*w+x];
    const walk=(dx,dy)=>{
      let k=0;
      while(k<Math.ceil(Math.min(w,h)*.15)){
        const u=x+(k+1)*dx,t=y+(k+1)*dy;
        if(u<0||t<0||u>=w||t>=h||Math.abs(tone[t*w+u]-v)>28)break;
        k++;
      }
      return k;
    };
    const l=walk(-1,0),r=walk(1,0),a=walk(0,-1),b=walk(0,1);
    // Measure the real patch BEFORE inflating its bounds for crop safety.
    // A letter, cursor or pinpoint reflection isn't a subject to chase.
    if(live&&Math.min(l+r+1,a+b+1)<Math.max(4,Math.min(w,h)*.035))best=0;
    point.x+=(r-l)/(2*w);point.y+=(b-a)/(2*h);
    point.w=Math.max(.12,(r+l+1)/w);point.h=Math.max(.10,(a+b+1)/h);
  }
  const n=tone.length;
  const building=structure(tone,w,h,dark>n*.65);
  // The tower/arch heuristic assumes a simple sky. Rows of text, branches
  // and repeating window frames can also contain long vertical strokes.
  const clearSky=upperEdges<n*.16*.038;
  // Keep the frame-wide measurement as a separate fallback. A strong
  // edge entering the frame can briefly compete with it as a horizon.
  const context=live?visualRegion(tone,data,w,h,dark>n*.65):null;
  if(building&&(!live||clearSky||building.type==='Night lights'))
    return {kind:building.type==='Night lights'?building.type:'Architecture',point:building,context,tone,w,h};
  const kind=dark>n*.65?'Low light':warm>n*.06?'Warm sky':vertical>horizontal*1.35&&vertical>n*.037?'Architecture':
    horizon?'Horizon':sky>n*.055?'Open sky':'Scenery';
  if(live&&(dark>n*.65||!horizon&&(best<=69||point.w*point.h<.019))){
    if(context)return {kind:context.type==='Night lights'?context.type:kind,point:context,context,tone,w,h};
  }
  return {kind,point:best>69?point:null,context,tone,w,h};
}

// A small patch on a screen can be a single letter. Prefer a unique match
// of the surrounding pattern for a hand-picked point under slight motion.
// Normalize brightness so a change in exposure isn't mistaken for a pan.
function nearbyPattern(a,b,w,h,cx,cy,p,wide=false,pan=false,reacquire=false){
  const radius=Math.min(wide?48:19,cx-2,cy-2,w-3-cx,h-3-cy);
  if(radius<9)return null;
  // A broad composition needs the movement of the background, including in
  // a dim room where a two-pixel high-pass filter loses almost all contrast.
  const gap=pan?4:2,cap=pan?24:18,minEnergy=pan?2:8;
  const reach=pan?Math.min(reacquire?26:16,Math.floor(Math.min(w,h)*(reacquire?.18:.1))):Math.min(12,Math.ceil(Math.min(w,h)*.07));
  // Bound local contrast. A single moving specular edge must not
  // overpower a whole neighbourhood of fine texture.
  const texture=g=>{
    const out=new Int8Array(g.length);
    for(let i=gap*w;i<g.length-gap*w;i++){
      const delta=g[i]-(g[i-gap]+g[i+gap]+g[i-gap*w]+g[i+gap*w])/4;
      out[i]=Math.max(-cap,Math.min(cap,delta));
    }
    return out;
  };
  a=texture(a);b=texture(b);
  const center=cy*w+cx,indices=[];
  let sum=0,square=0;
  const step=wide?4:2;
  const rx=pan?cx-reach-gap-1:radius,ry=pan?cy-reach-gap-1:radius;
  for(let j=-ry;j<=ry;j+=step)for(let k=-rx;k<=rx;k+=step){
    const i=center+j*w+k;
    indices.push(i);sum+=a[i];square+=a[i]*a[i];
  }
  const n=indices.length,va=square-sum*sum/n;
  if(va<minEnergy*n)return null;
  let best=-1,bx=0,by=0;
  const scores=[];
  for(let y=-reach;y<=reach;y++)for(let x=-reach;x<=reach;x++){
    if(cx+x<rx+gap||cx+x+rx>=w-gap||cy+y<ry+gap||cy+y+ry>=h-gap)continue;
    const offset=y*w+x;
    let total=0,sq=0,product=0;
    for(let k=0;k<n;k++){
      const i=indices[k],v=b[i+offset];
      total+=v;sq+=v*v;product+=a[i]*v;
    }
    const vb=sq-total*total/n;
    if(vb<minEnergy*n)continue;
    const score=(product-sum*total/n)/Math.sqrt(va*vb);
    if(score>best){best=score;bx=x;by=y;}
    if(score>.36)scores.push({x,y,score});
  }
  // A peak on the boundary may be part of a larger move. Let the wider
  // search below resolve it instead of clipping the apparent displacement.
  if(Math.max(Math.abs(bx),Math.abs(by))===reach||best<.44||
     scores.some(s=>s.score>best-.085&&Math.abs(s.x-bx)+Math.abs(s.y-by)>4))return null;
  return {...p,x:p.x+bx/w,y:p.y+by/h};
}

// Keep a chosen position in the scene attached to the same image content.
// The brightest or busiest area can change even during a very small pan.
export function trackScenery(start,live,p,reacquire=false){
  const {w,h,tone}=start;
  if(w!==live.w||h!==live.h||Math.min(w,h)<60)return null;
  return nearbyPattern(tone,live.tone,w,h,Math.floor(w/2),Math.floor(h/2),p,true,true,reacquire);
}

// Track an explicit selection by local texture. Ambiguous or lost matches
// expire instead of continuing to draw an old reticle over a new subject.
export function trackPoint(start,live,p,pattern=false){
  if(!start||start===live)return p;
  const {tone:a,w,h}=start,b=live.tone;
  if(w!==live.w||h!==live.h)return null;
  const cx=Math.round(p.x*w),cy=Math.round(p.y*h),r=6;
  if(cx<r||cy<r||cx+r>=w||cy+r>=h)return null;
  if(pattern&&(p.region||['Vertical landmark','Wide landmark','Night lights'].includes(p.type))){
    // Measure the motion of the scene around a landmark. A featureless
    // tower shaft by itself is ambiguous along the vertical axis.
    const wide=nearbyPattern(a,b,w,h,Math.floor(w/2),Math.floor(h/2),p,true);
    if(wide)return wide;
  }
  if(p.pinned||pattern){
    const near=nearbyPattern(a,b,w,h,cx,cy,p);
    if(near)return near;
  }
  let best=Infinity,other=Infinity,bx=0,by=0,lo=255,hi=0;
  const scores=[];
  for(let dy=-r;dy<=r;dy+=2)for(let dx=-r;dx<=r;dx+=2){
    const v=a[cx+dx+(cy+dy)*w];lo=Math.min(lo,v);hi=Math.max(hi,v);
  }
  if(hi-lo<18){
    // Widen the template once when the selected point is inside a flat object.
    if(!p.w||p.w>1)return null;
    const spread=Math.min(23,Math.max(9,Math.ceil(Math.min(w,h)*.13)));
    let anchor,contrast=18;
    for(let j=-spread;j<=spread;j+=2)for(let k=-spread;k<=spread;k+=2){
      const x=cx+k,y=cy+j;if(x<r||y<r||x+r>=w||y+r>=h)continue;
      const v=Math.abs(a[y*w+x+1]-a[y*w+x-1])+Math.abs(a[(y+1)*w+x]-a[(y-1)*w+x]);
      if(v>contrast){contrast=v;anchor={x:x/w,y:y/h};}
    }
    const match=anchor&&trackPoint(start,live,anchor);
    if(!match)return null;
    const x=p.x+match.x-anchor.x,y=p.y+match.y-anchor.y;
    return x>0&&x<1&&y>0&&y<1?{...p,x,y}:null;
  }
  for(let y=Math.max(r,cy-24);y<=Math.min(h-r-1,cy+24);y++){
    for(let x=Math.max(r,cx-24);x<=Math.min(w-r-1,cx+24);x++){
      let total=0;
      for(let j=-r;j<=r;j+=2)for(let k=-r;k<=r;k+=2)total+=Math.abs(a[(cy+j)*w+cx+k]-b[(y+j)*w+x+k]);
      const value=total/49;
      if(value<best){best=value;bx=x;by=y;}
      scores.push(value,x,y);
    }
  }
  for(let i=0;i<scores.length;i+=3)if(Math.abs(scores[i+1]-bx)+Math.abs(scores[i+2]-by)>5)other=Math.min(other,scores[i]);
  if(best>25||other<best+2)return null;
  return {...p,x:bx/w,y:by/h};
}
export function selectedSubject(objects,tap){
  const box=objects.find(o=>Math.abs(o.x-tap.x)<=o.w/2+.015&&Math.abs(o.y-tap.y)<=o.h/2+.015);
  return {...(box||{...tap,w:.16,h:.16,type:'Selected point'}),pinned:true};
}
export function backgroundSide(point,person){
  // Keep the selected background feature visible beside the person. Do
  // not override pose safety, explicit distance calibration or a close-up.
  if(!point||!person?.[0]||Math.abs(person[0].x-point.x)<.09)return null;
  return point.x<person[0].x?2/3:1/3;
}
export function suggestedZoom(request,current,shortEdge,range,base=1){
  const desired=Math.floor(Math.min(4,request*current)*10+.0001)/10;
  const cap=shortEdge<720?1:Math.min(2.2,shortEdge/720);
  // A camera capability is not proof of optical zoom. Only rely on what
  // the track can apply, and require a readback after the change.
  const ceiling=range?Math.min(desired,range.max/base):0;
  const hardware=range?(range.min+Math.floor((ceiling*base-range.min)/range.step+1e-5)*range.step)/base:0;
  const digital=Math.floor(Math.min(desired,current*cap)*10+1e-5)/10;
  const zoom=Math.max(hardware>=1?hardware:0,digital>=1?digital:0,current);
  return {zoom:+zoom.toFixed(4),camera:hardware>=zoom-.001,limited:zoom<desired-.01};
}
export function planScene({scene,profile,point,look='auto',current=1,shortEdge,range=null,base=1,still=false,lock=null}){
  const line=point?.arranged?null:scene?.horizon;
  const night=profile==='Night lights'&&scene?.brightness<48;
  if(!scene||(!point&&!line)||(scene.lightIssue&&!night))return null;
  const anchor=point??{x:.5,y:line.y,w:0,h:0};
  const named=point&&point.type!=='Detail';
  const style=lock?.style??(look==='auto'?(!point?'travel':night||point.region||point.type==='Distant person'?'classic':profile==='Architecture'?'travel':line?'cinematic':named?'minimal':'classic'):look);
  const size=Math.max(anchor.w,anchor.h);
  const target={classic:.48,cinematic:.43,travel:.30,minimal:.68,editorial:.54}[style];
  const protectedShape=point&&['Vertical landmark','Wide landmark','Night lights'].includes(point.type);
  const desired=!point?1:point.arranged?Math.min(1.6,.68/size):protectedShape?Math.min(style==='travel'?1.4:2.2,.83/size):Math.min(style==='travel'?1.4:named?2.2:1.5,target/Math.max(.15,size));
  const preserveLine=line&&point&&['travel','cinematic','editorial'].includes(style);
  const limit=preserveLine ? .82/(Math.abs(anchor.y-line.y)+anchor.h/2):Infinity;
  // A tilt or crossing the midpoint must not change the composition. New
  // subject bounds and device resolution can still reduce an unsafe crop.
  const goal=point?.noZoom?1:lock?Math.min(lock.factor,point?.h>0 ? .87/point.h:Infinity,point?.w>0 ? .87/point.w:Infinity):desired;
  const proposal=suggestedZoom(Math.max(1,Math.min(goal,limit)),current,shortEdge,range,base);
  const factor=proposal.zoom/current,span=1/factor;
  const side=lock?.side??(anchor.x<.5?1/3:2/3);
  const tx=!point||style==='classic'||style==='minimal' ? .5 : style==='editorial' ? (side<.5 ? .28 : .72) : side;
  const third=lock?.third??(line?(point&&Math.abs(line.y-anchor.y)>.055?(anchor.y>line.y?1/3:2/3):(line.y<.5?1/3:2/3)):null);
  let cx=anchor.x+(.5-tx)*span,cy=anchor.y;
  if(line&&style!=='minimal'&&style!=='classic')cy=line.y+(.5-third)*span;
  if(point?.type==='Vertical landmark'&&style==='travel')cy=anchor.y+span*.18;
  // Leave context above distant walkers and keep a little room below shoes.
  // Choose this once, then retain it through the approach.
  const groupY=point?.type==='Group'&&look==='auto'&&Number.isFinite(point.bottom)?
    lock?.groupY??(anchor.y>.64?Math.min(.63,.91-(point.bottom-point.top)/2):.5):null;
  // Constrain the crop by the subject's bounds first. For live panning a
  // target may lie beyond the preview. Never invent pixels for a saved crop.
  if(point){
    const safe=(v,a,s)=>{const slack=Math.max(0,span*.435-s/2);return clamp(v,a-slack,a+slack);};
    cx=safe(cx,anchor.x,anchor.w);cy=safe(cy,anchor.y,anchor.h);
    if(groupY!==null)cy=anchor.y-clamp(groupY,.5,Math.max(.5,.935-(point.bottom-point.top)/2))+.5;
  }
  const clip=v=>clamp(v,span/2,1-span/2);
  if(still){cx=clip(cx);cy=clip(cy);}
  const dx=cx-.5,dy=cy-.5;
  const aligned=Math.max(Math.abs(dx),Math.abs(dy))<.036*span;
  return {...proposal,style,point,side,third,groupY,factor,span,cx,cy,dx,dy,aligned,
    box:{x:clip(cx)-span/2,y:clip(cy)-span/2,width:span,height:span}};
}

export function pixelsInBox(crop,box){
  return {x:crop.x+crop.width*box.x,y:crop.y+crop.height*box.y,width:crop.width*box.width,height:crop.height*box.height};
}
export function landscapeCue(plan,base,mirror=false){
  if(!plan)return base;
  const {dx,dy,aligned,style,factor}=plan;
  const x=mirror?-dx:dx;
  const [arrow,instruction]=aligned?['✓',factor>1.01?'Aligned. Tap the suggested zoom.':'Framing looks good. Tap the shutter.']:
    Math.abs(dx)>Math.abs(dy)?(x>0?['→','Pan right a little.']:['←','Pan left a little.']):
    dy>0?['↓','Tilt down a little.']:['↑','Tilt up a little.'];
  return {...base,ready:false,kind:'scene',arrow,instruction,detail:lookReasons[style]};
}

// Browser canvas downsampling differs for thin antennae. Average a 2×2
// neighborhood before extracting structure, without resampling the saved image.
export function halfSample({data,width,height}){
  const w=Math.floor(width/2),h=Math.floor(height/2);
  if(w<40||h<40)return {data,width,height};
  const pixels=new Uint8ClampedArray(w*h*4),stride=width*4;
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
    const i=2*y*stride+8*x,j=4*(y*w+x);
    for(let k=0;k<3;k++)pixels[j+k]=(data[i+k]+data[i+k+4]+data[i+k+stride]+data[i+k+stride+4]+2)>>2;
    pixels[j+3]=255;
  }
  return {data:pixels,width:w,height:h};
}

// A tiny incidental pose cannot direct a portrait over the whole scene.
// MediaPipe can report high visibility for upside-down reflected people.
export function incidentalPose(p){
  if(!p?.[0]||!p[11]||!p[12])return false;
  const span=Math.abs(p[11].x-p[12].x);
  const rise=(p[11].y+p[12].y)/2-p[0].y;
  const eyes=Math.abs(p[2]?.x-p[5]?.x);
  return eyes<.016&&span<.085&&rise<.043;
}
// An isolated prediction on the lower half of a large prop is often a
// forearm. Independent face evidence and well-localized people take priority.
export function propConflict(detections,p){
  const head=p?.[0];
  if(!head||head.y<.40)return false;
  let conflict=false;
  for(const {categories,boundingBox:b,sw,sh} of detections){
    const c=categories?.[0];
    if(!b||!c||!(sw>0&&sh>0)||c.score<.44)continue;
    const w=b.width/sw,h=b.height/sh,top=b.originY/sh;
    if(c.categoryName==='person'){
      const lowerCorner=top>.32&&w>.55&&(b.originX/sw<.02||(b.originX+b.width)/sw>.98);
      const partial=(w>.65&&top>.15||lowerCorner)&&top+h>.935&&c.score<.76;
      if(partial)conflict=true;
      else if(c.score>=.56&&head.y>=top&&head.y<top+.51*h&&
        Math.abs(head.x-(b.originX+b.width/2)/sw)<.48*w)return false;
    }else if((types.Animal.includes(c.categoryName)||types.Vehicle.includes(c.categoryName)||
      ['cell phone','remote','book','laptop','keyboard'].includes(c.categoryName))&&
      w*h>.24&&head.y>top&&head.y<top+h&&Math.abs(head.x-(b.originX+b.width/2)/sw)<.5*w)conflict=true;
  }
  return conflict;
}
export function sceneConflict(feature,p){
  if(feature?.point?.type==='Wide landmark'&&p?.[0]&&p[11]&&p[12]){
    // The hub and spokes of an arch can be returned as a head and shoulders.
    // Accept a matching person box from the independent object detector.
    const {x,y,h}=feature.point;
    return Math.abs(x-p[0].x)<.13&&Math.abs(y-p[0].y)<h*.23&&
      Math.abs((p[11].x+p[12].x)/2-x)<.13;
  }
  if(feature?.kind!=='Night lights'||!feature.point||!p?.[0]||!p[11]||!p[12])return false;
  const x=p[0].x,y=p[0].y;
  const span=Math.abs(p[11].x-p[12].x);
  // Only ignore small incidental poses coincident with reflected highlights.
  return Math.abs(x-feature.point.x)<.11&&y>.60&&span<.12&&Math.abs((p[11].y+p[12].y)/2-y)<.09;
}

export function matchingPerson(detections,p){
  if(!p?.[0])return false;
  return (detections??[]).some(({categories,boundingBox:b,sw,sh})=>{
    if(!b||!(sw>0&&sh>0)||categories?.[0]?.categoryName!=='person'||categories[0].score<.48)return false;
    const x=p[0].x*sw,y=p[0].y*sh;
    return x>=b.originX&&x<=b.originX+b.width&&y>=b.originY&&y<=b.originY+b.height*.55;
  });
}
