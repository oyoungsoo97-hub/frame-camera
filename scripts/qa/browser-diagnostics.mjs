// Surface the failed assertion's location on the commit, even if the viewer
// cannot read the Actions logs. Do not copy stack contents, input or pixels.
if(process.env.GITHUB_ACTIONS==='true'){
  process.on('uncaughtExceptionMonitor',error=>{
    const frame=String(error?.stack).match(/tests\/browser\/([a-z-]+\.mjs):(\d+):\d+/);
    if(!frame)return;
    const kind=String(error?.name??'Error').replace(/[^a-zA-Z0-9_]/g,'').slice(0,48);
    const engine=process.env.FRAME_WEBKIT==='1'?'WebKit':'Chromium';
    console.error(`::error file=tests/browser/${frame[1]},line=${frame[2]},title=${engine} browser test::${kind} in ${frame[1]} at line ${frame[2]}`);
  });
}
