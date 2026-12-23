/* ==========================================================================
   BioNova · 生物統計星圖工作站 — Application Controller
   Data pipeline, Advisor, Analyze & Seaborn Plot Controls, Power, Guide,
   Reproducible Log, Own-AI SSE Streaming, Local/JSON Team Report Studio
   ========================================================================== */
"use strict";

/* ------------------------------------------------------------------ storage & native download */
const ls = {
  get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
  set(k, v) { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch (e) {} }
};
const ss = {
  get(k) { try { return sessionStorage.getItem(k); } catch (e) { return null; } },
  set(k, v) { try { v == null ? sessionStorage.removeItem(k) : sessionStorage.setItem(k, v); } catch (e) {} }
};

function saveFile(filename, data, mime) {
  const blob = data instanceof Blob ? data : new Blob([data], { type: mime || "application/octet-stream" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => { a.remove(); URL.revokeObjectURL(url); }, 1000);
  toast("已下載 " + filename);
}

const today = () => new Date().toISOString().slice(0, 10);
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const RMOT = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

function toast(m) {
  const t = $("#toast");
  if (!t) return;
  t.textContent = m;
  t.classList.add("show");
  clearTimeout(t._h);
  t._h = setTimeout(() => t.classList.remove("show"), 2600);
}

function copyText(text, btn) {
  const ok = () => {
    toast("已複製到剪貼簿");
    if (btn && btn.tagName === "BUTTON") {
      const old = btn.textContent;
      btn.textContent = "已複製 ✓";
      setTimeout(() => { if (btn.isConnected) btn.textContent = old; }, 1400);
    }
  };
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(text).then(ok, () => fallbackCopy(text, ok));
  } else fallbackCopy(text, ok);
}
function fallbackCopy(text, cb) {
  const ta = document.createElement("textarea");
  ta.value = text; ta.style.cssText = "position:fixed;opacity:0";
  document.body.appendChild(ta); ta.select();
  try { document.execCommand("copy"); cb && cb(); } catch (e) { toast("無法自動複製"); }
  ta.remove();
}

/* ------------------------------------------------------------------ theme & responsive rail */
function applyTheme(t) {
  const dark = t ? t === "dark" : true;
  document.documentElement.dataset.theme = dark ? "dark" : "light";
  const b = $("#theme-btn");
  if (b) b.textContent = dark ? "淺色" : "深色";
  const mb = $("#mob-theme");
  if (mb) mb.textContent = dark ? "淺色" : "深色";
}
applyTheme(ls.get("bionova-theme") || "dark");

function toggleTheme(e) {
  const next = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
  ls.set("bionova-theme", next);
  const r = e.currentTarget.getBoundingClientRect(), root = document.documentElement;
  root.style.setProperty("--vx", (r.left + r.width / 2) + "px");
  root.style.setProperty("--vy", (r.top + r.height / 2) + "px");
  if (document.startViewTransition && !RMOT()) document.startViewTransition(() => applyTheme(next));
  else applyTheme(next);
}
$("#theme-btn").addEventListener("click", toggleTheme);
$("#mob-theme").addEventListener("click", toggleTheme);

function syncRailAccess() {
  $("#rail").inert = matchMedia("(max-width: 700px)").matches && !$("#rail").classList.contains("open");
}
function closeMobileRail() {
  $("#rail").classList.remove("open");
  $("#mob-overlay").classList.remove("show");
  $("#mob-menu").setAttribute("aria-expanded", "false");
  syncRailAccess();
}
$("#mob-menu").addEventListener("click", () => {
  const open = $("#rail").classList.toggle("open");
  $("#mob-overlay").classList.toggle("show", open);
  $("#mob-menu").setAttribute("aria-expanded", String(open));
  syncRailAccess();
  if (open) $("#rail-nav a[aria-current=page]")?.focus();
});
$("#mob-overlay").addEventListener("click", () => { closeMobileRail(); $("#mob-menu").focus(); });
matchMedia("(max-width: 700px)").addEventListener("change", closeMobileRail);
syncRailAccess();
document.addEventListener("keydown", e => {
  if (e.key === "Escape" && $("#rail").classList.contains("open")) {
    closeMobileRail();
    $("#mob-menu").focus();
  }
});

/* Searchable method library uses the existing analysis-selection pipeline. */
const methodSections=Object.entries(AnalysisLibrary.groups);
const aliases={summary:"總和 全距 四分位數 變異數 SD SE 百分位數 平均值",cox:"存活分析 風險比",bland:"差值 偏差 limits of agreement",icc:"信度 組內相關",psm:"propensity score matching",mediation:"mediation",moderation:"moderation",meta:"森林圖 meta analysis",linreg:"簡單線性迴歸 單變數",normal:"常態分布 偏態 峰度",oneprop:"二項分布",frequency:"比例 次數表"};
$("#stat-cat-menu").innerHTML=methodSections.map(([section,keys])=>
  `<div class="cat-group"><div class="cat-group-lbl">${section}</div>`+keys.map(k=>
  `<button type="button" class="cat-item" data-quick-method="${k}"><span class="cat-dot"></span><span>${esc(METHODS[k].name)}</span></button>`).join("")+"</div>").join("");
const methodDialog = $("#method-dlg");
$("#method-open").addEventListener("click", () => {
  $("#method-search").value = "";
  filterMethodLibrary();
  methodDialog.showModal();
  $("#method-search").focus();
});
$("#method-close").addEventListener("click", () => methodDialog.close());
methodDialog.addEventListener("click", e => {
  if (e.target !== methodDialog) return;
  const r = methodDialog.getBoundingClientRect();
  if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) methodDialog.close();
});
function filterMethodLibrary() {
  const q = $("#method-search").value.trim().toLocaleLowerCase();
  let matches = 0;
  $$("#stat-cat-menu .cat-group").forEach(group => {
    let visible = 0;
    const categoryMatch = group.querySelector(".cat-group-lbl").textContent.toLocaleLowerCase().includes(q);
    $$(".cat-item", group).forEach(button => {
      const match = categoryMatch || (button.textContent+" "+(aliases[button.dataset.quickMethod]||"")).toLocaleLowerCase().includes(q);
      button.hidden = !match;
      if (match) visible++;
    });
    group.hidden = !visible;
    matches += visible;
  });
  $("#method-no-match").hidden = matches > 0;
}
$("#method-search").addEventListener("input", filterMethodLibrary);

/* ------------------------------------------------------------------ navigation & micro-motion */
const VIEWS = ["data", "advisor", "analyze", "power", "guide", "log", "team", "projects"];
const currentView = () => { const h = location.hash.slice(1); return VIEWS.includes(h) ? h : (S.vars.length ? "analyze" : "data"); };

// The active destination is highlighted directly in the vertical navigation.
function moveNavInd() {}

function syncCatHighlight() {
  $$("#stat-cat-menu .cat-item").forEach(btn => {
    btn.classList.toggle("active", btn.dataset.quickMethod === formState.method);
  });
}

function enterView(v) {
  const sec = $(`section[data-view="${v}"]`);
  if (!sec || RMOT()) return;
  sec.classList.remove("enter");
  void sec.offsetWidth;
  sec.classList.add("enter");
  clearTimeout(sec._et);
  sec._et = setTimeout(() => sec.classList.remove("enter"), 1200);
}

function route() {
  const v = currentView();
  VIEWS.forEach(k => {
    const el = $(`section[data-view="${k}"]`);
    if (el) el.hidden = k !== v;
  });
  $$("#rail-nav a").forEach(a => a.setAttribute("aria-current", a.getAttribute("href") === "#" + v ? "page" : "false"));
  closeMobileRail();
  const titles = { data: "資料健檢", advisor: "方法顧問", analyze: "分析與繪圖", power: "樣本數規劃", guide: "統計方法指南", log: "分析歷程", team: "研究報告", projects: "我的分析專案" };
  $("#workspace-title").textContent = titles[v];
  document.title = `${titles[v]} · BioNova 生物統計星圖工作站`;
  requestAnimationFrame(moveNavInd);
  enterView(v);
  window.scrollTo({ top: 0, behavior: "instant" });
  if (v === "log") renderLog();
  if (v === "team") renderProjects();
}
addEventListener("hashchange", route);
addEventListener("resize", moveNavInd);

function animateFresh(id) {
  const el = $("#res-" + id);
  if (!el || RMOT()) return;
  el.querySelectorAll("svg.chart").forEach(svg => {
    svg.querySelectorAll("path").forEach(p => { if (p.getAttribute("fill") === "none" && !p.getAttribute("stroke-dasharray")) p.setAttribute("pathLength", "1"); });
    let k = 0;
    svg.querySelectorAll("rect:not(.panel)").forEach(r => {
      const w = +r.getAttribute("width"), h = +r.getAttribute("height");
      if (!(w > 0 && h > 0) || (w <= 12 && h <= 12)) return;
      r.classList.add(w > h * 1.5 && h <= 24 ? "gx" : "gr");
      r.style.setProperty("--k", Math.min(k++, 40));
    });
    let c = 0;
    svg.querySelectorAll("circle").forEach(ci => ci.style.setProperty("--k", Math.min(c++, 80)));
  });
  el.classList.add("fresh");
  setTimeout(() => el.classList.remove("fresh"), 2600);
}

/* ------------------------------------------------------------------ My AI (OpenAI / Gemini / Grok / Custom) */
const PROVIDERS = {
  gemini: { name: "Gemini", sub: "Google AI Studio", model: "gemini-2.5-flash", keyUrl: "https://aistudio.google.com/apikey", keyHint: "AIza…" },
  openai: { name: "ChatGPT", sub: "OpenAI API", base: "https://api.openai.com/v1", model: "gpt-4o-mini", keyUrl: "https://platform.openai.com/api-keys", keyHint: "sk-…", jsonMode: true },
  xai: { name: "Grok", sub: "xAI API", base: "https://api.x.ai/v1", model: "grok-3-mini", keyUrl: "https://console.x.ai/", keyHint: "xai-…", jsonMode: true },
  custom: { name: "自訂端點", sub: "OpenAI 相容", base: "https://openrouter.ai/api/v1", model: "google/gemini-2.5-flash", keyUrl: "https://openrouter.ai/keys", keyHint: "sk-or-…" }
};
let AICFG = (() => { try { return JSON.parse(ls.get("bionova-ai") || "null") || {}; } catch (e) { return {}; } })();
const MEMKEY = {};
const aiKey = p => MEMKEY[p] || ls.get("bionova-ai-key-" + p) || ss.get("bionova-ai-key-" + p) || "";
const aiProvider = () => (AICFG.provider && PROVIDERS[AICFG.provider] && aiKey(AICFG.provider) ? AICFG.provider : null);
const aiReady = () => !!aiProvider();

function aiRefreshBadge() {
  const p = aiProvider(), dot = $("#ai-dot"), lab = $("#ai-label");
  if (dot) dot.classList.toggle("on", !!p);
  if (lab) lab.textContent = p ? `${PROVIDERS[p].name}` : "連接 AI";
}

class OwnAIError extends Error { constructor(msg, code) { super(msg); this.own = true; this.code = code; } }

async function httpErr(res, prov) {
  let detail = "";
  try { const j = await res.json(); detail = (j.error && (j.error.message || j.error)) || j.message || ""; } catch (e) {}
  const name = PROVIDERS[prov].name;
  const m = { 400: "請求格式或模型名稱有誤", 401: "API 金鑰錯誤或已失效", 403: "金鑰沒有權限使用此模型", 404: "找不到模型，請重新取得模型清單", 429: "額度用完或請求過於頻繁" }[res.status] || `服務回應錯誤（HTTP ${res.status}）`;
  return new OwnAIError(`${name}：${m}${detail ? `（${String(detail).slice(0, 180)}）` : ""}`, res.status);
}

async function safeFetch(url, opt, prov) {
  try { return await fetch(url, opt); }
  catch (e) { throw new OwnAIError(`無法連線到 ${PROVIDERS[prov].name}，請檢查網路或改用「自訂端點」。`, "network"); }
}

async function readSSE(res, pick, onText) {
  const rd = res.body.getReader(), dec = new TextDecoder(); let buf = "", text = "";
  for (;;) {
    const { done, value } = await rd.read(); if (done) break;
    buf += dec.decode(value, { stream: true });
    let i;
    while ((i = buf.indexOf("\n")) >= 0) {
      const line = buf.slice(0, i).trim(); buf = buf.slice(i + 1);
      if (!line.startsWith("data:")) continue;
      const d = line.slice(5).trim(); if (!d || d === "[DONE]") continue;
      try { const piece = pick(JSON.parse(d)); if (piece) { text += piece; onText && onText({ text }); } } catch (e) {}
    }
  }
  return text;
}

function ownCfg(p) {
  const P = PROVIDERS[p];
  return { model: (AICFG.models && AICFG.models[p]) || P.model, base: ((p === "custom" && AICFG.base) || P.base || "").replace(/\/+$/, ""), key: aiKey(p) };
}

