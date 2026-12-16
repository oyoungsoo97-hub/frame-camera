// Ideal upright landmarks in image coordinates, explicitly synthetic (not model accuracy).
export function uprightFixture(){const points=Array.from({length:33},()=>({x:.64,y:.4,z:0,visibility:1}));for(const [i,[x,y]] of Object.entries({0:[.64,.25],11:[.58,.35],12:[.70,.35],13:[.56,.48],14:[.72,.48],15:[.56,.60],16:[.72,.60],23:[.60,.60],24:[.68,.60],25:[.60,.74],26:[.68,.74],27:[.60,.88],28:[.68,.88],29:[.60,.89],30:[.68,.89],31:[.59,.90],32:[.69,.90]}))points[i]={x,y,z:0,visibility:1};return points;}
export async function metricFixture(page,{enabled=true,uncertain=false}={}){
 await page.addInitScript(value=>window.__useMetricFixture=value,enabled);
 const raw=uprightFixture();if(uncertain)raw[27].visibility=.6;
 // Test-only module response: override inference at its input boundary, without adding a production hook.
 await page.route('**/*',async route=>{if(!route.request().isNavigationRequest())return route.continue();const response=await route.fetch();let source=await response.text();if(!source.includes('function updateAnalysis(){'))throw Error('Metric fixture boundary changed');source=source.replace('function updateAnalysis(){',`function updateAnalysis(){ if(window.__useMetricFixture&&(state.mode==='demo'||state.mode==='camera')) {state.raw=${JSON.stringify(raw)};window.__metricFixtureApplied=window.__metricFixtureRevision;} `);await route.fulfill({response,body:source});});
}

// Wait for the next analysis pass to consume the new synthetic input. A flag alone
// races the asynchronous model after switching cameras, especially on Linux CI.
export async function setMetricFixture(page,enabled){
 const revision=await page.evaluate(enabled=>{window.__useMetricFixture=enabled;return window.__metricFixtureRevision=(window.__metricFixtureRevision||0)+1;},enabled);
 if(enabled)await page.waitForFunction(revision=>window.__metricFixtureApplied===revision,revision,{timeout:60000});
}
