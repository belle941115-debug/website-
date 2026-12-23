/* ==========================================================================
   BioNova Statistical Engine (Pure Browser Math, Commercial-Grade Parity)
   12 Method Families: Descriptive, Reliability (α/ω), CFA, Independent t,
   Paired t, One-way/Welch ANOVA + Kruskal-Wallis, RM-ANOVA + REML LMM,
   Type-III ANCOVA, Chi-Square + Fisher Exact, Pearson/Spearman Corr,
   Multiple Linear Regression, Binary Logistic Regression.
   ========================================================================== */
"use strict";

const VERSION = "2.0";
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const I = s => `<i>${s}</i>`;

/* ------------------------------------------------------------------ core math */
function lgamma(x) {
  const c = [
    0.99999999999980993, 676.5203681218851, -1259.1392167224028,
    771.32342877765313, -176.61502916214059, 12.507343278686905,
    -0.13857109526572012, 9.9843695780195716e-6, 1.5056327351493116e-7
  ];
  if (x < 0.5) return Math.log(Math.PI / Math.abs(Math.sin(Math.PI * x))) - lgamma(1 - x);
  x -= 1; let a = c[0]; const t = x + 7.5;
  for (let i = 1; i < 9; i++) a += c[i] / (x + i);
  return 0.5 * Math.log(2 * Math.PI) + (x + 0.5) * Math.log(t) - t + Math.log(a);
}

function betacf(x, a, b) {
  const FP = 1e-300, qab = a + b, qap = a + 1, qam = a - 1;
  let c = 1, d = 1 - qab * x / qap;
  if (Math.abs(d) < FP) d = FP;
  d = 1 / d; let h = d;
  for (let m = 1; m <= 400; m++) {
    const m2 = 2 * m;
    let aa = m * (b - m) * x / ((qam + m2) * (a + m2));
    d = 1 + aa * d; if (Math.abs(d) < FP) d = FP;
    c = 1 + aa / c; if (Math.abs(c) < FP) c = FP;
    d = 1 / d; h *= d * c;
    aa = -(a + m) * (qab + m) * x / ((a + m2) * (qap + m2));
    d = 1 + aa * d; if (Math.abs(d) < FP) d = FP;
    c = 1 + aa / c; if (Math.abs(c) < FP) c = FP;
    d = 1 / d; const del = d * c; h *= del;
    if (Math.abs(del - 1) < 3e-15) break;
  }
  return h;
}

function ibeta(x, a, b) {
  if (x <= 0) return 0;
  if (x >= 1) return 1;
  const bt = Math.exp(lgamma(a + b) - lgamma(a) - lgamma(b) + a * Math.log(x) + b * Math.log(1 - x));
  return x < (a + 1) / (a + b + 2) ? bt * betacf(x, a, b) / a : 1 - bt * betacf(1 - x, b, a) / b;
}

function gammp(a, x) {
  if (x <= 0) return 0;
  const lead = Math.exp(-x + a * Math.log(x) - lgamma(a));
  if (x < a + 1) {
    let ap = a, s = 1 / a, del = s;
    for (let n = 0; n < 1000; n++) { ap++; del *= x / ap; s += del; if (Math.abs(del) < Math.abs(s) * 1e-15) break; }
    return s * lead;
  }
  const FP = 1e-300; let b = x + 1 - a, c = 1 / FP, d = 1 / b, h = d;
  for (let i = 1; i < 1000; i++) {
    const an = -i * (i - a); b += 2;
    d = an * d + b; if (Math.abs(d) < FP) d = FP;
    c = b + an / c; if (Math.abs(c) < FP) c = FP;
    d = 1 / d; const del = d * c; h *= del;
    if (Math.abs(del - 1) < 1e-15) break;
  }
  return 1 - lead * h;
}

const pT2 = (t, df) => (!isFinite(t) ? 0 : ibeta(df / (df + t * t), df / 2, 0.5));
const tcdf = (t, df) => { const p = 0.5 * ibeta(df / (df + t * t), df / 2, 0.5); return t > 0 ? 1 - p : p; };
const pF = (f, d1, d2) => (!isFinite(f) ? 0 : f <= 0 ? 1 : ibeta(d2 / (d2 + d1 * f), d2 / 2, d1 / 2));
const pChi = (x, k) => (!isFinite(x) ? 0 : x <= 0 ? 1 : 1 - gammp(k / 2, x / 2));
const erf = x => (x >= 0 ? gammp(0.5, x * x) : -gammp(0.5, x * x));
const ncdf = z => 0.5 * (1 + erf(z / Math.SQRT2));

