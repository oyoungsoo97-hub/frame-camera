// Unnamed visual support only. Find separate connected light or dark shapes
// near detected props on the small luma image. Never infer identity from these.
export function distinctRegions({tone,w,h}){
  if(w<48||h<48)return [];
  const n=w*h,hist=new Uint32Array(256);
  for(const v of tone)hist[v]++;
  function quantile(f){
    let left=f*n;
    for(let i=0;i<256;i++)if((left-=hist[i])<=0)return i;
  }
  const dark=quantile(.09),light=quantile(.91),mid=quantile(.5);
  if(light-dark<24)return [];
  // Thin pen, cable and rim outlines can be much smaller than the dominant
  // surface. A separate connected-edge pass detects those structures.
  const strokes=new Uint8Array(n);
  for(let y=2;y<h-2;y++)for(let x=2;x<w-2;x++){
    const i=y*w+x;
    if(Math.abs(tone[i+1]-tone[i-1])+Math.abs(tone[i+w]-tone[i-w])<47)continue;
    for(let k=i-w;k<=i+w;k+=w)strokes[k-1]=strokes[k]=strokes[k+1]=1;
  }
  const seen=new Uint8Array(n),queue=new Int32Array(n),out=[];
  for(const sign of [-1,1,0]){
    const cut=sign>0?(mid+light)/2:(mid+dark)/2;
    if(sign&&Math.abs(cut-mid)<13)continue;
    seen.fill(0);
    for(let start=0;start<n;start++){
      if(seen[start]||(sign?sign*(tone[start]-cut)<0:!strokes[start]))continue;
      let l=w,r=0,t=h,b=0,sum=0;
      seen[start]=1;queue[0]=start;let count=1;
      for(let pos=0;pos<count;pos++){
        const i=queue[pos],x=i%w,y=Math.floor(i/w);
        l=Math.min(l,x);r=Math.max(r,x);t=Math.min(t,y);b=Math.max(b,y);
        sum+=tone[i];
        for(let k=0;k<4;k++){
          const j=i+(k===0?-w:k===1?w:k===2?-1:1);
          if(j<0||j>=n||seen[j]||(k===2&&!x)||(k===3&&x===w-1)||(sign?sign*(tone[j]-cut)<0:!strokes[j]))continue;
          queue[count++]=j;seen[j]=1;
        }
      }
      const dx=r-l+1,dy=b-t+1,compact=count/(dx*dy);
      if(count<n*.006||count>n*.25||dx<w*.07||dy<h*.045||compact<(sign?.36:.20)||dx>w*.82||dy>h*.82||
         Math.max(dx/dy,dy/dx)>8||Number(l===0)+Number(t===0)+Number(b===h-1)+Number(r===w-1)>1)continue;
      const contrast=sign?Math.abs(sum/count-mid):62;
      if(contrast<31)continue;
      out.push({x:(l+r+1)/2/w,y:(t+b+1)/2/h,w:dx/w,h:dy/h,
        label:'region',source:'region',weight:compact*Math.sqrt(count)*Math.min(90,contrast)});
    }
  }
  return out.sort((a,b)=>b.weight-a.weight).slice(0,8);
}

// Match the whole object, including its rim, when its centre is textureless
// or repetitive. Reject flat patches and large residual changes.
export function trackShape(a,b,o){
  if(!a||!b||a.w!==b.w||a.h!==b.h)return null;
  const {w,h}=a;
  const cx=Math.round(o.x*w),cy=Math.round(o.y*h),points=[];
  const rx=Math.round(Math.min(w*.33,Math.max(9,w*o.w*.53)));
  const ry=Math.round(Math.min(h*.33,Math.max(9,h*o.h*.53)));
  let low=255,high=0;
  for(let y=cy-ry;y<=cy+ry;y+=Math.ceil(ry/5))for(let x=cx-rx;x<=cx+rx;x+=Math.ceil(rx/5)){
    if(x<1||x>=w-1||y<1||y>=h-1)continue;
    const v=a.tone[y*w+x];low=Math.min(low,v);high=Math.max(high,v);
    points.push({x,y,v});
  }
  if(high-low<21||points.length<20)return null;
  let best=Infinity,dx=0,dy=0;
  function search(sx,sy,r,step){
    for(let j=sy-r;j<=sy+r;j+=step)for(let i=sx-r;i<=sx+r;i+=step){
      let total=0,n=0;
      for(const {x,y,v} of points){
        if(x+i<0||x+i>=w||y+j<0||y+j>=h)continue;
        total+=Math.min(60,Math.abs(b.tone[(y+j)*w+x+i]-v));n++;
      }
      const score=total/n+.15*(Math.abs(i)+Math.abs(j));
      if(n>=points.length*.75&&score<best){best=score;dx=i;dy=j;}
    }
  }
  search(0,0,12,3);
  if(best>29)return null;
  search(dx,dy,2,1);
  const x=o.x+dx/w,y=o.y+dy/h;
  return best<21&&x>.01&&x<.99&&y>.01&&y<.99?{...o,x,y}:null;
}

