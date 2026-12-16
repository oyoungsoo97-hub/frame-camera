import test from 'node:test';
import assert from 'node:assert/strict';
import {films,applyFilmPixels,encodeSRGB,decodeSRGB,linearToLab,labToLinear,transformLinear,getLUT,sampleLUT,toneCurve} from '../dist/film-engine.js';
import {matchBackground,handoffCue,sequences,suggestFilm} from '../dist/director.js';
import {archive,photoFile} from '../dist/prints.js';
import {styles,poses} from '../dist/coach.js';
import {messages} from '../dist/translations.js';

test('15 distinct color profiles with translated descriptions and three monochromes',()=>{
  const results=new Set();
  for(const p of films){
    const rgba=Uint8ClampedArray.from([190,135,90,255,140,183,100,92,42,102,198,120,255,210,120,1,13,16,19,0]);
    const data=applyFilmPixels(rgba.slice(),p.id);
    results.add(data.join());
    assert.ok(messages[p.description]?.ko&&messages[p.description]?.de,p.id);
    for(let i=0;i<rgba.length;i+=4){
      assert.equal(rgba[i+3],data[i+3]);
      if(p.mono)assert.ok(data[i]===data[i+1]&&data[i]===data[i+2]);
    }
  }
  assert.equal(results.size,16);
  assert.equal(films.filter(p=>p.mono).length,3);
});
test('sRGB transfer and OKLab round trips',()=>{
  for(let i=0;i<=255;i++)assert.ok(Math.abs(encodeSRGB(decodeSRGB(i/255))-i/255)<1e-6);
  for(const rgb of [[1,0,0],[.12,.4,.6],[0,0,1],[0,0,0],[1,1,1]]){
    const out=labToLinear(...linearToLab(...rgb));
    assert.ok(out.every((v,i)=>Math.abs(v-rgb[i])<4e-7));
  }
});
test('no effect, zero strength and unknown identifiers leave exact RGBA values',()=>{
  const data=Uint8ClampedArray.from({length:1024},(_,i)=>(i*31)%256);
  for(const [id,x] of [['original',1],['unknown',1],['night800t',0]])
    assert.deepEqual(applyFilmPixels(data.slice(),id,x),data);
});
test('tone curves are monotone and intensity is mixed in linear light',()=>{
  for(const p of films){
    let last=-1;
    for(let i=0;i<=255;i++){const y=toneCurve(i/255,p);assert.ok(y>last&&y<=1);last=y;}
    const pixel=new Uint8ClampedArray([94,230,212,90]),src=Array.from(pixel.slice(0,3),v=>decodeSRGB(v/255));
    const dst=transformLinear(...src,p);
    const out=applyFilmPixels(pixel,p.id,.34);
    for(let i=0;i<3;i++)assert.equal(out[i],Math.round(255*encodeSRGB(.66*src[i]+.34*dst[i])));
  }
});
test('preview pre-compression LUT stays close to the direct photo transform',()=>{
  let total=0,max=0,n=0;
  for(const p of films.slice(1)){
    const lut=getLUT(p.id);
    for(let r=1;r<256;r+=17)for(let g=3;g<256;g+=17)for(let b=5;b<256;b+=17){
      const c=[r/255,g/255,b/255],a=sampleLUT(lut,...c),v=transformLinear(...c.map(decodeSRGB),p);
      for(let i=0;i<3;i++){
        assert.ok(v[i]>=0&&v[i]<=1&&a[i]>=0&&a[i]<=1);
        const e=Math.abs((encodeSRGB(v[i])-encodeSRGB(a[i]))*255);
        total+=e;n++;max=Math.max(e,max);
      }
    }
  }
  console.log('LUT / direct RGB channels:',n,'mean',total/n,'max',max);
  assert.ok(total/n<.1&&max<4);
});
const reference=Float32Array.from({length:4096},(_,i)=>128+90*Math.sin(i*i*1.2345));
test('background registration tolerates brightness changes and central occlusion',()=>{
  for(const [dx,dy] of [[0,0],[7,-5],[-5,3],[0,-8]]){
    const sample=Float32Array.from(reference,(_,i)=>Math.abs(i%64-32)<9&&i>800?90:(reference[i-dx-dy*64]??0)*.7+24);
    const m=matchBackground(reference,sample);
    assert.deepEqual([m.dx,m.dy,m.aligned],[dx,dy,!dx&&!dy]);
  }
});
test('blank, repetitive and unrelated references fail closed',()=>{
  for(const image of [new Float32Array(4096),reference.map((_,i)=>i%4?30:205)])assert.equal(matchBackground(image,image),null);
  assert.equal(matchBackground(reference,reference.map((_,i)=>100*Math.cos(i*i))),null);
  assert.equal(handoffCue(null,false,{ready:true}).ready,false);
});
test('pass directs the right actor and mirrors horizontal camera directions',()=>{
  const right={dx:5,dy:1,aligned:false};
  assert.equal(handoffCue(right,false,{}).arrow,'→');
  assert.equal(handoffCue(right,true,{}).arrow,'←');
  const match={aligned:true};
  assert.equal(handoffCue(match,false,{detected:false}).kind,'stand');
  assert.equal(handoffCue(match,false,{detected:true,kind:'position'}).kind,'position');
});
test('three valid shot plans and light-aware film suggestions',()=>{
  for(const story of sequences){
    assert.equal(story.shots.length,3);assert.ok(films.some(f=>f.id===story.film));
    for(const [style,pose,x,caption] of story.shots)assert.ok(styles[style]&&poses.find(p=>p.id===pose)&&x>.25&&x<.75&&messages[caption]);
  }
  const sample=data=>({width:1,height:1,getContext:()=>({getImageData:()=>({data})})});
  assert.equal(suggestFilm(sample([15,10,20,255]))[0],'night800t');
  assert.equal(suggestFilm(sample([80,160,20,255]))[0],'natural100f');
  assert.equal(suggestFilm(sample([80,160,20,255]),true)[0],'portrait400');
});
test('paired download retains different types, valid ZIP offsets, names and CRC32',async()=>{
  const p={created:1,blob:new Blob(['123456789'],{type:'image/png'}),originalBlob:new Blob(['jpeg'],{type:'image/jpeg'}),filmId:'silverhp5'};
  const a=photoFile(p),b=photoFile(p,true);
  assert.match(a.name,/silverhp5\.png$/);assert.match(b.name,/original\.jpg$/);
  const zip=await archive([a,b]),v=new DataView(await zip.arrayBuffer());
  assert.equal(v.getUint32(14,true),0xcbf43926);
  assert.equal(v.getUint32(v.byteLength-22,true),0x06054b50);
  const dir=v.getUint32(v.byteLength-6,true);
  assert.equal(v.getUint32(dir,true),0x02014b50);
  assert.equal(v.getUint32(dir+46+a.name.length+42,true),30+a.name.length+a.size);
  assert.equal(await zip.slice(dir-b.size,dir).text(),'jpeg');
});
