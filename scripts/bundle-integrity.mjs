import {createHash} from 'node:crypto';
import {readdir,readFile,writeFile,mkdir,copyFile,stat} from 'node:fs/promises';
import {isDeepStrictEqual} from 'node:util';
import assert from 'node:assert/strict';
const root=new URL('../',import.meta.url),file=p=>new URL(p,root);
const json=async path=>JSON.parse(await readFile(file(path),'utf8'));
const hash=async path=>createHash('sha256').update(await readFile(file(path))).digest('hex');
const manifest='bundle-integrity.json';
async function* walk(dir){
  for(const entry of (await readdir(file(dir),{withFileTypes:true})).sort((a,b)=>a.name<b.name?-1:a.name>b.name?1:0)){
    if(entry.name==='.DS_Store')continue;
    if(entry.isDirectory())yield* walk(dir+entry.name+'/');
    else if(entry.isFile())yield dir+entry.name;
    else throw Error('Unexpected artifact: '+entry.name);
  }
}
async function describe(){
  const {version}=await json('package.json'),lock=await json('package-lock.json');
  assert.equal(lock.version,version);assert.equal(lock.packages[''].version,version);
  assert.equal((await json('store/release-config.json')).version,version);
  const [major,minor,patch]=version.split('.').map(Number),build=major*10000+minor*100+patch;
  const android=await readFile(file('android/app/build.gradle'),'utf8');
  assert.ok(android.includes('versionCode '+build)&&android.includes('versionName "'+version+'"'));
  const ios=await readFile(file('ios/App/App.xcodeproj/project.pbxproj'),'utf8');
  for(const [k,v] of [['CURRENT_PROJECT_VERSION',build],['MARKETING_VERSION',version]]){
    const configs=ios.split(k+' = ').slice(1).map(s=>s.split(';')[0]);
    assert.ok(configs.length>=2&&configs.every(x=>x===String(v)),k+' mismatch');
  }
  const sources={},assets={};
  for(const path of ['scripts/camera.html','scripts/native-entry.js','scripts/launch.js','scripts/build-camera.mjs',
    'scripts/build-native-bridge.mjs','scripts/bundle-integrity.mjs','package.json','package-lock.json','capacitor.config.json']){
    sources[path]=await hash(path);
  }
  for await(const path of walk('dist/'))assets[path.slice(5)]=await hash(path);
  const worker=await readFile(file('dist/sw.js'),'utf8');
  const shell=Number(worker.match(/const version=(\d+),/)?.[1]);
  assert.ok(shell>0);
  for(const path of Object.keys(assets).filter(s=>!s.includes('/')&&/\.(js|html|webmanifest)$/.test(s))){
    for(const [,v] of (await readFile(file('dist/'+path),'utf8')).matchAll(/\?v=(\d+)/g)){
      assert.equal(Number(v),shell,'Stale shell reference: '+path);
    }
  }
  return {version,build,shell,sources,assets};
}
export async function seal(){
  await writeFile(file(manifest),JSON.stringify(await describe(),null,2)+'\n');
}
export async function verify({native=false,copy=false}={}){
  const current=await describe();
  if(!isDeepStrictEqual(current,await json(manifest)))throw Error('Bundle differs from source manifest. Rebuild before packaging.');
  const names=Object.keys(current.assets);
  if(native||copy)for(const platform of ['android/app/src/main/assets/','ios/App/App/']){
    const publicDir=platform+'public/';
    const cfg=await json(platform+'capacitor.config.json');
    delete cfg.packageClassList;
    assert.deepEqual(cfg,await json('capacitor.config.json'));
    for(const name of names){
      const dest=publicDir+name;
      if(copy){
        await mkdir(file(dest.slice(0,dest.lastIndexOf('/')+1)),{recursive:true});
        await copyFile(file('dist/'+name),file(dest));
      }
      assert.equal(await hash(dest),current.assets[name],dest+' has stale bytes');
    }
    for await(const path of walk(publicDir)){
      const name=path.slice(publicDir.length);
      if(name in current.assets)continue;
      if(!['cordova.js','cordova_plugins.js'].includes(name)||(await stat(file(path))).size)throw Error('Unexpected native web file: '+path);
    }
    console.log(platform+': '+names.length+' assets identical, SHA-256');
  }
  console.log('FRAME '+current.version+' build '+current.build+' shell v'+current.shell+' verified');
}
