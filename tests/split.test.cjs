const {test}=require('node:test');
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const ctx=vm.createContext({addEventListener(){}});
const run=code=>vm.runInContext(code,ctx);
for(const file of ['stat-engine','charts','methods','missing-data','workspace','split'])
  run(fs.readFileSync(path.join(__dirname,'..',file+'.js'),'utf8'));
function load(x) {
  ctx.data=x;
  run(`S.vars=[{name:"MSLN",type:"num"},{name:"time",type:"num"},{name:"os",type:"cat"}];
    S.rows=data.map((v,i)=>({MSLN:String(v),time:String([5,6,9,4,2,12,4,9,3,2,1,8][i]),os:[1,4,9,11].includes(i)?"0:LIVING":"1:DECEASED"}));
    S.missCodes=new Set(["-99"])`);
  ctx.cfg={source:"MSLN",name:"MSLN_group",mode:"median",boundary:"lower",groups:[{code:"0",label:"Low"},{code:"1",label:"High"}]};
}
test('all eight cut methods, including multiple boundaries',()=>{
  load([1,2,3,4,5,6,7,8,9,10,11,12]);
  for (const [mode,parameter,expected] of [
    ["median","",[6,6]],["mean","",[6,6]],["thirds","",[4,4,4]],["quarters","",[3,3,3,3]],
    ["percentile","25，50,75",[3,3,3,3]],["custom","3,9",[3,6,3]],["width","6",[2,2,2,2,2,2]],["frequency","3",[4,4,4]]
  ]) {
    Object.assign(ctx.cfg,{mode,parameter});
    assert.deepEqual([...run('Grouping.plan(cfg).counts')],expected);
  }
  load([1,2,3,4,5,100]);
  assert.deepEqual([...run('Grouping.plan({...cfg,mode:"mean"}).counts')],[5,1]);
});
test('tied values stay together, invalid cells remain blank and source is unchanged',()=>{
  load([1,2,2,2,3,'NA','',-99,'wrong']);
  const before=run('S.rows');
  assert.deepEqual([...run('Grouping.plan(cfg).counts')],[4,1]);
  assert.deepEqual([...run('Grouping.plan({...cfg,boundary:"upper"}).counts')],[1,4]);
  run('Grouping.apply(cfg)');
  assert.deepEqual([...run('S.rows.map(r=>r.MSLN_group)')],["0","0","0","0","1","","","",""]);
  assert.deepEqual(run('S.rows.map(r=>r.MSLN)'),before.map(r=>r.MSLN));
  assert.equal(run('varType("MSLN_group")'),'cat');
  assert.throws(()=>run('Grouping.apply(cfg)'),/覆蓋/);
});
test('refuse empty groups, bad cuts and ambiguous codes without mutating rows',()=>{
  load([1,1,1,1,2]);
  const before=run('S.rows');
  for(const patch of [{mode:"quarters"},{mode:"width",parameter:"2.5"},{mode:"custom",parameter:"1,1"},{mode:"percentile",parameter:"100"},{name:"MSLN"},{name:"__id"},{groups:[{code:"0",label:"a"},{code:"0",label:"b"}]},{groups:[{code:"-99",label:"a"},{code:"1",label:"b"}]}]){
    ctx.patch=patch;
    assert.throws(()=>run('Grouping.apply({...cfg,...patch})'));
    assert.equal(run('S.rows'),before);
  }
});
test('custom group labels, textual status, reference reversal and log-rank',()=>{
  load([2,3,4,1,8,6,10,7,12,5,11,9]);
  ctx.cfg.groups=[{code:"Z",label:"Low"},{code:"A",label:"High"}];
  run('Grouping.apply(cfg)');
  assert.deepEqual([...run('levels("MSLN_group")')],["Z","A"]);
  ctx.p={time:"time",event:"os",positive:"1:DECEASED",g:"MSLN_group"};
  const km=run('requireAnalysisVars("km",p);RUN.km(p)');
  assert.match(km.apa,/事件數 = 8/);
  assert.match(km.headline,/\.260/);
  assert.match(km.charts[0],/High \(A\)/);
  assert.throws(()=>run('RUN.km({...p,positive:"invalid"})'),/事件發生值/);
  ctx.p={...ctx.p,pred:["MSLN_group"],reference:"Z"};
  const fit=run('requireAnalysisVars("cox",p);RUN.cox(p)');
  assert.match(fit.headline,/參照 Low \(Z\).*HR = 2.155.*\.318/);
  const inv=run('RUN.cox({...p,reference:"A"})');
  assert.ok(Math.abs(fit.metrics.rows[0].est*inv.metrics.rows[0].est-1)<1e-8);
  assert.throws(()=>run('RUN.cox({...p,reference:"absent"})'),/參考組/);
});
test('group codes and labels round trip in a saved project',()=>{
  load([1,2,3,4]);
  run('Grouping.apply(cfg)');
  const restored=run(`validateWorkspace({id:"test",name:"demo",format:"bionova-workspace",version:1,state:{
    vars:S.vars,rows:S.rows,results:[],missCodes:[],log:[],formState:{method:"cox",p:{reference:"0"}}
  }})`);
  assert.equal(restored.state.vars.at(-1).groups[0].label,'Low');
  assert.equal(restored.state.formState.p.reference,"0");
});
