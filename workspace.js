/* Data health, report previews and resumable browser-local workspaces. */
"use strict";
const WORK = { audit: null, outliers: {}, pending: null, history: [], baseline: null, activeId: null, activeName: "", dirty: false, records: [], ready: false, opening: null, afterSave: null };
const HEALTH_NAMES = { missing: "缺失值", invalid: "數值格式錯誤", sentinel: "疑似缺失代碼", outlier: "IQR 極端值", duplicate: "重複資料列" };
const cloneWork = x => JSON.parse(JSON.stringify(x));
const healthPercent = x => `${Number(x || 0).toFixed(1)}%`;
function dataStamp() { return `${fingerprint()}|${JSON.stringify(S.vars)}|${JSON.stringify([...S.missCodes].sort())}`; }
function resetDataWorkspace() {
  resetFigures();
  WORK.pending = null; WORK.history = []; WORK.activeId = null; WORK.activeName = ""; WORK.dirty = true;
  WORK.baseline = { rows: S.rows.length, missing: DataHealth.audit(S.rows, S.vars, S.missCodes).missing };
  if ($("#preview-filter")) $("#preview-filter").value = "all";
  if ($("#preview-column")) $("#preview-column").value = "";
  resetReview();
}
function markWorkspaceDirty() { WORK.dirty = true; }
function beforeWorkspaceOp(op) {
  WORK.pending = null;
  if (!["health", "health-undo", "cell", "delrow", "split"].includes(op.t)) { WORK.stack = []; $("#health-last-action").textContent = "資料已更新，已重新檢查。"; }
}
function renderDataWorkspace(outliers = {}) {
  WORK.outliers = outliers; WORK.audit = DataHealth.audit(S.rows, S.vars, S.missCodes, outliers);
  WORK.invalidCells = new Set(WORK.audit.issues.invalid.cells.map(c => `${c.rowIndex}|${c.column}`));
  WORK.sentinelCells = new Set(WORK.audit.issues.sentinel.cells.map(c => `${c.rowIndex}|${c.column}`));
  const a = WORK.audit;
  const pc = $("#preview-column"), chosen = pc.value;
  pc.innerHTML = `<option value="">全部欄位</option>${S.vars.map(v => `<option value="${esc(v.name)}">${esc(v.name)}</option>`).join("")}`;
  if (S.vars.some(v => v.name === chosen)) pc.value = chosen;
  $("#health-metrics").innerHTML = [["缺失儲存格", a.missing.toLocaleString(), `共 ${a.totalCells.toLocaleString()} 格`], ["整體缺失比例", healthPercent(a.missingRate), "缺失格 ÷ 全部儲存格"], ["有缺失的資料列", a.issues.missing.rows.length.toLocaleString(), `目前 ${a.totalRows.toLocaleString()} 列`], ["可完整使用的資料列", a.completeRows.toLocaleString(), "所有欄位皆無缺失與格式錯誤"]].map(([label, n, note]) => `<div class="health-metric"><span>${label}</span><strong>${n}</strong><span class="hint">${note}</span></div>`).join("");
  $("#miss-codes").value = [...S.missCodes].join(", ");
  rebuildReview(); renderHealthChart();
  if (WORK.ready) {
    if (WORK.restoreExplorer) { restoreExplorer(WORK.restoreExplorer); WORK.restoreExplorer = null; }
    else renderExplorerFields();
  }
}
function healthPreviewIndices() {
  const issue = $("#preview-filter").value, column = $("#preview-column").value;
  if (issue === "all") return S.rows.map((_, i) => i);
  const a = WORK.audit.issues[issue];
  return issue === "duplicate" ? a.rows : [...new Set(a.cells.filter(c => !column || c.column === column).map(c => c.rowIndex))];
}
function healthCellClass(rowIndex, column) {
  if (WORK.invalidCells.has(`${rowIndex}|${column}`)) return "cell-invalid";
  if (WORK.sentinelCells.has(`${rowIndex}|${column}`)) return "cell-suspect";
  return "";
}
function requireAnalysisVars(method, params) {
  const names = new Set(analysisVars().map(v => v.name));
  for (const field of METHODS[method].fields) {
    if (field.input === "number" || field.choices || field.from || field.reference) continue;
    const values = field.factors ? (params.factors || []).flatMap(f => f.items || []) : [params[field.k]].flat();
    for (const name of values) if (name && !names.has(name)) throw new Error(`「${name}」已刪除或暫不分析，請重新選擇欄位。`);
  }
}
const reviewNames = { ...HEALTH_NAMES, "type-cat": "疑似識別碼", reverse: "可能需反向計分", column: "欄位管理" };
function resetReview(state = {}) {
  WORK.flags = new Set(state.flags || []);
  WORK.tab = ["todo","flagged","excluded","columns"].includes(state.reviewTab) ? state.reviewTab : "todo"; WORK.current = state.reviewKey || ""; WORK.stack = []; WORK.pending = null;
  $("#health-last-action").textContent = "標示只會留下記號。暫不分析會保留資料，可隨時恢復。";
}
function rebuildReview() {
  const items = DataHealth.review(WORK.audit, S.rows, scanDataAutoFixes());
  // Preserve a previous flag during temporary exclusion. Changed values are reviewed afresh.
  const dormant = new Set(S.vars.filter(v => v.excluded).flatMap(v => Object.keys(reviewNames).map(k => JSON.stringify([k, v.name]))));
  const activeTokens = new Set(items.map(x => x.token));
  WORK.flags = new Set([...WORK.flags].filter(token => {
    if (activeTokens.has(token)) return true;
    try { return dormant.has(JSON.parse(token)[0]); } catch { return false; }
  }));
  const cols = S.vars.map(v => ({ issue: "column", column: v.name, key: JSON.stringify(["column", v.name]), indices: [], excluded: v.excluded }));
  WORK.lists = { todo: items.filter(x => !WORK.flags.has(x.token)), flagged: items.filter(x => WORK.flags.has(x.token)), excluded: cols.filter(x => x.excluded), columns: cols };
  renderReview();
}
function reviewButton(action, label, style = "ghost", disabled = false) {
  return `<button type="button" class="btn sm ${style}" data-review="${action}"${disabled ? " disabled" : ""}>${label}</button>`;
}
function renderReview() {
  WORK.pending = null;
  const tabs = { todo: "待處理", flagged: "已標示", excluded: "暫不分析", columns: "全部欄位" };
  const list = WORK.lists[WORK.tab];
  const position = Math.max(0, list.findIndex(x => x.key === WORK.current));
  const item = list[position]; WORK.current = item?.key || "";
  $("#health-undo").disabled = !WORK.stack.length;
  $("#review-tabs").innerHTML = Object.entries(tabs).map(([k, title]) => `<button type="button" data-status="${k}" aria-pressed="${WORK.tab === k}">${title} <b>${WORK.lists[k].length}</b></button>`).join("");
  const menu = $("#review-list");
  menu.innerHTML = list.map((x, i) => `<button type="button" data-item="${i}" aria-current="${i === position}"><span>${String(i + 1).padStart(2, "0")}</span><span><strong>${esc(x.column ?? "整筆資料")}</strong><small>${x.issue === "column" ? x.excluded ? "暫不分析" : "納入分析" : reviewNames[x.issue] + (x.fix ? "" : " · " + x.indices.length + " 列")}</small></span></button>`).join("");
  menu.hidden = !item;
  const active = menu.querySelector('[aria-current="true"]');
  if (active) {
    const dy = active.getBoundingClientRect().top - menu.getBoundingClientRect().top;
    if (dy < 0 || dy + active.offsetHeight > menu.clientHeight) menu.scrollTop += dy;
  }
  const box = $("#review-detail");
  if (!item) {
    box.innerHTML = `<h3>${WORK.tab === "todo" ? "目前沒有待處理的問題" : "這裡還沒有項目"}</h3><p class="muted">目前保留 ${S.rows.length} 列、${S.vars.length} 欄，${analysisVars().length} 欄納入分析。</p><div class="row">${WORK.lists.todo.length ? reviewButton("todo","回待處理清單") : ""}<a class="btn sm" href="#analyze">前往統計分析</a></div>`;
    return;
  }
  const { issue, column, indices, fix, excluded } = item;
  const n = indices.length, total = S.rows.length, col = WORK.audit.columns.find(v => v.name === column);
  const whole = issue === "missing" && n === total;
  const overlaps = issue === "sentinel" ? new Set(WORK.outliers[column] || []) : new Set();
  const alsoOutlier = indices.filter(i => overlaps.has(i)).length;
  const hint = {
    missing: whole ? "整欄都缺失。建議先暫不分析此欄，保留其他欄位的所有資料。" : "可逐格補正，或先標示，等確認原始資料後再處理。",
    invalid: "這些內容無法轉成數字。請核對原始值，或確認此欄是否應為類別。",
    sentinel: (alsoOutlier ? `其中 ${alsoOutlier} 格也屬於 IQR 極端值，已合併提醒。` : "") + "請先核對資料定義，確認是缺失代碼後再設為缺失。",
    outlier: "這些值超出四分位距（IQR）判定範圍，可能是真實觀測值，建議先標示。",
    duplicate: "列出的資料與前面的某一列完全相同。移除重複列會保留首次出現的那一筆。",
    column: col ? `有效 ${col.valid} 列，缺失 ${col.missing} 列，格式錯誤 ${col.invalid} 列。` : ""
  };
  const related = WORK.lists.todo.filter(x => x.issue === issue && x.key !== item.key);
  const isColumn = issue === "column";
  const canBatch = !fix && !isColumn && column !== null && related.length && WORK.tab === "todo";
  const nav = list.length > 1 ? reviewButton("next","下一項 →","quiet") : "";
  const main = isColumn ? "" : reviewButton("flag",WORK.tab === "flagged" ? "取消標示" : "只標示", "");
  const columnActions = column === null ? "" : reviewButton(excluded ? "include" : "exclude", excluded ? "恢復分析此欄" : "不分析此欄", isColumn ? "" : "ghost") + reviewButton("drop","只刪除此欄","ghost caution", S.vars.length <= 1);
  const more = fix ? reviewButton("fix",fix.btn) : !isColumn && issue !== "missing" && column !== null ? reviewButton("mark","設為缺失") : "";
  box.innerHTML = `<div class="workspace-section-head"><span class="review-kind">${reviewNames[issue]} · ${position + 1} / ${list.length}</span>${nav}</div>
    <h3>${esc(column ?? "重複資料列")}${!isColumn && !fix ? `<small>${n} / ${total} 列（${healthPercent(n * 100 / total)}）</small>` : ""}</h3>
    <p class="muted">${esc(fix?.msg || hint[issue])}</p>
    <div class="row review-actions">${main}${columnActions}${more}</div>
    ${S.vars.length <= 1 && col ? '<p class="hint">至少須保留一欄。</p>' : ""}
    ${!isColumn && !fix ? `<div id="issue-values"></div>
      <div class="row review-row-actions">${reviewButton("rows",issue === "duplicate" ? "移除重複列" : "刪除這 " + n + " 筆整列","quiet caution", n === total)}
      ${n === total ? '<span class="hint">已阻擋刪除全部資料列</span>' : ""}
      ${canBatch ? reviewButton("batch","跨欄批次處理","quiet") : ""}</div>` : ""}
    <div id="review-prompt" hidden class="health-confirm stack" role="group" aria-label="確認處理範圍"></div>`;
  if ($("#issue-values")) renderIssueValues(item, 0);
}
function renderIssueValues(item, start) {
  const end = Math.min(start + 5, item.indices.length);
  const body = item.indices.slice(start, end).map(i => {
    const row = S.rows[i];
    const raw = item.column === null ? S.vars.map(v => row[v.name] || "空白").join(" · ") : row[item.column];
    return `<div class="issue-value"><span>第 ${i + 1} 列</span><span>${esc(raw || "（空白）")}</span>${item.column === null ? "" : `<button class="health-column-link" type="button" data-correct="${i}">修正</button>`}</div>`;
  }).join("");
  $("#issue-values").innerHTML = `<div class="issue-positions"><span>資料列號</span><span>目前內容</span></div>${body}${item.indices.length > 5 ? `<div class="row"><button class="btn quiet sm" type="button" data-start="${start - 5}" ${start ? "" : "disabled"}>上一頁</button><span class="hint">${start + 1}–${end} / ${item.indices.length}</span><button class="btn quiet sm" type="button" data-start="${end}" ${end === item.indices.length ? "disabled" : ""}>下一頁</button></div>` : ""}`;
}
function reviewPrompt(html) {
  const area = $("#review-prompt"); area.hidden = false;
  area.innerHTML = html + `<div class="row">${reviewButton("cancel","取消")}${reviewButton("confirm","確認套用","danger")}</div>`;
  area.querySelector("input,button").focus({preventScroll:true});
  area.scrollIntoView({block:"nearest"});
}
function prepareAction(item, action, columns = [item.column], match = "any") {
  const op = { t: "health", action, column: item.column, columns, match, issue: item.issue, stamp: dataStamp(), key: item.key };
  let message = "";
  if (action === "drop") {
    message = `只刪除「${item.column}」整欄（含其中的有效值）。保留全部 ${S.rows.length} 列，欄位由 ${S.vars.length} 欄變成 ${S.vars.length - 1} 欄。`;
  } else if (action === "fix") {
    message = item.fix.kind === "reverse" ? `依觀測範圍 ${item.fix.lo} 到 ${item.fix.hi} 建立「${item.column}_反向」。請先確認這是量表的正確上下限。` : `將「${item.column}」改為類別，原始值不變。`;
  } else if (action === "rows" || action === "mark") {
    if (item.issue === "duplicate") op.columns = S.vars.map(v => v.name);
    const plan = DataHealth.plan(DataHealth.reviewAudit(WORK.audit), item.issue, op.columns, action === "rows" ? "delete" : "mark", match);
    if (!plan.indices.length) return toast("這個條件沒有符合的資料。");
    if (action === "rows" && !DataHealth.safeToDelete(S.rows, plan.indices)) return toast("這樣會刪光所有資料列，已阻擋。請改選不分析此欄或只刪除此欄。");
    const target = item.issue === "duplicate" ? "整列重複" : `「${columns.join("、")}」${columns.length > 1 ? match === "all" ? "皆有" : "任一有" : ""}${reviewNames[item.issue]}`;
    message = `${target}。第 ${plan.indices.slice(0, 12).map(i => i + 1).join("、")}${plan.indices.length > 12 ? " 等" : ""} 列。` + (action === "rows" ? `將刪除 ${plan.indices.length} 筆整列（包含其他欄位的資料），保留 ${S.rows.length - plan.indices.length} 列。` : `只會清空 ${plan.cells.length} 格，保留全部 ${S.rows.length} 列。`);
  } else return doOp(op);
  WORK.pending = op;
  reviewPrompt(`<p>${esc(message)}</p>`);
  $("#review-prompt [data-review=confirm]").textContent = ({drop:"確認只刪此欄",rows:"確認刪除整列",mark:"確認設為缺失",fix:"確認變更"})[action];
}
function bindReview() {
  $("#review-hub").addEventListener("click", e => {
    const b = e.target.closest("button"); if (!b || b.disabled) return;
    const { status, item, start, correct, review: action } = b.dataset;
    const list = WORK.lists[WORK.tab], pos = list.findIndex(x => x.key === WORK.current), current = list[pos];
    if (b.id === "health-undo") return doOp({ t: "health-undo" });
    if (status) { WORK.tab = status; WORK.current = ""; return renderReview(); }
    if (item != null || action === "next") {
      WORK.current = list[item != null ? +item : (pos + 1) % list.length].key;
      renderReview(); return;
    }
    if (!current) return;
    if (start != null) {
      WORK.pending = null; $("#review-prompt").hidden = true;
      return renderIssueValues(current, +start);
    }
    if (correct != null) {
      const row = S.rows[+correct];
      WORK.pending = { t: "cell", col: current.column, rid: row.__id };
      reviewPrompt(`<label class="f">修正第 ${+correct + 1} 列「${esc(current.column)}」<input type="text" id="review-entry" value="${esc(row[current.column])}"></label>`);
      $("#review-entry").select(); return;
    }
    if (action === "cancel") return renderReview();
    if (action === "confirm") {
      const op = WORK.pending; if (!op) return;
      if (op.t === "cell") op.val = $("#review-entry").value.trim();
      if (!doOp(op)) renderReview();
      return;
    }
    if (action === "batch") {
      WORK.pending = null;
      const area = $("#review-prompt"); area.hidden = false;
      const candidates = list.filter(x => x.issue === current.issue);
      area.innerHTML = `<fieldset class="health-fields"><legend>一起處理「${reviewNames[current.issue]}」的欄位</legend><div id="health-fields">${candidates.map(x => `<label><input type="checkbox" value="${esc(x.column)}" ${x === current ? "checked disabled" : ""}>${esc(x.column)}</label>`).join("")}</div></fieldset>
        <label class="f">符合條件<select id="batch-match"><option value="all">勾選欄位都有此問題</option><option value="any">勾選欄位任一有此問題</option></select></label>
        <div class="row">${reviewButton("cancel","取消")}${current.issue !== "missing" ? reviewButton("batch-mark","預覽設為缺失") : ""}${reviewButton("batch-rows","預覽刪除整列")}</div>`;
      area.scrollIntoView({block:"nearest"}); return;
    }
    if (action?.startsWith("batch-")) return prepareAction(current, action.slice(6), $$("#health-fields input:checked").map(x => x.value), $("#batch-match").value);
    if (action === "todo") { WORK.tab = "todo"; return renderReview(); }
    if (action) prepareAction(current, action);
  });
}
function applyHealthOperation(op) {
  const list = WORK.lists[WORK.tab], index = list.findIndex(x => x.key === WORK.current), item = list[index];
  const before = { rows: S.rows.length, missing: WORK.audit.missing };
  const snapshot = { rows: S.rows, vars: S.vars, flags: [...WORK.flags], tab: WORK.tab, current: WORK.current, form: cloneWork(formState), explorer: explorerSettings() };
  let text, R = "", Py = "";
  if (op.t === "split") {
    ({text,R,Py}=Grouping.apply(op.cfg));
  } else if (op.t === "cell" || op.t === "delrow") {
    const i = S.rows.findIndex(r => r.__id === op.rid);
    if (i < 0) return null;
    if (op.t === "cell") {
      if (vIdx(op.col) < 0 || S.rows[i][op.col] === op.val) return null;
      S.rows = S.rows.map((r, j) => j === i ? { ...r, [op.col]: op.val } : r);
      text = `已修正第 ${i + 1} 列「${op.col}」`;
    } else {
      if (!DataHealth.safeToDelete(S.rows, [i])) return null;
      S.rows = S.rows.filter((_, j) => j !== i); text = `已刪除第 ${i + 1} 筆整列`;
    }
  } else {
    if (!item || item.key !== op.key || op.stamp !== dataStamp()) return null;
    const name = item.column;
    if (op.action === "flag") {
      const flagged = WORK.flags.has(item.token);
      if (flagged) WORK.flags.delete(item.token); else WORK.flags.add(item.token);
      text = `${flagged ? "已取消標示" : "已標示"}「${name ?? "整筆資料"}」的${reviewNames[item.issue]}，資料未變更`;
    } else if (["include","exclude","drop"].includes(op.action)) {
      const result = DataHealth.changeColumn(S.rows, S.vars, name, op.action);
      if (!result) return null;
      S.rows = result.rows; S.vars = result.vars;
      text = `${{ include:"已恢復分析", exclude:"暫不分析", drop:"只刪除了" }[op.action]}「${name}」欄，保留全部 ${S.rows.length} 列`;
    } else if (op.action === "fix" && item.fix) {
      const f = item.fix;
      S.vars = S.vars.map(v => ({ ...v })); S.rows = S.rows.map(r => ({ ...r }));
      const result = applyOp(f.kind === "type-cat" ? {t:"type", v:name, to:"cat"} : {t:"reverse", v:name, nn:name+"_反向", lo:f.lo, hi:f.hi});
      if (!result) return null;
      ({text, R, Py} = result);
    } else if (["mark","rows"].includes(op.action)) {
      const plan = DataHealth.plan(DataHealth.reviewAudit(WORK.audit), item.issue, op.columns, op.action === "rows" ? "delete" : "mark", op.match);
      if (!plan.indices.length || (op.action === "rows" && !DataHealth.safeToDelete(S.rows, plan.indices))) return null;
      S.rows = DataHealth.apply(S.rows, plan);
      text = op.action === "mark" ? `已將「${op.columns.join("、")}」的 ${plan.cells.length} 格設為缺失` : `因${reviewNames[item.issue]}刪除 ${plan.indices.length} 筆整列，保留 ${S.rows.length} 列`;
    } else return null;
    if (WORK.tab === "todo") {
      const next = [...list.slice(index + 1), ...list.slice(0, index)].find(x => !["exclude","drop"].includes(op.action) || x.column !== name);
      WORK.current = next?.key || "";
    }
  }
  if (op.t === "cell" && item?.column === op.col && item.indices.length === 1 && S.rows[item.indices[0]]?.__id === op.rid) {
    WORK.current = list[(index + 1) % list.length]?.key || "";
  }
  WORK.stack.push({ ...snapshot, text });
  if (WORK.stack.length > 10) WORK.stack.shift();
  const after = DataHealth.audit(S.rows, S.vars, S.missCodes);
  WORK.history.push({ at: new Date().toISOString(), text, before, after: { rows: S.rows.length, missing: after.missing }, columns: op.columns?.filter(Boolean) });
  $("#health-last-action").textContent = text + "。";
  return { text, R, Py };
}
function undoHealthOperation() {
  const old = WORK.stack.pop(); if (!old) return null;
  S.rows = old.rows; S.vars = old.vars; WORK.flags = new Set(old.flags); WORK.tab = old.tab; WORK.current = old.current;
  formState = old.form; WORK.restoreExplorer = old.explorer;
  const text = `已復原上一步，目前 ${S.rows.length} 列、${S.vars.length} 欄（上一步為「${old.text}」）`;
  WORK.history.push({ at:new Date().toISOString(), text });
  $("#health-last-action").textContent = text;
  return {text, R:"", Py:""};
}
function healthSvg(type = $("#health-chart-type").value) {
  const a = WORK.audit, ink = "#2e2945", muted = "#665e7c", purple = "#7451b2", amber = "#c18326", red = "#bd4566", green = "#368978";
  let body = "", height = 300;
  const text = (x, y, value, extra = "") => `<text x="${x}" y="${y}" fill="${ink}" font-family="sans-serif" font-size="14" ${extra}>${esc(value)}</text>`;
  if (type === "bar") {
    const cols = [...a.columns].sort((x, y) => y.missing - x.missing).slice(0, 12); height = 64 + cols.length * 29;
    body = text(18, 24, "各欄缺失比例（%）");
    for (let i = 0; i < cols.length; i++) {
      const c = cols[i], y = 48 + 29 * i, rate = a.totalRows ? c.missing * 100 / a.totalRows : 0;
      body += text(18, y + 13, c.name.length > 13 ? c.name.slice(0, 12) + "…" : c.name) + `<rect x="180" y="${y}" width="280" height="16" rx="4" fill="#eeeaf6"/><rect x="180" y="${y}" width="${2.8 * rate}" height="16" rx="4" fill="${purple}"><title>${esc(c.name)}：${c.missing} 格，${healthPercent(rate)}</title></rect>` + text(475, y + 13, healthPercent(rate));
    }
  } else if (type === "donut") {
    const invalidOnly = a.totalRows - a.completeRows - a.issues.missing.rows.length;
    const data = [[a.completeRows, green, "完整資料列"], [a.issues.missing.rows.length, amber, "有缺失的列"], [invalidOnly, red, "僅有格式錯誤"]];
    body = text(18, 26, "資料列完整度（列）"); let offset = 0;
    body += `<circle cx="160" cy="154" r="77" fill="none" stroke="#eeeaf6" stroke-width="24"/>`;
    data.forEach(([n, color, label], i) => { const part = a.totalRows ? n * 100 / a.totalRows : 0;
      body += `<circle cx="160" cy="154" r="77" pathLength="100" fill="none" stroke="${color}" stroke-width="24" stroke-dasharray="${part} ${100 - part}" stroke-dashoffset="${-offset}" transform="rotate(-90 160 154)"><title>${label}：${n} 列</title></circle><rect x="295" y="${100 + 48 * i}" width="12" height="12" rx="3" fill="${color}"/>` + text(320, 112 + 48 * i, `${label}：${n}`); offset += part;
    });
    body += text(160, 153, a.totalRows, 'text-anchor="middle" font-size="28"') + text(160, 179, "總資料列", 'text-anchor="middle"');
  } else {
    const vars = S.vars.slice(0, 12), rows = S.rows.slice(0, 30); height = 115 + rows.length * 11;
    body = text(18, 23, "問題位置（原始列號 × 欄位）");
    vars.forEach((v, i) => { body += text(68 + i * 36, 78, v.name.slice(0, 5), `transform="rotate(-38 ${68 + i * 36} 78)"`); });
    rows.forEach((r, j) => { if (j % 5 === 0) body += text(18, 100 + j * 11, j + 1); vars.forEach((v, i) => {
      const k = DataHealth.kind(r[v.name], v.type, S.missCodes), color = k === "missing" ? amber : k === "invalid" ? red : "#ddd5ef";
      body += `<rect x="${65 + i * 36}" y="${90 + j * 11}" width="31" height="8" rx="1" fill="${color}"><title>第 ${j + 1} 列 ${esc(v.name)}：${k === "missing" ? "缺失" : k === "invalid" ? "格式錯誤" : "有效值"}</title></rect>`;
    }); });
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 580 ${height}" role="img" aria-label="${esc($("#health-chart-type").selectedOptions[0].textContent)}"><rect width="580" height="${height}" rx="12" fill="#fff"/>${body}</svg>`;
}
function renderHealthChart() {
  $("#health-chart").innerHTML = healthSvg();
  const type = $("#health-chart-type").value;
  $("#health-chart-note").textContent = type === "bar" ? "顯示缺失最多的前 12 欄；數量與比例可在上方欄位表查看。" : type === "donut" ? "有缺失且有格式錯誤的同一列，歸入「有缺失的列」，三類互不重複。" : "顯示前 30 列、前 12 欄。紫灰：有效值；橘色：缺失；粉紅：格式錯誤。完整位置請使用下方資料表篩選。";
}
function healthReportBody(withChart = true) {
  const recorded = new Set(WORK.history.map(h => h.text));
  const a = WORK.audit, baseline = WORK.baseline || { rows: a.totalRows, missing: a.missing };
  return `<h1>BioNova 資料健檢報告</h1><p>資料來源：${esc(S.source)}｜產生時間：${esc(new Date().toLocaleString("zh-TW"))}</p><h2>資料概況</h2><p>初次載入 ${baseline.rows} 列；目前 ${a.totalRows} 列、${S.vars.length} 欄，共 ${a.totalCells} 格。目前缺失 ${a.missing} 格（${healthPercent(a.missingRate)}），數值格式錯誤 ${a.invalid} 格；有缺失 ${a.issues.missing.rows.length} 列，所有欄位皆有效 ${a.completeRows} 列。</p><p>預設缺失：空白、NA、N/A、NaN、NULL、句點。自訂缺失代碼：${esc([...S.missCodes].join("、") || "無")}。缺失比例以全部資料格計算；各欄比例以目前總列數計算。</p>${withChart ? `<h2>${esc($("#health-chart-type").selectedOptions[0].textContent)}</h2>${healthSvg()}<p>${esc($("#health-chart-note").textContent)}</p>` : ""}<h2>各欄位健檢</h2><table><thead><tr><th>變數</th><th>有效</th><th>缺失</th><th>缺失比例</th><th>格式錯誤</th></tr></thead><tbody>${a.columns.map(v => `<tr><td>${esc(v.name)}</td><td>${v.valid}</td><td>${v.missing}</td><td>${a.totalRows ? healthPercent(v.missing * 100 / a.totalRows) : "—"}</td><td>${v.invalid}</td></tr>`).join("")}</tbody></table><h2>逐項檢查進度</h2><p>暫不分析的欄位：${esc(S.vars.filter(v=>v.excluded).map(v=>v.name).join("、") || "無")}。以上統計含所有保留的欄位。</p>${["todo","flagged"].map(k => `<h3>${k === "todo" ? "待處理" : "已標示"}（${WORK.lists[k].length}）</h3><ul>${WORK.lists[k].map(x=>`<li>${esc(x.column ?? "整筆資料")} · ${reviewNames[x.issue]} · ${x.indices.length} 列</li>`).join("")}</ul>`).join("")}<h2>全表提醒</h2><p>疑似缺失代碼 ${a.issues.sentinel.cells.length} 格；IQR 極端值 ${a.issues.outlier.cells.length} 格；重複資料列 ${a.issues.duplicate.rows.length} 列（保留第一次出現的列）。這些標記不代表資料一定錯誤。</p><h2>清理紀錄</h2>${WORK.history.length ? `<ol>${WORK.history.map(h => `<li>${esc(new Date(h.at).toLocaleString("zh-TW"))}：${esc(h.text)}${h.before ? `（處理前 ${h.before.rows} 列 / ${h.before.missing} 格缺失，處理後 ${h.after.rows} 列 / ${h.after.missing} 格缺失）` : ""}${h.columns?.length ? `；檢查欄位：${esc(h.columns.join("、"))}` : ""}</li>`).join("")}</ol>` : "<p>尚未進行清理。</p>"}<h2>其他資料操作</h2><ol>${S.log.filter(l => l.kind === "資料" && !recorded.has(l.text)).map(l => `<li>${esc(l.t)}：${esc(l.text)}</li>`).join("")}</ol><p>刪欄保留所有資料列，刪列會影響分析樣本與代表性。本報告描述資料品質，未推論缺失機制。</p>`;
}
const HEALTH_REPORT_CSS = "body{font-family:Arial,'Noto Sans TC',sans-serif;color:#29263e;background:white;max-width:900px;margin:32px auto;padding:0 24px;line-height:1.8}h1{font-size:26px}h2{font-size:20px;margin-top:28px}table{border-collapse:collapse;width:100%;font-size:14px}td,th{border-bottom:1px solid #d5d0df;padding:8px;text-align:left}svg{max-width:620px;width:100%;height:auto}button{display:none}p,li{overflow-wrap:anywhere}@media print{body{margin:0}h2{break-after:avoid}tr,svg{break-inside:avoid}}";
function healthReportDocument() { return `<!doctype html><html lang="zh-Hant"><head><meta charset="utf-8"><title>BioNova 資料健檢報告</title><style>${HEALTH_REPORT_CSS}</style></head><body>${healthReportBody()}</body></html>`; }
function openHealthReport() { $("#health-report-content").innerHTML = healthReportBody(); $("#health-report-dialog").showModal(); }

/* A selectable data chart uses the same statistical plotting functions as results. */
function renderExplorerFields() {
  for (const id of ["explore-x", "explore-y", "explore-group"]) {
    const el = $("#" + id), old = el.value;
    const type = $("#explore-type").value;
    const vars = id === "explore-group" || (id === "explore-x" && type === "bar") ? analysisVars().filter(v => v.type === "cat").sort((a, b) => levels(a.name).length - levels(b.name).length) : analysisVars().filter(v => v.type === "num");
    el.innerHTML = (id === "explore-group" ? '<option value="">不分組</option>' : "") + vars.map(v => `<option value="${esc(v.name)}">${esc(v.name)}</option>`).join("");
    if (vars.some(v => v.name === old)) el.value = old;
  }
  $("#explore-y-wrap").hidden = $("#explore-type").value !== "scatter";
  $("#explore-group-wrap").hidden = $("#explore-type").value !== "box";
  renderExplorerChart();
}
function restoreExplorer(settings) {
  if (!Object.hasOwn(chartNames,settings.type)) return;
  $("#explore-type").value = settings.type;
  renderExplorerFields();
  for (const k of ["x","y","group"]) {
    const el=$("#explore-"+k);
    if ([...el.options].some(o=>o.value===settings[k])) el.value=settings[k];
  }
  renderExplorerChart();
}
function explorerSettings() { return Object.fromEntries(["type", "x", "y", "group"].map(k => [k, $("#explore-" + k).value])); }
const chartNames = {hist:"直方圖", box:"箱形圖", qq:"Q–Q 圖", scatter:"散佈圖", bar:"次數長條圖"};
// Store only field selections and formatting. Never import executable chart markup for this list.
function chartSelection(x) {
  if (!x || typeof x.type !== "string" || !Object.hasOwn(chartNames,x.type) || typeof x.x !== "string" || !x.x) return null;
  const {type} = x;
  return {type, x:x.x, y:type==="scatter" && typeof x.y==="string" ? x.y : "", group:type==="box" && typeof x.group==="string" ? x.group : ""};
}
function chartKey(x) { return JSON.stringify(chartSelection(x)); }
function chartTitle(s) {
  return chartNames[s.type]+" · "+s.x+(s.y?" × "+s.y:"")+(s.group?"（依 "+s.group+" 分組）":"");
}
function cleanChartState(state) {
  const figures=[], keys=new Set(), formats=[];
  for (const item of Array.isArray(state.figures)?state.figures:[]) {
    const s=chartSelection(item), key=chartKey(s);
    if (!s || keys.has(key)) continue;
    figures.push({...s, caption:typeof item.caption==="string"?item.caption.slice(0,300):""});
    keys.add(key);
  }
  for (const item of Array.isArray(state.figureFormats)?state.figureFormats:[]) {
    const s=chartSelection(item);
    if (!s || !item.options || typeof item.options!=="object") continue;
    formats.push({...s, categories:typeof item.categories==="string"?item.categories:"",options:Publication.options(item.options)});
  }
  return {figures,figureFormats:formats,includeCurrent:state.includeCurrent!==false};
}
function resetFigures(s={}) {
  Object.assign(WORK,cleanChartState(s));
  WORK.figureError="";
}
function explorerFields(s) {
  const check=(name,type)=>{
    if (!analysisVars().some(v=>v.name===name && v.type===type)) throw Error("「"+(name || "未選擇")+"」已刪除、暫不分析或型態不符。");
  };
  check(s.x,s.type==="bar"?"cat":"num");
  if(s.type==="scatter") check(s.y,"num");
  if(s.group) check(s.group,"cat");
  return [s.x,s.y,s.group].filter(Boolean);
}
function selectedFormat(s) { return WORK.figureFormats.find(f=>chartKey(f)===chartKey(s)); }
function explorerPaper() {
  const s=chartSelection(explorerSettings()), f=selectedFormat(s);
  return f && f.categories===WORK.categories ? f.options : undefined;
}
function setExplorerPaper(options) {
  const s=chartSelection(explorerSettings());
  if (!s) return;
  WORK.figureFormats=WORK.figureFormats.filter(f=>chartKey(f)!==chartKey(s));
  WORK.figureFormats.push({...s,categories:WORK.categories,options});
  renderFigureList();
}
function makeExplorer(s) {
  if(!s) throw Error("目前沒有適用的欄位，請在資料健檢確認欄位型態與分析範圍。");
  const {type,x,y,group}=s, rows=cases(explorerFields(s));
  const values=rows.map(r=>+r[x]);
  let svg, categories="", note="有效資料 "+rows.length+" 筆，排除缺失或格式錯誤 "+(S.rows.length-rows.length)+" 筆。";
  if (type==="bar") {
    const lv=levels(x,rows);
    if (!rows.length || lv.length>30) throw Error("次數長條圖需要有效資料，且類別不超過 30 個。");
    categories=JSON.stringify(lv);
    svg=svgBars(lv,lv.map(l=>rows.filter(r=>r[x]===l).length),x);
  } else {
    if (rows.length<3) throw Error("此圖表需要至少 3 筆完整有效資料。");
    if(type==="hist") svg=svgHist(values,x);
    if(type==="qq") svg=svgQQ(values,x);
    if(type==="scatter") svg=svgScatter(values,rows.map(r=>+r[y]),x,y,{fit:false});
    if(type==="box") {
      const lv=group?levels(group,rows):[x];
      if(lv.length>15) throw Error("箱形圖分組以 15 組為限，請選擇其他類別欄位。");
      categories=JSON.stringify(lv);
      svg=svgGroups(lv.map(l=>rows.filter(r=>!group||r[group]===l).map(r=>+r[x])),lv,x,group);
    }
  }
  const f=selectedFormat(s), changed=f && f.categories!==categories;
  return {svg,note,categories,changed,options:changed?null:f?.options};
}
function renderExplorerChart() {
  WORK.figureError=""; WORK.categories="";
  const node=$("#explore-chart");
  try {
    const s=chartSelection(explorerSettings()), item=makeExplorer(s);
    WORK.categories=item.categories;
    node.innerHTML=fig(item.svg,esc(item.note));
    if (item.options) Publication.apply(node.querySelector("svg"),item.options);
    if (item.changed) node.insertAdjacentHTML("beforeend",'<p class="err">類別已變動，已暫停套用舊標籤。請開啟「論文圖匯出」核對後重新套用。</p>');
  } catch(e) { WORK.figureError=e.message;node.innerHTML='<p class="hint">'+esc(e.message)+'</p>'; }
  renderFigureList();
}
function renderFigureList() {
  const items=WORK.figures, current=chartKey(explorerSettings()), active=items.findIndex(f=>chartKey(f)===current);
  $("#figure-pin").disabled=!!WORK.figureError || active>=0;
  $("#figure-pin").textContent=active>=0?"已加入圖 "+(active+1):"＋ 加入報告";
  $("#figure-count").textContent=items.length;
  $("#include-current").checked=WORK.includeCurrent;
  $("#include-current-wrap").hidden=!!items.length;
  $("#figure-hint").textContent=items.length?"以下圖表會依序放進報告，並隨目前資料重繪。點「編輯」可調整論文圖設定。":"切換欄位後可再加入其他圖表。儲存專案會保留清單和每張圖的設定。";
  $("#figure-list").innerHTML=items.map((s,i)=>{
    let warning="";
    try { explorerFields(s); } catch(e) {warning=e.message;}
    const n=i+1;
    const button=(op,label,disabled=false)=>'<button class="btn quiet sm" type="button" aria-label="圖 '+n+' '+label+'" data-figure-op="'+op+'" '+(disabled?"disabled":"")+'>'+label+'</button>';
    return '<li data-figure-no="'+i+'" '+(i===active?'aria-current="true"':'')+'><div class="figure-title"><b>圖 '+n+'</b><span>'+esc(chartTitle(s))+'</span></div><div class="row">'+button("edit","編輯",!!warning)+button("up","上移",!i)+button("down","下移",n===items.length)+button("remove","移除")+'</div><input aria-label="圖 '+n+' 圖說" maxlength="300" placeholder="補充圖說（選填）" value="'+esc(s.caption)+'">'+(warning?'<span class="err">'+esc(warning)+' 請恢復欄位或移除此圖。</span>':"")+'</li>';
  }).join("");
}
function initFigures() {
  $("#figure-pin").onclick=()=>{
    const s=chartSelection(explorerSettings());
    if(!s || WORK.figureError || WORK.figures.some(f=>chartKey(f)===chartKey(s))) return;
    WORK.figures.push({...s,caption:""});renderFigureList();markWorkspaceDirty();
    toast("已加入圖 "+WORK.figures.length+"，可切換欄位繼續選圖。");
  };
  $("#include-current").onchange=e=>{WORK.includeCurrent=e.target.checked; markWorkspaceDirty();};
  $("#figure-list").oninput=e=>{
    const row=e.target.closest("li");
    if(row && e.target.matches("input")) {WORK.figures[+row.dataset.figureNo].caption=e.target.value;markWorkspaceDirty();}
  };
  $("#figure-list").onclick=e=>{
    const b=e.target.closest("button[data-figure-op]"); if(!b) return;
    const i=+b.closest("li").dataset.figureNo, a=WORK.figures, op=b.dataset.figureOp;
    if(op==="edit") {
      restoreExplorer(a[i]);
      const svg=$("#explore-chart svg");
      if(svg) Publication.open(svg,null,0,"BioNova_圖"+(i+1));
      else toast(WORK.figureError);
    } else {
      if(op==="remove") { a.splice(i,1); if(!a.length) WORK.includeCurrent=false; }
      else { const j=i+(op==="up"?-1:1); if(a[j]) [a[i],a[j]]=[a[j],a[i]]; }
      renderFigureList();
    }
    markWorkspaceDirty();
  };
}
function explorerReportFragment() {
  const items=WORK.figures.length?WORK.figures:WORK.includeCurrent && $("#explore-chart svg")?[chartSelection(explorerSettings())]:[];
  if(!items.length) return "";
  return "<h2>自選分析圖表</h2>"+items.map((s,i)=>{
    try {
      const item=makeExplorer(s);
      if(item.changed) throw Error("分組類別已變動，請編輯此圖並重新套用標籤。");
      const holder=document.createElement("div");holder.innerHTML=item.svg;
      let svg=holder.querySelector("svg");
      if(item.options) svg=Publication.apply(svg,item.options);
      return '<figure>'+exportSVG(svg)+'<figcaption><b>圖 '+(i+1)+'　'+esc(chartTitle(s))+'</b><br>'+esc(item.note)+(s.caption?" "+esc(s.caption):"")+'</figcaption></figure>';
    } catch(e) {throw Error("報告圖 "+(i+1)+" · "+e.message);}
  }).join("");
}

/* IndexedDB stores full workspaces, including historical numerical results. */
let workspaceDB;
function openWorkspaceDB() {
  if (!workspaceDB) workspaceDB = new Promise((resolve, reject) => {
    const req = indexedDB.open("bionova-workspaces", 1);
    req.onupgradeneeded = () => req.result.createObjectStore("workspaces", { keyPath: "id" });
    req.onsuccess = () => resolve(req.result); req.onerror = () => reject(req.error || new Error("無法開啟本機儲存空間"));
    req.onblocked = () => reject(new Error("請關閉此網站的其他分頁，再重新整理。"));
  });
  return workspaceDB;
}
async function workspaceStore(mode, operation) {
  const db = await openWorkspaceDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction("workspaces", mode), req = operation(tx.objectStore("workspaces"));
    tx.oncomplete = () => resolve(req.result); tx.onerror = () => reject(tx.error || req.error); tx.onabort = () => reject(tx.error || new Error("儲存未完成"));
  });
}
function workspaceError(error) {
  const e = $("#workspace-error"); e.hidden = false; e.textContent = `無法完成本機儲存：${error?.message || error}。可先匯出目前工作備份，避免遺失進度。`;
}
async function renderWorkspaceLibrary() {
  try {
    WORK.records = await workspaceStore("readonly", store => store.getAll()); $("#workspace-error").hidden = true;
    const q = $("#workspace-search").value.trim().toLocaleLowerCase();
    const records = WORK.records.filter(p => (p.name + " " + p.state.source).toLocaleLowerCase().includes(q)).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    $("#workspace-status").textContent = `已保存 ${WORK.records.length} 個分析專案${WORK.activeId ? ` · 目前：${WORK.activeName}` : ""}`;
    $("#workspace-library").innerHTML = records.length ? records.map(p => `<article class="panel stack workspace-card"><div class="view-kicker">SAVED ANALYSIS</div><h2>${esc(p.name)}</h2><p class="hint">${esc(p.state.source)}</p><div class="workspace-card-meta"><span>${p.state.rows.length.toLocaleString()} 列資料</span><span>${p.state.results.length} 個分析</span><span>${p.state.report?.blocks?.length || 0} 個報告區塊</span></div><p class="hint">更新於 ${esc(new Date(p.updatedAt).toLocaleString("zh-TW"))}</p><div class="row"><button class="btn sm" data-workspace-open="${esc(p.id)}" type="button">繼續分析</button><button class="btn ghost sm" data-workspace-export="${esc(p.id)}" type="button">備份</button><button class="btn quiet sm" data-workspace-delete="${esc(p.id)}" type="button">刪除</button></div></article>`).join("") : `<div class="panel stack empty-state"><h2>${q ? "找不到符合的專案" : "為你的研究留一個位置"}</h2><p class="muted">${q ? "試試其他名稱或資料來源。" : "點選「儲存目前工作」，下次就能從同一份資料與報告繼續。"}</p></div>`;
  } catch (e) { workspaceError(e); }
}
function captureWorkspace(name, id = uid()) {
  formState.p = readForm();
  return cloneWork({ format: "bionova-workspace", version: 1, id, name, updatedAt: new Date().toISOString(), state: { source: S.source, rows: S.rows, vars: S.vars, missCodes: [...S.missCodes], log: S.log, results: S.results, seq: S.seq, teach: S.teach, formState, chart: CHART, baseline: WORK.baseline, history: WORK.history, flags: [...WORK.flags], reviewKey: WORK.current, reviewTab: WORK.tab, explorer: explorerSettings(), figures: WORK.figures, figureFormats: WORK.figureFormats, includeCurrent: WORK.includeCurrent, healthChart: $("#health-chart-type").value, report: curProj() } });
}
function openWorkspaceSave() {
  $("#workspace-name").value = WORK.activeName || S.source || `分析專案_${today()}`;
  $("#workspace-as-copy").checked = false; $("#workspace-as-copy").disabled = !WORK.activeId;
  $("#workspace-save-error").hidden = true; $("#workspace-save-dialog").showModal(); $("#workspace-name").focus();
}
async function saveWorkspaceNamed(name, copy = false) {
  const snapshot = captureWorkspace(name, !copy && WORK.activeId ? WORK.activeId : uid());
  await workspaceStore("readwrite", store => store.put(snapshot));
  WORK.activeId = snapshot.id; WORK.activeName = name; WORK.dirty = false;
  await renderWorkspaceLibrary(); return snapshot;
}
function safeReportHTML(html) {
  const doc = new DOMParser().parseFromString(String(html || ""), "text/html");
  const tags = new Set("b strong i em p br span div table thead tbody tfoot tr th td caption colgroup col ol ul li figure figcaption details summary code pre button svg g path line polyline polygon rect circle ellipse text tspan defs lineargradient radialgradient stop title clippath".split(" "));
  const attrs = new Set("class id colspan rowspan scope role aria-label viewbox xmlns width height x y x1 x2 y1 y2 cx cy r rx ry d points fill fill-opacity stroke stroke-width stroke-dasharray stroke-dashoffset stroke-opacity opacity transform text-anchor dominant-baseline font-family font-size font-weight font-style offset stop-color stop-opacity clip-path pathlength type data-figdl".split(" "));
  for (const node of [...doc.body.querySelectorAll("*")]) {
    if (!tags.has(node.localName.toLowerCase())) { node.remove(); continue; }
    node.removeAttribute("id");
    for (const attr of [...node.attributes]) if (!attrs.has(attr.name.toLowerCase()) || /(?:javascript:|data:|https?:|\/\/)/i.test(attr.value) && attr.name !== "xmlns" || /url\((?!#[\w-]+\))/.test(attr.value)) node.removeAttribute(attr.name);
  }
  return doc.body.innerHTML;
}
function validateWorkspace(input) {
  if (!input || input.format !== "bionova-workspace" || input.version !== 1 || typeof input.name !== "string" || !input.name.trim() || !input.state) throw new Error("這不是可繼續編輯的 BioNova 分析專案備份（version 1）。");
  const p = cloneWork(input), s = p.state;
  if (!Array.isArray(s.rows) || !Array.isArray(s.vars) || !s.vars.length || !Array.isArray(s.results) || !Array.isArray(s.missCodes) || !Array.isArray(s.log)) throw new Error("專案缺少資料或分析設定。");
  const names = s.vars.map(v => v.name);
  if (names.some(n => typeof n !== "string" || ["__id", "__proto__", "constructor", "prototype"].includes(n)) || new Set(names).size !== names.length || s.vars.some(v => !["num", "cat"].includes(v.type))) throw new Error("專案的欄位定義不正確。");
  const ids = new Set();
  s.rows = s.rows.map((r, i) => { if (!r || typeof r !== "object" || Array.isArray(r)) throw new Error("專案資料列格式不正確。"); const id = typeof r.__id === "string" && !ids.has(r.__id) ? r.__id : `restored-${i}`; ids.add(id); return Object.fromEntries([["__id", id], ...names.map(n => [n, r[n] == null ? "" : String(r[n])])]); });
  s.vars = s.vars.map(v => ({ name: v.name, type: v.type, ...(v.groups ? Grouping.safeGroups(v.groups) : {}), ...(v.excluded === true ? {excluded:true} : {}) }));
  s.flags = Array.isArray(s.flags) ? s.flags.filter(x => typeof x === "string") : [];
  s.reviewKey = typeof s.reviewKey === "string" ? s.reviewKey : ""; s.missCodes = s.missCodes.map(String); s.source = String(s.source || p.name);
  if (!s.formState || !Object.hasOwn(METHODS, s.formState.method) || !s.formState.p || typeof s.formState.p !== "object") throw new Error("專案的分析方法設定不正確。");
  s.results.forEach((r, i) => {
    if (!r || !Object.hasOwn(METHODS, r.method) || !r.params || !["charts", "tables", "checks", "vars"].every(k => Array.isArray(r[k])) || typeof r.n !== "number" || !r.code) throw new Error("專案的分析結果格式不正確。");
    r.id = i + 1; r.title = String(r.title || METHODS[r.method].name); r.time = String(r.time || "已儲存");
    if (Array.isArray(r.paper)) r.paper = r.paper.slice(0,r.charts.length).map(o=>o && typeof o === "object" ? Publication.options(o) : null); else delete r.paper;
    for (const k of ["headline", "apa", "plan"]) if (r[k] != null) r[k] = safeReportHTML(r[k]);
    for (const k of ["charts", "tables"]) r[k] = r[k].map(safeReportHTML);
    r.checks = r.checks.map(c => ({ s: ["ok", "warn", "bad", "info"].includes(c.s) ? c.s : "info", name: safeReportHTML(c.name), text: safeReportHTML(c.text) }));
    r.fixes = []; r.code = Object.fromEntries(Object.entries(r.code).map(([k, v]) => [k, String(v)]));
  });
  s.log = s.log.map(l => ({ t: String(l.t || ""), kind: String(l.kind || "資料"), text: String(l.text || ""), R: String(l.R || ""), Py: String(l.Py || "") }));
  const count = n => Number.isSafeInteger(n) && n >= 0 ? n : 0;
  const counts = x => ({ rows: count(x?.rows), missing: count(x?.missing) });
  s.baseline = s.baseline ? counts(s.baseline) : { rows: s.rows.length, missing: DataHealth.audit(s.rows, s.vars, new Set(s.missCodes)).missing };
  s.history = Array.isArray(s.history) ? s.history.filter(h => h && typeof h.text === "string" && typeof h.at === "string").map(h => ({ at: h.at, text: h.text, ...(h.before ? { before: counts(h.before), after: counts(h.after) } : {}), ...(Array.isArray(h.columns) ? { columns: h.columns.map(String) } : {}) })) : [];
  Object.assign(s,cleanChartState(s));
  if (s.report) {
    if (!Array.isArray(s.report.blocks)) throw new Error("報告草稿格式不正確。");
    s.report = { name: String(s.report.name || p.name), author: String(s.report.author || "研究者"), updated: new Date().toISOString().slice(0, 10), source: s.source, csv: String(s.report.csv || ""), blocks: s.report.blocks.map(b => ({ kind: b.kind === "result" ? "result" : "note", title: String(b.title || ""), note: String(b.note || ""), headline: String(b.headline || ""), apa: safeReportHTML(b.apa), tablesHtml: safeReportHTML(b.tablesHtml), svgs: Array.isArray(b.svgs) ? b.svgs.map(safeReportHTML) : [] })) };
  }
  p.name = p.name.slice(0, 100); p.id = String(p.id || uid()); p.updatedAt = new Date(p.updatedAt || Date.now()).toISOString();
  return p;
}
function restoreWorkspace(record) {
  const p = validateWorkspace(record), s = p.state;
  S.rows = s.rows; S.vars = s.vars; S.missCodes = new Set(s.missCodes); S.source = s.source; S.log = s.log; S.results = s.results; S.seq = Math.max(0, ...s.results.map(r => r.id)); S.teach = s.teach !== false; S.previewLimit = 100;
  formState = s.formState; WORK.activeId = p.id; WORK.activeName = p.name; WORK.dirty = false; WORK.pending = null; WORK.history = s.history; WORK.baseline = s.baseline || { rows: S.rows.length, missing: 0 };
  $("#preview-filter").value = "all"; $("#preview-column").value = ""; resetReview(s); $("#teach-mode").checked = S.teach;
  if (["bar", "donut", "matrix"].includes(s.healthChart)) $("#health-chart-type").value = s.healthChart;
  if (s.chart) { if (s.chart.paper) CHART.paper=Publication.options(s.chart.paper); for (const k of ["style", "fontOv", "bg"]) if (typeof s.chart[k] === "string") CHART[k] = s.chart[k]; for (const k of ["size", "scale"]) if (Number.isFinite(s.chart[k]) && s.chart[k] > 0 && s.chart[k] <= 5) CHART[k] = s.chart[k]; if (Array.isArray(s.chart.custom)) CHART.custom = s.chart.custom.map(cleanStyle).filter(Boolean).slice(0, 30); applyChart(); }
  if (s.report) { s.report.id = "workspace-" + p.id; PROJS = PROJS.filter(r => r.id !== s.report.id); PROJS.unshift(s.report); CUR_PID = s.report.id; saveProjs(); } else { CUR_PID = null; saveProjs(); }
  resetFigures(s);
  refreshAll();
  if (s.explorer) restoreExplorer(s.explorer);
  $("#data-import").open = false;
  $("#health-last-action").textContent = "已還原專案的資料、清理紀錄與結果。接著修改後，請再次儲存專案。";
  renderProjects(); location.hash = "analyze"; toast(`已開啟「${p.name}」，可繼續分析`);
}
function backupWorkspace(p) { saveFile(`${p.name.replace(/[\\/:*?"<>|]/g, "_")}.bionova.json`, JSON.stringify(p, null, 2), "application/json"); }

function initDataWorkspace() {
  initFigures();
  WORK.ready = true; renderExplorerFields(); renderWorkspaceLibrary();
  bindReview();
  $(".header-import").addEventListener("click", () => {
    $("#data-import").open = true;
    if (location.hash === "#data") $("#data-import").scrollIntoView({block:"start"});
  });
  for (const id of ["preview-filter", "preview-column"]) $("#" + id).addEventListener("change", () => { S.previewLimit = 100; refreshData(); });
  $("#health-chart-type").addEventListener("change", () => { renderHealthChart(); markWorkspaceDirty(); });
  $("#health-chart-save").addEventListener("click", () => saveFile(`BioNova_健檢圖表_${today()}.svg`, healthSvg(), "image/svg+xml"));
  $("#health-report").addEventListener("click", openHealthReport);
  $("#health-report-close").addEventListener("click", () => $("#health-report-dialog").close());
  $("#health-report-html").addEventListener("click", () => saveFile(`BioNova_資料健檢_${today()}.html`, healthReportDocument(), "text/html;charset=utf-8"));
  $("#health-report-word").addEventListener("click", () => saveFile(`BioNova_資料健檢_${today()}.doc`, "\uFEFF" + healthReportDocument(), "application/msword;charset=utf-8"));
  $("#health-report-pdf").addEventListener("click", () => { const frame = document.createElement("iframe"); frame.title = "健檢報告列印"; frame.style.cssText = "position:fixed;width:1px;height:1px;left:-10000px"; frame.srcdoc = healthReportDocument(); frame.onload = () => { frame.contentWindow.focus(); frame.contentWindow.print(); }; document.body.appendChild(frame); setTimeout(() => frame.remove(), 60000); });
  $("#explore-type").addEventListener("change", () => { renderExplorerFields(); markWorkspaceDirty(); });
  for (const id of ["explore-x", "explore-y", "explore-group"]) $("#" + id).addEventListener("change", () => { renderExplorerChart(); markWorkspaceDirty(); });
  $("#workspace-search").addEventListener("input", renderWorkspaceLibrary);
  $("#workspace-backup").addEventListener("click", () => backupWorkspace(captureWorkspace(WORK.activeName || S.source || "分析專案")));
  $("#workspace-save-cancel").addEventListener("click", () => { $("#workspace-save-dialog").close(); WORK.afterSave = null; });
  $("#workspace-save-form").addEventListener("submit", async e => {
    e.preventDefault(); const name = $("#workspace-name").value.trim(); if (!name) return;
    const b = $("#workspace-save-submit"); b.disabled = true;
    try { await saveWorkspaceNamed(name, $("#workspace-as-copy").checked); $("#workspace-save-dialog").close(); toast("已儲存完整分析專案"); const next = WORK.afterSave; WORK.afterSave = null; if (next) { $("#workspace-open-dialog").close(); restoreWorkspace(next); } }
    catch (err) { $("#workspace-save-error").hidden = false; $("#workspace-save-error").textContent = `儲存失敗：${err.message}。可匯出工作備份保存進度。`; }
    finally { b.disabled = false; }
  });
  $("#workspace-save-dialog").addEventListener("cancel", () => { WORK.afterSave = null; });
  $("#workspace-open-cancel").addEventListener("click", () => { WORK.opening = null; $("#workspace-open-dialog").close(); });
  $("#workspace-open-go").addEventListener("click", () => { try { restoreWorkspace(WORK.opening); $("#workspace-open-dialog").close(); } catch (e) { workspaceError(e); $("#workspace-open-dialog").close(); } });
  $("#workspace-open-save").addEventListener("click", () => { WORK.afterSave = WORK.opening; openWorkspaceSave(); });
  $("#workspace-import").addEventListener("change", async e => {
    const f = e.target.files[0]; e.target.value = ""; if (!f) return;
    try { if (f.size > 50 * 1024 * 1024) throw new Error("專案檔超過 50 MB 匯入上限。"); const p = validateWorkspace(JSON.parse(await f.text())); p.id = uid(); p.updatedAt = new Date().toISOString(); await workspaceStore("readwrite", store => store.put(p)); await renderWorkspaceLibrary(); toast("備份已匯入，點選「繼續分析」開啟"); } catch (err) { workspaceError(err); }
  });
  document.addEventListener("click", async e => {
    const b = e.target.closest("button"); if (!b) return;
    if (b.hasAttribute("data-save-workspace")) openWorkspaceSave();
    if (b.dataset.healthColumn != null) {
      const v = S.vars[+b.dataset.healthColumn];
      WORK.tab = v.excluded ? "excluded" : "columns";
      WORK.current = WORK.lists[WORK.tab].find(x=>x.column === v.name).key;
      renderReview(); $("#review-hub").scrollIntoView({block:"start"});
    }
    if (b.dataset.workspaceOpen) { WORK.opening = WORK.records.find(p => p.id === b.dataset.workspaceOpen); $("#workspace-open-text").textContent = `即將開啟「${WORK.opening.name}」：${WORK.opening.state.rows.length} 列、${WORK.opening.state.results.length} 個分析。`; $("#workspace-open-dialog").showModal(); }
    if (b.dataset.workspaceExport) { const p = WORK.records.find(p => p.id === b.dataset.workspaceExport); if (p) backupWorkspace(p); }
    if (b.dataset.workspaceDelete) {
      if (b.dataset.armed !== "yes") { b.dataset.armed = "yes"; b.textContent = "確認刪除"; setTimeout(() => { if (b.isConnected) { b.dataset.armed = ""; b.textContent = "刪除"; } }, 4000); return; }
      try { await workspaceStore("readwrite", store => store.delete(b.dataset.workspaceDelete)); if (WORK.activeId === b.dataset.workspaceDelete) { WORK.activeId = null; WORK.activeName = ""; } await renderWorkspaceLibrary(); toast("已刪除儲存的專案，目前工作區仍保留"); } catch (err) { workspaceError(err); }
    }
    if (b.dataset.refreshAnalysis) { const r = S.results.find(r => r.id === +b.dataset.refreshAnalysis); if (r) try { runAnalysis(r.method, r.params); } catch (err) { toast(err.message); } }
  });
  addEventListener("hashchange", () => { if (location.hash === "#projects") renderWorkspaceLibrary(); });
}
addEventListener("DOMContentLoaded", initDataWorkspace);
