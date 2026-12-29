import {createServer} from 'node:http';import {readFile,mkdir} from 'node:fs/promises';import {resolve,extname,sep} from 'node:path';import {spawn} from 'node:child_process';
const root=resolve('dist'),out=resolve(process.env.FRAME_TEST_OUTPUT||'artifacts/browser'),engine=process.argv[2]||'all';
if(!['all','chromium','webkit'].includes(engine))throw Error('Use chromium, webkit or all');
const mime={'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.json':'application/json','.webmanifest':'application/manifest+json','.wasm':'application/wasm','.jpg':'image/jpeg','.png':'image/png','.svg':'image/svg+xml','.task':'application/octet-stream'};
const server=createServer(async(req,res)=>{try{const pathname=decodeURIComponent(new URL(req.url,'http://localhost').pathname);if(!pathname.startsWith('/frame-camera/')){res.writeHead(404).end();return;}const target=resolve(root,'.'+pathname.slice('/frame-camera'.length)+(pathname.endsWith('/')?'index.html':''));if(!target.startsWith(root+sep)){res.writeHead(403).end();return;}const data=await readFile(target);res.writeHead(200,{'Content-Type':mime[extname(target)]||'application/octet-stream','Cache-Control':'no-store'});res.end(data);}catch{res.writeHead(404).end();}});
await new Promise(r=>server.listen(0,'127.0.0.1',r));const url=`http://127.0.0.1:${server.address().port}/frame-camera/`;
const suites=['camera-first','lenses-tracking','auto-language','instant','quality-accessibility','studio','recovery','composition'].filter(name=>!process.env.FRAME_ONLY_SUITE||name===process.env.FRAME_ONLY_SUITE);if(!suites.length){server.close();throw Error('Unknown browser suite');}let failed=false;
// The first four legacy suites can set exitCode after catching their
// own exceptions. Report only public scenario names and counts. Keep page
// text, thrown values, screenshots and paths out of commit annotations.
const reports={
  'camera-first':'browser-test-results.json','lenses-tracking':'lens-test-results.json',
  'auto-language':'language-test-results.json','quality-accessibility':'quality-results.json'
};
async function failureSummary(suite,output){
  if(!reports[suite])return 'Browser suite failed';
  try{
    const report=JSON.parse(await readFile(resolve(output,reports[suite]),'utf8'));
    const source=await readFile(resolve('tests/browser',suite+'.mjs'),'utf8');
    const names=report.results.filter(r=>r.passed===false).map(({name})=>
      typeof name==='string'&&source.includes("('"+name+"',")?
        name.replace(/[^a-zA-Z0-9 .-]/g,' ').slice(0,115):'Unnamed scenario');
    const issues=report.errors?.length||0;
    return [names.slice(0,3).join(' / '),issues?issues+' page errors':''].filter(Boolean).join(' - ')||'Browser suite failed';
  }catch{return 'Browser suite exited without a readable report';}
}
try{
  for(const browser of engine==='all'?['chromium','webkit']:[engine])for(const suite of suites){
    const output=resolve(out,browser,suite);
    await mkdir(output,{recursive:true});
    console.log(`Running ${browser}: ${suite}`);
    const code=await new Promise(resolve=>{
      const child=spawn(process.execPath,['--import','./scripts/qa/browser-diagnostics.mjs',`tests/browser/${suite}.mjs`],{
        stdio:'inherit',env:{...process.env,FRAME_WEBKIT:browser==='webkit'?'1':'0',FRAME_TEST_URL:url,FRAME_TEST_OUTPUT:output}
      });
      const timeout=setTimeout(()=>child.kill('SIGTERM'),8*60*1000);
      child.on('error',()=>{clearTimeout(timeout);resolve(1);});
      child.on('exit',code=>{clearTimeout(timeout);resolve(code??1);});
    });
    if(code){
      failed=true;
      const summary=await failureSummary(suite,output);
      const note=`${browser} ${suite} - ${summary}`;
      console.error(process.env.GITHUB_ACTIONS==='true'?
        `::error file=tests/browser/${suite}.mjs,title=Browser checks::${note}`:note);
    }
  }
}finally{server.close();}
if(failed)process.exitCode=1;
