import {films,filmById,previewPixels,FILM_VERSION} from './film-engine.js?v=28';
import {renderFilm,photoBase,encodePNG} from './film-process.js?v=28';
import {previewController} from './film-preview.js?v=28';
import {suggestFilm} from './director.js?v=28';
import {cropRect} from './coach.js?v=28';

const $=q=>document.querySelector(q);
const original={id:'original',strength:1};
const setting=(id,strength)=>({id:filmById(id).id,strength:Number.isFinite(strength)?Math.max(0,Math.min(1,strength)):1});
const effective=s=>s.strength>0&&s.id!=='original';
export function captureLook(s){return effective(s)?{...s}:original;}

export async function develop(photo,look,progress){
  const next={...photo,filmId:look.id,filmStrength:look.strength,filmVersion:FILM_VERSION};
  const source=photo.originalBlob??photo.blob;
  if(!effective(look)&&!photo.crop){
    next.blob=source;delete next.originalBlob;return next;
  }
  next.originalBlob=source;
  const base=await photoBase(photo);
  let result;
  try{
    result=await renderFilm(base,look.id,look.strength,progress);
    next.blob=await encodePNG(result);
    return next;
  }finally{base.width=1;if(result)result.width=1;}
}

export function darkroom({state,finder,video,sample,frameCanvas,openDialog,saveEdit,toast}){
  let selected=original,draft,editing,base,comparing=false,generation=0,saving=false;
  const dialog=$('#filmDialog'),strip=$('#filmStrip'),amount=$('#filmAmount'),proof=$('#proofFilm');
  const refresh=previewController($('#filmPreview'),()=>{
    const look=selected,live=state.mode==='camera';
    if(state.view!=='studio'||state.mode==='idle'||!effective(look)||dialog.open)return null;
    const source=live?video:sample,sw=live?video.videoWidth:sample.naturalWidth,sh=live?video.videoHeight:sample.naturalHeight;
    if(!sw||!sh||!finder.clientWidth||!finder.clientHeight)return null;
    return {...look,live,source,sw,sh,rect:cropRect(sw,sh,finder.clientWidth,finder.clientHeight,state.softwareZoom),mirror:live&&state.mirror};
  },frameCanvas);
  sample.addEventListener('load',refresh);video.addEventListener('playing',refresh);
  new ResizeObserver(refresh).observe(finder);
  function choose(id,strength=1){
    selected=setting(id,strength);
    try{localStorage.setItem('frame-film',JSON.stringify(selected));}catch{}
    $('#filmBtn').setAttribute('aria-pressed',String(effective(selected)));
    $('#filmBtn').title=filmById(selected.id).name;
    refresh();
  }
  try{const saved=JSON.parse(localStorage.getItem('frame-film'));if(saved)choose(saved.id,saved.strength);}catch{}
  function paint(canvas,image,id,strength){
    canvas.width=image.width;canvas.height=image.height;
    const ctx=canvas.getContext('2d',{willReadFrequently:true});
    ctx.drawImage(image,0,0);
    if(id==='original'||!strength)return;
    const img=ctx.getImageData(0,0,image.width,image.height);
    previewPixels(img.data,id,strength);
    ctx.putImageData(img,0,0);
  }
  let timer=0;
  function show(){
    const film=filmById(draft.id);
    for(const btn of strip.children)btn.setAttribute('aria-pressed',String(btn.dataset.film===film.id));
    $('#filmSummary strong').textContent=film.name;
    $('#filmSummary span').textContent=film.description;
    $('#filmCompare').setAttribute('aria-pressed',String(comparing));
    $('#filmCompare').disabled=amount.disabled=film.id==='original';
    amount.value=Math.round(draft.strength*100);
    amount.nextElementSibling.textContent=amount.value+'%';
    cancelAnimationFrame(timer);
    timer=requestAnimationFrame(()=>{if(base)paint(proof,base,comparing?'original':film.id,draft.strength);});
  }
  function select(id){
    if(saving||!base)return;
    comparing=false;
    draft=setting(id,draft.strength||1);
    show();
    const item=strip.querySelector('[aria-pressed=true]');
    strip.scrollLeft=item.offsetLeft-(strip.clientWidth-item.offsetWidth)/2;
  }
  function busy(on){
    saving=on;
    dialog.querySelector('header .close-dialog').disabled=on;
    $('#applyFilm').disabled=on;
    dialog.querySelectorAll('button:not(.close-dialog),input').forEach(el=>el.disabled=on);
    if(!on)show();
  }
  async function open(photo){
    if(saving||state.busy||dialog.open)return;
    if(!photo&&state.mode==='idle'&&!state.cameraStarting){toast('Start the camera or try the demo.');return;}
    const run=++generation;
    editing=photo;comparing=false;draft=photo?setting(photo.filmId,photo.filmStrength):{...selected};
    const note=$('#filmNote');
    note.textContent='Original kept automatically.';
    try{
      // A film can be picked before permission. Label the local example and
      // keep it out of the viewfinder, camera session and saved photographs.
      let image;
      if(!photo&&state.mode==='idle'){
        const demo=new Image();demo.src=new URL('./assets/demo-portrait.jpg',location.href);
        await demo.decode();
        if(state.mode==='idle'){
          image=document.createElement('canvas');image.width=540;image.height=720;
          image.getContext('2d').drawImage(demo,0,0,540,720);
          note.textContent='Demo preview';
        }
      }
      image??=photo?await photoBase(photo,720):frameCanvas(720);
      if(run!==generation||photo&&!$('#photoDialog').open)return;
      base=image;
      const thumb=document.createElement('canvas');
      thumb.width=96;thumb.height=120;
      const scale=Math.max(96/image.width,120/image.height),w=image.width*scale,h=image.height*scale;
      thumb.getContext('2d').drawImage(image,(96-w)/2,(120-h)/2,w,h);
      const [pick,reason]=suggestFilm(thumb,photo?photo.hasPerson:state.result?.detected);
      $('#filmSuggested span').textContent=reason;
      $('#filmSuggested b').textContent='↗ '+filmById(pick).name;
      $('#filmSuggested').onclick=()=>select(pick);
      strip.replaceChildren();
      for(const f of films){
        const b=document.createElement('button'),c=document.createElement('canvas'),s=document.createElement('span');
        b.dataset.film=f.id;s.textContent=f.name;b.append(c,s);b.onclick=()=>select(f.id);
        b.title=f.reference||f.name;strip.append(b);
      }
      openDialog(dialog,photo?$('#editFilmBtn'):$('#filmBtn'));
      refresh();select(draft.id);
      // Paint the visible row first, then fill it in without blocking camera startup.
      const items=[...strip.children].sort((a,b)=>Math.abs(a.offsetLeft-strip.scrollLeft)-Math.abs(b.offsetLeft-strip.scrollLeft));
      for(const b of items){
        await new Promise(requestAnimationFrame);if(run!==generation)return;
        paint(b.firstChild,thumb,b.dataset.film,1);
      }
    }catch{if(run===generation){dialog.close();toast('Could not open this photo.');}}
  }
  dialog.oncancel=e=>{if(saving)e.preventDefault();};
  dialog.addEventListener('close',()=>{generation++;proof.width=1;if(base)base.width=1;base=null;strip.replaceChildren();editing=null;refresh();});
  $('#filmCompare').onclick=()=>{comparing=!comparing;show();};
  amount.oninput=()=>{comparing=false;draft.strength=Number(amount.value)/100;show();};
  $('#filmBtn').onclick=()=>open(null);
  $('#editFilmBtn').onclick=()=>open(state.photo);
  $('#applyFilm').onclick=async()=>{
    if(saving)return;
    const look=captureLook(draft);
    if(!editing){choose(look.id,look.strength);dialog.close();return;}
    busy(true);
    try{
      const changed=await develop(editing,look,x=>$('#filmNote').textContent=Math.round(x*100)+'%');
      await saveEdit(changed);
      dialog.close();
    }catch{$('#filmNote').textContent='Edit failed. Your previous photo is safe.';}
    finally{busy(false);}
  };
  return {refresh,choose,look:()=>captureLook(selected),isSaving:()=>saving};
}
