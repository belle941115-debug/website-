/* Additional statistical procedures. Inputs always refer to the current analysis scope. */
"use strict";
const AnalysisLibrary=(()=>{
  const seq=(n,f)=>Array.from({length:n},(_,i)=>f(i));
  const check=(ok,msg)=>{if(!ok)throw Error(msg);};
  const number=(k,label,def)=>({k,label,input:"number",def});
  const select=(k,label,choices)=>({k,label,choices});
  const field=(k,label,type="num",multi=false,optional=false)=>({k,label,type,multi,optional});
  const binary=(from,label="指定陽性／成功類別")=>({k:"positive",label,from});
  const y=field("y","數值欄位"), g=field("g","分組欄位","any"), items=field("items","數值欄位（可複選）","num",true);
  const category=field("x","類別欄位","any"),pair=[field("a","第一次／方法 A","any"),field("b","第二次／方法 B","any")];
  const extra={}, groups={
    "基礎統計":["summary","frequency","groupSummary","cross","normal","oneprop","twoprop","gof","desc"],
    "平均數與組間比較":["onesamp","ttest","paired","anova","twoway","ancova","manova","rm","friedman"],
    "臨床研究與實證":["km","cox","roc","psm","meta"],
    "類別與測量一致性":["chisq","mcnemar","bland","icc","kappa"],
    "相關與迴歸":["corr","linreg","logreg","mediation","moderation"],
    "量表與降維":["reliab","pca","efa","cfa"]
  };
  const fmt=v=>Number.isFinite(v)&&v!==0&&(Math.abs(v)<.001||Math.abs(v)>1e7)?v.toExponential(3):fx(v,3);
  const pct=v=>fx(100*v,2)+"%", ci=(l,h)=>"["+fmt(l)+", "+fmt(h)+"]";
  const table=(cap,h,body,note="")=>tbl(h.map(esc),body.map(r=>r.map(esc)),{cap:esc(cap),note:esc(note)});
  const values=(r,k)=>r.map(t=>+t[k]), sq=x=>x*x, ss=x=>sum(x.map(sq));
  const cols=X=>X[0].map((_,j)=>X.map(r=>r[j]));
  const zscore=x=>{const a=mean(x),s=sd(x);check(s>0&&isFinite(s),"數值欄位沒有變異或超出計算範圍。");return x.map(v=>(v-a)/s);};
  function define(key,name,fields,help,calc) {
    extra[key]=METHODS[key]={name,fields,help};
    RUN[key]=params=>{
      const p={...params}, names=[];
      for(const f of fields) {
        const v=p[f.k];
        if(f.reference) continue;
        if(f.input) {
          p[f.k]=v==null?f.def:+v;check(v!==""&&isFinite(p[f.k]),"請確認「"+f.label+"」。");
        } else if(f.choices) {
          p[f.k]=v??f.choices[0][0];check(f.choices.some(c=>c[0]===p[f.k]),"請確認「"+f.label+"」。");
        } else if(f.from) check(typeof v==="string"&&v!=="","請選擇「"+f.label+"」。");
        else {
          const list=f.multi?v:[v];
          if(!v&&f.optional)continue;
          check(Array.isArray(list)&&list.length&&list.every(n=>n&&analysisVars().some(t=>t.name===n&&(f.type==="any"||t.type===f.type))),"請選擇「"+f.label+"」，並確認資料型態與分析範圍。");
          names.push(...list);
        }
      }
      check(new Set(names).size===names.length,"不同角色請選不同欄位，避免將變數與自己比較。");
      const rows=cases(names), n=rows.length;
      check(n>0,"所選欄位沒有完整有效的資料列。");
      for(const f of fields.filter(f=>f.from)){
        const lv=levels(p[f.from],rows);
        check(lv.length===2&&lv.includes(p.positive),"完整資料中必須恰有兩個類別，請確認指定的事件或陽性值。");
      }
      const out=calc(p,rows,n);
      const info=out.note||help;
      return {title:name+" · "+(names.length>6?names.slice(0,3).join("、")+" 等 "+names.length+" 欄":names.join("、")),vars:names,n,headline:out.text,apa:out.apa||out.text,
        checks:[{s:"info",name:"分析範圍",text:"共 "+S.rows.length+" 列，使用 "+n+" 列完整有效資料，未改動原始資料。"},
          {s:out.warn?"warn":"info",name:"解讀提醒",text:esc(info)}],
        charts:out.charts||[],tables:out.tables,code:{},metrics:out.metrics||{},plan:esc(info)};
    };
  }
  function defaults(method){
    const ns=numVars(), cs=catVars(), bin=cs.filter(n=>levels(n).length===2);
    const bio=["年齡","BMI","基準期HbA1c","第8週HbA1c","第16週HbA1c","追蹤月數"].every(k=>ns.includes(k))&&cs.includes("療程組別");
    const [a,b,c]=bio?["基準期HbA1c","第8週HbA1c","第16週HbA1c"]:ns;
    const group=bio?"療程組別":cs.find(t=>levels(t).length<=15)||cs[0],x=bio?"血糖達標":bin[0],event=bio?"事件發生":bin[0];
    const z=bio?"年齡":c;
    const choose=k=>k&&levels(k).find(v=>["是","1","yes","true"].includes(v.toLowerCase()))||"";
    const multi=bio?ns.filter(v=>/^(依從性|耐受度)/.test(v)):ns.slice(0,5);
    const opt={
      summary:{y:bio?z:a},frequency:{x:group||a},groupSummary:{y:a,g:group},normal:{y:a},cross:{a:group,b:x},gof:{x:group},
      oneprop:{x,positive:choose(x)},twoprop:{x,g:bin.find(v=>v!==x),positive:choose(x)},
      bland:{a,b},kappa:{a:bio?"前測達標":bin[1],b:x},
      friedman:{items:[a,b,c]},icc:{items:[a,b,c]},manova:{g:group,items:[a,b]},pca:{items:multi},efa:{items:multi},
      cox:{time:bio?"追蹤月數":a,event,positive:choose(event),pred:bio?[group,"年齡"]:[b]},
      mediation:{x:a,m:b,y:c},moderation:{x:a,m:z,y:b},
      psm:{t:bin.find(v=>/^(處置|介入|treatment|treated)$/i.test(v)),positive:"",pred:bio?["年齡","BMI",a]:[]},
      meta:{study:cs.find(n=>/^(study|研究名稱)$/i.test(n)),effect:[...ns,...cs].find(n=>/^(yi|effect|效果量|loghr)$/i.test(n)),se:[...ns,...cs].find(n=>/^(sei?|標準誤|stderr)$/i.test(n))}
    }[method]||{};
    return opt;
  }
  function basic(a){
    const counts=new Map();
    for(const v of a) counts.set(v,(counts.get(v)||0)+1);
    const top=Math.max(...counts.values()), modes=[...counts].filter(e=>e[1]===top).map(e=>e[0]);
    const q=p=>quant(a,p), [lo,hi]=meanCI(a);
    return [a.length,fmt(sum(a)),fmt(mean(a)),fmt(q(.5)),top===1?"無重複值":modes.join("、"),fmt(sd(a)),fmt(vari(a)),fmt(sd(a)/Math.sqrt(a.length)),fmt(q(0)),fmt(q(1)),fmt(q(1)-q(0)),fmt(q(.25)),fmt(q(.75)),fmt(q(.75)-q(.25)),a.length>1?ci(lo,hi):"—"];
  }
  const labels=["有效筆數","總和","平均數","中位數","眾數","樣本標準差 SD","樣本變異數","標準誤 SE","最小值","最大值","全距","第一四分位數 Q1","第三四分位數 Q3","四分位距 IQR","平均數 95% CI"];
  define("summary","基本統計（平均數、中位數、眾數、標準差）",[y],"選一欄查看集中趨勢、離散程度與百分位數。標準差用 n − 1 作分母，信賴區間採 t 分布。",(p,r,n)=>{
    const a=values(r,p.y),s=basic(a),ps=[5,10,25,50,75,90,95];
    return {text:esc(p.y)+" 共 "+n+" 筆，平均數 "+s[2]+"，中位數 "+s[3]+"，標準差 "+s[5]+"。",
      tables:[table(p.y,["指標","值"],labels.map((k,i)=>[k,s[i]])),table("百分位數",ps.map(q=>"P"+q),[ps.map(q=>fmt(quant(a,q/100)))])],
      charts:n>1?[fig(svgHist(a,p.y),"長條代表各區間的觀察次數。")]:[],metrics:{mean:mean(a),median:quant(a,.5)}};
  });
  function byGroup(r,g,k){
    const lv=levels(g,r);check(lv.length<=100,"分組超過 100 類，請確認是否選到識別碼。");
    return {lv,sets:lv.map(l=>values(r.filter(t=>t[g]===l),k))};
  }
  define("groupSummary","分組摘要（平均數、標準差與四分位數）",[g,y],"依組別比較數值分布，實際組間差異請另做適合的檢定。",(p,r)=>{
    const {lv,sets}=byGroup(r,p.g,p.y),s=sets.map(basic);
    return {text:esc(p.y)+" 依 "+esc(p.g)+" 分為 "+lv.length+" 組。",tables:[table(p.y,["指標",...lv],labels.map((k,i)=>[k,...s.map(u=>u[i])]))],
      charts:lv.length<=15?[fig(svgGroups(sets,lv,p.y,p.g),"分組分布與樣本數。")]:[]};
  });
  function freq(p,r,n){
    const lv=levels(p.x,r), cnt=new Map(); for(const row of r)cnt.set(row[p.x],(cnt.get(row[p.x])||0)+1);
    const counts=lv.map(k=>cnt.get(k));let total=0;
    return {lv,counts,tables:[table("次數分配",["類別","次數","占全部列","有效百分比","累積有效百分比"],lv.map((l,i)=>[l,counts[i],pct(counts[i]/S.rows.length),pct(counts[i]/n),pct((total+=counts[i])/n)]),"累積比例依表列順序計算。")],
      charts:lv.length<=30?[fig(svgBars(lv,counts,p.x),"百分比以有效筆數為分母。")]:[]};
  }
  define("frequency","次數分配與百分比（含累積百分比）",[category],"統計每個值出現幾次，以及占全部和有效資料的比例。",(p,r,n)=>({...freq(p,r,n),text:esc(p.x)+" 共 "+levels(p.x,r).length+" 類，未納入 "+(S.rows.length-n)+" 筆。"}));
  define("gof","卡方適合度檢定（等比例）",[category],"檢驗觀察到的各類別是否等比例。若預期有完全未出現的類別，請勿使用此模式。",(p,r,n)=>{
    const f=freq(p,r,n),k=f.lv.length,e=n/k;check(k>1,"至少需兩類。");
    const q=sum(f.counts.map(c=>sq(c-e)/e));
    return {...f,text:"假設每類期望次數為 "+fmt(e)+"，χ²("+ (k-1)+") = "+fmt(q)+"，"+pEq(pChi(q,k-1))+"。",warn:e<5,note:e<5?"期望次數小於 5，卡方近似可能不可靠。僅含觀察到的類別。":null,metrics:{chi:q}};
  });
  function contingency(a,b,r,same=false){
    let A=levels(a,r), B=levels(b,r);
    if(same) A=B=[...new Set([...A,...B])];
    check(A.length*B.length<=2500,"類別組合太多，請確認是否選到識別碼。");
    const O=A.map(()=>B.map(()=>0));for(const t of r)O[A.indexOf(t[a])][B.indexOf(t[b])]++;
    const C=cols(O).map(sum);
    return {A,B,O,tables:[table(a+" × "+b,[a,...B,"合計"],[...O.map((row,i)=>[A[i],...row.map((c,j)=>c+"（"+(sum(row)?pct(c/sum(row)):"—")+" / "+(C[j]?pct(c/C[j]):"—")+"）"),sum(row)]),["合計",...C,r.length]],"各格為次數（橫列百分比 / 直欄百分比）。")],
      charts:A.length<=20&&B.length<=8?[fig(svgStack(O,A,B,a,b),"每一橫列合計 100%，無觀察值者留白。")]:[]};
  }
  define("cross","交叉表（次數、列百分比與欄百分比）",[field("a","列變數","any"),field("b","欄變數","any")],"兩個類別變數的交叉統計，不做推論檢定。",(p,r,n)=>({...contingency(p.a,p.b,r),text:esc(p.a)+" 與 "+esc(p.b)+" 共 "+n+" 筆有效配對。"}));
  define("normal","常態性檢定與 Q–Q 圖",[y],"至少 20 筆採 D’Agostino–Pearson 檢定，8–19 筆僅檢定偏態。未顯著不代表已證明常態。",(p,r,n)=>{
    const a=values(r,p.y);check(n>=3&&sd(a)>0,"至少需要 3 筆有變異的資料。");const t=normTest(a);
    return {text:esc(p.y)+" · "+(t.p==null?esc(t.detail):t.name+"，"+t.sym+" = "+fmt(t.stat)+"，"+pEq(t.p)+"。"),
      tables:[table("分布",["n","偏態","超額峰度"],[[n,fmt(skewness(a)),fmt(kurtosis(a))]])],charts:[fig(svgQQ(a,p.y),"觀察分位數與理論常態分位數。")]};
  });
  const wilson=(k,n)=>{const z=1.959964,p=k/n,s=1+z*z/n,m=(p+z*z/(2*n))/s,d=z*Math.sqrt(p*(1-p)/n+z*z/(4*n*n))/s;return ci(m-d,m+d);};
  define("oneprop","單一比例檢定（精確二項）",[category,binary("x"),number("p0","虛無假設比例（0 到 1）",.5)],"二元資料，雙尾精確二項檢定。比例信賴區間採 Wilson 法。",(p,r,n)=>{
    const h=p.p0;check(h>0&&h<1,"假設比例必須大於 0 且小於 1。");
    const k=r.filter(t=>t[p.x]===p.positive).length;
    const lp=j=>lgamma(n+1)-lgamma(j+1)-lgamma(n-j+1)+j*Math.log(h)+(n-j)*Math.log1p(-h);
    let prob=0;const cut=lp(k)+1e-8;for(let i=0;i<=n;i++){const l=lp(i);if(l<=cut)prob+=Math.exp(l);}
    prob=Math.min(1,prob);
    return {text:esc(p.positive)+" 占 "+pct(k/n)+"，雙尾精確檢定 "+pEq(prob)+"。",tables:[table(p.x,["指定類別","次數","分母","比例","95% CI","假設比例"],[[p.positive,k,n,fmt(k/n),wilson(k,n),h]])],charts:freq(p,r,n).charts,metrics:{p:prob}};
  });
  define("twoprop","兩獨立樣本比例 Z 檢定",[g,category,binary("x")],"兩獨立組的雙尾合併比例 Z 檢定。若為同一人前後測，請用 McNemar。",(p,r,n)=>{
    const f=contingency(p.g,p.x,r),j=f.B.indexOf(p.positive);check(f.A.length===2,"分組欄位必須恰有兩組。");
    const N=f.O.map(sum),K=f.O.map(row=>row[j]),h=sum(K)/n,d=K[0]/N[0]-K[1]/N[1],z=d/Math.sqrt(h*(1-h)*(1/N[0]+1/N[1])),small=N.some(v=>Math.min(h,1-h)*v<5);
    return {...f,text:esc(p.positive)+" 的比例差（"+esc(f.A.join(" − "))+"）為 "+fx(d*100,2)+" 個百分點，z = "+fmt(z)+"，"+pEq(pChi(z*z,1))+"。",
      tables:[table(p.x+" = "+p.positive,["組別","比例","Wilson 95% CI"],K.map((k,i)=>[f.A[i],fmt(k/N[i]),wilson(k,N[i])])),...f.tables],warn:small,note:small?"期望次數偏小，建議改看 Fisher 精確檢定。":null,metrics:{z}};
  });
  // Horizontal estimate plots use the same editable SVG labels as the other charts.
  function estimates(rows,label,ref=0) {
    const W=560,H=55+rows.length*28,m={l:145,r:22,t:10,b:42};
    const x=lin(Math.min(ref,...rows.map(d=>d.lo)),Math.max(ref,...rows.map(d=>d.hi)),m.l,W-m.r);
    let s=svgOpen(W,H,label)+xAxis(x,m,H)+'<line class="refline" stroke-dasharray="4 4" x1="'+x(ref)+'" x2="'+x(ref)+'" y1="6" y2="'+(H-m.b)+'"/>';
    rows.forEach(({name,lo,hi,est},i)=>{
      const y=19+i*28;
      s+='<text class="lbl" text-anchor="end" x="135" y="'+(y+4)+'">'+esc(name)+'</text><line x1="'+x(lo)+'" x2="'+x(hi)+'" y1="'+y+'" y2="'+y+'" stroke="var(--c1)" stroke-width="1.8"/><circle cx="'+x(est)+'" cy="'+y+'" r="4" fill="var(--c1)"><title>'+fmt(est)+'</title></circle>';
    });
    return s+'<text class="ttl" x="340" y="'+(H-6)+'" text-anchor="middle">'+esc(label)+'</text></svg>';
  }
  function scatterWithLines(x,y,xlabel,ylabel,lines) {
    const m={l:68,r:20,t:18,b:48},W=560,H=320;
    const xs=lin(Math.min(...x),Math.max(...x),m.l,W-m.r),ys=lin(Math.min(...y,...lines),Math.max(...y,...lines),H-m.b,m.t);
    let svg=svgOpen(W,H,ylabel)+yAxis(ys,m,W)+xAxis(xs,m,H)+verticalTitle(ylabel,145);
    svg+=lines.map((v,i)=>'<line stroke="'+col(i?1:0)+'" stroke-width="1.6" stroke-dasharray="'+(i?"6 4":"none")+'" x1="68" x2="540" y1="'+ys(v)+'" y2="'+ys(v)+'"/>').join("");
    svg+=x.map((v,i)=>'<circle cx="'+xs(v)+'" cy="'+ys(y[i])+'" r="3" fill="var(--c1)" opacity=".7"/>').join("");
    return svg+'<text class="ttl" x="304" y="314" text-anchor="middle">'+esc(xlabel)+'</text></svg>';
  }
  define("bland","Bland–Altman 一致性分析",[field("a","方法 A"),field("b","方法 B")],"同一受試者的兩種測量，單位須一致。差值應近似常態，請依研究需求判斷界限是否可接受。",(p,r,n)=>{
    check(n>=3,"至少需要 3 組配對。");
    const d=r.map(t=>t[p.a]-t[p.b]),x=r.map(t=>(+t[p.a]+ +t[p.b])/2),bias=mean(d),s=sd(d),lo=bias-1.96*s,hi=bias+1.96*s;
    return {text:esc(p.a)+" − "+esc(p.b)+" 平均偏差 "+fmt(bias)+"，95% 一致性界限 "+ci(lo,hi)+"。",
      tables:[table("差值摘要",["配對數","平均偏差","偏差 95% CI","差值 SD","下限","上限"],[[n,fmt(bias),ci(...meanCI(d)),fmt(s),fmt(lo),fmt(hi)]])],
      charts:[fig(scatterWithLines(x,d,"兩種測量的平均值","差值（A − B）",[bias,lo,hi]),"實線為平均偏差，虛線為平均偏差 ± 1.96 SD。")],metrics:{bias,lo,hi}};
  });
  define("kappa","Cohen’s Kappa 類別一致性",pair,"兩位評分者使用相同分類代碼。採未加權 κ，先核對兩欄的類別意義。",(p,r,n)=>{
    const f=contingency(p.a,p.b,r,true),O=f.O,C=cols(O).map(sum),R=O.map(sum);
    check(f.A.some((_,i)=>C[i]&&R[i]),"兩欄沒有相同的類別代碼，請先核對。");
    const po=sum(O.map((row,i)=>row[i]))/n,pe=dot(C,R)/n**2;
    check(pe<1,"兩欄皆為同一類，無法估計 κ。");
    const k=(po-pe)/(1-pe);
    return {...f,text:"兩欄觀察一致率 "+pct(po)+"，Cohen’s κ = "+fmt(k)+"。",tables:[table("一致性",["配對數","觀察一致率","機會一致率","κ"],[[n,pct(po),pct(pe),fmt(k)]]),...f.tables],metrics:{kappa:k}};
  });
  function repeated(p,r,n,min) {
    check(n>=3&&p.items.length>=min,"至少需要 3 位受試者和 "+min+" 個測量欄位。");
    return r.map(t=>p.items.map(v=>+t[v]));
  }
  define("icc","組內相關係數 ICC",[items,select("model","估計方式",[["a","ICC(2,1) 雙向隨機／絕對一致"],["c","ICC(3,1) 雙向混合／一致性"],["one","ICC(1,1) 單向隨機"]])],"每列一位受試者，每欄一位評分者或一次測量。列出單次測量及所有測量平均的信度。",(p,r,n)=>{
    const X=repeated(p,r,n,2),k=p.items.length,M=X.map(mean),Y=cols(X),G=mean(M);
    const B=k*vari(M),J=n*vari(Y.map(mean)),W=mean(X.map(vari));
    const E=sum(Y.map(a=>{const m=mean(a);return sum(a.map((v,i)=>sq(v-M[i]-m+G)));}))/((n-1)*(k-1));
    const err=p.model==="one"?W:E,adj=p.model==="a"?(J-E)/n:0;
    const single=(B-err)/(B+(k-1)*err+k*adj),avg=(B-err)/(B+adj);
    check(isFinite(single),"無法估計 ICC，請檢查資料變異。");
    const id={a:2,c:3,one:1}[p.model];
    return {text:"ICC("+id+",1) = "+fmt(single)+"，ICC("+id+","+k+") = "+fmt(avg)+"。",tables:[table("信度估計",["模型","人數","評分者數","單次","平均"],[["ICC("+id+")",n,k,fmt(single),fmt(avg)]]),table("均方",["受試者間","評分者間","受試者內","雙向殘差"],[[B,J,W,E].map(fmt)])],
      charts:k<=12?[fig(svgGroups(Y,p.items,"評分","測量欄位"),"各欄數值分布，信度請參見 ICC 表。")]:[],metrics:{single,avg}};
  });
  define("friedman","Friedman 重複測量無母數檢定",[items],"同一受試者至少三次測量。採同順位校正和卡方近似，小樣本時請謹慎解讀。",(p,r,n)=>{
    const X=repeated(p,r,n,3),k=p.items.length,R=cols(X.map(ranks)).map(mean),adj=1-sum(X.map(tieSum))/(n*(k**3-k));
    check(adj>0,"所有個案內的測量均相同，無法檢定。");
    const q=12*n*ss(R.map(v=>v-(k+1)/2))/(k*(k+1)*adj),w=q/(n*(k-1));
    return {text:"Friedman χ²("+ (k-1)+") = "+fmt(q)+"，"+pEq(pChi(q,k-1))+"，Kendall’s W = "+fmt(w)+"。",tables:[table("重複測量",["欄位","中位數","平均順位"],cols(X).map((a,i)=>[p.items[i],fmt(quant(a,.5)),fmt(R[i])]))],
      charts:k<=15?[fig(svgGroups(cols(X),p.items,"測量值","時間點／條件"),"僅含各次測量都完整的個案。")]:[],metrics:{q,w}};
  });
  define("meta","統合分析（Meta-analysis）",[field("study","研究名稱（可略）","any",false,true),field("effect","效果量（比值先取自然對數）","any"),field("se","同尺度標準誤 SE","any"),select("scale","輸入尺度",[["diff","差值或一般效果量"],["log","log HR / log OR / log RR"]])],"每列一篇獨立研究，效果量須同一定義與方向。以逆變異數加權，隨機效應採 DerSimonian–Laird，使用常態近似區間。",(p,r,n)=>{
    check(n>=2,"至少兩篇研究。");
    const a=values(r,p.effect),se=values(r,p.se);check(a.every(Number.isFinite),"效果量需為有限數值。");check(se.every(s=>Number.isFinite(s)&&s>0),"標準誤必須全部大於 0，不能使用標準差代替。");
    const w=se.map(s=>1/sq(s)),W=sum(w),fixed=dot(w,a)/W,Q=dot(w,a.map(v=>sq(v-fixed))),df=n-1;
    const tau=Math.max(0,(Q-df)/(W-ss(w)/W)),I2=Q>0?Math.max(0,1-df/Q):0;
    const rw=se.map(s=>1/(s*s+tau)),R=sum(rw),random=dot(rw,a)/R;
    check([fixed,random,tau,Q].every(Number.isFinite),"效果量或標準誤超出可計算範圍。");
    const back=p.scale==="log"?Math.exp:v=>v;
    const row=(name,est,s)=>({name,est,lo:est-1.959964*s,hi:est+1.959964*s});
    const studies=a.map((v,i)=>row(p.study?r[i][p.study]:"研究 "+(i+1),v,se[i]));
    const result=[row("固定效應",fixed,1/Math.sqrt(W)),row("隨機效應",random,1/Math.sqrt(R))];
    const show=d=>[d.name,fmt(back(d.est)),ci(back(d.lo),back(d.hi))];
    const label=p.scale==="log"?"合併比值":"合併效果量";
    check([...studies,...result].every(d=>isFinite(back(d.hi))&&(p.scale!=="log"||back(d.lo)>0)),"比值超出範圍，請確認輸入的是自然對數。");
    return {text:n+" 篇研究，隨機效應"+label+" "+show(result[1]).slice(1).join("，95% CI ")+"，I² = "+pct(I2)+"。",
      tables:[table("合併估計",["模型",label,"95% CI"],result.map(show)),table("異質性",["Q","df","p","I²","τ²"],[[fmt(Q),df,fp(pChi(Q,df)),pct(I2),fmt(tau)]],p.scale==="log"?"τ² 為對數尺度。":""),table("研究權重",["研究","估計","95% CI","固定","隨機"],studies.map((d,i)=>[...show(d),pct(w[i]/W),pct(rw[i]/R)]))],
      charts:seq(Math.ceil(n/20),i=>fig(estimates([...studies.slice(i*20,i*20+20),...result],p.scale==="log"?"自然對數效果量（95% CI）":"效果量（95% CI）"),"下方兩列合併全部研究，點大小不代表權重。")),metrics:{fixed,random,Q,tau,I2}};
  });
  // Symmetric Jacobi eigensolver. Eigenvectors are returned as columns.
  function spectral(A){
    const n=A.length,B=A.map(r=>r.slice()),V=seq(n,i=>seq(n,j=>+(i===j)));
    for(let sweep=0;sweep<80;sweep++){
      let changed=false;
      for(let i=0;i<n;i++)for(let j=i+1;j<n;j++){
        const w=B[i][j];if(Math.abs(w)<1e-12)continue;
        const theta=.5*Math.atan2(2*w,B[i][i]-B[j][j]),c=Math.cos(theta),s=Math.sin(theta);
        const a=B[i][i],b=B[j][j];
        B[i][i]=a*c*c+b*s*s+2*c*s*w;B[j][j]=a*s*s+b*c*c-2*c*s*w;
        B[i][j]=B[j][i]=0;
        for(let k=0;k<n;k++){
          const x=V[k][i],y=V[k][j];V[k][i]=x*c+y*s;V[k][j]=y*c-x*s;
          if(k===i||k===j)continue;
          const u=B[k][i],v=B[k][j];
          B[k][i]=B[i][k]=u*c+v*s;B[k][j]=B[j][k]=v*c-u*s;
        }
        changed=true;
      }
      if(!changed){
        const order=seq(n,i=>i).sort((i,j)=>B[j][j]-B[i][i]);
        return {lambda:order.map(i=>B[i][i]),V:V.map(r=>order.map(i=>r[i]))};
      }
    }
    throw Error("特徵分解未收斂，請檢查欄位。");
  }
  function varimax(L){
    const k=L[0].length;
    for(let it=0;it<150;it++){
      let max=0;
      for(let i=0;i<k;i++)for(let j=i+1;j<k;j++){
        const u=L.map(r=>sq(r[i])-sq(r[j])),v=L.map(r=>2*r[i]*r[j]);
        const mu=mean(u),mv=mean(v),a=u.map(t=>t-mu),b=v.map(t=>t-mv);
        const angle=Math.atan2(2*dot(a,b),ss(a)-ss(b))/4;
        max=Math.max(max,Math.abs(angle));
        const c=Math.cos(angle),s=Math.sin(angle);
        for(const row of L){const x=row[i],y=row[j];row[i]=x*c+y*s;row[j]=y*c-x*s;}
      }
      if(max<1e-7)return L;
    }
    throw Error("Varimax 旋轉未收斂，請調整因素數。");
  }
  const gram=X=>X.map(a=>X.map(b=>dot(a,b)));
  function components(efa,p,r,n) {
    const vars=p.items,d=vars.length,k=p.k;
    check(d>=(efa?3:2)&&d<=40&&n>d,"請選 "+(efa?3:2)+" 至 40 欄，完整人數須大於欄位數。");
    check(Number.isInteger(k)&&k>=1&&k<=d&&(!efa||sq(d-k)>=d+k),"保留數目不適用。因素分析需有足夠題數，請減少因素數或增加題項。");
    const Z=vars.map(v=>zscore(values(r,v))),R=gram(Z).map(row=>row.map(v=>v/(n-1)));
    const eigen=spectral(R),eig=eigen.lambda.map(v=>Math.max(0,v));
    const loads=e=>e.V.map(row=>row.slice(0,k).map((v,i)=>v*Math.sqrt(Math.max(0,e.lambda[i]))));
    let L=loads(eigen),common=L.map(ss),iter=0;
    if(efa){
      const D=inv(R);check(D&&chol(R),"相關矩陣奇異，請移除重複或完全共線的題目。");
      common=D.map((row,i)=>1-1/row[i]);
      for(iter=1;iter<=500;iter++){
        const reduced=spectral(R.map((row,i)=>row.map((v,j)=>i===j?common[i]:v)));
        check(reduced.lambda[k-1]>0,"正特徵值不足，請減少因素數。");
        L=loads(reduced);
        const next=L.map(ss),delta=Math.max(...next.map((v,i)=>Math.abs(v-common[i])));
        common=next;if(delta<1e-6)break;
      }
      check(iter<=500,"主軸因素法未收斂，請重新檢查因素數與選取題目。");
      check(Math.max(...common)<=1.000001,"共同性超過 1，出現不適當解。請調整因素數、樣本或題項。");
      varimax(L);
    }
    const labels=seq(k,i=>(efa?"因素 ":"PC")+(i+1)),exp=cols(L).map(a=>ss(a)/d);
    let cum=0;
    const tables=[table(efa?"主軸因素負荷量":"主成分負荷量",["欄位",...labels,efa?"共同性":"保留變異比例"],L.map((row,i)=>[vars[i],...row.map(fmt),fmt(common[i])])),
      table("原始相關矩陣",["序號","特徵值","占比","累積占比"],eig.map((v,i)=>[i+1,fmt(v),pct(v/d),pct(cum+=v/d)]))];
    if(efa)tables.push(table("旋轉後因素",["因素","負荷量平方和","占總變異"],labels.map((l,i)=>[l,fmt(exp[i]*d),pct(exp[i])])));
    else tables.push(table("標準化變數的線性組合係數",["欄位",...labels],eigen.V.map((row,i)=>[vars[i],...row.slice(0,k).map(fmt)])));
    const line={name:"特徵值",m:eig,lo:eig,hi:eig};
    return {text:"保留 "+k+" 個"+(efa?"因素":"主成分")+"，合計占標準化總變異 "+pct(sum(exp))+"。",tables,
      charts:[fig(svgLines(eig.map((_,i)=>d<=15||i%5===0?String(i+1):""),[line],"特徵值","序號"),"碎石圖使用原始相關矩陣的特徵值。")],
      metrics:{eig,L,common,iter}};
  }
  define("pca","主成分分析 PCA",[items,number("k","保留主成分數",2)],"數值欄位先標準化，再以相關矩陣進行降維。負荷量與線性組合係數分開列出。",(p,r,n)=>components(false,p,r,n));
  define("efa","探索性因素分析 EFA",[items,number("k","萃取因素數",1)],"使用 Pearson 相關、平方多元相關作初始共同性，主軸因素法萃取，多因素採未正規化 Varimax 正交旋轉。",(p,r,n)=>components(true,p,r,n));
  define("manova","單因子多變量變異數分析 MANOVA",[g,field("items","數值依變數（至少兩欄）","num",true)],"一個分組因素，使用 Pillai 軌跡近似 F 檢定。需獨立觀察、組內多變量常態，並評估各組共變異數矩陣同質性。",(p,r,n)=>{
    const lv=levels(p.g,r),d=p.items.length,k=lv.length,q=k-1,v=n-k;
    check(k>=2&&d>=2&&v>=d&&d<=40,"至少兩組及 2–40 個依變數，殘差自由度須不少於依變數個數。");
    const Z=p.items.map(t=>zscore(values(r,t))),T=gram(Z),by=lv.map(l=>r.flatMap((t,i)=>t[p.g]===l?[i]:[]));
    check(by.every(a=>a.length>=2),"每組至少需要兩筆完整觀察值。");
    const M=Z.map(a=>by.map(idx=>mean(idx.map(i=>a[i]))));
    const H=gram(M.map(r=>r.map((x,i)=>x*Math.sqrt(by[i].length)))),E=T.map((a,i)=>a.map((x,j)=>x-H[i][j]));
    const Ti=inv(T),Le=chol(E),Lt=chol(T);check(Ti&&Le&&Lt,"組內共變異數矩陣不可逆，請移除共線或無變異欄位。");
    const V=sum(Ti.map((a,i)=>dot(a,H[i]))),s=Math.min(d,q);
    const df1=d*q,df2=s*(v-d+s),F=df2/df1*V/(s-V),lambda=Math.exp(logdetChol(Le)-logdetChol(Lt));
    const groups=by.map(idx=>idx.map(i=>+r[i][p.items[0]]));
    return {text:"Pillai V = "+fmt(V)+"，F("+df1+", "+df2+") = "+fmt(F)+"，"+pEq(pF(F,df1,df2))+"。",
      tables:[table("多變量整體檢定",["Pillai V","Wilks Λ","近似 F","df1","df2","p"],[[fmt(V),fmt(lambda),fmt(F),df1,df2,fp(pF(F,df1,df2))]]),table("各組平均數",[p.g,"人數",...p.items],by.map((idx,i)=>[lv[i],idx.length,...p.items.map(t=>fmt(mean(idx.map(j=>+r[j][t]))))]))],
      charts:k<=15?[fig(svgGroups(groups,lv,p.items[0],p.g),"圖僅呈現第一個依變數，整體檢定包含全部依變數。")]:[],metrics:{V,lambda,F,df1,df2}};
  });
  function regressors(r,pred,reference) {
    if(reference) check(pred.length===1 && varType(pred[0])==="cat","請重新選擇單一類別變數的參考組。");
    check(pred.every(k=>varType(k)==="num"||levels(k,r).length>=2&&levels(k,r).length<=30),"類別預測變數應有 2–30 個有效類別。");
    const designData=design(r,pred,reference),fields=designData.cols.slice(1),raw=cols(designData.X).slice(1);
    check(fields.length<=40&&r.length>fields.length+1,"展開類別後預測欄不得超過 40 個，且樣本需多於參數。");
    const X=cols(raw.map(zscore));
    check(inv(gram(cols(X))),"預測欄位完全共線，請減少重複欄位。");
    return {X,names:fields.map(t=>t.ref!=null?t.v+"："+groupLabel(t.v,t.level)+"（參照 "+groupLabel(t.v,t.ref)+"）":t.name),raw};
  }
  const pred=field("pred","預測變數（可複選）","any",true);
  // Cox partial likelihood with Breslow ties. Descending time adds each subject
  // to the risk set once, including all censorings at the current event time.
  function coxFit(X,time,event){
    const order=seq(X.length,i=>i).sort((a,b)=>time[b]-time[a]),d=X[0].length;
    const zero=()=>seq(d,()=>0);
    const evalAt=b=>{
      const eta=X.map(a=>dot(a,b)),grad=zero(),info=seq(d,zero),s1=zero(),s2=seq(d,zero);
      let s0=0,ll=0,shift=-Infinity;
      for(let i=0;i<order.length;){
        const t=time[order[i]];let deaths=0;
        while(i<order.length&&time[order[i]]===t){
          const h=order[i++],x=X[h],z=eta[h];
          if(z>shift){
            const c=Math.exp(shift-z);shift=z;s0*=c;
            for(let j=0;j<d;j++){s1[j]*=c;for(let k=0;k<d;k++)s2[j][k]*=c;}
          }
          const weight=Math.exp(z-shift);s0+=weight;
          if(event[h]){ll+=z;deaths++;}
          for(let j=0;j<d;j++){
            if(event[h])grad[j]+=x[j];
            s1[j]+=weight*x[j];
            for(let k=0;k<d;k++)s2[j][k]+=weight*x[j]*x[k];
          }
        }
        if(!deaths)continue;
        ll-=deaths*(Math.log(s0)+shift);
        for(let j=0;j<d;j++){
          grad[j]-=deaths*s1[j]/s0;
          for(let k=0;k<d;k++)info[j][k]+=deaths*(s2[j][k]/s0-s1[j]*s1[k]/(s0*s0));
        }
      }
      return {ll,grad,info};
    };
    let b=zero(),u=evalAt(b);const ll0=u.ll;
    for(let it=0;it<60;it++){
      const cov=inv(u.info);
      check(cov&&chol(u.info),"Cox 資訊矩陣不可逆，請檢查共線性或事件分離。");
      const step=cov.map(a=>dot(a,u.grad));
      if(Math.max(...step.map(Math.abs))<1e-8)return {b,cov,lr:2*(u.ll-ll0)};
      let f=1,trial,nb;
      do {nb=b.map((v,j)=>v+step[j]*f);trial=evalAt(nb);f/=2;}while(trial.ll<u.ll-1e-10&&f>1e-8);
      check(trial.ll>=u.ll-1e-10,"Cox 模型估計不穩定，請減少變數。");b=nb;u=trial;
    }
    throw Error("Cox 模型未收斂，請檢查事件數或分離問題。");
  }
  define("cox","Cox 比例風險迴歸（HR）",[field("time","追蹤時間"),field("event","事件狀態","any"),binary("event","事件發生值（另一值為設限）"),pred,{k:"reference",reference:true,label:"參考組（單一類別預測變數）"}],"右設限資料，同時事件採 Breslow，區間採 Wald 法。未自動驗證比例風險假設，請另查殘差與時間效應。",(p,r,n)=>{
    const {X,names,raw}=regressors(r,p.pred,p.reference),time=values(r,p.time),event=r.map(t=>+(t[p.event]===p.positive)),deaths=sum(event);
    check(time.every(v=>v>=0)&&deaths>names.length,"追蹤時間須非負，事件數須多於模型係數個數。");
    const fit=coxFit(X,time,event),rows=names.map((name,j)=>{
      const b=fit.b[j]/sd(raw[j]),se=Math.sqrt(fit.cov[j][j])/sd(raw[j]);
      return {name,b,se,est:Math.exp(b),lo:Math.exp(b-1.959964*se),hi:Math.exp(b+1.959964*se),p:pChi((b/se)**2,1)};
    });
    check(rows.every(x=>x.lo>0&&isFinite(x.hi)),"風險比估計不穩定，請調整單位或檢查分離問題。");
    const sparse=deaths<10*names.length;
    const x=rows[0];
    const detail=rows.length===1
      ? esc(x.name)+"，HR = "+fmt(x.est)+"，95% CI "+ci(x.lo,x.hi)+"，Wald "+pEq(x.p)+"。"
      : "整體概似比 χ²("+names.length+") = "+fmt(fit.lr)+"，"+pEq(pChi(fit.lr,names.length))+"。";
    return {text:"事件（"+esc(p.positive)+"）"+deaths+" 筆，設限 "+(n-deaths)+" 筆。"+detail,
      tables:[table("Cox 迴歸",["預測變數","β","SE","HR","95% CI","p"],rows.map(x=>[x.name,fmt(x.b),fmt(x.se),fmt(x.est),ci(x.lo,x.hi),fp(x.p)]))],
      charts:[fig(svgForest(rows,"HR（95% CI，對數軸）","HR"),"虛線為 HR = 1。")],warn:sparse,note:(sparse?"每個係數的事件數偏少，估計可能不穩定。":"")+METHODS.cox.help,metrics:{rows,lr:fit.lr}};
  });
  define("psm","傾向分數配對 PSM",[field("t","二元處置欄位","any"),binary("t","處置組（另一值為對照）"),field("pred","介入前共變數","any",true),number("caliper","容許距離（logit 標準差倍數）",.2),field("outcome","數值結果（可略）","num",false,true)],"邏輯斯迴歸估計傾向分數，由高至低 1:1 最近鄰不放回配對。只選介入前共變數，配對後仍需檢查平衡性。",(p,r,n)=>{
    check(p.caliper>0,"容許距離必須大於 0。");
    const {X,names,raw}=regressors(r,p.pred),D=X.map(a=>[1,...a]),t=r.map(a=>+(a[p.t]===p.positive));
    const f=logitFit(D,t);
    check(f&&f.mu.every(v=>v>1e-8&&v<1-1e-8)&&cols(D).every(a=>Math.abs(dot(a,t.map((v,i)=>v-f.mu[i])))<1e-5),"無法穩定估計傾向分數，請確認分離或共線性。");
    const lp=D.map(a=>dot(a,f.b)),limit=sd(lp)*p.caliper,T=[],C=[];
    t.forEach((v,i)=>(v?T:C).push(i));
    check(Math.min(T.length,C.length)>1,"各組至少需要兩筆資料。");
    const pool=new Set(C),pairs=[];
    for(const i of T.slice().sort((i,j)=>lp[j]-lp[i])){
      let pick=-1,min=Infinity;
      for(const j of pool){const gap=Math.abs(lp[i]-lp[j]);if(gap<min){min=gap;pick=j;}}
      if(pick>=0&&min<=limit+1e-12){pairs.push([i,pick]);pool.delete(pick);}
    }
    check(pairs.length,"容許距離內沒有可配對的個案，請檢查兩組重疊程度。");
    const [A,B]=cols(pairs),idx=new Map(S.rows.map((row,i)=>[row,i+1]));
    const balance=raw.map((a,i)=>{
      const vals=ix=>ix.map(j=>a[j]),s=Math.sqrt((vari(vals(T))+vari(vals(C)))/2);
      check(s>0,"組內共變數沒有變異，無法估計標準化差異。");
      const diff=(a,b)=>(mean(vals(a))-mean(vals(b)))/s;
      return {name:names[i],pre:diff(T,C),post:diff(A,B)};
    });
    const tables=[table("共變數平衡",["變數","配對前 SMD","配對後 SMD"],balance.map(v=>[v.name,fmt(v.pre),fmt(v.post)]),"分母固定為配對前兩組變異數平均的平方根。"),
      table("配對明細",["編號","處置列","對照列","處置 PS","對照 PS","logit 距離"],pairs.map(([i,j],k)=>[k+1,idx.get(r[i]),idx.get(r[j]),fmt(f.mu[i]),fmt(f.mu[j]),fmt(Math.abs(lp[i]-lp[j]))]),"列號以目前資料第一筆為 1。")];
    if(p.outcome){const d=pairs.map(([i,j])=>r[i][p.outcome]-r[j][p.outcome]);tables.unshift(table("已配對樣本的描述性差異",["欄位","平均差（處置 − 對照）"],[[p.outcome,fmt(mean(d))]],"僅納入結果完整者，無法據此證明因果。"));}
    return {text:"處置組（"+esc(p.positive)+"）"+T.length+" 人，對照組 "+C.length+" 人。成功配對 "+pairs.length+" 對，未配對 "+(n-2*pairs.length)+" 人。",tables,
      charts:[fig(estimates(balance.map(v=>({name:v.name,lo:v.post,hi:v.post,est:v.post})),"配對後 SMD"),"越接近 0，該共變數的平均值越平衡。")],metrics:{pairs,balance}};
  });
  function coefficients(X,y,names) {
    const m=ols(X,y),df=y.length-X[0].length;
    check(m&&df>0&&ss(m.res)>1e-20,"模型不可估計，請檢查共線性或完全擬合。");
    return m.b.map((est,i)=>{
      const se=Math.sqrt(m.Xi[i][i]*ss(m.res)/df),b=qt(.975,df)*se;
      return {name:names[i],est,se,lo:est-b,hi:est+b,p:pT2(est/se,df)};
    });
  }
  const regressionTable=(name,rows)=>table(name,["項目","係數","SE","95% CI","p"],rows.map(v=>[v.name,fmt(v.est),fmt(v.se),ci(v.lo,v.hi),fp(v.p)]));
  const trio=role=>[field("x","自變數 X"),field("m",role),field("y","結果 Y")];
  define("moderation","調節分析（交互作用）",trio("調節變數 W"),"兩個數值預測變數均採平均中心化。交互作用係數表示 W 每增加一單位時，X 斜率的改變量。",(p,r,n)=>{
    check(n>=6,"至少需 6 筆完整資料。");
    const x=values(r,p.x),m=values(r,p.m),y=values(r,p.y),mx=mean(x),mm=mean(m);
    const X=x.map((v,i)=>[1,v-mx,m[i]-mm,(v-mx)*(m[i]-mm)]);
    const rows=coefficients(X,y,["截距",p.x,p.m,"X × W"]),b=rows[3];
    return {text:esc(p.x)+" × "+esc(p.m)+" 對 "+esc(p.y)+" 的交互作用係數為 "+fmt(b.est)+"，95% CI "+ci(b.lo,b.hi)+"，"+pEq(b.p)+"。",
      tables:[regressionTable("線性模型",rows),table("簡單斜率",["W 位置","W 值","X 斜率"],[-1,0,1].map((v,i)=>[["平均 − 1 SD","平均","平均 + 1 SD"][i],fmt(mm+v*sd(m)),fmt(rows[1].est+b.est*v*sd(m))]))],
      charts:[fig(estimates(rows.slice(1),"迴歸係數（95% CI）"),"中心化後的主效果與交互作用。")],metrics:{rows}};
  });
  define("mediation","中介分析（Bootstrap 間接效果）",trio("中介變數 M"),"單一連續中介的線性模型，固定亂數種子、以列重抽 2,000 次，採百分位數區間。不代表已證實因果機制。",(p,r,n)=>{
    check(n>=10,"中介分析至少需 10 筆完整資料。");
    const x=values(r,p.x),m=values(r,p.m),y=values(r,p.y),X=x.map(v=>[1,v]),Z=X.map((a,i)=>[...a,m[i]]);
    const a=coefficients(X,m,["截距","a"])[1],b=coefficients(Z,y,["截距","直接效果 c′","b"]),c=coefficients(X,y,["截距","總效果 c"])[1];
    let seed=2137401;
    const sample=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return Math.floor(seed/4294967296*n);};
    const dist=[];
    // Centered cross-products avoid allocating a full design for every resample.
    const u=mean(x),v=mean(m),w=mean(y);
    for(let it=0;it<2000;it++){
      let sx=0,sm=0,sy=0,xx=0,xm=0,xy=0,mm=0,my=0;
      for(let j=0;j<n;j++){
        const i=sample(),A=x[i]-u,B=m[i]-v,C=y[i]-w;
        sx+=A;sm+=B;sy+=C;xx+=A*A;xm+=A*B;xy+=A*C;mm+=B*B;my+=B*C;
      }
      xx-=sx*sx/n;xm-=sx*sm/n;xy-=sx*sy/n;mm-=sm*sm/n;my-=sm*sy/n;
      const det=xx*mm-xm*xm;
      if(xx>0&&mm>0&&det>1e-12*xx*mm)dist.push((xm/xx)*(xx*my-xm*xy)/det);
    }
    check(dist.length>=1800,"過多重抽樣模型無法估計，請檢查樣本及共線性。");
    const ab={name:"間接效果 ab",est:a.est*b[2].est,lo:quant(dist,.025),hi:quant(dist,.975)};
    return {text:esc(p.x)+" → "+esc(p.m)+" → "+esc(p.y)+" 的間接效果 ab = "+fmt(ab.est)+"，Bootstrap 95% CI "+ci(ab.lo,ab.hi)+"。",
      tables:[regressionTable("路徑係數",[a,b[2],b[1],c]),table("間接效果",["ab","百分位 95% CI","有效重抽次數"],[[fmt(ab.est),ci(ab.lo,ab.hi),dist.length]])],
      charts:[fig(estimates([c,b[1],ab],"效果量（95% CI）"),"總效果與直接效果採 t 區間，間接效果採 Bootstrap 區間。")],metrics:{ab,total:c.est,direct:b[1].est}};
  });
  return {groups,extra,defaults,coxFit,spectral};
})();
