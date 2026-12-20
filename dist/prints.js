import {decodePhoto,encodePNG} from './film-process.js?v=22';
import {filmById} from './film-engine.js?v=22';

export function photoFile(photo,original=false){
  const blob=original?photo.originalBlob??photo.blob:photo.blob;
  const ext=({jpeg:'jpg','svg+xml':'svg'})[blob.type.split('/')[1]]||
    (blob.type.match(/^image\/([a-z0-9]+)$/i)?.[1]||'bin');
  const stamp=new Date(photo.created).toISOString().replace(/[:.]/g,'-').slice(0,23);
  const film=filmById(photo.filmId).id;
  const suffix=original?'original':photo.print?'story':photo.originalBlob&&film==='original'?'framed':film;
  return new File([blob],'frame-'+stamp+(photo.burstId?'-'+(photo.burstIndex+1):'')+'-'+suffix+'.'+ext,{type:blob.type});
}

// Two files in one browser download. Stored ZIP entries keep the original bytes intact.
const table=Uint32Array.from({length:256},(_,i)=>{
  for(let k=0;k<8;k++)i=i&1?(i>>>1)^0xedb88320:i>>>1;
  return i;
});
export async function archive(files){
  if(new Set(files.map(f=>f.name)).size!==files.length)throw Error('Duplicate archive filename');
  const records=[],directory=[];let offset=0,len=0;
  for(const file of files){
    let crc=-1;
    for(let i=0;i<file.size;i+=1048576){
      const chunk=new Uint8Array(await file.slice(i,i+1048576).arrayBuffer());
      for(let j=0;j<chunk.length;j++)crc=table[(crc^chunk[j])&255]^(crc>>>8);
    }
    const name=new TextEncoder().encode(file.name);
    const record=new DataView(new ArrayBuffer(30));
    record.setUint32(0,0x04034b50,true);record.setUint16(4,20,true);
    record.setUint16(12,33,true);record.setUint32(14,~crc,true);
    record.setUint32(18,file.size,true);record.setUint32(22,file.size,true);record.setUint16(26,name.length,true);
    const entry=new DataView(new ArrayBuffer(46));
    entry.setUint32(0,0x02014b50,true);entry.setUint16(4,20,true);
    new Uint8Array(entry.buffer).set(new Uint8Array(record.buffer,4),6);
    entry.setUint32(42,offset,true);
    directory.push(entry.buffer,name);records.push(record.buffer,name,file);
    offset+=30+name.length+file.size;len+=46+name.length;
  }
  const end=new DataView(new ArrayBuffer(22));
  end.setUint32(0,0x06054b50,true);end.setUint16(8,files.length,true);end.setUint16(10,files.length,true);
  end.setUint32(12,len,true);end.setUint32(16,offset,true);
  return new File([...records,...directory,end.buffer],'frame-pair.zip',{type:'application/zip'});
}

// A fourth, independent 9:16 print. The three photo records remain editable.
export async function printStory(items,layout){
  const canvas=document.createElement('canvas');
  canvas.width=1080;canvas.height=1920;
  const ctx=canvas.getContext('2d',{colorSpace:'srgb'});
  ctx.fillStyle=layout==='paper'?'#f7f5ef':'#0a0a0c';ctx.fillRect(0,0,1080,1920);
  ctx.imageSmoothingQuality='high';
  const boxes=layout==='strip'?[[32,32,1016,580],[32,628,1016,580],[32,1224,1016,580]]:
    [[32,32,1016,1068],[32,1116,500,688],[548,1116,500,688]];
  for(let i=0;i<3;i++){
    const image=await decodePhoto(items[i].blob);
    const [x,y,w,h]=boxes[i],scale=Math.max(w/image.naturalWidth,h/image.naturalHeight);
    const sw=w/scale,sh=h/scale;
    const sx=Math.max(0,Math.min(image.naturalWidth-sw,(items[i].center??.5)*image.naturalWidth-sw/2));
    const sy=Math.max(0,Math.min(image.naturalHeight-sh,(items[i].faceY??.34)*image.naturalHeight-sh*.32));
    ctx.drawImage(image,sx,sy,sw,sh,x,y,w,h);
  }
  ctx.fillStyle=layout==='paper'?'#101012':'#fafafa';
  ctx.font='bold 46px system-ui';ctx.fillText('frame',36,1880);
  ctx.fillStyle='#456bff';ctx.beginPath();ctx.arc(45+ctx.measureText('frame').width,1875,6,0,Math.PI*2);ctx.fill();
  ctx.fillStyle=layout==='paper'?'#414144':'#d0d0d4';ctx.textAlign='right';
  ctx.font='26px monospace';ctx.fillText(new Date(items[0].created).toISOString().slice(0,10).replaceAll('-','  /  '),1044,1878);
  const blob=await encodePNG(canvas);canvas.width=1;return blob;
}
