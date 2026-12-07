(function(){
'use strict';
const D = window.PALGHAR_DATA;
const A = D.assumptions;
const $ = (s, el) => (el || document).querySelector(s);
const $$ = (s, el) => Array.from((el || document).querySelectorAll(s));
const SRC = {}; D.sources.forEach(s => SRC[s.id] = s);
const VADHVAN = {lat: 19.93, lon: 72.70};
const CHARTS = {};

/* ---------- formatting ---------- */
const inr = n => (n == null || isNaN(n)) ? 'n/a' : Math.round(n).toLocaleString('en-IN');
const lakh = n => (n / 1e5).toLocaleString('en-IN', {maximumFractionDigits: 1}) + ' lakh';
const crore = n => 'Rs ' + (n / 1e7).toLocaleString('en-IN', {maximumFractionDigits: 2}) + ' crore';
const money = n => n >= 1e7 ? crore(n) : n >= 1e5 ? 'Rs ' + lakh(n) : 'Rs ' + inr(n);
const pct = (n, d) => (n * 100).toFixed(d == null ? 0 : d) + '%';
const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'}[c]));
function src(ids){
  if (!ids) return '';
  const arr = Array.isArray(ids) ? ids : [ids];
  return arr.filter(Boolean).map(id => {
    const s = SRC[id]; if (!s) return '';
    return `<a class="src" href="${esc(s.url)}" target="_blank" rel="noopener" title="${esc(s.org + ': ' + s.title + ' (' + s.published + ')')}">[${id}]</a>`;
  }).join('');
}
function conf(c){
  const k = /^High/.test(c) ? 'H' : /^Medium/.test(c) ? 'M' : /^Low/.test(c) ? 'L' : 'F';
  return `<span class="chip c-${k}">${esc(c)}</span>`;
}
const EST = '<span class="chip tag-est">Model estimate</span>';
function haversine(a, b){
  const R = 6371, toR = x => x * Math.PI / 180;
  const dLat = toR(b.lat - a.lat), dLon = toR(b.lon - a.lon);
  const h = Math.sin(dLat/2)**2 + Math.cos(toR(a.lat))*Math.cos(toR(b.lat))*Math.sin(dLon/2)**2;
  return 2 * R * Math.asin(Math.sqrt(h));
}
D.talukas.forEach(t => { t.kmToPort = Math.round(haversine(t, VADHVAN)); t.indPer1000 = t.largeEmp / t.pop2011 * 1000; });

/* ---------- CSV / download ---------- */
function toCSV(rows){
  if (!rows.length) return '';
  const cols = Object.keys(rows[0]);
  const q = v => { v = Array.isArray(v) ? v.join('; ') : (v == null ? '' : String(v)); return /[",\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; };
  return cols.join(',') + '\n' + rows.map(r => cols.map(c => q(r[c])).join(',')).join('\n');
}
function download(name, text, type){
  const b = new Blob([text], {type: type || 'text/plain'});
  const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = name; document.body.appendChild(a); a.click(); a.remove();
}

/* ---------- generic table ---------- */
function table(el, rows, cols, opts){
  opts = opts || {};
  let sortKey = null, dir = 1, filt = '';
  const wrap = typeof el === 'string' ? $(el) : el;
  const id = 't' + Math.random().toString(36).slice(2, 7);
  const filters = opts.filters || [];
  wrap.innerHTML = `<div class="tools noprint">
    <input type="search" placeholder="Filter rows" data-f="txt" aria-label="Filter rows">
    ${filters.map(f => `<select data-f="${f.key}" aria-label="${esc(f.label)}"><option value="">${esc(f.label)}: all</option>${[...new Set(rows.map(r => r[f.key]).flat())].filter(Boolean).sort().map(v => `<option>${esc(v)}</option>`).join('')}</select>`).join('')}
    <button class="btn" data-x="csv">CSV</button><button class="btn" data-x="json">JSON</button>
    <span class="chip" data-count></span></div>
    <div class="tbl-wrap"><table id="${id}"><thead><tr>${cols.map(c => `<th class="${c.num ? 'num' : ''}" data-k="${c.k}" tabindex="0">${esc(c.h)}</th>`).join('')}</tr></thead><tbody></tbody></table></div>`;
  const tb = $('tbody', wrap);
  function render(){
    let r = rows.slice();
    const txt = $('[data-f=txt]', wrap).value.toLowerCase();
    if (txt) r = r.filter(x => JSON.stringify(x).toLowerCase().includes(txt));
    filters.forEach(f => { const v = $(`[data-f="${f.key}"]`, wrap).value; if (v) r = r.filter(x => [].concat(x[f.key]).includes(v)); });
    if (sortKey) r.sort((a, b) => { const x = a[sortKey], y = b[sortKey]; return (typeof x === 'number' && typeof y === 'number' ? x - y : String(x).localeCompare(String(y))) * dir; });
    tb.innerHTML = r.map(x => `<tr>${cols.map(c => `<td class="${c.num ? 'num' : ''}">${c.f ? c.f(x) : esc(x[c.k])}</td>`).join('')}</tr>`).join('');
    $('[data-count]', wrap).textContent = r.length + ' of ' + rows.length + ' rows';
    wrap._rows = r;
  }
  $$('th', wrap).forEach(th => { const go = () => { const k = th.dataset.k; dir = sortKey === k ? -dir : 1; sortKey = k; render(); }; th.onclick = go; th.onkeydown = e => { if (e.key === 'Enter') go(); }; });
  $$('[data-f]', wrap).forEach(i => i.oninput = render);
  $('[data-x=csv]', wrap).onclick = () => download((opts.name || 'table') + '.csv', toCSV(wrap._rows), 'text/csv');
  $('[data-x=json]', wrap).onclick = () => download((opts.name || 'table') + '.json', JSON.stringify(wrap._rows, null, 1), 'application/json');
  render();
}

/* ---------- charts ---------- */
const PAL = ['#13315C', '#1B8A8A', '#5B8DB8', '#B7791F', '#7A9CB8', '#2BA39B', '#8E6C8A', '#B23A3A'];
function chart(id, cfg){
  if (CHARTS[id]) CHARTS[id].destroy();
  const el = document.getElementById(id); if (!el || !window.Chart) return;
  cfg.options = Object.assign({responsive: true, maintainAspectRatio: false, plugins: {legend: {labels: {boxWidth: 12, font: {size: 11}}}}, animation: false}, cfg.options || {});
  CHARTS[id] = new Chart(el, cfg);
}

/* ---------- model: demography ---------- */
function projPop(year, g){ g = g == null ? A.demography.annualGrowthPct / 100 : g; return A.demography.census2011Pop * Math.pow(1 + g, year - 2011); }

/* ---------- model: employment ---------- */
function employment(p){
  const yrs = []; for (let y = 2026; y <= 2040; y++) yrs.push(y);
  const out = yrs.map(y => {
    const d = p.delayYears;
    // construction: ramps from start to peak, tapers to 20% of peak by full year
    const cs = p.constructionStart + d, cp = p.constructionPeakYear + d, p1 = p.phase1Year + d, fy = p.fullYear + d;
    let cons = 0;
    if (y >= cs && y <= cp) cons = p.constructionPeak * (y - cs + 1) / (cp - cs + 1);
    else if (y > cp && y <= fy) cons = p.constructionPeak * Math.max(0.2, 1 - (y - cp) / (fy - cp) * 0.8);
    // throughput (million TEU)
    let teu = 0;
    if (y >= p1) teu = p.phase1TEUm * 0.4 + (Math.min(y, p1 + 3) - p1) / 3 * p.phase1TEUm * 0.6;
    if (y > p1 + 3) teu = p.phase1TEUm + (p.fullTEUm - p.phase1TEUm) * Math.min(1, (y - p1 - 3) / Math.max(1, fy - p1 - 3));
    const autoF = 1 - p.automationDrag;
    const direct = teu * p.directJobsPerMTEU * autoF;
    const indirect = direct * p.indirectMultiplier;
    const induced = (direct + indirect) * p.inducedMultiplier * 0.3;
    const total = cons + direct + indirect + induced;
    const local = total * p.localCapture;
    const logistics = indirect * p.logisticsShareOfIndirect;
    return {year: y, construction: Math.round(cons), direct: Math.round(direct), indirect: Math.round(indirect), induced: Math.round(induced), total: Math.round(total), local: Math.round(local), logisticsRoles: Math.round(logistics), teuM: +teu.toFixed(1)};
  });
  return out;
}

/* ---------- model: finance ---------- */
function finance(n, f){
  const perVar = f.courseDelivery + f.softwareSeat + f.mobilisation + f.assessment + f.placement + f.bridgeCourse
    + f.transportPerMonth * f.months + f.stipendPerMonth * f.months + f.residentialPerMonth * f.months * f.residentialShare;
  const variable = perVar * n;
  const seatsYear = f.seatsPerCentre * f.batchesPerCentrePerYear;
  const centres = Math.max(1, Math.ceil(n / seatsYear));
  const capex = centres * f.labCapexPerCentre;
  const pm = variable * f.pmPct, me = variable * f.mePct;
  const cont = (variable + pm + me) * f.contingencyPct;
  const evalc = f.evalLumpSum * (n > 2000 ? 2 : 1);
  const total = variable + pm + me + cont + evalc + capex;
  const trained = n * f.completion, certified = trained * f.certification, placed = trained * f.placement, sustained = placed * f.retention12m;
  const annualWageBill = sustained * f.startingPay * 12;
  return {n, perVar, variable, centres, capex, pm, me, cont, evalc, total, trained, certified, placed, sustained,
    perEnrolled: total / n, perTrained: total / trained, perCertified: total / certified, perPlaced: total / placed, perSustained: total / sustained, annualWageBill, payback: total / annualWageBill};
}

/* ---------- pages ---------- */
const PAGES = [
 ['g', 'Briefing'],
 ['exec', 'Executive Briefing'], ['glance', 'Palghar at a Glance'], ['talukas', 'Taluka Intelligence'],
 ['g', 'Port and economy'],
 ['port', 'Vadhvan Port Tracker'], ['skilling', 'Existing Skilling Landscape'], ['industry', 'Industrial Atlas'], ['employment', 'Employment Forecast'],
 ['g', 'Human capital'],
 ['education', 'Education and Training'], ['skills', 'Skill Gap and Careers'], ['inclusion', 'Tribal, Rural and Coastal'],
 ['g', 'Partnership'],
 ['stakeholders', 'Stakeholders'], ['funding', 'Schemes, CSR and Funding'], ['softlink', 'Softlink Academy'], ['partnership', 'Partnership and Pilot'], ['finance', 'Financial Model'], ['roadmap', 'Implementation Roadmap'],
 ['g', 'Assurance'],
 ['risks', 'Risks and Critical Assessment'], ['research', 'Primary Research Plan'], ['comparators', 'Lessons from Other Ports'], ['proposal', 'Formal Proposal'], ['sources', 'Sources, Gaps and Data']
];
const R = {};

R.exec = () => {
  const y = 2026, pop26 = projPop(y), youth = pop26 * A.demography.youthShare15_29;
  const base = employment(Object.assign({}, A.employment, A.scenarios.base));
  const b30 = base.find(r => r.year === 2032), b40 = base.find(r => r.year === 2040);
  const pilot = finance(300, A.finance);
  return `<h1>Executive Briefing</h1>
  <p class="lede">A five-minute view for JNPA decision-makers. Census figures are 2011 (the latest available); projections are labelled as model estimates. Every figure links to its source.</p>
  <div class="grid g4">
   <div class="kpi"><b>8</b><span>Talukas, 1,008 villages, 876 in scheduled areas</span><small>${src('S01')}</small></div>
   <div class="kpi"><b>29.9 lakh</b><span>Population, Census 2011</span><small>Not a 2026 figure ${src('S02')}</small></div>
   <div class="kpi"><b>${lakh(pop26)}</b><span>Projected population, 2026</span><small>${EST} at ${A.demography.annualGrowthPct}% a year</small></div>
   <div class="kpi"><b>${lakh(youth)}</b><span>Youth aged 15-29, 2026</span><small>${EST} 27% share assumed</small></div>
   <div class="kpi"><b>37.4%</b><span>Scheduled Tribe share (11.18 lakh)</span><small>Over 90% in four talukas ${src('S01')}</small></div>
   <div class="kpi"><b>46.5% to 76.9%</b><span>Literacy range: Mokhada to Vasai</span><small>${src('S01')}</small></div>
   <div class="kpi"><b>Rs 76,220 cr</b><span>Vadhvan Port approved cost</span><small>Phase 1 target 2030 ${src(['S06', 'S07'])}</small></div>
   <div class="kpi"><b>7,000+</b><span>Youth already trained by VPPL, 24 programmes</span><small>As of Jun 2026 ${src('S08')}</small></div>
  </div>
  <div class="callout"><b>Central finding.</b> Vadhvan Port's own skilling programme already covers terminal operations, welding, fitting, electrical, seafaring and digital literacy. What no one in the district is yet training for at scale is the largest job pool the port will create: the commercial logistics ecosystem of freight forwarding, customs documentation, warehousing systems, transport coordination and trade compliance. That is the gap Softlink Academy is equipped to close, and those jobs exist today in the Mumbai region, years before the port opens.</div>
  <div class="grid g2">
  <div class="card"><h3>What JNPA should know</h3><ul class="tight">
   <li><b>Two Palghars.</b> Vasai and Palghar talukas hold 63% of the population and most industry; Jawhar, Mokhada, Vikramgad and Talasari are over 90% ST with literacy near 47-54% ${src('S01')}.</li>
   <li><b>Industry is concentrated.</b> Registered large-industry employment is 22,012 in Palghar taluka and 9,194 in Wada; three talukas show none ${src('S04')}.</li>
   <li><b>The port is real but early.</b> Breakwater (Rs 5,301 cr) and nearshore contracts are awarded; the Rs 22,323 cr offshore bund package was under evaluation with no confirmed award found by 7 Dec 2026 ${src(['S11', 'S13'])}.</li>
   <li><b>The 12 lakh jobs figure is not a district forecast.</b> It has no published methodology and covers direct and indirect opportunities nationally ${src('S06')}. Our base case: about ${inr(b30.total)} jobs supported in 2032 and ${inr(b40.total)} by 2040 in the port ecosystem ${EST}.</li>
   <li><b>Trust is a binding constraint.</b> Fishworker and Adivasi organisations have marched against the port as recently as January and October 2026 ${src(['S42', 'S07'])}.</li>
   <li><b>Training volume is not the outcome.</b> National placement under PMKVY 1.0-3.0 was about 22% ${src('S20')}.</li>
  </ul></div>
  <div class="card"><h3>Decisions sought from JNPA</h3><ol class="tight">
   <li>Approve a <b>90-day validation phase</b>: employer demand survey, institution audit and household sample (about Rs 40 lakh) ${EST}.</li>
   <li>Subject to the validation gate, approve a <b>12-month pilot for 300 youth</b> as a logistics and EXIM track inside the Vadhvan Port Skilling Programme (illustrative budget ${crore(pilot.total)}).</li>
   <li>Share the <b>VPPL Manpower Study Projections Report</b> so forecasts can be aligned.</li>
   <li>Nominate a <b>nodal officer</b> and enable port and terminal exposure visits.</li>
   <li>Confirm the <b>funding route</b>: CSR through an eligible implementing agency, or procurement of training services.</li>
  </ol>
  <p class="note">Softlink Academy contributes curriculum, Logi-Sys and Live Impex training licences, faculty development, assessment and employer mobilisation across its customer base.</p></div>
  </div>
  <h2>How the port creates successive waves of opportunity</h2>
  <div class="grid g2"><div class="flow">
   <div style="background:#0B2545">Vadhvan Port<small>Infrastructure investment, 2026-2030</small></div><div class="arr">&darr;</div>
   <div style="background:#13315C">Industrial and logistics expansion<small>CFS, warehousing, manufacturing, Dapchari agro-export hub</small></div><div class="arr">&darr;</div>
   <div style="background:#1D5C8C">Workforce demand<small>Technical, operational, commercial and digital skills</small></div><div class="arr">&darr;</div>
   <div style="background:#1B8A8A">Local human capital development<small>Softlink Academy with VPPL, DVET and institutions</small></div><div class="arr">&darr;</div>
   <div style="background:#2F7D4F">Inclusive economic growth<small>Employment, incomes, entrepreneurship</small></div>
  </div>
  <div class="card"><h3>Base-case employment in the port ecosystem ${EST}</h3><div class="chartbox"><canvas id="ch-exec"></canvas></div><p class="note">Adjust every assumption in Employment Forecast.</p></div></div>
  <h2>Strongest proposition</h2><p>Palghar must prepare its youth before the port prepares its workforce. Softlink Academy can help make that happen, as a complement to what VPPL has started, not a replacement for it.</p>`;
};
R.exec.after = () => {
  const base = employment(Object.assign({}, A.employment, A.scenarios.base));
  chart('ch-exec', {type: 'bar', data: {labels: base.map(r => r.year), datasets: [
    {label: 'Construction', data: base.map(r => r.construction), backgroundColor: PAL[3], stack: 's'},
    {label: 'Direct port', data: base.map(r => r.direct), backgroundColor: PAL[0], stack: 's'},
    {label: 'Indirect', data: base.map(r => r.indirect), backgroundColor: PAL[1], stack: 's'},
    {label: 'Induced', data: base.map(r => r.induced), backgroundColor: PAL[2], stack: 's'}]},
    options: {scales: {x: {stacked: true}, y: {stacked: true, title: {display: true, text: 'Jobs supported'}}}}});
};

R.glance = () => {
  const T = D.talukas;
  return `<h1>Palghar at a Glance</h1>
  <p class="lede">Palghar became Maharashtra's 36th district on 1 August 2014, carved out of Thane. Figures below are Census 2011 as published on the district portal; they are not current population counts.</p>
  <div class="grid g4">
   <div class="kpi"><b>4,697 sq km</b><span>Area (4,69,699 ha)</span><small>${src('S01')}</small></div>
   <div class="kpi"><b>477</b><span>Gram panchayats</span><small>${src('S01')}</small></div>
   <div class="kpi"><b>66.65%</b><span>Literacy (male 72.2, female 59.3)</span><small>Census 2011 ${src('S01')}</small></div>
   <div class="kpi"><b>934</b><span>Females per 1,000 males</span><small>Census 2011</small></div>
   <div class="kpi"><b>Rs 30,138 cr</b><span>District exports, previous year</span><small>Stated by officials, 2026 ${src('S25')}</small></div>
   <div class="kpi"><b>Rs 859 cr</b><span>District annual plan 2026-27</span><small>Approved Jul 2026 ${src('S22')}</small></div>
   <div class="kpi"><b>Rs 5,097 cr</b><span>Investment proposals, 95 MoUs, 7,830 jobs</span><small>District summit 2026; proposals, not investment ${src('S24')}</small></div>
   <div class="kpi"><b>Not published</b><span>Palghar-only district income</span><small>DES reports Thane and Palghar combined ${src('S41')}</small></div>
  </div>
  <div class="grid g2" style="margin-top:12px">
   <div class="card"><h3>Population by taluka, Census 2011</h3><div class="chartbox"><canvas id="ch-pop"></canvas></div></div>
   <div class="card"><h3>ST share and literacy by taluka</h3><div class="chartbox"><canvas id="ch-st"></canvas></div></div>
  </div>
  <h2>Taluka table</h2><div id="tb-glance"></div>
  <p class="note warn">District income: the Directorate of Economics and Statistics publishes Thane and Palghar together (per capita Rs 4,44,283 in the latest series reported). That combined figure is dominated by urban Thane and should not be read as Palghar's income level ${src('S41')}.</p>`;
};
R.glance.after = () => {
  const T = D.talukas;
  chart('ch-pop', {type: 'bar', data: {labels: T.map(t => t.name), datasets: [{label: 'Population 2011', data: T.map(t => t.pop2011), backgroundColor: PAL[0]}, {label: 'ST population', data: T.map(t => t.stPop), backgroundColor: PAL[1]}]}});
  chart('ch-st', {type: 'bar', data: {labels: T.map(t => t.name), datasets: [{label: 'ST %', data: T.map(t => t.stPct), backgroundColor: PAL[1]}, {label: 'Literacy %', data: T.map(t => t.literacy), backgroundColor: PAL[2]}]}, options: {scales: {y: {max: 100}}}});
  table('#tb-glance', D.talukas, [
    {h: 'Taluka', k: 'name'}, {h: 'Population 2011', k: 'pop2011', num: 1, f: r => inr(r.pop2011)}, {h: 'ST %', k: 'stPct', num: 1}, {h: 'Literacy %', k: 'literacy', num: 1},
    {h: 'Villages', k: 'villages', num: 1}, {h: 'Scheduled area', k: 'scheduledArea'}, {h: 'Large-industry jobs', k: 'largeEmp', num: 1, f: r => inr(r.largeEmp)}, {h: 'Km to port (straight line)', k: 'kmToPort', num: 1},
    {h: 'Sources', k: 'sources', f: r => src(r.sources)}], {name: 'talukas'});
};

/* taluka intelligence with indices */
const W = {sri: {lit: 35, ind: 35, prox: 30}, ipi: {st: 35, illit: 30, noind: 20, dist: 15}};
function norm(arr, inv){ const mn = Math.min(...arr), mx = Math.max(...arr); return arr.map(v => mx === mn ? 0.5 : inv ? (mx - v) / (mx - mn) : (v - mn) / (mx - mn)); }
function indices(){
  const T = D.talukas;
  const lit = norm(T.map(t => t.literacy)), ind = norm(T.map(t => Math.log1p(t.indPer1000))), prox = norm(T.map(t => t.kmToPort), true);
  const st = norm(T.map(t => t.stPct)), illit = norm(T.map(t => t.literacy), true), noind = norm(T.map(t => Math.log1p(t.indPer1000)), true), dist = norm(T.map(t => t.kmToPort));
  const ws = W.sri, wi = W.ipi, sS = ws.lit + ws.ind + ws.prox || 1, sI = wi.st + wi.illit + wi.noind + wi.dist || 1;
  T.forEach((t, i) => {
    t.sri = Math.round(100 * (lit[i] * ws.lit + ind[i] * ws.ind + prox[i] * ws.prox) / sS);
    t.ipi = Math.round(100 * (st[i] * wi.st + illit[i] * wi.illit + noind[i] * wi.noind + dist[i] * wi.dist) / sI);
  });
}
function heat(v){ const a = v / 100; return `rgba(19,49,92,${0.25 + a * 0.75})`; }
function mapSVG(sel){
  const T = D.talukas, minLon = 72.6, maxLon = 73.45, minLat = 19.35, maxLat = 20.2, w = 520, h = 520;
  const X = lon => (lon - minLon) / (maxLon - minLon) * w, Y = lat => h - (lat - minLat) / (maxLat - minLat) * h;
  const maxP = Math.max(...T.map(t => t.pop2011));
  return `<svg class="map" viewBox="0 0 ${w} ${h}" width="100%" role="img" aria-label="Schematic map of taluka headquarters and Vadhvan Port">
   <path d="M0,0 L70,0 L80,120 L60,260 L80,400 L90,${h} L0,${h} Z" fill="#CFE3F1"/>
   <text x="10" y="20" font-size="11" fill="#5B6B7F">Arabian Sea</text>
   ${T.map(t => `<line x1="${X(VADHVAN.lon)}" y1="${Y(VADHVAN.lat)}" x2="${X(t.lon)}" y2="${Y(t.lat)}" stroke="#9FB3C8" stroke-dasharray="3 4"/>`).join('')}
   <rect x="${X(VADHVAN.lon) - 8}" y="${Y(VADHVAN.lat) - 8}" width="16" height="16" fill="#B7791F" transform="rotate(45 ${X(VADHVAN.lon)} ${Y(VADHVAN.lat)})"/>
   <text x="${X(VADHVAN.lon) - 4}" y="${Y(VADHVAN.lat) + 26}" font-size="12" font-weight="600" fill="#8A5A12">Vadhvan Port</text>
   ${T.map(t => `<g><circle class="t ${sel === t.id ? 'sel' : ''}" data-t="${t.id}" cx="${X(t.lon)}" cy="${Y(t.lat)}" r="${10 + 26 * Math.sqrt(t.pop2011 / maxP)}" fill="${heat(t.ipi)}" tabindex="0"><title>${t.name}: IPI ${t.ipi}, SRI ${t.sri}</title></circle>
     <text x="${X(t.lon) + (t.id === 'dahanu' ? 30 : 0)}" y="${Y(t.lat) + (t.id === 'dahanu' ? -26 : 10 + 26 * Math.sqrt(t.pop2011 / maxP) + 13)}" text-anchor="middle" font-size="11.5" font-weight="600" fill="#0B2545" pointer-events="none">${t.name} (${t.ipi})</text></g>`).join('')}
   <text x="${w - 8}" y="${h - 8}" text-anchor="end" font-size="10" fill="#5B6B7F">Schematic: taluka HQ points, not boundaries. Circle size = population, shade = Intervention Priority</text>
  </svg>`;
}
let selT = 'dahanu';
R.talukas = () => {
  indices();
  return `<h1>Taluka Intelligence</h1>
  <p class="lede">Palghar is not one economy. Click a taluka to see its profile. Two separate indices avoid conflating industrial readiness with social need. Adjust the weights; both are transparent min-max composites of the indicators listed.</p>
  <div class="note warn">Offline schematic: points are approximate taluka headquarters; distances are straight-line estimates from coordinates, not road distances. A boundary map (Survey of India / MRSAC shapefiles) is a v2 item.</div>
  <div class="grid g2"><div class="card" id="mapbox">${mapSVG(selT)}</div><div class="card" id="tprof"></div></div>
  <h2>Indices and weights</h2>
  <div class="grid g2">
   <div class="card"><h3>Taluka Skill Readiness Index (SRI)</h3>
    ${[['lit', 'Literacy'], ['ind', 'Large-industry jobs per 1,000 (log)'], ['prox', 'Proximity to port']].map(([k, l]) => `<div class="slider"><label>${l}<input type="range" min="0" max="100" value="${W.sri[k]}" data-w="sri.${k}"></label><output>${W.sri[k]}</output></div>`).join('')}</div>
   <div class="card"><h3>Intervention Priority Index (IPI)</h3>
    ${[['st', 'ST share'], ['illit', 'Low literacy'], ['noind', 'Absence of industry jobs'], ['dist', 'Distance from port and corridor']].map(([k, l]) => `<div class="slider"><label>${l}<input type="range" min="0" max="100" value="${W.ipi[k]}" data-w="ipi.${k}"></label><output>${W.ipi[k]}</output></div>`).join('')}</div>
  </div>
  <div class="card" style="margin-top:12px"><h3>Readiness vs need</h3><div class="chartbox"><canvas id="ch-idx"></canvas></div>
  <p class="note">Top-right: high readiness and high need (priority hubs). Bottom-right: high need, low readiness (residential and mobile models). Top-left: high readiness, lower need (placement-led urban cohorts).</p></div>`;
};
function tprof(){
  const t = D.talukas.find(x => x.id === selT);
  const p26 = t.pop2011 * Math.pow(1 + A.demography.annualGrowthPct / 100, 15);
  const strat = {
    vasai: 'Placement-led urban cohorts of commerce graduates for MMR freight forwarders and CHAs; women-only batches; evening batches for underemployed graduates.',
    palghar: 'Central hub candidate. Mixed cohorts; apprenticeships with Boisar-Tarapur employers; logistics digital lab at ITI Palghar or a college.',
    dahanu: 'Port-adjacent satellite at ITI Vangaon; priority for project-affected and fishing households; livelihood-strengthening alongside training; consent-based outreach.',
    talasari: 'Marathi and Warli-medium bridge course; warehouse and transport roles linked to the NH-48 corridor; transport stipends.',
    wada: 'Industrial cohorts for steel and metal units; warehouse and inventory roles; links to Bhiwandi warehousing belt.',
    vikramgad: 'Satellite at Government Polytechnic Vikramgad for diploma holders; residential option at hub.',
    jawhar: 'Sub-divisional satellite; ITDP co-funded residential batches; mobile lab visits; JSS bridge modules.',
    mokhada: 'Mobile lab and residential batches at hub; career awareness in ashram schools; long lead time.'
  }[t.id];
  $('#tprof').innerHTML = `<h3>${t.name} <span class="chip">${esc(t.belt)}</span></h3><p>${esc(t.character)} ${src(t.sources)}</p>
   <table><tbody>
    <tr><td>Population 2011</td><td class="num">${inr(t.pop2011)}</td></tr>
    <tr><td>Projected 2026 ${EST}</td><td class="num">${inr(p26)}</td></tr>
    <tr><td>Youth 15-29, 2026 ${EST}</td><td class="num">${inr(p26 * A.demography.youthShare15_29)}</td></tr>
    <tr><td>ST population (share)</td><td class="num">${inr(t.stPop)} (${t.stPct}%)</td></tr>
    <tr><td>Literacy</td><td class="num">${t.literacy}%</td></tr>
    <tr><td>Villages (in scheduled area)</td><td class="num">${t.villages} (${t.scheduledVillages})</td></tr>
    <tr><td>Urban share</td><td class="num">${t.urbanPct == null ? 'Data unavailable' : t.urbanPct + '%'}</td></tr>
    <tr><td>Registered large industries: units / jobs</td><td class="num">${t.largeUnits} / ${inr(t.largeEmp)}</td></tr>
    <tr><td>Straight-line distance to Vadhvan</td><td class="num">${t.kmToPort} km</td></tr>
    <tr><td>Skill Readiness Index</td><td class="num"><b>${t.sri}</b></td></tr>
    <tr><td>Intervention Priority Index</td><td class="num"><b>${t.ipi}</b></td></tr>
   </tbody></table>
   <h3>Recommended approach (to validate)</h3><p>${strat}</p>`;
}
R.talukas.after = () => {
  function redraw(){
    indices(); $('#mapbox').innerHTML = mapSVG(selT); tprof();
    $$('#mapbox circle.t').forEach(c => { const go = () => { selT = c.dataset.t; redraw(); }; c.onclick = go; c.onkeydown = e => { if (e.key === 'Enter') go(); }; });
    chart('ch-idx', {type: 'scatter', data: {datasets: D.talukas.map((t, i) => ({label: t.name, data: [{x: t.ipi, y: t.sri}], backgroundColor: PAL[i % PAL.length], pointRadius: 7}))},
      options: {scales: {x: {min: 0, max: 100, title: {display: true, text: 'Intervention Priority Index (need)'}}, y: {min: 0, max: 100, title: {display: true, text: 'Skill Readiness Index'}}}}});
  }
  $$('[data-w]').forEach(i => i.oninput = () => { const [a, b] = i.dataset.w.split('.'); W[a][b] = +i.value; i.parentElement.nextElementSibling.textContent = i.value; redraw(); });
  redraw();
};

R.port = () => `<h1>Vadhvan Port Tracker</h1>
 <p class="lede">An independent status record as of 7 December 2026. Each item is classified as approved, awarded, under evaluation, ongoing or forecast. Announced timelines are targets, not commitments.</p>
 <div class="grid g4">
  <div class="kpi"><b>Rs 76,220 cr</b><span>Total project cost incl. land</span><small>Cabinet, Jun 2024 ${src('S06')}</small></div>
  <div class="kpi"><b>74 : 26</b><span>VPPL equity, JNPA : Maharashtra Maritime Board</span><small>${src('S06')}</small></div>
  <div class="kpi"><b>~23.2 mn TEU</b><span>Ultimate container capacity; Phase 1 about 15 mn</span><small>${src('S07')}</small></div>
  <div class="kpi"><b>2030</b><span>Phase 1 operations target (PIB, Apr 2026)</span><small>Target only ${src('S07')}</small></div>
 </div>
 <h2>Contract and approval status</h2>
 <div class="grid g3">
  <div class="card"><h3>Awarded</h3><ul class="tight"><li>Nearshore reclamation and shore protection: ITD Cementation, Rs 1,648 cr ${src('S12')}</li><li>Offshore breakwater 10.14 km: Afcons, Rs 5,301 cr, LoA 9 Jun 2026 ${src('S11')}</li><li>Vadhvan to Tawa (NH-48) access road: NHAI award, Apr 2026 ${src('S07')}</li></ul></div>
  <div class="card"><h3>Under evaluation</h3><ul class="tight"><li>Offshore land development, dredging and protection bund: Rs 22,323.47 cr, Hybrid Annuity Mode; four bidders reported (APSEZ, DP World, NMDC Group, Vishwa Samudra) ${src('S13')}</li><li>Container terminal concessions (PPP): no award found</li></ul></div>
  <div class="card"><h3>Approved / pending</h3><ul class="tight"><li>105 km freight corridor to Samruddhi Expressway (state cabinet, Aug 2025) ${src('S07')}</li><li>Forest diversion 237.1 ha for NH-248S (in principle) ${src('S07')}</li><li>Supreme Court petitions pending; no stay ${src('S07')}</li></ul></div>
 </div>
 <h2>Milestone timeline</h2><div id="tb-port"></div>
 <h2>Community concerns, official responses and open issues</h2>
 <div class="grid g3">
  <div class="card"><h3>Concerns raised</h3><ul class="tight"><li>Loss of fishing grounds and livelihoods; erosion from reclamation ${src(['S14', 'S15'])}</li><li>Dahanu's notified eco-sensitive status and disputed baseline (corals, depth) ${src('S15')}</li><li>Associated projects in the region beyond the port itself ${src('S42')}</li></ul></div>
  <div class="card"><h3>Official responses on record</h3><ul class="tight"><li>Environmental clearance issued 2024 with conditions ${src('S07')}</li><li>Bombay High Court cleared mangrove removal in the approach area, Jun 2026 ${src('S07')}</li><li>VPPL review of fisheries-related policy considerations, Apr 2026; skilling programme for local youth ${src('S08')}</li></ul></div>
  <div class="card"><h3>Unresolved</h3><ul class="tight"><li>Pending Supreme Court petitions</li><li>Compensation and livelihood package for fishing households: details not found in public sources</li><li>Local hiring commitments in concession agreements: not published</li></ul></div>
 </div>
 <div class="note">Not all affected communities wish to leave traditional livelihoods. This study treats livelihood strengthening and new employment as parallel tracks, and any skilling outreach in coastal villages as voluntary and consent-based.</div>`;
R.port.after = () => table('#tb-port', D.port, [{h: 'Date', k: 'date'}, {h: 'Milestone', k: 'item'}, {h: 'Status', k: 'status', f: r => `<span class="chip">${esc(r.status)}</span>`}, {h: 'Category', k: 'category'}, {h: 'Src', k: 'source', f: r => src(r.source)}], {name: 'port_milestones', filters: [{key: 'category', label: 'Category'}]});

R.skilling = () => `<h1>Existing Skilling Landscape</h1>
 <p class="lede">The proposal must start from what already exists. VPPL launched the Vadhvan Port Skilling Programme in December 2024 and has scaled it with the state government.</p>
 <div class="grid g4">
  <div class="kpi"><b>7,000+</b><span>Students trained</span><small>Jun 2026 ${src('S08')}</small></div>
  <div class="kpi"><b>24</b><span>Training programmes</span><small>${src('S08')}</small></div>
  <div class="kpi"><b>30</b><span>Students per batch at ITI Vangaon and ITI Palghar</span><small>${src('S08')}</small></div>
  <div class="kpi"><b>18 months</b><span>GTI Container Terminal Associate (6 + 12 apprenticeship)</span><small>Launched 25 Nov 2026 ${src('S09')}</small></div>
 </div>
 <h2>Coverage map: what is covered and what is not</h2>
 <div class="tbl-wrap"><table><thead><tr><th>Domain</th><th>Current provider</th><th>Status</th><th>Proposed role for Softlink Academy</th></tr></thead><tbody>
  <tr><td>Container terminal operations, HSSE, engineering</td><td>VPPL with Gateway Terminals India; LSC certified</td><td><span class="chip c-H">Covered</span></td><td>None</td></tr>
  <tr><td>Welding, fitter fabrication, assistant electrician</td><td>VPPL with DVET at ITI Vangaon and ITI Palghar</td><td><span class="chip c-H">Covered</span></td><td>None</td></tr>
  <tr><td>Digital literacy (Digital Mitra)</td><td>VPPL with DVET</td><td><span class="chip c-H">Covered</span></td><td>Progression pathway into logistics software roles</td></tr>
  <tr><td>Seafaring (GP Rating)</td><td>JNPA with DG Shipping institutes</td><td><span class="chip c-H">Covered</span></td><td>None</td></tr>
  <tr><td>Freight forwarding operations (sea, air)</td><td>None identified in district</td><td><span class="chip c-L">Gap</span></td><td>Core</td></tr>
  <tr><td>Customs documentation, ICEGATE concepts, e-Sanchit</td><td>None identified in district</td><td><span class="chip c-L">Gap</span></td><td>Core (Live Impex workflows)</td></tr>
  <tr><td>Warehouse, CFS and ICD systems (WMS)</td><td>None identified</td><td><span class="chip c-L">Gap</span></td><td>Core, with site partners for equipment</td></tr>
  <tr><td>Transport and fleet coordination (TMS)</td><td>None identified</td><td><span class="chip c-L">Gap</span></td><td>Core</td></tr>
  <tr><td>Trade compliance, HS classification, FTA rules</td><td>None identified</td><td><span class="chip c-L">Gap</span></td><td>Core</td></tr>
  <tr><td>Logistics data, AI-assisted operations</td><td>None identified</td><td><span class="chip c-L">Gap</span></td><td>Core</td></tr>
  <tr><td>Port community systems awareness</td><td>Partial (terminal course)</td><td><span class="chip c-M">Partial</span></td><td>Module within EXIM track</td></tr>
 </tbody></table></div>
 <p class="note warn">"None identified" means this desk study found no programme; a field audit of private institutes and NGOs may find some. VPPL's Manpower Study Projections Report has not been published and may already define these roles.</p>`;

R.industry = () => `<h1>Industrial Atlas</h1>
 <p class="lede">Existing industry is concentrated in the Boisar-Tarapur belt, Wada and the Vasai-Virar estates. The establishment directory is a seeded starting point; verified headcounts require employer surveys.</p>
 <div class="grid g4">
  <div class="kpi"><b>5,757</b><span>Small registered industries</span><small>District portal, undated ${src('S04')}</small></div>
  <div class="kpi"><b>427</b><span>Large and medium industries</span><small>${src('S04')}</small></div>
  <div class="kpi"><b>~1,083</b><span>Units in Tarapur MIDC (1,028 ha)</span><small>MPCB, 2015 ${src('S05')}</small></div>
  <div class="kpi"><b>34,997</b><span>Jobs in registered large industries (5 talukas)</span><small>${src('S04')}</small></div>
 </div>
 <div class="grid g2" style="margin-top:12px"><div class="card"><h3>Registered large-industry employment by taluka</h3><div class="chartbox"><canvas id="ch-ind"></canvas></div><p class="note">District portal figures for large units under state incentive schemes; excludes MSMEs and informal work.</p></div>
 <div class="card"><h3>Sector notes</h3><ul class="tight"><li><b>Chemicals and bulk drugs (Tarapur):</b> a Critically Polluted Area under CEPI; expansion has been constrained, and safety and environment roles are in demand ${src('S05')}.</li><li><b>Steel and metal (Wada, Palghar):</b> several large units started production ${src('S04')}.</li><li><b>Logistics and warehousing:</b> growth expected along NH-48, the DFC, the Vadhvan-Tawa road and the Samruddhi link; a district agro-export hub at Dapchari has been approved ${src('S22')}.</li><li><b>Fisheries:</b> 98 marine fishing villages in Thane and Palghar ${src('S44')}.</li></ul></div></div>
 <h2>Establishment directory (seed)</h2><div id="tb-est"></div>
 <p class="note">Contact details are intentionally excluded; approach through official company channels and industry associations.</p>`;
R.industry.after = () => {
  const T = D.talukas;
  chart('ch-ind', {type: 'bar', data: {labels: T.map(t => t.name), datasets: [{label: 'Jobs', data: T.map(t => t.largeEmp), backgroundColor: PAL[0]}]}, options: {indexAxis: 'y'}});
  table('#tb-est', D.establishments, [{h: 'Establishment', k: 'name'}, {h: 'Category', k: 'category'}, {h: 'Location', k: 'location'}, {h: 'Employment', k: 'employment'}, {h: 'Suitability (hypothesis)', k: 'suitability', f: r => r.suitability.map(s => `<span class="chip">${esc(s)}</span>`).join(' ')}, {h: 'Note', k: 'note'}, {h: 'Src', k: 'source', f: r => src(r.source)}], {name: 'establishments', filters: [{key: 'suitability', label: 'Suitability'}]});
};

/* employment simulator */
let EP = Object.assign({}, A.employment, A.scenarios.base);
R.employment = () => `<h1>Employment Forecast 2026-2040</h1>
 <p class="lede">A transparent, adjustable model of jobs supported by the port ecosystem. It is not a forecast of announced numbers. Set the scenario, then change any assumption.</p>
 <div class="note warn">${esc(A.employment.note)} ${src('S06')}</div>
 <div class="tools"><button class="btn" data-sc="conservative">Conservative</button><button class="btn on" data-sc="base">Base case</button><button class="btn" data-sc="accelerated">Accelerated industrialisation</button></div>
 <div class="grid g2">
  <div class="card" id="sliders"></div>
  <div class="card"><h3>Jobs supported per year ${EST}</h3><div class="chartbox" style="height:340px"><canvas id="ch-emp"></canvas></div></div>
 </div>
 <div class="grid g4" id="empk" style="margin-top:12px"></div>
 <h2>Annual model output</h2><div id="tb-emp"></div>
 <div class="note">Definitions: <b>construction</b> is temporary on-site employment; <b>direct</b> is port and terminal operations; <b>indirect</b> is the logistics and industrial supply chain; <b>induced</b> is household-spending effects (scaled at 30% of the multiplier to limit double counting). Figures are jobs supported in a year, not cumulative job-years and not annual recruitment.</div>`;
const SL = [['delayYears', 'Project delay (years)', 0, 5, 1], ['directJobsPerMTEU', 'Direct jobs per million TEU', 150, 800, 25], ['indirectMultiplier', 'Indirect multiplier', 1, 6, 0.5], ['inducedMultiplier', 'Induced multiplier', 0, 2, 0.1], ['constructionPeak', 'Construction peak workforce', 2000, 20000, 500], ['automationDrag', 'Automation reduction', 0, 0.5, 0.05], ['localCapture', 'Local capture rate', 0.05, 0.8, 0.05], ['logisticsShareOfIndirect', 'Commercial logistics share of indirect', 0.05, 0.5, 0.05]];
R.employment.after = () => {
  function draw(){
    $('#sliders').innerHTML = '<h3>Assumptions</h3>' + SL.map(([k, l, mn, mx, st]) => `<div class="slider"><label>${l}<input type="range" min="${mn}" max="${mx}" step="${st}" value="${EP[k]}" data-k="${k}"></label><output>${EP[k] < 1 && EP[k] > 0 ? pct(EP[k]) : EP[k]}</output></div>`).join('');
    $$('#sliders input').forEach(i => i.oninput = () => { EP[i.dataset.k] = +i.value; update(); i.parentElement.nextElementSibling.textContent = (+i.value < 1 && +i.value > 0) ? pct(+i.value) : i.value; });
    update();
  }
  function update(){
    const r = employment(EP);
    chart('ch-emp', {type: 'bar', data: {labels: r.map(x => x.year), datasets: [
      {label: 'Construction', data: r.map(x => x.construction), backgroundColor: PAL[3], stack: 's'}, {label: 'Direct', data: r.map(x => x.direct), backgroundColor: PAL[0], stack: 's'},
      {label: 'Indirect', data: r.map(x => x.indirect), backgroundColor: PAL[1], stack: 's'}, {label: 'Induced', data: r.map(x => x.induced), backgroundColor: PAL[2], stack: 's'},
      {label: 'Local residents employed', data: r.map(x => x.local), type: 'line', borderColor: PAL[7], backgroundColor: PAL[7], pointRadius: 2}]},
      options: {scales: {x: {stacked: true}, y: {stacked: true}}}});
    const y32 = r.find(x => x.year === 2032), y40 = r.find(x => x.year === 2040);
    const peakC = Math.max(...r.map(x => x.construction));
    $('#empk').innerHTML = `<div class="kpi"><b>${inr(peakC)}</b><span>Peak construction workforce</span></div><div class="kpi"><b>${inr(y32.total)}</b><span>Jobs supported, 2032</span></div><div class="kpi"><b>${inr(y40.total)}</b><span>Jobs supported, 2040</span></div><div class="kpi"><b>${inr(y40.logisticsRoles)}</b><span>Commercial logistics roles, 2040 (Softlink-relevant)</span></div>`;
    table('#tb-emp', r, [{h: 'Year', k: 'year'}, {h: 'TEU (mn)', k: 'teuM', num: 1}, {h: 'Construction', k: 'construction', num: 1, f: x => inr(x.construction)}, {h: 'Direct', k: 'direct', num: 1, f: x => inr(x.direct)}, {h: 'Indirect', k: 'indirect', num: 1, f: x => inr(x.indirect)}, {h: 'Induced', k: 'induced', num: 1, f: x => inr(x.induced)}, {h: 'Total', k: 'total', num: 1, f: x => inr(x.total)}, {h: 'Local', k: 'local', num: 1, f: x => inr(x.local)}, {h: 'Logistics roles', k: 'logisticsRoles', num: 1, f: x => inr(x.logisticsRoles)}], {name: 'employment_forecast'});
  }
  $$('[data-sc]').forEach(b => b.onclick = () => { $$('[data-sc]').forEach(x => x.classList.remove('on')); b.classList.add('on'); EP = Object.assign({}, A.employment, A.scenarios[b.dataset.sc]); draw(); });
  draw();
};

R.education = () => `<h1>Education and Training Capacity</h1>
 <p class="lede">A partner-screening list, not a complete directory. The full UDISE+, AISHE and NCVT MIS extraction is a validation-phase task. Intake and placement data are blank where they could not be verified.</p>
 <div id="tb-inst"></div>
 <h2>Gap analysis (desk findings, to validate)</h2>
 <div class="grid g2"><div class="card"><h3>Observed</h3><ul class="tight"><li>Engineering, polytechnic and degree capacity clusters in Vasai and Palghar; the tribal sub-division relies on Government Polytechnic Vikramgad and ITIs.</li><li>No logistics, freight forwarding or customs programme was identified in district institutions.</li><li>Two government ITIs already host VPPL batches, so lab and faculty capacity can be extended rather than built.</li><li>Ashram schools are the main secondary channel for ST students in six talukas.</li></ul></div>
 <div class="card"><h3>Partner ranking criteria</h3><ol class="tight"><li>Existing computer lab and connectivity (25%)</li><li>Commerce or management cohort size (20%)</li><li>Proximity to employers and port (20%)</li><li>Access for ST and women students (20%)</li><li>Management willingness and faculty availability (15%)</li></ol><p class="note">Scores require the institution audit; the tiers shown are provisional.</p></div></div>`;
R.education.after = () => table('#tb-inst', D.institutions, [{h: 'Institution', k: 'name'}, {h: 'Taluka', k: 'taluka'}, {h: 'Type', k: 'type'}, {h: 'Affiliation', k: 'affiliation'}, {h: 'Note', k: 'note'}, {h: 'Tier', k: 'partnerTier', f: r => `<span class="chip ${r.partnerTier === 'Immediate' ? 'c-H' : 'c-M'}">${esc(r.partnerTier)}</span>`}, {h: 'Rationale', k: 'rationale'}, {h: 'Src', k: 'source', f: r => src(r.source)}], {name: 'institutions', filters: [{key: 'partnerTier', label: 'Tier'}, {key: 'type', label: 'Type'}]});

R.skills = () => {
  const profiles = [...new Set(D.occupations.flatMap(o => o.pathway))].sort();
  return `<h1>Skill Gap and Career Pathways</h1>
  <p class="lede">Occupation-to-skill matrix for the port and logistics ecosystem. Pay ranges are indicative entry levels for the Mumbai region and must be validated in the employer survey. NSQF and Qualification Pack codes are to be confirmed on the National Qualifications Register.</p>
  <h2>Career pathway navigator</h2>
  <div class="tools"><label>I am: <select id="prof">${profiles.map(p => `<option>${esc(p)}</option>`).join('')}</select></label></div>
  <div class="grid g3" id="paths"></div>
  <h2>Occupational competency matrix</h2><div id="tb-occ"></div>
  <p class="note">Roles outside Softlink Academy's competence (crane operation, marine engineering, heavy machinery, seafaring) are routed to qualified partners: GTI, DG Shipping institutes and DVET ITIs.</p>`;
};
R.skills.after = () => {
  const show = () => { const p = $('#prof').value; $('#paths').innerHTML = D.occupations.filter(o => o.pathway.includes(p)).map(o => `<div class="card"><h3>${esc(o.title)}</h3><p><span class="chip">${esc(o.segment)}</span> <span class="chip">${o.weeks} weeks</span> <span class="chip ${/Core/.test(o.softlink) ? 'c-H' : 'c-M'}">Softlink: ${esc(o.softlink)}</span></p><p>Entry: ${esc(o.entry)}. Indicative pay: ${esc(o.payRange)}. Automation exposure: ${esc(o.automation)}.</p></div>`).join(''); };
  $('#prof').onchange = show; show();
  table('#tb-occ', D.occupations, [{h: 'Role', k: 'title'}, {h: 'Segment', k: 'segment'}, {h: 'Entry', k: 'entry'}, {h: 'Weeks', k: 'weeks', num: 1}, {h: 'Indicative pay', k: 'payRange'}, {h: 'Automation', k: 'automation'}, {h: 'Women access', k: 'women'}, {h: 'Softlink role', k: 'softlink'}, {h: 'Partner needed', k: 'partnerNeeded'}, {h: 'NSQF', k: 'nsqf'}], {name: 'occupations', filters: [{key: 'segment', label: 'Segment'}, {key: 'partnerNeeded', label: 'Partner'}]});
};

R.inclusion = () => `<h1>Tribal, Rural and Coastal Inclusion</h1>
 <p class="lede">The objective is economic inclusion, not enrolment. Over 11 lakh people in Palghar are Scheduled Tribe (Warli, Kokna, Katkari, Malhar Koli and others); four talukas are over 90% ST and wholly scheduled areas.</p>
 <div class="grid g3">
  <div class="card"><h3>Barriers (desk evidence)</h3><ul class="tight"><li>Literacy 46.5% to 53.6% in the four most tribal talukas ${src('S01')}</li><li>Warli as first language for a majority in Talasari ${src('S45')}</li><li>Distance: Mokhada is about 90 km from district HQ ${src('S51')}</li><li>Seasonal migration and agricultural dependence (field validation required)</li><li>Female labour participation and safety of travel (no taluka data; survey required)</li></ul></div>
  <div class="card"><h3>Coastal and fishing households</h3><ul class="tight"><li>98 marine fishing villages in Thane and Palghar ${src('S44')}</li><li>Over 5,000 people reported to depend on fishing in Dhakti Dahanu alone ${src('S49')}</li><li>Fishworker bodies oppose the port and fear loss of fishing grounds ${src(['S14', 'S15'])}</li><li>Training must not be presented as compensation; livelihood strengthening (cold chain, processing, marketing) runs in parallel</li></ul></div>
  <div class="card"><h3>Design responses</h3><ul class="tight"><li>Marathi-first content with Warli-speaking mobilisers</li><li>Four-week bridge course before technical modules</li><li>Mobile lab for Jawhar, Mokhada, Vikramgad</li><li>Residential batches (15% of seats in the model) co-funded by ITDP</li><li>Women-only daytime batches, transport stipend</li><li>Mentors from local alumni; 3, 6 and 12-month follow-up</li></ul></div>
 </div>
 <div class="note">PVTG coverage: Katkari households are eligible for PM-JANMAN support; habitation mapping with ITDP Dahanu and Jawhar is a validation task.</div>`;

R.stakeholders = () => `<h1>Political, Government and Administrative Stakeholders</h1>
 <p class="lede">Public, official information only; no private contact details. Officeholders change; each row carries the date of last verification. Political neutrality: all elected representatives are listed regardless of party.</p>
 <div id="tb-stk"></div>
 <h2>Recommended engagement sequence</h2>
 <ol class="tight"><li>JNPA Chairperson and VPPL leadership: alignment with the Vadhvan Port Skilling Programme</li><li>Collector, ACS Skill Development and MSSDS: convergence and ITI access</li><li>ZP CEO and ITDP Project Officers: mobilisation in rural and tribal talukas</li><li>Industry associations and port contractors: employer pledges and CSR co-funding</li><li>Elected representatives across parties: briefing after the design is agreed with administration</li><li>Union ministries: only after pilot evidence, for replication</li></ol>`;
R.stakeholders.after = () => table('#tb-stk', D.stakeholders, [{h: '#', k: 'sequence', num: 1}, {h: 'Name', k: 'name'}, {h: 'Designation', k: 'designation'}, {h: 'Level', k: 'level'}, {h: 'Party', k: 'party'}, {h: 'Relevance', k: 'relevance'}, {h: 'Contribution', k: 'contribution'}, {h: 'Verified', k: 'verifiedAsOf'}, {h: 'Official channel', k: 'channel', f: r => /^http/.test(r.channel) ? `<a href="${esc(r.channel)}" target="_blank" rel="noopener">portal</a>` : esc(r.channel)}, {h: 'Src', k: 'source', f: r => src(r.source)}], {name: 'stakeholders', filters: [{key: 'level', label: 'Level'}]});

R.funding = () => `<h1>Government Schemes, CSR and Funding</h1>
 <p class="lede">Funding must be blended. Sanctioned allocations are not expenditure, and overlapping budgets are not added together.</p>
 <h2>Can Softlink Academy receive JNPA CSR funds directly?</h2>
 <div class="callout"><b>Most likely not as the implementing agency.</b> Softlink Academy is a unit of a for-profit company. Under the MoPSW 2023 guidelines, Major Ports implement CSR through specialised agencies (voluntary agencies, trusts, missions) with a verified track record ${src('S16')}. For private companies' CSR, implementing agencies must be Section 8 companies, trusts or societies with 12A and 80G registration, CSR-1 registration and a three-year track record ${src('S18')}. Eligibility should be confirmed with JNPA's CSR Committee before submission.</div>
 <div class="grid g2">
  <div class="card"><h3>Route A: tripartite CSR (recommended)</h3><p>JNPA or VPPL CSR funds an eligible implementing NGO. Softlink Academy is the knowledge and technology partner, providing curriculum, licences and faculty development on a fee or in-kind basis. Any related-party link between the NGO and Softlink personnel must be disclosed.</p></div>
  <div class="card"><h3>Route B: VPPL programme procurement</h3><p>VPPL procures training services for a logistics track inside the Vadhvan Port Skilling Programme through its procurement rules (tender or GeM), as it does with partners such as GTI. Not CSR; a project skilling expense.</p></div>
  <div class="card"><h3>Route C: state scheme convergence</h3><p>MSSDS or DVET empanelment; Softlink as an industry partner to a Palghar ITI cluster under PM-SETU; ITDP co-funding of residential and transport costs for ST trainees.</p></div>
  <div class="card"><h3>Route D: employer co-funding</h3><p>Section 135 CSR from port contractors and Tarapur, Boisar and Wada employers; PM-NAPS stipend support (25% up to Rs 1,500 a month) for apprentices ${src('S47')}.</p></div>
 </div>
 <h2>Scheme register</h2><div id="tb-sch"></div>
 <div class="note">JNPA's published CSR project list shows skilling grants in the range of Rs 16 lakh to Rs 74 lakh per project and one Palghar project (ambulances, Rs 44.46 lakh). No skilling project in Palghar appears in that list ${src('S17')}.</div>`;
R.funding.after = () => table('#tb-sch', D.schemes, [{h: 'Scheme', k: 'name'}, {h: 'Ministry', k: 'ministry'}, {h: 'Agency', k: 'agency'}, {h: 'Status', k: 'status'}, {h: 'Funding', k: 'funding'}, {h: 'Eligibility', k: 'eligibility'}, {h: 'Convergence', k: 'convergence'}, {h: 'Confidence', k: 'confidence', f: r => conf(r.confidence)}, {h: 'Src', k: 'source', f: r => src(r.source)}], {name: 'schemes'});

R.softlink = () => `<h1>Softlink Academy: Proposed Institutional Role</h1>
 <p class="lede">Softlink Global builds Logi-Sys (integrated logistics ERP: freight forwarding, customs documentation, finance, transport, warehousing, CRM) and Live Impex (customs documentation). Company-provided reference figures, to be formally confirmed before external publication: 5,000+ logistics businesses, 50+ countries, and about 80% of ICEGATE filings through Live Impex.</p>
 <h2>Publicly documented Academy initiatives</h2>
 <div class="tbl-wrap"><table><thead><tr><th>Initiative</th><th>Model</th><th>Src</th></tr></thead><tbody>
  <tr><td>PG Diploma in Logistics with SIES School of Business Studies</td><td>Academic programme with Logi-Sys integrated</td><td>${src('S34')}</td></tr>
  <tr><td>ISTE MoU: LogiLEARN, LogiSKILL, LogiXPERT</td><td>Logistics technology in engineering education</td><td>${src('S35')}</td></tr>
  <tr><td>SNDT Women's College Pune and EXIM Management Services</td><td>EXIM training for women</td><td>${src('S36')}</td></tr>
  <tr><td>Globelink WW India</td><td>Certified talent pool for an employer</td><td>${src('S37')}</td></tr>
  <tr><td>M.V. Mandali's Colleges</td><td>College delivers; Academy provides curriculum, faculty training, licences</td><td>${src('S38')}</td></tr>
  <tr><td>Mumbai Rozgaar</td><td>Matching unemployed youth with training and jobs</td><td>${src('S39')}</td></tr>
 </tbody></table></div>
 <h2>Five roles proposed to JNPA</h2>
 <div class="grid g3">
  <div class="card"><h3>Workforce intelligence partner</h3><p>Periodic demand assessment across forwarders, CHAs, CFS and transporters using Softlink's customer network.</p></div>
  <div class="card"><h3>Knowledge partner</h3><p>Industry-aligned logistics and EXIM curricula mapped to LSC job roles.</p></div>
  <div class="card"><h3>Technology partner</h3><p>Shipment-lifecycle simulation on Logi-Sys and Live Impex: enquiry, booking, documentation, transport, clearance, invoicing, closure.</p></div>
  <div class="card"><h3>Faculty and delivery partner</h3><p>Train-the-trainer for ITI and college faculty; assessment; learning analytics.</p></div>
  <div class="card"><h3>Industry integration partner</h3><p>Employer pledges, apprenticeships and placement tracking.</p></div>
  <div class="card"><h3>What Softlink should not deliver</h3><p>Crane and equipment operation, marine engineering, welding, seafaring. These stay with GTI, DVET and DG Shipping institutes.</p></div>
 </div>`;

R.partnership = () => {
  const pilot = finance(300, A.finance);
  const nodes = D.talukas.map((t, i) => { const a = -Math.PI / 2 + i * 2 * Math.PI / 8; return {t, x: 300 + 210 * Math.cos(a), y: 220 + 170 * Math.sin(a)}; });
  return `<h1>Proposed JNPA-Softlink Academy Partnership and Pilot</h1>
  <p class="lede">Working title: <b>Palghar Port-Led Youth Empowerment and Skill Development Mission</b>, delivered as a logistics and EXIM track of the Vadhvan Port Skilling Programme. The title is a proposal and implies no JNPA approval.</p>
  <div class="grid g2"><div class="card"><svg viewBox="0 0 600 440" width="100%" role="img" aria-label="Conceptual hub and spoke model">
   ${nodes.map(n => `<line x1="300" y1="220" x2="${n.x}" y2="${n.y}" stroke="#9FB3C8" stroke-dasharray="4 4"/>`).join('')}
   <rect x="190" y="180" width="220" height="80" rx="10" fill="#13315C"/><text x="300" y="214" text-anchor="middle" fill="#fff" font-size="15" font-weight="600">Central Centre of Excellence</text><text x="300" y="236" text-anchor="middle" fill="#CFE3F1" font-size="12">Palghar-Boisar belt (to validate)</text>
   ${nodes.map(n => `<rect x="${n.x - 52}" y="${n.y - 16}" width="104" height="32" rx="8" fill="${['dahanu', 'jawhar', 'vasai'].includes(n.t.id) ? '#1B8A8A' : '#EAF2F8'}" stroke="#5B8DB8"/><text x="${n.x}" y="${n.y + 5}" text-anchor="middle" font-size="12" fill="${['dahanu', 'jawhar', 'vasai'].includes(n.t.id) ? '#fff' : '#0B2545'}">${n.t.name}</text>`).join('')}
   <text x="300" y="430" text-anchor="middle" font-size="10" fill="#5B6B7F">Conceptual model, not a map or an approved partnership. Teal: proposed satellites (Dahanu at ITI Vangaon, Jawhar, Vasai)</text></svg></div>
  <div class="card"><h3>Hub location comparison (judgement, 1-5)</h3><div class="tbl-wrap"><table><thead><tr><th>Criterion</th><th>Palghar-Boisar</th><th>Dahanu</th><th>Vasai</th><th>Jawhar</th></tr></thead><tbody>
   <tr><td>Rail and road access</td><td>5</td><td>4</td><td>5</td><td>2</td></tr><tr><td>Proximity to port</td><td>4</td><td>5</td><td>2</td><td>3</td></tr><tr><td>Proximity to industry</td><td>5</td><td>2</td><td>4</td><td>1</td></tr>
   <tr><td>Existing institutions</td><td>4</td><td>3</td><td>5</td><td>2</td></tr><tr><td>Access for tribal youth</td><td>3</td><td>4</td><td>2</td><td>5</td></tr><tr><td>Community acceptance (5 = lowest risk)</td><td>4</td><td>2</td><td>5</td><td>4</td></tr>
   <tr><th>Total</th><th>25</th><th>20</th><th>23</th><th>17</th></tr></tbody></table></div>
   <p class="note">Recommendation: central hub in the Palghar-Boisar belt, using existing institutional space; satellites at ITI Vangaon (port-adjacent), Jawhar (tribal sub-division) and Vasai (urban placement cohorts). Scores are analyst judgement pending the institution audit.</p></div></div>
  <h2>Proposed pilot (subject to validation gate)</h2>
  <div class="grid g4">
   <div class="kpi"><b>300</b><span>Youth enrolled, 10 batches of 30</span><small>Matches VPPL batch norm</small></div>
   <div class="kpi"><b>12 months</b><span>4-month course + apprenticeship option</span></div>
   <div class="kpi"><b>${crore(pilot.total)}</b><span>Illustrative pilot budget</span><small>${EST}</small></div>
   <div class="kpi"><b>${inr(pilot.placed)}</b><span>Placement target (60% of completers)</span><small>${inr(pilot.sustained)} sustained at 12 months</small></div>
  </div>
  <div class="grid g2" style="margin-top:12px">
   <div class="card"><h3>Design</h3><ul class="tight"><li><b>Beneficiaries:</b> at least 40% women and at least 40% ST; priority to project-affected and fishing households</li><li><b>Talukas:</b> Palghar, Dahanu, Vasai, plus one Jawhar residential batch</li><li><b>Courses:</b> EXIM documentation, freight forwarding operations, warehouse and transport systems</li><li><b>Employers:</b> pledged vacancies of at least 1.5 per seat before each batch starts</li><li><b>Why 300:</b> large enough to evaluate 12-month retention (over 200 completers), small enough to stay within pledged vacancies</li></ul></div>
   <div class="card"><h3>Success metrics and scale-up criteria</h3><ul class="tight"><li>Completion at least 80%; certification at least 90% of completers</li><li>Placement at least 60% within 90 days; 12-month retention at least 70%</li><li>Women and ST shares met in placements, not only enrolment</li><li>Cost per sustained outcome within the modelled range</li><li>Independent evaluation at month 12; scale to 1,000 a year only if met</li></ul></div>
  </div>
  <h2>Governance and RACI</h2>
  <div class="tbl-wrap"><table><thead><tr><th>Activity</th><th>JNPA / VPPL</th><th>Softlink Academy</th><th>Implementing NGO</th><th>District admin</th><th>Institutions</th><th>Employers</th></tr></thead><tbody>
   <tr><td>Strategic approval and funding</td><td>A</td><td>C</td><td>I</td><td>C</td><td>I</td><td>I</td></tr>
   <tr><td>Curriculum and assessment</td><td>C</td><td>A/R</td><td>I</td><td>I</td><td>C</td><td>C</td></tr>
   <tr><td>Mobilisation and counselling</td><td>I</td><td>C</td><td>R</td><td>A</td><td>R</td><td>I</td></tr>
   <tr><td>Delivery and faculty</td><td>I</td><td>R</td><td>A</td><td>I</td><td>R</td><td>I</td></tr>
   <tr><td>Apprenticeships and placement</td><td>C</td><td>R</td><td>R</td><td>I</td><td>I</td><td>A</td></tr>
   <tr><td>Monitoring and evaluation</td><td>A</td><td>C</td><td>R</td><td>I</td><td>I</td><td>C</td></tr>
  </tbody></table></div>
  <p class="note">Steering Committee: VPPL (chair), Collector, MSSDS, Softlink Academy, implementing NGO, one employer representative. Operational Committee meets monthly. Draft MoU heads: purpose, roles, funding route, data protection, IP in curriculum, outcome metrics, term and exit.</p>`;
};

R.finance = () => `<h1>Financial Model and Budget Calculator</h1>
 <p class="lede">Illustrative only; not a sanctioned budget. Unit costs are planning assumptions to be replaced with quotations.</p>
 <div class="grid g2"><div class="card" id="fin-in"></div><div class="card"><h3>Cost per outcome by scale</h3><div class="chartbox"><canvas id="ch-fin"></canvas></div></div></div>
 <h2>Scenario comparison</h2><div id="tb-fin"></div>
 <h2>Sensitivity (300-youth pilot)</h2><div id="tb-sens"></div>
 <div class="note">Economic return shown as a simple payback on first-year wages of sustained placements. No social return ratio is claimed: attribution, deadweight and displacement require a comparison group from the evaluation.</div>`;
let F = Object.assign({}, A.finance);
const FI = [['courseDelivery', 'Course delivery per trainee (Rs)', 5000, 40000, 1000], ['softwareSeat', 'Software and seat per trainee (Rs)', 0, 10000, 500], ['mobilisation', 'Mobilisation (Rs)', 0, 8000, 500], ['bridgeCourse', 'Bridge course (Rs)', 0, 8000, 500], ['transportPerMonth', 'Transport per month (Rs)', 0, 4000, 250], ['stipendPerMonth', 'Stipend per month (Rs)', 0, 8000, 500], ['residentialShare', 'Residential share', 0, 1, 0.05], ['months', 'Course months', 1, 12, 1], ['labCapexPerCentre', 'Lab capex per centre (Rs)', 0, 10000000, 250000], ['completion', 'Completion rate', 0.3, 1, 0.05], ['placement', 'Placement rate (of completers)', 0.1, 1, 0.05], ['retention12m', '12-month retention', 0.3, 1, 0.05], ['startingPay', 'Starting pay per month (Rs)', 8000, 30000, 500]];
R.finance.after = () => {
  $('#fin-in').innerHTML = '<h3>Inputs</h3>' + FI.map(([k, l, mn, mx, st]) => `<div class="slider"><label>${l}<input type="range" min="${mn}" max="${mx}" step="${st}" value="${F[k]}" data-k="${k}"></label><output>${F[k] <= 1 && F[k] > 0 ? pct(F[k]) : inr(F[k])}</output></div>`).join('');
  $$('#fin-in input').forEach(i => i.oninput = () => { F[i.dataset.k] = +i.value; i.parentElement.nextElementSibling.textContent = (+i.value <= 1 && +i.value > 0) ? pct(+i.value) : inr(+i.value); upd(); });
  function upd(){
    const rows = [300, 500, 1000, 5000, 10000].map(n => finance(n, F));
    table('#tb-fin', rows.map(r => ({Youth: r.n, Centres: r.centres, 'Total (Rs cr)': +(r.total / 1e7).toFixed(2), 'Capex (Rs cr)': +(r.capex / 1e7).toFixed(2), Trained: Math.round(r.trained), Placed: Math.round(r.placed), Sustained: Math.round(r.sustained), 'Per enrolled (Rs)': Math.round(r.perEnrolled), 'Per placed (Rs)': Math.round(r.perPlaced), 'Per sustained (Rs)': Math.round(r.perSustained), 'Payback (yrs of wages)': +r.payback.toFixed(2)})),
      ['Youth', 'Centres', 'Total (Rs cr)', 'Capex (Rs cr)', 'Trained', 'Placed', 'Sustained', 'Per enrolled (Rs)', 'Per placed (Rs)', 'Per sustained (Rs)', 'Payback (yrs of wages)'].map(k => ({h: k, k, num: 1, f: r => typeof r[k] === 'number' && r[k] > 999 ? inr(r[k]) : r[k]})), {name: 'financial_scenarios'});
    chart('ch-fin', {type: 'bar', data: {labels: rows.map(r => inr(r.n) + ' youth'), datasets: [{label: 'Per enrolled', data: rows.map(r => r.perEnrolled), backgroundColor: PAL[2]}, {label: 'Per placed', data: rows.map(r => r.perPlaced), backgroundColor: PAL[1]}, {label: 'Per sustained outcome', data: rows.map(r => r.perSustained), backgroundColor: PAL[0]}]}, options: {scales: {y: {title: {display: true, text: 'Rs'}}}}});
    const b = finance(300, F), sens = [['Base', {}], ['Placement 40%', {placement: 0.4}], ['Placement 75%', {placement: 0.75}], ['Completion 65%', {completion: 0.65}], ['Course cost +30%', {courseDelivery: F.courseDelivery * 1.3}], ['Stipend Rs 3,000/month', {stipendPerMonth: 3000}], ['Residential 40%', {residentialShare: 0.4}]]
      .map(([l, o]) => { const r = finance(300, Object.assign({}, F, o)); return {Case: l, 'Total (Rs lakh)': +(r.total / 1e5).toFixed(1), 'Per sustained (Rs)': Math.round(r.perSustained), 'Change vs base': pct(r.perSustained / b.perSustained - 1)}; });
    table('#tb-sens', sens, [{h: 'Case', k: 'Case'}, {h: 'Total (Rs lakh)', k: 'Total (Rs lakh)', num: 1}, {h: 'Per sustained (Rs)', k: 'Per sustained (Rs)', num: 1, f: r => inr(r['Per sustained (Rs)'])}, {h: 'Change vs base', k: 'Change vs base', num: 1}], {name: 'sensitivity'});
  }
  upd();
};

R.roadmap = () => {
  const Q = []; for (let y = 2027; y <= 2031; y++) for (let q = 1; q <= 4; q++) Q.push(`${String(y).slice(2)}Q${q}`);
  const tasks = [
   ['Phase 0: validation (90 days)', 0, 1, 0], ['Gate 1: JNPA go / no-go on pilot', 1, 1, 1],
   ['Phase 1: pilot, 300 youth', 1, 4, 0], ['Independent evaluation', 4, 1, 0], ['Gate 2: scale decision', 5, 1, 1],
   ['Phase 2: expansion across talukas', 5, 7, 0], ['College curriculum integration', 5, 7, 0], ['Entrepreneurship track', 7, 5, 0],
   ['Gate 3: align to Phase 1 port commissioning (verified)', 12, 1, 1], ['Phase 3: port-ecosystem training at scale', 12, 8, 0]];
  return `<h1>Implementation Roadmap</h1>
  <p class="lede">Phases are tied to decision gates and verified port milestones, not calendar dates alone. If commissioning slips, Phase 3 moves with it.</p>
  <div class="gantt"><div class="h">Workstream</div>${Q.map(q => `<div class="h" style="font-size:10px">${q}</div>`).join('')}
   ${tasks.map(([n, s, l, g]) => `<div>${esc(n)}</div>${Q.map((q, i) => `<div>${i >= s && i < s + l ? `<div class="bar ${g ? 'gate' : ''}">&nbsp;</div>` : ''}</div>`).join('')}`).join('')}</div>
  <h2>Phase detail</h2>
  <div class="grid g2">
   <div class="card"><h3>Phase 0: first 90 days</h3><ul class="tight"><li>Stakeholder alignment with VPPL, Collector, MSSDS</li><li>Employer demand survey (150 establishments) and pledges</li><li>Institution audit and pilot site selection</li><li>Curriculum adaptation to Marathi; trainer preparation</li><li>Funding route confirmed (CSR via NGO or procurement)</li></ul></div>
   <div class="card"><h3>Phase 1: months 4 to 15</h3><ul class="tight"><li>10 batches of 30; apprenticeships under PM-NAPS</li><li>Monthly outcome dashboard; independent evaluation</li></ul><h3>Phase 2: years 2 and 3</h3><ul class="tight"><li>Satellites in Jawhar and Vasai; mobile lab</li><li>Credit-bearing electives in partner colleges</li></ul></div>
   <div class="card"><h3>Phase 3: years 4 and 5</h3><ul class="tight"><li>Port-ecosystem-aligned training as CFS, warehousing and terminal concessions are awarded</li><li>Advanced digital and compliance tracks</li></ul></div>
   <div class="card"><h3>Phase 4: years 6 to 10</h3><ul class="tight"><li>Regional Centre of Excellence, institutionalised with the state and port</li><li>Replication to other port corridors if evidence supports it</li></ul></div>
  </div>`;
};

R.risks = () => `<h1>Risks and Critical Assessment</h1>
 <p class="lede">Probability and impact on a 1-5 scale (analyst judgement). The register is a working tool; the owner column assigns accountability.</p>
 <div id="tb-risk"></div>
 <h2>Independent assessment</h2>
 <div class="grid g2"><div class="card"><h3>Strengths of the proposal</h3><ul class="tight"><li>Fills a real gap in VPPL's current portfolio (commercial logistics roles)</li><li>Jobs exist today in MMR logistics, independent of port timing</li><li>Softlink's employer network is an unusual placement asset</li><li>Uses existing institutions rather than new buildings</li></ul></div>
 <div class="card"><h3>Weaknesses and open questions</h3><ul class="tight"><li>No verified employer demand data yet</li><li>Commercial interest of Softlink as a software vendor must be managed transparently (licences used for training should not create procurement lock-in)</li><li>Remote tribal talukas face long commutes to MMR jobs; local job creation there is limited</li><li>Documentation roles face automation; curriculum must keep moving up the value chain</li></ul></div></div>
 <div class="callout"><b>JNPA should not proceed, or should redesign, if:</b> VPPL plans to cover commercial logistics roles itself; employer pledges fall below 1.5 vacancies per seat; no eligible implementing agency can be agreed; community bodies in Dahanu object to outreach in their villages; or the validation survey shows that local youth do not want these roles at the pay on offer.</div>`;
R.risks.after = () => table('#tb-risk', D.risks.map(r => Object.assign({score: r.p * r.i}, r)), [{h: 'ID', k: 'id'}, {h: 'Risk', k: 'risk'}, {h: 'P', k: 'p', num: 1}, {h: 'I', k: 'i', num: 1}, {h: 'Score', k: 'score', num: 1, f: r => `<span class="chip ${r.score >= 16 ? 'c-L' : r.score >= 10 ? 'c-M' : 'c-H'}">${r.score}</span>`}, {h: 'Owner', k: 'owner'}, {h: 'Mitigation', k: 'mitigation'}, {h: 'Early warning', k: 'ewi'}, {h: 'Contingency', k: 'contingency'}], {name: 'risks'});

R.research = () => {
  const T = D.talukas, tot = 2400, minN = 150;
  const sq = T.map(t => Math.sqrt(t.pop2011)), s = sq.reduce((a, b) => a + b, 0);
  const rows = T.map((t, i) => { const hh = Math.max(minN, Math.round(tot * sq[i] / s / 10) * 10); return {taluka: t.name, households: hh, youth: Math.round(hh * 0.67 / 10) * 10, fgds: 4, institutions: t.id === 'vasai' || t.id === 'palghar' ? 8 : 4}; });
  const H = rows.reduce((a, r) => a + r.households, 0), Y = rows.reduce((a, r) => a + r.youth, 0);
  const cost = H * 600 + Y * 400 + 150 * 2500 + 32 * 15000 + 60 * 5000 + 600000 + 400000;
  return `<h1>Primary Research and Field Validation Plan</h1>
  <p class="lede">Desk research cannot establish local workforce demand. Every model input in this application should be validated before large commitments.</p>
  <div class="grid g4"><div class="kpi"><b>${inr(H)}</b><span>Household interviews</span></div><div class="kpi"><b>${inr(Y)}</b><span>Youth aspiration surveys</span></div><div class="kpi"><b>150</b><span>Employer surveys and HR interviews</span></div><div class="kpi"><b>${money(cost)}</b><span>Indicative field budget</span><small>${EST}</small></div></div>
  <h2>Sampling</h2><p>Square-root proportional allocation across talukas with a floor of ${minN} households, so small tribal talukas yield usable estimates (about plus or minus 8 percentage points at 95% confidence for a 50% proportion). Two-stage cluster design: villages or wards by probability proportional to size, then systematic household selection.</p>
  <div id="tb-samp"></div>
  <h2>Instruments</h2><div class="grid g3">
   <div class="card"><h3>Household survey</h3><p>Composition, education, work status of members aged 15-35, migration, income sources, fishing or farm dependence, aspirations, constraints for women.</p></div>
   <div class="card"><h3>Employer survey</h3><p>Current vacancies, roles, pay, hiring sources, local share, skill gaps, willingness to pledge apprenticeships, automation plans.</p></div>
   <div class="card"><h3>FGDs and interviews</h3><p>Tribal youth, young women, fishing cooperatives, ITI and college heads, VPPL contractors, industry associations, VBVSS and fishworker bodies.</p></div></div>
  <div class="note">Safeguards: informed consent in Marathi and Warli; no names in analysis datasets; DPDP Act 2023 compliant storage; separate consent for any follow-up contact. Assumptions to validate: youth share, local capture rate, entry pay, willingness to commute or relocate, employer pledges, lab availability.</div>
  <script type="application/json" id="samp">${JSON.stringify(rows)}<\/script>`;
};
R.research.after = () => table('#tb-samp', JSON.parse($('#samp').textContent), [{h: 'Taluka', k: 'taluka'}, {h: 'Households', k: 'households', num: 1}, {h: 'Youth surveys', k: 'youth', num: 1}, {h: 'FGDs', k: 'fgds', num: 1}, {h: 'Institution audits', k: 'institutions', num: 1}], {name: 'sampling_plan'});

R.comparators = () => `<h1>Lessons from Other Port-Led Economies</h1>
 <p class="lede">Measured outcomes are distinguished from claims. Case studies are short in this version; Dhamra, Paradip, Visakhapatnam, Krishnapatnam, Rotterdam and Singapore are v2 items.</p>
 ${D.comparators.map(c => `<div class="card" style="margin:8px 0"><h3>${esc(c.port)} <span class="chip">${esc(c.outcomeType)}</span></h3><p>${esc(c.finding)} ${src(c.sources)}</p><p><b>Lesson for Palghar:</b> ${esc(c.lesson)}</p></div>`).join('')}`;

R.proposal = () => {
  const pilot = finance(300, A.finance), base = employment(Object.assign({}, A.employment, A.scenarios.base)), b40 = base.find(r => r.year === 2040);
  return `<div class="tools noprint"><button class="btn pri" onclick="window.print()">Print or save as PDF</button></div>
  <div class="doc">
  <div class="cover"><p class="chip">Draft for discussion | 7 December 2026</p><h1>PALGHAR 2040: Preparing Local Human Capital for a Port-Led Economic Transformation</h1><p><b>A District-Level Economic, Employment and Skill Development Blueprint for Inclusive Growth</b></p><p>Prepared by: Softlink Academy, an initiative of Softlink Global<br>Submitted for consideration to: Jawaharlal Nehru Port Authority</p><p style="font-size:12px;color:#5B6B7F">A research and proposal document prepared for JNPA. It is not an official or endorsed JNPA publication and does not use JNPA's logo.</p></div>
  <h2>Letter of submission</h2><p>To the Chairperson, Jawaharlal Nehru Port Authority, and Chairman and Managing Director, Vadhvan Port Project Limited.</p><p>We submit this blueprint for consideration. It builds on VPPL's Vadhvan Port Skilling Programme and proposes a complementary track in commercial logistics, customs documentation and digital trade operations, beginning with a 90-day validation phase and a measurable pilot.</p><p>Yours sincerely,<br>[Name], [Designation], Softlink Academy</p>
  <h2>1. Executive summary</h2><p>Palghar's 29.9 lakh people (Census 2011) live in two distinct economies: an urbanised, industrial western belt and a tribal eastern hinterland where literacy is near 47% to 54%. Vadhvan Port, approved at Rs 76,220 crore with Phase 1 targeted for 2030, will add the largest new source of formal jobs in the district's history. VPPL has already trained over 7,000 youth in terminal, technical and maritime trades. The commercial logistics ecosystem, sits within the indirect supply-chain jobs that our base-case model suggests will make up most of the roughly ${inr(b40.total)} jobs supported by 2040, and it is not yet served by any district programme. We propose a 300-youth pilot (illustrative cost ${crore(pilot.total)}) after a 90-day validation phase.</p>
  <h2>2. Research methodology</h2><p>Desk research of official and secondary sources (53 sources, each with a verification date and confidence rating), a transparent employment model and cost model, and a field validation plan. Census 2011 is the latest available census; all projections are labelled.</p>
  <h2>3. Economic rationale</h2><p>Port employment is mostly indirect: forwarding, documentation, warehousing, trucking and services. These roles are accessible to commerce graduates and Class 12 completers after short, practical training, and many can be filled by women. Training for them now builds a local pipeline before in-migrant labour fills it.</p>
  <h2>4. Key findings</h2><ol><li>Need and readiness diverge sharply across talukas; separate indices are required.</li><li>The port is in early construction; the largest marine package was still under evaluation.</li><li>The 12 lakh figure is a national, undefined headline and should not drive district planning.</li><li>VPPL's programme covers technical and terminal trades; commercial logistics is the gap.</li><li>Community trust is a binding constraint in Dahanu.</li><li>National skilling placement has been weak; outcome-based design is essential.</li><li>Palghar-specific district income data is not published separately.</li><li>Existing ITIs and colleges can host labs; new buildings are unnecessary for the pilot.</li><li>Softlink Academy cannot be the CSR implementing agency itself; a tripartite or procurement route is needed.</li><li>Local hiring clauses, as at Vizhinjam, matter as much as training supply.</li></ol>
  <h2>5. Proposed intervention</h2><p>A logistics and EXIM track inside the Vadhvan Port Skilling Programme: 4-month courses in EXIM documentation, freight forwarding operations and warehouse and transport systems, with optional apprenticeships, delivered in partner institutions through a hub in the Palghar-Boisar belt and satellites at ITI Vangaon, Jawhar and Vasai.</p>
  <h2>6. Institutional framework</h2><p>Steering Committee chaired by VPPL; implementing NGO with CSR-1 registration; Softlink Academy as knowledge, technology and placement partner; district administration for mobilisation; employers for apprenticeships and pledged vacancies.</p>
  <h2>7. Financial requirements</h2><p>Pilot: ${crore(pilot.total)} (illustrative), of which ${crore(pilot.capex)} is lab upgrade capex. Cost per enrolled youth ${money(pilot.perEnrolled)}; per sustained 12-month outcome ${money(pilot.perSustained)}. Validation phase: about Rs 40 lakh.</p>
  <h2>8. Implementation roadmap</h2><p>Phase 0 validation (90 days), Phase 1 pilot (12 months) with independent evaluation, Phase 2 expansion (years 2 to 3), Phase 3 port-aligned scale-up tied to verified commissioning, Phase 4 Regional Centre of Excellence.</p>
  <h2>9. Expected outcomes</h2><p>Pilot: 240 completers, about ${inr(pilot.placed)} placed and ${inr(pilot.sustained)} in work at 12 months, with at least 40% women and 40% ST among those placed.</p>
  <h2>10. Risks and mitigation</h2><p>Principal risks: duplication with VPPL, weak placement, CSR eligibility, community opposition and project delay. Mitigations are set out in the risk register, including explicit conditions under which JNPA should not proceed.</p>
  <h2>11. Decision sought</h2><ol><li>Approve the 90-day validation phase.</li><li>In principle, approve the 300-youth pilot subject to Gate 1 criteria.</li><li>Share the VPPL Manpower Study Projections Report.</li><li>Nominate a nodal officer and enable exposure visits.</li><li>Confirm the funding route.</li></ol>
  <h2>Annexures</h2><p>A. Taluka profiles. B. Port milestone tracker. C. Scheme register. D. Stakeholder directory. E. Occupational matrix. F. Financial model. G. Risk register. H. Field research plan. I. Bibliography (see Sources page and sources.json).</p>
  </div>`;
};

R.sources = () => {
  const gaps = [['Population 2026 by taluka', 'Census 2011 only; projections are modelled', 'Census 2027 when released; MRSAC / civil registration'], ['Taluka age structure (15-29)', 'C-13 tables not extracted', 'Census 2011 C-13 for Thane, reconstructed by tahsil'], ['Palghar district income (GDDP)', 'DES publishes Thane and Palghar combined', 'Request DES district series; NSS consumption'], ['Unemployment and NEET by taluka', 'No official taluka data', 'Household survey; PLFS state estimates as bounds'], ['Employer vacancies and pay', 'Not public', 'Employer survey'], ['Institution intake and placements', 'Not extracted', 'AISHE, UDISE+, NCVT MIS, institution audit'], ['VPPL manpower projections', 'Report not published', 'Request from VPPL'], ['Offshore bund award; terminal concessions', 'Not confirmed', 'VPPL tender portal'], ['Fishing household numbers by village', 'Partial', 'CMFRI Marine Fisheries Census; Fisheries Department'], ['Zilla Parishad President and Panchayat Samiti chairs', 'Not verified', 'ZP Palghar'], ['Comparative cases beyond JNPA, Vizhinjam, Mundra', 'Not researched in v1', 'v2 research']];
  const comp = [['Executive Briefing', 'Medium', 'Complete for v1'], ['Taluka Intelligence', 'Medium', 'Census 2011 base; urban share missing for six talukas'], ['Vadhvan Port Tracker', 'High', 'Current to sources reviewed'], ['Skilling Landscape', 'High', 'Based on VPPL releases'], ['Industrial Atlas', 'Low-Medium', 'Seed directory only'], ['Employment Forecast', 'Model', 'Assumption-driven'], ['Education', 'Low', 'Partner screening list only'], ['Stakeholders', 'Medium-High', 'Verify before outreach'], ['Schemes and CSR', 'Medium-High', 'Some scheme statuses to verify'], ['Financial Model', 'Model', 'Unit costs indicative'], ['Comparators', 'Low-Medium', 'Three cases']];
  return `<h1>Sources, Data Gaps and Data Management</h1>
  <h2>Section completeness and confidence</h2><div class="tbl-wrap"><table><thead><tr><th>Section</th><th>Confidence</th><th>Status</th></tr></thead><tbody>${comp.map(c => `<tr><td>${c[0]}</td><td>${conf(c[1])}</td><td>${c[2]}</td></tr>`).join('')}</tbody></table></div>
  <h2>Data gaps</h2><div class="tbl-wrap"><table><thead><tr><th>Item</th><th>Why missing</th><th>How to obtain</th></tr></thead><tbody>${gaps.map(g => `<tr><td>${g[0]}</td><td>${g[1]}</td><td>${g[2]}</td></tr>`).join('')}</tbody></table></div>
  <h2>Source register</h2><div id="tb-src"></div>
  <h2>Update data</h2><p>Import a revised dataset (JSON array with the same fields, or CSV with a header row). Changes apply to this browser session and are logged below; to publish, replace the file in the repository's data folder and rebuild (see README).</p>
  <div class="tools"><select id="ds">${Object.keys(D).filter(k => Array.isArray(D[k])).map(k => `<option>${k}</option>`).join('')}</select><input type="file" id="file" accept=".json,.csv"><button class="btn" id="dlall">Download all datasets (JSON)</button></div>
  <h2>Change log</h2><div id="tb-log"></div>`;
};
function parseCSV(t){
  const rows = []; let row = [], f = '', q = false;
  for (let i = 0; i < t.length; i++){ const c = t[i];
    if (q){ if (c === '"' && t[i+1] === '"'){ f += '"'; i++; } else if (c === '"') q = false; else f += c; }
    else if (c === '"') q = true; else if (c === ','){ row.push(f); f = ''; } else if (c === '\n' || c === '\r'){ if (c === '\r' && t[i+1] === '\n') i++; row.push(f); rows.push(row); row = []; f = ''; } else f += c; }
  if (f || row.length){ row.push(f); rows.push(row); }
  const h = rows.shift(); return rows.filter(r => r.length > 1).map(r => Object.fromEntries(h.map((k, i) => [k, isNaN(r[i]) || r[i] === '' ? r[i] : +r[i]])));
}
R.sources.after = () => {
  table('#tb-src', D.sources, [{h: 'ID', k: 'id'}, {h: 'Organisation', k: 'org'}, {h: 'Document', k: 'title', f: r => `<a href="${esc(r.url)}" target="_blank" rel="noopener">${esc(r.title)}</a>`}, {h: 'Published', k: 'published'}, {h: 'Data year', k: 'refYear'}, {h: 'Verified', k: 'verified'}, {h: 'Type', k: 'type'}, {h: 'Confidence', k: 'confidence', f: r => conf(r.confidence)}], {name: 'sources', filters: [{key: 'type', label: 'Type'}]});
  table('#tb-log', D.changelog, [{h: 'Date', k: 'date'}, {h: 'Dataset', k: 'dataset'}, {h: 'Change', k: 'field'}, {h: 'Previous', k: 'previous'}, {h: 'Revised', k: 'revised'}, {h: 'Source', k: 'source'}, {h: 'Reason', k: 'reason'}], {name: 'changelog'});
  $('#dlall').onclick = () => download('palghar2040_all_datasets.json', JSON.stringify(D, null, 1), 'application/json');
  $('#file').onchange = e => { const fl = e.target.files[0]; if (!fl) return; const rd = new FileReader(); rd.onload = () => {
    try { const k = $('#ds').value, txt = rd.result, data = /\.csv$/i.test(fl.name) ? parseCSV(txt) : JSON.parse(txt); if (!Array.isArray(data)) throw new Error('Expected an array');
      D.changelog.push({date: new Date().toISOString().slice(0, 10), dataset: k, field: 'Dataset import (' + fl.name + ')', previous: D[k].length + ' records', revised: data.length + ' records', source: 'User import', reason: 'Session update'});
      D[k] = data; go('sources'); } catch (err){ alert('Import failed: ' + err.message); } }; rd.readAsText(fl); };
};

/* ---------- navigation ---------- */
const nav = $('#nav'), pages = $('#pages'); let n = 0;
nav.innerHTML = PAGES.map(([id, l]) => id === 'g' ? `<div class="grp">${l}</div>` : `<a href="#${id}" data-p="${id}"><span class="n">${++n}</span>${l}</a>`).join('');
const order = PAGES.filter(p => p[0] !== 'g').map(p => p[0]);
function go(id){
  if (!R[id]) id = 'exec';
  pages.innerHTML = `<section class="page on" id="pg-${id}">${R[id]()}</section>`;
  if (R[id].after) R[id].after();
  $$('#nav a').forEach(a => a.classList.toggle('on', a.dataset.p === id));
  $('#main').scrollTop = 0; $('#side').classList.remove('open');
  if (location.hash !== '#' + id) history.replaceState(null, '', '#' + id);
}
window.addEventListener('hashchange', () => go(location.hash.slice(1)));
$('#menuBtn').onclick = () => $('#side').classList.toggle('open');
$('#printBtn').onclick = () => window.print();
$('#jsonBtn').onclick = () => download('palghar2040_all_datasets.json', JSON.stringify(D, null, 1), 'application/json');
$('#presBtn').onclick = () => { document.body.classList.toggle('pres'); $('#presBtn').classList.toggle('on'); };
document.addEventListener('keydown', e => {
  if (!document.body.classList.contains('pres') || /INPUT|SELECT|TEXTAREA/.test(e.target.tagName)) return;
  const i = order.indexOf(location.hash.slice(1) || 'exec');
  if (e.key === 'ArrowRight' && i < order.length - 1) go(order[i + 1]);
  if (e.key === 'ArrowLeft' && i > 0) go(order[i - 1]);
  if (e.key === 'Escape'){ document.body.classList.remove('pres'); $('#presBtn').classList.remove('on'); }
});

/* ---------- global search ---------- */
const IDX = [];
const add = (page, label, text) => IDX.push({page, label, text: (label + ' ' + text).toLowerCase()});
D.talukas.forEach(t => add('talukas', 'Taluka: ' + t.name, t.character + t.belt));
D.port.forEach(p => add('port', 'Port: ' + p.date + ' ' + p.item.slice(0, 70), p.item + p.status));
D.stakeholders.forEach(s => add('stakeholders', s.name + ', ' + s.designation, s.relevance + s.level + s.party));
D.schemes.forEach(s => add('funding', 'Scheme: ' + s.name, s.status + s.convergence + s.ministry));
D.institutions.forEach(s => add('education', 'Institution: ' + s.name, s.taluka + s.type + s.note));
D.establishments.forEach(s => add('industry', 'Establishment: ' + s.name, s.category + s.location + s.note));
D.occupations.forEach(s => add('skills', 'Role: ' + s.title, s.segment + s.entry));
D.risks.forEach(s => add('risks', 'Risk: ' + s.risk, s.mitigation));
D.sources.forEach(s => add('sources', 'Source ' + s.id + ': ' + s.title.slice(0, 80), s.org + s.title));
order.forEach(id => add(id, 'Section: ' + PAGES.find(p => p[0] === id)[1], ''));
const q = $('#q'), sres = $('#sres');
q.oninput = () => {
  const v = q.value.trim().toLowerCase(); if (v.length < 2){ sres.style.display = 'none'; return; }
  const terms = v.split(/\s+/), hits = IDX.filter(x => terms.every(t => x.text.includes(t))).slice(0, 30);
  sres.innerHTML = hits.length ? hits.map(h => `<div data-p="${h.page}">${esc(h.label)} <span class="chip">${esc(PAGES.find(p => p[0] === h.page)[1])}</span></div>`).join('') : '<div>No results</div>';
  sres.style.display = 'block';
  $$('div[data-p]', sres).forEach(d => d.onclick = () => { go(d.dataset.p); sres.style.display = 'none'; q.value = ''; });
};
document.addEventListener('click', e => { if (!sres.contains(e.target) && e.target !== q) sres.style.display = 'none'; });

go(location.hash.slice(1) || 'exec');
})();
