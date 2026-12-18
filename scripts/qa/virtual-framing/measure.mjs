// Freeze the evaluation before testing either build. No detector or app score.
export function assess(c,view){
  if(c.type==="landscape"||c.type==="distant")return {checks:[],pass:null};
  const q=c.box, x=(q.x-view.x)/view.w, eye=(q.y-view.y)/view.h;
  const top=(q.t-view.y)/view.h,base=(q.b-view.y)/view.h,left=(q.l-view.x)/view.w,right=(q.r-view.x)/view.w;
  const gap=Math.min(top,1-base,left,1-right);
  const clipped=gap<-.008;
  const bands={body:[.12,.36],half:[.20,.42],sit:[.15,.49],face:[.26,.46]}[c.type];
  const eyes=eye>=bands[0]&&eye<=bands[1];
  const balanced=Math.min(...[1/3,.5,2/3].map(v=>Math.abs(x-v)))<=.072;
  const clear=gap>=.018;
  const size=c.type==='body'?base-top>=.52&&base-top<=.93:(base-top>=.34&&base-top<=.94);
  const checks=[clear,eyes,balanced,size];
  return {x,eye,top,base,left,right,gap,clipped,checks,pass:checks.filter(Boolean).length};
}