async function ownText(p, prompt, onText, json) {
  const c = ownCfg(p);
  if (p === "gemini") {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(c.model)}:${json ? "generateContent" : "streamGenerateContent?alt=sse"}`;
    const body = { contents: [{ role: "user", parts: [{ text: prompt }] }] };
    if (json) body.generationConfig = { responseMimeType: "application/json" };
    const res = await safeFetch(url, { method: "POST", headers: { "Content-Type": "application/json", "x-goog-api-key": c.key }, body: JSON.stringify(body) }, p);
    if (!res.ok) throw await httpErr(res, p);
    const pick = j => ((j.candidates && j.candidates[0] && j.candidates[0].content && j.candidates[0].content.parts) || []).map(x => x.text || "").join("");
    if (json) return pick(await res.json());
    return readSSE(res, pick, onText);
  }
  const body = { model: c.model, messages: [{ role: "user", content: prompt }], stream: !json };
  if (json && PROVIDERS[p].jsonMode) body.response_format = { type: "json_object" };
  const headers = { "Content-Type": "application/json", Authorization: "Bearer " + c.key };
  if (p === "custom") { headers["HTTP-Referer"] = location.origin; headers["X-Title"] = "BioNova Statistical Observatory"; }
  const res = await safeFetch(c.base + "/chat/completions", { method: "POST", headers, body: JSON.stringify(body) }, p);
  if (!res.ok) throw await httpErr(res, p);
  if (json) { const j = await res.json(); return (j.choices && j.choices[0] && j.choices[0].message && j.choices[0].message.content) || ""; }
  return readSSE(res, j => j.choices && j.choices[0] && j.choices[0].delta && j.choices[0].delta.content, onText);
}

function parseJSONLoose(t) {
  const s = String(t || "").replace(/^```(?:json)?/i, "").replace(/```$/, "").trim();
  try { return JSON.parse(s); } catch (e) {}
  const a = s.indexOf("{"), b = s.lastIndexOf("}");
  if (a >= 0 && b > a) { try { return JSON.parse(s.slice(a, b + 1)); } catch (e) {} }
  throw new OwnAIError("AI 回覆非標準 JSON，請再試一次或改用下方引導選擇。", "invalid_json");
}

async function aiText(prompt, opt = {}) {
  const p = aiProvider(); if (!p) throw new OwnAIError("尚未設定 AI，請點左側「連接我的 AI」。", "none");
  return { text: await ownText(p, prompt, opt.onText, false) };
}
async function aiJSON(prompt) {
  const p = aiProvider(); if (!p) throw new OwnAIError("尚未設定 AI，請點左側「連接我的 AI」。", "none");
  return parseJSONLoose(await ownText(p, prompt + "\n\n請只輸出 JSON 物件本身，不要加任何說明或 ``` 符號。", null, true));
}
async function listModels(p, key, base) {
  if (p === "gemini") {
    const res = await safeFetch("https://generativelanguage.googleapis.com/v1beta/models?pageSize=200", { headers: { "x-goog-api-key": key } }, p);
    if (!res.ok) throw await httpErr(res, p);
    const j = await res.json();
    return (j.models || []).filter(m => (m.supportedGenerationMethods || []).includes("generateContent")).map(m => m.name.replace(/^models\//, ""));
  }
  const res = await safeFetch(base.replace(/\/+$/, "") + "/models", { headers: { Authorization: "Bearer " + key } }, p);
  if (!res.ok) throw await httpErr(res, p);
  const j = await res.json();
  let ids = (j.data || j.models || []).map(m => m.id || m.name).filter(Boolean);
  if (p === "openai") ids = ids.filter(id => /^(gpt|o\d|chatgpt)/.test(id) && !/(audio|realtime|tts|transcribe|image|embedding)/.test(id));
  return ids.sort();
}

let dlgProv = null;
function renderAIDialog() {
  const cur = dlgProv || AICFG.provider || "gemini";
  dlgProv = cur;
  $("#prov-grid").innerHTML = Object.entries(PROVIDERS).map(([k, P]) => `<label class="prov"><input type="radio" name="prov" value="${k}"${k === cur ? " checked" : ""}><b>${P.name}</b><span>${P.sub}${aiKey(k) ? "・已設定" : ""}</span></label>`).join("");
  const P = PROVIDERS[cur], c = ownCfg(cur), remembered = !!ls.get("bionova-ai-key-" + cur);
  $("#ai-fields").innerHTML = `
    ${cur === "custom" ? `<label class="f">端點網址（Base URL）<input type="url" id="ai-base" value="${esc(c.base)}" placeholder="https://openrouter.ai/api/v1"></label>` : ""}
    <label class="f">API 金鑰 <span class="key-row"><input type="password" id="ai-key" autocomplete="off" spellcheck="false" placeholder="${P.keyHint}" value="${esc(aiKey(cur))}"><button class="btn ghost sm" type="button" id="ai-eye">顯示</button></span></label>
    <p class="hint" style="margin-top:-4px">還沒有金鑰？<a href="${P.keyUrl}" target="_blank" rel="noopener">前往 ${P.sub} 申請</a>${cur === "gemini" ? "（含免費額度）" : ""}。</p>
    <label class="f">模型名稱 <span class="key-row"><input type="text" id="ai-model" list="ai-model-list" value="${esc(c.model)}"><button class="btn ghost sm" type="button" id="ai-list">取得模型清單</button></span><datalist id="ai-model-list"></datalist></label>
    <label class="small" style="display:flex;gap:8px;align-items:center;cursor:pointer"><input type="checkbox" id="ai-remember"${remembered || !aiKey(cur) ? " checked" : ""}> 在此瀏覽器記住金鑰</label>`;
  $("#ai-eye").onclick = e => { const k = $("#ai-key"); k.type = k.type === "password" ? "text" : "password"; e.target.textContent = k.type === "password" ? "顯示" : "隱藏"; };
  $("#ai-list").onclick = async e => {
    const key = $("#ai-key").value.trim(); if (!key) { aiStatus("bad", "請先貼上 API 金鑰。"); return; }
    e.target.disabled = true; aiStatus("", "讀取模型清單中…");
    try { const ids = await listModels(cur, key, ($("#ai-base") && $("#ai-base").value) || P.base); $("#ai-model-list").innerHTML = ids.map(i => `<option value="${esc(i)}">`).join(""); aiStatus("ok", `找到 ${ids.length} 個可用模型。`); }
    catch (x) { aiStatus("bad", x.message); } finally { e.target.disabled = false; }
  };
}
function aiStatus(kind, msg) { const st = $("#ai-status"); st.hidden = !msg; st.className = "ai-status" + (kind ? " " + kind : ""); st.textContent = msg || ""; }
$("#prov-grid").addEventListener("change", e => { if (e.target.name === "prov") { dlgProv = e.target.value; aiStatus("", ""); renderAIDialog(); } });
$("#ai-open").addEventListener("click", () => { dlgProv = null; aiStatus("", ""); renderAIDialog(); const d = $("#ai-dlg"); d.showModal ? d.showModal() : d.setAttribute("open", ""); });
$("#ai-close").addEventListener("click", () => { const d = $("#ai-dlg"); d.close ? d.close() : d.removeAttribute("open"); });
$("#ai-dlg").addEventListener("click", e => { if (e.target.id === "ai-dlg") e.target.close(); });
$("#ai-save").addEventListener("click", async e => {
  const p = dlgProv; AICFG.provider = p; AICFG.models = AICFG.models || {};
  const key = $("#ai-key").value.trim(); if (!key) { aiStatus("bad", "請貼上 API 金鑰。"); return; }
  AICFG.models[p] = $("#ai-model").value.trim() || PROVIDERS[p].model;
  if (p === "custom") AICFG.base = $("#ai-base").value.trim();
  MEMKEY[p] = key;
  if ($("#ai-remember").checked) { ls.set("bionova-ai-key-" + p, key); ss.set("bionova-ai-key-" + p, null); }
  else { ls.set("bionova-ai-key-" + p, null); ss.set("bionova-ai-key-" + p, key); }
  ls.set("bionova-ai", JSON.stringify(AICFG)); aiRefreshBadge();
  e.target.disabled = true; aiStatus("", "測試連線中…");
  try { const { text } = await aiText("請只回覆「連線成功」四個字。"); aiStatus("ok", `連線成功！${PROVIDERS[p].name}（${ownCfg(p).model}）回覆：${String(text).trim().slice(0, 40)}`); renderAIDialog(); }
  catch (x) { aiStatus("bad", x.message); }
  finally { e.target.disabled = false; }
});
$("#ai-forget").addEventListener("click", () => {
  const p = dlgProv; delete MEMKEY[p]; ls.set("bionova-ai-key-" + p, null); ss.set("bionova-ai-key-" + p, null);
  if (AICFG.provider === p) { AICFG.provider = null; ls.set("bionova-ai", JSON.stringify(AICFG)); }
  aiRefreshBadge(); renderAIDialog(); aiStatus("ok", "已清除此裝置上的金鑰。");
});
aiRefreshBadge();

/* ------------------------------------------------------------------ data load, ops & editing */
const vIdx = n => S.vars.findIndex(v => v.name === n);
function csvOf(names, rows) {
  const q = v => (/[",\n\r]/.test(v) ? '"' + String(v).replace(/"/g, '""') + '"' : v);
  return [names.map(q).join(","), ...rows.map(r => names.map(n => q(r[n] ?? "")).join(","))].join("\n");
}

function loadText(text, source) { loadArray(parseCSV(text), source); }
function loadArray(arr, source) {
  arr = arr.filter(r => r.some(x => String(x ?? "").trim() !== ""));
  if (arr.length < 2) throw new Error("找不到資料。請確認第一列為欄位名稱，下面至少有一列數值。");
  const width = Math.max(...arr.map(r => r.length)), seen = {};
  const names = Array.from({ length: width }, (_, i) => {
    const base = String(arr[0][i] ?? "").trim() || "V" + (i + 1);
    let n = base, k = 2; while (seen[n] || n === "__id") n = base + "_" + k++; seen[n] = 1; return n;
  });
  S.rows = arr.slice(1).map((r, k) => { const o = { __id: "b" + k }; names.forEach((n, i) => o[n] = String(r[i] ?? "").trim()); return o; });
  S.missCodes = new Set(); S.previewLimit = 100;
  const mc = $("#miss-codes"); if (mc) mc.value = "";
  S.vars = names.map(n => ({ name: n, type: inferType(n) }));
  S.source = source;
  S.log = [];
  resetDataWorkspace();
  addLog("資料", `載入${source}：${S.rows.length} 列 × ${names.length} 個變數`, "", "");
  autoSyncDefaults();
  refreshAll();
}

function autoSyncDefaults() {
  const ns = numVars(), cs = catVars();
  if (S.vars.some(v => v.name === "基準期HbA1c")) {
    formState = { method: "rm", p: { times: ["基準期HbA1c", "第8週HbA1c", "第16週HbA1c"], g: "療程組別", id: "受試者ID" } };
    adv.sel = { y: "第8週HbA1c", g: "療程組別", x1: "基準期HbA1c", x2: "第8週HbA1c", a: "BMI", b: "第8週HbA1c", preds: ["年齡", "BMI", "療程組別"], vars: [], covs: ["基準期HbA1c"], items: ["依從性1", "依從性2", "依從性3", "依從性4"], times: ["基準期HbA1c", "第8週HbA1c", "第16週HbA1c"], rg: "療程組別", rid: "受試者ID", citems: ["耐受度1", "耐受度2", "耐受度3"] };
  } else if (S.vars.some(v => v.name === "前測")) {
    formState = { method: "rm", p: { times: ["前測", "後測", "追蹤"], g: "教學法", id: "學號" } };
    adv.sel = { y: "後測", g: "教學法", x1: "前測", x2: "後測", a: "每週讀書時數", b: "後測", preds: ["每週讀書時數", "教學法"], vars: [], covs: ["前測"], items: ["動機1", "動機2", "動機3", "動機4"], times: ["前測", "後測", "追蹤"], rg: "教學法", rid: "學號", citems: ["效能1", "效能2", "效能3"] };
  } else {
    formState = { method: "desc", p: { vars: analysisVars().slice(0, 4).map(v => v.name) } };
    adv.sel = { y: ns[0] || "", g: cs[0] || "", x1: ns[0] || "", x2: ns[1] || "", a: ns[0] || "", b: ns[1] || "", preds: ns.slice(1, 3), vars: [], covs: [], items: ns.slice(0, 4), times: ns.slice(0, 3), rg: cs[0] || "", rid: "", citems: ns.slice(0, 3) };
  }
}

function applyOp(x) {
  switch (x.t) {
    case "type": {
      const v = S.vars.find(z => z.name === x.v); if (!v || v.type === x.to) return null;
      v.type = x.to;
      return { text: `將「${x.v}」設為${x.to === "num" ? "數值" : "類別"}變數`, R: x.to === "cat" ? `d[[${pq(x.v)}]] <- factor(d[[${pq(x.v)}]])` : `d[[${pq(x.v)}]] <- as.numeric(d[[${pq(x.v)}]])`, Py: x.to === "cat" ? `d[${pq(x.v)}] = d[${pq(x.v)}].astype("category")` : `d[${pq(x.v)}] = pd.to_numeric(d[${pq(x.v)}], errors="coerce")` };
    }
    case "reverse": {
      const i = vIdx(x.v); if (i < 0 || vIdx(x.nn) >= 0) return null;
      S.rows.forEach(r => r[x.nn] = okVal(x.v, r[x.v]) ? String(x.lo + x.hi - +r[x.v]) : "");
      S.vars.splice(i + 1, 0, { name: x.nn, type: "num" });
      return { text: `反向計分「${x.v}」→「${x.nn}」（${x.lo} + ${x.hi} − 原值）`, R: `d[[${pq(x.nn)}]] <- ${x.lo + x.hi} - d[[${pq(x.v)}]]`, Py: `d[${pq(x.nn)}] = ${x.lo + x.hi} - d[${pq(x.v)}]` };
    }
    case "miss": {
      const codes = (x.codes || []).map(String); S.missCodes = new Set();
      const names = S.vars.map(v => v.name); let hit = 0;
      S.rows.forEach(r => names.forEach(n => { if (codes.includes(String(r[n]).trim())) hit++; }));
      S.missCodes = new Set(codes);
      return { text: codes.length ? `將 ${codes.join("、")} 視為缺失值（共 ${hit} 格）` : "清除自訂缺失值代碼", R: codes.length ? `d[] <- lapply(d, function(x) replace(x, x %in% c(${codes.map(c => (isFinite(+c) ? c : pq(c))).join(", ")}), NA))` : "", Py: codes.length ? `d = d.replace([${codes.map(c => (isFinite(+c) ? `${c}, ${pq(c)}` : pq(c))).join(", ")}], pd.NA)` : "" };
    }
    case "compute": {
      const k = x.op, items = x.items || [], nn = x.nn;
      if (!nn || vIdx(nn) >= 0 || items.some(n => vIdx(n) < 0)) return null;
      S.rows.forEach(r => { if (!items.every(n => okVal(n, r[n]))) { r[nn] = ""; return; } const a = items.map(n => +r[n]); const v = k === "mean" ? mean(a) : k === "sum" ? sum(a) : a[1] - a[0]; r[nn] = String(+v.toFixed(6)); });
      S.vars.push({ name: nn, type: "num" });
      const label = { mean: "平均", sum: "加總", diff: "差異" }[k], rv = `c(${items.map(pq).join(", ")})`, pv = `[${items.map(pq).join(", ")}]`;
      return { text: `新增變數「${nn}」＝${items.join("、")}的${label}`, R: k === "mean" ? `d[[${pq(nn)}]] <- rowMeans(d[${rv}])` : k === "sum" ? `d[[${pq(nn)}]] <- rowSums(d[${rv}])` : `d[[${pq(nn)}]] <- d[[${pq(items[1])}]] - d[[${pq(items[0])}]]`, Py: k === "mean" ? `d[${pq(nn)}] = d[${pv}].mean(axis=1, skipna=False)` : k === "sum" ? `d[${pq(nn)}] = d[${pv}].sum(axis=1, min_count=${items.length})` : `d[${pq(nn)}] = d[${pq(items[1])}] - d[${pq(items[0])}]` };
    }
    case "cell": case "delrow":
    case "split": case "health": return applyHealthOperation(x);
    case "health-undo": return undoHealthOperation();
    case "merge": return mergeApply(x);
    case "l2w": return l2wApply(x);
  }
  return null;
}

function doOp(op) {
  op.id = op.id || uid(); op.at = Date.now();
  if (WORK.ready) formState.p = readForm();
  const res = applyOp(op);
  if (!res) { toast("此操作未產生變更"); return false; }
  beforeWorkspaceOp(op);
  markWorkspaceDirty();
  addLog("資料", res.text, res.R, res.Py);
  refreshAll();
  return true;
}

/* ------------------------------------------------------------------ Data View Rendering */
let EDIT = null;
function refreshData() {
  Grouping.refresh();
  const N = S.rows.length, names = S.vars.map(v => v.name), has = names.length > 0;
  $("#overview-rows").textContent = N.toLocaleString();
  $("#overview-vars").textContent = names.length;
  $("#data-empty").hidden = has;
  $("#data-main").hidden = !has;
  renderL2W(); renderMerge();
  $("#cv-items").innerHTML = `<div class="f" style="display:flex;flex-direction:column;gap:5px"><span class="hint" style="font-weight:500">要計算的數值變數</span>${multiList("cv-list", [], "num")}</div>`;
  if (S.missCodes.size) $("#miss-codes").value = [...S.missCodes].join(", ");
  $("#src-label").innerHTML = has ? `<b>${esc(S.source)}</b> · ${N} 列 × ${names.length} 欄` : "尚未載入資料";
  $$(".src-label-2").forEach(el => el.innerHTML = has ? `<b>${esc(S.source)}</b> · ${N} 列` : "尚未載入資料");
  $("#tele-title").textContent = has ? S.source.slice(0, 18) : "尚未載入資料";
  $("#tele-meta").textContent = has ? `${N} 筆樣本 · ${names.length} 個變數 · #${fingerprint().slice(0, 6)}` : "匯入 CSV / Excel 開始分析";
  const rc = $("#res-count");
  if (rc) { rc.hidden = !S.results.length; rc.textContent = S.results.length; }

  if (!has) return;
  // Audit once for both the queue and column summary.
  const outInfo = Object.create(null);
  S.vars.filter(v => v.type === "num").forEach(v => {
    const idx = S.rows.map((r, i) => (okVal(v.name, r[v.name]) ? i : -1)).filter(i => i >= 0);
    const a = idx.map(i => +S.rows[i][v.name]), o = iqrOut(a).map(j => idx[j]);
    outInfo[v.name] = o;
  });
  renderDataWorkspace(outInfo);
  const rows = S.vars.map((v, i) => {
    const vals = S.rows.map(r => r[v.name]), valid = vals.filter(x => okVal(v.name, x)), miss = WORK.audit.columns[i].missing;
    let summ = "", act = "";
    if (v.type === "num") {
      const a = valid.map(Number);
      summ = a.length > 1 ? `${I("M")} = ${fx(mean(a))}，${I("SD")} = ${fx(sd(a))}，範圍 ${fx(Math.min(...a), 1)}–${fx(Math.max(...a), 1)}` : "—";
      const u = new Set(a);
      if (a.length && u.size <= 10 && a.every(Number.isInteger) && !v.name.endsWith("_反向")) act = `<button class="btn ghost sm" type="button" data-reverse="${i}">反向計分</button>`;
    } else {
      const lv = levels(v.name);
      summ = lv.length > 6 ? `${lv.length} 個類別` : lv.map(l => `${esc(l)}（${S.rows.filter(r => r[v.name] === l).length}）`).join("、");
    }
    const o = outInfo[v.name] || [];
    return [`<button type="button" class="health-column-link" data-health-column="${i}">${esc(v.name)}</button>${v.excluded ? "（暫不分析）" : ""}`, `<span class="vt"><select id="vt-${i}" data-vtype="${i}"><option value="num"${v.type === "num" ? " selected" : ""}>數值</option><option value="cat"${v.type === "cat" ? " selected" : ""}>類別</option></select></span>`, valid.length, miss ? `<span class="pill warn">${miss}</span>` : "0", N ? healthPercent(miss * 100 / N) : "—", WORK.audit.columns[i].invalid, summ, o.length ? `<span class="pill bad">${o.length}</span> <span class="small muted">第 ${o.slice(0, 3).map(j => j + 1).join("、")} 列</span>` : "—", act];
  });
  $("#var-table").innerHTML = tbl(["變數", "型態", "有效", "缺失", "缺失率", "格式錯誤", "摘要", "極端值", ""], rows, { leftCols: [1, 6, 7, 8] });

  const outSet = new Set(Object.entries(outInfo).flatMap(([n, o]) => o.map(i => i + "|" + n)));
  const indices = healthPreviewIndices(), lim = S.previewLimit || 100, show = indices.slice(0, lim);
  if (EDIT) return;
  $("#preview").innerHTML = `<table class="apa"><thead><tr><th class="num" scope="col">資料列號</th>${names.map(n => `<th scope="col">${esc(n)}</th>`).join("")}</tr></thead><tbody>${show.map(i => { const r = S.rows[i]; return `<tr data-rid="${esc(r.__id)}"><td class="num rowno">${i + 1}<button class="delrow" type="button" data-delrow="${esc(r.__id)}"${S.rows.length <= 1 ? " disabled" : ""} aria-label="刪除第 ${i + 1} 列">×</button></td>${names.map(n => { const v = r[n], k = DataHealth.kind(v, varType(n), S.missCodes), o = outSet.has(i + "|" + n); return `<td class="ed ${k === "missing" ? "cell-miss" : k === "invalid" ? "cell-invalid" : o ? "cell-out" : healthCellClass(i, n)}${varType(n) === "num" ? " num" : ""}" data-col="${esc(n)}" tabindex="0" aria-label="第 ${i + 1} 列 ${esc(n)}：${k === "missing" ? "缺失" : esc(v)}，按 Enter 編輯">${k === "missing" ? "缺失" : esc(v)}</td>`; }).join("")}</tr>`; }).join("")}</tbody></table>${!indices.length ? '<p class="hint" style="padding:20px">沒有符合此條件的資料列。</p>' : ""}${indices.length > lim ? `<div style="padding:10px"><button class="btn ghost sm" type="button" id="more-rows">再顯示 200 列（符合 ${indices.length} 列）</button></div>` : ""}`;
  $("#preview-note").textContent = "點擊儲存格或按 Enter 編輯 · 橘：缺失 · 粉紅：格式錯誤 · 紫：疑似缺失碼 · 紅：極端值";
  $("#preview-count").textContent = `顯示 ${show.length} / ${indices.length} 列（目前共 ${N} 列）`;
}

function scanDataAutoFixes() {
  const fixes = [];
  // 3. ID-like columns misclassified as numeric
  S.vars.filter(v => v.type === "num" && /(id|編號|學號|code|序號)$/i.test(v.name)).forEach(v => {
    fixes.push({ id: "fix-id-" + v.name, kind: "type-cat", v: v.name, msg: `「${v.name}」像是受試者編號卻被判為數值變數`, btn: `改為類別型態` });
  });
  // 4. Negative-correlation reverse-scored Likert scale items (same prefix + digit, e.g. 依從性1..4)
  const groups = Object.create(null);
  S.vars.filter(v => v.type === "num" && !v.name.endsWith("_反向")).forEach(v => {
    const m = v.name.match(/^(.+?)(\d+)$/);
    if (m) { (groups[m[1]] = groups[m[1]] || []).push(v.name); }
  });
  Object.entries(groups).forEach(([prefix, items]) => {
    if (items.length < 3) return;
    const rows = cases(items);
    if (rows.length < 8) return;
    const mat = items.map(it => rows.map(r => +r[it]));
    const tot = rows.map((_, i) => sum(mat.map(c => c[i])));
    items.forEach((it, j) => {
      if (S.vars.some(v => v.name === it + "_反向")) return;
      const rest = tot.map((t, i) => t - mat[j][i]);
      const r = pearson(mat[j], rest);
      if (isFinite(r) && r < -0.05) {
        fixes.push({ id: "fix-rev-" + it, kind: "reverse", v: it, lo: Math.min(...mat[j]), hi: Math.max(...mat[j]), msg: `量表題項「${it}」與同量表其餘題呈負相關（r = ${fr(r)}），高度疑似未處理之反向題`, btn: `自動反向計分` });
      }
    });
  });
  return fixes;
}

$("#preview").addEventListener("keydown", e => { if (e.key === "Enter" && e.target.matches("td.ed")) { e.preventDefault(); e.target.click(); } });
$("#preview").addEventListener("click", e => {
  const td = e.target.closest("td.ed");
  if (!td || td.querySelector("input") || e.target.closest("button")) return;
  const rid = td.parentElement.dataset.rid, col = td.dataset.col, r = S.rows.find(x => x.__id === rid);
  if (!r) return;
  EDIT = { rid, col }; const old = r[col] ?? "";
  td.innerHTML = `<input class="cell-in" type="text" value="${esc(old)}">`;
  const inp = td.querySelector("input"); inp.focus(); inp.select();
  let done = false;
  const finish = commit => {
    if (done) return; done = true; EDIT = null;
    const v = inp.value.trim();
    if (!(commit && v !== old && doOp({ t: "cell", rid, col, val: v }))) refreshData();
  };
  inp.addEventListener("keydown", ev => { if (ev.key === "Enter") { ev.preventDefault(); finish(true); } if (ev.key === "Escape") finish(false); });
  inp.addEventListener("blur", () => finish(true));
});

/* ------------------------------------------------------------------ File Import, Merge & Long-to-Wide */
function showDataErr(m) { const el = $("#data-err"); el.textContent = m; el.hidden = !m; }
function tryLoad(text, src) { try { loadText(text, src); showDataErr(""); S.results = []; renderResults(); $("#data-import").open = false; toast("資料已載入：" + src); } catch (x) { showDataErr(x.message); } }
function cellStr(v) {
  if (v == null) return "";
  if (v instanceof Date) { if (isNaN(v)) return ""; const iso = new Date(v.getTime() - v.getTimezoneOffset() * 60000).toISOString(); return v.getHours() || v.getMinutes() ? iso.slice(0, 16).replace("T", " ") : iso.slice(0, 10); }
  if (typeof v === "number") return String(+v.toPrecision(15));
  if (typeof v === "boolean") return v ? "TRUE" : "FALSE";
  return String(v);
}
let wbPending = null;
function loadSheet(wb, name, fname) {
  const arr = XLSX.utils.sheet_to_json(wb.Sheets[name], { header: 1, raw: true, defval: "" }).map(r => r.map(cellStr));
  try { loadArray(arr, `${fname}（${name}）`); showDataErr(""); S.results = []; renderResults(); $("#sheet-pick").hidden = true; wbPending = null; $("#data-import").open = false; toast("工作表已載入"); }
  catch (x) { showDataErr(`工作表「${name}」：${x.message}`); }
}
function readFile(file) {
  if (!file) return;
  if (/\.(xlsx|xlsm|xls|ods)$/i.test(file.name)) {
    if (typeof XLSX === "undefined") { showDataErr("Excel 讀取元件尚未載入，請檢查網路或先轉存 CSV。"); return; }
    const rd = new FileReader();
    rd.onload = () => {
      try {
        const wb = XLSX.read(new Uint8Array(rd.result), { type: "array", cellDates: true });
        const names = wb.SheetNames.filter(n => wb.Sheets[n] && wb.Sheets[n]["!ref"]);
        if (!names.length) { showDataErr("此活頁簿沒有含資料的工作表。"); return; }
        if (names.length === 1) loadSheet(wb, names[0], file.name);
        else { wbPending = { wb, fname: file.name }; $("#sheet-sel").innerHTML = names.map(n => `<option value="${esc(n)}">${esc(n)}</option>`).join(""); $("#sheet-pick").hidden = false; showDataErr(""); }
      } catch (x) { showDataErr("無法讀取此 Excel 檔（可能有密碼保護或格式損毀）。"); }
    };
    rd.readAsArrayBuffer(file); return;
  }
  const fr2 = new FileReader(); fr2.onload = () => tryLoad(fr2.result, file.name); fr2.readAsText(file, "utf-8");
}

$("#file-in").addEventListener("change", e => readFile(e.target.files[0]));
$("#sheet-load").addEventListener("click", () => { if (wbPending) loadSheet(wbPending.wb, $("#sheet-sel").value, wbPending.fname); });
$("#paste-load").addEventListener("click", () => { const t = $("#paste-in").value; if (!t.trim()) { showDataErr("請先貼上資料。"); return; } tryLoad(t, "貼上的資料"); });
const dz = $("#dropzone");
["dragenter", "dragover"].forEach(ev => dz.addEventListener(ev, e => { e.preventDefault(); dz.classList.add("over"); }));
["dragleave", "drop"].forEach(ev => dz.addEventListener(ev, e => { e.preventDefault(); dz.classList.remove("over"); }));
dz.addEventListener("drop", e => readFile(e.dataTransfer.files[0]));

$("#miss-apply").addEventListener("click", () => {
  const codes = $("#miss-codes").value.split(/[,，、\s]+/).map(x => x.trim()).filter(Boolean);
  if (doOp({ t: "miss", codes })) toast(codes.length ? "已套用缺失值代碼" : "已清除缺失值代碼");
});
$("#cv-run").addEventListener("click", () => {
  const k = $("#cv-op").value, items = $$("#cv-list input:checked").map(i => i.value), label = { mean: "平均", sum: "加總", diff: "差異" }[k];
  if (k === "diff" ? items.length !== 2 : items.length < 2) { toast(k === "diff" ? "「差異」需剛好勾選兩個變數" : "請至少勾選兩個變數"); return; }
  const nn = $("#cv-name").value.trim() || (k === "diff" ? `${items[1]}−${items[0]}` : `${items[0]}等${items.length}題${label}`);
  if (S.vars.some(v => v.name === nn)) { toast(`已存在「${nn}」`); return; }
  if (doOp({ t: "compute", op: k, items, nn })) { $("#cv-name").value = ""; toast(`已新增變數「${nn}」`); }
});

/* ---- Merge & L2W ---- */
function fileToSheets(file, done, err) {
  if (/\.(xlsx|xlsm|xls|ods)$/i.test(file.name)) {
    if (typeof XLSX === "undefined") { err("Excel 元件未載入。"); return; }
    const rd = new FileReader();
    rd.onload = () => { try { const wb = XLSX.read(new Uint8Array(rd.result), { type: "array", cellDates: true }); const sh = wb.SheetNames.filter(n => wb.Sheets[n] && wb.Sheets[n]["!ref"]).map(n => ({ name: n, arr: XLSX.utils.sheet_to_json(wb.Sheets[n], { header: 1, raw: true, defval: "" }).map(r => r.map(cellStr)) })); sh.length ? done(sh) : err("活頁簿沒有資料。"); } catch (x) { err("無法讀取此 Excel 檔。"); } };
    rd.readAsArrayBuffer(file); return;
  }
  const rd = new FileReader(); rd.onload = () => done([{ name: "", arr: parseCSV(rd.result) }]); rd.readAsText(file, "utf-8");
}
function arrToTable(arr) {
  arr = arr.filter(r => r.some(x => String(x ?? "").trim() !== "")); if (arr.length < 2) return null;
  const width = Math.max(...arr.map(r => r.length)), seen = {};
  const names = Array.from({ length: width }, (_, i) => { const base = String(arr[0][i] ?? "").trim() || "V" + (i + 1); let n = base, k = 2; while (seen[n] || n === "__id") n = base + "_" + k++; seen[n] = 1; return n; });
  return { names, rows: arr.slice(1).map(r => { const o = {}; names.forEach((n, i) => o[n] = String(r[i] ?? "").trim()); return o; }) };
}
const normKey = v => { const s = String(v ?? "").trim(); return s !== "" && isFinite(+s) ? String(+s) : s; };
let MG = null;
function setMergeSource(sheets, label) { MG = { label, sheets, si: 0, how: "left", lk: null, rk: null }; buildMG(); }
function buildMG() { const t = arrToTable(MG.sheets[MG.si].arr); if (!t) { toast("第二個檔案無資料"); MG = null; renderMerge(); return; } MG.names = t.names; MG.rows = t.rows; MG.lk = null; MG.rk = null; renderMerge(); }
function mergeStats() {
  const cur = S.vars.map(v => v.name), curSet = new Set(cur);
  if (MG.how === "append") { const nc = MG.names.filter(n => !curSet.has(n)); return { text: `將於下方新增 ${MG.rows.length} 列${nc.length ? `（新欄位：${nc.slice(0, 6).map(esc).join("、")}）` : ""}。`, ok: true }; }
  const rc = new Map(); MG.rows.forEach(r => { const k = normKey(r[MG.rk]); if (k !== "") rc.set(k, (rc.get(k) || 0) + 1); });
  const dupR = [...rc.values()].filter(c => c > 1).length, lkeys = new Set(S.rows.map(r => normKey(r[MG.lk])));
  const matched = S.rows.filter(r => rc.has(normKey(r[MG.lk]))).length, lonly = S.rows.length - matched, ronly = [...rc.keys()].filter(k => !lkeys.has(k)).length;
  const nc = MG.names.filter(n => n !== MG.rk);
  return { ok: !dupR, text: `${dupR ? `<b style="color:var(--bad)">第二個檔案有 ${dupR} 個重複鍵值，請先去重。</b> ` : ""}成功配對 ${matched} 列（左獨有 ${lonly}、右獨有 ${ronly}），將加入 ${nc.length} 個欄位。` };
}
function renderMerge() {
  const box = $("#merge-ui"); if (!MG) { box.innerHTML = ""; return; }
  const cur = S.vars.map(v => v.name), common = MG.names.find(n => cur.includes(n));
  if (MG.lk == null || !cur.includes(MG.lk)) MG.lk = common || cur[0];
  if (MG.rk == null) MG.rk = common || MG.names[0];
  const st = mergeStats();
  box.innerHTML = `<p class="small">第二個檔案：<b>${esc(MG.label)}</b>（${MG.rows.length} 列 × ${MG.names.length} 欄）</p>
    ${MG.sheets.length > 1 ? `<label class="f">工作表<select id="mg-sheet">${MG.sheets.map((s, i) => `<option value="${i}"${i === MG.si ? " selected" : ""}>${esc(s.name)}</option>`).join("")}</select></label>` : ""}
    <label class="f">合併方式<select id="mg-how">${[["left", "左合併（保留目前全部列）"], ["inner", "內合併（僅保留交集）"], ["full", "完全合併（兩邊皆保留）"], ["append", "上下堆疊（新增受試者）"]].map(([k, l]) => `<option value="${k}"${MG.how === k ? " selected" : ""}>${l}</option>`).join("")}</select></label>
    ${MG.how !== "append" ? `<div class="power-grid"><label class="f">目前資料鍵值<select id="mg-lk">${cur.map(n => `<option value="${esc(n)}"${n === MG.lk ? " selected" : ""}>${esc(n)}</option>`).join("")}</select></label><label class="f">第二檔鍵值<select id="mg-rk">${MG.names.map(n => `<option value="${esc(n)}"${n === MG.rk ? " selected" : ""}>${esc(n)}</option>`).join("")}</select></label></div>` : ""}
    <p class="hint">${st.text}</p>
    <div class="row"><button class="btn sm" type="button" id="mg-go"${st.ok ? "" : " disabled"}>執行合併</button><button class="btn quiet sm" type="button" id="mg-cancel">取消</button></div>`;
}
$("#merge-ui").addEventListener("change", e => {
  if (!MG) return; const t = e.target;
  if (t.id === "mg-sheet") { MG.si = +t.value; buildMG(); return; }
  if (t.id === "mg-how") MG.how = t.value;
  if (t.id === "mg-lk") MG.lk = t.value;
  if (t.id === "mg-rk") MG.rk = t.value;
  renderMerge();
});
$("#merge-file").addEventListener("change", e => { const f = e.target.files[0]; if (!f) return; fileToSheets(f, sh => setMergeSource(sh, f.name), m => toast(m)); e.target.value = ""; });
$("#merge-sample").addEventListener("click", () => { const sm = sampleMergeCSV(); setMergeSource([{ name: "", arr: parseCSV(sm.csv) }], sm.name); });

function doMerge() {
  const st = mergeStats(); if (!st.ok) return;
  const op = { t: "merge", how: MG.how, lk: MG.lk, rk: MG.rk, label: MG.label, csv: csvOf(MG.names, MG.rows) };
  if (doOp(op)) { MG = null; renderMerge(); toast(`合併完成：${S.rows.length} 列 × ${S.vars.length} 欄`); }
}
function mergeApply(x) {
  const t = arrToTable(parseCSV(x.csv || "")); if (!t) return null;
  const names = t.names, rrows = t.rows, how = x.how, cur = S.vars.map(v => v.name), curSet = new Set(cur), before = S.rows.length;
  if (how !== "append" && (vIdx(x.lk) < 0 || !names.includes(x.rk))) return null;
  let k = 0; const nid = () => `${x.id}:${k++}`, uniq = n => { let y = n + "_2", j = 3; while (curSet.has(y)) y = n + "_" + j++; curSet.add(y); return y; };
  let newCols;
  if (how === "append") {
    newCols = names.filter(n => !cur.includes(n)).map(n => [n, n]); newCols.forEach(([n]) => curSet.add(n));
    S.rows.forEach(r => newCols.forEach(([, nn]) => r[nn] = ""));
    rrows.forEach(r => { const o = { __id: nid() }; cur.forEach(n => o[n] = names.includes(n) ? r[n] : ""); newCols.forEach(([n, nn]) => o[nn] = r[n]); S.rows.push(o); });
  } else {
    newCols = names.filter(n => n !== x.rk).map(n => [n, curSet.has(n) ? uniq(n) : (curSet.add(n), n)]);
    const rmap = new Map(); rrows.forEach(r => { const kk = normKey(r[x.rk]); if (kk !== "") rmap.set(kk, r); });
    const used = new Set(), out = [];
    S.rows.forEach(row => { const kk = normKey(row[x.lk]), r = rmap.get(kk); if (!r && how === "inner") return; if (r) used.add(kk); const o = { ...row }; newCols.forEach(([n, nn]) => o[nn] = r ? r[n] : ""); out.push(o); });
    if (how === "full") rmap.forEach((r, kk) => { if (used.has(kk)) return; const o = { __id: nid() }; cur.forEach(n => o[n] = ""); o[x.lk] = r[x.rk]; newCols.forEach(([n, nn]) => o[nn] = r[n]); out.push(o); });
    if (before && !out.length) { toast("沒有符合的合併資料，已保留原表。"); return null; }
    S.rows = out;
  }
  newCols.forEach(([, nn]) => S.vars.push({ name: nn, type: inferType(nn) }));
  const hw = { left: "left_join", inner: "inner_join", full: "full_join" }[how];
  return { text: `${how === "append" ? "上下堆疊" : "合併"}「${x.label || "第二檔"}」：${before} → ${S.rows.length} 列`, R: `d2 <- read.csv("second.csv", fileEncoding="UTF-8", check.names=FALSE)\n${how === "append" ? "d <- dplyr::bind_rows(d, d2)" : `d <- dplyr::${hw}(d, d2, by = c(${pq(x.lk)} = ${pq(x.rk)}))`}`, Py: `d2 = pd.read_csv("second.csv")\n${how === "append" ? "d = pd.concat([d, d2], ignore_index=True)" : `d = d.merge(d2, how="${how === "full" ? "outer" : how}", left_on=${pq(x.lk)}, right_on=${pq(x.rk)})`}` };
}

function renderL2W() {
  const keep = { id: $("#lw-id")?.value, t: $("#lw-time")?.value };
  $("#l2w-ui").innerHTML = `<div class="power-grid"><label class="f" for="lw-id">受試者編號<select id="lw-id">${varOptions("any", keep.id)}</select></label><label class="f" for="lw-time">時間／情境欄位<select id="lw-time">${varOptions("any", keep.t)}</select></label></div><div class="f" style="display:flex;flex-direction:column;gap:5px"><span class="hint" style="font-weight:500">要展開的數值欄位</span>${multiList("lw-vals", [], "num")}</div><button class="btn ghost sm" type="button" id="lw-go">轉成寬格式</button>`;
}
function l2wPlan(x) {
  const id = x.idv, tv = x.tv, vals = x.vals || [];
  if (!id || !tv || id === tv || vIdx(id) < 0 || vIdx(tv) < 0) return { err: "請選擇不同的受試者編號與時間欄位" };
  if (!vals.length || vals.includes(id) || vals.includes(tv)) return { err: "請勾選要展開的數值變數" };
  const rows = S.rows.filter(r => !isMiss(r[id]) && !isMiss(r[tv])), times = levels(tv, rows);
  if (times.length < 2) return { err: "時間欄位至少需兩個不同值" };
  if (times.length > 20) return { err: `時間欄位有 ${times.length} 個值，過多` };
  const seen = new Set();
  for (const r of rows) { const k = r[id] + "\u0001" + r[tv]; if (seen.has(k)) return { err: `「${r[id]}」在「${r[tv]}」重複出現` }; seen.add(k); }
  const others = S.vars.map(v => v.name).filter(n => n !== id && n !== tv && !vals.includes(n));
  const order = [], by = new Map();
  rows.forEach(r => { if (!by.has(r[id])) { by.set(r[id], []); order.push(r[id]); } by.get(r[id]).push(r); });
  return { id, tv, vals, times, others, order, by };
}
function l2wApply(x) {
  const p = l2wPlan(x); if (p.err) return null;
  const { id, tv, vals, times, others, order, by } = p;
  const taken = new Set([id, ...others]), nm = (v, t) => { let n = vals.length === 1 ? String(t) : `${v}_${t}`; while (taken.has(n)) n += "_"; taken.add(n); return n; };
  const cols = []; vals.forEach(v => times.forEach(t => cols.push({ v, t, n: nm(v, t) })));
  const before = S.rows.length;
  const out = order.map((k, i) => { const rs = by.get(k), o = { __id: `${x.id}:${i}`, [id]: k }; others.forEach(n => o[n] = rs[0][n]); cols.forEach(c => { const r = rs.find(z => z[tv] === c.t); o[c.n] = r ? r[c.v] : ""; }); return o; });
  S.rows = out; S.vars = [S.vars.find(v => v.name === id), ...others.map(n => S.vars.find(v => v.name === n)), ...cols.map(c => ({ name: c.n, type: "num" }))];
  return { text: `長格式轉寬格式：${before} 列 → ${out.length} 人`, R: `d <- tidyr::pivot_wider(d, id_cols = c(${[id, ...others].map(pq).join(", ")}), names_from = ${rq(tv)}, values_from = c(${vals.map(rq).join(", ")}))`, Py: `d = d.pivot_table(index=${pq(id)}, columns=${pq(tv)}, values=[${vals.map(pq).join(", ")}], aggfunc="first").reset_index()` };
}
function doL2W() {
  const x = { t: "l2w", idv: $("#lw-id").value, tv: $("#lw-time").value, vals: $$("#lw-vals input:checked").map(i => i.value) };
  const p = l2wPlan(x); if (p.err) { toast(p.err); return; }
  if (doOp(x)) toast(`已轉為寬格式（${S.rows.length} 人）`);
}

/* ------------------------------------------------------------------ Form Helpers & Analysis Execution */
function varOptions(type, sel, empty = "— 請選擇 —") {
  const list = analysisVars().filter(v => type === "any" || v.type === type);
  return `<option value="">${empty}</option>` + list.map(v => `<option value="${esc(v.name)}"${v.name === sel ? " selected" : ""}>${esc(v.name)}（${v.type === "num" ? "數值" : "類別"}）</option>`).join("");
}
function multiList(id, sel = [], type = "any") {
  return `<div class="checks-list" id="${id}">${analysisVars().map((v, i) => [v, i]).filter(([v]) => type === "any" || v.type === type).map(([v, i]) => `<label><input type="checkbox" id="${id}-${i}" value="${esc(v.name)}"${sel.includes(v.name) ? " checked" : ""}> ${esc(v.name)}<span class="tag">${v.type === "num" ? "數值" : "類別"}</span></label>`).join("")}</div>`;
}

let formState = { method: "rm", p: { times: ["基準期HbA1c", "第8週HbA1c", "第16週HbA1c"], g: "療程組別", id: "受試者ID" } };
function renderForm() {
  const hidden = S.vars.filter(v => v.excluded);
  $("#analysis-exclusions").hidden = !hidden.length;
  $("#analysis-exclusions").innerHTML = hidden.length ? `暫不分析：${hidden.map(v => esc(v.name)).join("、")}。<a href="#data">回資料健檢管理</a>` : "";
  $("#m-method").innerHTML = methodSections.map(([section,keys])=>`<optgroup label="${section}">`+keys.map(k=>`<option value="${k}"${k===formState.method?" selected":""}>${esc(METHODS[k].name)}</option>`).join("")+"</optgroup>").join("");
  const m = METHODS[formState.method], p = formState.p;
  $("#method-help").hidden=!m.help;
  $("#method-help").textContent=m.help||"";
  if(formState.method==="meta"){
    const example=document.createElement("button");
    example.type="button";example.className="btn ghost sm";example.textContent="下載統合分析範例 CSV";
    example.onclick=()=>saveFile("BioNova_Meta_example.csv","\uFEFF研究名稱,效果量,標準誤\n模擬研究 A,0.20,0.12\n模擬研究 B,-0.10,0.18\n模擬研究 C,0.90,0.30\n模擬研究 D,0.50,0.16\n","text/csv;charset=utf-8");
    $("#method-help").append(" ",example);
  }
  $("#m-fields").innerHTML = m.fields.map(f => {
    if(f.reference) {
      const source=p.pred?.length===1?p.pred[0]:"";
      if(!source||varType(source)!=="cat")return '<input id="f-reference" type="hidden" value="">';
      const lv=levels(source);
      return `<label class="f" for="f-reference">${f.label}<select id="f-reference">${lv.map(v=>`<option value="${esc(v)}"${p.reference===v?" selected":""}>${esc(groupLabel(source,v))}</option>`).join("")}</select></label>`;
    }
    if(f.choices || f.from) {
      const source=p[f.from];
      const lv=f.from && source && analysisVars().some(v=>v.name===source)?levels(source):[];
      const opts=f.choices || (lv.length===2 || (formState.method==="km" && lv.length===1)?lv.map(v=>[v,v]):[]);
      const hint=f.from?`<option value="">${!source?"請先選欄位":!opts.length?"需恰有兩個類別":"請指定類別"}</option>`:"";
      return `<label class="f" for="f-${f.k}">${f.label}<select id="f-${f.k}">${hint}${opts.map(([v,label])=>`<option value="${esc(v)}"${p[f.k]===v?" selected":""}>${esc(label)}</option>`).join("")}</select></label>`;
    }
    if (f.factors) {
      const facs = p.factors && p.factors.length ? p.factors : [{ name: "因素1", items: [] }];
      return `<div class="stack"><span class="hint" style="font-weight:500">${f.label}</span>${facs.map((fc, i) => `<div class="fac"><div class="row"><input type="text" id="fac-name-${i}" value="${esc(fc.name)}" style="flex:1 1 120px">${facs.length > 1 ? `<button class="btn quiet sm" type="button" data-delfac="${i}">移除</button>` : ""}</div>${multiList("fac-items-" + i, fc.items || [], "num")}</div>`).join("")}${facs.length < 6 ? `<button class="btn ghost sm" type="button" id="add-fac">+ 增加因素</button>` : ""}</div>`;
    }
    if (f.input === "number") {
      const val = p[f.k] != null && p[f.k] !== "" ? p[f.k] : (f.def ?? 0);
      return `<label class="f" for="f-${f.k}">${f.label}<input type="number" step="any" id="f-${f.k}" value="${esc(val)}"></label>`;
    }
    return f.multi
      ? `<div class="f" style="display:flex;flex-direction:column;gap:5px"><span class="hint" style="font-weight:500">${f.label}</span>${multiList("f-" + f.k, p[f.k] || [], f.type)}</div>`
      : `<label class="f" for="f-${f.k}">${f.label}<select id="f-${f.k}">${varOptions(f.type, p[f.k], f.optional ? "（不使用）" : undefined)}</select></label>`;
  }).join("");
  syncCatHighlight();
}
function readForm() {
  const m = METHODS[formState.method], p = {};
  m.fields.forEach(f => {
    if (f.factors) p.factors = $$("#m-fields .fac").map((el, i) => ({ name: ($("#fac-name-" + i).value || "").trim() || `因素${i + 1}`, items: $$(`#fac-items-${i} input:checked`).map(x => x.value) }));
    else if (f.input === "number") p[f.k] = $("#f-" + f.k)?.value ?? f.def ?? 0;
    else p[f.k] = f.multi ? $$(`#f-${f.k} input:checked`).map(i => i.value) : $("#f-" + f.k).value;
  });
  return p;
}

$("#m-fields").addEventListener("change",e=>{
  if(formState.method==="cox" && e.target.closest("#f-pred")){
    const id=e.target.id;
    formState.p=readForm();delete formState.p.reference;renderForm();
    document.getElementById(id)?.focus({preventScroll:true});return;
  }
  const f=METHODS[formState.method].fields.find(f=>f.from && e.target.id==="f-"+f.from);
  if(f) { formState.p=readForm(); formState.p[f.k]="";renderForm(); }
});
function survivalParams(method,group) {
  const previous=["km","cox"].includes(formState.method)?readForm():{};
  const names=analysisVars().map(v=>v.name);
  const time=numVars().includes(previous.time)?previous.time:numVars().find(n=>/^(os[._ ]?(time|months|days)|追蹤月數|追蹤時間|存活時間)$/i.test(n))||"";
  const event=names.includes(previous.event)&&previous.event!==group?previous.event:names.find(n=>n!==group&&/^(os([._ ]?status)?|vital_status|事件發生|事件狀態)$/i.test(n))||"";
  const lv=event?levels(event):[];
  const positive=(previous.event===event&&lv.includes(previous.positive)?previous.positive:lv.find(v=>/^(1|是|死亡|dead|deceased|1:\s*(dead|deceased))$/i.test(v)))||"";
  return {time,event,positive,...(method==="km"?{g:group}:{pred:[group],reference:levels(group)[0]})};
}
function smartParamsFor(method) {
  if(method==="cox" || method==="km"){
    const last=analysisVars().filter(v=>v.type==="cat" && v.groups).at(-1);
    if(last) {
      const prev=["km","cox"].includes(formState.method)?readForm():{};
      const prior=prev.g || (prev.pred?.length===1?prev.pred[0]:"");
      return survivalParams(method,analysisVars().some(v=>v.name===prior&&v.groups)?prior:last.name);
    }
  }
  if(AnalysisLibrary.extra[method])return AnalysisLibrary.defaults(method);
  const ns = numVars(), cs = catVars();
  const has = n => analysisVars().some(v => v.name === n);
  const twoCats = cs.filter(c => levels(c).length === 2);
  const multiCats = cs.filter(c => levels(c).length >= 3 && levels(c).length <= 8);
  const bio = has("基準期HbA1c") && !S.vars.some(v => v.excluded);
  switch (method) {
    case "desc": return { vars: bio ? ["療程組別", "年齡", "BMI", "基準期HbA1c", "第8週HbA1c"] : analysisVars().slice(0, 5).map(v => v.name) };
    case "onesamp": return { y: bio ? "第8週HbA1c" : ns[0] || "", mu: bio ? 7.0 : 0 };
    case "ttest": return { y: bio ? "第8週HbA1c" : ns[0] || "", g: twoCats[0] || cs[0] || "" };
    case "paired": return { x1: bio ? "基準期HbA1c" : ns[0] || "", x2: bio ? "第8週HbA1c" : ns[1] || "" };
    case "anova": return { y: bio ? "第8週HbA1c" : ns[0] || "", g: multiCats[0] || cs[0] || "" };
    case "twoway": return { y: bio ? "第8週HbA1c" : ns[0] || "", a: multiCats[0] || cs[0] || "", b: twoCats[0] || cs[1] || "" };
    case "ancova": return { y: bio ? "第8週HbA1c" : ns[1] || ns[0] || "", g: multiCats[0] || cs[0] || "", covs: bio ? ["基準期HbA1c"] : ns.slice(0, 1) };
    case "rm": return bio ? { times: ["基準期HbA1c", "第8週HbA1c", "第16週HbA1c"], g: "療程組別", id: "受試者ID" } : { times: ns.slice(0, 3), g: cs[0] || "", id: "" };
    case "km": return bio ? { time: "追蹤月數", event: "事件發生", positive:"1", g: "療程組別" } : { time: ns[0] || "", event: twoCats[0] || ns[1] || "", g: cs[0] || "" };
    case "roc": return bio ? { score: "第8週HbA1c", y: "血糖達標" } : { score: ns[0] || "", y: twoCats[0] || cs[0] || "" };
    case "chisq": return bio ? { a: "療程組別", b: "血糖達標" } : { a: cs[0] || "", b: cs[1] || "" };
    case "mcnemar": return bio ? { a: "前測達標", b: "血糖達標" } : { a: twoCats[0] || cs[0] || "", b: twoCats[1] || cs[1] || "" };
    case "corr": return bio ? { x: "基準期HbA1c", y: "第8週HbA1c" } : { x: ns[0] || "", y: ns[1] || "" };
    case "linreg": return bio ? { y: "第8週HbA1c", preds: ["年齡", "BMI", "基準期HbA1c", "療程組別"] } : { y: ns[0] || "", preds: ns.slice(1, 3) };
    case "logreg": return bio ? { y: "血糖達標", preds: ["年齡", "BMI", "療程組別"] } : { y: twoCats[0] || cs[0] || "", preds: ns.slice(0, 2) };
    case "reliab": return bio ? { items: ["依從性1", "依從性2", "依從性3", "依從性4"] } : { items: ns.slice(-4) };
    case "cfa": return bio ? { factors: [{ name: "耐受度", items: ["耐受度1", "耐受度2", "耐受度3"] }] } : { factors: [{ name: "因素1", items: ns.slice(-3) }] };
    default: return {};
  }
}

let PENDING_RECOVERY = null;
function suggestMethodAutoFix(method, p) {
  const box = $("#m-autofix"); if (!box) return;
  PENDING_RECOVERY = null; box.hidden = true; box.innerHTML = "";
  if (method === "ttest" && p.g && levels(p.g).length > 2) {
    PENDING_RECOVERY = { m: "anova", p: { y: p.y, g: p.g } };
    box.innerHTML = `<div class="autofix-card-bar"><span class="small">偵測到「${esc(p.g)}」有 ${levels(p.g).length} 組（超過 2 組）</span><button class="btn sm" type="button" id="m-recover-go">✦ 智慧糾錯：自動改用「單因子 ANOVA」並執行</button></div>`;
    box.hidden = false;
  } else if (method === "anova" && p.g && levels(p.g).length === 2) {
    PENDING_RECOVERY = { m: "ttest", p: { y: p.y, g: p.g } };
    box.innerHTML = `<div class="autofix-card-bar"><span class="small">「${esc(p.g)}」僅有 2 組，使用 Welch t 檢定更直接</span><button class="btn sm" type="button" id="m-recover-go">✦ 智慧糾錯：改用「獨立樣本 t 檢定」並執行</button></div>`;
    box.hidden = false;
  } else if (method === "mcnemar" && p.a && p.b && (levels(p.a).length > 2 || levels(p.b).length > 2)) {
    PENDING_RECOVERY = { m: "chisq", p: { a: p.a, b: p.b } };
    box.innerHTML = `<div class="autofix-card-bar"><span class="small">類別超過 2 類，改用一般卡方獨立性檢定</span><button class="btn sm" type="button" id="m-recover-go">✦ 智慧糾錯：改用「卡方檢定」並執行</button></div>`;
    box.hidden = false;
  } else if (method === "paired" && p.x1 && p.x1 === p.x2) {
    const other = numVars().find(v => v !== p.x1);
    if (other) {
      PENDING_RECOVERY = { m: "paired", p: { x1: p.x1, x2: other } };
      box.innerHTML = `<div class="autofix-card-bar"><span class="small">兩次測量選了相同欄位</span><button class="btn sm" type="button" id="m-recover-go">✦ 自動配對「${esc(p.x1)} → ${esc(other)}」並執行</button></div>`;
      box.hidden = false;
    }
  }
}

$("#m-method").addEventListener("change", e => { formState = { method: e.target.value, p: smartParamsFor(e.target.value) }; renderForm(); $("#m-err").hidden = true; $("#m-autofix").hidden = true; });
$("#m-run").addEventListener("click", () => {
  formState.p = readForm(); const err = $("#m-err"), af = $("#m-autofix");
  try { runAnalysis(formState.method, formState.p); err.hidden = true; if (af) af.hidden = true; $("#results").scrollIntoView({ behavior: RMOT() ? "auto" : "smooth", block: "start" }); }
  catch (x) { err.textContent = x.message; err.hidden = false; suggestMethodAutoFix(formState.method, formState.p); }
});

function runAnalysis(method, params, quiet) {
  requireAnalysisVars(method, params);
  const r = RUN[method](params);
  r.id = ++S.seq; r.params = JSON.parse(JSON.stringify(params)); r.method = method; r.time = nowTime(); r.excluded = S.rows.length - r.n;
  r.dataStamp = dataStamp();
  S.results.unshift(r);
  markWorkspaceDirty();
  addLog("分析", `${METHODS[method].name}：${r.vars.join("、")}`, r.code.R || "# 此分析請從 BioNova 專案重算", r.code.Python || "# 此分析請從 BioNova 專案重算");
  renderResults(); animateFresh(r.id);
  const rc = $("#res-count"); if (rc) { rc.hidden = false; rc.textContent = S.results.length; }
  if (!quiet) toast("統計分析完成 ✦");
  return r;
}

function axisPanel(r) {
  const a = r.axis || {}, v = (ax, k) => { const x = a[ax] && a[ax][k]; return Number.isFinite(x) ? x : ""; };
  const f = (ax, k, lab) => `<label>${lab}<input type="number" step="any" data-ax="${ax}.${k}" value="${v(ax, k)}" placeholder="自動"></label>`;
  return `<details class="fold axis-fold" data-axis-for="${r.id}"${r.axisOpen ? " open" : ""}><summary>微調座標軸範圍與刻度間距（X / Y Axis）</summary><div class="fold-body">
    <div class="sec-title" style="margin:0">Y 軸（縱軸）</div><div class="axis-grid">${f("y", "min", "最小值")}${f("y", "max", "最大值")}${f("y", "step", "刻度間距")}</div>
    <div class="sec-title" style="margin:6px 0 0">X 軸（數值橫軸，如散佈圖、直方圖）</div><div class="axis-grid">${f("x", "min", "最小值")}${f("x", "max", "最大值")}${f("x", "step", "刻度間距")}</div>
    <div class="row"><button class="btn sm" type="button" data-axapply="${r.id}">套用座標軸</button><button class="btn ghost sm" type="button" data-axreset="${r.id}">恢復自動</button></div>
    <p class="hint">空白代表自動。字型、字級與配色在上方「進階圖表設定」即時設定，下載 PNG／SVG 皆套用此參數。</p></div></details>`;
}

function rerunCharts(r) {
  AXIS_OV = r.axis || null;
  try { requireAnalysisVars(r.method, r.params); const nr = RUN[r.method](r.params); r.charts = nr.charts; }
  catch (e) { toast("請重新執行分析以更新圖表"); }
  finally { AXIS_OV = null; }
  r.axisOpen = true; renderResults(); animateFresh(r.id);
}

function renderResult(r) {
  const t = TEACH[r.teach],extended=!!AnalysisLibrary.extra[r.method] || (r.method==="km" && !r.code.R);
  return `<article class="result" id="res-${r.id}">
    <div class="rh">
      <div><span class="rid">#${String(r.id).padStart(2, "0")} · ${r.time}</span><h2>${esc(r.title)}</h2></div>
      <div class="row">
        <span class="meta">n = ${r.n}${r.excluded > 0 ? `（未納入 ${r.excluded} 筆）` : ""}</span>
        <button class="btn ghost sm" type="button" data-addrep="${r.id}">加入報告</button>
        <details class="exp-menu"><summary class="btn ghost sm">匯出</summary><div class="exp-drop">
          <button type="button" data-copy-word="${r.id}">Word 文件</button>
          <button type="button" data-dl-tex="${r.id}">LaTeX 表格</button>
          <button type="button" data-dl-md="${r.id}">Markdown 報告</button>
        </div></details>
        <button class="btn quiet sm" type="button" data-remove="${r.id}">移除</button>
      </div>
    </div>
    <div class="rbody">
      ${r.dataStamp && r.dataStamp !== dataStamp() ? `<div class="err">此結果使用先前版本的資料。清理或修改後，請重新執行分析。<button class="btn ghost sm" type="button" data-refresh-analysis="${r.id}">使用目前資料重算</button></div>` : ""}
      <p class="headline">${r.headline}</p>
      ${r.fixes && r.fixes.length ? `<div class="autofix-card-bar">${r.fixes.map((fxItem, idx) => `<button class="btn sm" type="button" data-resfix="${r.id}:${idx}">${esc(fxItem.label)}</button>`).join("")}</div>` : ""}
      <details class="fold result-diagnostics"><summary>前提假設與資料診斷</summary><div class="fold-body"><ul class="checks">${r.checks.map(c => `<li><span class="pill ${c.s}">${pillTxt[c.s]}</span><span><b>${c.name}</b>：${c.text}</span></li>`).join("")}</ul></div></details>
      <div class="res-grid${r.charts.length ? "" : " no-figures"}"><div class="stack result-figures">${r.charts.join("")}${r.charts.length && !extended ? axisPanel(r) : ""}</div>
        <div class="stack result-summary">
        <section class="apa-box"><div class="row" style="justify-content:space-between"><div class="sec-title" style="margin:0">APA 格式報告文字</div><button class="btn ghost sm" type="button" data-copy-apa="${r.id}">複製文字</button></div><p class="apa-text" id="apa-${r.id}">${r.apa}</p></section>
        <section class="ai-box"><div class="row" style="justify-content:space-between"><div class="sec-title" style="margin:0">AI 白話解讀</div><button class="btn ghost sm" type="button" data-ai-explain="${r.id}">✦ 請 AI 白話解讀</button></div><p class="ai-out" id="ai-${r.id}"${r.aiText ? "" : " hidden"}>${esc(r.aiText || "")}</p><p class="hint">僅傳送此卡統計摘要，不傳送原始資料。</p></section>
        </div>
      </div>
      <details class="fold result-tables"${extended?" open":""}><summary>完整統計表格 · ${r.tables.length} 組結果</summary><div class="fold-body stack">${r.tables.join("")}</div></details>
      ${r.plan ? `<p class="plan">${r.plan}</p>` : ""}
      ${extended ? `<details class="fold"><summary>檢視分析設定與重新使用</summary><div class="fold-body">
        ${METHODS[r.method].fields.map(f=>`<p>${esc(f.label)} · ${esc(f.choices?.find(c=>c[0]===r.params[f.k])?.[1]??([r.params[f.k]].flat().join("、")||"未使用"))}</p>`).join("")}
        <button type="button" class="btn ghost sm" data-reuse-analysis="${r.id}">帶回工作台</button></div></details>` : `
      <details class="fold"><summary>在其他軟體重現（R、Python + Seaborn、SPSS、Stata、SAS）</summary><div class="fold-body">
        <div class="row" style="justify-content:space-between"><div class="code-tabs" role="tablist">${TABS.map((k, i) => `<button type="button" role="tab" aria-selected="${i === 0}" data-ctab="${r.id}:${k}">${k === "Python" ? "Python + Seaborn" : k}</button>`).join("")}</div><button class="btn ghost sm" type="button" data-copy-code="${r.id}">複製程式碼</button></div>
        <pre class="code" id="code-${r.id}">${esc(PRE.R + "\n" + r.code.R)}</pre>
      </div></details>`}
      ${t ? `<details class="fold teach"${S.teach ? " open" : ""}><summary>教學解說：${METHODS[r.method].name}怎麼看</summary><div class="fold-body"><div class="teach-grid">
        <div><h4>這是什麼</h4><p>${t.what}</p><h4 style="margin-top:10px">使用時機</h4><p>${t.when}</p></div>
        <div><h4>解讀重點</h4><ul>${t.read.map(x => `<li>${x}</li>`).join("")}</ul></div>
        <div><h4>常見誤區</h4><ul>${t.traps.map(x => `<li>${x}</li>`).join("")}</ul></div>
      </div></div></details>` : ""}
    </div>
  </article>`;
}

function renderResults() {
  const box = $("#results");
  $("#overview-results").textContent = S.results.length;
  $("#results-total").textContent = S.results.length;
  const badge = $("#res-count");
  badge.textContent = S.results.length;
  badge.hidden = !S.results.length;
  box.innerHTML = S.results.length ? S.results.map(renderResult).join("") :
    S.vars.length ? `<div class="panel stack empty-state"><h2>準備好執行分析了</h2><p class="muted">在上方選擇統計方法與變數後點擊「執行分析」，或到方法顧問取得建議。</p></div>`
      : `<div class="panel stack empty-state"><h2>請先載入資料</h2><p class="muted">上傳 CSV / Excel 或先使用內建的生統臨床範例。</p><div class="row"><a class="btn" href="#data">前往資料匯入</a><button class="btn ghost load-sample-bio" type="button">載入生統臨床範例</button></div></div>`;
  for (const result of S.results) Publication.restore(result, document.getElementById("res-" + result.id));
}

/* ---- AI Explain & Recommend ---- */
function plainOf(r) {
  const el = $("#res-" + r.id); if (!el) return r.title;
  return [r.title, el.querySelector(".headline").textContent, "假設檢查：", ...[...el.querySelectorAll("ul.checks li")].map(li => "- " + li.textContent.replace(/\s+/g, " ")), "APA：" + el.querySelector(".apa-text").textContent].join("\n");
}
async function aiExplain(id, btn) {
  const r = S.results.find(x => x.id === id), out = $("#ai-" + id); if (!r || !out) return;
  if (!aiReady()) { $("#ai-open").click(); return; }
  const tablesTxt = [...$("#res-" + id).querySelectorAll("table.apa")].map(tb => [...tb.rows].map(row => [...row.cells].map(c => c.textContent.replace(/\s+/g, " ")).join(" | ")).join("\n")).join("\n\n");
  const prompt = `你是一位親切的生物統計專家。請用繁體中文、4 到 6 句連貫段落（不用 Markdown 條列）解釋以下統計結果：先講核心結論與臨床／實務意義，再說明假設檢查與研究限制。僅使用下方數字，不可編造。\n\n方法：${METHODS[r.method].name}\n${plainOf(r)}\n\n表格：\n${tablesTxt}`;
  btn.disabled = true; out.hidden = false; out.textContent = "思考中…";
  try {
    const { text } = await aiText(prompt, { onText: ({ text }) => { out.textContent = text; } });
    out.textContent = text; r.aiText = text;
    addLog("AI", `AI 白話解讀 #${String(id).padStart(2, "0")} ${r.title}`, "", "");
  } catch (e) { out.textContent = e.message || "AI 暫時無法回應。"; }
  finally { btn.disabled = false; }
}

function varMeta() {
  return analysisVars().map(v => {
    if (v.type === "num") { const a = cases([v.name]).map(r => +r[v.name]); return `- ${v.name}（數值，有效 ${a.length} 筆${a.length > 1 ? `，範圍 ${fx(Math.min(...a), 1)}～${fx(Math.max(...a), 1)}` : ""}）`; }
    const lv = levels(v.name); return `- ${v.name}（類別，${lv.length} 類${lv.length <= 8 ? `：${lv.join("、")}` : ""}）`;
  }).join("\n");
}
function validateRec(method, params) {
  const M = METHODS[method]; if (!M) return null; const p = {};
  for (const f of M.fields) {
    const ok = n => analysisVars().some(v => v.name === n && (f.type === "any" || v.type === f.type));
    if(f.choices||f.from||f.input||f.reference) return null;
    if (f.factors) { const fs = (Array.isArray(params.factors) ? params.factors : []).map((x, i) => ({ name: String((x && x.name) || `因素${i + 1}`), items: (Array.isArray(x && x.items) ? x.items : []).filter(ok) })).filter(x => x.items.length >= 2); if (!fs.length) return null; p.factors = fs; continue; }
    if (f.optional) { p[f.k] = params[f.k] && ok(params[f.k]) ? params[f.k] : ""; continue; }
    if (f.multi) { const arr = (Array.isArray(params[f.k]) ? params[f.k] : []).filter(ok); if (!arr.length) return null; p[f.k] = arr; }
    else { if (!ok(params[f.k])) return null; p[f.k] = params[f.k]; }
  }
  return p;
}
$("#ai-ask").addEventListener("click", async () => {
  const q = $("#ai-q").value.trim(), box = $("#ai-rec"), btn = $("#ai-ask");
  if (!q) { box.innerHTML = `<p class="err">請先輸入你的研究問題。</p>`; return; }
  if (!aiReady()) { box.innerHTML = `<p class="err">尚未連接 AI，請先點上方「AI 助理」設定 API 金鑰。</p>`; $("#ai-open").click(); return; }
  const list = Object.entries(METHODS).filter(([k])=>!AnalysisLibrary.extra[k]).map(([k, m]) => `${k}：${m.name}；參數 ${JSON.stringify(Object.fromEntries(m.fields.map(f => [f.k, f.factors ? '[{"name":"因素","items":[數值]}]' : (f.multi ? "[變數陣列]" : "變數名稱")])))}`).join("\n");
  const prompt = `你是生物統計顧問。依研究問題與變數清單選出最適合的 method 與 params（只能用清單中變數名）。回傳 JSON：{"method":"代號或none","params":{...},"reason":"繁體中文理由","caution":"注意事項"}\n\n可用方法：\n${list}\n\n變數清單：\n${varMeta()}\n\n研究問題：${q}`;
  btn.disabled = true; box.innerHTML = `<p class="hint">AI 正在分析研究設計…</p>`;
  try {
    const ans = await aiJSON(prompt), method = ans && ans.method;
    if (method === "none") { box.innerHTML = `<div class="rec"><div class="rec-top"><div><div class="hint">AI 建議</div><div class="name">需使用進階專門工具</div></div></div><div class="rec-body"><div>${esc(ans.reason || "")}</div></div></div>`; return; }
    const p = validateRec(method, (ans && ans.params) || {});
    if (!p) { box.innerHTML = `<p class="err">AI 推薦變數與目前資料不符，請改用下方引導選擇。</p>`; return; }
    const vars = Object.values(p).flat().flatMap(v => (v && typeof v === "object" ? v.items : v)).filter(Boolean);
    box.innerHTML = `<div class="rec"><div class="rec-top"><div><div class="hint">AI 推薦方法</div><div class="name">${METHODS[method].name}</div><div class="small muted">變數：${vars.map(esc).join("、")}</div></div><button class="btn sm" type="button" id="ai-go">確認並執行分析</button></div><div class="rec-body"><div><b>推薦理由</b><p style="margin-top:4px">${esc(ans.reason || "")}</p></div>${ans.caution ? `<div><b>注意事項</b><p style="margin-top:4px">${esc(ans.caution)}</p></div>` : ""}</div></div>`;
    $("#ai-go").onclick = () => { formState = { method, p }; renderForm(); try { runAnalysis(method, p); $("#m-err").hidden = true; } catch (x) { $("#m-err").textContent = x.message; $("#m-err").hidden = false; } location.hash = "analyze"; };
  } catch (e) { box.innerHTML = `<p class="err">${esc(e.message)}</p>`; }
  finally { btn.disabled = false; }
});

/* ------------------------------------------------------------------ Chart Style Studio Controls */
let EDITING_STYLE = null;
function openEditor(isNew) { const st = curStyle(); EDITING_STYLE = isNew ? null : st.id; const box = $("#cs-editor"); box.innerHTML = editorHTML(st, isNew); box.hidden = false; }
$("#chart-set").addEventListener("change", e => {
  const id = e.target.id;
  if (id === "cs-style") { CHART.style = e.target.value; $("#cs-editor").hidden = true; }
  else if (id === "cs-font-ov") CHART.fontOv = e.target.value;
  else if (id === "cs-size" || id === "cs-scale") CHART[id === "cs-size" ? "size" : "scale"] = +e.target.value;
  else if (id === "cs-bg") CHART.bg = e.target.value;
  else if (id.startsWith("ce-")) { const tmp = readEditor("__preview"); if (tmp) $("#chart-style-css").textContent = styleCSS(tmp); return; }
  else return;
  saveChart(); applyChart();
});
$("#chart-set").addEventListener("input", e => { if (e.target.type === "color") { const tmp = readEditor("__preview"); if (tmp) $("#chart-style-css").textContent = styleCSS(tmp); } });
$("#chart-set").addEventListener("click", e => {
  const b = e.target.closest("button"); if (!b) return;
  if (b.id === "cs-new") openEditor(true);
  if (b.id === "cs-edit") openEditor(false);
  if (b.id === "ce-cancel") { $("#cs-editor").hidden = true; applyChart(); }
  if (b.id === "ce-save") {
    const st = readEditor(EDITING_STYLE || "u" + uid()); if (!st) return;
    const i = CHART.custom.findIndex(x => x.id === st.id);
    if (i >= 0) CHART.custom[i] = st; else CHART.custom.push(st);
    CHART.style = st.id; saveChart(); $("#cs-editor").hidden = true; applyChart(); toast(`已儲存風格「${st.name}」`);
  }
  if (b.id === "cs-del") {
    if (!b.dataset.armed) { b.dataset.armed = "1"; b.textContent = "確定刪除？"; setTimeout(() => { if (b.isConnected) { delete b.dataset.armed; b.textContent = "刪除"; } }, 3000); return; }
    delete b.dataset.armed; b.textContent = "刪除";
    CHART.custom = CHART.custom.filter(x => x.id !== CHART.style); CHART.style = "bionova"; saveChart(); applyChart();
  }
});

/* ------------------------------------------------------------------ Exports (CSV, Excel, HTML, Word, PNG/SVG) */
function wordify(html) {
  return html.replace(/<span class="pill main">主要結果<\/span>/g, "（主要結果）").replace(/<span class="pill \w+">([^<]*)<\/span>/g, "［$1］")
    .replace(/<div class="tblwrap">/g, "").replace(/<\/div>/g, "")
    .replace(/<table class="apa">/g, '<table style="border-collapse:collapse;border-top:1.5pt solid #000;border-bottom:1.5pt solid #000;margin:6pt 0;font-size:11pt">')
    .replace(/<caption>/g, '<caption style="text-align:left;font-style:italic;padding-bottom:4pt">')
    .replace(/<th( class="num")?>/g, '<th style="border-bottom:1pt solid #000;padding:3pt 8pt;text-align:left;font-weight:normal">')
    .replace(/<td( class="num")?>/g, '<td style="padding:2pt 8pt">').replace(/<tr class="[^"]*">/g, "<tr>")
    .replace(/<p class="tnote">/g, '<p style="font-size:10pt">');
}
function resultFragment(r, withCharts) {
  return `<h2 style="font-size:14pt">${esc(r.title)}</h2>${r.dataStamp && r.dataStamp !== dataStamp() ? "<p><b>資料版本提醒：此為清理或修改前的分析結果，請以目前資料重新計算。</b></p>" : ""}<p>${r.headline}</p>${r.tables.map(wordify).join("")}${withCharts ? $$("#res-" + r.id + " svg.chart").map(s => `<figure>${exportSVG(s)}<figcaption>${esc((s.closest("figure")?.querySelector("figcaption")?.textContent || "").replace("；滑過資料點可檢視精確值。","。"))}</figcaption></figure>`).join("") : ""}${r.plan ? `<p style="font-size:10.5pt">${r.plan}</p>` : ""}<p><b>APA 報告文字：</b>${r.apa}</p><p style="font-size:10.5pt"><b>假設檢查：</b>${r.checks.map(c => `［${pillTxt[c.s]}］${c.name}：${c.text}`).join("；")}</p>`;
}
function copyRich(html, plain) {
  try {
    if (window.ClipboardItem && navigator.clipboard && navigator.clipboard.write) {
      navigator.clipboard.write([new ClipboardItem({ "text/html": new Blob([html], { type: "text/html" }), "text/plain": new Blob([plain], { type: "text/plain" }) })]).then(() => toast("已複製（可直接貼入 Word 保留三線表）"), () => copyText(plain));
      return;
    }
  } catch (e) {}
  copyText(plain);
}
function dataAoa() { const names = S.vars.map(v => v.name); return [names, ...S.rows.map(r => names.map(n => (isMiss(r[n]) ? null : varType(n) === "num" && isFinite(+r[n]) ? +r[n] : r[n])))]; }
function xlsxBytes(wb) { return XLSX.write(wb, { bookType: "xlsx", type: "array" }); }

$("#dl-csv").addEventListener("click", () => saveFile("data.csv", "\uFEFF" + toCSV(), "text/csv;charset=utf-8"));
$("#dl-tsv").addEventListener("click", () => {
  const names = S.vars.map(v => v.name);
  const tsv = [names.join("\t"), ...S.rows.map(r => names.map(n => (isMiss(r[n]) ? "" : String(r[n] ?? "").replace(/\t/g, " "))).join("\t"))].join("\n");
  saveFile(`bionova_data_${today()}.tsv`, "\uFEFF" + tsv, "text/tab-separated-values;charset=utf-8");
});
$("#dl-data-json").addEventListener("click", () => {
  const names = S.vars.map(v => v.name);
  const objs = S.rows.map(r => Object.fromEntries(names.map(n => [n, isMiss(r[n]) ? null : (varType(n) === "num" && isFinite(+r[n]) ? +r[n] : r[n])])));
  saveFile(`bionova_data_${today()}.json`, JSON.stringify({ source: S.source, date: today(), fingerprint: fingerprint(), rows: objs }, null, 2), "application/json");
});
$("#copy-csv").addEventListener("click", e => copyText(toCSV(), e.currentTarget));
$("#dl-data-xlsx").addEventListener("click", () => {
  if (typeof XLSX === "undefined") { toast("Excel 元件未載入，請改下載 CSV"); return; }
  const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(dataAoa()), "資料");
  saveFile(`bionova_data_${today()}.xlsx`, xlsxBytes(wb));
});

/* ---- Multi-Format Result Exporters: Word (.doc), LaTeX (.tex), Markdown (.md), JSON, PDF Print ---- */
function htmlTableToMD(tblEl) {
  const cap = tblEl.querySelector("caption")?.textContent?.trim();
  const rows = [...tblEl.rows].map(tr => [...tr.cells].map(td => td.textContent.replace(/\s+/g, " ").trim().replace(/\|/g, "\\|")));
  if (!rows.length) return "";
  const lines = [];
  if (cap) lines.push(`#### ${cap}\n`);
  lines.push("| " + rows[0].join(" | ") + " |");
  lines.push("| " + rows[0].map(() => "---").join(" | ") + " |");
  rows.slice(1).forEach(r => lines.push("| " + r.join(" | ") + " |"));
  return lines.join("\n");
}
function texEsc(s) { return String(s).replace(/\\/g, "\\textbackslash{}").replace(/([%&#_{}$])/g, "\\$1").replace(/~/g, "\\textasciitilde{}"); }
function htmlTableToLaTeX(tblEl) {
  const cap = tblEl.querySelector("caption")?.textContent?.trim() || "Statistical Results";
  const rows = [...tblEl.rows].map(tr => [...tr.cells].map(td => texEsc(td.textContent.replace(/\s+/g, " ").trim())));
  if (!rows.length) return "";
  const cols = rows[0].length, align = "l" + "r".repeat(Math.max(0, cols - 1));
  return `\\begin{table}[htbp]\n\\centering\n\\caption{${texEsc(cap)}}\n\\begin{tabular}{${align}}\n\\toprule\n${rows[0].join(" & ")} \\\\\n\\midrule\n${rows.slice(1).map(r => r.join(" & ") + " \\\\").join("\n")}\n\\bottomrule\n\\end{tabular}\n\\end{table}`;
}
function resultToMD(r) {
  const art = $("#res-" + r.id);
  const tbs = art ? [...art.querySelectorAll("table.apa")].map(htmlTableToMD).join("\n\n") : "";
  const apa = art ? $("#apa-" + r.id).textContent : r.apa.replace(/<[^>]+>/g, "");
  return `## ${r.title}\n\n> ${art ? art.querySelector(".headline").textContent : r.headline}\n\n${tbs}\n\n**APA 報告文字**：${apa}\n\n**假設檢查**：\n${r.checks.map(c => `- [${pillTxt[c.s]}] **${c.name}**：${c.text.replace(/<[^>]+>/g, "")}`).join("\n")}\n`;
}
function resultToLaTeX(r) {
  const art = $("#res-" + r.id);
  const tbs = art ? [...art.querySelectorAll("table.apa")].map(htmlTableToLaTeX).join("\n\n") : "";
  const apa = art ? $("#apa-" + r.id).textContent : r.apa.replace(/<[^>]+>/g, "");
  return `% === ${r.title} ===\n\\section*{${texEsc(r.title)}}\n${tbs}\n\n\\noindent\\textbf{APA 報告文字：} ${texEsc(apa)}\n`;
}

$("#dl-latex").addEventListener("click", () => {
  if (!S.results.length) { toast("尚無分析結果"); return; }
  const tex = `% BioNova Statistical Observatory LaTeX Export (requires \\usepackage{booktabs})\n% Date: ${today()} | Source: ${S.source} | Fingerprint: ${fingerprint()}\n\n` +
    [...S.results].reverse().map(resultToLaTeX).join("\n\n");
  saveFile(`BioNova_表格_${today()}.tex`, tex, "application/x-tex;charset=utf-8");
});
$("#dl-md").addEventListener("click", () => {
  if (!S.results.length) { toast("尚無分析結果"); return; }
  const md = `# BioNova 生物統計分析報告\n\n- 產生日期：${today()}\n- 資料來源：${S.source}（N = ${S.rows.length}）\n- 資料指紋：\`${fingerprint()}\`\n\n` +
    [...S.results].reverse().map(resultToMD).join("\n---\n\n");
  saveFile(`BioNova_報告_${today()}.md`, md, "text/markdown;charset=utf-8");
});
$("#dl-json").addEventListener("click", () => {
  if (!S.results.length) { toast("尚無分析結果"); return; }
  const payload = {
    tool: "BioNova Statistical Observatory", version: VERSION, date: today(),
    source: S.source, n_rows: S.rows.length, fingerprint: fingerprint(),
    results: [...S.results].reverse().map(r => ({
      id: r.id, method: r.method, title: r.title, n: r.n,
      headline: r.headline.replace(/<[^>]+>/g, ""),
      apa: r.apa.replace(/<[^>]+>/g, ""),
      checks: r.checks.map(c => ({ status: c.s, name: c.name, text: c.text.replace(/<[^>]+>/g, "") })),
      code: r.code, params:r.params, metrics:r.metrics
    }))
  };
  saveFile(`BioNova_結果_${today()}.json`, JSON.stringify(payload, null, 2), "application/json");
});
$("#dl-xlsx").addEventListener("click", () => {
  if (typeof XLSX === "undefined") { toast("Excel 元件未載入"); return; }
  if (!S.results.length) { toast("尚無分析結果"); return; }
  const wb = XLSX.utils.book_new(), used = new Set();
  [...S.results].reverse().forEach(r => {
    const ws = XLSX.utils.aoa_to_sheet([[r.title], [$("#res-" + r.id + " .headline").textContent], []]);
    $$("#res-" + r.id + " table.apa").forEach(tb => {
      // textContent also reads tables inside a collapsed disclosure.
      const rows = [...tb.rows].map(row => [...row.cells].map(cell => {
        const text = cell.textContent.replace(/\s+/g, " ").trim();
        return /^-?(?:\d+\.?\d*|\.\d+)$/.test(text) && Number.isFinite(+text) ? +text : text;
      }));
      XLSX.utils.sheet_add_aoa(ws, rows, { origin: -1 });
      XLSX.utils.sheet_add_aoa(ws, [[""]], { origin: -1 });
    });
    XLSX.utils.sheet_add_aoa(ws, [["APA 報告文字"], [$("#apa-" + r.id).textContent]], { origin: -1 });
    let name = `#${String(r.id).padStart(2, "0")} ${METHODS[r.method].name}`.replace(/[\[\]:*?\/\\']/g, "").slice(0, 31);
    while (used.has(name)) name = name.slice(0, 28) + "_" + used.size; used.add(name);
    XLSX.utils.book_append_sheet(wb, ws, name);
  });
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(dataAoa()), "原始資料");
  saveFile(`BioNova_統計結果_${today()}.xlsx`, xlsxBytes(wb));
});
/* ------------------------------------------------------------------ Advisor */
const QS = [
  ["describe", "描述資料分布", "了解平均、中位數、偏態與缺失"],
  ["compare", "比較組別差異", "兩組或多組比較（可控制共變數）"],
  ["paired", "前後測配對比較", "同一批受試者兩次測量"],
  ["repeated", "多時間點縱貫追蹤", "基準期、追蹤期，可含分組"],
  ["relate", "兩變數關聯性", "相關係數或類別卡方"],
  ["predict", "建立多因子預測模型", "多元線性或二元邏輯斯迴歸"],
  ["reliab", "量表內部一致性", "Cronbach's α 與 McDonald's ω"],
  ["cfa", "驗證性因素分析", "檢驗量表因素結構與收斂區辨效度"]
];
let adv = { q: "compare", sel: {} };

function renderAdvisor() {
  $("#q-cards").innerHTML = QS.map(([k, t, d], idx) => `<label class="q-card"><input type="radio" name="advq" value="${k}"${adv.q === k ? " checked" : ""}><span class="q-idx">0${idx + 1}</span><b>${t}</b><span>${d}</span></label>`).join("");
  const s = adv.sel, F = {
    describe: () => `<div class="f" style="display:flex;flex-direction:column;gap:5px"><span class="hint">選擇要摘要的變數</span>${multiList("adv-vars", s.vars?.length ? s.vars : analysisVars().slice(0, 4).map(v => v.name))}</div>`,
    reliab: () => `<div class="f" style="display:flex;flex-direction:column;gap:5px"><span class="hint">同一量表題項</span>${multiList("adv-items", s.items || [], "num")}</div>`,
    cfa: () => `<div class="f" style="display:flex;flex-direction:column;gap:5px"><span class="hint">驗證題項（單一因素；多因素可於分析頁新增）</span>${multiList("adv-citems", s.citems || [], "num")}</div>`,
    repeated: () => `<div class="stack"><div class="f" style="display:flex;flex-direction:column;gap:5px"><span class="hint">各時間點測量</span>${multiList("adv-times", s.times || [], "num")}</div><div class="power-grid"><label class="f">分組（選填）<select id="adv-rg">${varOptions("cat", s.rg, "（不分組）")}</select></label><label class="f">受試者編號（選填）<select id="adv-rid">${varOptions("any", s.rid, "（不使用）")}</select></label></div></div>`,
    compare: () => `<div class="stack"><div class="power-grid"><label class="f">要比較的結果<select id="adv-y">${varOptions("any", s.y)}</select></label><label class="f">分組依據<select id="adv-g">${varOptions("cat", s.g)}</select></label></div><div class="f" style="display:flex;flex-direction:column;gap:5px"><span class="hint">欲控制的共變數（選填，例如基準期）</span>${multiList("adv-covs", s.covs || [], "num")}</div></div>`,
    paired: () => `<div class="power-grid"><label class="f">第一次測量<select id="adv-x1">${varOptions("num", s.x1)}</select></label><label class="f">第二次測量<select id="adv-x2">${varOptions("num", s.x2)}</select></label></div>`,
    relate: () => `<div class="power-grid"><label class="f">變數 A<select id="adv-a">${varOptions("any", s.a)}</select></label><label class="f">變數 B<select id="adv-b">${varOptions("any", s.b)}</select></label></div>`,
    predict: () => `<div class="stack"><label class="f">結果變數<select id="adv-y">${varOptions("any", s.y)}</select></label><div class="f" style="display:flex;flex-direction:column;gap:5px"><span class="hint">預測變數</span>${multiList("adv-preds", s.preds || [])}</div></div>`
  };
  $("#adv-fields").innerHTML = F[adv.q]();
  readAdv();
  renderRec();
}
function readAdv() {
  const s = adv.sel, v = id => ($(id) ? $(id).value : "");
  if (adv.q === "describe") s.vars = $$("#adv-vars input:checked").map(i => i.value);
  if (adv.q === "compare") { s.y = v("#adv-y"); s.g = v("#adv-g"); s.covs = $$("#adv-covs input:checked").map(i => i.value); }
  if (adv.q === "reliab") s.items = $$("#adv-items input:checked").map(i => i.value);
  if (adv.q === "cfa") s.citems = $$("#adv-citems input:checked").map(i => i.value);
  if (adv.q === "repeated") { s.times = $$("#adv-times input:checked").map(i => i.value); s.rg = v("#adv-rg"); s.rid = v("#adv-rid"); }
  if (adv.q === "paired") { s.x1 = v("#adv-x1"); s.x2 = v("#adv-x2"); }
  if (adv.q === "relate") { s.a = v("#adv-a"); s.b = v("#adv-b"); }
  if (adv.q === "predict") { s.y = v("#adv-y"); s.preds = $$("#adv-preds input:checked").map(i => i.value); }
}
function recommend() {
  const s = adv.sel, T = varType, L = n => levels(n).length;
  const tt = (y, g) => { const k = L(g); return k === 2 ? { m: "ttest", p: { y, g }, why: [`「${y}」為數值、「${g}」剛好兩組`, "比較兩組獨立受試者的平均數"], as: ["各組近似常態（或每組 n ≥ 30）", "預設 Welch 校正不要求變異數相等"], alt: "Mann-Whitney U 檢定（自動一併計算）" } : { m: "anova", p: { y, g }, why: [`「${y}」為數值、「${g}」有 ${k} 組`, "一次檢定多組差異，避免型一錯誤膨脹"], as: ["各組近似常態", "變異數同質性（不成立自動採 Welch ANOVA）"], alt: "Kruskal-Wallis + Holm 事後比較" }; };
  const cx = (a, b) => ({ m: "chisq", p: { a, b }, why: [`「${a}」與「${b}」皆為類別變數`], as: ["期望次數 < 5 格不超過 20%", "觀察值獨立"], alt: "Fisher 精確檢定（2×2 自動計算）" });
  switch (adv.q) {
    case "describe": return s.vars?.length ? { m: "desc", p: { vars: s.vars }, why: ["推論統計前必先掌握分布與缺失"], as: ["自動檢查常態性與 IQR 極端值"], alt: "中位數與 IQR" } : { err: "請至少勾選一個變數。" };
    case "cfa": { const it = (s.citems || []).filter(n => T(n) === "num"); return it.length >= 3 ? { m: "cfa", p: { factors: [{ name: "因素1", items: it }] }, why: ["驗證題項構念效度並估計 ω 與 AVE"], as: ["題項近似常態、建議 N ≥ 200"], alt: "樣本小時可先做探索性因素分析" } : { err: "請至少勾選 3 個數值題項。" }; }
    case "repeated": { const ts = (s.times || []).filter(n => T(n) === "num"); return ts.length >= 2 ? { m: "rm", p: { times: ts, g: s.rg || "", id: s.rid || "" }, why: [`${ts.length} 個追蹤時間點來自同一受試者`, "混合模型可保留部分失訪個案"], as: ["球形假設（自動 GG 校正）", "條件殘差近似常態"], alt: "同時提供 REML 線性混合模型與 RM-ANOVA" } : { err: "請至少勾選兩個時間點。" }; }
    case "reliab": { const it = (s.items || []).filter(n => T(n) === "num"); return it.length >= 2 ? { m: "reliab", p: { items: it }, why: ["評估多題項內部一致性並偵測反向題"], as: ["同構念數值題項"], alt: "McDonald's ω" } : { err: "請至少勾選兩個題項。" }; }
    case "compare": { if (!s.y || !s.g) return { err: "請選擇結果與分組變數。" }; if (s.y === s.g) return { err: "結果與分組需為不同變數。" }; if (T(s.y) === "cat") return cx(s.g, s.y); if (L(s.g) < 2) return { err: "分組至少需兩類。" }; const covs = (s.covs || []).filter(c => c !== s.y && c !== s.g); if (covs.length) return { m: "ancova", p: { y: s.y, g: s.g, covs }, why: [`比較「${s.g}」各組之「${s.y}」並控制 ${covs.join("、")}`], as: ["各組迴歸斜率同質", "殘差常態與同質變異"], alt: "斜率不同時改採含交互作用迴歸" }; return tt(s.y, s.g); }
    case "paired": return !s.x1 || !s.x2 || s.x1 === s.x2 ? { err: "請選擇兩個不同的數值變數。" } : { m: "paired", p: { x1: s.x1, x2: s.x2 }, why: ["同一受試者前後兩次測量，排除個體差異"], as: ["差異分數近似常態"], alt: "Wilcoxon 符號等級檢定" };
    case "relate": { const { a, b } = s; if (!a || !b || a === b) return { err: "請選擇兩個不同的變數。" }; if (T(a) === "num" && T(b) === "num") return { m: "corr", p: { x: a, y: b }, why: ["兩連續數值變數同步關聯"], as: ["線性關係、無嚴重極端值"], alt: "Spearman 等級相關" }; if (T(a) === "cat" && T(b) === "cat") return cx(a, b); return tt(T(a) === "num" ? a : b, T(a) === "num" ? b : a); }
    case "predict": { const { y, preds } = s; if (!y) return { err: "請選擇結果變數。" }; const ps = (preds || []).filter(v => v !== y); if (!ps.length) return { err: "請至少勾選一個預測變數。" }; if (T(y) === "num") return { m: "linreg", p: { y, preds: ps }, why: [`以 ${ps.length} 個預測因子建立線性模型`], as: ["殘差常態與同質變異", "無嚴重共線性（VIF）"], alt: "穩健標準誤" }; if (L(y) === 2) return { m: "logreg", p: { y, preds: ps }, why: ["二元結局以勝算比（OR）評估風險因子"], as: ["EPV ≥ 10、無完全分離"], alt: "Firth 邏輯斯迴歸" }; return { err: `「${y}」有 ${L(y)} 類，需多項邏輯斯迴歸（R: nnet::multinom）。` }; }
  }
}
function renderRec() {
  const r = recommend(), box = $("#adv-rec");
  if (r.err) { box.innerHTML = `<p class="err">${esc(r.err)}</p>`; return; }
  box.innerHTML = `<div class="rec"><div class="rec-top"><div><div class="hint">系統推薦方法</div><div class="name">${METHODS[r.m].name}</div></div><button class="btn sm" type="button" id="adv-go">套用並執行分析</button></div>
    <div class="rec-body"><div><b>判斷依據</b><ul>${r.why.map(x => `<li>${esc(x)}</li>`).join("")}</ul></div><div><b>自動檢查的假設</b><ul>${r.as.map(x => `<li>${esc(x)}</li>`).join("")}</ul></div><div><b>替代方案</b><ul><li>${esc(r.alt)}</li></ul></div></div></div>`;
  $("#adv-go").onclick = () => { formState = { method: r.m, p: r.p }; renderForm(); try { runAnalysis(r.m, r.p); $("#m-err").hidden = true; } catch (x) { $("#m-err").textContent = x.message; $("#m-err").hidden = false; } location.hash = "analyze"; };
}
$("#q-cards").addEventListener("change", e => { readAdv(); adv.q = e.target.value; renderAdvisor(); });
$("#adv-fields").addEventListener("change", () => { readAdv(); renderRec(); });

/* ------------------------------------------------------------------ Power & Sample Size */
let pw = { type: "two", d: 0.5, r: 0.3, p1: 0.5, p2: 0.65 };
function renderPwFields() {
  const F = {
    two: `<label class="f">預期效果量 Cohen's d<input type="number" id="pw-d" step="0.05" min="0.05" max="3" value="${pw.d}"></label><div class="f"><span class="hint">常用參考</span><div class="row">${[[0.2, "小"], [0.5, "中"], [0.8, "大"]].map(([v, l]) => `<button class="btn ghost sm" type="button" data-dset="${v}">${l} ${v}</button>`).join("")}</div></div>`,
    paired: `<label class="f">預期效果量 d<sub>z</sub><input type="number" id="pw-d" step="0.05" min="0.05" max="3" value="${pw.d}"></label><div class="f"><span class="hint">常用參考</span><div class="row">${[[0.2, "小"], [0.5, "中"], [0.8, "大"]].map(([v, l]) => `<button class="btn ghost sm" type="button" data-dset="${v}">${l} ${v}</button>`).join("")}</div></div>`,
    corr: `<label class="f">預期相關係數 r<input type="number" id="pw-r" step="0.05" min="0.05" max="0.95" value="${pw.r}"></label>`,
    prop: `<label class="f">對照組比例 p₁<input type="number" id="pw-p1" step="0.01" min="0.01" max="0.99" value="${pw.p1}"></label><label class="f">實驗組比例 p₂<input type="number" id="pw-p2" step="0.01" min="0.01" max="0.99" value="${pw.p2}"></label>`
  };
  $("#pw-fields").innerHTML = F[pw.type];
  $$("#pw-type button").forEach(b => b.setAttribute("aria-pressed", b.dataset.k === pw.type));
  calcPower();
}
function calcPower() {
  const a = +$("#pw-alpha").value, pv = +$("#pw-power").value, attr = Math.min(80, Math.max(0, +$("#pw-attr").value || 0)) / 100;
  const v = id => +($(id) ? $(id).value : NaN); let n, unit, sentence, R, Py, curve = null;
  const za = qnorm(1 - a / 2), zb = qnorm(pv), out = $("#pw-out");
  try {
    if (pw.type === "two" || pw.type === "paired") {
      const d = v("#pw-d"); if (!(d > 0)) throw new Error("效果量須大於 0。"); pw.d = d; const paired = pw.type === "paired";
      n = paired ? ((za + zb) / d) ** 2 : 2 * ((za + zb) / d) ** 2;
      for (let i = 0; i < 25; i++) { const df = Math.max(1, paired ? n - 1 : 2 * n - 2); n = (paired ? 1 : 2) * ((qt(1 - a / 2, df) + qt(pv, df)) / d) ** 2; }
      n = Math.ceil(n); unit = paired ? "位受試者（完整配對）" : "人／每組";
      sentence = paired ? `以檢定力 ${nl(pv.toFixed(2))}、α = ${nl(String(a))} 偵測 d<sub>z</sub> = ${d}，需要 ${n} 位完整配對。` : `以檢定力 ${nl(pv.toFixed(2))}、α = ${nl(String(a))} 偵測 d = ${d}，每組需要 ${n} 人（共 ${2 * n} 人）。`;
      R = `pwr::pwr.t.test(d = ${d}, sig.level = ${a}, power = ${pv}, type = "${paired ? "paired" : "two.sample"}")`;
      Py = `from statsmodels.stats.power import ${paired ? "TTestPower" : "TTestIndPower"}\nprint(${paired ? "TTestPower" : "TTestIndPower"}().solve_power(effect_size=${d}, alpha=${a}, power=${pv}))`;
      curve = { f: k => ncdf(d * Math.sqrt(paired ? k : k / 2) - za), max: Math.max(20, Math.ceil(n * 2)) };
    } else if (pw.type === "corr") {
      const r = v("#pw-r"); if (!(r > 0 && r < 1)) throw new Error("相關係數須介於 0 與 1 之間。"); pw.r = r; const C = Math.atanh(r);
      n = Math.ceil(((za + zb) / C) ** 2 + 3); unit = "人";
      sentence = `以檢定力 ${nl(pv.toFixed(2))} 偵測 r = ${r}，共需 ${n} 人。`;
      R = `pwr::pwr.r.test(r = ${r}, sig.level = ${a}, power = ${pv})`;
      Py = `import numpy as np; from scipy.stats import norm\nprint(np.ceil(((norm.ppf(1-${a}/2)+norm.ppf(${pv}))/np.arctanh(${r}))**2 + 3))`;
      curve = { f: k => (k > 3 ? ncdf(C * Math.sqrt(k - 3) - za) : 0), max: Math.max(20, n * 2) };
    } else {
      const p1 = v("#pw-p1"), p2 = v("#pw-p2"); if (!(p1 > 0 && p1 < 1 && p2 > 0 && p2 < 1) || p1 === p2) throw new Error("兩個比例須介於 0 與 1 且不相等。");
      pw.p1 = p1; pw.p2 = p2; const pb = (p1 + p2) / 2;
      n = Math.ceil((za * Math.sqrt(2 * pb * (1 - pb)) + zb * Math.sqrt(p1 * (1 - p1) + p2 * (1 - p2))) ** 2 / (p1 - p2) ** 2); unit = "人／每組";
      sentence = `偵測比例 ${p1} 對 ${p2} 的差異，每組需 ${n} 人（共 ${2 * n} 人）。`;
      const h = 2 * Math.asin(Math.sqrt(p2)) - 2 * Math.asin(Math.sqrt(p1));
      R = `pwr::pwr.2p.test(h = pwr::ES.h(${p2}, ${p1}), sig.level = ${a}, power = ${pv})`;
      Py = `from statsmodels.stats.power import NormalIndPower\nfrom statsmodels.stats.proportion import proportion_effectsize\nprint(NormalIndPower().solve_power(effect_size=proportion_effectsize(${p2}, ${p1}), alpha=${a}, power=${pv}))`;
      curve = { f: k => ncdf(Math.abs(h) * Math.sqrt(k / 2) - za), max: Math.max(20, n * 2) };
    }
    const nAdj = Math.ceil(n / (1 - attr));
    let svg = "";
    if (curve) {
      const W = 560, H = 225, m = { l: 46, r: 16, t: 14, b: 42 }, xs = lin(2, curve.max, m.l, W - m.r), ys = lin(0, 1, H - m.b, m.t, 5);
      let dd = ""; for (let i = 0; i <= 100; i++) { const k = 2 + (xs.hi - 2) * i / 100; dd += (i ? "L" : "M") + xs(k).toFixed(1) + " " + ys(Math.min(1, curve.f(k))).toFixed(1); }
      svg = svgOpen(W, H, "檢定力曲線") + yAxis(ys, m, W) + xAxis(xs, m, H) + `<line x1="${m.l}" x2="${W - m.r}" y1="${ys(pv)}" y2="${ys(pv)}" stroke="var(--c2)" stroke-dasharray="4 3"/><path d="${dd}" fill="none" stroke="var(--c1)" stroke-width="2.4"/><circle cx="${xs(n)}" cy="${ys(pv)}" r="5.2" fill="var(--c1)"/><text class="ttl" x="${(m.l + W - m.r) / 2}" y="${H - 7}" text-anchor="middle">${pw.type === "two" || pw.type === "prop" ? "每組樣本數" : "總樣本數"}（虛線為目標檢定力）</text></svg>`;
    }
    out.innerHTML = `<div><div class="hint">所需最小樣本數</div><div class="big-n">${n}<span style="font-size:16px;font-family:var(--f-body);color:var(--muted);margin-left:8px">${unit}</span></div></div>
      <p>${sentence}</p>${attr ? `<p>納入 ${Math.round(attr * 100)}% 預期流失率後，建議招募 <b class="mono" style="color:var(--accent)">${nAdj}</b> ${unit}${pw.type === "two" || pw.type === "prop" ? `（共 ${2 * nAdj} 人）` : ""}。</p>` : ""}
      ${fig(svg, "檢定力曲線（Power Curve）")}<details class="fold"><summary>以 R 或 Python 驗證樣本數</summary><div class="fold-body"><pre class="code">${esc("# R\n" + R + "\n\n# Python\n" + Py)}</pre></div></details>`;
  } catch (x) { out.innerHTML = `<p class="err">${esc(x.message)}</p>`; }
}
$("#pw-type").addEventListener("click", e => { const b = e.target.closest("button"); if (!b) return; pw.type = b.dataset.k; renderPwFields(); });
$("#pw-fields").addEventListener("click", e => { const b = e.target.closest("[data-dset]"); if (!b) return; $("#pw-d").value = b.dataset.dset; calcPower(); });
["#pw-alpha", "#pw-power", "#pw-attr"].forEach(id => $(id).addEventListener("input", calcPower));
$("#pw-fields").addEventListener("input", calcPower);

/* ------------------------------------------------------------------ Guide View */
function renderGuide() {
  const ST = { done: ["ok", "已完成"], part: ["warn", "部分完成"], todo: ["info", "外部工具"] };
  const cnt = k => REQ.filter(r => r[3] === k).length;
  $("#req-sum").innerHTML = Object.entries(ST).map(([k, [c, l]]) => `<span class="pill ${c}">${l} ${cnt(k)}</span>`).join("");
  $("#pain-table").innerHTML = tbl(["類別", "痛點或期望功能", "來源", "狀態", "BioNova 做法"], REQ.map(r => [r[0], esc(r[1]), r[2], `<span class="pill ${ST[r[3]][0]}">${ST[r[3]][1]}</span>`, esc(r[4])]), { leftCols: [1, 2, 3, 4] });
  $("#method-table").innerHTML = tbl(["研究目的", "資料型態", "主要方法", "替代／穩健方法", "支援狀態"], MTAB.map(r => [r[0], r[1], r[2], r[3], r[4] === "可直接分析" ? `<span class="pill ok">本站直接支援</span>` : esc(r[4])]), { leftCols: [1, 2, 3, 4] });
  $("#needs").innerHTML = NEEDS.map(([k, l]) => `<label><input type="checkbox" value="${k}"${k === "free" || k === "teach" ? " checked" : ""}>${l}</label>`).join("");
  renderSoft();
}
function renderSoft() {
  const sel = $$("#needs input:checked").map(i => i.value);
  const scored = SOFT.map(s => ({ ...s, hard: (sel.includes("free") && !s.s.free) || (sel.includes("nocode") && s.s.nocode < 2), score: sum(sel.filter(k => k !== "free" && k !== "nocode").map(k => s.s[k])) }));
  const top = scored.filter(s => !s.hard).sort((a, b) => b.score - a.score || (b.s.free - a.s.free)).slice(0, 3);
  $("#soft-rec").innerHTML = sel.length ? (top.length ? `<p class="small"><b>最契合你的軟體推薦：</b><span style="color:var(--accent);font-weight:700">${top.map(s => s.n).join("、")}</span>。</p>` : `<p class="err">無單一軟體同時符合全部條件，建議搭配使用。</p>`) : `<p class="hint">勾選上方條件以自動排序推薦。</p>`;
  const topN = new Set(top.map(s => s.n));
  $("#soft-grid").innerHTML = SOFT.map(s => `<div class="soft${topN.has(s.n) ? " hit" : ""}"><div class="top"><b>${s.n}</b><span class="hint">${s.cost}</span></div><dl><dt>優點</dt><dd>${s.good}</dd><dt>缺點</dt><dd>${s.bad}</dd><dt>適合</dt><dd>${s.best}</dd></dl></div>`).join("");
}
$("#needs").addEventListener("change", renderSoft);

/* ------------------------------------------------------------------ Reproducible Log */
function addLog(kind, text, R, Py) { S.log.push({ t: nowTime(), kind, text, R: R || "", Py: Py || "" }); }
function fullScript(lang) {
  const pre = lang === "R" ? R0 : P0;
  const blocks = S.log.filter(l => l[lang]).map(l => `# [${l.t}] ${l.kind}：${l.text}\n${l[lang]}`);
  return `# BioNova 生物統計星圖工作站 v${VERSION} · 自動重現腳本\n# 日期：${today()}｜資料：${S.source}｜指紋：${fingerprint()}\n\n${pre}\n\n${blocks.join("\n\n")}`;
}
function renderLog() {
  $("#repro").innerHTML = `<div><b>工具版本：</b>BioNova v${VERSION}</div><div><b>資料來源：</b>${esc(S.source || "未載入")}</div><div><b>資料規模：</b>${S.rows.length} 列 × ${S.vars.length} 欄</div><div><b>資料指紋（DJB2）：</b><code>${fingerprint()}</code></div><div><b>操作步驟數：</b>${S.log.length} 步</div>`;
  $("#log-list").innerHTML = S.log.length ? S.log.map(l => `<li><span class="lt">${l.t}</span><span class="pill ${l.kind === "分析" ? "main" : l.kind === "AI" ? "info" : "ok"}">${esc(l.kind)}</span><span>${esc(l.text)}</span></li>`).join("") : `<li class="muted">尚無紀錄</li>`;
}
$("#copy-r").addEventListener("click", e => copyText(fullScript("R"), e.currentTarget));
$("#copy-py").addEventListener("click", e => copyText(fullScript("Py"), e.currentTarget));

/* ------------------------------------------------------------------ Local & Exportable Team Project/Report Studio */
const PROJ_KEY = "bionova-projects-v1";
let PROJS = (() => { try { return JSON.parse(ls.get(PROJ_KEY) || "[]"); } catch (e) { return []; } })();
let CUR_PID = ls.get("bionova-cur-pid") || (PROJS[0] && PROJS[0].id) || null;
const saveProjs = () => { ls.set(PROJ_KEY, JSON.stringify(PROJS)); ls.set("bionova-cur-pid", CUR_PID); };
const curProj = () => PROJS.find(p => p.id === CUR_PID) || null;

function renderProjects() {
  const p = curProj();
  $("#team-chip-txt").textContent = p ? `專案：${p.name}（${p.blocks.length} 區塊）` : "尚未開啟專案";
  $("#proj-bar").innerHTML = p ? `<div class="row" style="justify-content:space-between"><div><h2>${esc(p.name)}</h2><p class="hint">建立者：${esc(p.author || "研究者")} · 更新於 ${p.updated} · 報告區塊：${p.blocks.length} 個</p></div><div class="row"><button class="btn sm" type="button" id="proj-export-html">匯出研究報告 HTML</button><button class="btn ghost sm" type="button" id="proj-export-json">匯出團隊專案包 (.json)</button><button class="btn quiet sm" type="button" id="proj-close">關閉專案</button></div></div>`
    : `<p class="hint">建立一個研究專案（或匯入組員的 <code>.bionova.json</code>），即可在分析頁一鍵把 APA 表格與出版圖表加入共同研究報告。</p>`;

  $("#proj-list").innerHTML = PROJS.length ? PROJS.map(pr => `<div class="proj-item${pr.id === CUR_PID ? " active" : ""}"><div><b>${esc(pr.name)}</b><div class="hint">${esc(pr.author || "研究者")} · ${pr.blocks.length} 區塊 · ${pr.updated}</div></div><div class="row"><button class="btn ghost sm" type="button" data-open-proj="${pr.id}">${pr.id === CUR_PID ? "開啟中" : "切換"}</button><button class="btn quiet sm" type="button" data-del-proj="${pr.id}">刪除</button></div></div>`).join("")
    : `<p class="hint">尚無已儲存的專案。</p>`;

  const rp = $("#report-panel");
  if (!p) {
    rp.innerHTML = `<h2>研究報告草稿區</h2><p class="muted">請先於左側建立或開啟一個專案。開啟後可撰寫研究背景、討論段落，並從「統計分析與繪圖」頁直接將結果卡片加入報告。</p>`;
    return;
  }
  rp.innerHTML = `<div class="row" style="justify-content:space-between"><h2>研究報告內容（${p.blocks.length} 區塊）</h2><button class="btn ghost sm" type="button" id="rep-add-note">+ 新增文字段落</button></div>` +
    (p.blocks.length ? p.blocks.map((b, i) => `<div class="rep-block"><div class="row" style="justify-content:space-between"><div><span class="pill ${b.kind === "note" ? "info" : "main"}">${b.kind === "note" ? "文字段落" : "統計結果"}</span> <b style="margin-left:6px">${esc(b.title)}</b></div><div class="row">${i > 0 ? `<button class="btn quiet sm" type="button" data-bup="${i}">↑</button>` : ""}${i < p.blocks.length - 1 ? `<button class="btn quiet sm" type="button" data-bdown="${i}">↓</button>` : ""}<button class="btn quiet sm" type="button" data-bdel="${i}">移除</button></div></div>${b.kind === "result" ? `<p class="small muted">${esc(b.headline)}</p><p class="apa-text" style="font-size:13.5px">${b.apa}</p>` : ""}<textarea data-bnote="${i}" rows="3" placeholder="輸入研究者解讀、臨床意義或討論備註…">${esc(b.note || "")}</textarea></div>`).join("")
      : `<p class="hint">目前報告尚未加入內容。請按上方「+ 新增文字段落」，或在分析頁點選任一結果的「加入專案報告」。</p>`);
}

$("#tp-create").addEventListener("click", () => {
  const name = ($("#tp-name").value || "").trim() || `生統研究專案_${today()}`;
  const author = ($("#tp-author").value || "").trim() || "研究者";
  const proj = { id: uid(), name, author, updated: today(), source: S.source, csv: S.vars.length ? toCSV() : "", blocks: [] };
  PROJS.unshift(proj); CUR_PID = proj.id; saveProjs();
  $("#tp-name").value = ""; renderProjects(); toast(`已建立專案「${name}」`);
});
$("#tp-import").addEventListener("change", e => {
  const f = e.target.files[0]; if (!f) return;
  const rd = new FileReader();
  rd.onload = () => {
    try {
      const obj = JSON.parse(rd.result);
      if (!obj || !obj.name || !Array.isArray(obj.blocks)) throw new Error("格式錯誤");
      obj.id = uid(); obj.updated = today();
      PROJS.unshift(obj); CUR_PID = obj.id; saveProjs();
      if (obj.csv) tryLoad(obj.csv, obj.source || obj.name);
      renderProjects(); toast(`已匯入團隊專案「${obj.name}」`);
    } catch (x) { toast("無法讀取專案檔（須為 .bionova.json）"); }
  };
  rd.readAsText(f, "utf-8"); e.target.value = "";
});

$("#report-panel").addEventListener("input", e => {
  const ta = e.target.closest("textarea[data-bnote]"); if (!ta) return;
  const p = curProj(); if (!p) return;
  p.blocks[+ta.dataset.bnote].note = ta.value; p.updated = today(); saveProjs();
});

function addResultToProject(r) {
  let p = curProj();
  if (!p) {
    p = { id: uid(), name: `生統研究報告_${today()}`, author: "研究者", updated: today(), source: S.source, csv: toCSV(), blocks: [] };
    PROJS.unshift(p); CUR_PID = p.id;
  }
  const svgs = $$("#res-" + r.id + " svg.chart").map(s => exportSVG(s));
  p.blocks.push({ kind: "result", title: r.title, headline: $("#res-" + r.id + " .headline").textContent, apa: r.apa, tablesHtml: r.tables.map(wordify).join(""), svgs, note: r.aiText || "" });
  p.updated = today(); saveProjs(); renderProjects();
  toast(`已加入專案「${p.name}」報告`);
}

/* ------------------------------------------------------------------ Global Delegated Event Handlers */
document.addEventListener("change", e => {
  const s = e.target;
  if (s.dataset.vtype != null) { const v = S.vars[+s.dataset.vtype]; if (v) doOp({ t: "type", v: v.name, to: s.value }); }
});

document.addEventListener("click", async e => {
  const b = e.target.closest("button"); if (!b) return;
  if (b.classList.contains("load-sample-bio")) { tryLoad(sampleBioCSV(), "生統臨床範例（60 人）"); return; }
  if (b.classList.contains("load-sample-edu")) { tryLoad(sampleEduCSV(), "教學研究範例（60 人）"); return; }
  if (b.id === "empty-pick") { $("#file-in").click(); return; }
  if (b.id === "more-rows") { S.previewLimit = (S.previewLimit || 100) + 200; refreshData(); return; }
  if (b.id === "mg-cancel") { MG = null; renderMerge(); return; }
  if (b.id === "mg-go" && MG) { doMerge(); return; }
  if (b.id === "lw-go") { doL2W(); return; }
  if (b.id === "add-fac") { formState.p = readForm(); formState.p.factors.push({ name: `因素${formState.p.factors.length + 1}`, items: [] }); renderForm(); return; }
  if (b.dataset.delfac != null) { formState.p = readForm(); formState.p.factors.splice(+b.dataset.delfac, 1); renderForm(); return; }

  if (b.dataset.reverse != null) {
    const v = S.vars[+b.dataset.reverse], a = S.rows.map(r => r[v.name]).filter(x => okVal(v.name, x)).map(Number), nn = v.name + "_反向";
    if (S.vars.some(x => x.name === nn)) { toast("已建立過此反向變數"); return; }
    if (doOp({ t: "reverse", v: v.name, nn, lo: Math.min(...a), hi: Math.max(...a) })) toast(`已新增「${nn}」`);
    return;
  }
  if (b.dataset.delrow) {
    e.stopPropagation();
    if (b.dataset.armed) doOp({ t: "delrow", rid: b.dataset.delrow });
    else { b.dataset.armed = "1"; b.textContent = "確認？"; setTimeout(() => { if (b.isConnected) { delete b.dataset.armed; b.textContent = "×"; } }, 3000); }
    return;
  }
  if (b.dataset.remove) { S.results = S.results.filter(r => r.id !== +b.dataset.remove); renderResults(); const rc = $("#res-count"); if (rc) { rc.hidden = !S.results.length; rc.textContent = S.results.length; } return; }
  if (b.dataset.copyApa) { copyText($("#apa-" + b.dataset.copyApa).textContent, b); return; }
  if (b.dataset.ctab) { const [id, k] = b.dataset.ctab.split(":"); const r = S.results.find(x => x.id === +id); $$(`[data-ctab^="${id}:"]`).forEach(x => x.setAttribute("aria-selected", x === b)); $("#code-" + id).textContent = PRE[k] + "\n" + r.code[k]; return; }
  if (b.dataset.copyCode) { copyText($("#code-" + b.dataset.copyCode).textContent, b); return; }
  if (b.dataset.copyWord) { const r = S.results.find(x => x.id === +b.dataset.copyWord); copyRich(`<html><body style="font-family:'Times New Roman','PMingLiU',serif;font-size:12pt">${resultFragment(r, false)}</body></html>`, plainOf(r)); return; }
  if (b.dataset.aiExplain) { aiExplain(+b.dataset.aiExplain, b); return; }
  if (b.dataset.addrep) { const r = S.results.find(x => x.id === +b.dataset.addrep); if (r) addResultToProject(r); return; }

  // Axis apply/reset
  if (b.dataset.axapply || b.dataset.axreset) {
    const id = +(b.dataset.axapply || b.dataset.axreset), r = S.results.find(x => x.id === id); if (!r) return;
    if (b.dataset.axreset) { r.axis = null; rerunCharts(r); toast("已恢復自動座標軸"); return; }
    const box = b.closest(".axis-fold"), ax = { x: {}, y: {} };
    box.querySelectorAll("input[data-ax]").forEach(i => { const [a, k] = i.dataset.ax.split("."); const v = i.value.trim() === "" ? NaN : +i.value; if (Number.isFinite(v)) ax[a][k] = v; });
    for (const a of ["x", "y"]) {
      if (Number.isFinite(ax[a].min) && Number.isFinite(ax[a].max) && ax[a].max <= ax[a].min) { toast(`${a.toUpperCase()} 軸最大值須大於最小值`); return; }
      if (ax[a].step !== undefined && !(ax[a].step > 0)) { toast("刻度間距須大於 0"); return; }
    }
    r.axis = ax; rerunCharts(r); toast("已套用自訂座標軸");
    return;
  }

  // PNG / SVG / JPG / WebP Figure Download
  if (b.dataset.figdl) {
    const figEl = b.closest("figure"), svg = figEl && figEl.querySelector("svg.chart"); if (!svg) return;
    const art = b.closest("article.result"), r = art && S.results.find(x => "res-" + x.id === art.id);
    const idx = art ? [...art.querySelectorAll("figure")].indexOf(figEl) + 1 : 1;
    const base = ((r ? r.title : svg.getAttribute("aria-label") || "BioNova_分析圖").replace(/[\\/:*?"<>|]/g, "_").slice(0, 42)) + `_圖${idx}`;
    const fmt = b.dataset.figdl;
    if (fmt === "paper") { Publication.open(svg,r,idx-1,base); return; }
    const str = exportSVG(svg);
    if (fmt === "svg") { saveFile(base + ".svg", str, "image/svg+xml;charset=utf-8"); return; }
    const vb = svg.viewBox.baseVal;
    const mimeMap = { png: ["image/png", false], jpg: ["image/jpeg", true], webp: ["image/webp", false] };
    const [mime, fillBg] = mimeMap[fmt] || ["image/png", false];
    try { saveFile(`${base}.${fmt}`, await svgToRaster(str, vb.width, vb.height, CHART.scale, mime, fillBg), mime); }
    catch (x) { toast(`無法轉為 ${fmt.toUpperCase()}，請改下載 SVG`); }
    return;
  }

  // Per-card LaTeX / Markdown quick export
  if (b.dataset.dlTex) { const r = S.results.find(x => x.id === +b.dataset.dlTex); if (r) saveFile(`BioNova_${r.method}_${today()}.tex`, resultToLaTeX(r), "application/x-tex;charset=utf-8"); return; }
  if (b.dataset.dlMd) { const r = S.results.find(x => x.id === +b.dataset.dlMd); if (r) saveFile(`BioNova_${r.method}_${today()}.md`, resultToMD(r), "text/markdown;charset=utf-8"); return; }

  // Analysis Error Recovery trigger
  if (b.id === "m-recover-go" && PENDING_RECOVERY) {
    const rec = PENDING_RECOVERY; PENDING_RECOVERY = null;
    formState = { method: rec.m, p: rec.p }; renderForm();
    $("#m-err").hidden = true; $("#m-autofix").hidden = true;
    try { runAnalysis(rec.m, rec.p); toast(`✦ 已智慧糾錯並執行「${METHODS[rec.m].name}」`); }
    catch (x) { $("#m-err").textContent = x.message; $("#m-err").hidden = false; }
    return;
  }

  // In-Card Auto-Fix triggers (reverse-score & re-run, drop collinear predictor & re-run)
  if (b.dataset.resfix) {
    const [rid, idx] = b.dataset.resfix.split(":").map(Number);
    const r = S.results.find(x => x.id === rid), fxItem = r && r.fixes && r.fixes[idx];
    if (!fxItem) return;
    try { requireAnalysisVars(r.method, r.params); } catch (err) { toast(err.message); return; }
    if (fxItem.kind === "reverse-rerun") {
      const newItems = [...(r.params.items || [])];
      fxItem.items.forEach(item => {
        const nn = item + "_反向";
        if (!S.vars.some(v => v.name === nn)) {
          const a = cases([item]).map(row => +row[item]);
          doOp({ t: "reverse", v: item, nn, lo: Math.min(...a), hi: Math.max(...a) });
        }
        const pos = newItems.indexOf(item);
        if (pos >= 0) newItems[pos] = nn;
      });
      formState = { method: "reliab", p: { items: newItems } }; renderForm();
      runAnalysis("reliab", { items: newItems });
      toast("✦ 已自動反向計分並重跑信度分析！");
    } else if (fxItem.kind === "drop-pred-rerun") {
      const newPreds = (r.params.preds || []).filter(v => v !== fxItem.pred);
      formState = { method: "linreg", p: { y: r.params.y, preds: newPreds } }; renderForm();
      runAnalysis("linreg", { y: r.params.y, preds: newPreds });
      toast(`✦ 已移除共線因子「${fxItem.pred}」並重跑迴歸！`);
    }
    return;
  }

  if (b.dataset.reuseAnalysis) {
    const r=S.results.find(r=>r.id===+b.dataset.reuseAnalysis);
    if(!r)return;
    try {requireAnalysisVars(r.method,r.params);} catch(e){toast(e.message);return;}
    formState={method:r.method,p:cloneWork(r.params)};
    renderForm(); $("#m-err").hidden=true; $("#m-autofix").hidden=true;
    $("#m-method").scrollIntoView({block:"center"});return;
  }
  // Quick-select method from the searchable method library
  if (b.dataset.quickMethod) {
    if (methodDialog.open) methodDialog.close();
    const m = b.dataset.quickMethod;
    formState = { method: m, p: smartParamsFor(m) };
    renderForm();
    $("#m-err").hidden = true;
    if ($("#m-autofix")) $("#m-autofix").hidden = true;
    closeMobileRail();
    if (currentView() !== "analyze") location.hash = "analyze";
    const side = $(`section[data-view="analyze"] .studio-bar`);
    if (side) {
      side.classList.remove("pulse-hi");
      void side.offsetWidth;
      side.classList.add("pulse-hi");
      setTimeout(() => side.classList.remove("pulse-hi"), 900);
    }
    toast(`已切換至：${METHODS[m].name}`);
    return;
  }

  // Tiered Floating Mini-Advisor Actions
  if (b.dataset.miniApply || b.dataset.miniRun) {
    const m = b.dataset.miniApply || b.dataset.miniRun;
    const p = smartParamsFor(m);
    formState = { method: m, p };
    renderForm();
    $("#m-err").hidden = true;
    if ($("#m-autofix")) $("#m-autofix").hidden = true;
    if (currentView() !== "analyze") location.hash = "analyze";
    if (b.dataset.miniRun) {
      try { runAnalysis(m, p); $("#adv-mini").hidden = true; $("#adv-fab").setAttribute("aria-expanded", "false"); }
      catch (x) { $("#m-err").textContent = x.message; $("#m-err").hidden = false; }
    } else {
      toast(`已帶入「${METHODS[m].name}」參數`);
    }
    return;
  }

  if (b.id === "adv-open-inline") { $("#adv-fab").click(); return; }
  // Close export dropdown after picking any export format
  if (b.closest(".exp-drop")) { const d = b.closest("details.exp-menu"); if (d) d.open = false; }

  // Project / Report Studio actions
  if (b.dataset.openProj) { CUR_PID = b.dataset.openProj; saveProjs(); renderProjects(); return; }
  if (b.dataset.delProj) { PROJS = PROJS.filter(x => x.id !== b.dataset.delProj); if (CUR_PID === b.dataset.delProj) CUR_PID = PROJS[0]?.id || null; saveProjs(); renderProjects(); toast("已刪除專案"); return; }
  if (b.id === "proj-close") { CUR_PID = null; saveProjs(); renderProjects(); return; }
  if (b.id === "rep-add-note") { const p = curProj(); if (!p) return; p.blocks.push({ kind: "note", title: `研究段落 ${p.blocks.length + 1}`, note: "" }); p.updated = today(); saveProjs(); renderProjects(); return; }
  if (b.dataset.bdel != null) { const p = curProj(); if (!p) return; p.blocks.splice(+b.dataset.bdel, 1); p.updated = today(); saveProjs(); renderProjects(); return; }
  if (b.dataset.bup != null) { const p = curProj(), i = +b.dataset.bup; if (!p || i <= 0) return; [p.blocks[i - 1], p.blocks[i]] = [p.blocks[i], p.blocks[i - 1]]; saveProjs(); renderProjects(); return; }
  if (b.dataset.bdown != null) { const p = curProj(), i = +b.dataset.bdown; if (!p || i >= p.blocks.length - 1) return; [p.blocks[i + 1], p.blocks[i]] = [p.blocks[i], p.blocks[i + 1]]; saveProjs(); renderProjects(); return; }
  if (b.id === "proj-export-json") { const p = curProj(); if (!p) return; saveFile(`${p.name.replace(/[\\/:*?"<>|]/g, "_")}.bionova.json`, JSON.stringify(p, null, 2), "application/json"); return; }
  if (b.id === "proj-export-html") {
    const p = curProj(); if (!p) return;
    const body = `<h1>${esc(p.name)}</h1><p>作者：${esc(p.author || "研究者")}｜更新日期：${p.updated}｜BioNova 生物統計星圖工作站</p>` +
      p.blocks.map(bl => bl.kind === "note" ? `<h2>${esc(bl.title)}</h2><p>${esc(bl.note || "").replace(/\n/g, "<br>")}</p>` : `<h2>${esc(bl.title)}</h2><p>${esc(bl.headline || "")}</p>${bl.tablesHtml || ""}${(bl.svgs || []).map(s => `<figure>${s}</figure>`).join("")}<p><b>APA：</b>${bl.apa || ""}</p>${bl.note ? `<p><b>研究者評論：</b>${esc(bl.note).replace(/\n/g, "<br>")}</p>` : ""}`).join("");
    saveFile(`${p.name.replace(/[\\/:*?"<>|]/g, "_")}_報告.html`, `<!doctype html><html lang="zh-Hant"><head><meta charset="utf-8"><title>${esc(p.name)}</title><style>${REPORT_CSS}</style></head><body>${body}</body></html>`, "text/html;charset=utf-8");
    return;
  }
});

/* ------------------------------------------------------------------ Floating Tiered Method Advisor Mini-Window */
const MINI_SCENARIOS = {
  compare: [
    { tier: "best", badge: "最佳方法 · OPTIMAL", m: "ancova", why: "控制基準期共變數（如基準期 HbA1c）後比較各組差異，消除起始不均並大幅提升統計檢定力。" },
    { tier: "rec", badge: "推薦方法 · RECOMMENDED", m: "twoway", why: "同時納入兩個類別因子（如療程 × 性別），可檢驗是否存在交叉交互作用（Type III SS）。" },
    { tier: "std", badge: "一般方法 · STANDARD", m: "anova", why: "經典單因子組間平均比較（含 Welch ANOVA 與 Kruskal-Wallis 穩健備案）。" }
  ],
  longit: [
    { tier: "best", badge: "最佳方法 · OPTIMAL", m: "rm", why: "隨機截距線性混合模型（REML）可保留部分失訪個案並估計組別 × 時間交互軌跡，最符臨床試驗標準。" },
    { tier: "rec", badge: "推薦方法 · RECOMMENDED", m: "mcnemar", why: "若結局為前後二元狀態（如治療前後是否達標），應採用 McNemar 配對檢定而非獨立卡方。" },
    { tier: "std", badge: "一般方法 · STANDARD", m: "paired", why: "經典前後測成對樣本 t 檢定（含 Wilcoxon 符號等級檢定），適合單一組別兩時間點比較。" }
  ],
  surv: [
    { tier: "best", badge: "最佳方法 · OPTIMAL", m: "km", why: "針對含「右設限」的追蹤時間資料，精確估計 Kaplan-Meier 存活曲線並以 Log-Rank 檢定組間差異。" },
    { tier: "rec", badge: "推薦方法 · RECOMMENDED", m: "roc", why: "評估連續生物指標對二元臨床診斷的 AUC 鑑別力，並以 Youden 指數自動找出最佳臨床切點。" },
    { tier: "std", badge: "一般方法 · STANDARD", m: "chisq", why: "直接以 2×2 或 R×C 列聯表比較各組事件發生率（附 Fisher 精確檢定與勝算比 OR）。" }
  ],
  relate: [
    { tier: "best", badge: "最佳方法 · OPTIMAL", m: "linreg", why: "同時納入多項干擾與預測因子，自動虛擬編碼並檢查 VIF 共線性、異質變異與 Cook's D 影響點。" },
    { tier: "rec", badge: "推薦方法 · RECOMMENDED", m: "logreg", why: "若結果為二元結局（達標／罹病），估計多因子校正勝算比（Adjusted OR）與森林圖。" },
    { tier: "std", badge: "一般方法 · STANDARD", m: "corr", why: "探索兩連續變數之線性（Pearson r）或單調等級（Spearman ρ）關聯強度。" }
  ],
  scale: [
    { tier: "best", badge: "最佳方法 · OPTIMAL", m: "cfa", why: "最大概似驗證性因素分析，同時產出 CFI/RMSEA/SRMR 適配度、McDonald's ω 與收斂區辨效度 AVE/HTMT。" },
    { tier: "rec", badge: "推薦方法 · RECOMMENDED", m: "reliab", why: "計算 Cronbach's α 與 ω，並自動揪出負相關反向題提供一鍵反向計分糾錯。" },
    { tier: "std", badge: "一般方法 · STANDARD", m: "desc", why: "論文 Table 1 必備描述統計（平均、SD、中位數、IQR、偏態峰度與常態檢定）與單樣本檢定基礎。" }
  ]
};
let MINI_SC = "compare";
function renderMiniAdvisor() {
  const body = $("#adv-mini-body"); if (!body) return;
  const items = MINI_SCENARIOS[MINI_SC] || MINI_SCENARIOS.compare;
  body.innerHTML = items.map(it => `<div class="tier-card tier-${it.tier}">
    <div class="row" style="justify-content:space-between"><span class="tier-badge">${it.badge}</span></div>
    <div class="tier-name">${METHODS[it.m].name}</div>
    <p class="tier-why">${it.why}</p>
    <div class="row" style="margin-top:2px">
      <button class="btn sm" type="button" data-mini-run="${it.m}">✦ 直接執行</button>
      <button class="btn ghost sm" type="button" data-mini-apply="${it.m}">只帶入參數</button>
    </div>
  </div>`).join("");
}
$("#adv-fab").addEventListener("click", () => {
  const mini = $("#adv-mini"), open = mini.hidden;
  mini.hidden = !open;
  $("#adv-fab").setAttribute("aria-expanded", String(open));
  if (open) renderMiniAdvisor();
});
$("#adv-mini-close").addEventListener("click", () => { $("#adv-mini").hidden = true; $("#adv-fab").setAttribute("aria-expanded", "false"); });
$("#adv-mini-tabs").addEventListener("click", e => {
  const b = e.target.closest("button[data-sc]"); if (!b) return;
  MINI_SC = b.dataset.sc;
  $$("#adv-mini-tabs button").forEach(x => x.setAttribute("aria-selected", String(x === b)));
  renderMiniAdvisor();
});

/* ------------------------------------------------------------------ Teach Mode & Bootstrap */
const tm = $("#teach-mode");
tm.addEventListener("change", () => { S.teach = tm.checked; $$("details.teach").forEach(d => d.open = S.teach); });

function refreshAll() {
  refreshData();
  renderForm();
  renderAdvisor();
  renderResults();
  if (currentView() === "log") renderLog();
}

Grouping.init();
applyChart();
renderGuide();
renderPwFields();
loadText(sampleBioCSV(), "生統臨床範例（60 人）");
// Pre-run one rich clinical repeated-measures mixed-model analysis so the observatory opens alive!
try { runAnalysis("rm", { times: ["基準期HbA1c", "第8週HbA1c", "第16週HbA1c"], g: "療程組別", id: "受試者ID" }, true); } catch (e) {}
if (!location.hash) location.hash = "analyze";
route();
if (document.fonts && document.fonts.ready) document.fonts.ready.then(moveNavInd);

/* Print all result details, then restore the visitor's disclosure choices. */
let printDisclosureState = [];
addEventListener("beforeprint", () => {
  printDisclosureState = $$("#results details,.explorer-panel").map(details => [details, details.open]);
  printDisclosureState.forEach(([details]) => { details.open = true; });
});
addEventListener("afterprint", () => {
  printDisclosureState.forEach(([details, open]) => { details.open = open; });
  printDisclosureState = [];
});
