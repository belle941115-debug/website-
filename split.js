/* Continuous variables produce a new categorical column. Keep the raw code
   in each row, and carry the ordered labels with the variable in projects. */
"use strict";
const Grouping = (() => {
  const modes = {median:"中位數",mean:"平均數",thirds:"三分位數",quarters:"四分位數",
    percentile:"指定百分位數",custom:"自訂切點",width:"等距切分",frequency:"等頻切分"};
  function check(ok,message) { if (!ok) throw Error(message); }
  function plan({source,mode,boundary,parameter}) {
    check(numVars().includes(source),"請選擇數值欄位。若找不到欄位，請先在欄位統計將型態改為數值。");
    check(Object.hasOwn(modes,mode) && ["lower","upper"].includes(boundary),"請確認切分設定。");
    const values = S.rows.map(r => isMiss(r[source]) ? null : Number(r[source]));
    const a = values.filter(Number.isFinite).sort((x,y)=>x-y);
    const invalid = values.filter(x=>x!==null&&!Number.isFinite(x)).length;
    check(a.length>=2 && a[0]!==a.at(-1),"至少需要兩個不同的有效數值才能切分。");
    const at = p => {
      const h=(a.length-1)*p, i=Math.floor(h);
      return a[i]+(h-i)*(a[Math.ceil(h)]-a[i]);
    };
    let cuts;
    if (mode==="median") cuts=[at(.5)];
    else if (mode==="mean") cuts=[mean(a)];
    else if (mode==="percentile" || mode==="custom") {
      const arr=String(parameter??"").trim().split(/[,，、]/).map(v=>v.trim());
      cuts=arr.map(Number);
      check(arr.every(Boolean)&&cuts.every(Number.isFinite)&&cuts.length<=19,"請用逗號分隔 1 至 19 個數值。");
      check(cuts.every((c,i)=>!i||c>cuts[i-1]),"請依小到大輸入，不可重複。");
      if (mode==="percentile") {
        check(cuts.every(c=>c>0&&c<100),"百分位數須大於 0 且小於 100。");
        cuts=cuts.map(c=>at(c/100));
      }
    } else {
      const n=mode==="thirds"?3:mode==="quarters"?4:Number(parameter);
      check(Number.isInteger(n)&&n>=2&&n<=20,"組數須為 2 至 20 的整數。");
      cuts=Array.from({length:n-1},(_,i)=>mode==="width"?a[0]+(a.at(-1)-a[0])*(i+1)/n:at((i+1)/n));
    }
    check(cuts.every(Number.isFinite),"切點超出數值範圍。");
    const lower=boundary==="lower", counts=Array(cuts.length+1).fill(0);
    const indices=values.map(x=>{
      if (!Number.isFinite(x)) return -1;
      const i=cuts.findIndex(c=>lower?x<=c:x<c), j=i<0?cuts.length:i;
      counts[j]++;return j;
    });
    const ranges=counts.map((_,i)=>[
      i?cuts[i-1]+(lower?" < ":" ≤ "):"","x",i<cuts.length?(lower?" ≤ ":" < ")+cuts[i]:""
    ].join(""));
    return {cuts,indices,ranges,counts,valid:a.length,invalid,missing:values.length-a.length-invalid};
  }
  function validate(cfg,p) {
    const {name,groups}=cfg;
    check(name && !["__id","__proto__","prototype","constructor"].includes(name) && !S.vars.some(v=>v.name===name),"請輸入未使用的新欄位名稱，原欄位不會被覆蓋。");
    check(p.counts.every(Boolean),"切點造成空組，請改變等號歸屬、減少組數或調整切點。相同數值會留在同一組。");
    check(groups.length===p.counts.length && groups.every(g=>g.label && !isMiss(g.code)),"每組都需要名稱與編碼，且編碼不可為缺失代碼。");
    for (const k of ["label","code"]) check(new Set(groups.map(g=>g[k])).size===groups.length,"各組的名稱與編碼皆不可重複。");
  }
  function apply(cfg) {
    const p=plan(cfg);validate(cfg,p);
    const {source,name,groups,mode,boundary}=cfg;
    S.rows=S.rows.map((r,i)=>({...r,[name]:p.indices[i]<0?"":groups[p.indices[i]].code}));
    S.vars=[...S.vars,{name,type:"cat",groups}];
    const text=source+" → "+name+" · "+modes[mode]+" "+p.cuts.join("、")+" · 等於切點歸"+(boundary==="lower"?"低":"高")+"組 · "+
      groups.map((g,i)=>g.code+" "+g.label+" "+p.counts[i]+" 人").join("、")+" · 保留全部 "+S.rows.length+" 列";
    const codes=groups.map(g=>pq(g.code)).join(", "), cuts=p.cuts.join(", ");
    return {text,
      R:'d[['+pq(name)+']] <- cut(as.numeric(as.character(d[['+pq(source)+']])), breaks=c(-Inf, '+cuts+', Inf), labels=c('+codes+'), right='+(boundary==="lower"?"TRUE":"FALSE")+', include.lowest=TRUE)',
      Py:'d['+pq(name)+'] = pd.cut(pd.to_numeric(d['+pq(source)+'], errors="coerce"), bins=[-float("inf"), '+cuts+', float("inf")], labels=['+codes+'], right='+(boundary==="lower"?"True":"False")+')'};
  }
  function safeGroups(groups) {
    if (!Array.isArray(groups)||groups.length<2||groups.length>20||!groups.every(g=>typeof g?.code==="string"&&typeof g.label==="string")) return {};
    return {groups:groups.map(({code,label})=>({code,label}))};
  }
  let lastRows, lastSource, cache;
  function refresh() {
    const sel=$("#split-source"), previous=sel.value;
    const names=numVars(), source=names.includes(previous)?previous:names.find(n=>/^msln$/i.test(n))||names[0]||"";
    sel.innerHTML=varOptions("num",source);
    if(lastRows!==S.rows || source!==lastSource) {
      lastRows=S.rows; lastSource=source; cache=null;
      $("#split-done").hidden=true;
      $("#split-editor").hidden=false;
      $("#split-name").value=source?source+"_group":"";
    }
    if ($("#split-tool").open) preview();
  }
  function config() {
    return {source:$("#split-source").value,name:$("#split-name").value.trim(),mode:$("#split-mode").value,
      parameter:$("#split-param").value,boundary:$("#split-boundary").value,
      groups: $$("#split-body tr").map(tr=>({label:tr.querySelector(".group-label").value.trim(),code:tr.querySelector(".group-code").value.trim()}))};
  }
  function preview(reset=false) {
    const cfg=config(), body=$("#split-body"), err=$("#split-error"), submit=$("#split-run");
    const param=$("#split-param"),mode=cfg.mode;
    const prompt={percentile:"百分位數（逗號分隔）",custom:"切點（逗號分隔）",width:"組數",frequency:"組數"}[mode];
    param.parentElement.hidden=!prompt;
    $("#split-param-title").textContent=prompt||"";
    err.hidden=true;submit.disabled=true;
    const key=JSON.stringify([cfg.source,mode,cfg.parameter,cfg.boundary,[...S.missCodes]]);
    try {
      if(cache?.key!==key || reset) {
        cache=null;
        const p=plan(cfg);
        const n=p.counts.length;
        const previous=!reset&&cfg.groups.length===n?cfg.groups:[];
        body.innerHTML=p.counts.map((count,i)=>{
          const label=previous[i]?.label??(n===2?["Low","High"][i]:n===3?["Low","Middle","High"][i]:"Q"+(i+1));
          const code=previous[i]?.code??String(i);
          return '<tr><td><input aria-label="第 '+(i+1)+' 組名稱" class="group-label" maxlength="40" value="'+esc(label)+'"></td><td><input aria-label="第 '+(i+1)+' 組編碼" class="group-code" maxlength="24" value="'+esc(code)+'"></td><td>'+esc(p.ranges[i])+'</td><td>'+count+'</td><td>'+healthPercent(count*100/p.valid)+'</td></tr>';
        }).join("");
        $("#split-overview").textContent=modes[mode]+"切點 "+p.cuts.join("、")+"　有效 "+p.valid+" 筆　缺失 "+p.missing+" 筆　格式錯誤 "+p.invalid+" 筆";
        cache={key,p};
      }
      validate(config(),cache.p);
      submit.disabled=false;
    } catch(e) {
      if(!cache){body.innerHTML="";$("#split-overview").textContent="";}
      err.textContent=e.message;err.hidden=false;
    }
  }
  function init() {
    const tool=$("#split-tool");
    $("#split-mode").innerHTML=Object.entries(modes).map(([k,v])=>'<option value="'+k+'">'+v+'</option>').join("");
    tool.addEventListener("toggle",()=>{if(tool.open) refresh();});
    tool.addEventListener("input",e=>{
      const id=e.target.id;
      if(id==="split-source") {lastSource=e.target.value;$("#split-name").value=lastSource?lastSource+"_group":"";}
      if(id==="split-mode") $("#split-param").value=({percentile:"25, 75",width:"4",frequency:"4"})[e.target.value]||"";
      preview(id==="split-mode"||id==="split-source");
    });
    $("#split-run").onclick=()=>{
      const cfg=config();
      if(!doOp({t:"split",cfg}))return;
      const done=$("#split-done");
      done.querySelector("p").textContent=WORK.stack.at(-1).text;
      done.dataset.group=cfg.name;done.hidden=false;
      $("#split-editor").hidden=true;
      done.scrollIntoView({block:"nearest"});
    };
    $("#split-again").onclick=()=>{
      $("#split-editor").hidden=false;$("#split-done").hidden=true;
      const base=$("#split-source").value+"_group";
      let i=1;
      while(S.vars.some(v=>v.name===(i===1?base:base+"_"+i))) i++;
      $("#split-name").value=i===1?base:base+"_"+i;preview();
    };
    for(const method of ["km","cox"]) $("#split-"+method).onclick=()=>{
      const g=$("#split-done").dataset.group;
      const p=survivalParams(method,g);
      formState={method,p};renderForm();
      $("#m-err").hidden=$("#m-autofix").hidden=true;
      location.hash="analyze";
      setTimeout(()=>$("#m-method").scrollIntoView({block:"center"}),100);
    };
  }
  return {plan,apply,init,refresh,safeGroups};
})();
