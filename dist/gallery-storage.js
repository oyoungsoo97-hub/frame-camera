// Resolve only after the existing gallery has loaded. Captures can run immediately.
// Wait only before inserting a saved photo, so a late initial read cannot overwrite a capture.
export function loadPhotoDatabase(indexedDB,timeoutMs=8000){
  return new Promise((resolve,reject)=>{
    let db,settled=false;
    const finish=(error,photos)=>{
      if(settled)return;settled=true;clearTimeout(timer);
      if(error){db?.close();reject(error);}else resolve({db,photos:photos.sort((a,b)=>b.created-a.created)});
    };
    const timer=setTimeout(()=>finish(Error('Gallery initialization timed out')),timeoutMs);
    try{
      const request=indexedDB.open('frame-camera',1);
      request.onupgradeneeded=()=>request.result.createObjectStore('photos',{keyPath:'id'});
      request.onerror=()=>finish(request.error??Error('Gallery unavailable'));
      request.onblocked=()=>finish(Error('Gallery blocked by another session'));
      request.onsuccess=()=>{
        db=request.result;
        if(settled){db.close();return;}
        try{
          const read=db.transaction('photos').objectStore('photos').getAll();
          read.onsuccess=()=>finish(null,read.result.map(restorePhoto));
          read.onerror=()=>finish(read.error??Error('Gallery could not be loaded'));
        }catch(error){finish(error);}
      };
    }catch(error){finish(error);}
  });
}
function putRecord(db,photo){
  if(!db)return Promise.resolve(false);
  return new Promise((resolve,reject)=>{
    try{
      const tx=db.transaction('photos','readwrite');
      tx.objectStore('photos').put(photo);
      tx.oncomplete=()=>resolve(true);
      tx.onerror=()=>reject(tx.error??Error('Photo storage failed'));
      tx.onabort=()=>reject(tx.error??Error('Photo storage was interrupted'));
    }catch(error){reject(error);}
  });
}

// Some ephemeral WebKit stores accept ArrayBuffers but reject every Blob transaction.
// Retain one atomic record, MIME and exact bytes. Never retry quota/permission failures.
const needsBuffer=new WeakSet();
export function restorePhoto(record){
  if(!record.binaryPhoto)return record;
  const {binaryPhoto,...photo}=record;
  for(const [key,file] of Object.entries(binaryPhoto)){
    if(key==='blob'||key==='originalBlob')photo[key]=new Blob([file.bytes],{type:file.type});
  }
  return photo;
}
export async function writePhoto(db,photo){
  if(!db)return false;
  if(!needsBuffer.has(db)){
    try{return await putRecord(db,photo);}
    catch(e){
      if(!(photo.blob instanceof Blob)||['QuotaExceededError','NotAllowedError','SecurityError','InvalidStateError'].includes(e?.name))throw e;
    }
  }
  const record={...photo,binaryPhoto:{}};
  for(const key of ['blob','originalBlob']){
    const file=photo[key];if(!file)continue;
    record.binaryPhoto[key]={type:file.type,bytes:await file.arrayBuffer()};
    delete record[key];
  }
  const success=await putRecord(db,record);
  if(success)needsBuffer.add(db);
  return success;
}