// Find a contrasting cluster that the detector left uncovered, e.g. a
// textured plate surrounded by several small cups. Do not label its contents.
export function uncovered({tone,w,h},items){
  let sum=0,sx=0,sy=0,xx=0,yy=0;
  for(let y=3;y<h-3;y+=3)for(let x=3;x<w-3;x+=3){
    const u=x/w,v=y/h,i=y*w+x;
    if(items.some(o=>Math.abs(u-o.x)<o.w/2+.03&&Math.abs(v-o.y)<o.h/2+.03))continue;
    const edge=Math.abs(tone[i+2]-tone[i-2])+Math.abs(tone[i+w*2]-tone[i-w*2]);
    if(edge<28)continue;
    const k=Math.min(edge,96)*(1-Math.hypot(u-.5,v-.5));
    sum+=k;sx+=k*u;sy+=k*v;xx+=k*u*u;yy+=k*v*v;
  }
  if(sum<w*h*.07)return null;
  const x=sx/sum,y=sy/sum,dx=Math.sqrt(Math.max(0,xx/sum-x*x)),dy=Math.sqrt(Math.max(0,yy/sum-y*y));
  if(Math.max(dx,dy)>.255||Math.min(dx,dy)<.028)return null;
  return {x,y,w:Math.min(.8,dx*3.2),h:Math.min(.8,dy*3.2),label:'region',source:'region'};
}

// For open contours (an angled phone, a notebook cropped by the frame)
// a global centroid can land on bare table. Find a compact peak of edge
// energy outside the known objects instead. Require edges in both axes.
export function separateDetail({tone,w,h},items,side=0,axis='x'){
  if(w<48||h<48)return null;
  const cells=new Float32Array(144);
  for(let y=3;y<h-3;y+=2)for(let x=3;x<w-3;x+=2){
    const u=x/w,v=y/h,i=y*w+x;
    if(items.some(o=>Math.abs(u-o.x)<o.w/2+.03&&Math.abs(v-o.y)<o.h/2+.03))continue;
    const edge=Math.abs(tone[i+2]-tone[i-2])+Math.abs(tone[i+w*2]-tone[i-w*2]);
    if(edge>28)cells[12*Math.floor(v*12)+Math.floor(u*12)]+=Math.min(96,edge);
  }
  let best=0,result=null;
  for(let row=1;row<=10;row++)for(let col=1;col<=10;col++){
    let m=0,sx=0,sy=0,xx=0,yy=0;
    for(let i=row-1;i<=row+1;i++)for(let j=col-1;j<=col+1;j++){
      const k=cells[i*12+j];
      m+=k;sx+=k*j;sy+=k*i;xx+=k*j*j;yy+=k*i*i;
    }
    if(m<w*h*.039||Math.min(xx/m-(sx/m)**2,yy/m-(sy/m)**2)<.095)continue;
    const x=(sx/m+.5)/12,y=(sy/m+.5)/12;
    if(side&&(((axis==='y'?y:x)-.5)*side<.06||Math.min(x,y,1-x,1-y)<.15))continue;
    const gap=Math.min(...items.map(o=>Math.hypot(x-o.x,y-o.y)));
    if(gap<.29)continue;
    const rim=Math.min(x,y,1-x,1-y);
    const weight=m*Math.min(.58,gap)*(1-.8*Math.hypot(x-.5,y-.5))*Math.min(1,(rim/.24)**2);
    if(weight>best){best=weight;result={x,y,w:.25,h:.25,label:'region',source:'region'};}
  }
  return result;
}
