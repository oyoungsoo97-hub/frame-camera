// Resolve only after the existing gallery has loaded. Captures can run immediately.
// Wait only before inserting a saved photo, so a late initial read cannot overwrite a capture.
export function loadPhotoDatabase(indexedDB,timeoutMs=8000){
  return new Promise((resolve,reject)=>{
    let db,settled=false;
    const finish=(error,photos)=>{
      if(settled)return;settled=true;clearTimeout(timer);
      if(error){db?.close();reject(error);}else resolve({db,photos:photos.sort((a,b)=>b.created-a.created)});
    };
    let timer;
    function watch(){
      clearTimeout(timer);
      timer=setTimeout(()=>finish(Error('Gallery initialization timed out')),timeoutMs);
    }
    watch();
    try{
      const request=indexedDB.open('frame-camera',2);
      request.onupgradeneeded=event=>{
        if(settled){request.transaction.abort();return;}
        const database=request.result;
        const catalog=database.createObjectStore('catalog',{keyPath:'id'});
        database.createObjectStore('previews');
        if(!event.oldVersion){database.createObjectStore('photos',{keyPath:'id'});return;}
        // One legacy record at a time, in the upgrade transaction. Never rewrite originals.
        const cursor=request.transaction.objectStore('photos').openCursor();
        cursor.onsuccess=()=>{
          const item=cursor.result;
          if(!item)return;
          // Only a stalled upgrade should time out, not a large active migration.
          if(!settled)watch();
          catalog.put(catalogEntry(item.value));item.continue();
        };
      };
      request.onerror=()=>finish(request.error??Error('Gallery unavailable'));
      request.onblocked=()=>finish(Error('Gallery blocked by another session'));
      request.onsuccess=()=>{
        db=request.result;
        if(settled){db.close();return;}
        try{
          db.onversionchange=()=>db.close();
          const read=db.transaction('catalog').objectStore('catalog').getAll();
          read.onsuccess=()=>finish(null,read.result);
          read.onerror=()=>finish(read.error??Error('Gallery could not be loaded'));
        }catch(error){finish(error);}
      };
    }catch(error){finish(error);}
  });
}
export function catalogEntry({blob,originalBlob,binaryPhoto,thumb,...fields}){return fields;}
function readKey(db,store,key){
  return new Promise((resolve,reject)=>{
    const req=db.transaction(store).objectStore(store).get(key);
    req.onsuccess=()=>resolve(req.result);
    req.onerror=()=>reject(req.error);
  });
}
export async function readPhoto(db,key){
  const row=await readKey(db,'photos',key);
  if(!row)throw Error('Missing photo');
  return {...restorePhoto(row),persisted:true};
}
export const readPreview=(db,id)=>readKey(db,'previews',id);
export function cachePreview(db,id,src){
  const tx=db.transaction(['catalog','previews'],'readwrite');
  const has=tx.objectStore('catalog').getKey(id);
  has.onsuccess=()=>{if(has.result!==undefined)tx.objectStore('previews').put(src,id);};
}
function mutate(db,apply){
  return new Promise((resolve,reject)=>{
    const stores=['photos','catalog','previews'];
    const tx=db.transaction(stores,'readwrite');
    tx.oncomplete=()=>resolve(true);
    tx.onerror=()=>reject(tx.error??Error('Photo storage failed'));
    tx.onabort=()=>reject(tx.error??Error('Photo storage was interrupted'));
    try{apply(...stores.map(name=>tx.objectStore(name)));}
    catch(error){tx.abort?.();reject(error);}
  });
}
export const removePhoto=(db,key)=>mutate(db,(...stores)=>stores.forEach(store=>store.delete(key)));
function putRecord(db,{thumb,...photo}){
  return mutate(db,(images,rows,previews)=>{
    images.put(photo);
    rows.put(catalogEntry(photo));
    if(thumb)previews.put(thumb,photo.id);
    else previews.delete?.(photo.id);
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

// Read within the write transaction, so a pick can never resurrect a deleted
// frame or overwrite a film edit with the copy that was open in the viewer.
export async function markBurstPick(db,id,burstId,pickedAt,priorIds){
  if(!db||!burstId)return false;
  let changed=false;
  await mutate(db,(images,rows)=>{
    const read=images.get(id);
    read.onsuccess=()=>{
      const record=read.result;
      if(record?.burstId!==burstId)return;
      if(pickedAt)record.pickedAt=pickedAt;
      else delete record.pickedAt;
      images.put(record);
      rows.put(catalogEntry(record));
      for(const other of priorIds){
        if(other===id)continue;
        const old=images.get(other);
        old.onsuccess=()=>{
          const entry=old.result;
          if(entry?.burstId!==burstId||!entry.pickedAt)return;
          delete entry.pickedAt;
          images.put(entry);
          rows.put(catalogEntry(entry));
        };
      }
      changed=true;
    };
  });
  return changed;
}
