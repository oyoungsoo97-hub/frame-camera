import {build,transform} from 'esbuild';
import {readFile,writeFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
const root=new URL('../',import.meta.url);
const target=['safari15.4','chrome90'];
const read=file=>readFile(new URL(file,root),'utf8');

async function script(entry,format){
  // Workers and the vision runtime remain independent resources. Keep source
  // identifiers in the camera for the test-only synthetic landmark fixture.
  const result=await build({
    absWorkingDir:fileURLToPath(root),entryPoints:[entry],format,target,write:false,
    bundle:true,external:['./vendor/*'],legalComments:'none',charset:'utf8',
    minifyWhitespace:true,minifySyntax:true,minifyIdentifiers:format==='iife'
  });
  return result.outputFiles[0].text;
}

const early=await script('scripts/launch.js','iife');
const app=await script('dist/app.js','esm');
const styles=await Promise.all(['style','camera','design-system','studio'].map(name=>read('dist/'+name+'.css')));
const css=await transform(styles.join('\n'),{loader:'css',minify:true,target,charset:'utf8'});
const html=(await read('scripts/camera.html'))
  .replace('/* frame:early */',()=>early)
  .replace('/* frame:css */',()=>css.code)
  .replace('/* frame:app */',()=>app);
await writeFile(new URL('dist/index.html',root),html);
