import {Capacitor} from '@capacitor/core';
import {Filesystem,Directory} from '@capacitor/filesystem';
import {Share} from '@capacitor/share';
import {App} from '@capacitor/app';
export const isNative=Capacitor.isNativePlatform();
export async function bindNativeLifecycle({onInactive,onBack}){
  if(!isNative)return;
  // iOS permission dialogs resign active without entering the background.
  if(Capacitor.getPlatform()==='ios')await App.addListener('pause',onInactive);
  else await App.addListener('appStateChange',({isActive})=>{if(!isActive)onInactive();});
  if(Capacitor.getPlatform()==='android')await App.addListener('backButton',()=>{if(!onBack())App.exitApp();});
}
export async function shareNativePhotos(files){
  if(!isNative)return false;
  if(new Set(files.map(f=>f.name)).size!==files.length)throw Error('Duplicate photo filename');
  const batch=Array.from(crypto.getRandomValues(new Uint32Array(4)),x=>x.toString(16)).join('-');
  const paths=[];
  for(const blob of files){
  const name=blob.name;
  const data=await new Promise((resolve,reject)=>{const r=new FileReader();r.onload=()=>resolve(String(r.result).split(',')[1]);r.onerror=reject;r.readAsDataURL(blob);});
  const {uri}=await Filesystem.writeFile({directory:Directory.Cache,path:'frame-share/'+batch+'/'+name,data,recursive:true});
  paths.push(uri);
  }
  await Share.share({title:'FRAME',files:paths});
  return true;
}
