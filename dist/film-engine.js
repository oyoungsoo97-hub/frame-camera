// Film-inspired interpretations, not calibrated spectral emulations. See docs/FILM-RESEARCH.ko.md.
export const FILM_VERSION=1,LUT_SIZE=33;
const defaults={contrast:1,saturation:1,black:0,white:0,gain:[1,1,1],shadow:[0,0],highlight:[0,0],green:1,blue:1,hueGreen:0,skin:.65};
const stock=(id,name,reference,description,params)=>Object.freeze({id,name,reference,description,...defaults,...params});
export const films=Object.freeze([
 stock('original','Original','','No film color applied.',{}),
 stock('portrait160','Portrait 160','Kodak Portra 160','Soft contrast. Quiet color. Natural portraits.',{contrast:.94,saturation:.92,black:.003,white:.012,highlight:[.001,.005],skin:.9}),
 stock('portrait400','Portrait 400','Kodak Portra 400','Gentle highlights. Balanced skin tones.',{contrast:.98,saturation:.98,black:.004,white:.018,shadow:[-.002,-.004],highlight:[.002,.010],skin:.85}),
 stock('portrait800','Portrait 800','Kodak Portra 800','Warm color with a little more depth.',{contrast:1.07,saturation:1.07,black:.005,white:.012,gain:[1.025,1,.98],highlight:[.005,.008]}),
 stock('vivid100','Vivid 100','Kodak Ektar 100','Rich primaries. Clean, deep color.',{contrast:1.13,saturation:1.22,green:1.08,blue:1.12,black:.001,white:.006,skin:.8}),
 stock('gold200','Golden 200','Kodak Gold 200','Warm daylight and golden highlights.',{contrast:1.04,saturation:1.10,gain:[1.04,1.005,.95],highlight:[.003,.014],white:.012}),
 stock('everyday400','Everyday 400','Kodak UltraMax 400','Bright color and lively contrast.',{contrast:1.12,saturation:1.16,gain:[1.02,1,.99],blue:1.09,black:.002,white:.006}),
 stock('chrome100','Chrome 100','Kodak Ektachrome E100','Neutral slide color with crisp separation.',{contrast:1.13,saturation:1.09,gain:[.995,1,1.01],shadow:[0,-.002],white:.005}),
 stock('cinema500t','Cinema 500T','Kodak VISION3 500T 5219','Cool shadows. Restrained color. Soft highlights.',{contrast:.94,saturation:.94,gain:[.95,1.01,1.055],shadow:[-.004,-.010],highlight:[.003,.006],black:.005,white:.025}),
 stock('pastel400h','Pastel 400H','Fujifilm PRO 400H','Gentle pastels and delicate greens.',{contrast:.92,saturation:.9,gain:[.99,1.015,1.01],green:.95,hueGreen:-4,shadow:[-.002,.001],white:.018,skin:.9}),
 stock('vivid50','Vivid 50','Fujichrome Velvia 50','Strong color and deep landscape contrast.',{contrast:1.23,saturation:1.30,green:1.10,blue:1.12,white:.004,skin:.35}),
 stock('natural100f','Natural 100F','Fujichrome Provia 100F','Balanced slide color. Smooth tonal separation.',{contrast:1.09,saturation:1.06,gain:[.998,1,1.005],white:.007}),
 stock('night800t','Night 800T','CineStill 800T','Cool ambient color and warm light accents.',{contrast:1.06,saturation:1.08,gain:[.91,1.015,1.08],shadow:[-.004,-.012],highlight:[.007,.012],black:.004,white:.012}),
 stock('silverhp5','Silver HP5','Ilford HP5 Plus','Classic monochrome with open shadows.',{contrast:1.02,black:.006,white:.018,mono:[.25,.60,.15]}),
 stock('silverdelta','Silver Delta','Ilford Delta 100','Clean monochrome and precise tonal separation.',{contrast:1.10,black:.001,white:.008,mono:[.2126,.7152,.0722]}),
 stock('silveracros','Silver Acros','Fujifilm Neopan Acros II','Deep monochrome with rich midtones.',{contrast:1.15,black:.002,white:.006,mono:[.23,.67,.10]})
]);
export const filmById=id=>films.find(f=>f.id===id)??films[0];
const clamp=x=>Math.max(0,Math.min(1,x));
export const decodeSRGB=x=>x<=.04045?x/12.92:((x+.055)/1.055)**2.4;
export const encodeSRGB=x=>x<=.0031308?12.92*x:1.055*x**(1/2.4)-.055;
export function linearToLab(r,g,b){const l=Math.cbrt(.4122214708*r+.5363325363*g+.0514459929*b),m=Math.cbrt(.2119034982*r+.6806995451*g+.1073969566*b),s=Math.cbrt(.0883024619*r+.2817188376*g+.6299787005*b);return [.2104542553*l+.793617785*m-.0040720468*s,1.9779984951*l-2.428592205*m+.4505937099*s,.0259040371*l+.7827717662*m-.808675766*s];}
export function labToLinear(L,a,b){const l=(L+.3963377774*a+.2158037573*b)**3,m=(L-.1055613458*a-.0638541728*b)**3,s=(L-.0894841775*a-1.291485548*b)**3;return [4.0767416621*l-3.3077115913*m+.2309699292*s,-1.2684380046*l+2.6097574011*m-.3413193965*s,-.0041960863*l-.7034186147*m+1.707614701*s];}
export function toneCurve(L,p){if(L<=0)return p.black;if(L>=1)return 1-p.white;const x=1/(1+Math.exp(-p.contrast*Math.log(L/(1-L))));return p.black+(1-p.black-p.white)*x;}
const hueWeight=(h,center)=>Math.max(0,Math.cos(h-center*Math.PI/180))**8;
export function transformLinear(r,g,b,profile,unbounded=false){const p=typeof profile==='string'?filmById(profile):profile;if(p.id==='original')return unbounded?[r,g,b,0]:[r,g,b];
 r*=p.gain[0];g*=p.gain[1];b*=p.gain[2];
 let [L,a,c]=linearToLab(r,g,b);if(p.mono){L=Math.cbrt(r*p.mono[0]+g*p.mono[1]+b*p.mono[2]);a=c=0;}
 const h=Math.atan2(c,a),chroma=Math.hypot(a,c),skin=hueWeight(h,55)*clamp(chroma/.04)*clamp((.26-chroma)/.1);
 const sat=1+(p.saturation*(1+(p.green-1)*hueWeight(h,145)+(p.blue-1)*hueWeight(h,265))-1)*(1-p.skin*skin);
 const rotation=p.hueGreen*Math.PI/180*hueWeight(h,145),aa=a*Math.cos(rotation)-c*Math.sin(rotation);c=(a*Math.sin(rotation)+c*Math.cos(rotation))*sat;a=aa*sat;
 L=toneCurve(clamp(L),p);if(!p.mono){const sw=4*L*(1-L)**2,hw=4*L*L*(1-L);a+=p.shadow[0]*sw+p.highlight[0]*hw;c+=p.shadow[1]*sw+p.highlight[1]*hw;}
 const rgb=labToLinear(L,a,c),neutral=L**3;
 return unbounded?[...rgb,neutral]:compress(rgb,neutral);
}
// Compress after interpolation, so a nearly clipped channel cannot shift the whole cube cell.
function compress(rgb,neutral){
 let scale=1;
 for(let i=0;i<3;i++){
   const v=rgb[i];
   if(v<0)scale=Math.min(scale,neutral/(neutral-v));
   if(v>1)scale=Math.min(scale,(1-neutral)/(v-neutral));
 }
 if(scale<1)for(let i=0;i<3;i++)rgb[i]=clamp(neutral+(rgb[i]-neutral)*scale);
 return rgb;
}
const cache=new Map();
export function buildLUT(id,size=LUT_SIZE){const profile=filmById(id),data=new Float32Array(size**3*4);for(let b=0;b<size;b++)for(let g=0;g<size;g++)for(let r=0;r<size;r++){const v=transformLinear(decodeSRGB(r/(size-1)),decodeSRGB(g/(size-1)),decodeSRGB(b/(size-1)),profile,true),i=((b*size+g)*size+r)*4;data.set(v,i);}return {data,size};}
export function getLUT(id){id=filmById(id).id;if(!cache.has(id))cache.set(id,buildLUT(id));return cache.get(id);}
// Shared trilinear interpolation on a float32 RGB cube; GPU preview uses the same eight taps.
export function sampleLUT(lut,r,g,b,out=[0,0,0]){const n=lut.size-1,x=clamp(r)*n,y=clamp(g)*n,z=clamp(b)*n,ix=Math.min(n-1,Math.floor(x)),iy=Math.min(n-1,Math.floor(y)),iz=Math.min(n-1,Math.floor(z)),fx=x-ix,fy=y-iy,fz=z-iz,s=lut.size,d=lut.data;
 let neutral=0;out[0]=out[1]=out[2]=0;for(let dz=0;dz<2;dz++)for(let dy=0;dy<2;dy++)for(let dx=0;dx<2;dx++){const w=(dx?fx:1-fx)*(dy?fy:1-fy)*(dz?fz:1-fz),i=(((iz+dz)*s+iy+dy)*s+ix+dx)*4;out[0]+=d[i]*w;out[1]+=d[i+1]*w;out[2]+=d[i+2]*w;neutral+=d[i+3]*w;}return compress(out,neutral);
}
const linear8=Float64Array.from({length:256},(_,i)=>decodeSRGB(i/255));
// Use the direct transform for final files. Only interactive previews interpolate the cube.
function process(data,id,strength,preview){
  const profile=filmById(id),amount=clamp(Number.isFinite(strength)?strength:1);
  if(profile.id==='original'||amount===0)return data;
  const lut=preview?getLUT(profile.id):null,sample=[0,0,0];
  let prev=-1,r=0,g=0,b=0;
  for(let i=0;i<data.length;i+=4){
    const R=data[i],G=data[i+1],B=data[i+2],key=(R<<16)|(G<<8)|B;
    if(prev!==key){
      prev=key;
      const rgb=lut?sampleLUT(lut,R/255,G/255,B/255,sample)
                   :transformLinear(linear8[R],linear8[G],linear8[B],profile);
      r=Math.round(255*clamp(encodeSRGB(linear8[R]+(rgb[0]-linear8[R])*amount)));
      g=Math.round(255*clamp(encodeSRGB(linear8[G]+(rgb[1]-linear8[G])*amount)));
      b=Math.round(255*clamp(encodeSRGB(linear8[B]+(rgb[2]-linear8[B])*amount)));
    }
    data[i]=r;data[i+1]=g;data[i+2]=b;
  }
  return data;
}
export const applyFilmPixels=(data,id,strength=1)=>process(data,id,strength,false);
export const previewPixels=(data,id,strength=1)=>process(data,id,strength,true);
