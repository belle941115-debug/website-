const {test}=require("node:test"),assert=require("node:assert/strict");
const vm=require("node:vm"),fs=require("node:fs"),path=require("node:path");
const context=vm.createContext({addEventListener(){}});
const run=code=>vm.runInContext(code,context);
for(const file of ["stat-engine","charts","methods","workspace"])run(fs.readFileSync(path.join(__dirname,"..",file+".js"),"utf8"));
function load(rows,cats=[]){
  context.D=rows;context.cats=cats;
  run('S.rows=D.map(t=>Object.fromEntries(Object.entries(t).map(([k,v])=>[k,String(v)]))); S.vars=Object.keys(D[0]).map(name=>({name,type:cats.includes(name)?"cat":"num"}))');
}
const matrix=[[5,6,5],[6,7,8],[8,7,9],[4,5,6],[2,1,3],[8,8,10],[6,9,5],[3,3,2],[6,4,4],[8,9,8],[1,2,3],[5,6,7]];
const items=["a","b","c"];
function demo(){
  load(matrix.map(([a,b,c],i)=>({a,b,c,g:Math.floor(i/4),t:[1,2,2,2,3,4,4,5,6,7,8,9][i],e:[0,1,1,0,1,1,1,0,0,1,0,1][i],k:+(i<3)})),["g","e","k"]);
}
function analyse(key,p){
  context.params=p;context.key=key;
  return run("requireAnalysisVars(key,params);RUN[key](params)");
}
const close=(x,y,t=1e-6)=>assert.ok(Math.abs(x-y)<t,x+" differs from "+y);
test("every method has a unique library entry and executable implementation",()=>{
  const keys=run("Object.values(AnalysisLibrary.groups).flat()");
  assert.equal(keys.length,37);assert.equal(new Set(keys).size,37);
  assert.deepEqual([...keys].sort(),[...run("Object.keys(METHODS)")].sort());
  assert.ok(run("Object.keys(METHODS).every(k=>typeof RUN[k]==='function')"));
});
test("clinical fixture and synthetic meta-analysis produce reports for all 20 additions",()=>{
  run('const [header,...data]=parseCSV(sampleBioCSV()); S.rows=data.map(row=>Object.fromEntries(header.map((k,i)=>[k,row[i]])));S.vars=header.map(name=>({name,type:inferType(name)}))');
  const initial=run('toCSV()');
  for(const key of run('Object.keys(AnalysisLibrary.extra)')){
    if(key==="meta")continue;
    const p=run("AnalysisLibrary.defaults("+JSON.stringify(key)+")");
    if(key==="psm"){p.t="性別";p.positive="女";}
    const result=analyse(key,p);
    assert.ok(result.tables.length&&result.charts.length&&result.n>0,key);
    assert.doesNotMatch(result.headline+result.charts.join("")+result.tables.join(""),/NaN|Infinity|undefined/,key);
    if(key==="psm"){
      const pairs=result.metrics.pairs;
      assert.equal(new Set(pairs.flat()).size,2*pairs.length);
      assert.ok(pairs.length>0);
    }
    if(key==="efa"){
      const two=analyse("efa",{...p,k:2}).metrics;
      two.L.forEach((row,j)=>close(row.reduce((s,v)=>s+v*v,0),two.common[j]));
    }
  }
  assert.equal(run("toCSV()"),initial);
});
// Independent reference values from scipy.stats, NumPy and direct partial likelihood minimization.
test("sample summaries, frequency, exact binomial and missing rows",()=>{
  demo();close(analyse("oneprop",{x:"k",positive:"1",p0:.4}).metrics.p,.383549575168);
  run('S.rows[0].a="NA";S.rows[1].a="bad";');
  const result=analyse("summary",{y:"a"});
  assert.equal(result.n,10);close(result.metrics.mean,5.1);close(result.metrics.median,5.5);
  assert.match(analyse("frequency",{x:"a"}).tables[0],/20.00%/);
  run("S.vars[0].excluded=true");assert.throws(()=>analyse("summary",{y:"a"}),/暫不分析/);
});
test("Friedman ties and two ICC definitions",()=>{
  demo();close(analyse("friedman",{items}).metrics.q,2.6511627906976742);
  close(analyse("icc",{items,model:"a"}).metrics.single,.817391304347826);
  close(analyse("icc",{items,model:"c"}).metrics.single,.8196591359492666);
});
test("PCA eigenvalues and multivariate group test",()=>{
  demo();const p=analyse("pca",{items,k:2}).metrics;
  [2.65116092,.23061694,.11822214].forEach((v,i)=>close(p.eig[i],v));
  const m=analyse("manova",{g:"g",items}).metrics;
  close(m.V,.15703251547340974);close(m.lambda,.8442087674129142);
  assert.equal(m.df1,6);assert.equal(m.df2,16);
});
test("Cox risk sets retain same-time censoring under Breslow ties",()=>{
  demo();const p={time:"t",event:"e",positive:"1",pred:["a","b"]};
  const m=analyse("cox",p).metrics;
  close(m.rows[0].b,.26256844);close(m.rows[1].b,-.01954817);close(m.lr,1.7123184006790204);
  run('S.rows.reverse()');close(analyse("cox",p).metrics.lr,m.lr);
  assert.throws(()=>analyse("cox",{...p,positive:"unknown"}),/兩個類別/);
});
test("mediation decomposition, deterministic bootstrap and moderation coefficient",()=>{
  demo();const p={x:"a",m:"b",y:"c"},m=analyse("mediation",p).metrics;
  close(m.ab.est,.1880864766168759);close(m.ab.est+m.direct,m.total);
  close(m.ab.lo,analyse("mediation",p).metrics.ab.lo);close(analyse("moderation",p).metrics.rows[3].est,.06207452874312226);
});
test("inverse variance meta-analysis and invalid standard errors",()=>{
  load([.2,-.1,.9,.5].map((effect,i)=>({effect,se:[.12,.18,.3,.16][i]})));
  const p={effect:"effect",se:"se"},result=analyse("meta",p),m=result.metrics;
  close(m.fixed,.26802973977695166);close(m.Q,11.041408508880629);
  close(m.tau,.07950420700580885);close(m.random,.3229492576516302);
  assert.doesNotMatch(result.charts[0],/NaN|Infinity/);
  run('S.rows[0].se="0"');assert.throws(()=>analyse("meta",p),/標準誤/);
});
test("paired agreement, discrepant coding, repeated fields and non-identifiable predictors",()=>{
  load([{a:1,b:1},{a:1,b:2},{a:2,b:2},{a:2,b:2}]);
  close(analyse("bland",{a:"a",b:"b"}).metrics.bias,-.25);
  close(analyse("kappa",{a:"a",b:"b"}).metrics.kappa,.5);
  assert.throws(()=>analyse("kappa",{a:"a",b:"a"}),/不同欄位/);
  demo();run("S.rows.forEach(t=>t.b=t.a)");
  assert.throws(()=>analyse("cox",{time:"t",event:"e",positive:"1",pred:["a","b"]}),/共線/);
});