function qnorm(p) {
  const a = [-39.69683028665376, 220.9460984245205, -275.9285104469687, 138.357751867269, -30.66479806614716, 2.506628277459239],
    b = [-54.47609879822406, 161.5858368580409, -155.6989798598866, 66.80131188771972, -13.28068155288572],
    c = [-0.007784894002430293, -0.3223964580411365, -2.400758277161838, -2.549732539343734, 4.374664141464968, 2.938163982698783],
    d = [0.007784695709041462, 0.3224671290700398, 2.445134137142996, 3.754408661907416];
  const pl = 0.02425; let q, r;
  if (p < pl) { q = Math.sqrt(-2 * Math.log(p)); return (((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) / ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1); }
  if (p > 1 - pl) { q = Math.sqrt(-2 * Math.log(1 - p)); return -(((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) / ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1); }
  q = p - 0.5; r = q * q;
  return (((((a[0] * r + a[1]) * r + a[2]) * r + a[3]) * r + a[4]) * r + a[5]) * q / (((((b[0] * r + b[1]) * r + b[2]) * r + b[3]) * r + b[4]) * r + 1);
}

function qt(p, df) { let lo = -200, hi = 200; for (let i = 0; i < 90; i++) { const m = (lo + hi) / 2; if (tcdf(m, df) < p) lo = m; else hi = m; } return (lo + hi) / 2; }
function qF(p, d1, d2) { let lo = 0, hi = 1000; for (let i = 0; i < 100; i++) { const m = (lo + hi) / 2; if (1 - pF(m, d1, d2) < p) lo = m; else hi = m; } return (lo + hi) / 2; }
function nT(d, paired, a = 0.05, pw = 0.8) { d = Math.abs(d); if (!(d >= 0.05)) return null; let n = (paired ? 1 : 2) * ((qnorm(1 - a / 2) + qnorm(pw)) / d) ** 2; for (let i = 0; i < 25; i++) { const df = Math.max(1, paired ? n - 1 : 2 * n - 2); n = (paired ? 1 : 2) * ((qt(1 - a / 2, df) + qt(pw, df)) / d) ** 2; } return Math.max(2, Math.ceil(n)); }
function nR(r, a = 0.05, pw = 0.8) { r = Math.abs(r); if (!(r >= 0.05 && r < 1)) return null; return Math.ceil(((qnorm(1 - a / 2) + qnorm(pw)) / Math.atanh(r)) ** 2 + 3); }

const sum = a => a.reduce((s, x) => s + x, 0);
const mean = a => sum(a) / a.length;
const vari = a => { const m = mean(a); return sum(a.map(x => (x - m) ** 2)) / (a.length - 1); };
const sd = a => Math.sqrt(vari(a));
const sorted = a => [...a].sort((x, y) => x - y);
function quant(a, p) { const s = sorted(a); const h = (s.length - 1) * p; const lo = Math.floor(h); return s[lo] + (h - lo) * (s[Math.min(lo + 1, s.length - 1)] - s[lo]); }
function ranks(a) {
  const idx = a.map((v, i) => [v, i]).sort((x, y) => x[0] - y[0]); const r = new Array(a.length); let i = 0;
  while (i < idx.length) { let j = i; while (j + 1 < idx.length && idx[j + 1][0] === idx[i][0]) j++; const avg = (i + j) / 2 + 1; for (let k = i; k <= j; k++) r[idx[k][1]] = avg; i = j + 1; }
  return r;
}
function tieSum(a) { const c = {}; a.forEach(v => c[v] = (c[v] || 0) + 1); return sum(Object.values(c).map(t => t ** 3 - t)); }
function moments(a) { const m = mean(a); let m2 = 0, m3 = 0, m4 = 0; a.forEach(x => { const d = x - m; m2 += d * d; m3 += d ** 3; m4 += d ** 4; }); const n = a.length; return { m2: m2 / n, m3: m3 / n, m4: m4 / n }; }
function skewness(a) { const n = a.length; if (n < 3) return NaN; const { m2, m3 } = moments(a); if (!m2) return NaN; return m3 / m2 ** 1.5 * Math.sqrt(n * (n - 1)) / (n - 2); }
function kurtosis(a) { const n = a.length; if (n < 4) return NaN; const { m2, m4 } = moments(a); if (!m2) return NaN; const g2 = m4 / m2 ** 2 - 3; return ((n + 1) * g2 + 6) * (n - 1) / ((n - 2) * (n - 3)); }
function meanCI(a) { const n = a.length, m = mean(a); if (n < 2) return [NaN, NaN]; const h = qt(0.975, n - 1) * sd(a) / Math.sqrt(n); return [m - h, m + h]; }
function iqrOut(a) { if (a.length < 4) return []; const q1 = quant(a, 0.25), q3 = quant(a, 0.75), k = 1.5 * (q3 - q1); return a.map((v, i) => (v < q1 - k || v > q3 + k ? i : -1)).filter(i => i >= 0); }

function normTest(a) {
  const n = a.length;
  if (n < 8) return { p: null, detail: `n = ${n}，樣本太小，常態性檢定不可靠，請觀察 Q-Q 圖判斷。` };
  const { m2, m3, m4 } = moments(a);
  if (!m2) return { p: null, detail: "所有數值都相同，無法檢定。" };
  const b1 = m3 / m2 ** 1.5;
  const Y = b1 * Math.sqrt((n + 1) * (n + 3) / (6 * (n - 2)));
  const B2 = 3 * (n * n + 27 * n - 70) * (n + 1) * (n + 3) / ((n - 2) * (n + 5) * (n + 7) * (n + 9));
  const W2 = -1 + Math.sqrt(2 * (B2 - 1));
  const delta = 1 / Math.sqrt(Math.log(Math.sqrt(W2)));
  const alpha = Math.sqrt(2 / (W2 - 1));
  const Z1 = delta * Math.log(Y / alpha + Math.sqrt((Y / alpha) ** 2 + 1));
  if (n < 20) return { name: "D'Agostino 偏態檢定", sym: "z", stat: Z1, p: 2 * (1 - ncdf(Math.abs(Z1))) };
  const b2 = m4 / m2 ** 2, E = 3 * (n - 1) / (n + 1), V = 24 * n * (n - 2) * (n - 3) / ((n + 1) ** 2 * (n + 3) * (n + 5));
  const x = (b2 - E) / Math.sqrt(V);
  const sb1 = 6 * (n * n - 5 * n + 2) / ((n + 7) * (n + 9)) * Math.sqrt(6 * (n + 3) * (n + 5) / (n * (n - 2) * (n - 3)));
  const A = 6 + 8 / sb1 * (2 / sb1 + Math.sqrt(1 + 4 / sb1 ** 2));
  const t = (1 - 2 / A) / (1 + x * Math.sqrt(2 / (A - 4)));
  const Z2 = ((1 - 2 / (9 * A)) - Math.cbrt(t)) / Math.sqrt(2 / (9 * A));
  const K2 = Z1 * Z1 + Z2 * Z2;
  return { name: "D'Agostino–Pearson 檢定", sym: "K²", stat: K2, p: pChi(K2, 2) };
}

function anovaCore(groups) {
  const all = groups.flat(), N = all.length, k = groups.length, gm = mean(all); let ssb = 0, ssw = 0;
  groups.forEach(g => { const m = mean(g); ssb += g.length * (m - gm) ** 2; g.forEach(x => ssw += (x - m) ** 2); });
  const df1 = k - 1, df2 = N - k, msb = ssb / df1, msw = ssw / df2, F = msw > 0 ? msb / msw : Infinity;
  return { ssb, ssw, sst: ssb + ssw, df1, df2, msb, msw, F, p: pF(F, df1, df2) };
}
function levene(groups) { return anovaCore(groups.map(g => { const md = quant(g, 0.5); return g.map(x => Math.abs(x - md)); })); }
function welchAnova(groups) {
  const k = groups.length, w = groups.map(g => g.length / vari(g)), W = sum(w);
  const ms = groups.map(mean), xw = sum(ms.map((m, i) => w[i] * m)) / W;
  const A = sum(ms.map((m, i) => w[i] * (m - xw) ** 2)) / (k - 1);
  const tmp = sum(groups.map((g, i) => (1 - w[i] / W) ** 2 / (g.length - 1)));
  const B = 1 + 2 * (k - 2) / (k * k - 1) * tmp, F = A / B, df1 = k - 1, df2 = (k * k - 1) / (3 * tmp);
  return { F, df1, df2, p: pF(F, df1, df2) };
}
function welchT(a, b) {
  const n1 = a.length, n2 = b.length, v1 = vari(a), v2 = vari(b), se = Math.sqrt(v1 / n1 + v2 / n2);
  const t = (mean(a) - mean(b)) / se;
  const df = (v1 / n1 + v2 / n2) ** 2 / ((v1 / n1) ** 2 / (n1 - 1) + (v2 / n2) ** 2 / (n2 - 1));
  return { t, df, p: pT2(t, df), diff: mean(a) - mean(b), se };
}
function studentT(a, b) {
  const n1 = a.length, n2 = b.length, sp2 = ((n1 - 1) * vari(a) + (n2 - 1) * vari(b)) / (n1 + n2 - 2);
  const t = (mean(a) - mean(b)) / Math.sqrt(sp2 * (1 / n1 + 1 / n2)), df = n1 + n2 - 2;
  return { t, df, p: pT2(t, df) };
}
function hedges(a, b) {
  const n1 = a.length, n2 = b.length;
  const sp = Math.sqrt(((n1 - 1) * vari(a) + (n2 - 1) * vari(b)) / (n1 + n2 - 2));
  const d = (mean(a) - mean(b)) / sp, g = d * (1 - 3 / (4 * (n1 + n2) - 9));
  const se = Math.sqrt((n1 + n2) / (n1 * n2) + g * g / (2 * (n1 + n2)));
  return { g, lo: g - 1.96 * se, hi: g + 1.96 * se };
}
function mannW(a, b) {
  const all = [...a, ...b], r = ranks(all), n1 = a.length, n2 = b.length, N = n1 + n2;
  const U1 = sum(r.slice(0, n1)) - n1 * (n1 + 1) / 2, mu = n1 * n2 / 2;
  const sig = Math.sqrt(n1 * n2 / 12 * ((N + 1) - tieSum(all) / (N * (N - 1))));
  const z = sig > 0 ? (U1 - mu - Math.sign(U1 - mu) * 0.5) / sig : 0;
  return { U: U1, z, p: 2 * (1 - ncdf(Math.abs(z))), r: Math.abs(z) / Math.sqrt(N) };
}
function kruskal(groups) {
  const all = groups.flat(), N = all.length, r = ranks(all); let i = 0, H = 0;
  groups.forEach(g => { const R = sum(r.slice(i, i + g.length)); i += g.length; H += R * R / g.length; });
  H = 12 / (N * (N + 1)) * H - 3 * (N + 1);
  const corr = 1 - tieSum(all) / (N ** 3 - N); if (corr > 0) H /= corr;
  const df = groups.length - 1;
  return { H, df, p: pChi(H, df), eps2: H / (N - 1) };
}
function wilcoxonSR(d) {
  const nz = d.filter(x => x !== 0), n = nz.length;
  if (n < 1) return { W: 0, z: 0, p: 1, r: 0, n };
  const r = ranks(nz.map(Math.abs)); let Wp = 0;
  nz.forEach((x, i) => { if (x > 0) Wp += r[i]; });
  const mu = n * (n + 1) / 4, sig = Math.sqrt(n * (n + 1) * (2 * n + 1) / 24 - tieSum(nz.map(Math.abs)) / 48);
  const z = sig > 0 ? (Wp - mu - Math.sign(Wp - mu) * 0.5) / sig : 0;
  return { W: Wp, z, p: 2 * (1 - ncdf(Math.abs(z))), r: Math.abs(z) / Math.sqrt(n), n };
}
function holm(ps) {
  const idx = ps.map((p, i) => [p, i]).sort((a, b) => a[0] - b[0]), m = ps.length, adj = new Array(m); let prev = 0;
  idx.forEach(([p, i], k) => { const v = Math.min(1, Math.max(prev, (m - k) * p)); adj[i] = v; prev = v; });
  return adj;
}
function pearson(x, y) {
  const mx = mean(x), my = mean(y); let sxy = 0, sxx = 0, syy = 0;
  x.forEach((v, i) => { const a = v - mx, b = y[i] - my; sxy += a * b; sxx += a * a; syy += b * b; });
  return sxy / Math.sqrt(sxx * syy);
}
function corrTest(r, n) { const df = n - 2; const t = r * Math.sqrt(df / Math.max(1e-15, 1 - r * r)); return { t, df, p: pT2(t, df) }; }
function fisherCI(r, n) { const z = Math.atanh(r), se = 1 / Math.sqrt(n - 3); return [Math.tanh(z - 1.96 * se), Math.tanh(z + 1.96 * se)]; }

function inv(M) {
  const n = M.length;
  const A = M.map((r, i) => [...r, ...Array.from({ length: n }, (_, j) => (i === j ? 1 : 0))]);
  for (let c = 0; c < n; c++) {
    let p = c;
    for (let r = c + 1; r < n; r++) if (Math.abs(A[r][c]) > Math.abs(A[p][c])) p = r;
    if (Math.abs(A[p][c]) < 1e-10) return null;
    [A[c], A[p]] = [A[p], A[c]];
    const pv = A[c][c];
    for (let j = 0; j < 2 * n; j++) A[c][j] /= pv;
    for (let r = 0; r < n; r++) if (r !== c) { const f = A[r][c]; if (f) for (let j = 0; j < 2 * n; j++) A[r][j] -= f * A[c][j]; }
  }
  return A.map(r => r.slice(n));
}
const dot = (a, b) => { let s = 0; for (let i = 0; i < a.length; i++) s += a[i] * b[i]; return s; };
function ols(X, y) {
  const p = X[0].length, n = X.length;
  const XtX = Array.from({ length: p }, (_, i) => Array.from({ length: p }, (_, j) => { let s = 0; for (let k = 0; k < n; k++) s += X[k][i] * X[k][j]; return s; }));
  const Xi = inv(XtX); if (!Xi) return null;
  const Xty = Array.from({ length: p }, (_, i) => { let s = 0; for (let k = 0; k < n; k++) s += X[k][i] * y[k]; return s; });
  const b = Xi.map(r => dot(r, Xty)), fit = X.map(r => dot(r, b)), res = y.map((v, i) => v - fit[i]);
  return { b, Xi, fit, res };
}
const r2of = (y, res) => { const m = mean(y); return 1 - sum(res.map(e => e * e)) / sum(y.map(v => (v - m) ** 2)); };

function logitFit(X, y) {
  const p = X[0].length, n = X.length; let b = new Array(p).fill(0), Xi = null, mu = [];
  for (let it = 0; it < 60; it++) {
    mu = X.map(r => 1 / (1 + Math.exp(-dot(r, b))));
    const W = mu.map(m => Math.max(m * (1 - m), 1e-10));
    const H = Array.from({ length: p }, (_, i) => Array.from({ length: p }, (_, j) => { let s = 0; for (let k = 0; k < n; k++) s += X[k][i] * W[k] * X[k][j]; return s; }));
    Xi = inv(H); if (!Xi) return null;
    const g = Array.from({ length: p }, (_, i) => { let s = 0; for (let k = 0; k < n; k++) s += X[k][i] * (y[k] - mu[k]); return s; });
    const step = Xi.map(r => dot(r, g));
    b = b.map((v, i) => v + step[i]);
    if (Math.max(...step.map(Math.abs)) < 1e-9) break;
  }
  mu = X.map(r => 1 / (1 + Math.exp(-dot(r, b))));
  const W = mu.map(m => Math.max(m * (1 - m), 1e-10));
  const H = Array.from({ length: p }, (_, i) => Array.from({ length: p }, (_, j) => { let s = 0; for (let k = 0; k < n; k++) s += X[k][i] * W[k] * X[k][j]; return s; }));
  Xi = inv(H) || Xi;
  const ll = sum(y.map((v, i) => v * Math.log(Math.max(mu[i], 1e-15)) + (1 - v) * Math.log(Math.max(1 - mu[i], 1e-15))));
  return { b, Xi, mu, ll };
}

function fisher2x2(O) {
  const [[a, b], [c, d]] = O, r1 = a + b, c1 = a + c, n = a + b + c + d;
  const lf = k => lgamma(k + 1);
  const prob = x => Math.exp(lf(r1) + lf(n - r1) + lf(c1) + lf(n - c1) - lf(n) - lf(x) - lf(r1 - x) - lf(c1 - x) - lf(n - r1 - c1 + x));
  const po = prob(a); let p = 0;
  for (let x = Math.max(0, r1 + c1 - n); x <= Math.min(r1, c1); x++) { const q = prob(x); if (q <= po * (1 + 1e-7)) p += q; }
  return Math.min(1, p);
}

/* ---- optimizer, Cholesky, CFA & REML LMM ---- */
function chol(A) {
  const n = A.length, L = A.map(r => r.map(() => 0));
  for (let i = 0; i < n; i++) for (let j = 0; j <= i; j++) {
    let s = A[i][j]; for (let k = 0; k < j; k++) s -= L[i][k] * L[j][k];
    if (i === j) { if (!(s > 1e-12)) return null; L[i][i] = Math.sqrt(s); }
    else L[i][j] = s / L[j][j];
  }
  return L;
}
const logdetChol = L => 2 * sum(L.map((r, i) => Math.log(r[i])));
function numGrad(f, x) { const g = new Array(x.length); for (let i = 0; i < x.length; i++) { const h = 1e-5 * (1 + Math.abs(x[i])), a = x.slice(), b = x.slice(); a[i] += h; b[i] -= h; g[i] = (f(a) - f(b)) / (2 * h); } return g; }
function hessian(f, x) {
  const n = x.length, H = [];
  for (let j = 0; j < n; j++) { const h = 1e-4 * (1 + Math.abs(x[j])), a = x.slice(), b = x.slice(); a[j] += h; b[j] -= h; const ga = numGrad(f, a), gb = numGrad(f, b); H.push(ga.map((v, i) => (v - gb[i]) / (2 * h))); }
  for (let i = 0; i < n; i++) for (let j = 0; j < i; j++) { const v = (H[i][j] + H[j][i]) / 2; H[i][j] = H[j][i] = v; }
  return H;
}
function minimize(f, x0, maxIt = 500) {
  let x = x0.slice(), fxv = f(x), g = numGrad(f, x), conv = false; const n = x.length;
  const I0 = () => Array.from({ length: n }, (_, i) => Array.from({ length: n }, (_, j) => (i === j ? 1 : 0)));
  let H = I0();
  for (let it = 0; it < maxIt; it++) {
    let d = H.map(r => -dot(r, g)), gd = dot(g, d);
    if (!(gd < 0)) { H = I0(); d = g.map(v => -v); gd = dot(g, d); }
    let st = 1, xn = x, fn = fxv;
    for (let k = 0; k < 60; k++) { xn = x.map((v, i) => v + st * d[i]); fn = f(xn); if (fn <= fxv + 1e-4 * st * gd) break; st *= 0.5; }
    if (!(fn < fxv)) { conv = Math.max(...g.map(Math.abs)) < 1e-3; break; }
    const gn = numGrad(f, xn), s = xn.map((v, i) => v - x[i]), y = gn.map((v, i) => v - g[i]), sy = dot(s, y);
    if (sy > 1e-12) { const rho = 1 / sy, Hy = H.map(r => dot(r, y)), yHy = dot(y, Hy); H = H.map((r, i) => r.map((v, j) => v - rho * (s[i] * Hy[j] + Hy[i] * s[j]) + (rho * rho * yHy + rho) * s[i] * s[j])); }
    const df = fxv - fn; x = xn; fxv = fn; g = gn;
    if (Math.max(...g.map(Math.abs)) < 1e-6 || df < 1e-12) { conv = true; break; }
  }
  return { x, f: fxv, conv };
}
function ncchiCdf(x, k, lam) {
  if (lam <= 1e-12) return gammp(k / 2, x / 2);
  const h = lam / 2, j0 = Math.floor(h); let s = 0;
  for (let j = Math.max(0, j0 - 400); j <= j0 + 400; j++) s += Math.exp(-h + j * Math.log(h) - lgamma(j + 1)) * gammp(k / 2 + j, x / 2);
  return Math.min(1, s);
}
function covN(X) { const N = X[0].length, m = X.map(mean); return X.map((a, i) => X.map((b, j) => { let s = 0; for (let k = 0; k < N; k++) s += (a[k] - m[i]) * (b[k] - m[j]); return s / N; })); }
function cfaFit(X, groups) {
  const P = X.length, N = X[0].length, M = groups.length, S = covN(X), Ls = chol(S); if (!Ls) return null;
  const ldS = logdetChol(Ls), fac = new Array(P); groups.forEach((g, f) => g.forEach(i => fac[i] = f));
  const nOff = M * (M - 1) / 2;
  const unpack = t => {
    const lam = t.slice(0, P), th = t.slice(P, 2 * P).map(Math.exp), off = t.slice(2 * P), R = []; let k = 0;
    for (let i = 0; i < M; i++) { const row = new Array(M).fill(0); for (let j = 0; j < i; j++) row[j] = off[k++]; row[i] = 1; const nr = Math.sqrt(sum(row.map(v => v * v))); R.push(row.map(v => v / nr)); }
    return { lam, th, Phi: R.map(a => R.map(b => dot(a, b))) };
  };
  const sigma = ({ lam, th, Phi }) => Array.from({ length: P }, (_, i) => Array.from({ length: P }, (_, j) => lam[i] * lam[j] * Phi[fac[i]][fac[j]] + (i === j ? th[i] : 0)));
  const F = t => { const Sg = sigma(unpack(t)), L = chol(Sg); if (!L) return 1e10; const Si = inv(Sg); if (!Si) return 1e10; let tr = 0; for (let i = 0; i < P; i++) for (let j = 0; j < P; j++) tr += S[i][j] * Si[j][i]; return logdetChol(L) + tr - ldS - P; };
  const t0 = [];
  for (let i = 0; i < P; i++) { const mates = groups[fac[i]].filter(j => j !== i); const mc = mates.length ? mean(mates.map(j => S[i][j] / Math.sqrt(S[i][i] * S[j][j]))) : 1; t0.push((mc < 0 ? -1 : 1) * Math.sqrt(0.6 * S[i][i])); }
  for (let i = 0; i < P; i++) t0.push(Math.log(0.4 * S[i][i]));
  for (let k = 0; k < nOff; k++) t0.push(0.3);
  const opt = minimize(F, t0, 800); if (!isFinite(opt.f) || opt.f >= 1e9) return null;
  const est = unpack(opt.x), Sg = sigma(est);
  const H = hessian(F, opt.x), Hi = inv(H.map(r => r.map(v => v * N / 2)));
  const seLam = est.lam.map((_, i) => (Hi && Hi[i][i] > 0 ? Math.sqrt(Hi[i][i]) : NaN));
  return { S, Sg, est, Fmin: opt.f, conv: opt.conv, seLam, N, P, M, fac, ldS };
}
function effCode(idx, n) { const v = new Array(n - 1).fill(0); if (idx < n - 1) v[idx] = 1; else v.fill(-1); return v; }
function lmmRI(obs, J, K) {
  const xrow = (gj, t) => { const gv = J > 1 ? effCode(gj, J) : [], tv = effCode(t, K), it = []; gv.forEach(a => tv.forEach(b => it.push(a * b))); return [1, ...gv, ...tv, ...it]; };
  const P = xrow(0, 0).length, N = obs.length, subs = new Map();
  obs.forEach(o => { if (!subs.has(o.s)) subs.set(o.s, []); subs.get(o.s).push({ x: xrow(o.gj, o.t), y: o.y }); });
  const groups = [...subs.values()], ns = groups.length;
  const fitAt = lam => {
    const A = Array.from({ length: P }, () => new Array(P).fill(0)), bv = new Array(P).fill(0); let ld = 0;
    groups.forEach(gr => {
      const n = gr.length, c = lam / (1 + n * lam), sx = new Array(P).fill(0); let sy = 0;
      gr.forEach(({ x, y }) => { for (let i = 0; i < P; i++) { sx[i] += x[i]; bv[i] += x[i] * y; for (let j = 0; j < P; j++) A[i][j] += x[i] * x[j]; } sy += y; });
      for (let i = 0; i < P; i++) { bv[i] -= c * sx[i] * sy; for (let j = 0; j < P; j++) A[i][j] -= c * sx[i] * sx[j]; }
      ld += Math.log(1 + n * lam);
    });
    const Ai = inv(A), LA = chol(A); if (!Ai || !LA) return null;
    const b = Ai.map(r => dot(r, bv)); let Q = 0;
    groups.forEach(gr => { const n = gr.length, c = lam / (1 + n * lam); let s2 = 0, s1 = 0; gr.forEach(({ x, y }) => { const r = y - dot(x, b); s2 += r * r; s1 += r; }); Q += s2 - c * s1 * s1; });
    const sig2 = Q / (N - P);
    return { b, Ai, sig2, ll: -0.5 * ((N - P) * Math.log(sig2) + ld + logdetChol(LA)) };
  };
  let lo = -12, hi = 8; const gr = (Math.sqrt(5) - 1) / 2;
  const val = u => { const r = fitAt(Math.exp(u)); return r ? r.ll : -Infinity; };
  let c = hi - gr * (hi - lo), d = lo + gr * (hi - lo), fc = val(c), fd = val(d);
  for (let i = 0; i < 80; i++) { if (fc > fd) { hi = d; d = c; fd = fc; c = hi - gr * (hi - lo); fc = val(c); } else { lo = c; c = d; fc = fd; d = lo + gr * (hi - lo); fd = val(d); } }
  let lam = Math.exp((lo + hi) / 2); if (val(-30) >= val(Math.log(lam))) lam = Math.exp(-30);
  const fit = fitAt(lam); if (!fit) return null;
  const C = fit.Ai.map(r => r.map(v => v * fit.sig2));
  const condRes = []; groups.forEach(gr => { const n = gr.length, rs = gr.map(({ x, y }) => y - dot(x, fit.b)), u = lam * n / (1 + n * lam) * mean(rs); rs.forEach(r => condRes.push(r - u)); });
  const dfw = Math.max(1, N - ns - ((K - 1) + (J - 1) * (K - 1))), dfb = Math.max(1, ns - J);
  const est = x => ({ m: dot(x, fit.b), se: Math.sqrt(Math.max(0, dot(x, C.map(r => dot(r, x))))) });
  const Ftest = (Lrows, df2) => { const Lb = Lrows.map(l => dot(l, fit.b)), LCL = Lrows.map(a => Lrows.map(b => dot(a, C.map(r => dot(r, b))))), Li = inv(LCL); if (!Li) return null; const q = Lrows.length, F = dot(Lb, Li.map(r => dot(r, Lb))) / q; return { F, df1: q, df2, p: pF(F, q, df2) }; };
  const unit = i => { const v = new Array(P).fill(0); v[i] = 1; return v; };
  const gIdx = J > 1 ? Array.from({ length: J - 1 }, (_, i) => 1 + i) : [];
  const tIdx = Array.from({ length: K - 1 }, (_, i) => J + i);
  const iIdx = Array.from({ length: (J - 1) * (K - 1) }, (_, i) => J + K - 1 + i);
  return {
    b: fit.b, C, lam, sig2: fit.sig2, icc: lam / (1 + lam), ns, N, dfw, dfb, xrow, est, Ftest, condRes,
    terms: { g: gIdx.length ? Ftest(gIdx.map(unit), dfb) : null, t: Ftest(tIdx.map(unit), dfw), i: iIdx.length ? Ftest(iIdx.map(unit), dfw) : null }
  };
}
function rmAnova(comp, J, K) {
  const n = comp.length, Y = comp.map(c => c.y), GM = mean(Y.flat());
  const nj = Array.from({ length: J }, (_, j) => comp.filter(c => c.gj === j).length);
  const cellM = Array.from({ length: J }, (_, j) => Array.from({ length: K }, (_, t) => mean(comp.filter(c => c.gj === j).map(c => c.y[t]))));
  const Tbar = Array.from({ length: K }, (_, t) => mean(Y.map(y => y[t])));
  const Gbar = Array.from({ length: J }, (_, j) => mean(comp.filter(c => c.gj === j).flatMap(c => c.y)));
  let SST = 0; Y.flat().forEach(v => SST += (v - GM) ** 2);
  const SSbs = K * sum(Y.map(y => (mean(y) - GM) ** 2));
  const SSg = K * sum(nj.map((m, j) => m * (Gbar[j] - GM) ** 2)), SSsg = SSbs - SSg, dfsg = n - J;
  const SSt = n * sum(Tbar.map(v => (v - GM) ** 2));
  let SScell = 0; for (let j = 0; j < J; j++) for (let t = 0; t < K; t++) SScell += nj[j] * (cellM[j][t] - GM) ** 2;
  const SStg = J > 1 ? SScell - SSg - SSt : 0, SSe = SST - SSbs - SSt - SStg, dfe = (n - J) * (K - 1);
  let eps = 1;
  if (K > 2) {
    const Sc = Array.from({ length: K }, () => new Array(K).fill(0));
    comp.forEach(c => { const d = c.y.map((v, t) => v - cellM[c.gj][t]); for (let a = 0; a < K; a++) for (let b = 0; b < K; b++) Sc[a][b] += d[a] * d[b] / dfsg; });
    const rm = Sc.map(r => mean(r)), gm = mean(rm), D = Sc.map((r, a) => r.map((v, b) => v - rm[a] - rm[b] + gm));
    eps = Math.max(1 / (K - 1), Math.min(1, sum(D.map((r, a) => r[a])) ** 2 / ((K - 1) * sum(D.flat().map(v => v * v)))));
  }
  const mk = (ss, df1, err, df2, e = 1) => { const F = (ss / df1) / (err / df2); return { F, df1: df1 * e, df2: df2 * e, p: pF(F, df1 * e, df2 * e), pe: ss / (ss + err) }; };
  return { n, eps, g: J > 1 ? mk(SSg, J - 1, SSsg, dfsg) : null, t: mk(SSt, K - 1, SSe, dfe, eps), i: J > 1 ? mk(SStg, (J - 1) * (K - 1), SSe, dfe, eps) : null };
}

/* ------------------------------------------------------------------ formatting */
const fx = (x, d = 2) => { if (x == null || !isFinite(x)) return "—"; let v = (+x).toFixed(d); if (/^-0\.?0*$/.test(v)) v = v.slice(1); return v; };
const nl = s => s.replace(/^(-?)0\./, "$1.");
const fp = p => (p == null || !isFinite(p) ? "—" : p < 0.001 ? "< .001" : nl(p.toFixed(3)));
const pEq = p => (p < 0.001 ? `${I("p")} < .001` : `${I("p")} = ${fp(p)}`);
const fr = r => nl(fx(r, 2));
const ft = v => (Math.abs(v) >= 1000 ? v.toFixed(0) : (+v.toFixed(2)).toString());
const magD = g => { g = Math.abs(g); return g < 0.2 ? "微小" : g < 0.5 ? "小" : g < 0.8 ? "中等" : "大"; };
const magR = r => { r = Math.abs(r); return r < 0.1 ? "微弱" : r < 0.3 ? "弱" : r < 0.5 ? "中度" : "強"; };
const magEta = e => (e < 0.01 ? "微小" : e < 0.06 ? "小" : e < 0.14 ? "中等" : "大");
const nowTime = () => new Date().toTimeString().slice(0, 5);

/* ------------------------------------------------------------------ global state & data helpers */
const S = { rows: [], vars: [], source: "", log: [], results: [], seq: 0, teach: true, missCodes: new Set() };
const isMiss = v => v == null || /^(|na|n\/a|nan|null|\.)$/i.test(String(v).trim()) || S.missCodes.has(String(v).trim());
const varType = n => (S.vars.find(v => v.name === n) || {}).type;
const analysisVars = () => S.vars.filter(v => !v.excluded);
const numVars = () => analysisVars().filter(v => v.type === "num").map(v => v.name);
const catVars = () => analysisVars().filter(v => v.type === "cat").map(v => v.name);
function okVal(n, v) { if (isMiss(v)) return false; return varType(n) === "num" ? isFinite(+v) : true; }
const cases = names => S.rows.filter(r => names.every(n => okVal(n, r[n])));
function groupLabel(n, code) {
  const g=S.vars.find(v=>v.name===n)?.groups?.find(g=>g.code===code);
  return g ? g.label+" ("+code+")" : code;
}
function levels(n, rows = S.rows) {
  const u = [...new Set(rows.map(r => r[n]).filter(v => !isMiss(v)))];
  const allNum = u.every(v => isFinite(+v));
  const ordered=S.vars.find(v=>v.name===n)?.groups;
  if (ordered) {
    const rank=new Map(ordered.map(({code},i)=>[code,i]));
    return u.sort((a,b)=>(rank.get(a)??Infinity)-(rank.get(b)??Infinity));
  }
  return u.sort((a, b) => (allNum ? a - b : a.localeCompare(b, "zh-Hant")));
}
function parseCSV(text) {
  text = text.replace(/^\uFEFF/, "");
  const first = text.split(/\r?\n/)[0] || "";
  const cnt = ch => first.split(ch).length;
  const delim = cnt("\t") > cnt(",") ? "\t" : cnt(";") > cnt(",") ? ";" : ",";
  const rows = []; let row = [], f = "", q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) { if (c === '"') { if (text[i + 1] === '"') { f += '"'; i++; } else q = false; } else f += c; }
    else if (c === '"') q = true;
    else if (c === delim) { row.push(f); f = ""; }
    else if (c === "\n" || c === "\r") { if (c === "\r" && text[i + 1] === "\n") i++; row.push(f); rows.push(row); row = []; f = ""; }
    else f += c;
  }
  if (f !== "" || row.length) { row.push(f); rows.push(row); }
  return rows.filter(r => r.some(x => x.trim() !== ""));
}
function inferType(n) {
  const vals = S.rows.map(r => r[n]).filter(v => !isMiss(v)); if (!vals.length) return "cat";
  const nums = vals.filter(v => isFinite(+v)); const uniq = new Set(vals).size;
  return nums.length / vals.length >= 0.95 && uniq > 2 ? "num" : "cat";
}
function toCSV() {
  const q = v => (/[",\n]/.test(v) ? '"' + String(v).replace(/"/g, '""') + '"' : v);
  const names = S.vars.map(v => v.name);
  return [names.map(q).join(","), ...S.rows.map(r => names.map(n => (isMiss(r[n]) ? "" : q(r[n] ?? ""))).join(","))].join("\n");
}
function fingerprint() { const s = toCSV(); let h = 5381; for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) >>> 0; return h.toString(16).padStart(8, "0"); }

/* ------------------------------------------------------------------ Built-in Biostatistics & Education Sample Datasets */
function sampleBioCSV() {
  let s = 20261210;
  const rnd = () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  const rn = () => { let u = 0, v = 0; while (!u) u = rnd(); while (!v) v = rnd(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); };
  const arms = ["對照組", "新藥A", "合併療法"], eff = { 對照組: 0, 新藥A: -0.65, 合併療法: -1.25 };
  const haz = { 對照組: 0.085, 新藥A: 0.048, 合併療法: 0.025 };
  const L = ["受試者ID,療程組別,性別,年齡,BMI,基準期HbA1c,第8週HbA1c,第16週HbA1c,生活品質,前測達標,血糖達標,追蹤月數,事件發生,依從性1,依從性2,依從性3,依從性4,耐受度1,耐受度2,耐受度3"];
  for (let i = 0; i < 60; i++) {
    const arm = arms[i % 3], sex = rnd() < 0.5 ? "女" : "男";
    const age = Math.max(28, Math.min(78, Math.round(52 + 9 * rn())));
    let bmi = Math.max(18.5, 25.4 + 3.2 * rn()); if (i === 14) bmi = 44.8; // outlier
    const w0 = +(7.8 + 0.65 * rn()).toFixed(2);
    const w8 = +(Math.max(5.1, 0.72 * w0 + 2.0 + eff[arm] + 0.04 * (bmi - 25) + 0.38 * rn())).toFixed(2);
    const w16 = i % 10 === 4 ? "" : +(Math.max(4.9, w8 + (arm === "合併療法" ? -0.35 : arm === "新藥A" ? -0.18 : 0.05) + 0.28 * rn())).toFixed(2);
    const qol = Math.max(1, Math.min(5, Math.round(3 - eff[arm] * 1.1 + 0.8 * rn())));
    const adh = -0.5 * eff[arm] + rn(), it = () => Math.max(1, Math.min(5, Math.round(3 + 0.85 * adh + 0.65 * rn())));
    const tol = 0.45 * adh + 0.85 * rn(), tl = () => Math.max(1, Math.min(5, Math.round(3 + 0.8 * tol + 0.6 * rn())));
    const preTarget = w0 < 7.5 ? "是" : "否";
    const target = w8 < 7.0 ? "是" : "否";
    const rawT = -Math.log(Math.max(1e-4, rnd())) / haz[arm];
    const censT = 18 + rnd() * 18;
    const ev = rawT <= censT ? 1 : 0;
    const months = +Math.min(36, Math.max(1.2, Math.min(rawT, censT))).toFixed(1);
    L.push([`P${String(i + 1).padStart(3, "0")}`, arm, sex, age, i === 38 ? "" : bmi.toFixed(1), w0, w8, w16, i === 22 ? -99 : qol, preTarget, target, months, ev, it(), it(), 6 - it(), it(), tl(), tl(), tl()].join(","));
  }
  return L.join("\n");
}

function sampleEduCSV() {
  let s = 20261104;
  const rnd = () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  const rn = () => { let u = 0, v = 0; while (!u) u = rnd(); while (!v) v = rnd(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); };
  const ms = ["講述", "翻轉", "混成"], eff = { 講述: 0, 翻轉: 6.5, 混成: 3.5 };
  const L = ["學號,教學法,性別,每週讀書時數,睡眠時數,前測,後測,追蹤,滿意度,是否通過,動機1,動機2,動機3,動機4,效能1,效能2,效能3"];
  for (let i = 0; i < 60; i++) {
    const m = ms[i % 3], sex = rnd() < 0.5 ? "女" : "男";
    let study = Math.max(0.5, 8 + 3 * rn()); if (i === 17) study = 38;
    const sleep = (7 + 0.9 * rn()).toFixed(1), pre = Math.round(65 + 9 * rn());
    const post = Math.min(100, Math.round(0.6 * pre + 28 + eff[m] + 0.9 * Math.min(study, 15) + 5 * rn()));
    const sat = Math.max(1, Math.min(5, Math.round(3 + eff[m] / 4 + 0.9 * rn())));
    const mot = 0.6 * eff[m] / 6.5 + rn(), it = () => Math.max(1, Math.min(5, Math.round(3 + 0.9 * mot + 0.7 * rn())));
    const se = 0.5 * mot + 0.85 * rn(), ef = () => Math.max(1, Math.min(5, Math.round(3 + 0.8 * se + 0.6 * rn())));
    const fu = i % 11 === 4 ? "" : Math.min(100, Math.round(post - 3 + (m === "翻轉" ? 2.5 : m === "混成" ? 1 : -1) + 3.5 * rn()));
    L.push([`S${String(i + 1).padStart(3, "0")}`, m, sex, study.toFixed(1), i === 42 ? "" : sleep, pre, post, fu, i === 25 ? -99 : sat, post >= 75 ? "是" : "否", it(), it(), 6 - it(), it(), ef(), ef(), ef()].join(","));
  }
  return L.join("\n");
}

function sampleMergeCSV() {
  const isBio = S.vars.some(v => v.name === "受試者ID");
  let s = 99; const rnd = () => (s = (s * 1103515245 + 12345) % 2147483648) / 2147483648;
  const skip = new Set([5, 18, 33, 47, 59]);
  if (isBio) {
    const L = ["受試者ID,收縮壓,空腹血糖"];
    for (let i = 1; i <= 62; i++) { if (skip.has(i)) continue; L.push([`P${String(i).padStart(3, "0")}`, Math.round(115 + rnd() * 32), Math.round(92 + rnd() * 48)].join(",")); }
    return { name: "範例：生理檢驗檔.csv（57 人）", csv: L.join("\n") };
  }
  const L = ["學號,家長教育程度,家庭每月閱讀時數"];
  for (let i = 1; i <= 62; i++) { if (skip.has(i)) continue; L.push([`S${String(i).padStart(3, "0")}`, ["高中職", "大學", "研究所"][Math.floor(rnd() * 3)], Math.round(2 + rnd() * 10)].join(",")); }
  return { name: "範例：家長問卷.csv（57 人）", csv: L.join("\n") };
}

/* ------------------------------------------------------------------ code generation helpers */
const rq = n => "`" + n + "`";
const pq = n => JSON.stringify(n);
const QQ = n => `Q(${JSON.stringify(n)})`;
const sn = n => `'${n}'n`;
const R0 = 'd <- read.csv("data.csv", fileEncoding = "UTF-8", check.names = FALSE)';
const P0 = 'import pandas as pd\nimport seaborn as sns\nimport matplotlib.pyplot as plt\nfrom scipy import stats\nsns.set_theme(style="whitegrid", context="paper")\nd = pd.read_csv("data.csv")';
const SAS0 = 'options validvarname=any;\nproc import datafile="data.csv" out=d dbms=csv replace; getnames=yes; run;';

const TABS = ["R", "Python", "SPSS", "Stata", "SAS"];
const PRE = {
  R: R0,
  Python: P0,
  SPSS: "* 先以 File > Import Data 讀入 data.csv.",
  Stata: 'import delimited "data.csv", encoding(utf-8) clear',
  SAS: SAS0
};

/* ------------------------------------------------------------------ teaching notes */
const TEACH = {
  desc: { what: "用少數數字摘要資料的中心、分散與形狀。任何推論分析之前都應先做。", when: "剛拿到資料、檢查輸入錯誤、撰寫研究樣本特性表（Table 1）時。", read: ["平均數與中位數差很多，代表分布偏斜或有極端值，此時中位數與四分位距（IQR）較能代表資料。", "偏態絕對值大於 1、峰度絕對值大於 2，表示明顯偏離常態。", "缺失值超過 5% 時，應說明缺失機制並考慮多重插補。"], traps: ["只報平均數，不報標準差與樣本數。", "沒先看圖就直接檢定，漏掉輸入錯誤（例如數值 -99 或 999）。"] },
  ttest: { what: "比較兩組不同受試者的平均數，檢驗差異是否大於抽樣誤差。", when: "依變數為連續數值、分組剛好兩組，且兩組為獨立受試者。", read: ["預設採 Welch t 檢定，不假設兩組變異數相等，在實務上比 Student t 更穩健。", "p 值只回答是否可能來自隨機誤差；臨床或實質效果請看 Hedges' g 與 95% CI。", "g 約 0.2 為小、0.5 為中、0.8 為大效果。"], traps: ["把 p > .05 解讀為「兩組完全相同」。", "同一批受試者的前後測誤用獨立樣本 t 檢定。", "三組以上反覆兩兩做 t 檢定，導致型一錯誤膨脹。"] },
  paired: { what: "比較同一批受試者在兩個時間點或配對條件下的平均差異。", when: "兩個數值欄位來自同一個人（例如基準期與介入後）。", read: ["常態假設針對「差異分數」，而非原始兩組分數。", "效果量 d_z = 平均差異 ÷ 差異分數標準差。", "差異分數明顯偏態且樣本小時，改採 Wilcoxon 符號等級檢定。"], traps: ["把前後測當成獨立樣本，失去配對檢定力。", "忽略趨中迴歸或自然病程變化。"] },
  anova: { what: "一次比較三組以上的平均數，避免兩兩比較造成型一錯誤膨脹。", when: "依變數為連續數值、分組變數有三組以上。", read: ["整體 F 顯著只代表至少有一組不同，需看事後比較。", "事後比較採 Holm 校正的兩兩 Welch t 檢定。", "ω² 較 η² 偏誤更小（.01 小、.06 中、.14 大）；變異數不均時以 Welch ANOVA 為主。"], traps: ["整體檢定未顯著仍強行挑選兩兩顯著結果。", "未進行多重比較校正。"] },
  chisq: { what: "檢定兩個類別變數是否具有關聯性，比較觀察次數與期望次數。", when: "兩個變數皆為類別（如療程組別與血糖是否達標）。", read: ["超過 20% 格子期望次數 < 5 時，2×2 表應改看 Fisher 精確檢定。", "Cramér's V 衡量關聯強度；調整後標準化殘差 |z| > 1.96 標示顯著差異來源。", "2×2 表同時計算勝算比（OR）與 95% CI。"], traps: ["輸入百分比而非原始人數次數。", "同一受試者重複出現在多個格子。"] },
  corr: { what: "衡量兩個連續數值變數同步變動的方向與強度。", when: "探討兩個生物指標或連續變項之間的關聯。", read: ["Pearson r 測線性相關；Spearman ρ 採等級計算，對極端值與單調非線性較穩健。", "|r| 約 .1 弱、.3 中、.5 強。", "務必搭配散佈圖檢查是否受極端值或曲線關係影響。"], traps: ["將相關誤當因果關係。", "忽略極端值造成的虛假高相關。"] },
  linreg: { what: "以一個或多個預測變數建立線性模型，估計各自控制其他變項後的獨立效果。", when: "同時考量年齡、BMI、療程等多因子對連續結局的影響。", read: ["B 為原始單位斜率；β 為標準化係數，便於比較數值因子重要性。", "VIF > 5 留意共線性，> 10 代表嚴重共線。", "檢視 Breusch-Pagan 同質變異檢定與 Cook's D 影響點。"], traps: ["R² 高不代表具有因果解釋力。", "樣本數過少（建議每預測係數至少 10–20 筆）。"] },
  ancova: { what: "比較各組平均數時扣除基準期或共變數的影響，產出調整後邊際平均數（EMMs）。", when: "隨機對照試驗（RCT）分析介入後指標並控制基準期數值時。", read: ["調整後平均數代表所有組別在相同基準水準下的預期表現。", "偏 η² 衡量控制共變數後分組的獨立解釋量。", "務必檢查「迴歸斜率同質性」，若交互作用顯著則 ANCOVA 不適用。"], traps: ["將介入後的變數誤當成共變數控制。", "非隨機分組僅靠 ANCOVA 即宣稱因果。"] },
  rm: { what: "分析同一批受試者在多個追蹤時間點的軌跡變化，並檢驗不同組別變化是否不同。", when: "縱貫追蹤研究（基準期、第 8 週、第 16 週）含或不含分組。", read: ["分組 × 時間交互作用回答各組變化斜率是否不同。", "線性混合模型（REML）可保留部分失訪受試者，較傳統 RM-ANOVA 更符合臨床試驗 ITT 原則。", "三時間點以上自動以 Greenhouse-Geisser ε 校正自由度。"], traps: ["逐時間點分開做 t 檢定而不看交互作用。", "直接剔除部分缺漏者造成選擇偏誤。"] },
  cfa: { what: "檢驗量表題項是否符合預設潛在因素結構，並估計收斂與區辨效度。", when: "驗證臨床量表（如依從性、耐受度、生活品質量表）構念效度。", read: ["良好適配參考：CFI/TLI ≥ .95、RMSEA ≤ .06、SRMR ≤ .08。", "標準化負荷量建議 ≥ .50；AVE ≥ .50 與 McDonald's ω ≥ .70 代表收斂效度佳。", "HTMT < .85 且 √AVE > 因素相關代表具區辨效度。"], traps: ["樣本數過小（一般建議 N ≥ 200）。", "未反向計分即投入模型導致負負荷量。"] },
  reliab: { what: "評估同一量表多題項的內部一致性（Cronbach's α 與 McDonald's ω）。", when: "合併量表題項計算總分或平均分之前。", read: ["α ≥ .8 良好、≥ .7 可接受；ω 在負荷量不等時較 α 精確。", "校正後項目總分相關 < 0 通常代表未反向計分的反向題。"], traps: ["忘記先對反向題進行反向計分。", "誤將高信度當成高效度。"] },
  logreg: { what: "預測二元臨床事件（如達標／罹病）發生機率，以勝算比（OR）呈現風險倍數。", when: "結果變數為二元類別，並同時評估多個風險因子。", read: ["OR > 1 表示事件勝算提高，95% CI 不含 1 即達統計顯著。", "EPV（每變數事件數）建議 ≥ 10，避免係數估計不穩。"], traps: ["把勝算比（OR）誤說成相對風險（RR）。", "完全分離時係數發散，需改用 Firth 迴歸。"] },
  km: { what: "估計含有「右設限（失訪或研究結束仍未發生事件）」資料的存活函數 S(t)，並以 Log-Rank 檢定比較組間存活曲線差異。", when: "臨床追蹤研究：追蹤至復發、死亡、出院或達標的時間（Time-to-Event）。", read: ["中位存活時間代表存活率降至 50% 的時間點；若曲線未降至 50% 則尚未達到。", "Log-Rank 檢定對等比例風險最敏感，p < .05 表示組間存活分布顯著不同。", "圖上短豎線（+）標示右設限個案。"], traps: ["忽略設限直接把追蹤時間拿去算平均數或 t 檢定。", "兩條曲線明顯交叉時，Log-Rank 檢定力會下降。"] },
  roc: { what: "評估連續生物指標或風險分數對二元疾病／事件之診斷鑑別能力（AUC），並找出最佳切點。", when: "評估檢驗指標（如 HbA1c、生物標記）的篩檢敏感度與特異度。", read: ["AUC = .50 代表無鑑別力；.70–.80 可接受、.80–.90 優良、≥ .90 極佳。", "Youden 指數（敏感度 + 特異度 − 1）最大化處提供兼顧兩者的臨床建議切點。", "PPV 與 NPV 會受族群盛行率影響，跨院解讀需留意。"], traps: ["只報準確率（Accuracy）忽略類別不平衡。", "未說明高分或低分代表陽性方向。"] },
  twoway: { what: "同時檢驗兩個類別因子對連續依變數的主效果與「因子 A × 因子 B 交互作用」。", when: "例如同時探討「療程組別 × 性別」對第 8 週 HbA1c 是否存在交互影響。", read: ["先看交互作用：若 A × B 顯著，代表因子 A 的效果依因子 B 水準而不同，解讀主效果需謹慎。", "採用 Type III 平方和，在各組人數不平衡時依然準確。"], traps: ["交互作用顯著時仍單獨泛論主效果。", "把重複測量的時間因子誤當獨立因子。"] },
  mcnemar: { what: "檢定同一批受試者在前後兩次測量或配對設計下，二元類別比例是否顯著改變。", when: "比較介入前後「是否達標」或兩種篩檢法對同一病患的一致性。", read: ["只聚焦於狀態發生改變的「不一致配對（b 與 c）」。", "當不一致配對數 < 25 時，自動以精確二項檢定（Exact Binomial）為主。"], traps: ["把同一人的前後二元狀態誤用獨立卡方檢定。"] },
  onesamp: { what: "檢定單一連續變數的母體平均數是否顯著不同於已知臨床目標值或理論基準 μ₀。", when: "檢驗介入後群體 HbA1c 是否顯著低於臨床目標 7.0%。", read: ["同時提供單樣本 t 檢定與無母數 Wilcoxon 符號等級檢定。", "Cohen's d = (M − μ₀) / SD 衡量偏離基準值的標準化距離。"], traps: ["基準值 μ₀ 缺乏臨床或文獻依據。"] }
};

/* ------------------------------------------------------------------ table & check helpers */
function tbl(head, rows, opt = {}) {
  return `<div class="tblwrap"><table class="apa">${opt.cap ? `<caption>${opt.cap}</caption>` : ""}<thead><tr>${head.map((h, i) => `<th${i && !opt.leftCols?.includes(i) ? ' class="num"' : ""}>${h}</th>`).join("")}</tr></thead><tbody>${rows.map(r => { const cells = r.cells || r; return `<tr${r.cls ? ` class="${r.cls}"` : ""}>${cells.map((c, i) => `<td${i && !opt.leftCols?.includes(i) ? ' class="num"' : ""}>${c}</td>`).join("")}</tr>`; }).join("")}</tbody></table></div>${opt.note ? `<p class="tnote">${opt.note}</p>` : ""}`;
}
function normCheck(a, label) {
  const r = normTest(a), n = a.length;
  if (r.p == null) return { s: "info", name: `常態性：${label}`, text: r.detail, fail: false };
  const stat = `${r.name}，${I(r.sym)} = ${fx(r.stat)}，${pEq(r.p)}`;
  if (r.p >= 0.05) return { s: "ok", name: `常態性：${label}`, text: `${stat}，未偵測到明顯偏離常態。`, fail: false };
  if (n >= 30) return { s: "warn", name: `常態性：${label}`, text: `${stat}，略偏離常態；但 n = ${n} ≥ 30，平均數檢定仍具穩健性。`, fail: false };
  return { s: "bad", name: `常態性：${label}`, text: `${stat}，偏離常態且樣本小，建議以無母數結果為主。`, fail: true };
}
function outlierCheck(a, label) {
  const o = iqrOut(a);
  return o.length ? { s: "warn", name: `極端值：${label}`, text: `有 ${o.length} 個值超出 1.5×IQR（${o.slice(0, 4).map(i => fx(a[i], 1)).join("、")}${o.length > 4 ? "…" : ""}），已於圖中以紅點標示，系統不會自動刪除。` }
    : { s: "ok", name: `極端值：${label}`, text: "未發現超出 1.5 倍四分位距的極端值。" };
}
const pillTxt = { ok: "符合", warn: "留意", bad: "不符合", info: "說明" };

function design(rows, preds, reference) {
  const cols = [{ name: "(截距)" }];
  preds.forEach(n => {
    if (varType(n) === "num") cols.push({ name: n, v: n });
    else {
      const lv = levels(n, rows);
      if (preds.length===1 && reference) {
        if (!lv.includes(reference)) fail("所選參考組沒有完整資料，請重新指定。");
        lv.unshift(...lv.splice(lv.indexOf(reference),1));
      }
      lv.slice(1).forEach(l => cols.push({ name: `${n}：${l}`, v: n, level: l, ref: lv[0] })); }
  });
  const X = rows.map(r => cols.map(c => (c.v == null ? 1 : c.level == null ? +r[c.v] : r[c.v] === c.level ? 1 : 0)));
  return { cols, X };
}
function vifs(X) {
  const p = X[0].length; if (p < 3) return new Array(p).fill(NaN);
  return X[0].map((_, j) => { if (j === 0) return NaN; const y = X.map(r => r[j]), Xo = X.map(r => r.filter((_, k) => k !== j)), f = ols(Xo, y); if (!f) return Infinity; const r2 = r2of(y, f.res); return 1 / Math.max(1e-12, 1 - r2); });
}

/* ------------------------------------------------------------------ 17 Statistical Analysis Methods */
const METHODS = {
  desc: { name: "描述統計（Table 1）", fields: [{ k: "vars", label: "變數（可複選）", multi: true, type: "any" }] },
  onesamp: { name: "單樣本 t 檢定（檢驗基準值 μ₀）", fields: [{ k: "y", label: "數值變數", type: "num" }, { k: "mu", label: "檢驗基準值 μ₀（如臨床目標 7.0）", input: "number", def: 7.0 }] },
  ttest: { name: "獨立樣本 t 檢定（Welch / Mann-Whitney）", fields: [{ k: "y", label: "依變數（數值）", type: "num" }, { k: "g", label: "分組變數（兩組）", type: "cat" }] },
  paired: { name: "成對樣本 t 檢定（含 Wilcoxon）", fields: [{ k: "x1", label: "第一次測量（數值）", type: "num" }, { k: "x2", label: "第二次測量（數值）", type: "num" }] },
  anova: { name: "單因子變異數分析（ANOVA / Welch / K-W）", fields: [{ k: "y", label: "依變數（數值）", type: "num" }, { k: "g", label: "分組變數（三組以上）", type: "cat" }] },
  twoway: { name: "雙因子變異數分析（Type III Two-Way ANOVA）", fields: [{ k: "y", label: "依變數（數值）", type: "num" }, { k: "a", label: "因子 A（類別）", type: "cat" }, { k: "b", label: "因子 B（類別）", type: "cat" }] },
  ancova: { name: "共變數分析（Type III ANCOVA）", fields: [{ k: "y", label: "依變數（數值）", type: "num" }, { k: "g", label: "分組變數", type: "cat" }, { k: "covs", label: "共變數（數值，可複選，例如基準期）", multi: true, type: "num" }] },
  rm: { name: "重複測量 ANOVA 與線性混合模型（REML）", fields: [{ k: "times", label: "各時間點的測量（依順序）", multi: true, type: "num" }, { k: "g", label: "分組變數（可不選）", type: "cat", optional: true }, { k: "id", label: "受試者編號（可不選）", type: "any", optional: true }] },
  km: { name: "存活分析（Kaplan-Meier 與 Log-Rank）", fields: [{ k: "time", label: "追蹤時間（數值）", type: "num" }, { k: "event", label: "事件狀態", type: "any" }, {k:"positive",from:"event",label:"事件發生值（另一值為設限）"}, { k: "g", label: "分組變數（可不選）", type: "cat", optional: true }] },
  roc: { name: "ROC 曲線與 AUC 診斷效能（Youden 切點）", fields: [{ k: "score", label: "生物指標／預測分數（數值）", type: "num" }, { k: "y", label: "二元診斷結果（類別）", type: "cat" }] },
  chisq: { name: "卡方獨立性檢定與 Fisher 精確檢定", fields: [{ k: "a", label: "列變數（類別）", type: "cat" }, { k: "b", label: "欄變數（類別）", type: "cat" }] },
  mcnemar: { name: "McNemar 配對類別檢定（前後二元狀態）", fields: [{ k: "a", label: "第一次狀態（二元類別）", type: "cat" }, { k: "b", label: "第二次狀態（二元類別）", type: "cat" }] },
  corr: { name: "相關分析（Pearson / Spearman）", fields: [{ k: "x", label: "變數 X（數值）", type: "num" }, { k: "y", label: "變數 Y（數值）", type: "num" }] },
  linreg: { name: "多元線性迴歸（含 VIF / B-P / Cook's D）", fields: [{ k: "y", label: "結果變數（數值）", type: "num" }, { k: "preds", label: "預測變數（可複選，類別自動虛擬編碼）", multi: true, type: "any" }] },
  logreg: { name: "二元邏輯斯迴歸（勝算比 OR 與森林圖）", fields: [{ k: "y", label: "結果變數（兩類）", type: "cat" }, { k: "preds", label: "預測變數（可複選）", multi: true, type: "any" }] },
  reliab: { name: "量表信度分析（Cronbach's α 與 ω）", fields: [{ k: "items", label: "同一量表的題項（可複選）", multi: true, type: "num" }] },
  cfa: { name: "驗證性因素分析（CFA / AVE / HTMT）", fields: [{ k: "factors", label: "因素與題項", factors: true, type: "num" }] }
};

const fail = m => { throw new Error(m); };
const planLine = (n, eff, unit) => (n ? `規劃下一次研究：若真實效果與本次估計相同（${eff}），${unit}約需 <b class="mono">${n}</b> 人才有 80% 檢定力（α = .05）。本次估計具抽樣誤差，保守起見可取信賴區間較小端。` : null);

const RUN = {
  rm(p) {
    const times = (p.times || []).filter(v => varType(v) === "num"), g = p.g || "", id = p.id || "";
    if (times.length < 2) fail("請至少勾選兩個時間點的測量。");
    if (times.length > 8) fail("時間點最多 8 個。");
    if (id && (id === g || times.includes(id))) fail("受試者編號不能和其他變數相同。");
    const subj = S.rows.filter(r => (!g || okVal(g, r[g])) && (!id || !isMiss(r[id])));
    if (id) { const ids = subj.map(r => r[id]); const dup = ids.length - new Set(ids).size; if (dup) fail(`「${id}」有 ${dup} 個重複編號，資料可能是長格式。請先到「資料匯入」使用「長格式轉寬格式」。`); }
    const lv = g ? levels(g, subj) : ["全體"], J = lv.length, K = times.length;
    if (g && J < 2) fail(`「${g}」只有 ${J} 個類別。`); if (J > 8) fail(`「${g}」有 ${J} 個類別，太多了。`);
    const obs = []; subj.forEach((r, si) => times.forEach((t, ti) => { if (okVal(t, r[t])) obs.push({ s: si, gj: g ? lv.indexOf(r[g]) : 0, t: ti, y: +r[t] }); }));
    const cnt = subj.map(() => 0); obs.forEach(o => cnt[o.s]++);
    const nComp = cnt.filter(c => c === K).length, nPart = cnt.filter(c => c > 0 && c < K).length, nNone = cnt.filter(c => c === 0).length;
    if (cnt.filter(c => c > 0).length < J + 2) fail("有效受試者太少。");
    const L = lmmRI(obs, J, K); if (!L) fail("混合模型無法估計，請確認各組各時間點都有資料。");
    const comp = subj.map((r, si) => ({ si, gj: g ? lv.indexOf(r[g]) : 0, y: times.map(t => +r[t]) })).filter(c => cnt[c.si] === K);
    const A = comp.length >= J + 2 && lv.every((_, j) => comp.filter(c => c.gj === j).length >= 2) ? rmAnova(comp, J, K) : null;
    const lmmPrimary = nPart > 0 || !A;
    const em = lv.map((_, j) => times.map((_, t) => { const e = L.est(L.xrow(j, t)), q = qt(0.975, L.dfw); return { m: e.m, lo: e.m - q * e.se, hi: e.m + q * e.se }; }));
    const res = L.condRes;
    const checks = [
      { s: nPart ? "info" : "ok", name: "缺漏資料", text: `${nComp} 位完整、${nPart} 位缺部分時間點${nNone ? `、${nNone} 位全部缺漏（已排除）` : ""}。${nPart ? `混合模型保留了這 ${nPart} 位的可用資料，故以混合模型為主要結果。` : "所有受試者資料完整。"}` },
      K > 2 && A ? (A.eps < 0.75 ? { s: "warn", name: "球形假設", text: `Greenhouse-Geisser ε = ${fr(A.eps)}（< .75），已用 ε 校正自由度。` } : { s: "ok", name: "球形假設", text: `Greenhouse-Geisser ε = ${fr(A.eps)}；ANOVA 已套用 ε 校正。` }) : { s: "info", name: "球形假設", text: K === 2 ? "僅兩個時間點，不需球形假設檢定。" : "完整受試者不足。" },
      normCheck(res, "條件殘差"),
      { s: "info", name: "隨機效果", text: `ICC = ${fr(L.icc)}：變異中約 ${fx(100 * L.icc, 0)}% 來自受試者間穩定差異。` }
    ];
    if (g && K === 2) checks.push({ s: "info", name: "兩時間點提示", text: "若僅有基準期與單一追蹤點，以基準期作共變數的 ANCOVA 通常檢定力更高。" });
    const desc = tbl(g ? ["組別", "時間", I("n"), I("M"), I("SD")] : ["時間", I("n"), I("M"), I("SD")], lv.flatMap((l, j) => times.map((t, ti) => { const a = obs.filter(o => o.gj === j && o.t === ti).map(o => o.y); const c = [esc(t), a.length, a.length ? fx(mean(a)) : "—", a.length > 1 ? fx(sd(a)) : "—"]; return g ? [ti ? "" : esc(l), ...c] : c; })), { cap: "各時間點描述統計（可用資料）", leftCols: g ? [1] : [] });
    const tLab = { g: g ? esc(g) : "", t: "時間", i: g ? `${esc(g)} × 時間` : "" };
    const effRows = [];
    ["i", "t", "g"].forEach(k => { const x = L.terms[k]; if (x) effRows.push({ cells: [`混合模型${lmmPrimary && (k === "i" || !g) ? ' <span class="pill main">主要結果</span>' : ""}`, tLab[k], fx(x.F), `${x.df1}, ${x.df2}`, fp(x.p), "—"], cls: lmmPrimary ? "hl" : "" }); });
    if (A) ["i", "t", "g"].forEach(k => { const x = A[k]; if (x) effRows.push({ cells: [`重複測量 ANOVA${k !== "g" && K > 2 ? "（GG）" : ""}${!lmmPrimary && (k === "i" || !g) ? ' <span class="pill main">主要結果</span>' : ""}`, tLab[k], fx(x.F), `${fx(x.df1, x.df1 % 1 ? 2 : 0)}, ${fx(x.df2, x.df2 % 1 ? 1 : 0)}`, fp(x.p), `偏 ${I("η")}² = ${fr(x.pe)}`], cls: !lmmPrimary ? "hl" : "" }); });
    const eff = tbl(["分析", "效果", I("F"), I("df"), I("p"), "效果量"], effRows, { cap: "整體檢定", leftCols: [1], note: `混合模型：隨機截距、REML、第三型檢定；${A ? `ANOVA 使用 ${A.n} 位完整受試者。` : "完整受試者不足，未進行 ANOVA。"}` });
    const ch = []; lv.forEach((l, j) => times.forEach((t, ti) => { if (!ti) return; const e = L.est(L.xrow(j, ti).map((v, k) => v - L.xrow(j, 0)[k])), tt = e.m / e.se; ch.push({ l, t, d: e.m, se: e.se, tt, p: pT2(tt, L.dfw) }); }));
    const chAdj = holm(ch.map(c => c.p));
    const chT = tbl(g ? ["組別", "變化", "差異", I("SE"), I("t"), "Holm " + I("p")] : ["變化", "差異", I("SE"), I("t"), "Holm " + I("p")], ch.map((c, k) => { const cells = [`${esc(times[0])} → ${esc(c.t)}`, fx(c.d), fx(c.se), fx(c.tt), fp(chAdj[k])]; return { cells: g ? [esc(c.l), ...cells] : cells, cls: chAdj[k] < 0.05 ? "hl" : "" }; }), { cap: "相對於首次測量的變化（混合模型估計）", leftCols: g ? [1] : [] });
    const tables = [desc, eff, chT];
    if (g) {
      const gd = times.map((t, ti) => { if (J === 2) { const e = L.est(L.xrow(0, ti).map((v, k) => v - L.xrow(1, ti)[k])), tt = e.m / e.se; return { t, txt: `${fx(e.m)}（${I("t")} = ${fx(tt)}）`, p: pT2(tt, L.dfw) }; } const f = L.Ftest(lv.slice(0, -1).map((_, j) => L.xrow(j, ti).map((v, k) => v - L.xrow(J - 1, ti)[k])), L.dfw); return { t, txt: `${I("F")}(${f.df1}, ${f.df2}) = ${fx(f.F)}`, p: f.p }; });
      const gAdj = holm(gd.map(x => x.p));
      tables.push(tbl(["時間", J === 2 ? `${esc(lv[0])} − ${esc(lv[1])}` : "組間差異", "Holm " + I("p")], gd.map((x, k) => ({ cells: [esc(x.t), x.txt, fp(gAdj[k])], cls: gAdj[k] < 0.05 ? "hl" : "" })), { cap: "各時間點的組間差異（混合模型估計）", leftCols: [1] }));
    }
    tables.push(tbl(["指標", "值"], [["受試者", L.ns], ["觀察值", L.N], ["ICC", fr(L.icc)], ["受試者間變異 " + I("σ") + "²<sub>u</sub>", fx(L.lam * L.sig2)], ["殘差變異 " + I("σ") + "²<sub>e</sub>", fx(L.sig2)]], { cap: "混合模型變異數成分" }));
    const main = lmmPrimary ? L.terms : A, key = g ? "i" : "t", mt = main[key], sig = mt.p < 0.05;
    const dfTxt = x => `${fx(x.df1, x.df1 % 1 ? 2 : 0)}, ${fx(x.df2, x.df2 % 1 ? 1 : 0)}`;
    const sigCh = ch.map((c, k) => ({ ...c, pa: chAdj[k] })).filter(c => c.pa < 0.05);
    let apa = lmmPrimary ? `以隨機截距線性混合模型（REML；${L.ns} 位受試者、${L.N} 筆觀察值）分析，` : `${g ? "二因子混合設計" : "單因子重複測量"}變異數分析（${A.n} 位受試者${K > 2 ? `，Greenhouse-Geisser ε = ${fr(A.eps)}` : ""}）顯示，`;
    if (g) { const tm = main.t, gm = main.g; apa += `${esc(g)} × 時間交互作用${sig ? "顯著" : "不顯著"}，${I("F")}(${dfTxt(mt)}) = ${fx(mt.F)}, ${pEq(mt.p)}${lmmPrimary ? "" : `, 偏 ${I("η")}² = ${fr(mt.pe)}`}；時間主效果 ${I("F")}(${dfTxt(tm)}) = ${fx(tm.F)}, ${pEq(tm.p)}；${esc(g)}主效果 ${I("F")}(${dfTxt(gm)}) = ${fx(gm.F)}, ${pEq(gm.p)}。`; }
    else apa += `不同時間點的測量值${sig ? "有顯著差異" : "沒有顯著差異"}，${I("F")}(${dfTxt(mt)}) = ${fx(mt.F)}, ${pEq(mt.p)}${lmmPrimary ? "" : `, 偏 ${I("η")}² = ${fr(mt.pe)}`}。`;
    if (sigCh.length) apa += `Holm 校正後，${sigCh.map(c => `${g ? esc(c.l) + "從" : "從"}${esc(times[0])}到${esc(c.t)}${c.d > 0 ? "上升" : "下降"} ${fx(Math.abs(c.d))}（${pEq(c.pa)}）`).join("；")}。`;
    apa += `ICC = ${fr(L.icc)}。`;
    const headline = g ? (sig ? `各${esc(g)}隨時間的變化軌跡不同（交互作用顯著）。` : `各${esc(g)}隨時間的變化趨勢相近（交互作用不顯著）${main.t.p < 0.05 ? "；整體而言數值隨時間顯著改變" : ""}。`) : (sig ? `數值隨時間有顯著改變。` : `各時間點間無顯著差異。`);
    const idR = id ? rq(id) : "`.id`", idP = id ? pq(id) : '".id"';
    const gR = g ? rq(g) : "", tR = times.map(pq).join(", ");
    return {
      title: `重複測量與混合模型：${times.join(" → ")}${g ? `（依${g}分組）` : ""}`,
      vars: [...times, ...(g ? [g] : []), ...(id ? [id] : [])],
      headline: headline + (lmmPrimary && nPart ? `（以混合模型為主，保留 ${nPart} 位部分缺漏受試者）` : ""),
      n: L.ns, checks, tables,
      charts: [fig(svgLines(times, lv.map((l, j) => ({ name: l, m: em[j].map(e => e.m), lo: em[j].map(e => e.lo), hi: em[j].map(e => e.hi) })), "測量值"), "混合模型估計邊際平均數與 95% 信賴區間；滑過資料點可檢視精確值。")],
      apa, teach: "rm",
      code: {
        R: `library(tidyr)\n${id ? "" : "d$.id <- seq_len(nrow(d))\n"}long <- pivot_longer(d, cols = c(${tR}), names_to = "time", values_to = "score")\nlong$time <- factor(long$time, levels = c(${tR}))\n${g ? `long[[${pq(g)}]] <- factor(long[[${pq(g)}]])\n` : ""}afex::aov_ez(id = ${idP}, dv = "score", data = long, within = "time"${g ? `, between = ${pq(g)}` : ""})\nm <- lmerTest::lmer(score ~ ${g ? `${gR} * time` : "time"} + (1 | ${idR}), data = long,\n  contrasts = list(${g ? `${gR} = "contr.sum", ` : ""}time = "contr.sum"))\nanova(m)\nemmeans::emmeans(m, ~ ${g ? `${gR} * time` : "time"})\nperformance::icc(m)`,
        Python: `import pingouin as pg\nimport statsmodels.formula.api as smf\n${id ? "" : 'd[".id"] = range(len(d))\n'}long = d.melt(id_vars=[${idP}${g ? `, ${pq(g)}` : ""}], value_vars=[${tR}], var_name="time", value_name="score").dropna(subset=["score"])\n${g ? `print(pg.mixed_anova(data=long, dv="score", within="time", between=${pq(g)}, subject=${idP}, correction=True))` : `print(pg.rm_anova(data=long, dv="score", within="time", subject=${idP}, correction=True))`}\nm = smf.mixedlm(${pq(`score ~ ${g ? `C(${QQ(g)}, Sum) * ` : ""}C(time, Sum)`)}, long, groups=long[${idP}]).fit(reml=True)\nprint(m.summary())\n\n# Seaborn 出版級軌跡圖\nfig, ax = plt.subplots(figsize=(6.5, 4), dpi=300)\nsns.lineplot(data=long, x="time", y="score"${g ? `, hue=${pq(g)}` : ""}, marker="o", errorbar=("ci", 95), err_style="bars", ax=ax)\nsns.despine()\nplt.tight_layout(); plt.savefig("rm_plot.png", dpi=300)`,
        SPSS: `GLM ${times.join(" ")}${g ? ` BY ${g}` : ""}\n  /WSFACTOR=time ${K} Polynomial\n  /METHOD=SSTYPE(3)\n  /PRINT=DESCRIPTIVE ETASQ\n  /EMMEANS=TABLES(${g ? `${g}*time` : "time"})\n  /WSDESIGN=time${g ? `\n  /DESIGN=${g}` : ""}.\nVARSTOCASES /MAKE score FROM ${times.join(" ")} /INDEX=time.\nMIXED score${g ? ` BY ${g}` : ""} time\n  /FIXED=${g ? `${g} time ${g}*time` : "time"}\n  /RANDOM=INTERCEPT | SUBJECT(${id || "id"})\n  /METHOD=REML /PRINT=SOLUTION TESTCOV.`,
        Stata: `${id ? "" : "generate id = _n\n"}${g ? `encode ${g}, generate(${g}_n)\n` : ""}rename (${times.join(" ")}) (score${times.map((_, i) => i + 1).join(" score")})\nreshape long score, i(${id || "id"}) j(time)\nmixed score ${g ? `i.${g}_n##i.time` : "i.time"} || ${id || "id"}:, reml dfmethod(repeated)\ncontrast ${g ? `${g}_n##time` : "time"}\nmargins ${g ? `${g}_n#time` : "time"}\nmarginsplot`,
        SAS: `data long; set d;\n  array tt{${K}} ${times.map(sn).join(" ")};\n  do time = 1 to ${K}; score = tt{time}; output; end;\nrun;\nproc mixed data=long method=reml;\n  class ${id ? sn(id) : "_n_"} ${g ? sn(g) : ""} time;\n  model score = ${g ? `${sn(g)} time ${sn(g)}*time` : "time"} / ddfm=betwithin;\n  random intercept / subject=${id ? sn(id) : "_n_"};\n  lsmeans ${g ? `${sn(g)}*time` : "time"} / cl;\nrun;`
      }
    };
  },

  cfa(p) {
    const facs = (p.factors || []).map((f, i) => ({ name: String(f.name || "").trim() || `因素${i + 1}`, items: (f.items || []).filter(v => varType(v) === "num") })).filter(f => f.items.length);
    if (!facs.length) fail("請至少設定一個因素並勾選題項。");
    const all = facs.flatMap(f => f.items);
    if (new Set(all).size !== all.length) fail("同一個題項不能同時屬於兩個因素。");
    if (new Set(facs.map(f => f.name)).size !== facs.length) fail("因素名稱不能重複。");
    if (facs.length === 1 && all.length < 3) fail("只有一個因素時至少需要 3 個題項。");
    if (facs.some(f => f.items.length < 2)) fail("每個因素至少需要 2 個題項。");
    if (all.length > 40) fail("題項最多 40 個。");
    const rows = cases(all), N = rows.length, P = all.length;
    if (N < P + 5) fail(`完整作答 ${N} 筆，相對於 ${P} 個題項太少，無法估計。`);
    const X = all.map(v => rows.map(r => +r[v]));
    if (X.some(a => vari(a) === 0)) fail("有題項所有人的回答完全相同，請移除該題項。");
    const fit = cfaFit(X, facs.map(f => f.items.map(v => all.indexOf(v))));
    if (!fit) fail("模型無法收斂。請檢查因素設定或題項間相關性。");
    const { S: Sm, Sg, est, Fmin } = fit, M = facs.length;
    const chi = N * Fmin, df = P * (P + 1) / 2 - (2 * P + M * (M - 1) / 2);
    const chib = N * (sum(Sm.map((r, i) => Math.log(r[i]))) - fit.ldS), dfb = P * (P - 1) / 2;
    const pchi = df > 0 ? pChi(chi, df) : NaN;
    const rmsea = df > 0 ? Math.sqrt(Math.max(0, (chi - df) / (df * N))) : NaN;
    const lamFor = target => { if (df <= 0 || ncchiCdf(chi, df, 0) < target) return 0; let lo = 0, hi = Math.max(10, chi * 4); for (let i = 0; i < 80; i++) { const m = (lo + hi) / 2; if (ncchiCdf(chi, df, m) > target) lo = m; else hi = m; } return (lo + hi) / 2; };
    const rmLo = df > 0 ? Math.sqrt(lamFor(0.95) / (df * N)) : NaN, rmHi = df > 0 ? Math.sqrt(lamFor(0.05) / (df * N)) : NaN;
    const cfi = df > 0 ? 1 - Math.max(chi - df, 0) / Math.max(chib - dfb, chi - df, 1e-12) : NaN;
    const tli = df > 0 ? ((chib / dfb) - (chi / df)) / ((chib / dfb) - 1) : NaN;
    let sr = 0, cnt = 0;
    for (let i = 0; i < P; i++) for (let j = 0; j <= i; j++) { sr += (Sm[i][j] / Math.sqrt(Sm[i][i] * Sm[j][j]) - Sg[i][j] / Math.sqrt(Sg[i][i] * Sg[j][j])) ** 2; cnt++; }
    const srmr = Math.sqrt(sr / cnt);
    const std = est.lam.map((l, i) => l / Math.sqrt(Sg[i][i]));
    const R = Sm.map((r, i) => r.map((v, j) => v / Math.sqrt(Sm[i][i] * Sm[j][j])));
    const fstat = facs.map(f => {
      const ix = f.items.map(v => all.indexOf(v)), sl = sum(ix.map(i => est.lam[i])), st = sum(ix.map(i => est.th[i]));
      const pairs = []; ix.forEach((a, x) => ix.slice(x + 1).forEach(b => pairs.push(Math.abs(R[a][b]))));
      return { name: f.name, k: ix.length, omega: sl * sl / (sl * sl + st), ave: mean(ix.map(i => std[i] ** 2)), mono: mean(pairs), ix };
    });
    const level = !(df > 0) ? "na" : cfi >= 0.95 && rmsea <= 0.06 && srmr <= 0.08 ? "good" : cfi >= 0.9 && rmsea <= 0.08 && srmr <= 0.1 ? "ok" : "poor";
    const levelTxt = { good: "良好", ok: "可接受", poor: "不佳", na: "無法評估（剛好辨識）" }[level];
    const neg = all.filter((_, i) => std[i] < 0), low = all.filter((_, i) => std[i] >= 0 && std[i] < 0.5), hey = all.filter((_, i) => Math.abs(std[i]) > 0.995 || est.th[i] < 1e-4 * Sm[i][i]);
    const checks = [
      fit.conv ? { s: "ok", name: "收斂", text: "最大概似估計已收斂。" } : { s: "warn", name: "收斂", text: "估計可能未完全收斂，請以 R lavaan 交叉驗證。" },
      hey.length ? { s: "bad", name: "Heywood Case", text: `${hey.map(v => `「${esc(v)}」`).join("、")}標準化負荷量接近 1 或殘差變異趨近 0。` } : { s: "ok", name: "估計合理性", text: "無 Heywood case。" },
      neg.length ? { s: "bad", name: "負負荷量", text: `${neg.map(v => `「${esc(v)}」`).join("、")}負荷量為負，疑似反向題，請先至資料頁反向計分。` } : low.length ? { s: "warn", name: "負荷量偏低", text: `${low.map(v => `「${esc(v)}」`).join("、")}標準化負荷量低於 .50。` } : { s: "ok", name: "負荷量", text: "所有標準化負荷量皆 ≥ .50。" },
      { s: level === "good" ? "ok" : level === "ok" ? "warn" : level === "na" ? "info" : "bad", name: "模型適配", text: level === "na" ? "自由度為 0（飽和模型），無法評估適配度。" : `CFI = ${fr(cfi)}、TLI = ${fr(tli)}、RMSEA = ${fr(rmsea)}、SRMR = ${fr(srmr)}，整體適配${levelTxt}。` },
      ...fstat.map(f => ({ s: f.ave >= 0.5 && f.omega >= 0.7 ? "ok" : "warn", name: `收斂效度：${f.name}`, text: `ω = ${fr(f.omega)}、AVE = ${fr(f.ave)}。` })),
      N < 200 ? { s: N < 100 ? "warn" : "info", name: "樣本數", text: `N = ${N}。CFA 一般建議至少 200 人。` } : { s: "ok", name: "樣本數", text: `N = ${N}。` }
    ];
    const corrRows = [];
    if (M > 1) for (let a = 0; a < M; a++) for (let b = a + 1; b < M; b++) {
      const phi = est.Phi[a][b], het = []; fstat[a].ix.forEach(i => fstat[b].ix.forEach(j => het.push(Math.abs(R[i][j]))));
      const htmt = mean(het) / Math.sqrt(fstat[a].mono * fstat[b].mono);
      const fl = Math.sqrt(fstat[a].ave) > Math.abs(phi) && Math.sqrt(fstat[b].ave) > Math.abs(phi);
      corrRows.push({ cells: [`${esc(fstat[a].name)} ↔ ${esc(fstat[b].name)}`, fr(phi), fr(htmt), fl ? "通過" : "未通過"], cls: htmt >= 0.85 || !fl ? "hl" : "" });
    }
    const fitT = tbl(["指標", "值", "參考標準"], [[`${I("χ")}²(${df})`, df > 0 ? `${fx(chi)}，${I("p")} ${fp(pchi).startsWith("<") ? fp(pchi) : "= " + fp(pchi)}` : "—", "僅供參考"], ["CFI", fr(cfi), "≥ .95 良好、≥ .90 可接受"], ["TLI", fr(tli), "≥ .95 良好"], ["RMSEA [90% CI]", df > 0 ? `${fr(rmsea)} [${fr(rmLo)}, ${fr(rmHi)}]` : "—", "≤ .06 良好、≤ .08 可接受"], ["SRMR", fr(srmr), "≤ .08 良好"], [I("N"), N, "建議 ≥ 200"]], { cap: "模型適配度（最大概似法）", leftCols: [2] });
    const loadT = tbl(["因素", "題項", I("λ"), I("SE"), I("z"), I("p"), "標準化 " + I("λ"), I("R") + "²"], facs.flatMap(f => f.items.map((v, k) => { const i = all.indexOf(v), z = est.lam[i] / fit.seLam[i]; return { cells: [k ? "" : esc(f.name), esc(v), fx(est.lam[i], 3), fx(fit.seLam[i], 3), fx(z), fp(2 * (1 - ncdf(Math.abs(z)))), fr(std[i]), fr(std[i] ** 2)], cls: std[i] < 0.5 ? "hl" : "" }; })), { cap: "因素負荷量", leftCols: [1] });
    const relT = tbl(["因素", "題數", "McDonald's " + I("ω"), "AVE", "√AVE"], fstat.map(f => [esc(f.name), f.k, fr(f.omega), fr(f.ave), fr(Math.sqrt(f.ave))]), { cap: "組成信度與收斂效度" });
    const tables = [fitT, loadT, relT]; if (corrRows.length) tables.push(tbl(["因素", "因素相關 " + I("φ"), "HTMT", "Fornell–Larcker"], corrRows, { cap: "區辨效度" }));
    const apa = `以最大概似法進行驗證性因素分析（${I("N")} = ${N}），${M} 因素模型的適配${levelTxt}${df > 0 ? `，${I("χ")}²(${df}) = ${fx(chi)}, ${pEq(pchi)}, CFI = ${fr(cfi)}, TLI = ${fr(tli)}, RMSEA = ${fr(rmsea)}, 90% CI [${fr(rmLo)}, ${fr(rmHi)}], SRMR = ${fr(srmr)}` : ""}。標準化因素負荷量介於 ${fr(Math.min(...std))} 至 ${fr(Math.max(...std))}；${fstat.map(f => `${esc(f.name)}的 McDonald's ${I("ω")} = ${fr(f.omega)}、AVE = ${fr(f.ave)}`).join("；")}。`;
    const lav = facs.map((f, k) => `  F${k + 1} =~ ${f.items.join(" + ")}   # ${f.name}`).join("\n");
    return {
      title: `驗證性因素分析：${facs.map(f => f.name).join("、")}`, vars: all,
      headline: `${M} 因素模型適配${levelTxt}${df > 0 ? `（CFI = ${fr(cfi)}、RMSEA = ${fr(rmsea)}、SRMR = ${fr(srmr)}）` : ""}。${neg.length ? `「${neg.map(esc).join("、")}」負荷量為負，疑似反向題。` : ""}`,
      n: N, checks, tables,
      charts: [fig(svgItemR(all, std, 0.5, "標準化因素負荷量"), "虛線為 .50 參考線；紅色為負值（疑似反向題），橘色為低於 .50。")],
      apa, teach: "cfa",
      code: {
        R: `library(lavaan)\nmodel <- '\n${lav}\n'\nfit <- cfa(model, data = d, std.lv = TRUE, missing = "listwise")\nsummary(fit, fit.measures = TRUE, standardized = TRUE)\nsemTools::compRelSEM(fit)\nsemTools::AVE(fit)`,
        Python: `import semopy\ndesc = """\n${facs.map((f, k) => `F${k + 1} =~ ${f.items.join(" + ")}`).join("\n")}\n"""\nm = semopy.Model(desc)\nm.fit(d[[${all.map(pq).join(", ")}]].dropna())\nprint(semopy.calc_stats(m).T)\nprint(m.inspect(std_est=True))`,
        SPSS: `* SPSS Statistics 本身沒有 CFA，請改用 IBM SPSS AMOS 或 R lavaan。`,
        Stata: `sem ${facs.map((f, k) => `(F${k + 1} -> ${f.items.join(" ")})`).join(" ")}, latent(${facs.map((_, k) => `F${k + 1}`).join(" ")}) standardized\nestat gof, stats(all)`,
        SAS: `proc calis data=d method=ml;\n  factor\n${facs.map((f, k) => `    F${k + 1} ===> ${f.items.map(sn).join(" ")}`).join(",\n")};\n  pvar ${facs.map((_, k) => `F${k + 1} = 1.`).join(", ")};\nrun;`
      }
    };
  },

  reliab(p) {
    const items = p.items || []; if (items.length < 2) fail("請至少勾選 2 個題項。");
    if (items.some(v => varType(v) !== "num")) fail("題項必須是數值變數。");
    const rows = cases(items), n = rows.length, k = items.length; if (n < 5) fail("完整作答少於 5 筆。");
    const M = items.map(v => rows.map(r => +r[v]));
    const alphaOf = cols => { const kk = cols.length; const t = cols[0].map((_, i) => sum(cols.map(c => c[i]))); const vt = vari(t); return vt > 0 ? kk / (kk - 1) * (1 - sum(cols.map(vari)) / vt) : NaN; };
    const a = alphaOf(M), df1 = n - 1, df2 = (n - 1) * (k - 1);
    const lo = 1 - (1 - a) * qF(0.975, df1, df2), hi = 1 - (1 - a) * qF(0.025, df1, df2);
    const tot = rows.map((_, i) => sum(M.map(c => c[i])));
    const st = items.map((v, j) => { const rest = tot.map((t, i) => t - M[j][i]); return { v, m: mean(M[j]), s: sd(M[j]), rit: pearson(M[j], rest), del: k > 2 ? alphaOf(M.filter((_, i) => i !== j)) : NaN }; });
    const rs = []; for (let i = 0; i < k; i++) for (let j = i + 1; j < k; j++) rs.push(pearson(M[i], M[j]));
    const mir = mean(rs), lvl = a >= 0.9 ? "極佳" : a >= 0.8 ? "良好" : a >= 0.7 ? "可接受" : a >= 0.6 ? "勉強" : "不佳";
    const neg = st.filter(s => s.rit < 0), low = st.filter(s => s.rit >= 0 && s.rit < 0.3), better = st.filter(s => s.del > a + 0.02);
    const checks = [
      neg.length ? { s: "bad", name: "疑似反向題", text: `${neg.map(s => `「${esc(s.v)}」`).join("、")}與總分呈負相關（${neg.map(s => fr(s.rit)).join("、")}），請先至「資料匯入」反向計分。` } : { s: "ok", name: "反向題檢查", text: "所有題項皆與總分呈正相關。" },
      low.length ? { s: "warn", name: "鑑別力偏低", text: `${low.map(s => `「${esc(s.v)}」`).join("、")}校正後項目總分相關 < .30。` } : { s: "ok", name: "鑑別力", text: "所有題項校正後項目總分相關皆 ≥ .30。" },
      better.length ? { s: "warn", name: "刪題後 α 提高", text: `刪除${better.map(s => `「${esc(s.v)}」（α → ${fr(s.del)}）`).join("、")}後 α 明顯提高。` } : { s: "ok", name: "刪題後 α", text: "刪除任一題皆不會顯著提高 α。" },
      { s: "info", name: "題數與樣本", text: `${k} 題、${n} 筆完整作答（排除 ${S.rows.length - n} 筆缺失）。` }
    ];
    let om = null;
    if (k >= 3) { const cf = cfaFit(M, [items.map((_, i) => i)]); if (cf) { const sl = sum(cf.est.lam), sth = sum(cf.est.th); om = sl * sl / (sl * sl + sth); } }
    const sumT = tbl(["指標", "值"], [["Cronbach's " + I("α"), fr(a)], ["95% CI（Feldt）", `[${fr(lo)}, ${fr(hi)}]`], ["McDonald's " + I("ω") + "（單因素）", om == null ? "需 3 題以上" : fr(om)], ["平均題間相關", fr(mir)], ["題數", k], [I("n"), n]], { cap: "信度摘要" });
    const itT = tbl(["題項", I("M"), I("SD"), "校正後項目總分相關", "刪除後 " + I("α")], st.map(s => ({ cells: [esc(s.v), fx(s.m), fx(s.s), fr(s.rit), isFinite(s.del) ? fr(s.del) : "—"], cls: s.rit < 0 ? "hl" : "" })), { cap: "題項分析" });
    const apa = `${k} 個題項的內部一致性信度 Cronbach's ${I("α")} = ${fr(a)}, 95% CI [${fr(lo)}, ${fr(hi)}]${om != null ? `，McDonald's ${I("ω")} = ${fr(om)}` : ""}（${I("n")} = ${n}），屬${lvl}。`;
    return {
      title: `信度分析：${items.join("、")}`, vars: items,
      headline: `${k} 個題項的 Cronbach's α = ${fr(a)}，屬${lvl}。${neg.length ? `但「${neg.map(s => esc(s.v)).join("、")}」疑似反向題，請先反向計分。` : ""}`,
      n, checks, tables: [sumT, itT],
      charts: [fig(svgItemR(items, st.map(s => s.rit)), "虛線為 .30 參考線；紅色為負相關（疑似反向題）。")],
      apa, teach: "reliab",
      fixes: neg.length ? [{ kind: "reverse-rerun", items: neg.map(s => s.v), label: `✦ 智慧糾錯：自動反向計分「${neg.map(s => s.v).join("、")}」並重新計算信度` }] : [],
      code: {
        R: `psych::alpha(d[c(${items.map(pq).join(", ")})], check.keys = FALSE)\npsych::omega(d[c(${items.map(pq).join(", ")})])`,
        Python: `import pingouin as pg\nprint(pg.cronbach_alpha(data=d[[${items.map(pq).join(", ")}]].dropna()))\n\n# Seaborn 題項相關熱圖\nsns.heatmap(d[[${items.map(pq).join(", ")}]].corr(), annot=True, cmap="vlag", vmin=-1, vmax=1)\nplt.tight_layout(); plt.savefig("reliability_heatmap.png", dpi=300)`,
        SPSS: `RELIABILITY /VARIABLES=${items.join(" ")}\n  /SCALE('量表') ALL /MODEL=ALPHA /STATISTICS=DESCRIPTIVE CORR /SUMMARY=TOTAL.`,
        Stata: `alpha ${items.join(" ")}, item asis`,
        SAS: `proc corr data=d alpha nomiss; var ${items.map(sn).join(" ")}; run;`
      }
    };
  },

  ancova(p) {
    const { y, g } = p, covs = (p.covs || []).filter(c => c !== y && c !== g);
    if (!y || !g) fail("請選擇依變數與分組變數。");
    if (!covs.length) fail("請至少勾選一個共變數（例如基準期數值）。");
    if (covs.some(c => varType(c) !== "num")) fail("共變數必須是數值變數。");
    const rows = cases([y, g, ...covs]), lv = levels(g, rows), k = lv.length, n = rows.length;
    if (k < 2) fail(`「${g}」只有 ${k} 個類別，無法比較。`);
    if (k > 12) fail(`「${g}」類別過多（${k} 類）。`);
    if (lv.some(l => rows.filter(r => r[g] === l).length < 3)) fail("每組至少需要 3 筆有效資料。");
    const Y = rows.map(r => +r[y]), cm = covs.map(c => mean(rows.map(r => +r[c])));
    const dum = r => lv.slice(1).map(l => (r[g] === l ? 1 : 0)), cv = r => covs.map(c => +r[c]);
    const Xf = rows.map(r => [1, ...dum(r), ...cv(r)]), Xr = rows.map(r => [1, ...cv(r)]);
    const ff = ols(Xf, Y), fr0 = ols(Xr, Y); if (!ff || !fr0) fail("共變數完全共線，無法估計。");
    const sse = e => sum(e.map(x => x * x)), SSEf = sse(ff.res), SSEr = sse(fr0.res), dff = n - Xf[0].length; if (dff < 2) fail("樣本太少。");
    const mse = SSEf / dff, df1 = k - 1, F = ((SSEr - SSEf) / df1) / mse, Fp = pF(F, df1, dff), peta = (SSEr - SSEf) / (SSEr - SSEf + SSEf);
    const covTests = covs.map((c, j) => { const ix = k + j, se = Math.sqrt(mse * ff.Xi[ix][ix]), t = ff.b[ix] / se; return { c, b: ff.b[ix], F: t * t, p: pT2(t, dff), pe: t * t / (t * t + dff) }; });
    const Xi2 = rows.map(r => { const dm = dum(r), c = cv(r), inter = []; dm.forEach(a => c.forEach(b => inter.push(a * b))); return [1, ...dm, ...c, ...inter]; });
    const fi = ols(Xi2, Y); let slope = null;
    if (fi) { const SSEi = sse(fi.res), q = (k - 1) * covs.length, dfi = n - Xi2[0].length; if (dfi > 0) { const Fi = ((SSEf - SSEi) / q) / (SSEi / dfi); slope = { F: Fi, df1: q, df2: dfi, p: pF(Fi, q, dfi) }; } }
    const x0 = i => [1, ...lv.slice(1).map((_, j) => (j === i - 1 ? 1 : 0)), ...cm];
    const quad = c => Math.sqrt(mse * dot(c, ff.Xi.map(row => dot(row, c)))), q975 = qt(0.975, dff);
    const adj = lv.map((l, i) => { const x = x0(i), mm = dot(x, ff.b), se = quad(x), grp = rows.filter(r => r[g] === l).map(r => +r[y]); return { l, m: mm, se, lo: mm - q975 * se, hi: mm + q975 * se, raw: mean(grp), n: grp.length }; });
    const pairs = []; for (let i = 0; i < k; i++) for (let j = i + 1; j < k; j++) pairs.push([i, j]);
    const pw = pairs.map(([i, j]) => { const c = x0(i).map((v, t) => v - x0(j)[t]), diff = dot(c, ff.b), se = quad(c), t = diff / se; return { i, j, diff, t, p: pT2(t, dff) }; });
    const padj = holm(pw.map(x => x.p));
    const resG = lv.map(l => ff.res.filter((_, i) => rows[i][g] === l)), lev = levene(resG);
    const checks = [
      normCheck(ff.res, "殘差"),
      lev.p < 0.05 ? { s: "warn", name: "變異數同質性", text: `殘差 Levene 檢定 ${I("F")}(${lev.df1}, ${lev.df2}) = ${fx(lev.F)}，${pEq(lev.p)}。` } : { s: "ok", name: "變異數同質性", text: `殘差 Levene 檢定 ${I("F")}(${lev.df1}, ${lev.df2}) = ${fx(lev.F)}，${pEq(lev.p)}。` },
      slope ? (slope.p < 0.05 ? { s: "bad", name: "迴歸斜率同質性", text: `分組 × 共變數交互作用 ${I("F")}(${slope.df1}, ${slope.df2}) = ${fx(slope.F)}，${pEq(slope.p)}，各組斜率不同。` } : { s: "ok", name: "迴歸斜率同質性", text: `分組 × 共變數交互作用 ${I("F")}(${slope.df1}, ${slope.df2}) = ${fx(slope.F)}，${pEq(slope.p)}，符合前提。` }) : { s: "info", name: "迴歸斜率同質性", text: "樣本不足。" },
      ...covs.map(c => { const r = anovaCore(lv.map(l => rows.filter(x => x[g] === l).map(x => +x[c]))); return r.p < 0.05 ? { s: "warn", name: `起始差異：${c}`, text: `各組在${esc(c)}起始點有差異（${pEq(r.p)}）。` } : { s: "ok", name: `起始差異：${c}`, text: `各組在${esc(c)}起始點無顯著差異（${pEq(r.p)}）。` }; })
    ];
    const covNote = covs.map((c, j) => `${esc(c)} = ${fx(cm[j])}`).join("、");
    const at = tbl(["組別", I("n"), "原始 " + I("M"), "調整後 " + I("M"), I("SE"), "95% CI"], adj.map(a => [esc(a.l), a.n, fx(a.raw), fx(a.m), fx(a.se), `[${fx(a.lo)}, ${fx(a.hi)}]`]), { cap: "調整後邊際平均數", note: `共變數固定於平均數（${covNote}）。` });
    const ft2 = tbl(["來源", I("F"), I("df"), I("p"), "偏 " + I("η") + "²"], [{ cells: [esc(g), fx(F), `${df1}, ${dff}`, fp(Fp), fr(peta)], cls: "hl" }, ...covTests.map(c => [esc(c.c) + "（共變數）", fx(c.F), `1, ${dff}`, fp(c.p), fr(c.pe)])], { cap: "共變數分析（Type III SS）" });
    const pt = tbl(["比較", "調整後差異", I("t"), "原始 " + I("p"), "Holm " + I("p")], pw.map((x, i) => ({ cells: [`${esc(lv[x.i])} − ${esc(lv[x.j])}`, fx(x.diff), fx(x.t), fp(x.p), fp(padj[i])], cls: padj[i] < 0.05 ? "hl" : "" })), { cap: "調整後兩兩比較（Holm 校正）" });
    const sig = Fp < 0.05;
    const sigPairs = pw.map((x, i) => ({ ...x, pa: padj[i] })).filter(x => x.pa < 0.05).map(x => { const hiI = x.diff > 0; return `${esc(lv[hiI ? x.i : x.j])}高於${esc(lv[hiI ? x.j : x.i])}（${pEq(x.pa)}）`; });
    let apa = `控制${covs.map(esc).join("、")}後，不同${esc(g)}的${esc(y)}${sig ? "仍有顯著差異" : "沒有顯著差異"}，${I("F")}(${df1}, ${dff}) = ${fx(F)}, ${pEq(Fp)}, 偏 ${I("η")}² = ${fr(peta)}。調整後平均數為：${adj.map(a => `${esc(a.l)} ${fx(a.m)}`).join("、")}。`;
    if (sig) apa += sigPairs.length ? `Holm 校正兩兩比較顯示：${sigPairs.join("；")}。` : "但 Holm 校正後無單一配對達顯著。";
    return {
      title: `共變數分析：${y} × ${g}（控制 ${covs.join("、")}）`, vars: [y, g, ...covs],
      headline: `控制${covs.map(esc).join("、")}後，各${esc(g)}的${esc(y)}${sig ? "有顯著差異" : "未達顯著差異"}（偏 η² = ${fr(peta)}）。`,
      n, checks, tables: [at, ft2, pt],
      charts: [fig(svgMeans(lv, adj.map(a => a.m), adj.map(a => a.lo), adj.map(a => a.hi), adj.map(a => a.raw), y, g), "實心點為調整後平均數與 95% CI；空心點為未調整原始平均數。")],
      apa, teach: "ancova",
      code: {
        R: `d[[${pq(g)}]] <- factor(d[[${pq(g)}]])\noptions(contrasts = c("contr.sum", "contr.poly"))\nm <- lm(${rq(y)} ~ ${covs.map(rq).join(" + ")} + ${rq(g)}, data = d)\ncar::Anova(m, type = 3)\nemmeans::emmeans(m, pairwise ~ ${rq(g)}, adjust = "holm")`,
        Python: `import pingouin as pg\nprint(pg.ancova(data=d, dv=${pq(y)}, covar=[${covs.map(pq).join(", ")}], between=${pq(g)}))\n\n# Seaborn 迴歸斜率與組別散佈圖\nsns.lmplot(data=d, x=${pq(covs[0])}, y=${pq(y)}, hue=${pq(g)}, height=4.5, aspect=1.3)\nplt.savefig("ancova_plot.png", dpi=300)`,
        SPSS: `UNIANOVA ${y} BY ${g} WITH ${covs.join(" ")}\n  /METHOD=SSTYPE(3)\n  /EMMEANS=TABLES(${g}) WITH(${covs.map(c => c + "=MEAN").join(" ")}) COMPARE ADJ(BONFERRONI)\n  /PRINT=ETASQ HOMOGENEITY PARAMETER.`,
        Stata: `encode ${g}, generate(${g}_n)\nregress ${y} i.${g}_n ${covs.join(" ")}\ntestparm i.${g}_n\nmargins ${g}_n`,
        SAS: `proc glm data=d;\n  class ${sn(g)};\n  model ${sn(y)} = ${sn(g)} ${covs.map(sn).join(" ")} / solution ss3 effectsize;\n  lsmeans ${sn(g)} / pdiff adjust=bon cl;\nrun;`
      }
    };
  },

  desc(p) {
    const vars = p.vars || []; if (!vars.length) fail("請至少勾選一個變數。");
    const nums = vars.filter(v => varType(v) === "num"), cats = vars.filter(v => varType(v) === "cat");
    const N = S.rows.length, checks = [], tables = [], charts = [], apa = [];
    if (nums.length) {
      const rows = nums.map(v => {
        const a = cases([v]).map(r => +r[v]), miss = N - a.length;
        if (a.length > 1) { checks.push(normCheck(a, v)); const oc = outlierCheck(a, v); if (oc.s !== "ok") checks.push(oc); }
        if (miss) checks.push({ s: "info", name: `缺失值：${v}`, text: `${miss} 筆缺失（${fx(100 * miss / N, 1)}%）。` });
        if (a.length > 1) apa.push(`${v}（${I("M")} = ${fx(mean(a))}, ${I("SD")} = ${fx(sd(a))}）`);
        return a.length ? [esc(v), a.length, miss, fx(mean(a)), fx(sd(a)), fx(quant(a, 0.5)), fx(quant(a, 0.75) - quant(a, 0.25)), fx(Math.min(...a)), fx(Math.max(...a)), fx(skewness(a)), fx(kurtosis(a))] : [esc(v), 0, miss, "—", "—", "—", "—", "—", "—", "—", "—"];
      });
      tables.push(tbl(["變數", I("n"), "缺失", I("M"), I("SD"), I("Mdn"), "IQR", "最小", "最大", "偏態", "峰度"], rows, { cap: "數值變數描述統計" }));
      nums.slice(0, 4).forEach(v => { const a = cases([v]).map(r => +r[v]); if (a.length > 2) charts.push(fig(svgHist(a, v))); });
    }
    if (cats.length) {
      const rows = [];
      cats.forEach(v => {
        const rs = cases([v]), lv = levels(v, rs), tot = rs.length;
        lv.forEach((l, i) => { const c = rs.filter(r => r[v] === l).length; rows.push([i ? "" : esc(v), esc(l), c, fx(100 * c / tot, 1) + "%"]); });
        if (N - tot) rows.push(["", "（缺失）", N - tot, "—"]);
        if (lv.length > 15) checks.push({ s: "info", name: `類別過多：${v}`, text: `有 ${lv.length} 個類別，可能是受試者編號。` });
      });
      tables.push(tbl(["變數", "類別", "次數", "有效百分比"], rows, { cap: "類別變數次數分配", leftCols: [1] }));
      cats.slice(0, 2).forEach(v => { const rs = cases([v]), lv = levels(v, rs); if (lv.length <= 15) charts.push(fig(svgBars(lv, lv.map(l => rs.filter(r => r[v] === l).length), v))); });
    }
    return {
      title: "描述統計", vars,
      headline: `${vars.length} 個變數摘要（總樣本 N = ${N}）。${checks.some(c => c.s === "bad" || c.s === "warn") ? "部分變數有偏態、極端值或缺失，請留意下方診斷。" : "資料分布無明顯異常。"}`,
      n: N, checks, tables, charts,
      apa: `本研究共納入 ${N} 筆資料。${apa.length ? apa.join("；") + "。" : ""}`, teach: "desc",
      code: {
        R: `${nums.length ? `psych::describe(d[c(${nums.map(pq).join(", ")})])\n` : ""}${cats.map(c => `table(d[[${pq(c)}]], useNA = "ifany")`).join("\n")}`,
        Python: `${nums.length ? `print(d[[${nums.map(pq).join(", ")}]].describe())\nprint(d[[${nums.map(pq).join(", ")}]].agg(["skew", "kurt"]))\n# Seaborn 分布圖\nsns.histplot(data=d, x=${pq(nums[0])}, kde=True)\nplt.tight_layout(); plt.savefig("dist.png", dpi=300)\n` : ""}${cats.map(c => `print(d[${pq(c)}].value_counts(dropna=False))`).join("\n")}`,
        SPSS: `${nums.length ? `DESCRIPTIVES VARIABLES=${nums.join(" ")} /STATISTICS=MEAN STDDEV MIN MAX SKEWNESS KURTOSIS.\n` : ""}${cats.length ? `FREQUENCIES VARIABLES=${cats.join(" ")}.` : ""}`,
        Stata: `${nums.length ? `summarize ${nums.join(" ")}, detail\n` : ""}${cats.map(c => `tabulate ${c}, missing`).join("\n")}`,
        SAS: `${nums.length ? `proc means data=d n nmiss mean std median qrange min max skew kurt; var ${nums.map(sn).join(" ")}; run;\n` : ""}${cats.length ? `proc freq data=d; tables ${cats.map(sn).join(" ")} / missing; run;` : ""}`
      }
    };
  },

  ttest(p) {
    const { y, g } = p; if (!y || !g) fail("請選擇依變數與分組變數。");
    const rows = cases([y, g]), lv = levels(g, rows);
    if (lv.length !== 2) fail(`「${g}」有 ${lv.length} 個類別。獨立樣本 t 檢定需剛好兩組；三組以上請改用 ANOVA。`);
    const a = rows.filter(r => r[g] === lv[0]).map(r => +r[y]), b = rows.filter(r => r[g] === lv[1]).map(r => +r[y]);
    if (a.length < 2 || b.length < 2) fail("每組至少需要 2 筆有效資料。");
    const w = welchT(a, b), st = studentT(a, b), lev = levene([a, b]), mw = mannW(a, b), es = hedges(a, b);
    const nc = [normCheck(a, lv[0]), normCheck(b, lv[1])], nonpar = nc.some(c => c.fail);
    const checks = [...nc,
      lev.p < 0.05 ? { s: "warn", name: "變異數同質性", text: `Levene 檢定（中位數）${I("F")}(${lev.df1}, ${lev.df2}) = ${fx(lev.F)}，${pEq(lev.p)}，已由預設 Welch t 檢定處理。` } : { s: "ok", name: "變異數同質性", text: `Levene 檢定（中位數）${I("F")}(${lev.df1}, ${lev.df2}) = ${fx(lev.F)}，${pEq(lev.p)}。` },
      outlierCheck([...a, ...b], y),
      { s: "info", name: "獨立性", text: "請確認兩組為獨立受試者；同一人前後測請用成對 t 檢定。" }
    ];
    const ca = meanCI(a), cb = meanCI(b);
    const desc = tbl(["組別", I("n"), I("M"), I("SD"), I("Mdn"), "95% CI"], [[esc(lv[0]), a.length, fx(mean(a)), fx(sd(a)), fx(quant(a, 0.5)), `[${fx(ca[0])}, ${fx(ca[1])}]`], [esc(lv[1]), b.length, fx(mean(b)), fx(sd(b)), fx(quant(b, 0.5)), `[${fx(cb[0])}, ${fx(cb[1])}]`]], { cap: `各組${esc(y)}描述統計` });
    const tests = tbl(["檢定", "統計量", I("df"), I("p"), "效果量"], [
      { cells: [`Welch t 檢定${!nonpar ? ' <span class="pill main">主要結果</span>' : ""}`, `${I("t")} = ${fx(w.t)}`, fx(w.df, 1), fp(w.p), `${I("g")} = ${fx(es.g)} [${fx(es.lo)}, ${fx(es.hi)}]`], cls: !nonpar ? "hl" : "" },
      ["Student t 檢定（等變異）", `${I("t")} = ${fx(st.t)}`, st.df, fp(st.p), "—"],
      { cells: [`Mann-Whitney U${nonpar ? ' <span class="pill main">主要結果</span>' : ""}`, `${I("U")} = ${fx(mw.U, 1)}, ${I("z")} = ${fx(mw.z)}`, "—", fp(mw.p), `${I("r")} = ${fr(mw.r)}`], cls: nonpar ? "hl" : "" }
    ], { cap: "檢定結果", leftCols: [1], note: `平均差異（${esc(lv[0])} − ${esc(lv[1])}）= ${fx(w.diff)}，95% CI [${fx(w.diff - qt(0.975, w.df) * w.se)}, ${fx(w.diff + qt(0.975, w.df) * w.se)}]。` });
    let apa, headline;
    if (!nonpar) {
      const sig = w.p < 0.05;
      apa = `獨立樣本 Welch ${I("t")} 檢定顯示，${esc(lv[0])}組（${I("M")} = ${fx(mean(a))}, ${I("SD")} = ${fx(sd(a))}）與${esc(lv[1])}組（${I("M")} = ${fx(mean(b))}, ${I("SD")} = ${fx(sd(b))}）在${esc(y)}上${sig ? "有顯著差異" : "未達顯著差異"}，${I("t")}(${fx(w.df, 1)}) = ${fx(w.t)}, ${pEq(w.p)}, Hedges' ${I("g")} = ${fx(es.g)}, 95% CI [${fx(es.lo)}, ${fx(es.hi)}]，屬${magD(es.g)}效果。`;
      headline = sig ? `${esc(lv[0])}組與${esc(lv[1])}組的${esc(y)}有顯著差異，平均相差 ${fx(Math.abs(w.diff))}，屬${magD(es.g)}效果。` : `${esc(lv[0])}組與${esc(lv[1])}組的${esc(y)}未達顯著差異（平均差 ${fx(Math.abs(w.diff))}）。`;
    } else {
      const sig = mw.p < 0.05;
      apa = `由於資料偏離常態且樣本小，採 Mann-Whitney ${I("U")} 檢定。${esc(lv[0])}組（${I("Mdn")} = ${fx(quant(a, 0.5))}）與${esc(lv[1])}組（${I("Mdn")} = ${fx(quant(b, 0.5))}）在${esc(y)}上${sig ? "有顯著差異" : "未達顯著差異"}，${I("U")} = ${fx(mw.U, 1)}, ${I("z")} = ${fx(mw.z)}, ${pEq(mw.p)}, ${I("r")} = ${fr(mw.r)}。`;
      headline = `資料偏離常態，以 Mann-Whitney U 為主：兩組${sig ? "有" : "無"}顯著差異。`;
    }
    return {
      title: `獨立樣本 t 檢定：${y} × ${g}`, vars: [y, g], headline, n: rows.length, checks, tables: [desc, tests],
      charts: [fig(svgGroups([a, b], lv, y, g), "箱形圖顯示中位數與 IQR；菱形與線段為平均數與 95% CI；較大的實心點為極端值。")],
      apa, teach: "ttest", plan: planLine(nT(es.g, false), `g = ${fx(es.g)}`, "每組"),
      code: {
        R: `t.test(${rq(y)} ~ ${rq(g)}, data = d, var.equal = FALSE)\nwilcox.test(${rq(y)} ~ ${rq(g)}, data = d, exact = FALSE, correct = TRUE)\ncar::leveneTest(${rq(y)} ~ factor(${rq(g)}), data = d, center = median)\neffectsize::hedges_g(${rq(y)} ~ ${rq(g)}, data = d)`,
        Python: `a = d.loc[d[${pq(g)}] == ${pq(lv[0])}, ${pq(y)}].dropna()\nb = d.loc[d[${pq(g)}] == ${pq(lv[1])}, ${pq(y)}].dropna()\nprint(stats.ttest_ind(a, b, equal_var=False))\nprint(stats.mannwhitneyu(a, b, alternative="two-sided"))\nprint(stats.levene(a, b, center="median"))\n\n# Seaborn 出版級箱形＋散點圖\nfig, ax = plt.subplots(figsize=(5.5, 4), dpi=300)\nsns.boxplot(data=d, x=${pq(g)}, y=${pq(y)}, width=0.45, showfliers=False, ax=ax)\nsns.stripplot(data=d, x=${pq(g)}, y=${pq(y)}, alpha=0.65, jitter=True, ax=ax)\nsns.despine(); plt.tight_layout(); plt.savefig("ttest_plot.png", dpi=300)`,
        SPSS: `T-TEST GROUPS=${g}('${lv[0]}' '${lv[1]}') /VARIABLES=${y} /ES DISPLAY(TRUE) /CRITERIA=CI(.95).\nNPAR TESTS /M-W=${y} BY ${g}('${lv[0]}' '${lv[1]}').`,
        Stata: `encode ${g}, generate(${g}_n)\nttest ${y}, by(${g}_n) unequal\nranksum ${y}, by(${g}_n)\nesize twosample ${y}, by(${g}_n) hedgesg`,
        SAS: `proc ttest data=d cochran; class ${sn(g)}; var ${sn(y)}; run;\nproc npar1way data=d wilcoxon; class ${sn(g)}; var ${sn(y)}; run;`
      }
    };
  },

  paired(p) {
    const { x1, x2 } = p; if (!x1 || !x2) fail("請選擇兩次測量的變數。"); if (x1 === x2) fail("兩次測量必須是不同變數。");
    const rows = cases([x1, x2]); if (rows.length < 3) fail("有效配對少於 3 筆。");
    const a = rows.map(r => +r[x1]), b = rows.map(r => +r[x2]), d = b.map((v, i) => v - a[i]), n = d.length;
    const md = mean(d), sdd = sd(d), se = sdd / Math.sqrt(n), t = md / se, df = n - 1, pv = pT2(t, df), q = qt(0.975, df);
    const dz = md / sdd, sez = Math.sqrt(1 / n + dz * dz / (2 * n)), wx = wilcoxonSR(d);
    const nc = normCheck(d, `差異分數（${x2} − ${x1}）`), nonpar = nc.fail;
    const checks = [nc, outlierCheck(d, "差異分數"), { s: "info", name: "配對數", text: `共 ${n} 組完整配對（排除 ${S.rows.length - n} 筆缺失）。` }];
    const desc = tbl(["測量", I("n"), I("M"), I("SD"), I("Mdn")], [[esc(x1), n, fx(mean(a)), fx(sd(a)), fx(quant(a, 0.5))], [esc(x2), n, fx(mean(b)), fx(sd(b)), fx(quant(b, 0.5))], [`差異（${esc(x2)} − ${esc(x1)}）`, n, fx(md), fx(sdd), fx(quant(d, 0.5))]], { cap: "描述統計" });
    const tests = tbl(["檢定", "統計量", I("df"), I("p"), "效果量"], [
      { cells: [`成對 t 檢定${!nonpar ? ' <span class="pill main">主要結果</span>' : ""}`, `${I("t")} = ${fx(t)}`, df, fp(pv), `${I("d")}<sub>z</sub> = ${fx(dz)} [${fx(dz - 1.96 * sez)}, ${fx(dz + 1.96 * sez)}]`], cls: nonpar ? "" : "hl" },
      { cells: [`Wilcoxon 符號等級${nonpar ? ' <span class="pill main">主要結果</span>' : ""}`, `${I("W")} = ${fx(wx.W, 1)}, ${I("z")} = ${fx(wx.z)}`, "—", fp(wx.p), `${I("r")} = ${fr(wx.r)}`], cls: nonpar ? "hl" : "" }
    ], { cap: "檢定結果", leftCols: [1], note: `平均差異 = ${fx(md)}，95% CI [${fx(md - q * se)}, ${fx(md + q * se)}]。` });
    const sig = (nonpar ? wx.p : pv) < 0.05, dir = md > 0 ? "上升" : "下降";
    const apa = nonpar ? `差異分數偏離常態，採 Wilcoxon 符號等級檢定。${esc(x2)}（${I("Mdn")} = ${fx(quant(b, 0.5))}）與${esc(x1)}（${I("Mdn")} = ${fx(quant(a, 0.5))}）${sig ? "有顯著差異" : "未達顯著差異"}，${I("z")} = ${fx(wx.z)}, ${pEq(wx.p)}, ${I("r")} = ${fr(wx.r)}。`
      : `成對樣本 ${I("t")} 檢定顯示，${esc(x2)}（${I("M")} = ${fx(mean(b))}, ${I("SD")} = ${fx(sd(b))}）相較於${esc(x1)}（${I("M")} = ${fx(mean(a))}, ${I("SD")} = ${fx(sd(a))}）${sig ? `顯著${dir}` : "未達顯著差異"}，平均差異 = ${fx(md)}, 95% CI [${fx(md - q * se)}, ${fx(md + q * se)}], ${I("t")}(${df}) = ${fx(t)}, ${pEq(pv)}, ${I("d")}<sub>z</sub> = ${fx(dz)}。`;
    return {
      title: `成對樣本 t 檢定：${x1} → ${x2}`, vars: [x1, x2],
      headline: sig ? `${esc(x2)}較${esc(x1)}平均${dir} ${fx(Math.abs(md))}，達顯著差異（${magD(dz)}效果）。` : `${esc(x1)}與${esc(x2)}差異未達顯著（平均差 ${fx(md)}）。`,
      n, checks, tables: [desc, tests],
      charts: [fig(svgHist(d, `差異分數（${x2} − ${x1}）`)), fig(svgQQ(d, "差異分數"))],
      apa, teach: "paired", plan: planLine(nT(dz, true), `d<sub>z</sub> = ${fx(dz)}`, "共"),
      code: {
        R: `t.test(d[[${pq(x2)}]], d[[${pq(x1)}]], paired = TRUE)\nwilcox.test(d[[${pq(x2)}]], d[[${pq(x1)}]], paired = TRUE, exact = FALSE)\neffectsize::cohens_d(d[[${pq(x2)}]], d[[${pq(x1)}]], paired = TRUE)`,
        Python: `dd = d[[${pq(x1)}, ${pq(x2)}]].dropna()\nprint(stats.ttest_rel(dd[${pq(x2)}], dd[${pq(x1)}]))\nprint(stats.wilcoxon(dd[${pq(x2)}], dd[${pq(x1)}]))\n\n# Seaborn 差異分布圖\nsns.histplot(dd[${pq(x2)}] - dd[${pq(x1)}], kde=True)\nplt.axvline(0, ls="--", color="crimson")\nplt.tight_layout(); plt.savefig("paired_diff.png", dpi=300)`,
        SPSS: `T-TEST PAIRS=${x2} WITH ${x1} (PAIRED) /ES DISPLAY(TRUE) /CRITERIA=CI(.95).\nNPAR TESTS /WILCOXON=${x2} WITH ${x1} (PAIRED).`,
        Stata: `ttest ${x2} == ${x1}\nsignrank ${x2} = ${x1}`,
        SAS: `proc ttest data=d; paired ${sn(x2)}*${sn(x1)}; run;`
      }
    };
  },

  anova(p) {
    const { y, g } = p; if (!y || !g) fail("請選擇依變數與分組變數。");
    const rows = cases([y, g]), lv = levels(g, rows);
    if (lv.length < 2) fail(`「${g}」只有 ${lv.length} 個類別。`);
    if (lv.length > 12) fail(`「${g}」有 ${lv.length} 個類別，請先合併類別。`);
    const G = lv.map(l => rows.filter(r => r[g] === l).map(r => +r[y]));
    if (G.some(x => x.length < 2)) fail("每組至少需要 2 筆有效資料。");
    const A = anovaCore(G), Wl = welchAnova(G), lev = levene(G), kw = kruskal(G);
    const eta2 = A.ssb / A.sst, om2 = Math.max(0, (A.ssb - A.df1 * A.msw) / (A.sst + A.msw));
    const nc = G.map((x, i) => normCheck(x, lv[i])), nonpar = nc.some(c => c.fail), uneq = lev.p < 0.05;
    const checks = [...nc,
      uneq ? { s: "warn", name: "變異數同質性", text: `Levene 檢定 ${I("F")}(${lev.df1}, ${lev.df2}) = ${fx(lev.F)}，${pEq(lev.p)}，建議以 Welch ANOVA 為主。` } : { s: "ok", name: "變異數同質性", text: `Levene 檢定 ${I("F")}(${lev.df1}, ${lev.df2}) = ${fx(lev.F)}，${pEq(lev.p)}。` },
      outlierCheck(G.flat(), y)
    ];
    const desc = tbl(["組別", I("n"), I("M"), I("SD"), I("Mdn"), "95% CI"], G.map((x, i) => { const c = meanCI(x); return [esc(lv[i]), x.length, fx(mean(x)), fx(sd(x)), fx(quant(x, 0.5)), `[${fx(c[0])}, ${fx(c[1])}]`]; }), { cap: `各組${esc(y)}描述統計` });
    const primary = nonpar ? "kw" : uneq ? "welch" : "f";
    const tag = k => (primary === k ? ' <span class="pill main">主要結果</span>' : "");
    const tests = tbl(["檢定", "統計量", I("df"), I("p"), "效果量"], [
      { cells: [`傳統 ANOVA${tag("f")}`, `${I("F")} = ${fx(A.F)}`, `${A.df1}, ${A.df2}`, fp(A.p), `${I("ω")}² = ${fr(om2)}，${I("η")}² = ${fr(eta2)}`], cls: primary === "f" ? "hl" : "" },
      { cells: [`Welch ANOVA${tag("welch")}`, `${I("F")} = ${fx(Wl.F)}`, `${Wl.df1}, ${fx(Wl.df2, 1)}`, fp(Wl.p), "—"], cls: primary === "welch" ? "hl" : "" },
      { cells: [`Kruskal-Wallis${tag("kw")}`, `${I("H")} = ${fx(kw.H)}`, kw.df, fp(kw.p), `${I("ε")}² = ${fr(kw.eps2)}`], cls: primary === "kw" ? "hl" : "" }
    ], { cap: "整體檢定", leftCols: [1] });
    const pairs = []; for (let i = 0; i < G.length; i++) for (let j = i + 1; j < G.length; j++) pairs.push([i, j]);
    const raw = pairs.map(([i, j]) => (nonpar ? mannW(G[i], G[j]).p : welchT(G[i], G[j]).p)), adj = holm(raw);
    const ph = tbl(["比較", "平均差", nonpar ? "檢定" : I("t"), "原始 " + I("p"), "Holm " + I("p"), I("g")], pairs.map(([i, j], k) => { const w = welchT(G[i], G[j]), m = mannW(G[i], G[j]); return { cells: [`${esc(lv[i])} − ${esc(lv[j])}`, fx(w.diff), nonpar ? `${I("z")} = ${fx(m.z)}` : fx(w.t), fp(raw[k]), fp(adj[k]), fx(hedges(G[i], G[j]).g)], cls: adj[k] < 0.05 ? "hl" : "" }; }), { cap: `事後比較（${nonpar ? "Mann-Whitney" : "Welch t"}，Holm 校正）` });
    const mainP = primary === "f" ? A.p : primary === "welch" ? Wl.p : kw.p, sig = mainP < 0.05;
    const sigPairs = pairs.map(([i, j], k) => ({ i, j, p: adj[k] })).filter(x => x.p < 0.05).map(({ i, j, p }) => { const hiI = mean(G[i]) > mean(G[j]); return `${esc(lv[hiI ? i : j])}高於${esc(lv[hiI ? j : i])}（${pEq(p)}）`; });
    let apa = primary === "kw" ? `採 Kruskal-Wallis 檢定，不同${esc(g)}的${esc(y)}${sig ? "有顯著差異" : "無顯著差異"}，${I("H")}(${kw.df}) = ${fx(kw.H)}, ${pEq(kw.p)}, ${I("ε")}² = ${fr(kw.eps2)}。`
      : primary === "welch" ? `採 Welch 變異數分析，不同${esc(g)}的${esc(y)}${sig ? "有顯著差異" : "無顯著差異"}，Welch ${I("F")}(${Wl.df1}, ${fx(Wl.df2, 1)}) = ${fx(Wl.F)}, ${pEq(Wl.p)}, ${I("ω")}² = ${fr(om2)}。`
        : `單因子變異數分析顯示，不同${esc(g)}的${esc(y)}${sig ? "有顯著差異" : "沒有顯著差異"}，${I("F")}(${A.df1}, ${A.df2}) = ${fx(A.F)}, ${pEq(A.p)}, ${I("ω")}² = ${fr(om2)}，屬${magEta(om2)}效果。`;
    if (sig) apa += sigPairs.length ? `經 Holm 校正的事後比較顯示：${sigPairs.join("；")}。` : "但經 Holm 校正後未見單一配對顯著。";
    const means = G.map((x, i) => `${esc(lv[i])} ${fx(mean(x), 1)}`).join("、");
    return {
      title: `單因子變異數分析：${y} × ${g}`, vars: [y, g],
      headline: sig ? `各${esc(g)}的${esc(y)}有顯著差異（平均：${means}）${sigPairs.length ? "；" + sigPairs.join("；").replace(/（<i>p<\/i>[^）]*）/g, "") : ""}。` : `各${esc(g)}的${esc(y)}沒有顯著差異（平均：${means}）。`,
      n: rows.length, checks, tables: [desc, tests, ph],
      charts: [fig(svgGroups(G, lv, y, g), "箱形圖顯示中位數與 IQR；菱形與線段為平均數與 95% CI；較大的實心點為極端值。")],
      apa, teach: "anova",
      code: {
        R: `d[[${pq(g)}]] <- factor(d[[${pq(g)}]])\nm <- aov(${rq(y)} ~ ${rq(g)}, data = d); summary(m)\noneway.test(${rq(y)} ~ ${rq(g)}, data = d, var.equal = FALSE)\npairwise.t.test(d[[${pq(y)}]], d[[${pq(g)}]], p.adjust.method = "holm", pool.sd = FALSE)\nkruskal.test(${rq(y)} ~ ${rq(g)}, data = d)`,
        Python: `import pingouin as pg\nprint(pg.anova(data=d, dv=${pq(y)}, between=${pq(g)}, effsize="n2"))\nprint(pg.welch_anova(data=d, dv=${pq(y)}, between=${pq(g)}))\nprint(pg.pairwise_tests(data=d, dv=${pq(y)}, between=${pq(g)}, padjust="holm", correction=True))\n\n# Seaborn 出版級箱形＋蜂群點圖\nfig, ax = plt.subplots(figsize=(6.5, 4.2), dpi=300)\nsns.boxplot(data=d, x=${pq(g)}, y=${pq(y)}, width=0.5, showfliers=False, ax=ax)\nsns.stripplot(data=d, x=${pq(g)}, y=${pq(y)}, alpha=0.65, ax=ax)\nsns.despine(); plt.tight_layout(); plt.savefig("anova_plot.png", dpi=300)`,
        SPSS: `AUTORECODE VARIABLES=${g} /INTO ${g}_n.\nONEWAY ${y} BY ${g}_n /ES=OVERALL /STATISTICS DESCRIPTIVES HOMOGENEITY WELCH /POSTHOC=TUKEY GH ALPHA(0.05).`,
        Stata: `encode ${g}, generate(${g}_n)\noneway ${y} ${g}_n, tabulate\npwmean ${y}, over(${g}_n) mcompare(tukey) effects`,
        SAS: `proc glm data=d; class ${sn(g)}; model ${sn(y)} = ${sn(g)}; means ${sn(g)} / hovtest=bf welch; lsmeans ${sn(g)} / pdiff adjust=tukey; run;`
      }
    };
  },

  chisq(p) {
    const { a, b } = p; if (!a || !b) fail("請選擇兩個類別變數。"); if (a === b) fail("兩個變數必須不同。");
    const rows = cases([a, b]), la = levels(a, rows), lb = levels(b, rows);
    if (la.length < 2 || lb.length < 2) fail("兩個變數都至少需要 2 個類別。");
    if (la.length > 12 || lb.length > 12) fail("類別超過 12 個，請先合併類別。");
    const O = la.map(x => lb.map(y => rows.filter(r => r[a] === x && r[b] === y).length));
    const n = rows.length, R = O.map(sum), C = lb.map((_, j) => sum(O.map(r => r[j])));
    const E = O.map((r, i) => r.map((_, j) => R[i] * C[j] / n));
    let X2 = 0; O.forEach((r, i) => r.forEach((o, j) => { X2 += (o - E[i][j]) ** 2 / E[i][j]; }));
    const df = (la.length - 1) * (lb.length - 1), pv = pChi(X2, df), V = Math.sqrt(X2 / (n * (Math.min(la.length, lb.length) - 1)));
    const small = E.flat().filter(e => e < 5).length, smallPct = small / E.flat().length, is2 = la.length === 2 && lb.length === 2;
    let fp2 = null, or = null;
    if (is2) { fp2 = fisher2x2(O); const [[q, w], [e, r]] = O.map(row => row.map(v => v + (O.flat().includes(0) ? 0.5 : 0))); const l = Math.log(q * r / (w * e)), se = Math.sqrt(1 / q + 1 / w + 1 / e + 1 / r); or = [Math.exp(l), Math.exp(l - 1.96 * se), Math.exp(l + 1.96 * se)]; }
    const useF = is2 && smallPct > 0.2;
    const checks = [
      smallPct > 0.2 ? { s: "bad", name: "期望次數", text: `${small} 格（${fx(100 * smallPct, 0)}%）期望次數 < 5（超過 20%）。${is2 ? "已改以 Fisher 精確檢定為主。" : "建議合併類別或執行精確檢定。"}` } : { s: "ok", name: "期望次數", text: `期望次數 < 5 格占比 ${fx(100 * smallPct, 0)}%，符合卡方近似條件。` },
      { s: "info", name: "獨立性", text: "每位受試者僅能出現於單一格子（重複類別資料請用 McNemar 檢定）。" }
    ];
    const adjR = (i, j) => (O[i][j] - E[i][j]) / Math.sqrt(E[i][j] * (1 - R[i] / n) * (1 - C[j] / n));
    const ct = tbl([`${esc(a)} ＼ ${esc(b)}`, ...lb.map(esc), "合計"], [...la.map((x, i) => [esc(x), ...O[i].map((o, j) => { const ar = adjR(i, j), flag = Math.abs(ar) > 1.96; return `${o}（${fx(100 * o / R[i], 0)}%）<br><span class="small" style="color:${flag ? (ar > 0 ? "var(--ok)" : "var(--bad)") : "var(--muted)"}">期望 ${fx(E[i][j], 1)}｜殘差 ${fx(ar, 1)}</span>`; }), R[i]]), ["合計", ...C, n]], { cap: "交叉表：觀察次數（列百分比）", note: "調整後標準化殘差 |z| > 1.96：綠色顯著多於期望，紅色顯著少於期望。" });
    const tests = tbl(["檢定", "統計量", I("df"), I("p"), "效果量"], [
      { cells: [`Pearson 卡方${!useF ? ' <span class="pill main">主要結果</span>' : ""}`, `${I("χ")}² = ${fx(X2)}`, df, fp(pv), `Cramér's ${I("V")} = ${fr(V)}`], cls: useF ? "" : "hl" },
      ...(is2 ? [{ cells: [`Fisher 精確檢定${useF ? ' <span class="pill main">主要結果</span>' : ""}`, "—", "—", fp(fp2), `${I("OR")} = ${fx(or[0])} [${fx(or[1])}, ${fx(or[2])}]`], cls: useF ? "hl" : "" }] : [])
    ], { cap: "檢定結果", leftCols: [1] });
    const mp = useF ? fp2 : pv, sig = mp < 0.05;
    const apa = useF ? `採 Fisher 精確檢定，${esc(a)}與${esc(b)}${sig ? "有顯著關聯" : "沒有顯著關聯"}，${pEq(fp2)}, ${I("OR")} = ${fx(or[0])}, 95% CI [${fx(or[1])}, ${fx(or[2])}]。`
      : `卡方獨立性檢定顯示，${esc(a)}與${esc(b)}${sig ? "有顯著關聯" : "沒有顯著關聯"}，${I("χ")}²(${df}, ${I("N")} = ${n}) = ${fx(X2)}, ${pEq(pv)}, Cramér's ${I("V")} = ${fr(V)}。`;
    return {
      title: `卡方獨立性檢定：${a} × ${b}`, vars: [a, b],
      headline: sig ? `${esc(a)}與${esc(b)}有顯著關聯，強度屬${magR(V)}（V = ${fr(V)}）。` : `${esc(a)}與${esc(b)}沒有顯著關聯（V = ${fr(V)}）。`,
      n, checks, tables: [ct, tests],
      charts: [fig(svgStack(O, la, lb, a, b), `各「${esc(a)}」類別中「${esc(b)}」的百分比構成。`)],
      apa, teach: "chisq",
      code: {
        R: `tab <- table(d[[${pq(a)}]], d[[${pq(b)}]])\nchisq.test(tab, correct = FALSE)\nfisher.test(tab)\neffectsize::cramers_v(tab, adjust = FALSE)`,
        Python: `ct = pd.crosstab(d[${pq(a)}], d[${pq(b)}])\nchi2, p, dof, exp = stats.chi2_contingency(ct, correction=False)\nprint(chi2, p, dof)\n${is2 ? "print(stats.fisher_exact(ct))\n" : ""}\n# Seaborn 交叉次數熱圖\nsns.heatmap(ct, annot=True, fmt="d", cmap="YlGnBu")\nplt.tight_layout(); plt.savefig("chisq_heatmap.png", dpi=300)`,
        SPSS: `CROSSTABS /TABLES=${a} BY ${b} /STATISTICS=CHISQ PHI /CELLS=COUNT EXPECTED ROW ASRESID.`,
        Stata: `tabulate ${a} ${b}, chi2 V expected row exact`,
        SAS: `proc freq data=d; tables ${sn(a)}*${sn(b)} / chisq expected fisher; run;`
      }
    };
  },

  corr(p) {
    const { x, y } = p; if (!x || !y) fail("請選擇兩個數值變數。"); if (x === y) fail("兩個變數必須不同。");
    const rows = cases([x, y]), n = rows.length; if (n < 4) fail("有效資料少於 4 筆。");
    const X = rows.map(r => +r[x]), Y = rows.map(r => +r[y]);
    const r = pearson(X, Y), rt = corrTest(r, n), ci = fisherCI(r, n), rho = pearson(ranks(X), ranks(Y)), st = corrTest(rho, n);
    const nx = normCheck(X, x), ny = normCheck(Y, y), ox = iqrOut(X).length, oy = iqrOut(Y).length;
    const nonpar = nx.fail || ny.fail || ox + oy > 0;
    const checks = [nx, ny, ox + oy ? { s: "warn", name: "極端值", text: `${x} 有 ${ox} 個、${y} 有 ${oy} 個極端值，已以 Spearman ρ 為主。` } : { s: "ok", name: "極端值", text: "無明顯極端值。" }, { s: "info", name: "線性檢查", text: "請搭配散佈圖確認是否呈現線性關係。" }];
    const tests = tbl(["係數", "值", I("df"), I("p"), "95% CI"], [
      { cells: [`Pearson ${I("r")}${!nonpar ? ' <span class="pill main">主要結果</span>' : ""}`, fr(r), rt.df, fp(rt.p), `[${fr(ci[0])}, ${fr(ci[1])}]`], cls: nonpar ? "" : "hl" },
      { cells: [`Spearman ${I("ρ")}${nonpar ? ' <span class="pill main">主要結果</span>' : ""}`, fr(rho), st.df, fp(st.p), (() => { const c = fisherCI(rho, n); return `[${fr(c[0])}, ${fr(c[1])}]`; })()], cls: nonpar ? "hl" : "" }
    ], { cap: `${esc(x)} 與 ${esc(y)} 相關係數（n = ${n}）`, leftCols: [1] });
    const v = nonpar ? rho : r, pv = nonpar ? st.p : rt.p, sig = pv < 0.05, dir = v > 0 ? "正" : "負";
    const apa = nonpar ? `採 Spearman 等級相關，${esc(x)}與${esc(y)}${sig ? `呈顯著${magR(v)}${dir}相關` : "無顯著相關"}，${I("r")}<sub>s</sub>(${n - 2}) = ${fr(rho)}, ${pEq(st.p)}。`
      : `${esc(x)}與${esc(y)}${sig ? `呈顯著${magR(r)}${dir}相關` : "無顯著相關"}，${I("r")}(${n - 2}) = ${fr(r)}, ${pEq(rt.p)}, 95% CI [${fr(ci[0])}, ${fr(ci[1])}]。`;
    return {
      title: `相關分析：${x} × ${y}`, vars: [x, y],
      headline: sig ? `${esc(x)}與${esc(y)}呈${magR(v)}${dir}相關（${nonpar ? "ρ" : "r"} = ${fr(v)}）。相關不等於因果。` : `${esc(x)}與${esc(y)}沒有顯著相關（${nonpar ? "ρ" : "r"} = ${fr(v)}）。`,
      n, checks, tables: [tests],
      charts: [fig(svgScatter(X, Y, x, y, { fit: true }), "直線為最小平方迴歸趨勢線；可於下方調整 X/Y 座標軸範圍與刻度。")],
      apa, teach: "corr", plan: planLine(nR(v), `${nonpar ? "ρ" : "r"} = ${fr(v)}`, "共"),
      code: {
        R: `cor.test(d[[${pq(x)}]], d[[${pq(y)}]], method = "pearson")\ncor.test(d[[${pq(x)}]], d[[${pq(y)}]], method = "spearman", exact = FALSE)`,
        Python: `dd = d[[${pq(x)}, ${pq(y)}]].dropna()\nprint(stats.pearsonr(dd[${pq(x)}], dd[${pq(y)}]))\nprint(stats.spearmanr(dd[${pq(x)}], dd[${pq(y)}]))\n\n# Seaborn 出版級散佈迴歸圖\nfig, ax = plt.subplots(figsize=(6, 4.2), dpi=300)\nsns.regplot(data=dd, x=${pq(x)}, y=${pq(y)}, ci=95, scatter_kws={"alpha": 0.7}, ax=ax)\nsns.despine(); plt.tight_layout(); plt.savefig("corr_plot.png", dpi=300)`,
        SPSS: `CORRELATIONS /VARIABLES=${x} ${y} /PRINT=TWOTAIL.\nNONPAR CORR /VARIABLES=${x} ${y} /PRINT=SPEARMAN TWOTAIL.`,
        Stata: `pwcorr ${x} ${y}, sig obs\nspearman ${x} ${y}`,
        SAS: `proc corr data=d pearson spearman fisher; var ${sn(x)} ${sn(y)}; run;`
      }
    };
  },

  linreg(p) {
    const { y } = p, preds = (p.preds || []).filter(v => v !== y);
    if (!y) fail("請選擇結果變數。"); if (!preds.length) fail("請至少勾選一個預測變數。");
    const rows = cases([y, ...preds]), { cols, X } = design(rows, preds), k = cols.length - 1, n = rows.length;
    if (n <= k + 2) fail(`有效資料 ${n} 筆，不足以估計 ${k} 個係數。`);
    const Y = rows.map(r => +r[y]), f = ols(X, Y); if (!f) fail("預測變數完全共線，請移除重複變數。");
    const df = n - k - 1, sse = sum(f.res.map(e => e * e)), sst = sum(Y.map(v => (v - mean(Y)) ** 2)), mse = sse / df;
    const R2 = 1 - sse / sst, aR2 = 1 - (1 - R2) * (n - 1) / df, F = ((sst - sse) / k) / mse, Fp = pF(F, k, df), q = qt(0.975, df), sy = sd(Y);
    const V = vifs(X);
    const coef = cols.map((c, j) => { const se = Math.sqrt(mse * f.Xi[j][j]), t = f.b[j] / se, pv = pT2(t, df); const beta = c.v && c.level == null ? f.b[j] * sd(X.map(r => r[j])) / sy : NaN; return { c, b: f.b[j], se, t, p: pv, beta, lo: f.b[j] - q * se, hi: f.b[j] + q * se, vif: V[j] }; });
    const e2 = f.res.map(e => e * e), aux = ols(X, e2), bp = n * r2of(e2, aux.res), bpp = pChi(bp, k);
    const h = X.map(r => dot(r, f.Xi.map(row => dot(row, r)))), cook = f.res.map((e, i) => e * e / ((k + 1) * mse) * h[i] / (1 - h[i]) ** 2), infl = cook.filter(c => c > 4 / n).length;
    const maxV = Math.max(...V.filter(isFinite), 0), stdRes = f.res.map(e => e / Math.sqrt(mse));
    const checks = [
      normCheck(f.res, "殘差"),
      bpp < 0.05 ? { s: "warn", name: "同質變異性", text: `Breusch-Pagan ${I("χ")}²(${k}) = ${fx(bp)}，${pEq(bpp)}，建議改用穩健標準誤。` } : { s: "ok", name: "同質變異性", text: `Breusch-Pagan ${I("χ")}²(${k}) = ${fx(bp)}，${pEq(bpp)}。` },
      k < 2 ? { s: "info", name: "共線性", text: "僅單一預測變數。" } : maxV > 10 ? { s: "bad", name: "共線性", text: `最大 VIF = ${fx(maxV)}（> 10），嚴重共線。` } : maxV > 5 ? { s: "warn", name: "共線性", text: `最大 VIF = ${fx(maxV)}（> 5），需留意。` } : { s: "ok", name: "共線性", text: `最大 VIF = ${fx(maxV)}，無明顯共線。` },
      infl ? { s: "warn", name: "影響點", text: `${infl} 筆 Cook's D > 4/n（${fx(4 / n, 3)}）。` } : { s: "ok", name: "影響點", text: "無 Cook's D > 4/n 影響點。" },
      n / k < 10 ? { s: "warn", name: "樣本數", text: `每係數 ${fx(n / k, 1)} 筆（< 10）。` } : { s: "ok", name: "樣本數", text: `每係數 ${fx(n / k, 1)} 筆。` }
    ];
    const refNote = cols.filter(c => c.ref).map(c => c.v).filter((v, i, a) => a.indexOf(v) === i).map(v => `${esc(v)} 參照組為「${esc(cols.find(c => c.v === v).ref)}」`).join("；");
    const ct = tbl(["預測變數", I("B"), I("SE"), I("β"), I("t"), I("p"), "95% CI", "VIF"], coef.map(c => ({ cells: [esc(c.c.name), fx(c.b, 3), fx(c.se, 3), isFinite(c.beta) ? fr(c.beta) : "—", fx(c.t), fp(c.p), `[${fx(c.lo, 2)}, ${fx(c.hi, 2)}]`, isFinite(c.vif) ? fx(c.vif) : "—"], cls: c.c.v && c.p < 0.05 ? "hl" : "" })), { cap: `迴歸係數（依變數：${esc(y)}）`, note: (refNote ? refNote + "。" : "") + "底色列為 p < .05。" });
    const mt = tbl(["指標", "值"], [[`${I("R")}²`, fr(R2)], [`調整後 ${I("R")}²`, fr(aR2)], [`${I("F")}(${k}, ${df})`, fx(F)], [I("p"), fp(Fp)], ["殘差標準誤", fx(Math.sqrt(mse))], [I("n"), n]], { cap: "模型摘要" });
    const sigP = coef.filter(c => c.c.v && c.p < 0.05);
    const apa = `以${preds.map(esc).join("、")}預測${esc(y)}的多元迴歸模型${Fp < 0.05 ? "達顯著" : "未達顯著"}，${I("F")}(${k}, ${df}) = ${fx(F)}, ${pEq(Fp)}, ${I("R")}² = ${fr(R2)}（調整後 ${I("R")}² = ${fr(aR2)}）。` + (sigP.length ? `顯著預測因子：${sigP.map(c => `${esc(c.c.name)}（${I("B")} = ${fx(c.b)}${isFinite(c.beta) ? `, ${I("β")} = ${fr(c.beta)}` : ""}, ${pEq(c.p)}）`).join("；")}。` : "無預測變數達顯著。");
    const fml = (fn, cat) => preds.map(v => (varType(v) === "cat" ? cat(v) : fn(v))).join(" + ");
    const hasCat = preds.some(v => varType(v) === "cat");
    const maxVifCol = coef.filter(c => c.c.v && isFinite(c.vif)).sort((a, b) => b.vif - a.vif)[0];
    return {
      title: `多元線性迴歸：${y}`, vars: [y, ...preds],
      headline: `模型解釋${esc(y)} ${fx(100 * R2, 1)}% 變異（調整後 ${fx(100 * aR2, 1)}%）${sigP.length ? `；顯著因子：${sigP.map(c => esc(c.c.name)).join("、")}` : ""}。`,
      n, checks, tables: [mt, ct],
      charts: [fig(svgScatter(f.fit, stdRes, "預測值", "標準化殘差", { zero: true }), "殘差應均勻分布於 0 軸上下，無漏斗或彎曲形狀。"), fig(svgQQ(f.res, "殘差"))],
      apa, teach: "linreg",
      fixes: maxV > 10 && maxVifCol ? [{ kind: "drop-pred-rerun", pred: maxVifCol.c.v, label: `✦ 智慧糾錯：移除嚴重共線因子「${maxVifCol.c.v}」（VIF = ${fx(maxV)}）並重跑` }] : [],
      code: {
        R: `${preds.filter(v => varType(v) === "cat").map(v => `d[[${pq(v)}]] <- factor(d[[${pq(v)}]])`).join("\n")}${hasCat ? "\n" : ""}m <- lm(${rq(y)} ~ ${preds.map(rq).join(" + ")}, data = d)\nsummary(m); confint(m); car::vif(m); lmtest::bptest(m)`,
        Python: `import statsmodels.formula.api as smf\nfrom statsmodels.stats.diagnostic import het_breuschpagan\nm = smf.ols(${pq(`${QQ(y)} ~ ${fml(QQ, v => `C(${QQ(v)})`)}`)}, data=d).fit()\nprint(m.summary())\nprint(het_breuschpagan(m.resid, m.model.exog))\n\n# Seaborn 殘差診斷圖\nsns.residplot(x=m.fittedvalues, y=m.resid, lowess=True)\nplt.xlabel("Fitted Values"); plt.ylabel("Residuals")\nplt.tight_layout(); plt.savefig("linreg_resid.png", dpi=300)`,
        SPSS: `REGRESSION /STATISTICS COEFF OUTS CI(95) R ANOVA COLLIN TOL /DEPENDENT ${y} /METHOD=ENTER ${preds.join(" ")} /SAVE COOK.`,
        Stata: `regress ${y} ${preds.map(v => (varType(v) === "cat" ? `i.${v}` : v)).join(" ")}, beta\nestat vif; estat hettest`,
        SAS: `proc glm data=d; ${hasCat ? `class ${preds.filter(v => varType(v) === "cat").map(sn).join(" ")}; ` : ""}model ${sn(y)} = ${preds.map(sn).join(" ")} / solution clparm; run;`
      }
    };
  },

  logreg(p) {
    const { y } = p, preds = (p.preds || []).filter(v => v !== y);
    if (!y) fail("請選擇結果變數。"); if (!preds.length) fail("請至少勾選一個預測變數。");
    const rows = cases([y, ...preds]), lv = levels(y, rows);
    if (lv.length !== 2) fail(`「${y}」有 ${lv.length} 個類別，二元邏輯斯迴歸需剛好兩類。`);
    const pos = /^(是|yes|y|1|true|有|通過|成功|陽性|罹病|達標)$/i;
    const ev = lv.find(l => pos.test(l)) ?? lv[1], ne = lv.find(l => l !== ev);
    const { cols, X } = design(rows, preds), k = cols.length - 1, n = rows.length, Y = rows.map(r => (r[y] === ev ? 1 : 0));
    const f = logitFit(X, Y); if (!f) fail("模型無法收斂，可能有完全共線。");
    const ybar = mean(Y), ll0 = n * (ybar * Math.log(ybar) + (1 - ybar) * Math.log(1 - ybar));
    const LR = 2 * (f.ll - ll0), LRp = pChi(LR, k), mcf = 1 - f.ll / ll0;
    const acc = mean(f.mu.map((m, i) => ((m >= 0.5 ? 1 : 0) === Y[i] ? 1 : 0)));
    const coef = cols.map((c, j) => { const se = Math.sqrt(f.Xi[j][j]), z = f.b[j] / se, pv = 2 * (1 - ncdf(Math.abs(z))); return { c, b: f.b[j], se, z, p: pv, or: Math.exp(f.b[j]), lo: Math.exp(f.b[j] - 1.96 * se), hi: Math.exp(f.b[j] + 1.96 * se) }; });
    const events = Math.min(sum(Y), n - sum(Y)), epv = events / k, sep = coef.some(c => Math.abs(c.b) > 10 || c.se > 50), V = vifs(X), maxV = Math.max(...V.filter(isFinite), 0);
    const checks = [
      { s: "info", name: "事件定義", text: `以「${esc(y)} = ${esc(ev)}」為事件（1），「${esc(ne)}」為 0（共 ${sum(Y)} 事件 / ${n - sum(Y)} 非事件）。` },
      epv < 10 ? { s: "warn", name: "EPV", text: `每變數事件數 EPV = ${fx(epv, 1)}（< 10），建議減少預測變數或增加樣本。` } : { s: "ok", name: "EPV", text: `EPV = ${fx(epv, 1)}，足夠。` },
      sep ? { s: "bad", name: "完全分離", text: "係數或標準誤異常大，建議改用 Firth 迴歸。" } : { s: "ok", name: "完全分離", text: "未偵測到完全分離。" },
      k >= 2 ? (maxV > 5 ? { s: "warn", name: "共線性", text: `最大 VIF = ${fx(maxV)}。` } : { s: "ok", name: "共線性", text: `最大 VIF = ${fx(maxV)}。` }) : { s: "info", name: "共線性", text: "單一預測變數。" }
    ];
    const ct = tbl(["預測變數", I("B"), I("SE"), I("z"), I("p"), I("OR"), "OR 95% CI"], coef.map(c => ({ cells: [esc(c.c.name), fx(c.b, 3), fx(c.se, 3), fx(c.z), fp(c.p), c.c.v ? fx(c.or) : "—", c.c.v ? `[${fx(c.lo)}, ${fx(c.hi)}]` : "—"], cls: c.c.v && c.p < 0.05 ? "hl" : "" })), { cap: `邏輯斯迴歸係數（事件：${esc(y)} = ${esc(ev)}）` });
    const mt = tbl(["指標", "值"], [[`概似比 ${I("χ")}²(${k})`, fx(LR)], [I("p"), fp(LRp)], ["McFadden " + I("R") + "²", fr(mcf)], ["正確分類率（切點 .5）", fx(100 * acc, 1) + "%"], [I("n"), n]], { cap: "模型摘要" });
    const sigP = coef.filter(c => c.c.v && c.p < 0.05);
    const apa = `二元邏輯斯迴歸模型${LRp < 0.05 ? "達顯著" : "未達顯著"}，${I("χ")}²(${k}, ${I("N")} = ${n}) = ${fx(LR)}, ${pEq(LRp)}, McFadden ${I("R")}² = ${fr(mcf)}，正確分類率 ${fx(100 * acc, 1)}%。` + (sigP.length ? sigP.map(c => `${esc(c.c.name)}：OR = ${fx(c.or)}（95% CI [${fx(c.lo)}, ${fx(c.hi)}], ${pEq(c.p)}）`).join("；") + "。" : "無顯著預測變數。");
    const ycode = `${y}_01`;
    return {
      title: `二元邏輯斯迴歸：${y} = ${ev}`, vars: [y, ...preds],
      headline: `模型${LRp < 0.05 ? "顯著" : "不顯著"}，正確分類 ${fx(100 * acc, 1)}%${sigP.length ? `；顯著因子：${sigP.map(c => esc(c.c.name)).join("、")}` : ""}。`,
      n, checks, tables: [mt, ct],
      charts: [fig(svgForest(coef.filter(c => c.c.v).map(c => ({ name: c.c.name, est: c.or, lo: c.lo, hi: c.hi })), "勝算比 OR（對數刻度；虛線為 1）"), "亮色點表示 95% 信賴區間未跨越 1（達顯著）。")],
      apa, teach: "logreg",
      code: {
        R: `d$${rq(ycode)} <- as.integer(d[[${pq(y)}]] == ${pq(ev)})\nm <- glm(${rq(ycode)} ~ ${preds.map(rq).join(" + ")}, family = binomial, data = d)\nsummary(m)\nexp(cbind(OR = coef(m), confint.default(m)))`,
        Python: `import statsmodels.formula.api as smf, numpy as np\nd[${pq(ycode)}] = (d[${pq(y)}] == ${pq(ev)}).astype(int)\nm = smf.logit(${pq(`${QQ(ycode)} ~ ${preds.map(v => (varType(v) === "cat" ? `C(${QQ(v)})` : QQ(v))).join(" + ")}`)}, data=d).fit()\nprint(m.summary())\nprint(np.exp(m.conf_int().assign(OR=m.params)))`,
        SPSS: `LOGISTIC REGRESSION VARIABLES ${y} /METHOD=ENTER ${preds.join(" ")} /PRINT=CI(95).`,
        Stata: `generate ${ycode} = (${y} == "${ev}")\nlogit ${ycode} ${preds.join(" ")}, or\nestat classification`,
        SAS: `proc logistic data=d; model ${sn(y)}(event='${ev}') = ${preds.map(sn).join(" ")} / clodds=wald; run;`
      }
    };
  },

  /* ==================== NEW BIOSTATISTICS METHODS (13-17) ==================== */
  km(p) {
    const { time, event } = p, g = p.g || "";
    if (!time || !event) fail("請選擇追蹤時間（數值）與事件狀態欄位。");
    if (time === event || (g && (g === time || g === event))) fail("時間、事件與分組欄位必須彼此不同。");
    const rows = S.rows.filter(r => okVal(time, r[time]) && +r[time] >= 0 && !isMiss(r[event]) && (!g || okVal(g, r[g])));
    if (rows.length < 4) fail("有效存活紀錄少於 4 筆。");
    const posRe = /^(1|是|yes|y|true|發生|死亡|復發|事件|event)$/i;
    const eventLevels=levels(event,rows);
    const positive=p.positive??eventLevels.find(v=>posRe.test(v));
    if(eventLevels.length>2 || !positive || !eventLevels.includes(positive))
      fail("請確認事件欄位與事件發生值，最多只能有兩種有效狀態。");
    const isEv = v => v===positive;
    const standard=positive==="1" && eventLevels.every(v=>v==="0"||v==="1");
    const lv = g ? levels(g, rows) : ["全體"];
    if (g && lv.length < 2) fail(`「${g}」僅有 ${lv.length} 個組別。`);
    if (lv.length > 8) fail(`「${g}」組別超過 8 組。`);

    const kmCurve = sub => {
      const items = sub.map(r => ({ t: +r[time], e: isEv(r[event]) ? 1 : 0 })).sort((a, b) => a.t - b.t);
      const times = [...new Set(items.map(x => x.t))].sort((a, b) => a - b);
      let Scur = 1, gwSum = 0, atRisk = items.length;
      const pts = [{ t: 0, s: 1, se: 0 }], cens = [];
      let med = null;
      times.forEach(t => {
        const atT = items.filter(x => x.t === t), d = atT.filter(x => x.e === 1).length, c = atT.length - d;
        if (d > 0) {
          Scur *= (1 - d / atRisk);
          if (atRisk > d) gwSum += d / (atRisk * (atRisk - d));
          const se = Scur * Math.sqrt(gwSum);
          pts.push({ t, s: Scur, se });
          if (med == null && Scur <= 0.5) med = t;
        }
        if (c > 0) {
          if (pts[pts.length - 1].t < t) pts.push({ t, s: Scur, se: Scur * Math.sqrt(gwSum) });
          cens.push({ t, s: Scur });
        }
        atRisk -= atT.length;
      });
      const last = pts[pts.length - 1];
      return { n: items.length, events: items.filter(x => x.e === 1).length, censored: items.filter(x => x.e === 0).length, med, endS: last.s, endSE: last.se, pts, cens, items };
    };

    const curves = lv.map(l => ({ name: groupLabel(g,l), ...kmCurve(g ? rows.filter(r => r[g] === l) : rows) }));
    const totEv = sum(curves.map(c => c.events)), totCens = sum(curves.map(c => c.censored));
    if (totEv < 1) fail("資料中沒有任何事件發生（請確認事件欄位含 1 / 是 / event）。");

    // Multi-group / 2-group Log-Rank Test
    let lrStat = null, lrDf = lv.length - 1, lrP = null;
    if (lv.length >= 2) {
      const allItems = curves.flatMap((c, gi) => c.items.map(x => ({ ...x, gi })));
      const evTimes = [...new Set(allItems.filter(x => x.e === 1).map(x => x.t))].sort((a, b) => a - b);
      const K = lv.length, O = new Array(K).fill(0), E = new Array(K).fill(0);
      const V = Array.from({ length: K }, () => new Array(K).fill(0));
      evTimes.forEach(t => {
        const nj = curves.map(c => c.items.filter(x => x.t >= t).length);
        const dj = curves.map(c => c.items.filter(x => x.t === t && x.e === 1).length);
        const N = sum(nj), D = sum(dj);
        if (N <= 1 || D === 0) return;
        for (let i = 0; i < K; i++) {
          O[i] += dj[i];
          const ei = D * nj[i] / N;
          E[i] += ei;
          for (let j = 0; j < K; j++) {
            const delta = i === j ? 1 : 0;
            V[i][j] += (nj[i] * (N * delta - nj[j]) * D * (N - D)) / (N * N * (N - 1));
          }
        }
      });
      const diff = O.slice(0, K - 1).map((o, i) => o - E[i]);
      const Vsub = V.slice(0, K - 1).map(r => r.slice(0, K - 1));
      const Vi = inv(Vsub);
      if (Vi) {
        lrStat = dot(diff, Vi.map(r => dot(r, diff)));
        lrP = pChi(lrStat, lrDf);
      }
    }

    const checks = [
      { s: "info", name: "事件與設限統計", text: `事件值 ${esc(positive)}，共 ${rows.length} 位受試者：${totEv} 例發生事件，${totCens} 例右設限（${fx(100 * totCens / rows.length, 1)}%）。` },
      { s: totCens / rows.length > 0.7 ? "warn" : "ok", name: "設限比例", text: totCens / rows.length > 0.7 ? "右設限比例高於 70%，中位存活時間可能尚未達到，估計不確定性較高。" : "事件與設限比例適中，適合 Kaplan-Meier 估計。" },
      { s: "info", name: "非訊息設限假設", text: "請確認失訪原因與事件風險無關（Non-informative censoring）。" }
    ];

    const sumT = tbl(["組別", I("n"), "事件數", "設限數", "中位存活時間", "期末存活率 [95% CI]"], curves.map(c => [
      esc(c.name), c.n, c.events, c.censored, c.med != null ? fx(c.med, 1) : "尚未達到",
      `${fx(100 * c.endS, 1)}% [${fx(100 * Math.max(0, c.endS - 1.96 * c.endSE), 1)}%, ${fx(100 * Math.min(1, c.endS + 1.96 * c.endSE), 1)}%]`
    ]), { cap: "Kaplan-Meier 存活摘要（Greenwood 95% CI）" });

    const tables = [sumT];
    if (lrStat != null) {
      tables.push(tbl(["檢定", "統計量", I("df"), I("p")], [{ cells: ['Log-Rank 檢定 <span class="pill main">主要結果</span>', `${I("χ")}² = ${fx(lrStat)}`, lrDf, fp(lrP)], cls: "hl" }], { cap: "組間存活曲線比較" }));
    }

    const sig = lrP != null && lrP < 0.05;
    const apa = g && lrStat != null
      ? `Kaplan-Meier 存活分析（${I("N")} = ${rows.length}，事件數 = ${totEv}）與 Log-Rank 檢定顯示，不同${esc(g)}間的存活曲線${sig ? "有顯著差異" : "未達顯著差異"}，${I("χ")}²(${lrDf}) = ${fx(lrStat)}, ${pEq(lrP)}。各組中位存活時間為：${curves.map(c => `${esc(c.name)} ${c.med != null ? fx(c.med, 1) : "尚未達到"}`).join("、")}。`
      : `Kaplan-Meier 存活分析（${I("N")} = ${rows.length}，事件數 = ${totEv}）顯示，整體中位存活時間為 ${curves[0].med != null ? fx(curves[0].med, 1) : "尚未達到"}，期末累積存活率為 ${fx(100 * curves[0].endS, 1)}%。`;

    return {
      title: `存活分析 (Kaplan-Meier)：${time}${g ? ` × ${g}` : ""}`,
      vars: [time, event, ...(g ? [g] : [])],
      headline: g && lrStat != null ? `不同${esc(g)}的存活曲線${sig ? "達顯著差異" : "未達顯著差異"}（Log-Rank χ² = ${fx(lrStat)}, ${pEq(lrP)}）。` : `總樣本 ${rows.length} 人（${totEv} 事件），期末存活率 ${fx(100 * curves[0].endS, 1)}%。`,
      n: rows.length, checks, tables,
      charts: [fig(svgKM(curves, time, lrP), "階梯曲線為 Kaplan-Meier 估計存活率；短豎線標示右設限。下表為各時間點發生事件或設限前的風險人數。")],
      apa, teach: "km",
      code: !standard ? {} : {
        R: `library(survival)\nfit <- survfit(Surv(${rq(time)}, ${rq(event)}) ~ ${g ? rq(g) : "1"}, data = d)\nprint(fit)\n${g ? `survdiff(Surv(${rq(time)}, ${rq(event)}) ~ ${rq(g)}, data = d)\n` : ""}survminer::ggsurvplot(fit, data = d, pval = ${g ? "TRUE" : "FALSE"}, risk.table = TRUE)`,
        Python: `from lifelines import KaplanMeierFitter\nfrom lifelines.statistics import multivariate_logrank_test\nkmf = KaplanMeierFitter()\nfig, ax = plt.subplots(figsize=(6.5, 4.2), dpi=300)\n${g ? `for grp, df_g in d.groupby(${pq(g)}):\n    kmf.fit(df_g[${pq(time)}], event_observed=df_g[${pq(event)}], label=str(grp))\n    kmf.plot_survival_function(ax=ax)\nprint(multivariate_logrank_test(d[${pq(time)}], d[${pq(g)}], d[${pq(event)}]))` : `kmf.fit(d[${pq(time)}], event_observed=d[${pq(event)}])\nkmf.plot_survival_function(ax=ax)`}\nsns.despine(); plt.tight_layout(); plt.savefig("km_curve.png", dpi=300)`,
        SPSS: `KM ${time} ${g ? `BY ${g} ` : ""}/STATUS=${event}(1) /PRINT TABLE MEAN /PLOT SURVIVAL${g ? " /TEST LOGRANK" : ""}.`,
        Stata: `stset ${time}, failure(${event}==1)\nsts graph${g ? `, by(${g})` : ""}\n${g ? `sts test ${g}, logrank` : "stci"}`,
        SAS: `proc lifetest data=d plots=survival(cb=hw);\n  time ${sn(time)}*${sn(event)}(0);\n${g ? `  strata ${sn(g)} / test=logrank;\n` : ""}run;`
      }
    };
  },

  roc(p) {
    const { score, y } = p;
    if (!score || !y) fail("請選擇生物指標分數（數值）與二元診斷結果（類別）。");
    const rows = cases([score, y]), lv = levels(y, rows);
    if (lv.length !== 2) fail(`「${y}」有 ${lv.length} 類，ROC 分析需剛好兩類二元結局。`);
    const posRe = /^(是|yes|y|1|true|有|通過|成功|陽性|罹病|達標)$/i;
    const ev = lv.find(l => posRe.test(l)) ?? lv[1], ne = lv.find(l => l !== ev);
    const pos = rows.filter(r => r[y] === ev).map(r => +r[score]);
    const neg = rows.filter(r => r[y] === ne).map(r => +r[score]);
    if (pos.length < 2 || neg.length < 2) fail("陽性與陰性組各至少需 2 筆有效資料。");

    // Determine direction automatically so AUC >= 0.5 and report clearly
    const rawMw = mannW(pos, neg);
    let rawAuc = rawMw.U / (pos.length * neg.length);
    const dirLower = rawAuc < 0.5;
    const auc = dirLower ? 1 - rawAuc : rawAuc;
    const n1 = pos.length, n0 = neg.length;
    const q1 = auc / (2 - auc), q2 = 2 * auc * auc / (1 + auc);
    const se = Math.sqrt((auc * (1 - auc) + (n1 - 1) * (q1 - auc * auc) + (n0 - 1) * (q2 - auc * auc)) / (n1 * n0));
    const ciLo = Math.max(0, auc - 1.96 * se), ciHi = Math.min(1, auc + 1.96 * se);
    const pv = rawMw.p;

    const uniq = [...new Set([...pos, ...neg])].sort((a, b) => (dirLower ? a - b : b - a));
    const pts = [{ fpr: 0, tpr: 0, cut: dirLower ? -Infinity : Infinity }];
    let best = null, bestJ = -1;
    uniq.forEach(cut => {
      const tp = pos.filter(v => (dirLower ? v <= cut : v >= cut)).length;
      const fp2 = neg.filter(v => (dirLower ? v <= cut : v >= cut)).length;
      const tpr = tp / n1, fpr = fp2 / n0, spec = 1 - fpr, J = tpr + spec - 1;
      pts.push({ fpr, tpr, cut });
      if (J > bestJ) {
        bestJ = J;
        const tn = n0 - fp2, fn = n1 - tp;
        best = { cut, tpr, spec, fpr, J, ppv: tp / Math.max(1, tp + fp2), npv: tn / Math.max(1, tn + fn), acc: (tp + tn) / (n1 + n0), lrp: tpr / Math.max(1e-6, fpr), lrn: (1 - tpr) / Math.max(1e-6, spec) };
      }
    });
    pts.push({ fpr: 1, tpr: 1, cut: dirLower ? Infinity : -Infinity });

    const grade = auc >= 0.9 ? "極佳" : auc >= 0.8 ? "優良" : auc >= 0.7 ? "可接受" : auc >= 0.6 ? "尚可" : "鑑別力弱";
    const checks = [
      { s: "info", name: "判別方向", text: `以「${esc(y)} = ${esc(ev)}」為陽性（${n1} 例），「${esc(ne)}」為陰性（${n0} 例）。數值越${dirLower ? "低" : "高"}越傾向「${esc(ev)}」。` },
      { s: auc >= 0.7 ? "ok" : "warn", name: "鑑別等級", text: `AUC = ${fr(auc)}（95% CI [${fr(ciLo)}, ${fr(ciHi)}]），診斷表現屬${grade}。` }
    ];

    const sumT = tbl(["診斷指標", "估計值"], [
      ["AUC [95% CI]", `${fr(auc)} [${fr(ciLo)}, ${fr(ciHi)}]`],
      ["顯著性（對比 AUC = .50）", fp(pv)],
      ["Youden 最佳切點", `${dirLower ? "≤" : "≥"} ${fx(best.cut)}`],
      ["Youden 指數 J", fr(best.J)],
      ["敏感度（Sensitivity）", fx(100 * best.tpr, 1) + "%"],
      ["特異度（Specificity）", fx(100 * best.spec, 1) + "%"],
      ["陽性／陰性預測值（PPV / NPV）", `${fx(100 * best.ppv, 1)}% / ${fx(100 * best.npv, 1)}%`],
      ["整體準確率（Accuracy）", fx(100 * best.acc, 1) + "%"]
    ], { cap: `ROC 診斷效能摘要（事件：${esc(y)} = ${esc(ev)}）` });

    const apa = `ROC 曲線分析（${I("N")} = ${rows.length}）顯示，${esc(score)}預測「${esc(y)} = ${esc(ev)}」的曲線下面積 AUC = ${fr(auc)}, 95% CI [${fr(ciLo)}, ${fr(ciHi)}], ${pEq(pv)}，屬${grade}鑑別力。依 Youden 指數（${I("J")} = ${fr(best.J)}），最佳切點為 ${dirLower ? "≤" : "≥"} ${fx(best.cut)}，此時敏感度為 ${fx(100 * best.tpr, 1)}%、特異度為 ${fx(100 * best.spec, 1)}%。`;

    return {
      title: `ROC 曲線分析：${score} 預測 ${y} = ${ev}`,
      vars: [score, y],
      headline: `${esc(score)}對「${esc(ev)}」的 AUC = ${fr(auc)}（${grade}）；Youden 最佳切點為 ${dirLower ? "≤" : "≥"} ${fx(best.cut)}（敏感度 ${fx(100 * best.tpr, 1)}%、特異度 ${fx(100 * best.spec, 1)}%）。`,
      n: rows.length, checks, tables: [sumT],
      charts: [fig(svgROC(pts, auc, best, score), "標記點為此樣本中 Youden 指數最大的切點；斜虛線為隨機猜測線（AUC = .50）。")],
      apa, teach: "roc",
      code: {
        R: `library(pROC)\nroc_obj <- roc(d[[${pq(y)}]] == ${pq(ev)}, d[[${pq(score)}]], ci = TRUE)\nprint(roc_obj)\ncoords(roc_obj, "best", best.method = "youden", ret = c("threshold", "sensitivity", "specificity"))\nplot(roc_obj, print.auc = TRUE)`,
        Python: `from sklearn.metrics import roc_curve, roc_auc_score\ny_true = (d[${pq(y)}] == ${pq(ev)}).astype(int)\nscores = ${dirLower ? "-" : ""}d[${pq(score)}]\nfpr, tpr, thr = roc_curve(y_true, scores)\nprint("AUC =", roc_auc_score(y_true, scores))\n\n# Seaborn / Matplotlib ROC 曲線\nfig, ax = plt.subplots(figsize=(5.5, 5), dpi=300)\nsns.lineplot(x=fpr, y=tpr, ax=ax)\nax.plot([0, 1], [0, 1], ls="--", color="gray")\nax.set(xlabel="1 - Specificity", ylabel="Sensitivity")\nsns.despine(); plt.tight_layout(); plt.savefig("roc_curve.png", dpi=300)`,
        SPSS: `ROC ${score} BY ${y}('${ev}') /PLOT CURVE(REFERENCE) /PRINT SE COORDINATES.`,
        Stata: `generate y01 = (${y} == "${ev}")\nroctab y01 ${score}, graph detail`,
        SAS: `proc logistic data=d plots(only)=roc; model ${sn(y)}(event='${ev}') = ${sn(score)}; run;`
      }
    };
  },

  twoway(p) {
    const { y, a, b } = p;
    if (!y || !a || !b) fail("請選擇依變數與兩個類別因子。");
    if (a === b) fail("因子 A 與因子 B 必須為不同變數。");
    const rows = cases([y, a, b]), la = levels(a, rows), lb = levels(b, rows);
    if (la.length < 2 || lb.length < 2) fail("兩個因子都至少需要 2 個類別。");
    if (la.length > 8 || lb.length > 8) fail("任一因子類別不宜超過 8 個。");
    const J = la.length, K = lb.length, n = rows.length;
    const cellCounts = la.map(va => lb.map(vb => rows.filter(r => r[a] === va && r[b] === vb).length));
    if (cellCounts.flat().some(c => c < 2)) fail("每個因子組合（格子）至少需要 2 筆有效資料才能估計交互作用。");

    // Effect-coded OLS for exact Type III SS
    const xrow = (ai, bi) => {
      const av = effCode(ai, J), bv = effCode(bi, K), iv = [];
      av.forEach(x => bv.forEach(z => iv.push(x * z)));
      return [1, ...av, ...bv, ...iv];
    };
    const X = rows.map(r => xrow(la.indexOf(r[a]), lb.indexOf(r[b])));
    const Y = rows.map(r => +r[y]);
    const fit = ols(X, Y); if (!fit) fail("設計矩陣共線，無法估計。");
    const P = X[0].length, dfe = n - P, sse = sum(fit.res.map(e => e * e)), mse = sse / dfe;
    const C = fit.Xi.map(r => r.map(v => v * mse));
    const unit = i => { const v = new Array(P).fill(0); v[i] = 1; return v; };
    const Ftest = idxs => {
      const L = idxs.map(unit), Lb = L.map(l => dot(l, fit.b));
      const LCL = L.map(r1 => L.map(r2 => dot(r1, C.map(row => dot(row, r2)))));
      const Li = inv(LCL); const q = idxs.length, F = dot(Lb, Li.map(r => dot(r, Lb))) / q;
      const ss = F * q * mse;
      return { F, df1: q, df2: dfe, p: pF(F, q, dfe), pe: ss / (ss + sse) };
    };
    const aIdx = Array.from({ length: J - 1 }, (_, i) => 1 + i);
    const bIdx = Array.from({ length: K - 1 }, (_, i) => J + i);
    const iIdx = Array.from({ length: (J - 1) * (K - 1) }, (_, i) => J + K - 1 + i);
    const tA = Ftest(aIdx), tB = Ftest(bIdx), tI = Ftest(iIdx);

    const cellsG = la.flatMap(va => lb.map(vb => rows.filter(r => r[a] === va && r[b] === vb).map(r => +r[y])));
    const lev = levene(cellsG);
    const checks = [
      normCheck(fit.res, "殘差"),
      lev.p < 0.05 ? { s: "warn", name: "變異數同質性", text: `Levene ${I("F")}(${lev.df1}, ${lev.df2}) = ${fx(lev.F)}，${pEq(lev.p)}。` } : { s: "ok", name: "變異數同質性", text: `Levene ${I("F")}(${lev.df1}, ${lev.df2}) = ${fx(lev.F)}，${pEq(lev.p)}。` }
    ];

    const series = la.map((va, ai) => {
      const ms = [], los = [], his = [];
      lb.forEach((vb, bi) => {
        const gvals = rows.filter(r => r[a] === va && r[b] === vb).map(r => +r[y]);
        const m = mean(gvals), ci = meanCI(gvals);
        ms.push(m); los.push(ci[0]); his.push(ci[1]);
      });
      return { name: va, m: ms, lo: los, hi: his };
    });

    const desc = tbl([esc(a), esc(b), I("n"), I("M"), I("SD")], la.flatMap(va => lb.map((vb, k) => {
      const gvals = rows.filter(r => r[a] === va && r[b] === vb).map(r => +r[y]);
      return [k ? "" : esc(va), esc(vb), gvals.length, fx(mean(gvals)), fx(sd(gvals))];
    })), { cap: "各組合描述統計", leftCols: [1] });

    const anovaT = tbl(["變異來源", I("F"), I("df"), I("p"), "偏 " + I("η") + "²"], [
      { cells: [`${esc(a)} × ${esc(b)}（交互作用）`, fx(tI.F), `${tI.df1}, ${tI.df2}`, fp(tI.p), fr(tI.pe)], cls: tI.p < 0.05 ? "hl" : "" },
      { cells: [esc(a), fx(tA.F), `${tA.df1}, ${tA.df2}`, fp(tA.p), fr(tA.pe)], cls: tA.p < 0.05 ? "hl" : "" },
      { cells: [esc(b), fx(tB.F), `${tB.df1}, ${tB.df2}`, fp(tB.p), fr(tB.pe)], cls: tB.p < 0.05 ? "hl" : "" }
    ], { cap: "雙因子變異數分析表（Type III SS）" });

    const apa = `雙因子變異數分析（Type III）顯示，${esc(a)} × ${esc(b)} 交互作用${tI.p < 0.05 ? "達顯著" : "未達顯著"}，${I("F")}(${tI.df1}, ${tI.df2}) = ${fx(tI.F)}, ${pEq(tI.p)}, 偏 ${I("η")}² = ${fr(tI.pe)}；${esc(a)}主效果 ${I("F")}(${tA.df1}, ${tA.df2}) = ${fx(tA.F)}, ${pEq(tA.p)}, 偏 ${I("η")}² = ${fr(tA.pe)}；${esc(b)}主效果 ${I("F")}(${tB.df1}, ${tB.df2}) = ${fx(tB.F)}, ${pEq(tB.p)}, 偏 ${I("η")}² = ${fr(tB.pe)}。`;

    return {
      title: `雙因子 ANOVA：${y} ~ ${a} × ${b}`,
      vars: [y, a, b],
      headline: tI.p < 0.05 ? `${esc(a)}與${esc(b)}對${esc(y)}存在顯著交互作用（偏 η² = ${fr(tI.pe)}），代表組間差異會隨另一因子改變。` : `交互作用不顯著；${tA.p < 0.05 ? `${esc(a)}主效果顯著` : `${esc(a)}主效果不顯著`}，${tB.p < 0.05 ? `${esc(b)}主效果顯著` : `${esc(b)}主效果不顯著`}。`,
      n, checks, tables: [desc, anovaT],
      charts: [fig(svgLines(lb, series, y, b), "交互作用折線圖（平均數與 95% CI）；是否有交互作用請參照統計檢定。")],
      apa, teach: "twoway",
      code: {
        R: `options(contrasts = c("contr.sum", "contr.poly"))\nm <- lm(${rq(y)} ~ factor(${rq(a)}) * factor(${rq(b)}), data = d)\ncar::Anova(m, type = 3)`,
        Python: `import statsmodels.formula.api as smf, statsmodels.api as sm\nm = smf.ols(${pq(`${QQ(y)} ~ C(${QQ(a)}, Sum) * C(${QQ(b)}, Sum)`)}, data=d).fit()\nprint(sm.stats.anova_lm(m, typ=3))\n\n# Seaborn 交互作用點線圖\nsns.pointplot(data=d, x=${pq(b)}, y=${pq(y)}, hue=${pq(a)}, dodge=True, errorbar=("ci", 95))\nsns.despine(); plt.tight_layout(); plt.savefig("twoway_plot.png", dpi=300)`,
        SPSS: `UNIANOVA ${y} BY ${a} ${b} /METHOD=SSTYPE(3) /PRINT=ETASQ HOMOGENEITY /PLOT=PROFILE(${b}*${a}).`,
        Stata: `encode ${a}, gen(a_n); encode ${b}, gen(b_n)\nanova ${y} a_n##b_n`,
        SAS: `proc glm data=d; class ${sn(a)} ${sn(b)}; model ${sn(y)} = ${sn(a)}|${sn(b)} / ss3 effectsize; run;`
      }
    };
  },

  mcnemar(p) {
    const { a, b } = p;
    if (!a || !b) fail("請選擇兩個配對二元類別變數。");
    if (a === b) fail("兩個變數必須不同。");
    const rows = cases([a, b]), la = levels(a, rows), lb = levels(b, rows);
    if (la.length !== 2 || lb.length !== 2) fail("McNemar 檢定需要兩個變數都剛好只有 2 個類別。");
    const posRe = /^(是|yes|y|1|true|有|通過|成功|陽性|罹病|達標)$/i;
    const p1 = la.find(l => posRe.test(l)) ?? la[1], n1 = la.find(l => l !== p1);
    const p2 = lb.find(l => posRe.test(l)) ?? lb[1], n2 = lb.find(l => l !== p2);
    let aa = 0, bb = 0, cc = 0, dd = 0;
    rows.forEach(r => {
      const x = r[a] === p1, y = r[b] === p2;
      if (x && y) aa++; else if (x && !y) bb++; else if (!x && y) cc++; else dd++;
    });
    const n = rows.length, disc = bb + cc;
    const chi = disc > 0 ? (bb - cc) ** 2 / disc : 0;
    const chiC = disc > 0 ? Math.max(0, Math.abs(bb - cc) - 1) ** 2 / disc : 0;
    const pChi0 = pChi(chi, 1), pChiC = pChi(chiC, 1);
    // Exact two-sided binomial p-value on discordant pairs
    let pExact = 1;
    if (disc > 0) {
      const k = Math.min(bb, cc);
      let tail = 0;
      for (let i = 0; i <= k; i++) tail += Math.exp(lgamma(disc + 1) - lgamma(i + 1) - lgamma(disc - i + 1) - disc * Math.LN2);
      pExact = Math.min(1, 2 * tail);
    }
    const useExact = disc < 25;
    const mp = useExact ? pExact : pChiC, sig = mp < 0.05;
    const or = (cc + (bb === 0 || cc === 0 ? 0.5 : 0)) / (bb + (bb === 0 || cc === 0 ? 0.5 : 0));

    const ct = tbl([`${esc(a)} ＼ ${esc(b)}`, esc(p2), esc(n2), "合計"], [
      [esc(p1), aa, bb, aa + bb],
      [esc(n1), cc, dd, cc + dd],
      ["合計", aa + cc, bb + dd, n]
    ], { cap: "配對 2×2 列聯表", note: `不一致配對：由「${esc(p1)}→${esc(n2)}」共 ${bb} 人，由「${esc(n1)}→${esc(p2)}」共 ${cc} 人。` });

    const tests = tbl(["檢定", "統計量", I("p"), "配對變化比（c / b）"], [
      { cells: [`McNemar 精確二項檢定${useExact ? ' <span class="pill main">主要結果</span>' : ""}`, `b = ${bb}, c = ${cc}`, fp(pExact), fx(or)], cls: useExact ? "hl" : "" },
      { cells: [`McNemar 連續校正卡方${!useExact ? ' <span class="pill main">主要結果</span>' : ""}`, `${I("χ")}²(1) = ${fx(chiC)}`, fp(pChiC), "—"], cls: !useExact ? "hl" : "" },
      ["McNemar 未校正卡方", `${I("χ")}²(1) = ${fx(chi)}`, fp(pChi0), "—"]
    ], { cap: "檢定結果", leftCols: [1] });

    const checks = [
      { s: useExact ? "info" : "ok", name: "不一致配對數", text: `共有 ${disc} 組狀態改變（${useExact ? "< 25，自動以精確二項檢定為主" : "≥ 25，適用連續校正卡方近似"}）。` },
      { s: "info", name: "陽性率變化", text: `${esc(a)}「${esc(p1)}」比例 ${fx(100 * (aa + bb) / n, 1)}% → ${esc(b)}「${esc(p2)}」比例 ${fx(100 * (aa + cc) / n, 1)}%。` }
    ];

    const apa = `McNemar ${useExact ? "精確檢定" : "檢定"}（${I("N")} = ${n}）顯示，受試者在${esc(a)}（${fx(100 * (aa + bb) / n, 1)}%）與${esc(b)}（${fx(100 * (aa + cc) / n, 1)}%）間的陽性比例${sig ? "有顯著改變" : "無顯著改變"}，${useExact ? pEq(pExact) : `${I("χ")}²(1) = ${fx(chiC)}, ${pEq(pChiC)}`}。`;

    return {
      title: `McNemar 配對檢定：${a} → ${b}`,
      vars: [a, b],
      headline: `${esc(a)}（${fx(100 * (aa + bb) / n, 1)}%）至${esc(b)}（${fx(100 * (aa + cc) / n, 1)}%）的狀態比例${sig ? "有顯著變化" : "未達顯著變化"}（${pEq(mp)}）。`,
      n, checks, tables: [ct, tests],
      charts: [fig(svgStack([[aa, bb], [cc, dd]], [p1, n1], [p2, n2], a, b), `各「${esc(a)}」原始狀態在「${esc(b)}」的轉變比例。`)],
      apa, teach: "mcnemar",
      code: {
        R: `tab <- table(d[[${pq(a)}]], d[[${pq(b)}]])\nmcnemar.test(tab, correct = TRUE)\nexact2x2::mcnemar.exact(tab)`,
        Python: `from statsmodels.stats.contingency_tables import mcnemar\nct = pd.crosstab(d[${pq(a)}], d[${pq(b)}])\nprint(mcnemar(ct, exact=${useExact ? "True" : "False"}))`,
        SPSS: `CROSSTABS /TABLES=${a} BY ${b} /STATISTICS=MCNEMAR.`,
        Stata: `tabulate ${a} ${b}, exact`,
        SAS: `proc freq data=d; tables ${sn(a)}*${sn(b)} / agree; run;`
      }
    };
  },

  onesamp(p) {
    const { y } = p, mu0 = Number.isFinite(+p.mu) ? +p.mu : 0;
    if (!y) fail("請選擇數值變數。");
    const a = cases([y]).map(r => +r[y]), n = a.length;
    if (n < 3) fail("有效資料少於 3 筆。");
    const m = mean(a), s = sd(a), se = s / Math.sqrt(n), diff = m - mu0;
    const t = diff / se, df = n - 1, pv = pT2(t, df), q = qt(0.975, df), d = diff / s;
    const wx = wilcoxonSR(a.map(v => v - mu0));
    const nc = normCheck(a, y), nonpar = nc.fail;
    const checks = [nc, outlierCheck(a, y)];
    const desc = tbl(["變數", I("n"), I("M"), I("SD"), I("Mdn"), "基準值 μ₀", "95% CI"], [[esc(y), n, fx(m), fx(s), fx(quant(a, 0.5)), fx(mu0), `[${fx(m - q * se)}, ${fx(m + q * se)}]`]], { cap: "單樣本描述統計" });
    const tests = tbl(["檢定", "統計量", I("df"), I("p"), "效果量"], [
      { cells: [`單樣本 t 檢定${!nonpar ? ' <span class="pill main">主要結果</span>' : ""}`, `${I("t")} = ${fx(t)}`, df, fp(pv), `Cohen's ${I("d")} = ${fx(d)}`], cls: !nonpar ? "hl" : "" },
      { cells: [`Wilcoxon 符號等級${nonpar ? ' <span class="pill main">主要結果</span>' : ""}`, `${I("W")} = ${fx(wx.W, 1)}, ${I("z")} = ${fx(wx.z)}`, "—", fp(wx.p), `${I("r")} = ${fr(wx.r)}`], cls: nonpar ? "hl" : "" }
    ], { cap: `檢驗是否等於基準值 μ₀ = ${fx(mu0)}`, leftCols: [1] });
    const sig = (nonpar ? wx.p : pv) < 0.05;
    const apa = `單樣本 ${I("t")} 檢定顯示，${esc(y)}（${I("M")} = ${fx(m)}, ${I("SD")} = ${fx(s)}）與基準值 ${fx(mu0)} ${sig ? "有顯著差異" : "沒有顯著差異"}，${I("t")}(${df}) = ${fx(t)}, ${pEq(pv)}, Cohen's ${I("d")} = ${fx(d)}。`;
    return {
      title: `單樣本 t 檢定：${y} vs μ₀ = ${fx(mu0)}`,
      vars: [y],
      headline: `${esc(y)}平均數（${fx(m)}）${sig ? `顯著${diff > 0 ? "高於" : "低於"}` : "未顯著偏離"}基準值 ${fx(mu0)}（${pEq(nonpar ? wx.p : pv)}）。`,
      n, checks, tables: [desc, tests],
      charts: [fig(svgHist(a, y, { ref: mu0 }), `虛線為檢驗基準值 μ₀ = ${fx(mu0)}。`)],
      apa, teach: "onesamp", plan: planLine(nT(d, true), `d = ${fx(d)}`, "共"),
      code: {
        R: `t.test(d[[${pq(y)}]], mu = ${mu0})\nwilcox.test(d[[${pq(y)}]], mu = ${mu0}, exact = FALSE)`,
        Python: `x = d[${pq(y)}].dropna()\nprint(stats.ttest_1samp(x, popmean=${mu0}))\nprint(stats.wilcoxon(x - ${mu0}))\n\n# Seaborn 分布與基準線圖\nsns.histplot(x, kde=True)\nplt.axvline(${mu0}, ls="--", color="goldenrod", label="mu0=${mu0}")\nplt.legend(); plt.tight_layout(); plt.savefig("onesamp.png", dpi=300)`,
        SPSS: `T-TEST /TESTVAL=${mu0} /VARIABLES=${y}.`,
        Stata: `ttest ${y} == ${mu0}\nsignrank ${y} = ${mu0}`,
        SAS: `proc ttest data=d h0=${mu0}; var ${sn(y)}; run;`
      }
    };
  }
};

/* ------------------------------------------------------------------ Guide Reference Tables (100% Parity) */
const REQ = [
  ["缺點", "只會按按鈕、不懂統計（SPSS、Excel）", "B C", "done", "每個結果附教學解說模式（概念、時機、解讀、陷阱），並可連接 AI 白話解釋"],
  ["缺點", "商業授權昂貴（SAS、SPSS、Stata、JMP、Minitab）", "A B C", "done", "完全免費開源，瀏覽器開啟即用；12 大方法全內建免另購模組"],
  ["缺點", "點選操作難以重現（SPSS）", "A B", "done", "每一步寫入分析紀錄並計算資料指紋，一鍵複製完整 R／Python 腳本"],
  ["缺點", "R、Python 學習曲線陡、錯誤訊息難懂", "A B C", "done", "免寫程式即可分析，同時產出 5 種軟體語法與 seaborn 繪圖碼供學習"],
  ["缺點", "Python 傳統統計輸出不完整", "A B", "done", "完整產出描述表、檢定表、效果量、95% CI、事後比較與假設診斷"],
  ["缺點", "跨軟體結果不一致", "A C", "done", "五種軟體語法標明預設差異（Welch、Holm、中位數 Levene、Wald CI）"],
  ["缺點", "Excel 容易出錯、無法重現", "A C", "done", "匯入後自動判斷型態、標示缺失與極端值，可逐格修改並完整記錄"],
  ["缺點", "JASP、jamovi 資料管理與進階方法有限", "A B C", "part", "內建缺失代碼、反向計分、計算新變數、檔案合併、長轉寬、ANCOVA、LMM 與 CFA"],
  ["缺點", "圖表客製化不足（SPSS、SAS、Stata）", "A B C", "done", "19 種出版風格（含 Python seaborn darkgrid/whitegrid、Nature、Lancet、APA）＋自訂色盤、字型、字級、座標軸範圍刻度與 PNG/SVG 匯出"],
  ["缺點", "大資料處理能力（R、SPSS、JASP）", "A B", "todo", "瀏覽器建議數萬筆以內；超大資料請改用 Python／DuckDB／SAS"],
  ["期望", "AI 統計助理：依研究問題推薦方法", "A B C", "done", "方法顧問支援自然語言詢問，僅傳送變數摘要不送原始資料"],
  ["期望", "自動假設檢查與誤用警示", "A B C", "done", "自動檢查常態、變異數同質、共線性、斜率同質、期望次數、極端值、反向題與 EPV"],
  ["期望", "效果量與信賴區間為預設輸出", "A C", "done", "所有檢定預設報告效果量（g、dz、ω²、偏 η²、V、r、OR）與 95% CI"],
  ["期望", "整合檢定力與樣本數分析", "A", "done", "獨立樣本數規劃頁（含流失率與檢定力曲線），且結果卡提供下次收案建議"],
  ["期望", "自動產生學術報告（APA）", "A B C", "done", "APA 報告文字、一鍵複製到 Word、下載獨立 HTML 報告與多工作表 Excel"],
  ["期望", "資料清理：缺失、重複、極端值、反向題、合併", "A C", "done", "全部內建並支援長格式轉寬格式（Long → Wide）"],
  ["期望", "團隊研究專案與報告協作", "C", "done", "專案與報告工作區支援一鍵彙整分析卡片、編修評論與 .bionova.json 專案包交換"],
  ["期望", "資料隱私與 AI 透明", "A C", "done", "所有運算於本機執行，原始資料永不上傳"]
];

const MTAB = [
  ["描述資料（Table 1）", "任何", "平均數、標準差", "中位數、四分位距", "可直接分析"],
  ["兩組平均比較", "數值 × 兩組", "Welch t 檢定", "Mann-Whitney U", "可直接分析"],
  ["前後測配對比較", "兩數值（同一人）", "成對 t 檢定", "Wilcoxon 符號等級", "可直接分析"],
  ["三組以上平均比較", "數值 × 多組", "ANOVA／Welch ANOVA", "Kruskal-Wallis", "可直接分析"],
  ["類別關聯性", "類別 × 類別", "卡方獨立性檢定", "Fisher 精確檢定", "可直接分析"],
  ["兩連續變數相關", "數值 × 數值", "Pearson r", "Spearman ρ", "可直接分析"],
  ["預測連續結果", "多個預測變數", "多元線性迴歸", "穩健標準誤、分量迴歸", "可直接分析"],
  ["預測二元結果", "兩類結果", "二元邏輯斯迴歸（OR）", "Firth 迴歸", "可直接分析"],
  ["控制基準期比較各組", "數值 × 多組 + 共變數", "共變數分析（ANCOVA）", "含交互作用迴歸", "可直接分析"],
  ["量表內部一致性", "同量表多題項", "Cronbach's α、題項分析", "McDonald's ω", "可直接分析"],
  ["縱貫追蹤與重複測量", "多時間點 ± 分組", "線性混合模型、RM-ANOVA", "Friedman 檢定", "可直接分析"],
  ["量表構念效度", "多題項、多因素", "CFA、ω、AVE、HTMT", "IRT", "可直接分析"],
  ["存活分析", "時間到事件（含設限）", "Kaplan-Meier、Log-Rank", "Cox 比例風險迴歸", "可直接分析"],
  ["診斷試驗效能評估", "生物指標 × 二元診斷", "ROC 曲線、AUC、Youden 切點", "敏感度／特異度／PPV", "可直接分析"],
  ["雙因子交互作用", "數值 × 因子 A × 因子 B", "雙因子 ANOVA（Type III）", "單純主要效果分析", "可直接分析"],
  ["配對二元狀態變化", "前後兩個二元類別", "McNemar 精確／校正檢定", "配對勝算比", "可直接分析"],
  ["單樣本基準值檢定", "單一數值 vs 目標 μ₀", "單樣本 t 檢定", "Wilcoxon 符號等級", "可直接分析"],
  ["巢套多層次資料", "病患在醫院／學生在班級", "多層次線性模型", "GEE", "R lme4／Stata mixed／jamovi GAMLj"],
  ["中介、調節與 SEM", "多潛在變數路徑", "路徑分析、SEM", "PLS-SEM", "R lavaan／Stata sem／SPSS AMOS"],
  ["時間序列", "依時間等距排列", "ARIMA、VAR、GARCH", "指數平滑", "R forecast／Python statsmodels"],
  ["因果推論", "觀察性資料", "DID、IV、傾向分數配對", "合成控制", "Stata／R fixest、MatchIt"],
  ["貝氏統計", "納入先驗分布", "貝氏 t 檢定、階層模型", "—", "JASP／R brms"]
];

const NEEDS = [["free", "免費"], ["nocode", "不寫程式"], ["cutting", "最新方法"], ["bigdata", "大量資料"], ["regulated", "法規稽核送件"], ["ml", "機器學習"], ["causal", "因果推論"], ["doe", "實驗設計品管"], ["bayes", "貝氏統計"], ["teach", "教學入門"]];

const SOFT = [
  { n: "R", cost: "免費開源", good: "生統與學術方法最全；ggplot2 出版圖表；Quarto 可重現報告", bad: "學習曲線較陡；套件版本相依", best: "生物統計、學術研究、統計教學", s: { free: 2, nocode: 0, cutting: 2, bigdata: 1, regulated: 1, ml: 1, causal: 2, doe: 1, bayes: 2, teach: 1 } },
  { n: "Python", cost: "免費開源", good: "資料科學與 AI 生態完整；seaborn/matplotlib 彈性高", bad: "傳統檢定與混合模型輸出較分散", best: "資料科學、機器學習、工程整合", s: { free: 2, nocode: 0, cutting: 1, bigdata: 2, regulated: 0, ml: 2, causal: 1, doe: 0, bayes: 1, teach: 0 } },
  { n: "SAS／Viya", cost: "昂貴商業授權", good: "FDA 臨床試驗送件與 CDISC 標準；超大資料處理穩健", bad: "授權費高昂；繪圖彈性偏低", best: "藥廠臨床試驗、政府與金融稽核", s: { free: 0, nocode: 0, cutting: 1, bigdata: 2, regulated: 2, ml: 1, causal: 1, doe: 1, bayes: 1, teach: 0 } },
  { n: "SPSS", cost: "年訂閱約 1,524 美元起", good: "選單操作直覺；問卷編碼管理友善", bad: "進階模組另購；純點選不易重現", best: "護理、醫管、社會科學、教育", s: { free: 0, nocode: 2, cutting: 0, bigdata: 0, regulated: 1, ml: 0, causal: 0, doe: 0, bayes: 0, teach: 1 } },
  { n: "Stata", cost: "分級商業授權", good: "語法一致優雅；流病、存活、panel 與因果推論極佳", bad: "繪圖語法偏繁瑣；機器學習較弱", best: "流行病學、公共衛生、經濟學", s: { free: 0, nocode: 1, cutting: 1, bigdata: 1, regulated: 1, ml: 0, causal: 2, doe: 0, bayes: 1, teach: 1 } },
  { n: "JASP", cost: "免費開源", good: "內建完整貝氏統計；即時結果更新；APA 表格", bad: "資料整理與大資料能力有限", best: "心理學、貝氏入門、課堂教學", s: { free: 2, nocode: 2, cutting: 0, bigdata: 0, regulated: 0, ml: 0, causal: 0, doe: 0, bayes: 2, teach: 2 } },
  { n: "jamovi", cost: "免費開源", good: "試算表介面＋顯示對應 R 語法；社群模組多", bad: "模組品質不一；資料管理受限", best: "SPSS 免費替代、生統初學者", s: { free: 2, nocode: 2, cutting: 1, bigdata: 0, regulated: 0, ml: 0, causal: 0, doe: 0, bayes: 1, teach: 2 } },
  { n: "JMP", cost: "約 1,390 美元／年起", good: "互動探索圖表與 DOE 實驗設計極強", bad: "生醫進階統計模型廣度不如 R／SAS", best: "半導體、生技製程、品質工程", s: { free: 0, nocode: 2, cutting: 0, bigdata: 1, regulated: 1, ml: 1, causal: 0, doe: 2, bayes: 0, teach: 1 } },
  { n: "Minitab", cost: "約 1,851 美元／年起", good: "六標準差與品管管制圖標準工具", bad: "生醫與社科模型較少", best: "品質管理、製程改善", s: { free: 0, nocode: 2, cutting: 0, bigdata: 0, regulated: 1, ml: 0, causal: 0, doe: 2, bayes: 0, teach: 1 } },
  { n: "Excel", cost: "Office 授權", good: "普及度最高；適合資料登錄與樞紐彙總", bad: "推論方法少；易誤轉格式且不可重現", best: "原始資料整理與初步檢視", s: { free: 0, nocode: 2, cutting: 0, bigdata: 0, regulated: 0, ml: 0, causal: 0, doe: 0, bayes: 0, teach: 0 } }
];
