// Explicit confirmation on the standalone privacy page. Never clear a shared origin.
export async function eraseFrameData(factory, prefs) {
  await new Promise((resolve,reject)=>{
    const req=factory.open('frame-camera');
    let fresh=false, blocked=false;
    req.onupgradeneeded=()=>{ fresh=true; req.transaction.abort(); };
    req.onerror=()=>fresh ? resolve() : reject(req.error);
    req.onblocked=()=>{blocked=true;reject(Error('Storage busy'));};
    req.onsuccess=()=>{
      const db=req.result;
      if(blocked){db.close();return;}
      try{
        if(db.version>2) throw Error('Newer gallery');
        const names=['photos','catalog','previews'].filter(name=>db.objectStoreNames.contains(name));
        if(!names.length){resolve();return;}
        const tx=db.transaction(names,'readwrite');
        tx.oncomplete=resolve;
        tx.onabort=()=>reject(tx.error || Error('Write aborted'));
        try{for(const name of names)tx.objectStore(name).clear();}
        catch(error){tx.abort();reject(error);}
      }catch(error){reject(error);}
      finally{db.close();}
    };
  });
  for(const key of ['frame-film','frame-settings','frame-language','frame-language-mode'])prefs.removeItem(key);
}
for(const form of globalThis.document?.querySelectorAll('form[data-erase]')||[]){
  const field=form.querySelector('input'), button=form.querySelector('button'), result=form.querySelector('output');
  field.addEventListener('input',()=>{button.disabled=field.value!=='FRAME';});
  form.addEventListener('submit',async event=>{
    event.preventDefault();
    if(field.value!=='FRAME'||button.disabled||field.disabled)return;
    field.disabled=button.disabled=true;
    try{await eraseFrameData(indexedDB,localStorage);result.textContent=form.dataset.success;}
    catch{result.textContent=form.dataset.error;}
    finally{field.value='';field.disabled=false;}
  });
}
